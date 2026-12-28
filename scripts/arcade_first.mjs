// The opening guess, which never changes. node scripts/arcade_first.mjs [tree.txt from the C++ solver, to compare every game]
import { readFileSync, writeFileSync } from 'node:fs';
import { decode } from '../src/shops/arcade/words.js';
import { Solver } from '../src/shops/arcade/solver.js';
const at = p => new URL('../src/shops/arcade/' + p, import.meta.url); let t = performance.now(); const lap = m => { console.log(m, Math.round(performance.now() - t), 'ms'); t = performance.now(); };
const { words, cut } = decode(new Uint8Array(readFileSync(at('words.bin')))); lap('unpack'); const s = new Solver(words), all = Uint16Array.from(words, (_, i) => i), first = s.pick(all); lap('first guess');
console.log(words[first.guess], first.bits, first.climb.map(([i, b]) => words[i] + ' ' + b.toFixed(3)).join(', '));
writeFileSync(at('first.js'), `// scripts/arcade_first.mjs: the opening guess and every best-so-far on the way to it\nexport const first = ${JSON.stringify({ ...first, bits: +first.bits.toFixed(5), climb: first.climb.map(([i, b]) => [i, +b.toFixed(3)]) })};\n`);
if (process.argv[2]) {
    const ref = readFileSync(process.argv[2], 'latin1').trim().split(/\r?\n/).map(l => l.split(' ').slice(1)); let same = 0, states = 0; const bad = [], times = [];
    const walk = (possible, pick, seq) => {
        const next = [...seq, words[pick.guess]], by = new Map(); for (const w of possible) { if (w === pick.guess) { if (ref[w].join() === next.join()) same++; else bad.push([words[w], next.join(' '), ref[w].join(' ')]); continue; } const fb = s.feedback(pick.guess, w); by.has(fb) ? by.get(fb).push(w) : by.set(fb, [w]); }
        for (const [, l] of by) { states++; const a = performance.now(), p = s.pick(l); times.push([performance.now() - a, l.length]); walk(l, p, next); }
    };
    walk(all, first, []); lap(`${states} states`); times.sort((a, b) => b[0] - a[0]); console.log('same game as the C++:', same, 'of', words.length, bad.slice(0, 12), 'slowest guess', times[0]);
}
void cut;
