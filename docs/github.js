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
  const json = path => fetch(`https://api.github.com/${path}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const prQuery = encodeURIComponent(`type:pr is:public author:${login} -user:${login} created:${year}-01-01..${year}-12-31`);
  const [user, repos, prs] = await Promise.all([
    json(`users/${login}`),
    json(`users/${login}/repos?per_page=100&sort=pushed`),
    json(`search/issues?per_page=100&q=${prQuery}`),
  ]);
  const langs = {};
  for (const r of repos || []) if (!r.fork && r.language && r.pushed_at >= `${year}` && r.created_at < `${year + 1}`) langs[r.language] = (langs[r.language] || 0) + 1;
  return {
    year, login: user?.login || login, name: user?.name || null, avatar: user?.avatar_url || null, since: user ? Number(user.created_at.slice(0, 4)) : null, days,
    languages: shares(langs), languageBasis: 'repos', topRepos: [], prs: prs?.total_count ?? null, // 0 is none, null is refused
    openSource: prs?.total_count ? {
      prs: prs.total_count,
      repos: prs.total_count <= 100 ? new Set(prs.items.map(i => i.repository_url)).size : null, // only one page is read
      biggest: null,
    } : null,
  };
}

export async function calendar(login, year) {
  const r = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=${year}`);
  if (r.status === 404) throw new Error(`GitHub has no user called ${login}.`);
  if (!r.ok) throw new Error('The contribution calendar did not load. Try again in a minute.');
  return inYear((await r.json()).contributions.map(d => [d.date, d.count]), year);
}

// [[2025, 2], [2026, 1323]]. Only the time machine card needs it, so a failure just drops that card.
export async function history(login) {
  try {
    const r = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=all`, { signal: AbortSignal.timeout(6000) });
    return r.ok ? Object.entries((await r.json()).total).map(([y, n]) => [Number(y), n]).sort((a, b) => a[0] - b[0]) : [];
  } catch { return []; }
}

// Signals for the dev card that the calendar cannot give. Anything GitHub refuses stays null.
export async function factors(login, year) {
  const json = path => fetch(`https://api.github.com/${path}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const q = encodeURIComponent;
  const [user, repos, reviews] = await Promise.all([
    json(`users/${login}`),
    json(`search/repositories?per_page=100&sort=stars&q=${q(`user:${login} is:public`)}`),
    json(`search/issues?per_page=1&q=${q(`type:pr is:public reviewed-by:${login} -author:${login} created:${year}-01-01..${year}-12-31`)}`),
  ]);
  return { followers: user?.followers ?? null, stars: repos ? repos.items.reduce((n, r) => n + r.stargazers_count, 0) : null, reviews: reviews?.total_count ?? null };
}

export const fromBrowser = async (login, year) => publicProfile(login, year, await calendar(login, year));
