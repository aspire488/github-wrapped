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
    add(level(s.streak.n, [[3, 'Warm streak'], [7, 'Week on fire'], [21, 'Unstoppable'], [50, 'Iron streak'], [100, 'Eternal flame']]), fmt(s.streak.n), 'days in a row, no excuses'),
    add(level(s.bestDay[1], [[10, 'Big day'], [25, 'Deep focus'], [50, 'Keyboard smoke']]), fmt(s.bestDay[1]), 'in one day. Who does that?'),
    add(o && level(o.prs, [[1, 'Good neighbour'], [10, 'Open source regular'], [50, 'Everyone’s hero']]), o && fmt(o.prs), o?.prs === 1 ? 'pull request in the OSS ledger' : 'pull requests in the OSS ledger'),
    add(level(gap, [[14, 'Welcome back'], [30, 'The comeback']]), fmt(gap), 'quiet days, then boom'),
    add(o?.biggest && level(o.biggest.stars, [[1000, 'Famous friends'], [50000, 'Big league']]), o?.biggest && `${Math.round(o.biggest.stars / 1000)}k`, 'stars on a repo you helped. Fancy.'),
    add(level(l.length, [[3, 'Multilingual'], [5, 'Polyglot']]), String(l.length), 'top languages. Show-off.'),
    add(weekend >= 35 && 'Weekend shift', `${weekend}%`, 'on weekends. Brunch who?'),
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
  const pct = Math.round(s.active / data.days.length * 100), per = Number.isInteger(each) ? each : each.toFixed(1);
  const why = `${pct ? `Active ${pct}% of days` : `Active on ${s.active} day${s.active === 1 ? '' : 's'}`}, ${per} contribution${per == 1 ? '' : 's'} each time`;
  if (weekend >= 45) return ['Rio', -22.9, -43.2, 'Comes alive at the weekend', `${weekend}% of your year came on weekends`];
  if (often) return hard ? ['Tokyo', 35.7, 139.7, 'Bright, busy, never quite asleep', why] : ['Kyoto', 35, 135.8, 'Small careful work, again and again', why];
  return hard ? ['Reykjavik', 64.1, -21.9, 'Quiet for ages, then it erupts', why] : ['Lisbon', 38.7, -9.1, 'Unhurried, and gets there anyway', why];
}

// How a year was worked, not how much: each habit is 0 to 1, so nobody needs big numbers to match.

export const TIERS = [[0, 'Spark'], [40, 'Bronze'], [50, 'Silver'], [60, 'Gold'], [70, 'Platinum'], [80, 'Diamond'], [90, 'Holo'], [95, 'Legend']];
// Four neighbouring tiers, with the right one in a spot that depends on the score.
export function tierQuiz({ score, tier }) {
  const names = TIERS.map(t => t[1]), from = Math.min(names.length - 4, Math.max(0, names.indexOf(tier) - score % 4));
  return { ranked: true, q: 'Drumroll… guess your dev card', options: names.slice(from, from + 4), answer: tier };
}

