import { decode } from './words.js';
import { Solver } from './solver.js';
import { first } from './first.js';
onunhandledrejection = e => { throw e.reason; };      // or nobody outside hears that the words did not come
const r = await fetch(new URL('./words.bin', import.meta.url)); if (!r.ok) throw new Error(`${r.status} words`); const list = new Uint8Array(await r.arrayBuffer()); postMessage({});
const { words, cut } = decode(list), solver = new Solver(words);
postMessage({ words: words.join(''), cut });
onmessage = e => postMessage({ id: e.data.id, ...solver.play(e.data.answer, first) });
