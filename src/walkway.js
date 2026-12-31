// The walk's files: src/art/walk/<view>/, packed from renders all over the street. Loaded only once the street itself is complete, and then only those around the visitor.
import { Walk } from './street/walk.js';
const WAYS = { land: () => import('./street/way-land.js'), port: () => import('./street/way-port.js') };
/** fetched(url) -> Response, with the site's own retries. */
export async function walkway(street, v, opt, fetched) { const { keys, ways, files } = await WAYS[v](), w = new Walk(street, keys, ways, async name => (await fetched(files(`./${name}.bin`))).arrayBuffer(), { ...opt, tall: v === 'port' }); w.v = v; if (v === 'port') { w.keys.slack = .15; w.keys.deep = [-35, -43]; } /* around the name sign, metres down the street: a third picture sees behind the letters */ w.load().catch(e => { if (!w.dead) { console.warn('No walk this time.', e); w.free(); } }); return w; }
