// Dev doppelgänger: compares how two people work, never how much or how famous.
// The builder (make-twins.mjs) and the browser both use features(), so both sides are measured the same way.
// Features are shares, so a 50-contribution year and a 5,000-contribution year can match.

const weekday = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
export const TRAITS = ['Days active', 'Weeks with any work', 'On weekends', 'In the top 10 days', 'In the last 90 days', 'Longest streak, of active days'];

// days: [[date, count], ...]; langs: [{ name, share }]. Returns null when there is too little to compare.
export function features(days, langs = []) {
  const total = days.reduce((n, d) => n + d[1], 0), active = days.filter(d => d[1]).length;
  if (total < 10 || active < 5) return null;
  const week = Array(7).fill(0), month = Array(12).fill(0), weeks = new Set(), seen = new Set();
  let run = 0, streak = 0;
  for (const [date, n] of days) {
    const wd = weekday(date), w = Math.floor((Date.parse(date) / 864e5 + 3) / 7);
    seen.add(w);
    if (n) { week[wd] += n / total; month[Number(date.slice(5, 7)) - 1] += n / total; weeks.add(w); }
    run = n ? run + 1 : 0; streak = Math.max(streak, run);
  }
  const sum = list => list.reduce((a, d) => a + d[1], 0) / total;
  const habits = [active / days.length, weeks.size / seen.size, week[5] + week[6], sum([...days].sort((a, b) => b[1] - a[1]).slice(0, 10)), sum(days.slice(-90)), streak / active];
  return { week, month, habits, langs: Object.fromEntries(langs.map(l => [l.name, l.share])) };
}

const l1 = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / 2; // 0 same shape, 1 nothing shared
const WEIGHTS = { week: 0.3, month: 0.15, habits: 0.4, langs: 0.15 };

// 0 is identical, 1 is as far apart as possible. Languages count only when both sides have them.
export function distance(a, b) {
  const parts = { week: l1(a.week, b.week), month: l1(a.month, b.month), habits: a.habits.reduce((n, v, i) => n + Math.abs(v - b.habits[i]), 0) / a.habits.length };
  const names = Object.keys(a.langs);
  if (names.length && Object.keys(b.langs).length) {
    const dot = names.reduce((n, k) => n + a.langs[k] * (b.langs[k] || 0), 0), len = o => Math.hypot(...Object.values(o));
    parts.langs = 1 - dot / (len(a.langs) * len(b.langs));
  }
  const used = Object.keys(parts), w = used.reduce((n, k) => n + WEIGHTS[k], 0);
  return used.reduce((n, k) => n + WEIGHTS[k] * parts[k], 0) / w;
}

// Index rows are [login, name, avatarId, packed]. Packing keeps the file small: shares as 0 to 255.
const q = v => Math.round(Math.min(1, Math.max(0, v)) * 255), u = v => v / 255;
export function pack(f, langTable) {
  const langs = Object.entries(f.langs).map(([k, v]) => { let i = langTable.indexOf(k); if (i < 0) i = langTable.push(k) - 1; return [i, q(v)]; });
  return [...f.week, ...f.month, ...f.habits].map(q).concat(langs.flat());
}
export function unpack(p, langTable) {
  const v = p.slice(0, 25).map(u), langs = {};
  for (let i = 25; i < p.length; i += 2) langs[langTable[p[i]]] = u(p[i + 1]);
  return { week: v.slice(0, 7), month: v.slice(7, 19), habits: v.slice(19, 25), langs };
}

// The best match, or null when nobody is close enough to call a twin.
// pct: the share of random pairs in the index that are further apart than these two. That is the number shown.
export function findTwin(mine, login, index, minPct = 90) {
  if (!mine) return null;
  const me = login.toLowerCase(), calib = index.calibration;
  let best = null;
  // ponytail: brute force over every row. Fine to ~200k rows (about 10 ms each 20k); past that, shard by weekday shape.
  for (const row of index.rows) {
    if (row[0].toLowerCase() === me) continue;
    const them = unpack(row[3], index.langs), d = distance(mine, them);
    if (!best || d < best.d) best = { d, row, them };
  }
  if (!best) return null;
  const further = calib.filter(c => c > best.d).length, pct = Math.min(99, Math.floor((further / calib.length) * 100));
  if (pct < minPct) return { pct, lonely: true };
  const [l, name, id] = best.row, them = best.them;
  const rows = TRAITS.map((t, i) => [t, Math.round(mine.habits[i] * 100), Math.round(them.habits[i] * 100)]);
  rows.sort((a, b) => Math.abs(a[1] - a[2]) - Math.abs(b[1] - b[2]));
  return { login: l, name: name || l, id, pct, same: rows.slice(0, 2), differ: rows.at(-1), langs: Object.keys(them.langs).filter(k => k in mine.langs) };
}
