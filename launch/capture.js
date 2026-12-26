// Snapshots one real story's data into launch/out/data.json, so the film renders the same frames every time.
// Same steps as make() in docs/app.js; the server route is the live one, with the browser-only path as fallback.
import { factors, fromBrowser, history, inYear } from '../docs/github.js';
import { features, findTwin } from '../docs/twin.js';
import { INDEX } from '../docs/twins.js';

export async function capture(login, year) {
  const r = await fetch(`https://github-wrapped-red.vercel.app/api/wrapped?user=${login}&year=${year}`).catch(() => null);
  const base = r?.ok ? await r.json() : await fromBrowser(login, year);
  const [past, signals] = await Promise.all([history(login), factors(login, year)]);
  const data = { ...base, history: past, factors: signals, days: inYear(base.days, year) };
  data.twin = findTwin(features(data.days, data.languages), data.login, INDEX, 0);
  data.twinPool = INDEX.rows.length;
  await fetch('http://127.0.0.1:4177/data.json', { method: 'PUT', body: JSON.stringify(data) });
  return data;
}
