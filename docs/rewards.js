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

// Six stats from 40 to 99. Log scales, so the first hundred counts for more than the fiftieth hundred.
// The rating is the mean of the best four: nobody is marked down for having a speciality.
export function rating(s, data) {
  const log = (n, max) => Math.round(40 + 59 * Math.min(1, Math.log1p(n) / Math.log1p(max)));
  const stats = [
    ['Volume', log(s.total, 5000)], ['Streak', log(s.streak.n, 180)], ['Burst', log(s.bestDay[1], 100)],
    ['Rhythm', Math.round(40 + 59 * (s.active / data.days.length))],
    ['Range', Math.round(40 + 59 * Math.min(1, data.languages.length / 5))], ['Reach', log(data.openSource?.prs || 0, 100)],
  ];
  const best = stats.map(x => x[1]).sort((a, b) => b - a).slice(0, 4), score = Math.round(best.reduce((a, b) => a + b) / 4);
  return { score, stats, tier: score >= 88 ? 'Holo' : score >= 78 ? 'Gold' : score >= 65 ? 'Silver' : 'Bronze' };
}
