import { readFileSync, readdirSync } from 'node:fs';
import { features, findTwin, pack, distance } from './docs/twin.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { stats } from './docs/stats.js';
import { TIERS, goodbye, activeYears, yearShout, shout, tierQuiz, comeback, place, rating, rewards, tags } from './docs/rewards.js';
import { quizzes, verdict } from './docs/quiz.js';
import { factors, inYear, limitNote, publicProfile } from './docs/github.js';
import handler, { parseCalendar } from './api/wrapped.js';

test('stats', () => {
  // 2026-01-01 is a Thursday
  const s = stats([['2026-01-01', 5], ['2026-01-02', 1], ['2026-01-03', 0], ['2026-01-04', 2], ['2026-01-05', 2], ['2026-01-06', 1]]);
  assert.equal(s.total, 11);
  assert.equal(s.active, 5);
  assert.deepEqual(s.streak, { n: 3, start: '2026-01-04', end: '2026-01-06' });
  assert.equal(s.peak, 3);
  assert.deepEqual(s.bestWeek, { start: '2026-01-01', n: 8 });
  assert.deepEqual(s.bestDay, ['2026-01-01', 5]);
});

test('parseCalendar joins cells to tooltips and sorts by date', () => {
  const html = `<td data-date="2026-01-08" id="b" class="x"></td><td data-date="2026-01-01" id="a"></td>
    <tool-tip id="t" for="a" class="s">No contributions on January 1st.</tool-tip><tool-tip for="b">1,204 contributions on</tool-tip>`;
  assert.deepEqual(parseCalendar(html), [['2026-01-01', 0], ['2026-01-08', 1204]]);
});

test('route rejects bad usernames before fetching', async () => {
  const res = { setHeader() {}, end(b) { this.body = b; } };
  await handler({ url: '/api/wrapped?user=..%2Fadmin' }, res);
  assert.equal(res.statusCode, 400);
});

test('without a token the route is not JSON, so the page falls back', async () => {
  const kept = process.env.GITHUB_TOKEN; delete process.env.GITHUB_TOKEN;
  const h = {}, res = { setHeader(k, v) { h[k] = v; }, end() {} };
  await handler({ url: '/api/wrapped?user=a' }, res);
  if (kept) process.env.GITHUB_TOKEN = kept;
  assert.equal(res.statusCode, 501);
  assert.equal(h['Content-Type'], 'text/plain');
  assert.equal(h['Cache-Control'], 'no-store');
});

test('route rejects years GitHub never had', async () => {
  const res = { setHeader() {}, end() {} };
  for (const y of ['1999', '3000', 'abc']) { res.statusCode = 0; await handler({ url: `/api/wrapped?user=a&year=${y}` }, res); assert.equal(res.statusCode, 400); }
});

test('inYear drops padding days and the future', () => {
  assert.deepEqual(inYear([['2024-12-31', 1], ['2025-01-01', 2], ['2025-12-31', 3], ['2026-01-01', 4]], 2025), [['2025-01-01', 2], ['2025-12-31', 3]]);
  assert.deepEqual(inYear([['2026-12-03', 1], ['2026-12-04', 0]], 2026, '2026-12-03'), [['2026-12-03', 1]]);
  assert.deepEqual(inYear([['2999-01-01', 1]], 2999), []);
});

test('every quiz offers its answer once among distinct options', () => {
  const langs = [['C', 0.5], ['Go', 0.3], ['Zig', 0.2]].map(([name, share]) => ({ name, share }));
  for (let n = 1; n <= 366; n++) {
    const q = quizzes({ week: [1, 2, 3, 4, 5, 6, 9], peak: 6, streak: { n } }, langs, 'commits');
    assert.equal(Object.keys(q).length, 3);
    for (const { options, answer } of Object.values(q)) {
      assert.equal(new Set(options).size, options.length);
      assert.equal(options.filter(o => o === answer).length, 1);
    }
  }
  assert.equal(quizzes({ week: [5, 5, 1, 1, 1, 0, 0], peak: 0, streak: { n: 2 } }, [], 'repos').week, undefined);
});

