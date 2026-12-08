/**
 * Daily missions — 10 slots per race.
 * Reward: slot N → N Horizon Coins (claimed once per UTC day).
 * Reset: UTC midnight (no prior daily-reset convention in the codebase).
 */

const RACE_KEYS = {
    'Terran Empire': 'terran',
    'Reaper Collective': 'reaper',
    "Kor'ai Dynasty": 'korai',
    'The Ascended': 'ascended',
    'The Viral Race': 'viral',
};

function slotReward(slot) {
    return slot; // mission #1 → 1 coin … #10 → 10 coins
}

function makeTen(raceKey, flavor) {
    // Shared structure; labels/stories are race-flavored. Objectives use existing game actions.
    return [
        {
            slot: 1,
            id: `${raceKey}_d01`,
            title: flavor[0].title,
            story: flavor[0].story,
            objectives: [
                { id: 'ack', label: 'Confirm today\'s orders (tap Complete below)', type: 'manual_ack', target: 1 },
            ],
        },
        {
            slot: 2,
            id: `${raceKey}_d02`,
            title: flavor[1].title,
            story: flavor[1].story,
            objectives: [
                { id: 'scout1', label: 'Launch 1 scout mission', type: 'scouts_launched', target: 1 },
            ],
        },
        {
            slot: 3,
            id: `${raceKey}_d03`,
            title: flavor[2].title,
            story: flavor[2].story,
            objectives: [
                { id: 'ships5', label: 'Build 5 ships today', type: 'ships_built', target: 5 },
            ],
        },
        {
            slot: 4,
            id: `${raceKey}_d04`,
            title: flavor[3].title,
            story: flavor[3].story,
            objectives: [
                { id: 'planets3', label: 'Own at least 3 planets', type: 'planets_owned', target: 3 },
            ],
        },
        {
            slot: 5,
            id: `${raceKey}_d05`,
            title: flavor[4].title,
            story: flavor[4].story,
            objectives: [
                { id: 'credits', label: 'Hold at least 10,000 Credits', type: 'credits_total', target: 10000 },
            ],
        },
        {
            slot: 6,
            id: `${raceKey}_d06`,
            title: flavor[5].title,
            story: flavor[5].story,
            objectives: [
                { id: 'build1', label: 'Construct 1 building today', type: 'buildings_built', target: 1 },
            ],
        },
        {
            slot: 7,
            id: `${raceKey}_d07`,
            title: flavor[6].title,
            story: flavor[6].story,
            objectives: [
                { id: 'attack1', label: 'Launch 1 attack today', type: 'attacks_launched', target: 1 },
            ],
        },
        {
            slot: 8,
            id: `${raceKey}_d08`,
            title: flavor[7].title,
            story: flavor[7].story,
            objectives: [
                { id: 'tech1', label: 'Have 1 technology researched', type: 'techs_researched', target: 1 },
            ],
        },
        {
            slot: 9,
            id: `${raceKey}_d09`,
            title: flavor[8].title,
            story: flavor[8].story,
            objectives: [
                { id: 'fleet20', label: 'Have at least 20 ships', type: 'ships_owned', target: 20 },
            ],
        },
        {
            slot: 10,
            id: `${raceKey}_d10`,
            title: flavor[9].title,
            story: flavor[9].story,
            objectives: [
                { id: 'ships15', label: 'Build 15 ships today', type: 'ships_built', target: 15 },
                { id: 'scout2', label: 'Launch 2 scout missions today', type: 'scouts_launched', target: 2 },
            ],
        },
    ].map((m) => ({
        ...m,
        number: `Daily ${String(m.slot).padStart(2, '0')}`,
        rewardCoins: slotReward(m.slot),
        rewardLabel: `${slotReward(m.slot)} Horizon Coin${slotReward(m.slot) === 1 ? '' : 's'}`,
        rewards: { horizonCoins: slotReward(m.slot) },
    }));
}

