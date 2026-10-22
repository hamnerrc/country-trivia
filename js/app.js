// TERRA app: screens, sessions (host / client / pass-and-play) and rendering.
import {
    MODES, MODE_BY_KEY, loadModeData, modeValues, sharePoints, tierByRank, formatValue, formatNumber, rawStat, REGIONS,
} from './modes.js';
import * as E from './engine.js';
import { HostLink, ClientLink, makeRoomCode } from './net.js';
import { WorldMap } from './map.js';

const TIER_NAMES = { 1: 'Easy', 2: 'Medium', 3: 'Hard', 4: 'Expert' };
const TIER_FILL = { 1: '#2b3b55', 2: '#34507a', 3: '#3f66a3', 4: '#4f7fd1' };
const CATEGORY_NAMES = {
    geo: 'Geography', hist: 'History', cult: 'Culture', food: 'Food & Drink', nature: 'Nature', econ: 'Economy',
    people: 'Famous People', sport: 'Sport', lang: 'Language', land: 'Landmarks', pol: 'Government & Symbols',
};

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function store(key, value) {
    try {
        if (value === undefined) return localStorage.getItem(key);
        localStorage.setItem(key, value);
    } catch { /* storage blocked */ }
    return null;
}

const DATA = {};   // countries, questions, stats, neighbours, world
const NAME = {};   // id -> country name

const S = {
    role: null,          // 'host' | 'client' | 'local'
    me: null,            // my player id (the active player's id in local mode)
    link: null,
    lobby: null,         // {code, players: [{id, name, host, connected}], settings}
    game: null,          // engine state (host and local only)
    view: null,          // what the UI shows
    clockOffset: 0,      // host clock minus my clock
    selected: null,      // selected country id
    hover: null,
    endHidden: false,    // the end screen was dismissed to look at the map
    paused: false,       // local mode: waiting for the next player to take the device
    passShownFor: null,
    lastLogLen: 0,
};

// ================================================================ startup

async function boot() {
    try {
        const files = ['countries', 'questions', 'stats', 'neighbours', 'world'];
        const loaded = await Promise.all(files.map(f => fetch(`data/${f}.json`).then(r => {
            if (!r.ok) throw new Error(`${f}.json: HTTP ${r.status}`);
            return r.json();
        })));
        files.forEach((f, i) => DATA[f] = loaded[i]);
    } catch (err) {
        $('loader-msg').textContent = 'Could not load game data. If you opened the file directly, run a local server (python3 -m http.server).';
        console.error(err);
        return;
    }
    for (const c of DATA.countries) NAME[c.id] = c.name;
    loadModeData(DATA.stats, DATA.countries);

    $('country-names').innerHTML = DATA.countries.map(c => `<option value="${esc(c.name)}">`).join('');
    $('name-input').value = store('terra_name') || '';
    const params = new URLSearchParams(location.search);
    if (params.get('room')) $('code-input').value = params.get('room').toUpperCase();

    bindUI();
    show('home');
    startClock();
    // a player who reloads mid-game rejoins their seat automatically
    const room = params.get('room')?.toUpperCase();
    let pid = null;
    try { pid = room && sessionStorage.getItem('terra_pid_' + room); } catch { /* ignore */ }
    if (pid && $('name-input').value) joinRoom();
    requestAnimationFrame(animateTimers);
}

function show(id) {
    for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === id);
    if (id === 'game') ensureMap();
}

function toast(msg, ms = 3000) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.add('hidden'), ms);
}

function myName() {
    const n = $('name-input').value.trim().slice(0, 16);
    if (n) store('terra_name', n);
    return n;
}

function pts(x) {
    return `${formatNumber(x)} ${x === 1 ? 'pt' : 'pts'}`;
}

function randomId() {
    return Math.random().toString(36).slice(2, 10);
}

// ================================================================ UI wiring

