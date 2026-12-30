// The walk's files: src/art/walk/<view>/, packed from renders all over the street. Loaded only once the street itself is complete, and then only those around the visitor.
import { Walk } from './street/walk.js';
import land from './art/walk/land/keys.json';
import landWays from './art/walk/land/ways.json';
import port from './art/walk/port/keys.json';
import portWays from './art/walk/port/ways.json';
const files = require.context('./art/walk', true, /\.bin$/), WAYS = { land: [land, landWays], port: [port, portWays] };
/** fetched(url) -> Response, with the site's own retries. */
export function walkway(street, v, opt, fetched) { const w = new Walk(street, ...WAYS[v], async name => (await fetched(files(`./${v}/${name}.bin`))).arrayBuffer(), { ...opt, tall: v === 'port' }); w.v = v; if (v === 'port') { w.keys.slack = .15; w.keys.deep = [-35, -43]; } /* around the name sign, metres down the street: a third picture sees behind the letters */ w.load().catch(e => { if (!w.dead) { console.warn('No walk this time.', e); w.free(); } }); return w; }
