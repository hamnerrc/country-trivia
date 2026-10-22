// Run: npm test   (or: node --test tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODES, DATA_MODES, REGIONS, loadModeData, modeValues, targetFor, tierByRank, formatValue } from '../js/modes.js';
import * as E from '../js/engine.js';

const load = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url)));
const countries = load('countries.json');
const questions = load('questions.json');
const neighbours = load('neighbours.json');
loadModeData(load('stats.json'), countries);
const data = { questions, neighbours };
const ids = countries.map(c => c.id);

const players = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));

function newGame(mode, n = 3, settings = {}, seed = 1) {
    const g = E.createGame(players(n), settings, data, seed, 0);
    assert.equal(E.chooseMode(g, g.modeChooser, mode, 0).ok, true);
    return g;
}

test('every country has data and questions', () => {
    for (const id of ids) {
        assert.ok(questions[id], `questions for ${id}`);
        assert.ok(questions[id].questions.length >= 10, `10 questions for ${id}`);
        assert.ok(neighbours[id], `neighbour entry for ${id}`);
    }
});

test('region ids are real countries', () => {
    for (const [name, list] of Object.entries(REGIONS)) {
        for (const id of list) assert.ok(ids.includes(id), `${name}: ${id}`);
    }
});

test('every data mode has values and a sane target', () => {
    for (const k of DATA_MODES) {
        const vals = modeValues(k);
        const nonzero = Object.values(vals).filter(v => v > 0).length;
        assert.ok(nonzero >= 15, `${k} has ${nonzero} non-zero countries`);
        const t = targetFor(k, 'standard');
        assert.ok(t > 0 && isFinite(t), `${k} target ${t}`);
        assert.ok(formatValue(k, t).length > 0);
    }
});

test('risk/reward: the biggest countries ask Expert questions', () => {
    const tiers = tierByRank('area');
    assert.equal(tiers['643'], 4); // Russia
    assert.equal(tiers['336'], 1); // Vatican
    assert.equal(tierByRank('tiny_titans')['336'], 4);
});

test('a correct answer claims the country and scores its value', () => {
    const g = newGame('area');
    const pid = E.currentPlayer(g);
    assert.equal(E.pick(g, pid, '643', 0).ok, true);
    const q = questions['643'].questions[g.current.qi];
    assert.equal(q.difficulty, 4, 'Russia asks an Expert question');
    E.answer(g, pid, q.answer, 1000);
    assert.equal(g.owners['643'], pid);
    assert.equal(E.scoreOf(g, pid), modeValues('area')['643']);
    assert.equal(g.phase, 'reveal');
});

test('a wrong answer blocks the country for that player for 3 turns', () => {
    const g = newGame('population');
    const pid = E.currentPlayer(g);
    E.pick(g, pid, '356', 0);
    const q = questions['356'].questions[g.current.qi];
    E.answer(g, pid, (q.answer + 1) % 4, 1000);
    assert.equal(g.owners['356'], undefined);
    E.endTurn(g, 2000);
    // cycle back to the same player: still blocked for the next 3 of their turns
    for (let turn = 0; turn < 3; turn++) {
        while (E.currentPlayer(g) !== pid) E.tick(g, g.deadline);
        assert.match(E.pickProblem(g, pid, '356'), /locked out/);
        E.tick(g, g.deadline); // skip the pick
    }
    while (E.currentPlayer(g) !== pid) E.tick(g, g.deadline);
    assert.equal(E.pickProblem(g, pid, '356'), null);
});

test('stealing needs an Expert question and the stolen country is then safe', () => {
    const g = newGame('area', 2);
    const a = E.currentPlayer(g);
    E.pick(g, a, '250', 0);
    E.answer(g, a, questions['250'].questions[g.current.qi].answer, 1);
    E.endTurn(g, 2);
    const b = E.currentPlayer(g);
    assert.notEqual(a, b);
    assert.equal(E.pick(g, b, '250', 3).ok, true);
    assert.equal(g.current.steal, true);
    assert.equal(g.current.tier, 4);
    E.answer(g, b, questions['250'].questions[g.current.qi].answer, 4);
    assert.equal(g.owners['250'], b);
    assert.equal(E.scoreOf(g, a), 0);
    E.endTurn(g, 5);
    assert.match(E.pickProblem(g, a, '250'), /stolen once/);
});

test('questions never repeat within a game', () => {
    const g = newGame('alphabet', 2);
    const seen = new Set();
    for (let i = 0; i < 10; i++) {
        const pid = E.currentPlayer(g);
        E.pick(g, pid, '76', i * 10);
        const key = g.current.qi;
        assert.ok(!seen.has(key), 'repeat question');
        seen.add(key);
        E.answer(g, pid, -1, i * 10 + 1); // wrong
        g.blocked = {};                    // let the same country be picked again
        E.endTurn(g, i * 10 + 2);
    }
});