function bindUI() {
    $('create-btn').onclick = createRoom;
    $('join-btn').onclick = joinRoom;
    $('code-input').addEventListener('keydown', e => e.key === 'Enter' && joinRoom());
    $('code-input').addEventListener('input', e => e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
    $('local-btn').onclick = startLocal;
    $('leave-btn').onclick = leave;
    $('end-leave-btn').onclick = leave;
    $('start-btn').onclick = () => act({ type: 'start' });
    $('again-btn').onclick = () => act({ type: 'lobby' });
    $('end-map-btn').onclick = () => { S.endHidden = true; render(); };
    $('copy-link-btn').onclick = copyInvite;
    $('local-add-btn').onclick = addLocalPlayer;
    $('local-name-input').addEventListener('keydown', e => e.key === 'Enter' && addLocalPlayer());
    $('pass-btn').onclick = passReady;
    for (const sel of document.querySelectorAll('[data-setting]')) {
        sel.onchange = () => act({ type: 'settings', settings: readSettings() });
    }
    $('search-input').addEventListener('change', e => {
        const c = DATA.countries.find(c => c.name.toLowerCase() === e.target.value.trim().toLowerCase());
        if (c) {
            selectCountry(c.id);
            S.map?.focus(c.id);
            e.target.value = '';
        }
    });
    $('zoom-in').onclick = () => S.map?.zoomBy(1.6);
    $('zoom-out').onclick = () => S.map?.zoomBy(1 / 1.6);
    $('zoom-reset').onclick = () => S.map?.resetZoom();
    document.addEventListener('keydown', e => {
        const v = S.view;
        if (!v || v.phase !== 'question' || v.current?.player !== S.me) return;
        const i = '1234'.indexOf(e.key);
        if (i >= 0) act({ type: 'answer', choice: i });
    });
    window.addEventListener('beforeunload', e => {
        if (S.role === 'host' && S.game && S.game.phase !== 'over') { e.preventDefault(); e.returnValue = ''; }
    });
}

function readSettings() {
    const s = {};
    for (const sel of document.querySelectorAll('[data-setting]')) {
        const k = sel.dataset.setting;
        s[k] = k === 'timer' ? Number(sel.value) : k === 'steal' ? sel.value === 'true' : sel.value;
    }
    return s;
}

function copyInvite() {
    const url = `${location.origin}${location.pathname}?room=${S.lobby.code}`;
    navigator.clipboard?.writeText(url).then(() => toast('Invite link copied'), () => toast(url, 8000));
}

// ================================================================ sessions

function createRoom() {
    const name = myName();
    if (!name) return homeError('Enter your name first.');
    homeError('');
    $('create-btn').disabled = true;
    const code = makeRoomCode();
    S.role = 'host';
    S.me = 'h' + randomId();
    S.lobby = { code, players: [{ id: S.me, name, host: true, connected: true }], settings: { ...E.DEFAULT_SETTINGS } };
    S.peers = new Map(); // peerId -> playerId
    S.link = new HostLink(code, {
        onOpen: () => { $('create-btn').disabled = false; history.replaceState(null, '', `?room=${code}`); broadcast(); },
        onMessage: hostReceive,
        onLeave: hostPeerLeft,
        onError: (msg, err) => {
            $('create-btn').disabled = false;
            if (err?.type === 'unavailable-id') { S.link.close(); createRoom(); return; }
            if (!S.lobby || !document.getElementById('lobby').classList.contains('active')) {
                homeError(msg); reset();
            } else toast(msg, 6000);
        },
    });
}

function joinRoom() {
    const name = myName();
    const code = $('code-input').value.trim().toUpperCase();
    if (!name) return homeError('Enter your name first.');
    if (code.length !== 5) return homeError('Room codes are 5 letters.');
    homeError('Connecting…');
    $('join-btn').disabled = true;
    S.role = 'client';
    let pid = null;
    try { pid = sessionStorage.getItem('terra_pid_' + code); } catch { /* ignore */ }
    S.link = new ClientLink(code, {
        onOpen: () => S.link.send({ type: 'hello', name, pid }),
        onMessage: clientReceive,
        onClose: () => { toast('Lost connection to the host.', 8000); reset(); show('home'); homeError('The host closed the room or the connection dropped.'); },
        onError: msg => { $('join-btn').disabled = false; if (S.role === 'client' && !S.lobby) { homeError(msg); reset(); } else toast(msg, 6000); },
    });
}

function startLocal() {
    const name = myName() || 'Player 1';
    S.role = 'local';
    S.me = 'l' + randomId();
    S.lobby = { code: null, players: [{ id: S.me, name, host: true, connected: true }], settings: { ...E.DEFAULT_SETTINGS } };
    broadcast();
}

function addLocalPlayer() {
    const input = $('local-name-input');
    const name = input.value.trim().slice(0, 16);
    if (!name) return;
    if (S.lobby.players.length >= E.MAX_PLAYERS) return toast(`At most ${E.MAX_PLAYERS} players`);
    S.lobby.players.push({ id: 'l' + randomId(), name: uniqueName(name), host: false, connected: true });
    input.value = '';
    broadcast();
}

function uniqueName(name, exceptId) {
    const taken = new Set(S.lobby.players.filter(p => p.id !== exceptId).map(p => p.name.toLowerCase()));
    let n = name, i = 2;
    while (taken.has(n.toLowerCase())) n = `${name} ${i++}`;
    return n;
}

function leave() {
    if (S.role === 'host' && S.game && S.game.phase !== 'over' && !confirm('Leave? The game ends for everyone.')) return;
    reset();
    history.replaceState(null, '', location.pathname);
    show('home');
}

function reset() {
    S.link?.close();
    Object.assign(S, { role: null, me: null, link: null, lobby: null, game: null, view: null, selected: null, endHidden: false, paused: false, passShownFor: null, lastLogLen: 0 });
    $('join-btn').disabled = false;
    $('create-btn').disabled = false;
    for (const o of document.querySelectorAll('.overlay')) o.classList.add('hidden');
}

function homeError(msg) {
    $('home-error').textContent = msg;
}

// ---------------------------------------------------------------- host side

function hostReceive(peer, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'hello') {
        const name = String(msg.name || 'Player').slice(0, 16);
        let p = msg.pid && S.lobby.players.find(p => p.id === msg.pid);
        if (!p) {
            if (S.game) return S.link.send(peer, { type: 'refused', msg: 'That game has already started.' });
            if (S.lobby.players.length >= E.MAX_PLAYERS) return S.link.send(peer, { type: 'refused', msg: 'The room is full.' });
            p = { id: 'c' + randomId(), name: uniqueName(name), host: false };
            S.lobby.players.push(p);
        }
        p.connected = true;
        S.peers.set(peer, p.id);
        S.link.send(peer, { type: 'welcome', id: p.id, code: S.lobby.code });
        broadcast();
        return;
    }
    if (msg.type === 'act') {
        const pid = S.peers.get(peer);
        if (pid) hostAct(pid, msg.action || {});
    }
}

