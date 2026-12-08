const express = require('express');
const db = require('../db');
const auth = require('../auth');
const eco = require('../economyLib');
const catalog = require('../dailyMissionsCatalog');

const router = express.Router();

function emptySlots() {
    const slots = {};
    for (let i = 1; i <= 10; i++) {
        slots[String(i)] = { claimed: false, completed: false };
    }
    return slots;
}

async function loadOrCreateDay(playerId, dayKey, race) {
    const { rows } = await db.query(
        'SELECT * FROM daily_missions WHERE player_id = $1 AND day_key = $2',
        [playerId, dayKey]
    );
    if (rows[0]) return rows[0];

    const { rows: inserted } = await db.query(
        `INSERT INTO daily_missions (player_id, day_key, race, counters, snapshots, slots)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb)
         ON CONFLICT (player_id, day_key) DO UPDATE SET race = EXCLUDED.race
         RETURNING *`,
        [playerId, dayKey, race, JSON.stringify({}), JSON.stringify({}), JSON.stringify(emptySlots())]
    );
    return inserted[0];
}

function decorateMissions(missions, row) {
    const counters = row.counters || {};
    const snapshots = row.snapshots || {};
    const slots = row.slots || {};
    return missions.map((m) => {
        const slotState = slots[String(m.slot)] || {};
        const objectives = m.objectives.map((o) => {
            const ev = catalog.evalObjective(o, counters, snapshots);
            return { ...o, current: ev.current, done: ev.done, target: ev.target };
        });
        const ready = objectives.every((o) => o.done);
        let status = 'in-progress';
        if (slotState.claimed) status = 'claimed';
        else if (ready) status = 'ready';
        return {
            slot: m.slot,
            id: m.id,
            number: m.number,
            title: m.title,
            story: m.story,
            rewardCoins: m.rewardCoins,
            rewardLabel: m.rewardLabel,
            objectives,
            status,
            claimed: !!slotState.claimed,
        };
    });
}

function resolvePlayerRace(req) {
    return req.body?.race || req.query?.race || req.player.race || null;
}

// GET /api/daily-missions
router.get('/daily-missions', auth.requireAuth, async (req, res) => {
    try {
        const race = resolvePlayerRace(req);
        const missions = catalog.getMissionsForRace(race);
        if (!missions) {
            return res.status(400).json({
                error: 'Unknown or missing race. Pass ?race= or set players.race.',
                knownRaces: Object.keys(catalog.RACE_KEYS),
            });
        }

        const dayKey = catalog.utcDayKey();
        const row = await loadOrCreateDay(req.player.id, dayKey, race);
        if (row.race !== race) {
            await db.query('UPDATE daily_missions SET race = $1 WHERE player_id = $2 AND day_key = $3', [
                race, req.player.id, dayKey,
            ]);
            row.race = race;
        }

        const state = eco.normalizeState(req.player);
        res.json({
            dayKey,
            resetsAt: catalog.nextUtcMidnightIso(),
            timezone: 'UTC',
            race,
            horizonCoins: state.horizonCoins,
            missions: decorateMissions(missions, row),
            counters: row.counters || {},
            snapshots: row.snapshots || {},
        });
    } catch (err) {
        console.error('[daily-missions/list]', err);
        res.status(500).json({ error: 'Could not load daily missions.' });
    }
});

// POST /api/daily-missions/progress
router.post('/daily-missions/progress', auth.requireAuth, async (req, res) => {
    try {
        const race = resolvePlayerRace(req);
        const missions = catalog.getMissionsForRace(race);
        if (!missions) {
            return res.status(400).json({ error: 'Unknown or missing race.' });
        }

        const incomingCounters = (req.body && req.body.counters) || {};
        const incomingSnapshots = (req.body && req.body.snapshots) || {};
        const dayKey = catalog.utcDayKey();
        const row = await loadOrCreateDay(req.player.id, dayKey, race);

        const counters = { ...(row.counters || {}) };
        for (const [k, v] of Object.entries(incomingCounters)) {
            if (typeof v === 'boolean') {
                counters[k] = !!(counters[k] || v);
            } else if (typeof v === 'number' && Number.isFinite(v)) {
                counters[k] = Math.max(Number(counters[k] || 0), Math.floor(v));
            }
        }

        const snapshots = { ...(row.snapshots || {}), ...incomingSnapshots };
        if (snapshots.buildings && typeof snapshots.buildings === 'object') {
            snapshots.buildings = { ...(row.snapshots?.buildings || {}), ...snapshots.buildings };
        }

        const slots = { ...(row.slots || emptySlots()) };
        for (const m of missions) {
            const key = String(m.slot);
            if (!slots[key]) slots[key] = { claimed: false, completed: false };
            if (!slots[key].claimed && catalog.missionReady(m, counters, snapshots)) {
                slots[key].completed = true;
            }
        }

        const { rows } = await db.query(
            `UPDATE daily_missions
             SET counters = $1::jsonb, snapshots = $2::jsonb, slots = $3::jsonb, race = $4, updated_at = now()
             WHERE player_id = $5 AND day_key = $6
             RETURNING *`,
            [JSON.stringify(counters), JSON.stringify(snapshots), JSON.stringify(slots), race, req.player.id, dayKey]
        );

        res.json({
            dayKey,
            resetsAt: catalog.nextUtcMidnightIso(),
            missions: decorateMissions(missions, rows[0]),
            counters: rows[0].counters,
            snapshots: rows[0].snapshots,
        });
    } catch (err) {
        console.error('[daily-missions/progress]', err);
        res.status(500).json({ error: 'Could not update daily mission progress.' });
    }
});

