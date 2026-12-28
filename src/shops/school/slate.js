// The board itself: chalk caught on the tooth of the slate, and an eraser that never quite cleans it.
import { rng } from './hand.js';
export const CHALK = [[236, 234, 222], [247, 214, 104], [240, 128, 116], [140, 190, 222]];
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;

export class Slate {
    constructor(w, h, parts) { this.w = w; this.h = h; this.rand = rng(91); this.box = null; if (parts) Object.assign(this, parts); else { this.cov = new Uint8Array(w * h); this.hue = new Uint8Array(w * h); this.grain(); } }
    grain() {
        const { w, h } = this, r = rng(7), n = w * h, a = new Float32Array(n), t = this.tooth = new Uint8Array(n), g = this.base = new Uint8Array(n);
        for (let i = 0; i < n; i++) a[i] = r();
        const cloud = (sx, sy) => { const gw = Math.ceil(w / sx) + 2, gh = Math.ceil(h / sy) + 2, v = Float32Array.from({ length: gw * gh }, r), s = f => f * f * (3 - 2 * f); return (x, y) => { const X = x / sx | 0, Y = y / sy | 0, u = s(x / sx - X), q = s(y / sy - Y), k = Y * gw + X; return (v[k] * (1 - u) + v[k + 1] * u) * (1 - q) + (v[k + gw] * (1 - u) + v[k + gw + 1] * u) * q; }; };
        const c1 = cloud(3, 3.4), c2 = cloud(260, 180), c3 = cloud(90, 7);
        for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
            const e = x ? a[i - 1] : a[i], s = y ? a[i - w] : a[i], fine = (a[i] * 2 + e + s) / 4;
            t[i] = 255 * clamp((fine * .62 + c1(x, y) * .38 - .5) * 1.75 + .5);
            g[i] = 128 + (c2(x, y) - .5) * 34 + (c3(x, y) - .5) * 10 + (a[i] - .5) * 9 + 26 * Math.max(0, (y / h - .9) * 10) ** 2;
        }
    }
    touch(x0, y0, x1, y1) { const b = this.box; x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w, Math.ceil(x1)); y1 = Math.min(this.h, Math.ceil(y1)); if (x1 <= x0 || y1 <= y0) return; if (!b) this.box = [x0, y0, x1, y1]; else { b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1); } }
    // One press of the stick: p is pressure, 0..1.
    dab(x, y, r, p, hue) {
        const { w, h, tooth, cov, hue: H, rand } = this, x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(w - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(h - 1, Math.ceil(y + r)), R = 1 / (r * r);
        for (let j = y0; j <= y1; j++) for (let i = x0, k = j * w + x0; i <= x1; i++, k++) {
            const d = ((i - x) * (i - x) * .9 + (j - y) * (j - y) * 1.1) * R; if (d >= 1) continue;
            const v = (tooth[k] / 255 - 1 + p * (1 - d * d * d * .75)) * 3.4; if (v <= 0) continue;
            const c = (v > 1 ? 1 : v) * (205 + p * 45); if (c > cov[k]) { cov[k] = c; H[k] = hue; }
        }
        if (rand() < .1) { const s = r + rand() * rand() * 46, k = (y + s | 0) * w + (x + (rand() - .5) * r * 3 | 0); if (k >= 0 && k < cov.length && cov[k] < 60) { cov[k] = 24 + rand() * 60; H[k] = hue; } this.touch(x - r * 2, y, x + r * 2, y + 50 + r); }
        this.touch(x0, y0, x1 + 1, y1 + 1);
    }
    // Draws points i0..i1 of a stroke; pressure lands hard, eases, and flicks off at the end.
    stroke(p, i0, i1, wide, hue, seed = 0) {
        const n = p.length / 2; for (let i = i0; i < i1; i++) {
            const t = i / n, a = Math.min(1, (i + 3) / 6), z = Math.min(1, (n - i + 2) / 8), slow = Math.sin(i * .07 + seed) * .5 + Math.sin(i * .19 + seed * 3) * .3, q = .74 + .1 * (1 - t) + slow * .09;
            this.dab(p[i * 2], p[i * 2 + 1], wide / 2 * (.9 + slow * .1) * (.72 + .28 * Math.min(a, z)), q * (.8 + .2 * z), hue);
        }
    }
    // Drags the felt from x0 to x1 along a row of height s; keep is what stays behind.
    felt(x0, x1, y, s, keep, load) {
        const { w, h, cov, tooth } = this, d = x1 > x0 ? 1 : -1, a = Math.max(0, Math.min(w, Math.round(x0))), b = Math.max(0, Math.min(w, Math.round(x1))), n = load.length;
        for (let i = d > 0 ? a : a - 1; d > 0 ? i < b : i >= b; i += d) {
            const top = Math.round(y + Math.sin(i * .006 + y) * 9);
            for (let j = 0; j < s; j++) {
                const r = top + j; if (r < 0 || r >= h) continue; const k = r * w + i, e = j * n / s | 0, side = Math.min(1, Math.min(j, s - j) / 7), c = cov[k], gone = c * (1 - keep * (.55 + load[e].s)) * side;
                load[e].d = load[e].d * .985 + gone * .012; const v = c - gone + load[e].d * (.5 + tooth[k] / 255) * side * .8; cov[k] = v > 255 ? 255 : v;
            }
        }
        this.touch(Math.min(a, b) - 1, y - 10, Math.max(a, b) + 1, y + s + 10);
    }
    load(n = 96) { return Array.from({ length: n }, () => ({ s: this.rand() * .9, d: 1 })); }
    // Pixels of the changed box.
    pixels(img, box) {
        const { w, cov, hue, base } = this, d = new Uint32Array(img.data.buffer); let o = 0;
        for (let y = box[1]; y < box[3]; y++) for (let k = y * w + box[0], e = y * w + box[2]; k < e; k++, o++) {
            const a = cov[k] / 255, c = CHALK[a < .22 ? 0 : hue[k]], g = base[k] - 128, z = 1 - a;
            d[o] = 0xff000000 | (52 + g * .42) * z + c[2] * a << 16 | (60 + g * .5) * z + c[1] * a << 8 | (38 + g * .4) * z + c[0] * a;
        }
        return img;
    }
}