function hostPeerLeft(peer) {
    const pid = S.peers.get(peer);
    S.peers.delete(peer);
    const p = S.lobby?.players.find(p => p.id === pid);
    if (!p) return;
    if (S.game) {
        p.connected = false;
        toast(`${p.name} disconnected`);
    } else {
        S.lobby.players = S.lobby.players.filter(x => x !== p);
    }
    broadcast();
}

function isHostPlayer(pid) {
    return S.role === 'local' || S.lobby.players.find(p => p.id === pid)?.host;
}

// Every action from any player goes through here (host and local only).
function hostAct(pid, a) {
    const g = S.game;
    let res = { ok: true };
    const now = Date.now();
    switch (a.type) {
        case 'settings':
            if (!isHostPlayer(pid) || g) return;
            S.lobby.settings = { ...S.lobby.settings, ...sanitizeSettings(a.settings) };
            break;
        case 'start':
            if (!isHostPlayer(pid) || g) return;
            if (S.lobby.players.length < E.MIN_PLAYERS) return reply(pid, `Need at least ${E.MIN_PLAYERS} players.`);
            S.game = E.createGame(S.lobby.players, S.lobby.settings, { questions: DATA.questions, neighbours: DATA.neighbours }, Date.now(), now);
            S.endHidden = false;
            break;
        case 'lobby':
            if (!isHostPlayer(pid) || !g || g.phase !== 'over') return;
            S.game = null;
            S.view = null;
            // drop players who left during the game
            S.lobby.players = S.lobby.players.filter(p => p.connected !== false);
            break;
        case 'chooseMode':
            if (!g) return;
            res = E.chooseMode(g, pid, a.key, now);
            break;
        case 'pick':
            if (!g) return;
            res = E.pick(g, pid, String(a.cid), now);
            break;
        case 'answer':
            if (!g) return;
            res = E.answer(g, pid, Number(a.choice), now);
            break;
        default:
            return;
    }
    if (!res.ok) return reply(pid, res.error);
    broadcast();
}

function sanitizeSettings(s = {}) {
    const out = {};
    if (['short', 'standard', 'long'].includes(s.length)) out.length = s.length;
    if (['easy', 'normal', 'hard'].includes(s.difficulty)) out.difficulty = s.difficulty;
    if ([10, 20, 30].includes(s.timer)) out.timer = s.timer;
    if (typeof s.steal === 'boolean') out.steal = s.steal;
    return out;
}

function reply(pid, msg) {
    if (pid === S.me || S.role === 'local') return toast(msg);
    for (const [peer, id] of S.peers) if (id === pid) S.link.send(peer, { type: 'toast', msg });
}

function lobbyMsg() {
    return { type: 'lobby', lobby: { code: S.lobby.code, players: S.lobby.players.map(({ id, name, host, connected }) => ({ id, name, host, connected })), settings: S.lobby.settings, inGame: !!S.game } };
}

// Send everyone what they may see, then redraw our own screen.
function broadcast() {
    const g = S.game;
    if (S.role === 'host') {
        const base = lobbyMsg();
        for (const [peer, pid] of S.peers) {
            S.link.send(peer, base);
            if (g) S.link.send(peer, { type: 'view', view: decorate(E.viewFor(g, pid)), now: Date.now() });
        }
    }
    if (g) {
        if (S.role === 'local') S.me = localActor(g);
        S.view = decorate(E.viewFor(g, S.role === 'local' && g.phase === 'over' ? '__all__' : S.me));
    } else {
        S.view = null;
    }
    S.clockOffset = 0;
    render();
}

// connection status rides along with the view
function decorate(view) {
    const conn = Object.fromEntries(S.lobby.players.map(p => [p.id, p.connected !== false]));
    view.players.forEach(p => p.connected = conn[p.id] ?? true);
    return view;
}

function localActor(g) {
    if (g.phase === 'choose_mode') return g.modeChooser;
    if (g.phase === 'over') return S.me;
    return E.currentPlayer(g);
}

