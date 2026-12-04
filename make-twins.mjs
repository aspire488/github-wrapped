// Candidates: a hand-picked list of well-known developers, so your twin is someone you may have heard of.
// Fame only decides who is on the list. The match itself compares how people work, never followers or stars.
// Each candidate is measured with the same features() the browser uses on the visitor.
import { writeFileSync } from 'node:fs';
import { features, pack, unpack, distance } from './docs/twin.js';
import { shares } from './docs/github.js';

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('Set GITHUB_TOKEN. It is used only here, never shipped.');
const year = 2026, today = new Date().toISOString().slice(0, 10);
// Deterministic sampling for calibration, so the same data gives the same index.
let seed = 2026; const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);

const screen = `torvalds karpathy ThePrimeagen pewdiepie-archdaemon t3dotgg sindresorhus gaearon yyx990803 antirez dhh mitchellh geohot simonw antfu Rich-Harris
  tj addyosmani paulirish kentcdodds rauchg fabpot taylorotwell jessfraz bradfitz rsc mojombo defunkt wycats jeresig substack isaacs mrdoob
  sebmarkbage acdlite developit ryanflorence mjackson shadcn leerob timneutkens jaredpalmer swyx wesbos bradtraversy getify mdo jashkenas
  sophiebits tannerlinsley colinhacks dtolnay BurntSushi matklad steveklabnik fasterthanlime jonhoo andrewrk mitsuhiko gvanrossum ambv
  tiangolo charliermarsh samuelcolvin kennethreitz hynek fchollet soumith rasbt lucidrains ggerganov jph00 evanw egoist posva bvaughn kdy1
  Jarred-Sumner devongovett ljharb feross gr2m mcollina josevalim chrismccord tenderlove matz JakeWharton chrisbanes kripken surma
  jakearchibald tpope junegunn folke tjdevries mattn sharkdp ocornut floooh raysan5 jart rui314 fogleman hadley jennybc yihui davidfowl
  shanselman migueldeicaza jamesmontemagno ahejlsberg DanielRosenwasser orta drcmda trekhleb kamranahmedse jwasham donnemartin ruanyf
  sorrycc afc163 sokra zkochan pi0 danielroe Atinux sxzz patak-dev bluwy natemoo-re matthewp mattpocock TkDodo KATT juliusmarminge
  cassidoo shiffman benawad holman jlord mxcl`.split(/\s+/).filter(Boolean);

// 2. Their public 2026 calendar and languages, 10 people per GraphQL call (bigger calls time out). The query mirrors github.js for the visitor.
const field = (login, i) => `u${i}: user(login: ${JSON.stringify(login)}) { login name databaseId
  contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${today}T23:59:59Z") { contributionCalendar { weeks { contributionDays { date contributionCount } } } }
  repositories(first: 30, ownerAffiliations: OWNER, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) { nodes { primaryLanguage { name } pushedAt createdAt } } }`;
const langTable = [], rows = [], vectors = [];
let asked = 0, refused = 0, tooQuiet = 0;
for (let i = 0; i < screen.length; i += 10) {
  const batch = screen.slice(i, i + 10);
  let body;
  for (let tries = 0; tries < 4; tries++) {
    const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: `{ ${batch.map(field).join('\n')} rateLimit { remaining resetAt } }` }) });
    if (r.ok) { body = await r.json().catch(() => null); if (body) break; }
    const wait = r.status === 403 || r.status === 429 ? 60000 : 2000 * 2 ** tries;
    console.log('GraphQL', r.status, 'batch', i, 'waiting', wait / 1000, 's');
    await new Promise(done => setTimeout(done, wait + rand() * 1000));
  }
  asked += batch.length;
  for (let j = 0; j < batch.length; j++) {
    const u = body?.data?.[`u${j}`];
    if (!u) { refused++; continue; } // renamed, deleted, an organization, or the call failed
    const days = u.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays).map(d => [d.date, d.contributionCount]).filter(([d]) => d.startsWith(`${year}-`) && d <= today);
    const langs = {};
    for (const r of u.repositories.nodes) if (r.primaryLanguage && r.pushedAt >= `${year}` && r.createdAt < `${year + 1}`) langs[r.primaryLanguage.name] = (langs[r.primaryLanguage.name] || 0) + 1;
    const total = days.reduce((n, d) => n + d[1], 0), active = days.filter(d => d[1]).length, f = features(days, shares(langs));
    if (!f || total < 30 || active < 20) { tooQuiet++; continue; }
    rows.push([u.login, u.name && u.name !== u.login ? u.name : null, u.databaseId, pack(f, langTable)]);
  }
  const left = body?.data?.rateLimit?.remaining;
  if (i % 500 === 0) console.log(`${asked}/${screen.length} asked, ${rows.length} kept, ${left} points left`);
  if (left != null && left < 200) await new Promise(done => setTimeout(done, Math.max(0, Date.parse(body.data.rateLimit.resetAt) - Date.now()) + 5000));
}

// 3. Calibration: distances between 3,000 random pairs. A match is shown as the share of pairs that are further apart.
rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
const all = rows.map(r => unpack(r[3], langTable)), calibration = [];
for (let k = 0; k < 3000 && all.length > 1; k++) { // with a short list, pairs repeat: fine for a percentile
  const a = Math.floor(rand() * all.length); let b = Math.floor(rand() * (all.length - 1)); if (b >= a) b++;
  calibration.push(Math.round(distance(all[a], all[b]) * 1e4) / 1e4);
}
calibration.sort((a, b) => a - b);
const index = {
  version: `${today}.${rows.length}`, built: today, year,
  coverage: { source: 'hand-picked well-known developers', screened: asked, kept: rows.length, notFound: refused, tooQuiet,
    rule: `30 or more public contributions and 20 or more active days in ${year}` },
  langs: langTable, calibration, rows,
};
writeFileSync('docs/twins.js', `// Generated by make-twins.mjs on ${today}. Do not edit by hand.
export const INDEX = ${JSON.stringify(index)};
`);
console.log('done', index.version, JSON.stringify(index.coverage));
