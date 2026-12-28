// The walk's files: src/art/walk/<view>/, packed from renders along the way. Loaded only once the street itself is complete.
import { Walk } from './street/walk.js';
import land from './art/walk/land/keys.json';
import landPath from './art/walk/land/path.json';
import port from './art/walk/port/keys.json';
import portPath from './art/walk/port/path.json';
const files = require.context('./art/walk', true, /\.(avif|bin)$/), WAYS = { land: [land, landPath], port: [port, portPath] };
/** fetched(url) -> Response, with the site's own retries. */
export async function walkway(street, v, opt, fetched) { if (!WAYS[v]) return null; const w = new Walk(street, ...WAYS[v], opt); w.v = v; w.load(async (i, n) => { const r = await fetched(files(`./${v}/k${i}-${n}.${n === 'tiles' ? 'bin' : 'avif'}`)); return n === 'tiles' ? r.arrayBuffer() : r.blob(); }).catch(e => { if (!w.dead) { console.warn('No walk this time.', e); w.free(); } }); return w; }