// Background tabs throttle timers heavily, which would freeze the host's game.
// A worker's timer keeps ticking, so the clock runs there when possible.
function startClock() {
    try {
        const src = 'setInterval(() => postMessage(0), 200);';
        const worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        worker.onmessage = clock;
    } catch {
        setInterval(clock, 200);
    }
}

function clock() {
    const g = S.game;
    if (!g || S.paused) return;
    const now = Date.now();
    // don't make everyone wait 45 s for a player who has left
    if (g.phase === 'pick' || g.phase === 'choose_mode') {
        const waitingOn = g.phase === 'pick' ? E.currentPlayer(g) : g.modeChooser;
        const p = S.lobby.players.find(p => p.id === waitingOn);
        if (p && p.connected === false && g.deadline - now > 3000) g.deadline = now + 3000;
    }
    if (E.tick(g, now)) broadcast();
}

function passReady() {
    S.paused = false;
    $('pass-overlay').classList.add('hidden');
    const g = S.game;
    if (g && (g.phase === 'pick' || g.phase === 'choose_mode')) {
        g.deadline = Date.now() + (g.phase === 'pick' ? E.PICK_SECONDS : E.MODE_PICK_SECONDS) * 1000;
    }
    broadcast();
}

// ---------------------------------------------------------------- client side

function clientReceive(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
        case 'welcome':
            S.me = msg.id;
            try { sessionStorage.setItem('terra_pid_' + msg.code, msg.id); } catch { /* ignore */ }
            history.replaceState(null, '', `?room=${msg.code}`);
            homeError('');
            break;
        case 'refused':
            homeError(msg.msg);
            reset();
            return;
        case 'lobby':
            S.lobby = msg.lobby;
            if (!msg.lobby.inGame) S.view = null;
            break;
        case 'view':
            S.view = msg.view;
            S.clockOffset = msg.now - Date.now();
            break;
        case 'toast':
            toast(msg.msg);
            return;
    }
    render();
}

function act(action) {
    if (S.role === 'client') S.link.send({ type: 'act', action });
    else hostAct(S.me, action);
}

// ================================================================ rendering

function render() {
    if (!S.lobby) return;
    if (!S.view) {
        renderLobby();
        show('lobby');
        return;
    }
    show('game');
    renderGame();
}

function renderLobby() {
    const L = S.lobby;
    const amHost = S.role === 'local' || L.players.find(p => p.id === S.me)?.host;
    $('lobby-kind').textContent = S.role === 'local' ? 'Pass & play' : 'Room code';
    $('room-code').textContent = S.role === 'local' ? 'One device' : L.code;
    $('copy-link-btn').classList.toggle('hidden', S.role === 'local');
    $('local-add').classList.toggle('hidden', S.role !== 'local');
    $('player-count').textContent = `${L.players.length}/${E.MAX_PLAYERS}`;
    $('lobby-players').innerHTML = L.players.map((p, i) => `
        <li><span class="swatch" style="background:${E.COLORS[i % E.COLORS.length]}"></span>
        <span class="pname">${esc(p.name)}${p.id === S.me && S.role !== 'local' ? ' <span class="dim">(you)</span>' : ''}</span>
        ${p.host && S.role !== 'local' ? '<span class="tag">host</span>' : ''}
        ${S.role === 'local' && L.players.length > 1 ? `<button class="btn tiny" data-remove="${p.id}">✕</button>` : ''}</li>`).join('');
    for (const b of document.querySelectorAll('[data-remove]')) {
        b.onclick = () => { S.lobby.players = S.lobby.players.filter(p => p.id !== b.dataset.remove); if (!S.lobby.players.some(p => p.id === S.me)) S.me = S.lobby.players[0].id; broadcast(); };
    }
    for (const sel of document.querySelectorAll('[data-setting]')) {
        sel.value = String(L.settings[sel.dataset.setting]);
        sel.disabled = !amHost;
    }
    const enough = L.players.length >= E.MIN_PLAYERS;
    $('start-btn').classList.toggle('hidden', !amHost);
    $('start-btn').disabled = !enough;
    $('lobby-msg').textContent = !amHost ? 'Waiting for the host to start…'
        : enough ? '' : S.role === 'local' ? 'Add at least one more player.' : 'Share the code or invite link. You need at least 2 players.';
}

// ---------------------------------------------------------------- game screen

let mapReady = false;
function ensureMap() {
    if (mapReady) return;
    mapReady = true;
    requestAnimationFrame(() => {
        S.map = new WorldMap($('map'), DATA.world, {
            inGame: id => !!DATA.questions[id],
            areaOf: id => rawStat('area', id),
            onHover: (id, e) => { S.hover = id; tooltip(id, e); },
            onClick: id => selectCountry(id),
        });
        $('map').addEventListener('click', () => { S.selected = null; renderGame(); });
        renderGame();
    });
}

