// Unit tests for the scoring math, streaks, seasons and tournament engine.
//
// Run (PowerShell), from C:\PI:
//   node --test tests/unit
//
// Pure Node (v22+), no extra packages. The tests set a US timezone so the
// daylight-saving cases are real.
process.env.TZ = 'America/New_York';

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

// Silence the app's debug logging so test output stays readable.
const realLog = console.log;
console.log = () => {};
const calc = await import(new URL('js/utils/calculations.js', root));
const tournament = await import(new URL('js/modules/tournament.js', root));
const greeting = await import(new URL('js/utils/dailyGreeting.js', root));
console.log = realLog;

/** Pull a plain function out of a source file by name, so it can be tested without loading browser-only imports. */
function extractFunction(src, name) {
    const m = src.match(new RegExp(`function ${name}[\\s\\S]*?\\n}\\n`));
    assert.ok(m, `could not find function ${name}`);
    return m[0];
}

// ---------------------------------------------------------------- points
test('session points: 10/10 at 20ft = 200', () => {
    const r = calc.calculateSessionPoints(10, 10, 20);
    assert.equal(r.points, 200);
    assert.equal(r.percentage, 100);
});

test('session points: 5/10 at 20ft = 50', () => {
    assert.equal(calc.calculateSessionPoints(5, 10, 20).points, 50);
});

test('session points: zero, blank and NaN input never produce NaN or Infinity', () => {
    for (const args of [[0, 0, 20], ['', '', 20], [5, 0, 20], [NaN, 10, 20], [5, 10, NaN], [undefined, undefined, undefined]]) {
        const r = calc.calculateSessionPoints(...args);
        assert.equal(r.points, 0, JSON.stringify(args));
        assert.ok(Number.isFinite(r.percentage));
    }
});

test('session points: makes above attempts are clamped', () => {
    assert.equal(calc.calculateSessionPoints(15, 10, 20).points, calc.calculateSessionPoints(10, 10, 20).points);
});

test('routine points are the sum of drill points', () => {
    const drills = [{ makes: 10, attempts: 10, distance: 20 }, { makes: 5, attempts: 10, distance: 20 }, { makes: 0, attempts: 0, distance: 20 }];
    assert.equal(calc.calculateRoutinePoints(drills), 250);
});

test('game points tolerate missing score data', () => {
    const log = console.log; console.log = () => {};
    try {
        const p = calc.calculateGamePoints({ scoring: { type: 'completion' } }, undefined);
        assert.ok(Number.isFinite(p));
    } finally { console.log = log; }
});

// ---------------------------------------------------------------- streaks
function withNow(iso, fn) {
    mock.timers.enable({ apis: ['Date'], now: new Date(iso).getTime() });
    try { return fn(); } finally { mock.timers.reset(); }
}

test('streak counts across spring-forward DST (23-hour day)', () => {
    // Clocks jump on Sun 2027-03-14 in New York. Five consecutive days ending Mon 03-15.
    const sessions = ['2027-03-15', '2027-03-14', '2027-03-13', '2027-03-12', '2027-03-11'].map(date => ({ date }));
    const r = withNow('2027-03-15T17:00:00Z', () => calc.calculateStreaks(sessions));
    assert.equal(r.current, 5);
    assert.equal(r.longest, 5);
});

test('streak counts across fall-back DST (25-hour day)', () => {
    // Clocks fall back on Sun 2026-11-01.
    const sessions = ['2026-11-03', '2026-11-02', '2026-11-01', '2026-10-31', '2026-10-30'].map(date => ({ date }));
    const r = withNow('2026-11-03T17:00:00Z', () => calc.calculateStreaks(sessions));
    assert.equal(r.current, 5);
});

test('a missed day breaks the current streak', () => {
    const sessions = ['2027-03-15', '2027-03-13', '2027-03-12'].map(date => ({ date }));
    const r = withNow('2027-03-15T17:00:00Z', () => calc.calculateStreaks(sessions));
    assert.equal(r.current, 1);
    assert.equal(r.longest, 2);
});