test('rewards, tags and rating hold for tiny and huge years', () => {
  assert.equal(comeback([['', 0], ['', 1], ['', 0], ['', 0], ['', 3], ['', 0]]), 2);
  for (const n of [0, 900]) {
    const days = Array.from({ length: 365 }, (_, i) => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), i === 40 ? 1 : n]);
    const data = { year: 2025, history: n ? Array.from({ length: 12 }, (_, i) => [2014 + i, 9000]) : [[2025, 1]], factors: n ? { followers: 1e5, stars: 2e5, reviews: 900 } : { followers: 0, stars: 0, reviews: 0 }, days, languages: n ? [1, 2, 3, 4, 5].map(i => ({ name: `L${i}`, share: 0.2 })) : [], openSource: n ? { prs: 900, repos: 5, biggest: null } : null };
    const s = stats(days), r = rating(s, data);
    for (const v of [r.score, ...r.stats.map(x => x[1]).filter(v => v !== null)]) assert.ok(v >= 30 && v <= 99);
    assert.equal(r.tier, n ? 'Legend' : 'Spark');
    assert.ok(rewards(s, data).length >= 1 && rewards(s, data).length <= 6);
    assert.equal(place(s, data)[0], n ? 'Tokyo' : 'Lisbon');
    assert.ok(tags(s, data).length >= 1 && tags(s, data).every(t => typeof t === 'string'));
  }
});

test('a top rating has to be earned, on more than contributions', () => {
  const rate = (perDay, every, more) => {
    const days = Array.from({ length: 365 }, (_, i) => [new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10), i % every ? 0 : perDay]);
    return rating(stats(days), { year: 2025, days, languages: Array(5).fill({ name: 'C', share: 0.2 }), history: [[2025, 500]], ...more });
  };
  const low = { openSource: null, factors: { followers: 3, stars: 2, reviews: 0 } }, high = { openSource: { prs: 900 }, factors: { followers: 50000, stars: 90000, reviews: 400 } };
  assert.ok(rate(3, 3, low).score < 60, 'casual year is below Gold');
  assert.ok(rate(60, 1, low).score < 90, 'contributions alone are not Holo');
  assert.ok(rate(10, 2, high).score > rate(10, 2, low).score, 'impact and teamwork count');
  const unknown = rate(10, 2, { openSource: null, factors: { followers: null, stars: null, reviews: null } });
  assert.deepEqual(unknown.stats.filter(x => x[1] === null).map(x => x[0]), ['Teamwork', 'Impact']);
  assert.ok(Number.isFinite(unknown.score));
});

test('code twin: similar habits win, never yourself, fame and volume do not count', () => {
  const year = f => Array.from({ length: 337 }, (_, i) => [new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), f(i)]);
  const weekdays = n => year(i => ((i + 3) % 7 < 5 ? n : 0)), weekends = year(i => ((i + 3) % 7 >= 5 ? 3 : 0)), burst = year(i => (i > 300 && i < 330 ? 9 : 0));
  const langs = [];
  const row = (login, days, l = [{ name: 'Go', share: 1 }]) => [login, null, 1, pack(features(days, l), langs)];
  // Calibration made of pairs that are far apart, so a near-identical pair scores high.
  const index = { langs, calibration: Array.from({ length: 100 }, (_, i) => 0.05 + i / 200), rows: [] };
  index.rows.push(row('me', weekdays(2)), row('weekend-person', weekends), row('burster', burst), row('quiet-twin', weekdays(1)));
  const mine = features(weekdays(500), [{ name: 'Go', share: 1 }]); // same habits, 500 times the volume
  const best = findTwin(mine, 'ME', index);
  assert.equal(best.login, 'quiet-twin', 'a small account with the same habits beats everyone else');
  assert.ok(best.pct >= 90 && best.same.length === 2 && best.differ);
  assert.deepEqual(findTwin(mine, 'ME', index), best, 'same index, same answer');
  // Nobody close: no forced twin.
  const lonely = { langs, calibration: index.calibration, rows: [row('weekend-person', weekends)] };
  assert.equal(findTwin(mine, 'me', lonely).lonely, true);
  assert.equal(findTwin(features(year(i => (i === 3 ? 1 : 0))), 'me', index), null, 'too little activity to compare');
  // Languages missing on one side are skipped, not counted as a mismatch.
  assert.equal(distance(features(weekdays(1)), features(weekdays(1), [{ name: 'Go', share: 1 }])), 0);
});

test('the old mascot name is gone from everything a visitor sees', () => {
  for (const f of ['docs/index.html', ...readdirSync('docs').filter(n => n.endsWith('.js')).map(n => `docs/${n}`)]) assert.ok(!/Squash\b|code twin/i.test(readFileSync(f, 'utf8').replace(/^\/\/.*$/gm, '')), f);
});


test('every score has a level, a fair quiz and a shout', () => {
  assert.notEqual(tierOf(32), tierOf(65));
  for (let score = 30; score <= 99; score++) {
    const q = tierQuiz({ score, tier: tierOf(score) });
    assert.ok(q.options.length === 4 && q.options.includes(q.answer) && shout('card', score) && goodbye(score).length === 3);
  }
  for (const kind of ['total', 'day', 'streak', 'prs', 'twin', 'intro', 'month', 'weekday', 'languages', 'growth', 'self', 'finale']) assert.ok(shout(kind, 1) && shout(kind, 1e6));
  assert.ok(shout('growth', 0.01) && shout('self', 0.003));
});
const tierOf = n => TIERS.findLast(([min]) => n >= min)[1];

