const weekday = d => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0

// days: [['2026-01-31', count], ...] in date order
export function stats(days) {
  const s = { total: 0, active: 0, week: Array(7).fill(0), streak: { n: 0 }, bestDay: days[0], bestWeek: { n: -1 }, bestMonth: { n: -1 } };
  const months = {}, weeks = {};
  let run = 0, start, monday;
  for (const [date, n] of days) {
    const wd = weekday(date);
    if (!monday || wd === 0) monday = date;
    s.total += n;
    s.week[wd] += n;
    months[date.slice(0, 7)] = (months[date.slice(0, 7)] || 0) + n;
    weeks[monday] = (weeks[monday] || 0) + n;
    if (n > s.bestDay[1]) s.bestDay = [date, n];
    if (!n) { run = 0; continue; }
    s.active++;
    if (!run++) start = date;
    if (run > s.streak.n) s.streak = { n: run, start, end: date };
  }
  for (const [k, n] of Object.entries(months)) if (n > s.bestMonth.n) s.bestMonth = { key: k, n };
  for (const [k, n] of Object.entries(weeks)) if (n > s.bestWeek.n) s.bestWeek = { start: k, n };
  s.months = Object.entries(months).slice(-12);
  s.status = status(days, s);
  s.peak = s.week.indexOf(Math.max(...s.week));
  return s;
}

// One label per year, always with the number that earned it.
function status(days, s) {
  const sum = list => list.reduce((a, d) => a + d[1], 0), pct = n => Math.round((n / s.total) * 100);
  const late = pct(sum(days.slice(-90))), weekend = pct(s.week[5] + s.week[6]), active = Math.round((s.active / days.length) * 100);
  const burst = pct(sum([...days].sort((a, b) => b[1] - a[1]).slice(0, 10)));
  const early = pct(sum(days.slice(0, 90)));
  if (s.streak.n >= 60) return ['Marathoner', `${s.streak.n} days without a break`, 'You don’t stop. Ever.'];
  if (active >= 60) return ['Metronome', `Active on ${active}% of days`, 'Clocks are set by you'];
  if (late >= 60 && days.length >= 180) return ['Late bloomer', `${late}% of your year came in its last 90 days`, 'You saved the best for last'];
  if (early >= 60 && days.length >= 180) return ['Fast starter', `${early}% of your year came in its first 90 days`, 'Out of the gate like a rocket'];
  if (s.active <= 10) return ['Rare gem', `Active on ${s.active} day${s.active === 1 ? '' : 's'}`, 'Seldom seen, always noticed'];
  if (weekend >= 40) return ['Weekend warrior', `${weekend}% of your year came on weekends`, 'Saturday is your Monday'];
  if (burst >= 50) return ['Sprinter', `${burst}% of your year came on 10 days`, 'All gas, then a long nap'];
  return ['Steady builder', `Active on ${s.active} days`, 'Brick by brick, it got built'];
}
