// Inside a shop: the rendered room with the shop's live canvases on its screens and papers. Shares the street's context, programs and lens.
import { upload, mirror, target } from './gl.js';

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Rows of the 3x3 matrix that takes picture coordinates inside quad q (from top left, clockwise) to 0..1 on the surface. */
function unquad(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, D = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / D, h = (dx1 * sy - sx * dy1) / D;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
    return [[e - f * h, c * h - b, b * f - c * e], [f * g - d, a - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]];
}

export class Room {
    /** meta: src/art/rooms/<id>.json [view]; shop: what the shop module returned */
    constructor(street, meta, tier, shop, opt = {}) {
        Object.assign(this, { s: street, meta, tier, shop, opt }); this.sway = [0, 0]; this.until = 0; this.fade = 0; this.goal = 1; const gl = street.gl, c = meta.cam;
        const F = norm(sub(c.aim, c.loc)), R = norm(cross(F, [0, 0, 1])), U = cross(R, F), a = tier[0] / tier[1]; let tx, ty; if (c.hfov) { tx = Math.tan(c.hfov * Math.PI / 360); ty = tx / a; } else { ty = Math.tan(c.vfov * Math.PI / 360); tx = ty * a; } this.view = { F, R, U, tan: [tx, ty] };
        this.surf = Object.entries(meta.surf).filter(([k]) => shop.canvas[k]).map(([k, s]) => {
            const d = s.at.map(p => sub(p, c.loc)), z = d.map(p => dot(p, F)), q = d.map((p, i) => [dot(p, R) / z[i] / tx * .5 + .5, .5 - dot(p, U) / z[i] / ty * .5]); return { k, q, z: z.reduce((x, y) => x + y) / 4, m: unquad(q), light: s.light, kind: s.paper ? 2 : 1, tex: mirror(gl, shop.canvas[k]) };
        });
        this.surf.forEach(s => s.tex.refresh()); this.dirty = true;
        this.box = [0, 1].map(i => { const l = this.surf.filter(s => !s.light).flatMap(s => s.q.map(p => p[i])); return [Math.min(...l), Math.max(...l)]; });
    }
    async load(get) { const gl = this.s.gl, L = await Promise.all(['base', 'live', 'depth'].map(get)); if (this.dead) return L.forEach(i => i.close?.()); [this.base, this.live, this.depth] = L.map(i => upload(gl, i)); this.resize(); }
    resize() {
        const { s, tier } = this, gl = s.gl; this.map = this.fit(0); if (s.cssH < 480) for (let i = 1; i < 5 && this.hidden(); i++) this.map = this.fit(i / 4 * (this.opt.bar || 0) / s.cssH);      // a sideways phone: make room for the bar only when it would cover something
        const [sx, sy] = this.map; this.target?.free(); this.chain?.forEach(c => c.free());
        const k = Math.min(1, 1.15 * Math.max(s.w / sx / tier[0], s.h / sy / tier[1])), W = Math.round(tier[0] * k), H = Math.round(tier[1] * k); this.target = target(gl, W, H); this.chain = []; for (let i = 1; i <= 7; i++) this.chain.push(target(gl, Math.max(4, W >> i), Math.max(4, H >> i))); this.dirty = true;
    }
    /** The view stands still while someone draws or types, and for a moment after. */
    hold(ms = 1500) { this.until = performance.now() + ms; }
    /** Is a live surface under one of the bar's buttons? */
    hidden() { const m = this.map; return this.surf.some(f => { if (f.light) return false; const X = f.q.map(q => (q[0] - m[2]) / m[0]), Y = f.q.map(q => (q[1] - m[3]) / m[1]); return (this.opt.items?.() || []).some(e => e.left < Math.max(...X) && e.right > Math.min(...X) && e.top < Math.max(...Y) && e.bottom > Math.min(...Y)); }); }
    /** The part of the picture to show: width, height, left, top. foot: how much of the screen's height to keep free at the bottom. */
    fit(foot) {
        const { s, tier } = this, A = tier[0] / tier[1], a = s.w / s.h, o = 1 / this.meta.over; let sx = Math.min(1, a / A) * o, sy = Math.min(1, A / a) * o;
        if (s.cssH < 480) { const k = Math.min(1 / Math.max(sx, sy), Math.max((this.box[1][1] - this.box[1][0] + .025) / (1 - foot) / sy, (this.box[0][1] - this.box[0][0] + .02) / sx)); sx *= k; sy *= k; }      // a sideways phone: nothing but the live surfaces, as large as they go
        else { const k = Math.min(1 / sx, Math.max(1, (this.box[0][1] - this.box[0][0] + .024) / sx)); sx *= k; sy *= k; }      // a squarish window: show the whole width, and let the picture end above the bar
        // keep every live surface in view, clear of the bar at the bottom
        const slide = (c, size, [lo, hi], pad) => { let p = (1 - size) / 2; if (hi + pad * size > p + size) p = hi + pad * size - size; if (lo < p) p = Math.min(p, lo - .01); return Math.max(0, Math.min(1 - size, p)); };
        return [sx, sy, slide(0, sx, this.box[0], .01), slide(0, sy, this.box[1], s.cssH < 480 ? .01 + foot : (this.opt.bar || 0) / s.cssH)];
    }
    /** Screen 0..1 -> [surface, u, v] or null. */
    at(x, y) {
        const m = this.window(), p = [x * m[0] + m[2], y * m[1] + m[3]];
        for (const s of this.surf) { if (s.light) continue; const X = p[0] + this.sway[0] / this.view.tan[0] * .5 / s.z, Y = p[1] + this.sway[1] / this.view.tan[1] * .5 / s.z, w = s.m[2][0] * X + s.m[2][1] * Y + s.m[2][2], u = (s.m[0][0] * X + s.m[0][1] * Y + s.m[0][2]) / w, v = (s.m[1][0] * X + s.m[1][1] * Y + s.m[1][2]) / w; if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return [s.k, u, v]; } return null;
    }
    /** The same surface even when the pointer has slid off it (for drags). */
    on(k, x, y) { const m = this.window(), s = this.surf.find(s => s.k === k), X = x * m[0] + m[2] + this.sway[0] / this.view.tan[0] * .5 / s.z, Y = y * m[1] + m[3] + this.sway[1] / this.view.tan[1] * .5 / s.z, w = s.m[2][0] * X + s.m[2][1] * Y + s.m[2][2], c = v => Math.min(1, Math.max(0, v)); return [k, c((s.m[0][0] * X + s.m[0][1] * Y + s.m[0][2]) / w), c((s.m[1][0] * X + s.m[1][1] * Y + s.m[1][2]) / w)]; }
    window() { const m = this.map, k = 1 - .10 * (1 - this.fade) ** 2; return k === 1 ? m : [m[0] * k, m[1] * k, m[2] + m[0] * (1 - k) / 2, m[3] + m[1] * (1 - k) / 2]; }
    frame(t, dt) {
        const { s, surf } = this, gl = s.gl, P = s.pg; s.t = t; if (!this.base || gl.isContextLost()) return;
        for (const k of this.shop.tick(t, dt) || []) { surf.find(q => q.k === k)?.tex.refresh(); this.dirty = true; }
        if (this.dirty) {
            this.dirty = false; const main = s.main, chain = s.chain; s.main = this.target; s.chain = this.chain; s.to(this.target); const u = { base: this.base, live: this.live, gain: this.meta.gain ?? 1.7, spill: this.meta.spill ?? 2.2, kind: [0, 1, 2, 3].map(i => surf[i]?.kind || 0) };
            for (let i = 0; i < 4; i++) { const q = surf[i] || surf[0]; u['s' + i] = q.tex.t; u['h' + i] = q.mat ??= new Float32Array([0, 1, 2].flatMap(c => q.m.map(r => r[c]))); }
            s.use(P.room, u); gl.drawArrays(gl.TRIANGLES, 0, 3); s.bloom(); s.main = main; s.chain = chain;
        }
        this.fade += (this.goal - this.fade) * (1 - Math.exp(-dt * 4.5)); if (Math.abs(this.goal - this.fade) < .004) this.fade = this.goal;
        const q = 1 - Math.exp(-dt * 3), idle = this.opt.reduced ? 0 : 1, m = s.mouse; if (performance.now() > this.until) for (const i of [0, 1]) this.sway[i] += ((m[i] + idle * Math.sin(t * (i ? .31 : .23)) * .3) * (i ? .004 : .007) * idle - this.sway[i]) * q;
        const c = this.view; s.to(null); s.use(P.frame, { scene: this.target.t, glow: this.chain[1].t, wide: this.chain[4].t, aux: this.depth, tone: s.tone, map: this.window(), near: .5, size: [s.w, s.h], t: t % 1000, wet: 0, rain: 0, grain: .022, fade: this.fade, cam: this.meta.cam.loc, F: c.F, R: c.R, U: c.U, tanv: c.tan, sway: this.sway, rip: s.dry ??= new Float32Array(40) });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    free(keepShop) { this.dead = true; const gl = this.s.gl; for (const t of [this.base, this.live, this.depth]) if (t) gl.deleteTexture(t); this.surf.forEach(s => s.tex.free()); this.target?.free(); this.chain?.forEach(c => c.free()); if (!keepShop) this.shop.close(); }
}
