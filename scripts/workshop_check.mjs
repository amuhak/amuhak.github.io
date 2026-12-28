// How well does the bench read real handwriting drawn as strokes? Pen width is chosen on training digits, then scored once on the 10,000 test digits.
import { readFileSync } from 'node:fs';
import { network } from '../src/shops/workshop/brain.js';
import { image, PEN } from '../src/shops/workshop/ink.js';
const at = p => new URL('../' + p, import.meta.url), raw = readFileSync(at('src/shops/workshop/net.bin')), net = network(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
const load = n => { const b = readFileSync(at(`.work/strokes_${n}.bin`)), out = []; for (let i = 0; i < b.length;) { const y = b.readUInt16LE(i), m = b.readUInt16LE(i + 2); i += 4; const s = []; for (let k = 0; k < m; k++, i += 4) s.push([[b[i], b[i + 1]], [b[i + 2], b[i + 3]]]); out.push([y, s]); } return out; };
const score = (set, pen) => { const per = Array.from({ length: 10 }, () => [0, 0]); let ok = 0; for (const [y, s] of set) { const hit = net.read(image(s, 0, pen)) === y; ok += hit; per[y][0] += hit; per[y][1]++; } return [ok / set.length, per.map(([a, b]) => Math.round(a / b * 100))]; };
const train = load('train'); for (const pen of [1.6, 2, 2.4, 2.8, 3.2, 3.6]) console.log('train, pen', pen, score(train, pen)[0]);
console.log('test, pen', PEN, ...score(load('test'), PEN));
