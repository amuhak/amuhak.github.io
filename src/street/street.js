// The street: adds up light layers rendered in Cycles, then draws rain, ripples, haze and the lens on top.
import { QUAD, SCREEN, program, texture, upload, target, lens } from './gl.js';
import { LAYER_V, LAYER_F, DOWN, UP, FRAME, ROOM } from './shaders.js';

const FULL = [0, 0, 1, 1], NONE = [2, 2, 2, 2];
const sub = (a, b) => a.map((v, i) => v - b[i]), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Where the visible window starts in a picture of shape A, for a window of height sy: the middle, but high enough to keep the signs whole. */
export const topOf = (sy, A) => Math.min((1 - sy) / 2, A > 1.5 ? .035 : Math.max(.185, .606 - .935 * sy));      // a square window: the hanging signs stay above the menu

export class Street {
    /** meta: src/art/street/<view>.json; load(name) -> decoded image; tier: [w, h] of the files */
    constructor(canvas, meta, tier, load, tone, opt = {}) {
        Object.assign(this, { canvas, meta, tier, load, opt }); this.layers = {}; this.level = {}; this.goal = {}; this.flick = {}; this.mouse = [0, 0]; this.sway = [0, 0]; this.rips = []; this.fade = 1; this.dirty = true; this.t = performance.now() / 1000;      // same clock as the frames: signs can strike before the first one
        const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
        if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no float render targets');
        if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) throw new Error('only small pictures');      // browsers that hide which chip they have (Tor, Mullvad, Firefox with resistFingerprinting) take no more than 2048 and would draw black
        // compile everything first, then check: drivers do it in parallel
        this.pg = Object.fromEntries(Object.entries({ layer: [LAYER_V, LAYER_F], down: [QUAD, DOWN], up: [QUAD, UP], frame: [SCREEN, FRAME], room: [QUAD, ROOM] }).map(([k, a]) => [k, program(gl, ...a)])); Object.values(this.pg).forEach(p => p.check());
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); this.tone = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, this.tone);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, 17, 17, 17, 0, gl.RGB, gl.UNSIGNED_BYTE, tone); gl.bindVertexArray(gl.createVertexArray());
        this.look();
    }
    look() {
        const { tier } = this, c = this.meta.cam, F = norm(sub(c.aim, c.loc)), R = norm(cross(F, [0, 0, 1])), U = cross(R, F), a = tier[0] / tier[1]; let tx, ty;
        if (c.hfov) { tx = Math.tan(c.hfov * Math.PI / 360); ty = tx / a; } else { ty = Math.tan(c.vfov * Math.PI / 360); tx = ty * a; }
        this.view = { F, R, U, tan: [tx, ty] };
    }
    /** Another frame of the same street (tall or wide, or sharper), all layers at once; what is lit stays lit. */
    wear(meta, tier, images) {
        for (const k in this.layers) this.gl.deleteTexture(this.layers[k]); this.layers = {}; for (const k in images) this.layers[k] = upload(this.gl, images[k]);
        Object.assign(this, { meta, tier, w: 0, dirty: true }); this.rips = []; this.look();
    }
    async add(name) {        // one more light layer; the name sign and the shops also have a sharp crop in `signs`
        const img = await this.load(name); if (this.dead) return; this.layers[name] = upload(this.gl, img); this.level[name] ??= 0; this.goal[name] ??= 0; this.dirty = true;
    }
    set(name, v, now) { this.goal[name] = v; if (now) this.level[name] = v; this.dirty = true; }
    /** Neon striking: a few false starts, then it holds. */
    strike(name, v, t) { this.goal[name] = v; const n = []; let q = t; for (let i = 0; i < 3 + Math.random() * 3; i++) { const on = .03 + Math.random() * .09; n.push([q, q + on, .35 + Math.random() * .75]); q += on + .04 + Math.random() * .22; } return this.flick[name] = { n, end: q }; }
    ripple(x, y, k = 1) { const w = this.ground(x, y); if (w) { this.rips.unshift([w[0], w[1], this.t, k]); this.rips.length = Math.min(this.rips.length, 10); } return !!w; }
    toPicture(x, y) { const m = this.map; return [x * m[0] + m[2], y * m[1] + m[3]]; }
    ground(x, y) {          // screen 0..1 -> metres on the road, or null
        const [px, py] = this.toPicture(x, y), { F, R, U, tan } = this.view, d = norm([0, 1, 2].map(i => F[i] + R[i] * (px * 2 - 1) * tan[0] + U[i] * (1 - py * 2) * tan[1])), l = this.meta.cam.loc;
        if (d[2] > -.002) return null; const k = -l[2] / d[2], w = [l[0] + d[0] * k, l[1] + d[1] * k]; return Math.abs(w[0]) < 11 && k < 60 ? w : null;
    }
    resize(cssW, cssH, dpr, cap) {
        const gl = this.gl, w = Math.round(Math.min(cssW * dpr, cap || 1e9)), h = Math.round(w * cssH / cssW); if (w === this.w && h === this.h) return; Object.assign(this, { w, h, cssW, cssH }); this.canvas.width = w; this.canvas.height = h;
        const A = this.tier[0] / this.tier[1], a = w / h, o = 1 / this.meta.over, sx = Math.min(1, a / A) * o, sy = Math.min(1, A / a) * o; this.map = [sx, sy, (1 - sx) / 2, topOf(sy, this.meta.aspect)];
        this.chain?.forEach(c => c.free()); this.main?.free();      // the composed picture keeps the files' own resolution, never more than the screen needs
        const s = Math.min(1, 1.15 * Math.max(w / sx / this.tier[0], h / sy / this.tier[1])), W = Math.round(this.tier[0] * s), H = Math.round(this.tier[1] * s); this.main = target(gl, W, H); this.chain = []; for (let i = 1; i <= 7; i++) this.chain.push(target(gl, Math.max(4, W >> i), Math.max(4, H >> i))); this.dirty = true;
    }
    /** The picture window for a step towards something: { at: [x, y] in the picture, k: 1 = whole street, 2 = twice as close }. */
    closer({ at, k }) { const m = this.map, w = m[0] / k, h = m[1] / k, e = Math.min(1, (k - 1) * 1.6), f = (c, s) => Math.min(1 - s, Math.max(0, c - s / 2)); return [w, h, f(.5 + (at[0] - .5) * e, w), f(m[3] + m[1] / 2 + (at[1] - m[3] - m[1] / 2) * e, h)]; }
    rect(r) { const m = this.map; return { x: (r[0] - m[2]) / m[0], y: (r[1] - m[3]) / m[1], w: (r[2] - r[0]) / m[0], h: (r[3] - r[1]) / m[1] }; }
    use(p, u) {
        const gl = this.gl; gl.useProgram(p.p); let unit = 0;
        for (const [k, v] of Object.entries(u)) {
            const l = p.u[k]; if (l === undefined) continue;
            if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v === this.tone ? gl.TEXTURE_3D : gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
            else if (typeof v === 'number') gl.uniform1f(l, v); else if (v instanceof Float32Array) v.length === 9 ? gl.uniformMatrix3fv(l, false, v) : gl.uniform4fv(l, v); else gl[`uniform${v.length}f`](l, ...v);
        }
    }
    to(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : this.w, t ? t.h : this.h); }
    compose(koi, t) {
        const { gl, meta, layers } = this, L = this.pg.layer; this.to(this.main); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        const at = meta.atlas[this.tier[0]], [W, H] = this.tier;
        for (const k in layers) {
            if (k === 'signs' || k === 'depth') continue; const g = this.now[k] * (koi && k !== 'name' ? this.dim : 1); if (!(g > .0005)) continue; const c = layers.signs && at.at[k], r = c && [c[2] / W, c[3] / H, (c[2] + c[4]) / W, (c[3] + c[5]) / H];
            this.use(L, { tex: layers[k], box: FULL, src: FULL, gain: g, hole: r || NONE }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            if (r) { this.use(L, { tex: layers.signs, box: r, src: [c[0] / at.size[0], c[1] / at.size[1], (c[0] + c[4]) / at.size[0], (c[1] + c[5]) / at.size[1]], gain: g, hole: NONE }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        }
        gl.disable(gl.BLEND); if (koi) { const { w, h, f } = this.main, { cam } = meta, c = this.view; koi.draw(f, w, h, lens({ loc: cam.loc, F: c.F }, c.tan, [1, 1, 0, 0], w, h), layers.depth, t, { fine: 1 }); gl.bindVertexArray(null); } this.bloom();
    }
    bloom() {
        const { gl } = this; let s = this.main; this.chain.forEach((c, i) => { this.to(c); this.use(this.pg.down, { tex: s.t, px: [1 / s.w, 1 / s.h], first: i ? 0 : 1 }); gl.drawArrays(gl.TRIANGLES, 0, 3); s = c; });
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.chain.length - 2; i >= 1; i--) { const a = this.chain[i + 1], b = this.chain[i]; this.to(b); this.use(this.pg.up, { tex: a.t, px: [1 / a.w, 1 / a.h], gain: .9 }); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.BLEND);
    }
    /** Every sign's light a moment later. True when something changed. */
    power(t, dt) {
        this.t = t; this.now ??= {}; let move = false;
        for (const k in this.goal) {
            const g = this.goal[k], l = this.level[k] ?? 0; let v = Math.abs(g - l) < .002 ? g : l + (g - l) * (1 - Math.exp(-dt * 5)), out = v; const f = this.flick[k];
            if (f) { const hit = f.n.find(q => t >= q[0] && t < q[1]); if (t > f.end) { delete this.flick[k]; v = out = g; } else { v = l; out = hit ? g * hit[2] : g * .03; } }
            this.level[k] = v; if (Math.abs((this.now[k] ?? -1) - out) > .0004) { this.now[k] = out; move = true; }
        }
        const rip = this.ripBuf ??= new Float32Array(40); rip.fill(0); this.rips.forEach((r, i) => rip.set(r, i * 4)); return move;
    }
    frame(t, dt) {
        const { gl } = this; if (!this.layers.depth || gl.isContextLost()) return;
        const { koi } = this, dim = koi?.city(t) ?? 1, fish = koi && (koi.glow(t) > 0 || koi.cold); if (this.power(t, dt) || this.dirty || dim !== this.dim || fish) { this.dim = dim; this.compose(koi, t); this.dirty = false; }
        const q = 1 - Math.exp(-dt * 3), idle = this.opt.reduced ? 0 : 1; for (const i of [0, 1]) this.sway[i] += ((this.mouse[i] + idle * Math.sin(t * (i ? .31 : .23)) * .25) * (i ? .06 : .17) - this.sway[i]) * q;
        const rip = this.ripBuf, c = this.view; this.to(null); const map = this.zoom ? this.closer(this.zoom) : this.map;
        this.use(this.pg.frame, { scene: this.main.t, glow: this.chain[1].t, wide: this.chain[4].t, aux: this.layers.depth, veil: 0, tone: this.tone, map, near: 6, size: [this.w, this.h], t: t % 1000, wet: 1, rain: this.opt.reduced ? 0 : this.opt.rain ?? .55, grain: .022, fade: this.fade, cam: this.meta.cam.loc, F: c.F, R: c.R, U: c.U, tanv: c.tan, sway: this.sway, rip });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    free() { this.dead = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