test('views hide opponents\' scores and the answer', () => {
    const g = newGame('area', 3);
    const a = E.currentPlayer(g);
    E.pick(g, a, '124', 0);
    const other = g.order.find(p => p !== a);
    let v = E.viewFor(g, other);
    assert.equal(v.current.answer, undefined, 'answer hidden during the question');
    E.answer(g, a, questions['124'].questions[g.current.qi].answer, 1);
    v = E.viewFor(g, other);
    assert.equal(v.players.find(p => p.id === a).score, null, 'opponent score hidden');
    assert.ok(v.players.find(p => p.id === other).score !== null, 'own score visible');
    assert.equal(typeof v.current.answer, 'number', 'answer shown after reveal');
});

test('mystery hides the mode, the target and every score until the end', () => {
    const g = newGame('mystery', 2);
    assert.ok(DATA_MODES.includes(g.hiddenMode));
    const v = E.viewFor(g, E.currentPlayer(g));
    assert.equal(v.hiddenMode, null);
    assert.equal(v.target, null);
    assert.ok(v.players.every(p => p.score === null));
});

test('napoleon forces expansion into neighbours and pays region bonuses', () => {
    const g = newGame('napoleon', 2);
    const a = E.currentPlayer(g);
    E.pick(g, a, '56', 0); // Belgium
    E.answer(g, a, questions['56'].questions[g.current.qi].answer, 1);
    E.endTurn(g, 2);
    E.tick(g, g.deadline); // other player skips
    assert.equal(E.currentPlayer(g), a);
    assert.match(E.pickProblem(g, a, '392'), /bordering/); // Japan isn't next to Belgium
    assert.equal(E.pickProblem(g, a, '528'), null);          // the Netherlands is
    g.owners['528'] = a; g.points['528'] = 1;
    g.owners['442'] = a; g.points['442'] = 1;
    assert.equal(E.scoreOf(g, a), 3 + 6); // 3 countries + Benelux bonus
});

test('mixed bag changes the mode every round', () => {
    const g = newGame('mixed', 2);
    const seen = new Set([g.roundMode]);
    for (let i = 0; i < 12; i++) E.tick(g, g.deadline);
    seen.add(g.roundMode);
    assert.ok(seen.size > 1);
});

test('timeouts: a silent player loses the question and the game moves on', () => {
    const g = newGame('coastline', 2);
    const a = E.currentPlayer(g);
    E.pick(g, a, '124', 0);
    E.tick(g, g.deadline);
    assert.equal(g.phase, 'reveal');
    assert.equal(g.current.timedOut, true);
    E.tick(g, g.deadline);
    assert.notEqual(E.currentPlayer(g), a);
});

test('the mode chooser timing out gets a random mode', () => {
    const g = E.createGame(players(2), {}, data, 5, 0);
    E.tick(g, g.deadline);
    assert.equal(g.phase, 'pick');
    assert.ok(DATA_MODES.includes(g.mode));
});

// Bots that pick the best open country and answer correctly with a probability by tier.
function simulate(mode, n, seed, accuracy = { 1: 0.85, 2: 0.7, 3: 0.5, 4: 0.35 }) {
    const g = E.createGame(players(n), {}, data, seed, 0);
    E.chooseMode(g, g.modeChooser, mode, 0);
    let rnd = seed * 9301 % 233280;
    const rand = () => (rnd = (rnd * 9301 + 49297) % 233280) / 233280;
    let t = 0, turns = 0;
    while (g.phase !== 'over' && turns < 2000) {
        t += 1000;
        if (g.phase === 'pick') {
            const pid = E.currentPlayer(g);
            const open = ids.filter(c => E.pickProblem(g, pid, c) === null && !g.owners[c]);
            if (!open.length) { E.tick(g, g.deadline); continue; }
            open.sort((a, b) => E.claimValue(g, b) - E.claimValue(g, a));
            const cid = open[Math.floor(rand() * Math.min(6, open.length))];
            E.pick(g, pid, cid, t);
            const q = questions[cid].questions[g.current.qi];
            const right = rand() < accuracy[q.difficulty];
            E.answer(g, pid, right ? q.answer : (q.answer + 1) % 4, t);
            turns++;
        } else {
            E.tick(g, g.deadline);
        }
    }
    return { turns, rounds: g.round, reason: g.endReason };
}

test('simulated games end by reaching the target in a sensible number of rounds', () => {
    const report = [];
    for (const m of MODES.map(m => m.key)) {
        const runs = [1, 2, 3, 4, 5, 6, 7, 8].map(s => simulate(m, 3, s));
        const avg = runs.reduce((a, r) => a + r.rounds, 0) / runs.length;
        const byTarget = runs.filter(r => r.reason === 'target').length;
        report.push(`${m.padEnd(13)} rounds≈${avg.toFixed(1).padStart(5)}  target-ends ${byTarget}/8`);
        assert.ok(byTarget >= 6, `${m}: only ${byTarget}/8 games reached the target`);
    }
    console.log(report.join('\n'));
});