function selectCountry(id) {
    S.selected = id;
    renderGame();
}

function viewMode(v) {
    if (v.mode === 'mixed') return v.roundMode;
    if (v.mode === 'mystery') return v.hiddenMode; // null until the end
    return v.mode;
}

function playerById(v, id) {
    return v.players.find(p => p.id === id);
}

function countryInfo(v, id) {
    const key = viewMode(v);
    const info = { name: NAME[id], owner: v.owners[id] ? playerById(v, v.owners[id]) : null, fortified: !!v.fortified[id], blocked: v.blocked[id] || 0 };
    if (v.mode === 'napoleon') {
        info.value = pts(1);
        const region = Object.entries(REGIONS).find(([, ids]) => ids.includes(id));
        if (region) info.extra = `Region: ${region[0]} (${region[1].length} countries, +${region[1].length * 2} bonus)`;
        info.tier = tierByRank('napoleon')[id];
    } else if (key && (v.mode !== 'mystery' || v.phase === 'over')) {
        const m = MODE_BY_KEY[key];
        const raw = m.reverse ? rawStat(m.stat, id) : modeValues(key)[id];
        if (v.mode === 'mixed') {
            info.value = pts(sharePoints(key, id));
            info.extra = `${m.name}: ${formatValue(key, modeValues(key)[id])}`;
        } else {
            info.value = formatValue(key, modeValues(key)[id]);
            if (m.reverse) info.extra = `${m.stat === 'area' ? 'Area' : 'Density'}: ${formatNumber(raw)} ${m.stat === 'area' ? 'km²' : 'per km²'}`;
        }
        if (v.owners[id] && v.points[id] !== undefined && v.mode === 'mixed') info.value = `${v.points[id]} pts (claimed)`;
        info.tier = tierByRank(key)[id];
    }
    if (info.tier) {
        const shift = { easy: -1, normal: 0, hard: 1 }[v.settings.difficulty] || 0;
        info.tier = Math.max(1, Math.min(4, info.tier + shift));
    }
    if (info.owner) info.tier = 4; // steals are always Expert
    return info;
}

function tooltip(id, e) {
    const tip = $('tooltip');
    if (!id || !S.view) return tip.classList.add('hidden');
    const i = countryInfo(S.view, id);
    tip.innerHTML = `<b>${esc(i.name)}</b>
        ${i.value ? `<div>${esc(i.value)}</div>` : ''}
        ${i.extra ? `<div class="dim">${esc(i.extra)}</div>` : ''}
        ${i.owner ? `<div><span class="swatch" style="background:${i.owner.color}"></span>${esc(i.owner.name)}${i.fortified ? ' · 🛡️ safe' : ''}</div>` : ''}
        ${i.tier ? `<div class="dim">${i.owner ? 'Steal: ' : ''}${TIER_NAMES[i.tier]} question</div>` : ''}
        ${i.blocked ? `<div class="warn">🔒 locked for ${i.blocked} turn${i.blocked > 1 ? 's' : ''}</div>` : ''}`;
    const r = $('map-wrap').getBoundingClientRect();
    let x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
    tip.classList.remove('hidden');
    if (x + tip.offsetWidth > r.width) x -= tip.offsetWidth + 28;
    if (y + tip.offsetHeight > r.height) y -= tip.offsetHeight + 28;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
}

