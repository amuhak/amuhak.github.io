// Pack the solver's word list, order included (its index breaks ties). node scripts/arcade_words.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { Coder, decode, model } from '../src/shops/arcade/words.js';
const at = p => new URL('../' + p, import.meta.url), list = readFileSync(at('.work/ref/WordleSolver/wordleWordList.txt'), 'latin1').split(/\s+/).filter(Boolean);
const cut = list.findIndex((w, i) => i && w < list[i - 1]), answers = list.slice(cut), sorted = [...list].sort(), isAnswer = new Set(answers), prefixes = new Set(sorted.flatMap(w => [1, 2, 3, 4, 5].map(n => w.slice(0, n))));
const rank = sorted.filter(w => isAnswer.has(w)), left = [...rank], order = answers.map(w => { const i = left.indexOf(w); left.splice(i, 1); return i; }); let k = 0;
const c = new Coder(); model(c, p => prefixes.has(p), w => isAnswer.has(w), () => order[k++]);
const out = c.finish(); writeFileSync(at('src/shops/arcade/words.bin'), out);
const back = decode(new Uint8Array(out)); if (back.words.join() !== list.join() || back.cut !== cut) throw Error('round trip failed');
console.log(list.length, 'words,', answers.length, 'at the end in their own order,', out.length, 'bytes');
