import { decode } from './words.js';
import { Solver } from './solver.js';
import { first } from './first.js';
const { words, cut } = decode(new Uint8Array(await (await fetch(new URL('./words.bin', import.meta.url))).arrayBuffer())), solver = new Solver(words);
postMessage({ words: words.join(''), cut });
onmessage = e => postMessage({ id: e.data.id, ...solver.play(e.data.answer, first) });
