// One request per URL for the whole visit: a year switch or a replay reuses answers. Refusals are not kept, so they retry.
const asked = new Map();
const json = path => {
  const key = path.toLowerCase();
  if (!asked.has(key)) asked.set(key, ask(path).then(a => { if (!a.body) asked.delete(key); return a; }));
  return asked.get(key);
};
// body is null when there is no answer. until is when a rate limit lifts, in ms, or 0 for any other failure.
async function ask(path) {
  try {
    const r = await fetch(`https://api.github.com/${path}`);
    return r.ok ? { body: await r.json(), until: 0 } : { body: null, until: limitLifts(r) };
  } catch { return { body: null, until: 0 }; }
}
// GitHub sends 429, or 403 with nothing remaining or a retry-after. Any other 403 is a plain refusal.
function limitLifts({ status, headers }) {
  const wait = Number(headers.get('retry-after')), spent = headers.get('x-ratelimit-remaining') === '0';
  if (status !== 429 && !(status === 403 && (wait || spent))) return 0;
  if (wait) return Date.now() + wait * 1000;
  return (spent && Number(headers.get('x-ratelimit-reset')) * 1000) || Date.now() + 60000;
}
const lastLimit = answers => Math.max(...answers.map(a => a.until));

export const limitNote = (until, now = Date.now()) => (now < until
  ? `GitHub is limiting requests from your connection, so some numbers are missing. You can get them after ${new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
  : 'GitHub is ready again. Get the numbers that were missing?');

// Everything that needs no token, for when the server route is missing or cannot answer.
export const shares = weights => {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  return Object.entries(weights).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([name, n]) => ({ name, share: n / total }));
};

export const thisYear = () => new Date().getFullYear();
const localDate = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// Calendars come padded to whole weeks and run on to December 31. A story ends on the day it is watched.
export const inYear = (days, year, today = localDate(new Date())) => days.filter(([d]) => d.startsWith(`${year}-`) && d <= today);

// days comes from the caller. If GitHub rate limits the rest, the calendar alone still makes a story.
export async function publicProfile(login, year, days) {
  const prQuery = encodeURIComponent(`type:pr is:public author:${login} -user:${login} created:${year}-01-01..${year}-12-31`);
  const answers = await Promise.all([
    json(`users/${login}`),
    json(`users/${login}/repos?per_page=100&sort=pushed`),
    json(`search/issues?per_page=100&q=${prQuery}`),
  ]);
  const [user, repos, prs] = answers.map(a => a.body);
  const langs = {};
  for (const r of repos || []) if (!r.fork && r.language && r.pushed_at >= `${year}` && r.created_at < `${year + 1}`) langs[r.language] = (langs[r.language] || 0) + 1;
  return {
    limitedUntil: lastLimit(answers),
    year, login: user?.login || login, name: user?.name || null, avatar: user?.avatar_url || null, since: user ? Number(user.created_at.slice(0, 4)) : null, days,
    languages: shares(langs), languageBasis: 'repos', topRepos: [], prs: prs?.total_count ?? null, // 0 is none, null is refused
    openSource: prs?.total_count ? {
      prs: prs.total_count,
      repos: prs.total_count <= 100 ? new Set(prs.items.map(i => i.repository_url)).size : null, // only one page is read
      biggest: null,
    } : null,
  };
}

// Busy moments: the calendar service allows a few reads a second, so a refusal (429) or a hiccup (5xx) waits and tries again.
async function patient(url, tries = 3) {
  for (let n = 1; ; n++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(e => (n < tries ? null : Promise.reject(e)));
    if (r && (r.ok || r.status === 404 || (r.status !== 429 && r.status < 500) || n >= tries)) return r;
    const wait = Number(r?.headers.get('retry-after')) || n * 1.5 + Math.random(); // jitter, so a crowd does not retry in step
    await new Promise(done => setTimeout(done, Math.min(wait, 8) * 1000));
  }
}

export async function calendar(login, year) {
  const r = await patient(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=${year}`);
  if (r.status === 429) throw new Error('Squishy says: lots of people are unwrapping right now. Give it a minute and try again.');
  if (r.status === 404) throw new Error(`Squishy looked everywhere: nobody called ${login} lives on GitHub. A typo, maybe?`);
  if (!r.ok) throw new Error('The contribution calendar did not load. Try again in a minute.');
  return inYear((await r.json()).contributions.map(d => [d.date, d.count]), year);
}

// [[2025, 2], [2026, 1323]]. Only the time machine card needs it, so a failure just drops that card.
export async function history(login) {
  try {
    const r = await patient(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=all`, 2);
    return r.ok ? Object.entries((await r.json()).total).map(([y, n]) => [Number(y), n]).sort((a, b) => a[0] - b[0]) : [];
  } catch { return []; }
}

// Signals for the dev card that the calendar cannot give. Anything GitHub refuses stays null.
export async function factors(login, year) {
  const q = encodeURIComponent;
  const answers = await Promise.all([
    json(`users/${login}`),
    json(`search/repositories?per_page=100&sort=stars&q=${q(`user:${login} is:public`)}`),
    json(`search/issues?per_page=1&q=${q(`type:pr is:public reviewed-by:${login} -author:${login} created:${year}-01-01..${year}-12-31`)}`),
  ]);
  const [user, repos, reviews] = answers.map(a => a.body);
  return { limitedUntil: lastLimit(answers), followers: user?.followers ?? null, stars: repos ? repos.items.reduce((n, r) => n + r.stargazers_count, 0) : null, reviews: reviews?.total_count ?? null };
}

export const fromBrowser = async (login, year) => publicProfile(login, year, await calendar(login, year));