test('live streak function (all activities) handles DST and mixed activity types', () => {
    const log = console.log; console.log = () => {};
    try {
        const sessions = [{ date: '2027-03-15' }, { date: '2027-03-13' }];
        const games = [{ date: '2027-03-14' }];
        const routines = [{ date: '2027-03-12' }, { date: '2027-03-11' }];
        const r = withNow('2027-03-15T17:00:00Z', () => calc.calculateAllActivitiesStreaks(sessions, games, routines));
        assert.equal(r.current, 5);
        assert.equal(r.longest, 5);
        // activity yesterday still counts as a live streak, two days ago does not
        const y = withNow('2027-03-16T17:00:00Z', () => calc.calculateAllActivitiesStreaks([{ date: '2027-03-15' }], [], []));
        assert.equal(y.current, 1);
        const old = withNow('2027-03-17T17:00:00Z', () => calc.calculateAllActivitiesStreaks([{ date: '2027-03-15' }], [], []));
        assert.equal(old.current, 0);
    } finally { console.log = log; }
});

test('no sessions means no streak', () => {
    assert.deepEqual(calc.calculateStreaks([]), { current: 0, longest: 0 });
});

// ---------------------------------------------------------------- seasons
test('client season ids follow calendar quarters and roll into 2027', () => {
    const src = read('js/modules/teamsLeagues.js');
    const body = src.match(/getCurrentSeason\(\) \{[\s\S]*?\n    \}\n/)[0];
    const getCurrentSeason = new Function(`return function ${body.replace('getCurrentSeason()', 'getCurrentSeason()')}`)();
    const idAt = (iso) => withNow(iso, () => getCurrentSeason().id);
    assert.equal(idAt('2026-12-31T20:00:00-07:00'), '2026-Q4');
    assert.equal(idAt('2027-01-01T00:30:00-05:00'), '2027-Q1'); // local midnight in New York
    assert.equal(idAt('2027-03-31T12:00:00-04:00'), '2027-Q1');
    assert.equal(idAt('2027-04-01T00:00:00-04:00'), '2027-Q2');
    assert.equal(idAt('2027-07-01T00:00:00-04:00'), '2027-Q3');
    assert.equal(idAt('2027-10-01T00:00:00-04:00'), '2027-Q4');
});

// ---------------------------------------------------------------- badge time helpers
test('backdated sessions are ignored by time-of-day badges but keep their day', () => {
    const src = read('js/modules/achievements.js');
    const code = extractFunction(src, 'sessionLocalDate') + extractFunction(src, 'sessionClockTime');
    const { sessionLocalDate, sessionClockTime } = new Function(`${code}; return { sessionLocalDate, sessionClockTime };`)();

    const savedAt = new Date(2026, 10, 29, 6, 30); // Nov 29 2026, 6:30am local
    const sameDay = { date: '2026-11-29', timestamp: savedAt.toISOString() };
    const backdated = { date: '2026-11-20', timestamp: savedAt.toISOString() };

    assert.equal(sessionClockTime(sameDay).getHours(), 6);
    assert.ok(isNaN(sessionClockTime(backdated)), 'backdated session must not count for hour-based badges');
    assert.equal(sessionLocalDate(backdated).getDate(), 20);
    // A session for Jan 1 saved on Jan 2 still belongs to Jan 1 (no UTC off-by-one)
    assert.equal(sessionLocalDate({ date: '2027-01-01', timestamp: '2027-01-02T09:00:00Z' }).getDate(), 1);
});

