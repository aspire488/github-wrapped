import test from 'node:test';
import assert from 'node:assert/strict';
import { stats } from './docs/stats.js';
import { comeback, place, rating, rewards, tags } from './docs/rewards.js';
import { quizzes } from './docs/quiz.js';
import { inYear } from './docs/github.js';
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
    const data = { days, languages: n ? [1, 2, 3, 4, 5].map(i => ({ name: `L${i}`, share: 0.2 })) : [], openSource: n ? { prs: 900, repos: 5, biggest: null } : null };
    const s = stats(days), r = rating(s, data);
    for (const v of [r.score, ...r.stats.map(x => x[1])]) assert.ok(v >= 40 && v <= 99);
    assert.equal(r.tier, n ? 'Holo' : 'Bronze');
    assert.ok(rewards(s, data).length >= 1 && rewards(s, data).length <= 6);
    assert.equal(place(s, data)[0], n ? 'Tokyo' : 'Lisbon');
    assert.ok(tags(s, data).length >= 1 && tags(s, data).every(t => typeof t === 'string'));
  }
});

test('status picks the label the numbers support', () => {
  const label = f => stats(Array.from({ length: 365 }, (_, i) => [new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), f(i)])).status[0];
  assert.equal(label(() => 1), 'Marathoner');
  assert.equal(label(i => (i === 200 ? 5 : 0)), 'Rare gem');
  assert.equal(label(i => (i > 300 && i % 3 ? 4 : 0)), 'Late bloomer');
  assert.equal(label(i => (i % 30 === 0 ? 9 : 0)), 'Sprinter');
});
