/**
 * Fractured Universe — multiplayer client connector.
 *
 * A thin wrapper around the backend's REST + WebSocket API. Include this
 * script in index.html and use `window.MPClient` — it's deliberately kept
 * separate from the existing game code so you can wire it in one feature at
 * a time (accounts first, then state sync, then live battles) rather than
 * needing a single big-bang rewrite.
 *
 * Usage:
 *   <script src="multiplayerClient.js"></script>
 *   <script>
 *     const mp = new MPClient('https://your-app.herokuapp.com');
 *
 *     await mp.register('alice', 'password123', 'alice@example.com', 'Terran Empire');
 *     // or: await mp.login('alice', 'password123');
 *
 *     await mp.saveState(game.getSaveableState());   // replaces localStorage.setItem
 *     const { state } = await mp.loadState();         // replaces localStorage.getItem
 *
 *     mp.connect();
 *     mp.joinRoom('boss:' + bossInstanceId, 'boss');
 *     mp.onShipState((fromPlayerId, fromUsername, payload) => { ... render their ships ... });
 *     mp.sendShipState({ ships: myShipPositions });    // call this every animation tick
 *
 *     // Coalition N-way combat rooms (host resolves; others render):
 *     mp.joinRoom('combat:planet:' + planetId, 'combat');
 *     mp.sendBattleEvent({ kind: 'join_engagement', team: 'attack'|'defend', stacks, username, participantId });
 *     mp.onBattleEvent((playerId, username, payload) => { /* wave_step / engagement_end / … */ });
 *   </script>
 */
class MPClient {
    constructor(baseUrl) {
        this.baseUrl = baseUrl.replace(/\/$/, '');
        this.wsUrl = this.baseUrl.replace(/^http/, 'ws') + '/ws';
        this.token = localStorage.getItem('fu_mp_token') || null;
        this.player = null;
        this.ws = null;
        this.currentRoom = null;
        this._listeners = {
            ship_state: [],
            battle_event: [],
            chat: [],
            member_joined: [],
            member_left: [],
            room_joined: [],
            galaxy_announce: [],
            galaxy_wipe: [],
        };
    }

    // ── REST: accounts ──────────────────────────────────────────────────
    async register(username, password, email, race) {
        const res = await this._post('/api/auth/register', { username, password, email, race });
        this._setSession(res);
        return res.player;
    }

    async login(username, password) {
        const res = await this._post('/api/auth/login', { username, password });
        this._setSession(res);
        return res.player;
    }

    async logout() {
        if (this.token) await this._post('/api/auth/logout', {}).catch(() => {});
        this.token = null;
        this.player = null;
        localStorage.removeItem('fu_mp_token');
        if (this.ws) this.ws.close();
    }

    async me() {
        const res = await this._get('/api/auth/me');
        this.player = res.player;
        return res.player;
    }

    _setSession(res) {
        this.token = res.token;
        this.player = res.player;
        localStorage.setItem('fu_mp_token', this.token);
    }

    // ── REST: persistent state (replaces localStorage save/load) ───────
    async saveState(state, opts) {
        // Server ignores resources/inventory/HC in the blob (economyLocked).
        // Pass { keepalive: true } from pagehide/beforeunload so mobile browsers
        // still deliver the PUT after the tab is backgrounded/closed.
        return this._put('/api/state', { state }, opts);
    }

    async loadState() {
        return this._get('/api/state'); // -> { state, horizonCoins, resources, inventory }
    }

    // ── REST: authoritative economy (cannot invent via PUT /state) ────
    async getEconomy() {
        return this._get('/api/economy');
    }

    async economyCollect() {
        return this._post('/api/economy/collect', {});
    }

    async economySpend(payload) {
        return this._post('/api/economy/spend', payload);
    }

    async economyGrant(payload) {
        return this._post('/api/economy/grant', payload);
    }

    // ── REST: admin panel ─────────────────────────────────────────────
    async adminListPlayers() {
        return this._get('/api/admin/players');
    }

    async adminServerStats() {
        return this._get('/api/admin/stats');
    }