// ---------------------------------------------------------------- tournament engine
function playOut(n) {
    const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i}` }));
    const state = tournament.createTournament(players, { targetMakes: 15, distance: 20 });
    let guard = 0;
    while (!tournament.isComplete(state) && guard++ < 200) {
        const m = tournament.nextMatch(state);
        assert.ok(m, 'bracket stalled with no ready match');
        const [a, b] = m.slots;
        const winner = a < b ? a : b; // deterministic
        const loser = winner === a ? b : a;
        tournament.recordMatchResult(state, m.id, winner, {
            [winner]: { makes: 15, attempts: 20 },
            [loser]: { makes: 10, attempts: 20 }
        });
    }
    return { state, players };
}

for (const n of [2, 3, 4, 5, 6, 8, 11]) {
    test(`double-elimination bracket completes with ${n} players`, () => {
        const { state, players } = playOut(n);
        assert.ok(tournament.isComplete(state));
        const table = tournament.standings(state);
        assert.equal(table.length, players.length);
        assert.equal(new Set(table.map(r => r.id)).size, players.length, 'every player placed exactly once');
        assert.equal(table[0].id, state.champion);
    });
}

test('tournament rejects a winner who is not in the match and a repeat result', () => {
    const state = tournament.createTournament([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }, { id: 'd', name: 'D' }]);
    const m = tournament.nextMatch(state);
    assert.throws(() => tournament.recordMatchResult(state, m.id, 'zzz'));
    tournament.recordMatchResult(state, m.id, m.slots[0], {});
    assert.throws(() => tournament.recordMatchResult(state, m.id, m.slots[0], {}));
});

// ---------------------------------------------------------------- offline queue
test('offline item timestamps: simple-scorer sessions (no time field) no longer produce an invalid date', () => {
    const src = read('js/app.js');
    const m = src.match(/_offlineTimestamp\(data\) \{[\s\S]*?\n    \}\n/);
    assert.ok(m, 'could not find _offlineTimestamp');
    const fn = new Function(`return function ${m[0]}`)();
    const ctx = { _offlineTimestamp: fn };
    const ts = (d) => ctx._offlineTimestamp(d);

    // What the Log button queues: timestamp + date, no `time`
    assert.equal(ts({ date: '2026-11-29', timestamp: '2026-11-29T13:45:00.000Z' }), '2026-11-29T13:45:00.000Z');
    // Older form flow: date + time
    assert.equal(ts({ date: '2026-11-29', time: '08:15' }), new Date('2026-11-29T08:15').toISOString());
    // Date only and garbage never throw
    assert.ok(!isNaN(new Date(ts({ date: '2026-11-29' }))));
    assert.ok(!isNaN(new Date(ts({ date: 'nope', time: 'nope' }))));
    assert.ok(!isNaN(new Date(ts(undefined))));
});

test('offline queue stops auto-retrying an item after repeated failures and resets on manual sync', async () => {
    const store = {};
    globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
    globalThis.window = { addEventListener() {} };
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    const { offlineQueueManager: q } = await import(new URL('js/modules/offlineQueue.js', root));
    const item = q.addToQueue('session', { makes: 1 });
    for (let i = 0; i < 5; i++) q.markAttempt(item.id);
    assert.equal(q.getQueue()[0].attempts, 5);
    q.resetAttempts();
    assert.equal(q.getQueue()[0].attempts, 0);
    q.removeFromQueue(item.id);
    assert.equal(q.getQueueCount(), 0);
});

// ---------------------------------------------------------------- daily Home headline
test('daily headlines: a large, clean list', () => {
    const list = greeting.DAILY_HEADLINES;
    assert.ok(list.length >= 200, `only ${list.length} headlines`);
    assert.equal(new Set(list.map(s => s.toLowerCase())).size, list.length, 'duplicate headline');
    for (const s of list) {
        assert.ok(s.length > 0 && s.length <= 44, `bad length: ${s}`);
        assert.ok(!/[<>&]/.test(s), `markup characters in: ${s}`);
        assert.equal(s, s.trim());
    }
});

test('daily headline: same all day, changes at local midnight, never repeats back to back', () => {
    const noon = new Date(2027, 0, 1, 12, 0), lateNight = new Date(2027, 0, 1, 23, 59), nextMorning = new Date(2027, 0, 2, 0, 1);
    assert.equal(greeting.getDailyHeadline(noon), greeting.getDailyHeadline(lateNight));
    assert.notEqual(greeting.getDailyHeadline(lateNight), greeting.getDailyHeadline(nextMorning));
    let prev = null;
    for (let i = 0; i < 800; i++) {
        const h = greeting.getDailyHeadline(new Date(2026, 10, 29 + i, 9));
        assert.notEqual(h, prev, `repeated on day ${i}`);
        prev = h;
    }
});

test('daily headline: every line is used exactly once per cycle (including across DST changes)', () => {
    const n = greeting.DAILY_HEADLINES.length;
    for (const start of [new Date(2027, 0, 1), new Date(2027, 2, 1)]) { // the second cycle spans spring-forward
        const seen = new Set();
        for (let i = 0; i < n; i++) seen.add(greeting.getDailyHeadline(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 12)));
        assert.equal(seen.size, n);
    }
    // local day numbers stay consecutive over the 23-hour spring-forward day
    assert.equal(greeting.localDayNumber(new Date(2027, 2, 15, 0, 5)) - greeting.localDayNumber(new Date(2027, 2, 13, 23, 55)), 2);
});

// ---------------------------------------------------------------- auto-update on new version
test('auto-update reloads only when the user is idle, and never loops', () => {
    const html = read('index.html');
    const busyFn = html.match(/function autoUpdateBusy\(\) \{[\s\S]*?\n        \}\n/)[0];
    const tryFn = html.match(/function tryAutoUpdate\(\) \{[\s\S]*?\n        \}\n/)[0];

    function makeEnv({ state = {}, overlay = false, activeTag = 'BODY', last = null } = {}) {
        const store = last ? { pi_auto_reload: String(last) } : {};
        const env = {
            reloads: 0,
            window: { app: { state }, location: { reload() { env.reloads++; } } },
            document: { querySelector: () => (overlay ? {} : null), activeElement: { tagName: activeTag } },
            sessionStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
            Date
        };
        env.run = new Function('window', 'document', 'sessionStorage', 'Date', `${busyFn}\n${tryFn}\nreturn { autoUpdateBusy, tryAutoUpdate };`)(env.window, env.document, env.sessionStorage, Date);
        return env;
    }

    const idle = makeEnv();
    assert.equal(idle.run.tryAutoUpdate(), true);
    assert.equal(idle.reloads, 1, 'idle page should reload');

    for (const busyState of [{ simpleScorer: true }, { showBulkLogWizard: true }, { showAddSession: true }, { showProfileModal: true }, { tournamentState: {} }, { liveSessionId: 'abc' }]) {
        const e = makeEnv({ state: busyState });
        assert.equal(e.run.tryAutoUpdate(), false, JSON.stringify(busyState));
        assert.equal(e.reloads, 0);
    }
    assert.equal(makeEnv({ overlay: true }).run.tryAutoUpdate(), false, 'open dialog blocks reload');
    assert.equal(makeEnv({ activeTag: 'INPUT' }).run.tryAutoUpdate(), false, 'typing blocks reload');

    const looped = makeEnv({ last: Date.now() - 5000 });
    looped.run.tryAutoUpdate();
    assert.equal(looped.reloads, 0, 'must not reload twice within a minute');
});

// ---- What's New release notes stay in step with the shipped version ----
import { RELEASES } from '../../js/modules/whatsNew.js';
test('What\'s New: newest release matches package.json and index.html versions', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    assert.equal(RELEASES[0].version, pkg.version, 'add a RELEASES entry in js/modules/whatsNew.js for this version');
    assert.match(html, new RegExp(`APP_VERSION = '${pkg.version.replace(/\./g, '\\.')}'`));
});