function renderGame() {
    const v = S.view;
    if (!v) return;
    const me = playerById(v, S.me);
    const turnId = v.order[v.turn];
    const myTurn = turnId === S.me;

    // pass-and-play: hand the device over before a new player's private turn
    if (S.role === 'local' && (v.phase === 'pick' || v.phase === 'choose_mode')) {
        const actor = v.phase === 'choose_mode' ? v.modeChooser : turnId;
        const key = `${actor}:${v.round}:${v.turn}:${v.phase}`;
        if (S.passShownFor !== key && S.lobby.players.length > 1) {
            S.passShownFor = key;
            S.paused = true;
            $('pass-name').textContent = playerById(v, actor).name;
            $('pass-overlay').classList.remove('hidden');
        }
    }

    // HUD ------------------------------------------------------------
    const m = MODE_BY_KEY[v.mode];
    let modeHtml = m ? `<span class="mode-icon">${m.icon}</span><div><div class="mode-name">${esc(m.name)}</div>` : '<div><div class="mode-name">Choosing mode…</div>';
    if (v.mode === 'mixed' && v.roundMode) modeHtml += `<div class="dim small">This round: ${MODE_BY_KEY[v.roundMode].icon} ${esc(MODE_BY_KEY[v.roundMode].name)}</div>`;
    else if (v.mode === 'mystery') modeHtml += `<div class="dim small">${v.hiddenMode ? 'It was ' + esc(MODE_BY_KEY[v.hiddenMode].name) : 'Secret scoring'}</div>`;
    else if (m) modeHtml += `<div class="dim small">Round ${v.round}</div>`;
    $('hud-mode').innerHTML = modeHtml + '</div>';

    const turnP = playerById(v, turnId);
    let turnText = '';
    if (v.phase === 'choose_mode') turnText = v.modeChooser === S.me ? 'You pick the gamemode!' : `${esc(playerById(v, v.modeChooser).name)} is picking the gamemode…`;
    else if (v.phase === 'pick') turnText = myTurn ? '<b>Your turn</b> — pick a country' : `<span class="swatch" style="background:${turnP.color}"></span>${esc(turnP.name)} is choosing…`;
    else if (v.phase === 'question') turnText = myTurn ? '<b>Answer!</b>' : `${esc(turnP.name)} is answering on ${esc(NAME[v.current.cid])}…`;
    else if (v.phase === 'reveal') turnText = v.current.correct ? `${esc(turnP.name)} ${v.current.steal ? 'stole' : 'claimed'} ${esc(NAME[v.current.cid])}!` : `${esc(turnP.name)} missed ${esc(NAME[v.current.cid])}`;
    else if (v.phase === 'over') turnText = `${esc(playerById(v, v.winner).name)} wins!`;
    $('hud-turn').innerHTML = turnText;

    if (me && v.mode) {
        if (me.score === null) {
            $('hud-score').innerHTML = `<div class="dim small">Your score</div><div class="score-big">???</div>`;
        } else {
            const pct = v.target ? Math.min(100, 100 * me.score / v.target) : 0;
            const fmt = x => (v.mode === 'napoleon' || v.mode === 'mixed') ? pts(x) : formatValue(v.mode, x);
            $('hud-score').innerHTML = `<div class="dim small">Your score · goal ${esc(fmt(v.target))}</div>
                <div class="score-big">${esc(fmt(me.score))}</div>
                <div class="progress"><div style="width:${pct}%;background:${me.color}"></div></div>`;
        }
    } else $('hud-score').innerHTML = '';

    // map ------------------------------------------------------------
    if (S.map) {
        const key = viewMode(v);
        const tiers = v.mode === 'napoleon' ? null : key && v.mode !== 'mystery' ? tierByRank(key) : null;
        const frontier = new Set(v.frontier || []);
        const owner = Object.fromEntries(v.players.map(p => [p.id, p]));
        S.map.paint(id => {
            const cls = [];
            let fill = '#24324a';
            if (v.owners[id]) fill = owner[v.owners[id]].color;
            else if (tiers) fill = TIER_FILL[tiers[id] || 1];
            if (v.fortified[id]) cls.push('fortified');
            if (v.blocked[id]) cls.push('blocked');
            if (frontier.has(id)) cls.push('frontier');
            if (id === S.selected) cls.push('selected');
            if (v.current && id === v.current.cid && (v.phase === 'question' || v.phase === 'reveal')) cls.push('active');
            return { fill, cls: cls.join(' ') };
        });
    }
    $('legend').innerHTML = v.mode && v.mode !== 'mystery' && v.mode !== 'napoleon'
        ? `<span>Question:</span>${[1, 2, 3, 4].map(t => `<span><i style="background:${TIER_FILL[t]}"></i>${TIER_NAMES[t]}</span>`).join('')}`
        : v.mode === 'napoleon' ? '<span><i class="frontier-key"></i>Your frontier</span>' : '';

    renderPickCard(v, myTurn);

    // players --------------------------------------------------------
    $('game-players').innerHTML = v.order.map(id => {
        const p = playerById(v, id);
        const score = p.score === null ? '???' : v.mode === 'napoleon' || v.mode === 'mixed' ? formatNumber(p.score) : formatValue(v.mode, p.score);
        return `<li class="${id === turnId && v.phase !== 'over' ? 'turn' : ''}">
            <span class="swatch" style="background:${p.color}"></span>
            <span class="pname">${esc(p.name)}${id === S.me && S.role !== 'local' ? ' <span class="dim">(you)</span>' : ''}${p.connected === false ? ' <span class="warn">offline</span>' : ''}</span>
            <span class="pstat">${p.countries} 🏳️</span>
            <span class="pscore">${esc(v.mode ? score : '')}</span></li>`;
    }).join('');

    // feed -----------------------------------------------------------
    $('log').innerHTML = [...v.log].reverse().map(e => `<li>${logLine(v, e)}</li>`).join('');

    renderOverlays(v, myTurn);
}

function logLine(v, e) {
    const pn = id => { const p = playerById(v, id); return p ? `<span style="color:${p.color}">${esc(p.name)}</span>` : 'Someone'; };
    if (e.t === 'mode') return `${e.by === '__host_timeout__' ? 'Time ran out, so a random mode was drawn' : pn(e.by) + ' chose'}: <b>${esc(MODE_BY_KEY[e.mode].name)}</b>`;
    if (e.t === 'skip') return `${pn(e.player)} ${e.reason === 'stuck' ? 'had no legal move' : 'ran out of time'}`;
    if (e.t === 'answer') {
        if (e.correct && e.steal) return `${pn(e.player)} stole <b>${esc(NAME[e.cid])}</b> from ${pn(e.from)}`;
        if (e.correct) return `${pn(e.player)} claimed <b>${esc(NAME[e.cid])}</b>`;
        return `${pn(e.player)} missed ${esc(NAME[e.cid])}${e.steal ? ' (steal)' : ''}`;
    }
    return '';
}