const FLAVOR = {
    terran: [
        { title: 'Morning Briefing', story: 'High Command logs a new cycle. Acknowledge your daily orders before the fleet moves.' },
        { title: 'Sector Sweep', story: 'Uncharted signatures clutter the map. Send a scout and clear the fog.' },
        { title: 'Shipyard Quota', story: 'The yards need throughput. Launch five hulls before nightfall.' },
        { title: 'Colony Check', story: 'Hold your foothold. Confirm at least three Terran worlds remain under your flag.' },
        { title: 'Treasury Pulse', story: 'Keep the Republic solvent — maintain a working balance of credits.' },
        { title: 'Infrastructure Push', story: 'Raise a structure. Steel and concrete are how empires last.' },
        { title: 'Show of Force', story: 'A contested world needs pressure. Launch an attack today.' },
        { title: 'Lab Directive', story: 'Science unlocks tomorrow\'s wars. Ensure at least one tech is researched.' },
        { title: 'Ready Squadrons', story: 'Keep twenty ships ready for Rapid Response.' },
        { title: 'Double Shift', story: 'End the cycle strong: heavy yard output and a second scout sweep.' },
    ],
    reaper: [
        { title: 'Code Recitation', story: 'Say the Code. The Void provides — but only if you show up. Confirm orders.' },
        { title: 'Hunt Marker', story: 'Mark a fresh hunting ground. Launch a scout into the Fringe.' },
        { title: 'Scrap Yard Rush', story: 'Build five hulls from scavenged steel. Fear needs a fleet.' },
        { title: 'Claimed Ground', story: 'Hold three worlds. Crew over blood — territory over excuses.' },
        { title: 'Loot Ledger', story: 'Keep the ledger green. Ten thousand credits, minimum.' },
        { title: 'Fortify the Den', story: 'Raise a structure on your den-world.' },
        { title: 'Raid Call', story: 'The Void gives to those who take. Launch a raid today.' },
        { title: 'Stolen Knowledge', story: 'Keep one technology unlocked — stolen or earned.' },
        { title: 'Crimson Screen', story: 'Twenty ships on the board. Look dangerous.' },
        { title: 'Blood Cycle Cap', story: 'Fifteen hulls and two scout runs. End the day feared.' },
    ],
    korai: [
        { title: 'Dawn Contest', story: 'Every day is a contest. Acknowledge today\'s trial.' },
        { title: 'Range Finding', story: 'Scout a new claim. Strength through discovery.' },
        { title: 'Forge Five', story: 'Construct five warships. Kelash Mor\'kai.' },
        { title: 'Three Claims', story: 'Hold three territories under your clan sigil.' },
        { title: 'Tribute Pouch', story: 'Maintain 10,000 credits for clan tribute.' },
        { title: 'Raise a Hall', story: 'Build a structure — halls mark dominion.' },
        { title: 'Blade Trial', story: 'Challenge a rival. Launch an attack.' },
        { title: 'Clan Science', story: 'Keep one technology researched for the High Council.' },
        { title: 'War Host', story: 'Field twenty warships.' },
        { title: 'Ascension Pace', story: 'Fifteen builds and two scouts seal today\'s contest.' },
    ],
    ascended: [
        { title: 'Archive Sync', story: 'The Archive pulses. Confirm resonance with today\'s directives.' },
        { title: 'Light Probe', story: 'Dispatch a scout. Observation precedes Convergence.' },
        { title: 'Crystal Yard', story: 'Manifest five vessels from the lattice.' },
        { title: 'Three Nodes', story: 'Maintain presence on three worlds.' },
        { title: 'Energy Tithe', story: 'Hold 10,000 credits as continuum ballast.' },
        { title: 'Spire Rise', story: 'Erect a structure — form follows will.' },
        { title: 'Corrective Strike', story: 'Apply one military correction today.' },
        { title: 'Doctrine Chip', story: 'Keep one technology researched in the Archive.' },
        { title: 'Lattice Fleet', story: 'Field twenty vessels.' },
        { title: 'Epoch Close', story: 'Fifteen hulls and two probes close the cycle.' },
    ],
    viral: [
        { title: 'Hunger Log', story: 'The hive stirs. Acknowledge the day\'s infection orders. (Test stub — tap Complete.)' },
        { title: 'Spore Scout', story: 'Send a scout. New hosts wait in the dark.' },
        { title: 'Brood Quintet', story: 'Grow five ships from living metal.' },
        { title: 'Three Hosts', story: 'Keep at least three consumed/owned worlds.' },
        { title: 'Biomass Credit', story: 'Maintain 10,000 credits of hive liquidity.' },
        { title: 'Nest Growth', story: 'Construct one building — nests spread.' },
        { title: 'First Bite', story: 'Launch an attack. Infection begins with contact.' },
        { title: 'Mutagen Spike', story: 'Keep one technology researched.' },
        { title: 'Swarm Twenty', story: 'Field twenty bio-ships.' },
        { title: 'Outbreak Peak', story: 'Fifteen builds and two scouts — let the sector notice.' },
    ],
};

const CATALOG = {
    terran: makeTen('terran', FLAVOR.terran),
    reaper: makeTen('reaper', FLAVOR.reaper),
    korai: makeTen('korai', FLAVOR.korai),
    ascended: makeTen('ascended', FLAVOR.ascended),
    viral: makeTen('viral', FLAVOR.viral),
};

function resolveRaceKey(raceName) {
    if (!raceName) return null;
    if (CATALOG[raceName]) return raceName;
    return RACE_KEYS[raceName] || null;
}

function getMissionsForRace(raceName) {
    const key = resolveRaceKey(raceName);
    return key ? CATALOG[key] : null;
}

function utcDayKey(date = new Date()) {
    return date.toISOString().slice(0, 10);
}

function nextUtcMidnightIso(date = new Date()) {
    const next = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0));
    return next.toISOString();
}

function evalObjective(obj, counters = {}, snapshots = {}) {
    let current = 0;
    switch (obj.type) {
        case 'ships_built':
            current = counters.ships_built || 0;
            break;
        case 'attacks_launched':
            current = counters.attacks_launched || 0;
            break;
        case 'scouts_launched':
            current = counters.scouts_launched || 0;
            break;
        case 'buildings_built':
            current = counters.buildings_built || 0;
            break;
        case 'manual_ack':
            current = counters.manual_ack ? 1 : 0;
            break;
        case 'planets_owned':
            current = snapshots.planets_owned || 0;
            break;
        case 'ships_owned':
            current = snapshots.ships_owned || 0;
            break;
        case 'credits_total':
            current = snapshots.credits_total || 0;
            break;
        case 'techs_researched':
            current = snapshots.techs_researched || 0;
            break;
        case 'building_built': {
            const buildings = snapshots.buildings || {};
            current = buildings[obj.target] ? 1 : 0;
            break;
        }
        default:
            current = 0;
    }
    const target = typeof obj.target === 'number' ? obj.target : 1;
    return { current: Math.min(current, target), done: current >= target, target };
}

function missionReady(mission, counters, snapshots) {
    return mission.objectives.every((o) => evalObjective(o, counters, snapshots).done);
}

module.exports = {
    RACE_KEYS,
    CATALOG,
    resolveRaceKey,
    getMissionsForRace,
    utcDayKey,
    nextUtcMidnightIso,
    evalObjective,
    missionReady,
    slotReward,
};
