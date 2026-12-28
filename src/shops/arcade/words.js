// The word list: a trie coded bit by bit with an adaptive arithmetic coder, about 1.2 bytes a word.
export class Coder {
    constructor(bytes) { this.in = bytes; this.out = []; this.at = this.x = 0; this.lo = 0; this.hi = 0xffffffff; if (bytes) for (let i = 0; i < 4; i++) this.x = (this.x << 8 | (bytes[this.at++] ?? 0)) >>> 0; }
    // One bit whose chance of being 1 is p. Decoding ignores `bit`.
    bit(p, bit) {
        const mid = this.lo + Math.floor((this.hi - this.lo) * p); if (this.in) bit = this.x <= mid; if (bit) this.hi = mid; else this.lo = mid + 1;
        while (((this.lo ^ this.hi) & 0xff000000) === 0) { if (this.in) this.x = (this.x << 8 | (this.in[this.at++] ?? 0)) >>> 0; else this.out.push(this.hi >>> 24); this.lo = this.lo << 8 >>> 0; this.hi = (this.hi << 8 | 255) >>> 0; }
        return bit ? 1 : 0;
    }
    finish() { this.out.push(this.lo >>> 24, this.lo >>> 16 & 255, this.lo >>> 8 & 255, this.lo & 255); return Uint8Array.from(this.out); }
}
const code = (s, i) => i < 0 ? 26 : s.charCodeAt(i) - 97;
/** Runs the same walk for coder and decoder; the callbacks matter only when coding. */
export function model(c, has, isAnswer, next) {
    const n = new Map(), words = [], common = [];
    const flag = (keys, truth) => {           // average of each context's counts, trusting the seen ones more
        let a = 0, b = 0; const seen = keys.map(k => { let s = n.get(k); if (!s) n.set(k, s = [.04, .4]); return s; });
        for (let i = 0; i < seen.length; i++) { const s = seen[i], t = s[0] + s[1], w = W[i] * t / (t + 1.5) / Math.min(.02 + s[0] / t, 1.02 - s[0] / t); a += w * s[0] / t; b += w; }
        const bit = c.bit(Math.min(.9995, Math.max(.0002, a / b)), truth); for (const s of seen) { s[1 - bit]++; if (s[0] + s[1] > 400) { s[0] /= 2; s[1] /= 2; } } return bit;
    };
    const walk = p => {
        const d = p.length; if (d === 5) { words.push(p); if (flag([`a${p[4]}${p[3]}`, `b${p[4]}`, `c${p[1]}${p[2]}`], isAnswer?.(p))) common.push(words.length - 1); return; }
        const l = code(p, d - 1), m = code(p, d - 2), k = code(p, d - 3);
        for (let i = 0; i < 26; i++) { const q = p + String.fromCharCode(97 + i); if (flag([`0${d},${i}`, `1${d},${l},${i}`, `2${d},${m},${l},${i}`, `3${d},${k},${m},${l},${i}`, `4${l},${i}`, `5${m},${l},${i}`, `6${d},${m},${i}`], has?.(q))) walk(q); }
    };
    walk('');
    const order = []; for (let left = common.length; left; left--) { let lo = 0, hi = left; while (hi - lo > 1) { const mid = lo + hi >> 1; if (next && lo === 0 && hi === left) order.push(next()); const v = next ? order[order.length - 1] : 0; if (c.bit((mid - lo) / (hi - lo), v < mid)) hi = mid; else lo = mid; } if (next) { if (left === 1) next(); } else order.push(lo); }
    return { words, common, order };
}
const W = [.1, .5, 1.4, 1.6, .3, 1, .5];
export function decode(bytes) {
    const { words, common, order } = model(new Coder(bytes)), mark = new Set(common), rare = words.filter((_, i) => !mark.has(i)), left = common.map(i => words[i]);
    return { words: rare.concat(order.map(i => left.splice(i, 1)[0])), cut: rare.length };
}
