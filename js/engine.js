// TERRA game engine. Runs only on the host; clients receive filtered views.
// Pure logic: no DOM, no timers, no network. Time is passed in as `now` (ms).

import { MODE_BY_KEY, DATA_MODES, REGIONS, modeValues, sharePoints, targetFor, tierByRank } from './modes.js';

export const PICK_SECONDS = 45;
export const MODE_PICK_SECONDS = 45;
export const REVEAL_SECONDS = 5;
export const BLOCK_TURNS = 3;        // turns you're locked out of a country after a wrong answer
export const MAX_ROUNDS = 40;        // safety net if nobody reaches the target
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const COLORS = ['#f97316', '#22c55e', '#a855f7', '#eab308', '#ec4899', '#06b6d4'];

const DIFF_SHIFT = { easy: -1, normal: 0, hard: 1 };

export const DEFAULT_SETTINGS = {
    length: 'standard',    // short | standard | long  (sets the target score)
    difficulty: 'normal',  // easy | normal | hard     (shifts question tiers)
    timer: 20,             // seconds to answer
    steal: true,
};

// ---------------------------------------------------------------- helpers

function rng(seed) {
    // mulberry32: deterministic so tests are reproducible
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffle(arr, rand) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// ------------------------------------------------------------------ setup

/**
 * @param players  [{id, name}]
 * @param data     {questions: {cid: {name, questions: [...]}}, neighbours: {cid: [cid]}}
 */
export function createGame(players, settings, data, seed = Date.now(), now = Date.now()) {
    if (players.length < MIN_PLAYERS) throw new Error(`Need at least ${MIN_PLAYERS} players`);
    if (players.length > MAX_PLAYERS) throw new Error(`At most ${MAX_PLAYERS} players`);
    const rand = rng(seed);
    const order = shuffle(players.map(p => p.id), rand);
    const g = {
        seed: Math.floor(rand() * 2 ** 31),
        settings: { ...DEFAULT_SETTINGS, ...settings },
        players: players.map((p, i) => ({ id: p.id, name: p.name, color: COLORS[i % COLORS.length] })),
        order,
        turn: 0,                 // index into order
        round: 1,
        phase: 'choose_mode',
        modeChooser: order[Math.floor(rand() * order.length)],
        mode: null,              // the key players see: a data mode, 'napoleon', 'mixed' or 'mystery'
        hiddenMode: null,        // the real mode behind 'mystery'
        roundMode: null,         // the current round's mode in 'mixed'
        target: null,
        owners: {},              // cid -> playerId
        points: {},              // cid -> points the country is worth to its owner
        fortified: {},           // cid -> true once stolen; can't be stolen again
        blocked: {},             // playerId -> {cid: turns left}
        used: {},                // cid -> [question indices already asked]
        current: null,           // the question in play
        deadline: now + MODE_PICK_SECONDS * 1000,
        log: [],
        winner: null,
        endReason: null,
    };
    g._data = data;
    return g;
}

export function attachData(g, data) {
    g._data = data;
    return g;
}

// The mode that decides values right now.
export function activeMode(g) {
    if (g.mode === 'mystery') return g.hiddenMode;
    if (g.mode === 'mixed') return g.roundMode;
    return g.mode;
}

function nextRand(g) {
    const r = rng(g.seed)();
    g.seed = Math.floor(r * 2 ** 31) + 1;
    return r;
}

export function currentPlayer(g) {
    return g.order[g.turn];
}

// ------------------------------------------------------------------ scores

export function regionBonuses(g, playerId) {
    const done = [];
    for (const [name, ids] of Object.entries(REGIONS)) {
        if (ids.every(id => g.owners[id] === playerId)) done.push({ name, bonus: ids.length * 2 });
    }
    return done;
}

export function scoreOf(g, playerId) {
    let s = 0;
    for (const [cid, owner] of Object.entries(g.owners)) {
        if (owner === playerId) s += g.points[cid] || 0;
    }
    if (g.mode === 'napoleon') s += regionBonuses(g, playerId).reduce((a, r) => a + r.bonus, 0);
    return Math.round(s * 1000) / 1000;
}

// What claiming this country is worth right now.
export function claimValue(g, cid) {
    if (g.mode === 'napoleon') return 1;
    if (g.mode === 'mixed') return sharePoints(g.roundMode, cid);
    return modeValues(activeMode(g))[cid] ?? 0;
}

// ------------------------------------------------------------------- rules

export function isBlocked(g, playerId, cid) {
    return (g.blocked[playerId]?.[cid] || 0) > 0;
}

// Napoleon: once you own land you must expand into a neighbour, if any neighbour is free.
export function napoleonFrontier(g, playerId) {
    const mine = Object.keys(g.owners).filter(c => g.owners[c] === playerId);
    if (!mine.length) return null;
    const nb = g._data.neighbours || {};
    const front = new Set();
    for (const c of mine) {
        for (const n of nb[c] || []) {
            if (!g.owners[n] && !isBlocked(g, playerId, n) && g._data.questions[n]) front.add(n);
        }
    }
    return front.size ? front : null;
}

// Why a pick isn't allowed, or null if it is.
export function pickProblem(g, playerId, cid) {
    if (g.phase !== 'pick') return 'Not picking right now';
    if (currentPlayer(g) !== playerId) return 'Not your turn';
    if (!g._data.questions[cid]) return 'That country is not in the game';
    if (isBlocked(g, playerId, cid)) return `You're locked out of that country for ${g.blocked[playerId][cid]} more turn(s)`;
    const owner = g.owners[cid];
    if (owner === playerId) return 'You already own it';
    if (owner) {
        if (!g.settings.steal) return 'Stealing is turned off';
        if (g.fortified[cid]) return 'That country has already been stolen once and is safe now';
        return null;
    }
    if (g.mode === 'napoleon') {
        const front = napoleonFrontier(g, playerId);
        if (front && !front.has(cid)) return 'Napoleon: expand into a country bordering your empire';
    }
    return null;
}

function pickTier(g, cid, steal) {
    if (steal) return 4;
    let tier;
    if (g.mode === 'mystery') {
        tier = 1 + Math.floor(nextRand(g) * 4); // a rank-based tier would leak the secret mode
    } else {
        tier = tierByRank(activeMode(g))[cid] || 1;
    }
    tier += DIFF_SHIFT[g.settings.difficulty] || 0;
    return Math.max(1, Math.min(4, tier));
}

function chooseQuestion(g, cid, tier) {
    const qs = g._data.questions[cid].questions;
    const used = new Set(g.used[cid] || []);
    let options = [];
    // the closest tier that still has unused questions, preferring harder on ties
    for (const d of [0, 1, -1, 2, -2, 3, -3]) {
        options = qs.map((q, i) => i).filter(i => !used.has(i) && qs[i].difficulty === tier + d);
        if (options.length) break;
    }
    if (!options.length) {
        // every question for this country has been used: allow repeats
        g.used[cid] = [];
        options = qs.map((q, i) => i);
    }
    const qi = options[Math.floor(nextRand(g) * options.length)];
    (g.used[cid] = g.used[cid] || []).push(qi);
    return qi;
}

// ----------------------------------------------------------------- actions
// Each returns {ok, error?}. The host calls these and then broadcasts views.

export function chooseMode(g, playerId, key, now = Date.now()) {
    if (g.phase !== 'choose_mode') return { ok: false, error: 'Mode already chosen' };
    if (playerId !== g.modeChooser && playerId !== '__host_timeout__') return { ok: false, error: 'Not your pick' };
    if (!MODE_BY_KEY[key]) return { ok: false, error: 'Unknown mode' };
    g.mode = key;
    if (key === 'mystery') g.hiddenMode = DATA_MODES[Math.floor(nextRand(g) * DATA_MODES.length)];
    if (key === 'mixed') g.roundMode = DATA_MODES[Math.floor(nextRand(g) * DATA_MODES.length)];
    g.target = targetFor(key === 'mystery' ? g.hiddenMode : key, g.settings.length);
    g.log.push({ t: 'mode', by: playerId, mode: key });
    startTurn(g, now);
    return { ok: true };
}

function startTurn(g, now) {
    g.phase = 'pick';
    g.current = null;
    g.deadline = now + PICK_SECONDS * 1000;
    // nothing left for this player? skip them (the game ends if nobody can move)
    if (!hasAnyPick(g, currentPlayer(g))) {
        if (g.order.every(p => !hasAnyPick(g, p))) return endGame(g, 'no_countries');
        g.log.push({ t: 'skip', player: currentPlayer(g), reason: 'stuck' });
        endTurn(g, now);
    }
}

export function hasAnyPick(g, playerId) {
    return Object.keys(g._data.questions).some(cid => {
        const saved = g.phase, savedTurn = g.turn;
        g.phase = 'pick';
        g.turn = g.order.indexOf(playerId);
        const ok = pickProblem(g, playerId, cid) === null;
        g.phase = saved;
        g.turn = savedTurn;
        return ok;
    });
}

export function pick(g, playerId, cid, now = Date.now()) {
    const problem = pickProblem(g, playerId, cid);
    if (problem) return { ok: false, error: problem };
    const steal = !!g.owners[cid];
    const tier = pickTier(g, cid, steal);
    const qi = chooseQuestion(g, cid, tier);
    g.current = { player: playerId, cid, qi, steal, tier, choice: null, correct: null, timedOut: false };
    g.phase = 'question';
    g.deadline = now + g.settings.timer * 1000;
    return { ok: true };
}

export function answer(g, playerId, choice, now = Date.now()) {
    if (g.phase !== 'question') return { ok: false, error: 'No question in play' };
    if (g.current.player !== playerId) return { ok: false, error: 'Not your question' };
    const late = now > g.deadline + 1500; // a little grace for network lag
    resolve(g, late ? null : choice, now);
    return { ok: true };
}

function resolve(g, choice, now) {
    const cur = g.current;
    const q = g._data.questions[cur.cid].questions[cur.qi];
    cur.choice = choice;
    cur.timedOut = choice === null;
    cur.correct = choice === q.answer;
    const pid = cur.player;
    const prevOwner = g.owners[cur.cid] || null;
    if (cur.correct) {
        if (!prevOwner) g.points[cur.cid] = claimValue(g, cur.cid);
        g.owners[cur.cid] = pid;
        if (prevOwner) g.fortified[cur.cid] = true;
        cur.gained = g.points[cur.cid];
    } else {
        (g.blocked[pid] = g.blocked[pid] || {})[cur.cid] = BLOCK_TURNS + 1; // +1: this turn's decrement
    }
    g.log.push({ t: 'answer', player: pid, cid: cur.cid, correct: cur.correct, steal: cur.steal, from: prevOwner, round: g.round });
    g.phase = 'reveal';
    g.deadline = now + REVEAL_SECONDS * 1000;
    if (cur.correct && scoreOf(g, pid) >= g.target) {
        g.pendingWinner = pid;
    }
}

export function endTurn(g, now = Date.now()) {
    if (g.pendingWinner) return endGame(g, 'target', g.pendingWinner);
    const pid = currentPlayer(g);
    for (const cid in g.blocked[pid] || {}) {
        if (--g.blocked[pid][cid] <= 0) delete g.blocked[pid][cid];
    }
    g.turn++;
    if (g.turn >= g.order.length) {
        g.turn = 0;
        g.round++;
        if (g.round > MAX_ROUNDS) return endGame(g, 'rounds');
        if (g.mode === 'mixed') {
            const others = DATA_MODES.filter(k => k !== g.roundMode);
            g.roundMode = others[Math.floor(nextRand(g) * others.length)];
        }
    }
    startTurn(g, now);
}

// Called by the host's clock. Handles timeouts and the reveal pause.
export function tick(g, now = Date.now()) {
    if (now < g.deadline || g.phase === 'over') return false;
    if (g.phase === 'choose_mode') {
        const key = DATA_MODES[Math.floor(nextRand(g) * DATA_MODES.length)];
        chooseMode(g, '__host_timeout__', key, now);
    } else if (g.phase === 'pick') {
        g.log.push({ t: 'skip', player: currentPlayer(g) });
        endTurn(g, now);
    } else if (g.phase === 'question') {
        resolve(g, null, now);
    } else if (g.phase === 'reveal') {
        endTurn(g, now);
    }
    return true;
}

function endGame(g, reason, winner = null) {
    g.phase = 'over';
    g.endReason = reason;
    if (!winner) {
        // highest score; ties go to the player with more countries
        const ranked = [...g.order].sort((a, b) =>
            scoreOf(g, b) - scoreOf(g, a) ||
            Object.values(g.owners).filter(o => o === b).length - Object.values(g.owners).filter(o => o === a).length);
        winner = ranked[0];
    }
    g.winner = winner;
    g.deadline = Infinity;
}

// ------------------------------------------------------------------- views

// What one player is allowed to see. Opponents' scores stay hidden until the end;
// in Mystery the real mode stays hidden; the answer is only sent after the reveal.
export function viewFor(g, viewerId) {
    const over = g.phase === 'over';
    const secret = g.mode === 'mystery' && !over; // in Mystery even your own score would give the mode away
    const v = {
        phase: g.phase,
        settings: g.settings,
        players: g.players.map(p => ({
            ...p,
            countries: Object.values(g.owners).filter(o => o === p.id).length,
            score: over || (!secret && (p.id === viewerId || viewerId === '__all__')) ? scoreOf(g, p.id) : null,
            bonuses: g.mode === 'napoleon' && (over || p.id === viewerId) ? regionBonuses(g, p.id) : null,
        })),
        order: g.order,
        turn: g.turn,
        round: g.round,
        maxRounds: MAX_ROUNDS,
        modeChooser: g.modeChooser,
        mode: g.mode,
        hiddenMode: over ? g.hiddenMode : null,
        roundMode: g.roundMode,
        target: secret ? null : g.target,
        owners: g.owners,
        points: g.mode === 'mystery' && !over ? {} : g.points,
        fortified: g.fortified,
        blocked: g.blocked[viewerId] || {},
        frontier: g.mode === 'napoleon' && g.phase === 'pick' && currentPlayer(g) === viewerId
            ? [...(napoleonFrontier(g, viewerId) || [])] : null,
        deadline: g.deadline === Infinity ? null : g.deadline,
        winner: g.winner,
        endReason: g.endReason,
        log: g.log.slice(-30),
        current: null,
    };
    if (g.current && (g.phase === 'question' || g.phase === 'reveal' || over)) {
        const c = g.current;
        const q = g._data.questions[c.cid].questions[c.qi];
        v.current = {
            player: c.player, cid: c.cid, steal: c.steal, tier: c.tier,
            q: q.q, choices: q.choices, category: q.category, difficulty: q.difficulty,
        };
        if (g.phase !== 'question') {
            Object.assign(v.current, {
                answer: q.answer, choice: c.choice, correct: c.correct, timedOut: c.timedOut,
                fact: q.fact || null, gained: secret ? null : c.gained ?? null,
            });
        }
    }
    return v;
}
