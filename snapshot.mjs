// node snapshot.mjs NAME [YEAR]: saves one user's year so the page works on static hosting.
import { writeFileSync } from 'node:fs';
import { wrapped } from './api/wrapped.js';
const year = Number(process.argv[3] || new Date().getFullYear());
const d = await wrapped(process.argv[2], year, process.env.GITHUB_TOKEN);
if (!d) throw new Error('No such user');
writeFileSync(`docs/data/${d.login.toLowerCase()}-${year}.json`, JSON.stringify(d));
const { days, ...rest } = d;
console.log(rest, days.length, days[0], days.at(-1), 'total', days.reduce((a, x) => a + x[1], 0));
