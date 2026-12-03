const fmt = n => n.toLocaleString('en-US');
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const weekendShare = s => Math.round(((s.week[5] + s.week[6]) / s.total) * 100);
// Longest quiet spell that ended with a return.
export function comeback(days) {
  let gap = 0, best = 0, started = false;
  for (const [, n] of days) {
    if (!n) { gap++; continue; }
    if (started) best = Math.max(best, gap);
    started = true; gap = 0;
  }
  return best;
}
// The highest level reached, or nothing.
const level = (n, steps) => steps.findLast(([min]) => n >= min)?.[1];

// Each reward: [value on the medal, name, why]
export function rewards(s, data) {
  const { openSource: o, languages: l, days } = data, gap = comeback(days), weekend = weekendShare(s);
  const add = (name, value, why) => name && [value, name, why];
  return [
    add(level(s.total, [[1, 'First sparks'], [100, 'Century club'], [500, 'Five hundred club'], [1000, 'Thousand club'], [5000, 'Commit royalty']]), fmt(s.total), 'contributions'),
    add(level(s.streak.n, [[3, 'Warm streak'], [7, 'Week on fire'], [21, 'Unstoppable'], [50, 'Iron streak'], [100, 'Eternal flame']]), fmt(s.streak.n), 'days in a row'),
    add(level(s.bestDay[1], [[10, 'Big day'], [25, 'Deep focus'], [50, 'Keyboard smoke']]), fmt(s.bestDay[1]), 'in a single day'),
    add(o && level(o.prs, [[1, 'Good neighbour'], [10, 'Open source regular'], [50, 'Everyone’s hero']]), o && fmt(o.prs), 'pull requests to others'),
    add(level(gap, [[14, 'Welcome back'], [30, 'The comeback']]), fmt(gap), 'quiet days, then you returned'),
    add(o?.biggest && level(o.biggest.stars, [[1000, 'Famous friends'], [50000, 'Big league']]), o?.biggest && `${Math.round(o.biggest.stars / 1000)}k`, 'stars on a repo you helped'),
    add(level(l.length, [[3, 'Multilingual'], [5, 'Polyglot']]), String(l.length), 'top languages'),
    add(weekend >= 35 && 'Weekend shift', `${weekend}%`, 'done on weekends'),
  ].filter(Boolean).slice(0, 6);
}

export function tags(s, data) {
  const { openSource: o, languages: l, days } = data, weekend = weekendShare(s), active = s.active / days.length;
  return [
    l[0]?.share >= 0.5 ? `${l[0].name} loyalist` : l.length >= 4 && 'Language collector',
    comeback(days) >= 30 && 'Master of the comeback',
    s.bestDay[1] >= 50 && 'Keyboard on fire',
    o?.prs >= 10 && 'Open source guest star',
    active < 0.3 ? 'All or nothing' : active > 0.6 && 'Always around',
    `${DAYS[s.peak]} regular`,
    s.streak.n >= 14 && 'Streak keeper',
    weekend >= 35 ? 'Weekend coder' : weekend <= 20 && 'Weekends are sacred',
  ].filter(Boolean).slice(0, 6);
}

// Where this year's rhythm would live: [name, latitude, longitude, vibe, the numbers behind it]
export function place(s, data) {
  const often = s.active / data.days.length >= 0.5, each = s.total / s.active, hard = each >= 8, weekend = weekendShare(s);
  const why = `Active ${Math.round(s.active / data.days.length * 100)}% of days, ${each.toFixed(1)} contributions each time`;
  if (weekend >= 45) return ['Rio', -22.9, -43.2, 'Comes alive at the weekend', `${weekend}% of your year came on weekends`];
  if (often) return hard ? ['Tokyo', 35.7, 139.7, 'Bright, busy, never quite asleep', why] : ['Kyoto', 35, 135.8, 'Small careful work, again and again', why];
  return hard ? ['Reykjavik', 64.1, -21.9, 'Quiet for ages, then it erupts', why] : ['Lisbon', 38.7, -9.1, 'Unhurried, and gets there anyway', why];
}

// How a year was worked, not how much: each habit is 0 to 1, so nobody needs big numbers to match.
export const HABITS = ['Days active', 'On weekends', 'In the top 10 days', 'In the last 90 days', 'On the favourite weekday'];
export function habits(s, days) {
  const sum = list => list.reduce((n, d) => n + d[1], 0);
  return [s.active / days.length, (s.week[5] + s.week[6]) / s.total, sum([...days].sort((a, b) => b[1] - a[1]).slice(0, 10)) / s.total, sum(days.slice(-90)) / s.total, Math.max(...s.week) / s.total];
}
// The famous developer whose habits sit closest. Never yourself.
export function twin(s, data, people) {
  const mine = habits(s, data.days);
  const [best] = people.filter(p => p[0].toLowerCase() !== data.login.toLowerCase())
    .map(([login, name, id, theirs]) => ({ login, name, id, match: Math.round(100 * (1 - Math.sqrt(mine.reduce((n, v, i) => n + (v - theirs[i]) ** 2, 0) / mine.length))),
      rows: HABITS.map((h, i) => [h, Math.round(mine[i] * 100), Math.round(theirs[i] * 100)]).sort((a, b) => Math.abs(a[1] - a[2]) - Math.abs(b[1] - b[2])) }))
    .sort((a, b) => b.match - a.match);
  return best;
}

// Six stats from 30 to 99, each from several signals on hard curves. The README explains every number here.
// The score is the weighted mean without the weakest stat. A stat GitHub did not return takes that free drop instead.
export function rating(s, data) {
  const { followers = null, stars = null, reviews = null } = data.factors || {}, prs = data.openSource?.prs ?? data.prs ?? null;
  const past = (data.history || []).filter(([y, n]) => n && y <= data.year), life = past.reduce((n, y) => n + y[1], 0);
  const log = (n, max) => Math.min(1, Math.log1p(n) / Math.log1p(max)) ** 1.5;
  const rows = [
    ['Output', log(s.total, 20000), 25],
    ['Rhythm', 0.6 * s.active / data.days.length + 0.4 * log(s.streak.n, 365), 20],
    ['Teamwork', prs === null || reviews === null ? null : log(prs + reviews, 1500), 20],
    ['Impact', stars === null || followers === null ? null : 0.7 * log(stars, 200000) + 0.3 * log(followers, 100000), 20],
    ['Legacy', past.length ? 0.6 * log(life, 50000) + 0.4 * Math.min(1, past.length / 12) : null, 10],
    ['Range', Math.min(1, data.languages.length / 5), 5],
  ].map(([name, part, weight]) => [name, part === null ? null : Math.round(30 + 69 * part), weight]);
  const known = rows.filter(r => r[1] !== null).sort((a, b) => a[1] - b[1]), kept = known.slice(known.length === rows.length ? 1 : 0), sum = f => kept.reduce((n, r) => n + f(r), 0);
  const score = Math.round(sum(r => r[1] * r[2]) / sum(r => r[2]));
  return { score, stats: rows.map(([name, n]) => [name, n]), tier: score >= 90 ? 'Holo' : score >= 78 ? 'Gold' : score >= 62 ? 'Silver' : 'Bronze' };
}