function renderPickCard(v, myTurn) {
    const card = $('pick-card');
    const id = S.selected;
    if (v.phase === 'over') {
        card.innerHTML = `<button class="btn primary wide" id="show-end-btn">Show results</button>`;
        $('show-end-btn').onclick = () => { S.endHidden = false; render(); };
        return;
    }
    if (!id) {
        card.innerHTML = myTurn && v.phase === 'pick'
            ? `<div class="pick-hint">Click a country to see what it's worth${v.settings.steal ? ' — or steal one!' : '.'}</div>`
            : '<div class="dim small">Click any country for details.</div>';
        return;
    }
    const i = countryInfo(v, id);
    let action = '';
    if (myTurn && v.phase === 'pick') {
        const problem = localProblem(v, id);
        action = problem ? `<div class="warn small">${esc(problem)}</div>`
            : `<button class="btn primary wide" id="claim-btn">${i.owner ? '⚔️ Steal it' : '🚩 Claim it'} — ${TIER_NAMES[i.tier] || 'random'} question</button>`;
    }
    card.innerHTML = `<div class="pick-name">${esc(i.name)}</div>
        ${i.value ? `<div class="pick-value">${esc(i.value)}</div>` : '<div class="dim small">Value secret until the end</div>'}
        ${i.extra ? `<div class="dim small">${esc(i.extra)}</div>` : ''}
        ${i.owner ? `<div class="small"><span class="swatch" style="background:${i.owner.color}"></span>Owned by ${esc(i.owner.name)}${i.fortified ? ' · 🛡️ can\'t be stolen' : ''}</div>` : ''}
        ${action}`;
    $('claim-btn')?.addEventListener('click', () => { act({ type: 'pick', cid: id }); });
}

// Mirrors engine.pickProblem with the information a player has.
function localProblem(v, id) {
    if (!DATA.questions[id]) return 'Not in the game';
    if (v.blocked[id]) return `You're locked out of this country for ${v.blocked[id]} more turn${v.blocked[id] > 1 ? 's' : ''}.`;
    const owner = v.owners[id];
    if (owner === S.me) return 'You already own it.';
    if (owner) {
        if (!v.settings.steal) return 'Stealing is turned off.';
        if (v.fortified[id]) return 'Already stolen once — it\'s safe now.';
        return null;
    }
    if (v.frontier && v.frontier.length && !v.frontier.includes(id)) return 'Napoleon: expand into a country bordering your empire (highlighted).';
    return null;
}

