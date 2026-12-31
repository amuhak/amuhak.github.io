// Refreshes the saved listings that stand in when the live feed is out of reach. node scripts/jobs_save.mjs
import { writeFileSync } from 'node:fs';
import { stream, choose } from '../src/shops/jobs/feed.js';
const f = await stream('https://data.amuhak.com/listings.ndjson.br'), rows = choose(f.rows, 16), out = new URL('../src/shops/jobs/saved.json', import.meta.url);
writeFileSync(out, `{"generated_at":"${new Date(f.at).toISOString()}","window_days":${f.days},"count":${f.count},"rows":[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]}\n`);
console.log(f.rows.length, 'read,', rows.length, 'saved', new Date(f.at).toISOString());
