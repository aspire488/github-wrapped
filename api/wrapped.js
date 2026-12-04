import { inYear, shares } from '../docs/github.js';

// The latest date anywhere on Earth. The page trims to the viewer's own today.
const latest = () => new Date(Date.now() + 14 * 3600e3).toISOString().slice(0, 10);
const USER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const QUERY = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){login name createdAt avatarUrl(size:460)
 contributionsCollection(from:$from,to:$to){
  commitContributionsByRepository(maxRepositories:100){contributions{totalCount}
   repository{nameWithOwner isPrivate primaryLanguage{name}}}
  pullRequestContributionsByRepository(maxRepositories:100){contributions{totalCount}
   repository{nameWithOwner isPrivate stargazerCount owner{login}}}}}}`;

export function parseCalendar(html) {
  const counts = {};
  for (const [, id, n] of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contribution/g))
    counts[id] = n === 'No' ? 0 : Number(n.replaceAll(',', ''));
  const days = [];
  for (const [td] of html.matchAll(/<td[^>]*data-date=[^>]*>/g)) {
    const id = td.match(/\bid="([^"]+)"/)?.[1];
    if (id in counts) days.push([td.match(/data-date="([^"]+)"/)[1], counts[id]]);
  }
  return days.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

const get = (url, headers = {}, init = {}) =>
  fetch(url, { ...init, signal: AbortSignal.timeout(9000), headers: { 'User-Agent': 'github-wrapped', ...headers } });

// Only filtered repo data comes from here. A token can see private work, so the calendar never does.
async function viaGraphql(login, year, token) {
  const r = await get('https://api.github.com/graphql', { Authorization: `Bearer ${token}` },
    { method: 'POST', body: JSON.stringify({ query: QUERY, variables: { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` } }) });
  if (!r.ok) throw new Error(`GraphQL ${r.status}`);
  const { data } = await r.json();
  if (!data?.user) return null;
  const u = data.user, c = u.contributionsCollection, langs = {};
  // A token can see its owner's private repos; their names must never reach a public page.
  const repos = c.commitContributionsByRepository.filter(x => !x.repository.isPrivate);
  for (const { contributions, repository } of repos) {
    const l = repository.primaryLanguage?.name;
    if (l) langs[l] = (langs[l] || 0) + contributions.totalCount;
  }
  repos.sort((a, b) => b.contributions.totalCount - a.contributions.totalCount);
  const outside = c.pullRequestContributionsByRepository.filter(x => !x.repository.isPrivate && x.repository.owner.login !== u.login);
  const star = outside.reduce((a, b) => (b.repository.stargazerCount > (a?.repository.stargazerCount ?? -1) ? b : a), null);
  return {
    year, login: u.login, name: u.name, avatar: u.avatarUrl, since: Number(u.createdAt.slice(0, 4)),
    languages: shares(langs), languageBasis: 'commits',
    topRepos: repos.slice(0, 5).map(x => ({ name: x.repository.nameWithOwner, commits: x.contributions.totalCount })),
    prs: outside.reduce((n, x) => n + x.contributions.totalCount, 0),
    openSource: star && {
      prs: outside.reduce((n, x) => n + x.contributions.totalCount, 0), repos: outside.length,
      biggest: { name: star.repository.nameWithOwner, stars: star.repository.stargazerCount },
    },
  };
}

async function publicDays(login, year) {
  const page = await get(`https://github.com/users/${login}/contributions?from=${year}-01-01&to=${year}-12-31`);
  if (page.status === 404) return null;
  if (!page.ok) throw new Error(`Calendar ${page.status}`);
  const all = parseCalendar(await page.text());
  if (!all.length) throw new Error('Calendar format not recognised');
  return inYear(all, year, latest());
}

export async function wrapped(login, year, token) {
  const days = await publicDays(login, year);
  if (!days) return null;
  const extra = await viaGraphql(login, year, token);
  return extra && { ...extra, days };
}

export default async function handler(req, res) {
  const query = new URL(req.url, 'http://x').searchParams, login = query.get('user') || '';
  const now = new Date().getUTCFullYear(), year = Number(query.get('year') || now);
  const send = (status, body, cache = 'no-store') => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', cache);
    res.end(JSON.stringify(body));
  };
  // Not JSON on purpose: the page then uses the visitor's own GitHub quota.
  const unavailable = status => { res.statusCode = status; res.setHeader('Content-Type', 'text/plain'); res.setHeader('Cache-Control', 'no-store'); res.end('Unavailable'); };
  if (!USER.test(login)) return send(400, { error: 'Squishy squints: that can’t be a GitHub username. Letters, numbers and single hyphens only.' });
  // One year of slack: it can already be January where the visitor is.
  if (!Number.isInteger(year) || year < 2008 || year > now + 1) return send(400, { error: 'That year is not available.' });
  if (!process.env.GITHUB_TOKEN) return unavailable(501);
  try {
    const data = await wrapped(login, year, process.env.GITHUB_TOKEN);
    if (!data) return send(404, { error: `Squishy looked everywhere: nobody called ${login} lives on GitHub. A typo, maybe?` });
    // A past year keeps for a day. This year is still moving.
    send(200, data, `public, s-maxage=${year < now ? 86400 : 3600}`);
  } catch (e) {
    console.error(e.message);
    unavailable(502);
  }
}