    // ── REST: PayPal Horizon Coin packs ───────────────────────────────
    async createPayPalIntent(packId) {
        return this._post('/api/paypal/intent', { packId });
    }

    async getPayPalIntent(intentId) {
        return this._get(`/api/paypal/intent/${encodeURIComponent(intentId)}`);
    }

    // ── REST: shared world blobs (read; fleet markers still writable) ─
    async getWorld(key) {
        return this._get(`/api/world/${encodeURIComponent(key)}`);
    }

    async putWorld(key, value) {
        return this._put(`/api/world/${encodeURIComponent(key)}`, { value });
    }

    // ── REST: market (action-validated — cannot spoof listings) ───────
    async getMarket() {
        return this._get('/api/market');
    }

    async marketListResource(resourceType, quantity, pricePerUnit) {
        return this._post('/api/market/list-resource', { resourceType, quantity, pricePerUnit });
    }

    async marketListArtifact(payload) {
        return this._post('/api/market/list-artifact', payload);
    }

    async marketBuy(listingId) {
        return this._post('/api/market/buy', { listingId });
    }

    async marketCancel(listingId) {
        return this._post('/api/market/cancel', { listingId });
    }

    // ── REST: chat (append-only) ──────────────────────────────────────
    async getChat() {
        return this._get('/api/chat');
    }

    async postChat(text) {
        return this._post('/api/chat', { text });
    }

    async getChatEvents() {
        return this._get('/api/chat/events');
    }

    async postChatEvent(message, type = 'info') {
        return this._post('/api/chat/events', { message, type });
    }

    async getGuildChat() {
        return this._get('/api/chat/guild');
    }

    async postGuildChat(text) {
        return this._post('/api/chat/guild', { text });
    }

    // ── REST: guilds ─────────────────────────────────────────────────
    async createGuild(name, tag) {
        return (await this._post('/api/guilds', { name, tag })).guild;
    }

    async joinGuild(guildId) {
        return this._post(`/api/guilds/${guildId}/join`, {});
    }

    async guildRoster(guildId) {
        return (await this._get(`/api/guilds/${guildId}/roster`)).members;
    }

    // ── REST: boss instances ────────────────────────────────────────
    async createBoss(bossName, maxHp, guildId) {
        return (await this._post('/api/bosses', { bossName, maxHp, guildId })).boss;
    }

    async activeBosses(guildId) {
        const qs = guildId ? `?guildId=${encodeURIComponent(guildId)}` : '';
        return (await this._get(`/api/bosses/active${qs}`)).bosses;
    }

    async getBoss(bossId) {
        return (await this._get(`/api/bosses/${bossId}`)).boss;
    }

    async damageBoss(bossId, amount) {
        return this._post(`/api/bosses/${bossId}/damage`, { amount });
    }
    // ── REST: daily missions (UTC midnight reset; slot N → N Horizon Coins) ──
    async getDailyMissions(race) {
        const qs = race ? `?race=${encodeURIComponent(race)}` : '';
        return this._get(`/api/daily-missions${qs}`);
    }

    async syncDailyMissionProgress(payload) {
        return this._post('/api/daily-missions/progress', payload);
    }

    async claimDailyMission(payload) {
        return this._post('/api/daily-missions/claim', payload);
    }

    // ── REST: Ultimate Weapon (galaxy wipe) ───────────────────────────
    async startUltimateCraft({ empireName, baselinePlanets, baselineFleet } = {}) {
        return this._post('/api/ultimate/start', { empireName, baselinePlanets, baselineFleet });
    }

    async listUltimateCrafts() {
        return this._get('/api/ultimate/active'); // -> { crafts }
    }

    async reportUltimateCraft(craftId, { currentPlanets, currentFleet } = {}) {
        return this._post(`/api/ultimate/${encodeURIComponent(craftId)}/report`, {
            currentPlanets, currentFleet,
        });
    }

    async assaultUltimateCraft(craftId, { fleetDamage, planetDamage } = {}) {
        return this._post(`/api/ultimate/${encodeURIComponent(craftId)}/assault`, {
            fleetDamage, planetDamage,
        });
    }

