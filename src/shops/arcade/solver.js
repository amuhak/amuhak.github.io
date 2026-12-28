// github.com/amuhak/WordleSolver, WordleSolver.cpp: guess the word with the most entropy over the words still possible.
// Kept as is: every listed word counts as a possible answer; sums are 32-bit floats taken in bucket order; a tie goes to the
// first word, unless a later one could be the answer; with one or two words left it says the first without scoring.
const POW = [1, 3, 9, 27, 81], f = Math.fround;
export class Solver {
    constructor(words) {
        this.words = words; const n = this.n = words.length, L = this.letters = new Uint8Array(n * 5); this.twice = new Uint8Array(n);
        for (let i = 0; i < n; i++) { for (let k = 0; k < 5; k++) L[i * 5 + k] = words[i].charCodeAt(k) - 97; this.twice[i] = new Set(words[i]).size < 5; }
        this.az = Uint16Array.from(words, (_, i) => i).sort((a, b) => words[a] < words[b] ? -1 : 1);
    }
    feedback(guess, answer) {
        const L = this.letters, g = guess * 5, a = answer * 5, left = new Uint8Array(26), fb = [0, 0, 0, 0, 0];
        for (let i = 0; i < 5; i++) if (L[g + i] === L[a + i]) fb[i] = 2; else left[L[a + i]]++;
        for (let i = 0; i < 5; i++) if (!fb[i] && left[L[g + i]]) { fb[i] = 1; left[L[g + i]]--; }
        return fb.reduce((s, v, i) => s + v * POW[i], 0);
    }
    entropy(counts, n) { let e = 0; for (let b = 0; b < 243; b++) if (counts[b]) { const p = f(counts[b] / n); e = f(e - f(p * f(Math.log2(p)))); } return e; }
    /** Bits every word is expected to give, as a Float32Array. */
    score(possible) {
        const { n, letters: L, twice } = this, m = possible.length, out = new Float32Array(n), counts = new Uint16Array(243), term = new Float32Array(m + 1);
        for (let c = 1; c <= m; c++) { const p = f(c / m); term[c] = f(p * f(Math.log2(p))); }
        const tab = Array.from({ length: 130 }, () => new Uint8Array(m));      // what letter l in place k says about each word
        for (let w = 0; w < m; w++) for (let j = 0; j < 5; j++) { const l = L[possible[w] * 5 + j]; for (let k = 0; k < 5; k++) if (tab[k * 26 + l][w] < 2 * POW[k]) tab[k * 26 + l][w] = j === k ? 2 * POW[k] : POW[k]; }
        for (let g = 0; g < n; g++) {
            counts.fill(0);
            if (twice[g]) for (let w = 0; w < m; w++) counts[this.feedback(g, possible[w])]++;
            else { const [a, b, c, d, e] = [0, 1, 2, 3, 4].map(k => tab[k * 26 + L[g * 5 + k]]); for (let w = 0; w < m; w++) counts[a[w] + b[w] + c[w] + d[w] + e[w]]++; }
            let e = 0; for (let b = 0; b < 243; b++) if (counts[b]) e = f(e - term[counts[b]]); out[g] = e;
        }
        return out;
    }
    /** { guess, bits, climb }: climb is every best-so-far read from a to z, for the show. */
    pick(possible) {
        const m = possible.length; if (m <= 2) return { guess: possible[0], bits: m - 1, climb: [] };
        const e = this.score(possible), can = new Set(possible), climb = []; let best = 0, max = -1, bestCan = false;
        for (let i = 0; i < this.n; i++) if (e[i] > max || (e[i] === max && !bestCan && can.has(i))) { best = i; max = e[i]; bestCan = can.has(i); }
        let top = -1; for (const i of this.az) if (e[i] > top && e[i] < max) climb.push([i, top = e[i]]); else if (i === best) { climb.push([i, max]); break; }
        return { guess: best, bits: max, climb };
    }
    /** A whole game; `first` is the precomputed opening. */
    play(answer, first) {
        let possible = Uint16Array.from({ length: this.n }, (_, i) => i), pick = first; const turns = [];
        while (turns.length < 6) {
            const fb = this.feedback(pick.guess, answer), left = possible.filter(w => this.feedback(pick.guess, w) === fb);
            turns.push({ ...pick, fb, before: possible.length, left }); if (fb === 242) break; possible = left; pick = this.pick(possible);
        }
        return { answer, turns };
    }
}