function renderOverlays(v, myTurn) {
    // mode choice
    const modeOv = $('mode-overlay');
    if (v.phase === 'choose_mode') {
        const chooser = playerById(v, v.modeChooser);
        const mine = v.modeChooser === S.me;
        $('mode-title').textContent = mine ? 'You pick the gamemode' : `${chooser.name} is picking the gamemode`;
        $('mode-sub').textContent = mine ? 'It decides what every country is worth. Choose wisely — or go Mystery.' : 'Here are the options…';
        if (modeOv.dataset.for !== String(mine)) {
            modeOv.dataset.for = String(mine);
            const groups = [...new Set(MODES.map(m => m.group))];
            $('mode-grid').innerHTML = groups.map(gname => `<h4>${esc(gname)}</h4><div class="mode-row">${MODES.filter(m => m.group === gname).map(m =>
                `<button class="mode-card" data-mode="${m.key}" ${mine ? '' : 'disabled'}><span class="mode-icon">${m.icon}</span><b>${esc(m.name)}</b><span class="dim small">${esc(m.desc)}</span></button>`).join('')}</div>`).join('');
            for (const b of modeOv.querySelectorAll('[data-mode]')) b.onclick = () => act({ type: 'chooseMode', key: b.dataset.mode });
        }
        modeOv.classList.remove('hidden');
    } else {
        modeOv.classList.add('hidden');
        delete modeOv.dataset.for;
    }

    // question
    const qOv = $('question-overlay');
    if ((v.phase === 'question' || v.phase === 'reveal') && v.current) {
        const c = v.current;
        const asker = playerById(v, c.player);
        const mine = c.player === S.me;
        const qKey = `${c.cid}:${c.q}`;
        $('q-country').textContent = (c.steal ? '⚔️ ' : '🚩 ') + NAME[c.cid];
        $('q-meta').textContent = `${CATEGORY_NAMES[c.category] || c.category} · ${TIER_NAMES[c.difficulty]}${c.steal ? ' · steal attempt' : ''}`;
        $('q-who').innerHTML = mine ? '<b>Your question</b>' : `<span class="swatch" style="background:${asker.color}"></span>${esc(asker.name)}`;
        $('q-text').textContent = c.q;
        if (qOv.dataset.q !== qKey) {
            qOv.dataset.q = qKey;
            $('q-choices').innerHTML = c.choices.map((ch, i) => `<button class="choice" data-i="${i}"><span class="key">${i + 1}</span>${esc(ch)}</button>`).join('');
            for (const b of qOv.querySelectorAll('.choice')) b.onclick = () => act({ type: 'answer', choice: Number(b.dataset.i) });
        }
        const buttons = qOv.querySelectorAll('.choice');
        buttons.forEach((b, i) => {
            b.disabled = !mine || v.phase !== 'question';
            b.classList.toggle('correct', v.phase === 'reveal' && i === c.answer);
            b.classList.toggle('wrong', v.phase === 'reveal' && i === c.choice && !c.correct);
        });
        let result = '';
        if (v.phase === 'reveal') {
            const who = mine ? 'You' : asker.name;
            const head = c.correct ? `✅ ${esc(who)} ${c.steal ? 'stole' : 'claimed'} ${esc(NAME[c.cid])}!` :
                c.timedOut ? `⏰ Time's up!` : `❌ Wrong — ${esc(NAME[c.cid])} stays ${c.steal ? 'with its owner' : 'free'}.`;
            const gain = c.correct && mine && c.gained !== null && v.mode !== 'mystery'
                ? `<div class="gain">+${esc(v.mode === 'napoleon' || v.mode === 'mixed' ? pts(c.gained) : formatValue(v.mode, c.gained))}</div>` : '';
            result = `<div class="result-head ${c.correct ? 'good' : 'bad'}">${head}</div>${gain}${c.fact ? `<div class="fact">💡 ${esc(c.fact)}</div>` : ''}`;
        } else if (!mine) {
            result = `<div class="dim small">Play along — only ${esc(asker.name)} can answer.</div>`;
        }
        $('q-result').innerHTML = result;
        qOv.classList.remove('hidden');
    } else {
        qOv.classList.add('hidden');
        delete qOv.dataset.q;
    }

    // end
    const endOv = $('end-overlay');
    if (v.phase === 'over' && !S.endHidden) {
        const winner = playerById(v, v.winner);
        const unitFmt = x => v.mode === 'napoleon' || v.mode === 'mixed' || v.mode === 'mystery' ? pts(x) : formatValue(v.mode, x);
        const mysteryFmt = x => formatValue(v.hiddenMode, x);
        $('end-title').textContent = winner.id === S.me && S.role !== 'local' ? '🏆 You win!' : `🏆 ${winner.name} wins!`;
        const why = { target: 'reached the target', rounds: `had the most after ${v.maxRounds} rounds`, no_countries: 'led when the map ran out' }[v.endReason] || '';
        $('end-sub').innerHTML = `${esc(winner.name)} ${why}.` + (v.mode === 'mystery' ? ` The secret mode was <b>${esc(MODE_BY_KEY[v.hiddenMode].name)}</b> ${MODE_BY_KEY[v.hiddenMode].icon}` : '');
        const ranked = [...v.players].sort((a, b) => b.score - a.score || b.countries - a.countries);
        $('end-ranking').innerHTML = ranked.map(p => `<li><span class="swatch" style="background:${p.color}"></span>
            <span class="pname">${esc(p.name)}</span><span class="dim">${p.countries} countries</span>
            <b>${esc(v.mode === 'mystery' ? mysteryFmt(p.score) : unitFmt(p.score))}</b>
            ${p.bonuses?.length ? `<div class="dim small">Bonuses: ${p.bonuses.map(b => esc(b.name)).join(', ')}</div>` : ''}</li>`).join('');
        const amHost = S.role !== 'client';
        $('again-btn').classList.toggle('hidden', !amHost);
        endOv.classList.remove('hidden');
    } else {
        endOv.classList.add('hidden');
    }
}

// smooth timer bars between network updates
function animateTimers() {
    const v = S.view;
    if (v && v.deadline) {
        const total = v.phase === 'question' ? v.settings.timer * 1000 : v.phase === 'reveal' ? E.REVEAL_SECONDS * 1000
            : v.phase === 'choose_mode' ? E.MODE_PICK_SECONDS * 1000 : E.PICK_SECONDS * 1000;
        const left = Math.max(0, v.deadline - (Date.now() + S.clockOffset));
        const pct = S.paused ? 100 : Math.min(100, 100 * left / total);
        for (const id of ['hud-timer', 'q-timer']) {
            const bar = $(id).firstElementChild;
            bar.style.width = pct + '%';
            bar.classList.toggle('low', pct < 25 && v.phase !== 'reveal');
        }
        $('hud-timer').title = `${Math.ceil(left / 1000)} s`;
    }
    requestAnimationFrame(animateTimers);
}

boot();