// The sticker slapped on a card, picked by the number under it. Small numbers get a cheer, never a joke at their expense.
const SHOUTS = {
  total: [[1, 'Small start. Big energy.'], [10, 'Every commit counts here'], [50, 'Quietly building. Respect.'], [100, 'Okay, we see you'], [500, 'Bravo. You really did that'], [1000, 'Deyumn. That much?!'], [5000, 'Main character year'], [20000, 'Legend behaviour, honestly']],
  day: [[1, 'One good day is a win'], [4, 'Small steps, real progress'], [10, 'Fully locked in'], [25, 'Somebody check the keyboard'], [50, 'Your keyboard filed a complaint'], [200, 'That was ONE day?!']],
  streak: [[1, 'One day at a time. You got this'], [2, 'Two in a row. That’s how it starts'], [3, 'Warming up'], [7, 'A whole week. Proud of you'], [21, 'Three weeks. Zero excuses'], [50, 'Your calendar is scared'], [100, 'A hundred days. Respect.']],
  prs: [[1, 'First dent in open source'], [3, 'Open source says thanks'], [10, 'The OSS ledger knows your name'], [50, 'The OSS ledger needs more pages'], [500, 'You basically live upstream']],
  intro: [[1, 'Big or small, it’s all yours'], [100, 'Ready? This is a good one'], [1000, 'Oh, this is going to be fun'], [5000, 'Main character energy']],
  month: [[1, 'That month had a spark'], [20, 'Look at you go'], [100, 'Now that’s something'], [500, 'Who was that?!'], [2000, 'Peak you, right there']],
  weekday: [[0, 'Every day is a fresh start'], [18, 'Creature of habit'], [25, 'Nobody does it like you'], [40, 'Sacred day. Do not disturb']],
  languages: [[1, 'One love. Loyal to the end'], [2, 'Bilingual. Smooth.'], [3, 'Fluent in bugs and fixes'], [5, 'Polyglot alert']],
  growth: [[0, 'Comeback season is loading'], [0.5, 'Still very much in the game'], [1, 'New high score!']],
  self: [[0, 'Quality over quantity'], [0.15, 'Your pace. Your rules.'], [0.4, 'One of a kind'], [0.8, 'Unreal consistency']],
  finale: [[1, 'You showed up. That’s the win'], [100, 'That’s a wrap!'], [1000, 'You really did all that'], [5000, 'Take a bow']],
  twin: [[0, 'Twin, keep up!'], [95, 'Same brain, different repo'], [98, 'Separated at git init']],
  card: [[0, 'Every legend starts here'], [40, 'You’re on the board'], [50, 'Getting serious'], [60, 'Real gold. Proud of you'], [70, 'Platinum?! Look at you'], [80, 'Built under pressure'], [90, 'Frame this one'], [95, 'They’ll write docs about you']],
};
export const shout = (kind, n) => level(n, SHOUTS[kind]);
// Squishy's second thought, a beat after each sticker. Kind to every year, big or small; the same sticker always gets the same one.
export const AFTER = ['Squishy approves', 'I’d frame that', 'Screenshot this one', 'Write that down', 'My squares are tingling', 'That’s so you',
  'Noted. Proudly.', 'Keep going, it gets better', 'I counted twice', 'Tell your friends', 'Chef’s kiss', 'Okay, main character', 'Big fan, no notes', 'Saving this one for later',
  'Psst. That one’s a keeper', 'Between you and me: wow', 'I’m telling the other blobs', 'Adding this to my scrapbook', 'Quietly losing my mind'];
// The secret. Squishy lives in your contribution graph and has opinions about it.
export const SECRET = [
  [0, ['Come here a sec.', 'Quiet years are seeds.', 'I’ll save you a square. See you soon.']],
  [50, ['Small confession:', 'I peeked at your graph twice.', 'It’s the kind that keeps growing.']],
  [500, ['Can I tell you something?', 'Your graph glowed.', 'I checked. It’s not a bug.']],
];
export const after = str => AFTER[[...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AFTER.length];
// The mascot's goodbye, picked by the dev card score: a headline and two lines.
const GOODBYES = [
  [0, ['Proud of you', 'Every big tree was a tiny seed.', 'Next year, we grow. Together.']],
  [40, ['You showed up', 'That’s the hardest part.', 'Next year is yours to take.']],
  [50, ['Look at you go', 'Something good is brewing here.', 'Don’t stop now, okay?']],
  [60, ['Bravo, truly', 'You put in real work this year.', 'I was cheering the whole time.']],
  [70, ['You really did that', 'Now that’s something.', 'Go tell somebody about it.']],
  [80, ['Deyumn. What a year', 'I got tired just counting it.', 'Please drink some water.']],
  [90, ['I’m not crying', 'Okay, maybe a little.', 'That was a beautiful year.']],
  [95, ['Can I get an autograph?', 'Legends are supposed to be rare.', 'Thank you for being one.']],
];
export const goodbye = score => level(score, GOODBYES);
// Only years with contributions, newest first.
export const activeYears = (history, year, total) => [...new Map([...history, [year, total]])].filter(([, n]) => n > 0).sort((a, b) => b[0] - a[0]);
// One kind line for each year in the end screen's dropdown.
export function yearShout(years, year, now) {
  const n = years.find(y => y[0] === year)[1], most = Math.max(...years.map(y => y[1]));
  if (years.length === 1) return 'Your first chapter. Bravo for starting.';
  if (n === most) return 'Your biggest year. Absolute cinema.';
  if (year === now) return 'Still being written. Looking good.';
  if (year === years.at(-1)[0]) return 'Where it all began. Look at you now.';
  return n >= 1000 ? `Deyumn. ${fmt(n)} in one year?!` : n >= 100 ? 'You really did that. Worth a replay.' : 'A quiet one. Still yours, still counts.';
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
  return { score, stats: rows.map(([name, n]) => [name, n]), tier: level(score, TIERS) };
}
