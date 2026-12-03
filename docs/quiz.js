const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// The reaction to a guess. turn varies the line. Ranked options run from low to high, so it can tell over from under.
export function verdict({ options, answer, ranked }, picked, turn) {
  if (picked === answer) return ['You know yourself', 'Bravo. Spot on', 'Now that’s something, mahn', 'Okay, genius'][turn % 4];
  if (!ranked) return `Oopsie! You said ${picked}. ${answer} ${turn % 2 ? 'says hi' : 'would like a word'}`;
  return options.indexOf(picked) < options.indexOf(answer)
    ? `Oopsie! ${picked}? It’s ${answer}. Didn’t see that coming, did you?`
    : `Oopsie! ${picked}? It’s ${answer}. Love the confidence though`;
}

// Each question has one right answer. When the data has a tie or too few options there is no question.
export function quizzes(s, languages, basis) {
  const out = {};
  const rest = s.week.map((n, i) => [n, i]).filter(([n]) => n < s.week[s.peak]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(d => d[1]);
  if (rest.length === 3 && s.week.filter(n => n === s.week[s.peak]).length === 1)
    out.week = { q: 'Which day did you code the most?', options: [s.peak, ...rest].sort((a, b) => a - b).map(i => DAYS[i]), answer: DAYS[s.peak] };

  const n = s.streak.n, label = v => `${v} day${v === 1 ? '' : 's'}`;
  // The right answer moves between first, second and last depending on the number.
  const wrong = n < 5 ? [n + 2, n + 5] : [[0.4, 0.7], [0.6, 1.7], [1.5, 2.3]][n % 3].map(f => Math.round(n * f));
  out.streak = { ranked: true, q: 'How long was your longest streak?', options: [n, ...wrong].sort((a, b) => a - b).map(label), answer: label(n) };

  if (languages.length >= 3 && languages[0].share > languages[1].share)
    out.language = {
      q: basis === 'commits' ? 'Which language got the most commits?' : 'Which language is in most of your repos?',
      options: languages.slice(0, 4).map(l => l.name).sort(), answer: languages[0].name,
    };
  return out;
}