// POST /api/daily-missions/claim — awards into players.horizon_coins (authoritative)
router.post('/daily-missions/claim', auth.requireAuth, async (req, res) => {
    try {
        const race = resolvePlayerRace(req);
        const missions = catalog.getMissionsForRace(race);
        if (!missions) {
            return res.status(400).json({ error: 'Unknown or missing race.' });
        }

        const slot = Math.floor(Number(req.body?.slot));
        if (!Number.isFinite(slot) || slot < 1 || slot > 10) {
            return res.status(400).json({ error: 'slot must be an integer 1–10.' });
        }

        const mission = missions.find((m) => m.slot === slot);
        if (!mission) return res.status(404).json({ error: 'Mission not found.' });

        const dayKey = catalog.utcDayKey();
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');
            const { rows } = await client.query(
                'SELECT * FROM daily_missions WHERE player_id = $1 AND day_key = $2 FOR UPDATE',
                [req.player.id, dayKey]
            );
            let row = rows[0];
            if (!row) {
                const created = await client.query(
                    `INSERT INTO daily_missions (player_id, day_key, race, counters, snapshots, slots)
                     VALUES ($1, $2, $3, '{}'::jsonb, '{}'::jsonb, $4::jsonb) RETURNING *`,
                    [req.player.id, dayKey, race, JSON.stringify(emptySlots())]
                );
                row = created.rows[0];
            }

            const counters = { ...(row.counters || {}) };
            for (const [k, v] of Object.entries(req.body?.counters || {})) {
                if (typeof v === 'boolean') counters[k] = !!(counters[k] || v);
                else if (typeof v === 'number' && Number.isFinite(v)) {
                    counters[k] = Math.max(Number(counters[k] || 0), Math.floor(v));
                }
            }
            const snapshots = { ...(row.snapshots || {}), ...(req.body?.snapshots || {}) };

            const slots = { ...(row.slots || emptySlots()) };
            const key = String(slot);
            if (!slots[key]) slots[key] = { claimed: false, completed: false };
            if (slots[key].claimed) {
                await client.query('ROLLBACK');
                return res.status(409).json({ error: 'Already claimed today.', slot, dayKey });
            }

            if (!catalog.missionReady(mission, counters, snapshots)) {
                await client.query('ROLLBACK');
                return res.status(400).json({
                    error: 'Objectives not complete.',
                    slot,
                    objectives: mission.objectives.map((o) => catalog.evalObjective(o, counters, snapshots)),
                });
            }

            const reward = mission.rewardCoins;
            const { rows: playerRows } = await client.query(
                'SELECT state, horizon_coins FROM players WHERE id = $1 FOR UPDATE',
                [req.player.id]
            );
            const state = eco.normalizeState(playerRows[0] || {});
            const newTotal = eco.readHc(state.horizonCoins) + reward;
            state.horizonCoins = newTotal;

            await client.query(
                'UPDATE players SET state = $1, horizon_coins = $2 WHERE id = $3',
                [state, newTotal, req.player.id]
            );

            slots[key] = { claimed: true, completed: true, claimedAt: new Date().toISOString(), reward };
            await client.query(
                `UPDATE daily_missions
                 SET slots = $1::jsonb, counters = $2::jsonb, snapshots = $3::jsonb, race = $4, updated_at = now()
                 WHERE player_id = $5 AND day_key = $6`,
                [JSON.stringify(slots), JSON.stringify(counters), JSON.stringify(snapshots), race, req.player.id, dayKey]
            );

            await client.query('COMMIT');

            const refreshed = { ...row, slots, counters, snapshots };
            res.json({
                success: true,
                dayKey,
                slot,
                awarded: reward,
                horizonCoins: newTotal,
                missions: decorateMissions(missions, refreshed),
            });
        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error('[daily-missions/claim]', err);
        res.status(500).json({ error: 'Could not claim daily mission.' });
    }
});

module.exports = router;