test('only years with contributions are offered, each with a line', () => {
  const years = activeYears([[2019, 0], [2020, 40], [2021, 1500], [2022, 0], [2023, 9000]], 2026, 12);
  assert.deepEqual(years.map(y => y[0]), [2026, 2023, 2021, 2020]);
  assert.equal(new Set(years.map(y => yearShout(years, y[0], 2026))).size, 4);
  assert.deepEqual(activeYears([], 2026, 5), [[2026, 5]]);
  assert.ok(yearShout([[2026, 5]], 2026, 2026));
});

test('a wrong guess is told apart: too low, too high, or just wrong', () => {
  const q = { ranked: true, options: ['10 days', '25 days', '43 days'], answer: '25 days' };
  assert.match(verdict(q, '10 days', 0), /^Oopsie! 10 days\? It’s 25 days\. Didn’t see/);
  assert.match(verdict(q, '43 days', 0), /confidence/);
  assert.equal(verdict(q, '25 days', 1), 'Bravo. Spot on');
  assert.match(verdict({ options: ['Friday', 'Monday'], answer: 'Monday' }, 'Friday', 0), /You said Friday\. Monday/);
});

test('status picks the label the numbers support', () => {
  const label = f => stats(Array.from({ length: 365 }, (_, i) => [new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), f(i)])).status[0];
  assert.equal(label(() => 1), 'Marathoner');
  assert.equal(label(i => (i === 200 ? 5 : 0)), 'Rare gem');
  assert.equal(label(i => (i > 300 && i % 3 ? 4 : 0)), 'Late bloomer');
  assert.equal(label(i => (i % 30 === 0 ? 9 : 0)), 'Sprinter');
});

// Answers GitHub requests by path, then puts the real fetch back.
async function withGitHub(answer, work) {
  const real = globalThis.fetch;
  globalThis.fetch = async url => answer(String(url));
  try { return await work(); } finally { globalThis.fetch = real; }
}
const reply = (status, body = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });

test('a rate limit is a missing number with a retry time, never a zero', async () => {
  const reset = Math.ceil(Date.now() / 1000) + 600;
  const refuse = () => reply(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) });
  const f = await withGitHub(refuse, () => factors('limited-one', 2026));
  assert.deepEqual(f, { followers: null, stars: null, reviews: null, limitedUntil: reset * 1000 });
  const p = await withGitHub(refuse, () => publicProfile('limited-one', 2026, [['2026-01-01', 3]]));
  assert.equal(p.prs, null);
  assert.equal(p.limitedUntil, reset * 1000);
  assert.deepEqual(p.days, [['2026-01-01', 3]], 'the calendar still makes a story');
});

test('one refused request keeps the numbers that did arrive, and a retry asks again', async () => {
  let open = false;
  const answer = url => {
    if (url.includes('/users/')) return reply(200, { followers: 7 });
    if (url.includes('search/repositories')) return reply(200, { items: [{ stargazers_count: 4 }] });
    return open ? reply(200, { total_count: 9 }) : reply(429, {}, { 'retry-after': '30' });
  };
  const before = Date.now(), partial = await withGitHub(answer, () => factors('partial-one', 2026));
  assert.deepEqual([partial.followers, partial.stars, partial.reviews], [7, 4, null]);
  assert.ok(partial.limitedUntil >= before + 30000 && partial.limitedUntil <= Date.now() + 30000);
  open = true;
  assert.deepEqual(await withGitHub(answer, () => factors('partial-one', 2026)), { followers: 7, stars: 4, reviews: 9, limitedUntil: 0 });
});

test('missing profiles, plain refusals and network errors are not called rate limits', async () => {
  for (const [name, answer] of [['gone', () => reply(404)], ['forbidden', () => reply(403, {}, { 'x-ratelimit-remaining': '12' })], ['offline', () => { throw new TypeError('offline'); }]]) {
    const f = await withGitHub(answer, () => factors(`other-${name}`, 2026));
    assert.deepEqual(f, { followers: null, stars: null, reviews: null, limitedUntil: 0 }, name);
  }
});

test('the rate limit note says when to retry, then that it is time', () => {
  const at = new Date(2026, 0, 1, 14, 5).getTime();
  assert.match(limitNote(at, at - 60000), /some numbers are missing.*after .*05/);
  assert.match(limitNote(at, at), /ready/);
});