    async completeUltimateCraft(craftId) {
        return this._post(`/api/ultimate/${encodeURIComponent(craftId)}/complete`, {});
    }

    async fireUltimateWeapon(craftId) {
        return this._post(`/api/ultimate/${encodeURIComponent(craftId)}/fire`, {});
    }

    // ── WebSocket: live battle rooms ─────────────────────────────────
    connect() {
        if (!this.token) throw new Error('Log in before connecting to the live battle socket.');
        if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();

        return new Promise((resolve, reject) => {
            this.ws = new WebSocket(`${this.wsUrl}?token=${encodeURIComponent(this.token)}`);
            this.ws.onopen = () => resolve();
            this.ws.onerror = (e) => reject(e);
            this.ws.onclose = () => { this.currentRoom = null; };
            this.ws.onmessage = (evt) => this._dispatch(JSON.parse(evt.data));
        });
    }

    disconnect() {
        if (this.ws) this.ws.close();
        this.ws = null;
        this.currentRoom = null;
    }

    joinRoom(roomId, roomType) {
        this.currentRoom = roomId;
        this._send({ type: 'join_room', roomId, roomType });
    }

    leaveRoom() {
        if (!this.currentRoom) return;
        this._send({ type: 'leave_room', roomId: this.currentRoom });
        this.currentRoom = null;
    }

    sendShipState(payload) {
        if (!this.currentRoom) return;
        this._send({ type: 'ship_state', roomId: this.currentRoom, payload });
    }

    sendBattleEvent(payload) {
        if (!this.currentRoom) return;
        this._send({ type: 'battle_event', roomId: this.currentRoom, payload });
    }

    sendChat(text) {
        if (!this.currentRoom) return;
        this._send({ type: 'chat', roomId: this.currentRoom, payload: { text } });
    }

    onShipState(cb) { this._listeners.ship_state.push(cb); }
    onBattleEvent(cb) { this._listeners.battle_event.push(cb); }
    onChat(cb) { this._listeners.chat.push(cb); }
    onMemberJoined(cb) { this._listeners.member_joined.push(cb); }
    onMemberLeft(cb) { this._listeners.member_left.push(cb); }
    onRoomJoined(cb) { this._listeners.room_joined.push(cb); }
    onGalaxyAnnounce(cb) { this._listeners.galaxy_announce.push(cb); }
    onGalaxyWipe(cb) { this._listeners.galaxy_wipe.push(cb); }

    _dispatch(msg) {
        if (msg.type === 'error') { console.warn('[MPClient] server error:', msg.message); return; }
        if (msg.type === 'room_joined') {
            this._listeners.room_joined.forEach((cb) => cb(msg.roomId, msg.members));
            return;
        }
        if (msg.type === 'member_joined') {
            this._listeners.member_joined.forEach((cb) => cb(msg.playerId, msg.username));
            return;
        }
        if (msg.type === 'member_left') {
            this._listeners.member_left.forEach((cb) => cb(msg.playerId));
            return;
        }
        if (msg.type === 'galaxy_announce' || msg.type === 'galaxy_wipe') {
            (this._listeners[msg.type] || []).forEach((cb) => cb(msg));
            return;
        }
        if (this._listeners[msg.type]) {
            this._listeners[msg.type].forEach((cb) => cb(msg.playerId, msg.username, msg.payload));
        }
    }

    _send(obj) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
    }

    async _get(path) { return this._fetch(path, 'GET'); }
    async _post(path, body, opts) { return this._fetch(path, 'POST', body, opts); }
    async _put(path, body, opts) { return this._fetch(path, 'PUT', body, opts); }

    async _fetch(path, method, body, opts) {
        const headers = { 'Content-Type': 'application/json' };
        if (this.token) headers.Authorization = `Bearer ${this.token}`;
        const keepalive = !!(opts && opts.keepalive);
        const res = await fetch(this.baseUrl + path, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
            keepalive,
        });
        // keepalive / pagehide responses may be empty — don't require JSON
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
        return json;
    }
}

if (typeof window !== 'undefined') window.MPClient = MPClient;
if (typeof module !== 'undefined') module.exports = MPClient;
