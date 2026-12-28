// The walk from the opening view to the arcade's door: pictures that carry their own geometry (keys.js), under the street's own rain, haze and lens.
import { QUAD, target } from './gl.js';
import { Keys, PICS, SWITCHES } from './keys.js';
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const LONG = 10, WAIT = .32, BLEND = .35;      // seconds: the walk, the pause before the first step, and the change out of the live street, which is over by then
/** A camera: tan of the half angles, and the part of that picture the screen shows [w, h, x, y]. */
export function lens({ loc, F }, tan, map, w, h) {
    const R = norm(cross(F, [0, 0, 1])), U = cross(R, F), D = U.map(v => -v), t = [-dot(R, loc), -dot(D, loc), -dot(F, loc)], vp = new Float32Array(16);      // row 0 of every picture is its top, so clip y also points down; z reaches infinity
    const a = 1 / (tan[0] * map[0]), b = (1 - 2 * map[2]) / map[0] - 1, c = 1 / (tan[1] * map[1]), d = (1 - 2 * map[3]) / map[1] - 1, n = .1;
    for (let i = 0; i < 4; i++) { const [x, y, z] = i < 3 ? [R[i], D[i], F[i]] : t; vp.set([a * x + b * z, c * y + d * z, z - (i === 3 ? 2 * n : 0), z], i * 4); }
    return { vp, F, R, U, loc, tan: tan.slice(0, 2), map };
}
export class Walk {
    /** street: a Street. meta: keys.json. path: where the eye is, evenly spaced along the way [x, y, z, looking x, y, z]. */
    constructor(street, meta, path, opt = {}) { Object.assign(this, { st: street, path, opt, keys: new Keys(street.gl, QUAD, meta), budget: (opt.phone ? 2.2 : 3.8) * 1e6, late: [], look: [0, 0], aim: null, xray: 0 }); this.n = meta.keys.length; this.still = new Float32Array(40); }
    /** get(i, name) -> the compressed file: a Blob for each of PICS, an ArrayBuffer for `tiles`. Three pictures at a time, unpacked beside the page so that the street never stutters. */
    async load(get) {
        const w = new Worker(new URL('./tiles.js', import.meta.url)), wait = new Map(); w.onmessage = ({ data: d }) => { const [ok, no] = wait.get(d.id); wait.delete(d.id); d.error ? no(new Error(d.error)) : ok(d); }; let next = 0;
        const one = async () => { for (let i; (i = next++) < this.n;) { const [t, ...p] = await Promise.all(['tiles', ...PICS].map(n => get(i, n))), q = await new Promise((ok, no) => { wait.set(i, [ok, no]); w.postMessage({ id: i, zip: t }, [t]); }); if (this.dead || this.st.dead) return; this.keys.load(i, Object.fromEntries(PICS.map((n, j) => [n, p[j]])), q); } };
        try { await Promise.all([one(), one(), one()]); if (this.dead || this.st.dead) return; await this.keys.near(0); if (this.dead || this.st.dead) return; this.warm(); this.ready = true; } finally { w.terminate(); }
    }
    free() { this.dead = true; this.ready = false; this.keys.free(); [this.main, ...(this.chain || [])].forEach(t => t?.free()); }
    size(w, h) { if (this.main?.w === w && this.main?.h === h) return; [this.main, ...(this.chain || [])].forEach(t => t?.free()); this.main = target(this.st.gl, w, h); this.chain = []; for (let i = 1; i <= 7; i++) this.chain.push(target(this.st.gl, Math.max(4, w >> i), Math.max(4, h >> i))); }
    /** The picture before the lens, in linear light. Every sign burns as it does on the street; `gain` overrides that. */
    light(cam, s, t, gain) { const { now = {}, ripBuf } = this.st, { w, h, f } = this.main; this.keys.draw(f, w, h, cam, s, gain || SWITCHES.map(k => now[k] ?? 1), { t, rain: this.opt.reduced ? 0 : .55, rip: ripBuf || this.still }, smooth(this.xray)); }
    /** Bloom, rain, haze, tone: the street's own last pass. */
    finish(cam, t, rain, over) {
        const s = this.st, { gl } = s, keep = [s.main, s.chain]; s.main = this.main; s.chain = this.chain; if (this.xray < .97) s.bloom(); [s.main, s.chain] = keep; s.to(null);
        s.use(s.pg.frame, { scene: this.main.t, glow: this.chain[1].t, wide: this.chain[4].t, aux: this.keys.veil, veil: 1, tone: s.tone, map: [1, 1, 0, 0], near: 6, size: [s.w, s.h], t: t % 1000, wet: 0, rain: this.opt.reduced ? 0 : .55 * rain, grain: .022, fade: 1, cam: cam.loc, F: cam.F, R: cam.R, U: cam.U, tanv: cam.tan, sway: [0, 0], rip: this.still }); this.over(over); if (over === 1) this.keys.show();
    }
    /** Lay what is drawn last over what is already on the screen. */
    over(k) { const { gl } = this.st; if (k < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
    /** The eye at s (0 to 1): it starts in the street's own view and ends in the room's. */
    eye(s, room) {
        const { st, path } = this, n = path.length - 1, x = Math.min(n - 1e-6, Math.max(0, s * n)), i = Math.floor(x), q = mix(path[i], path[i + 1], x - i), win = (tan, m) => [tan[0] * m[0], tan[1] * m[1], .5 - (.5 - m[2]) / m[0], .5 - (.5 - m[3]) / m[1]], T = Math.tan(31 * Math.PI / 180), a = st.w / st.h, tx = a < .85 ? .727 * a : Math.min(T, T * a / 1.6), way = [tx, tx / a, 0, 0];
        const v = mix(mix(win(st.view.tan, st.map), way, smooth(s * 5)), room ? win(room.view.tan, room.map) : way, smooth((s - .8) / .2)); let F = norm(q.slice(3)); const R = norm(cross(F, [0, 0, 1])), U = cross(R, F), g = smooth(s * 7) * (1 - smooth((s - .62) / .12)); F = norm(F.map((f, i) => f + (R[i] * this.look[0] * .105 + U[i] * this.look[1] * .06) * g));      // 6 and 3.5 degrees: as far as the pictures reach past the screen
        return { loc: q.slice(0, 3), F, tan: v.slice(0, 2), map: [1, 1, v[2], v[3]] };
    }
    look_at(s, room) { const { st } = this, e = this.eye(s, room), k = Math.min(1, Math.sqrt(this.budget / (st.w * st.h))); this.size(Math.round(st.w * k), Math.round(st.h * k)); return this.cam = lens(e, e.tan, e.map, this.main.w, this.main.h); }
    /** One picture nobody sees, so that the first step does not wait for memory and shaders. */
    warm() { if (!this.st.map) return; this.light(this.look_at(0), 0, 0); this.st.dirty = true; }
    draw(t, s, room, over = 1) {
        this.light(this.look_at(s, room), s, t); this.finish(this.cam, t, 1 - smooth((s - .78) / .06), over);
    }
    /** A finger or the pointer on the water. */
    ripple(x, y, k = 1) { const c = this.cam; if (!c) return; const p = [(x * c.map[0] + c.map[2]) * 2 - 1, (y * c.map[1] + c.map[3]) * 2 - 1], d = norm(c.F.map((f, i) => f + c.R[i] * p[0] * c.tan[0] - c.U[i] * p[1] * c.tan[1])); if (d[2] > -.01) return; const l = -c.loc[2] / d[2], { rips } = this.st; rips.unshift([c.loc[0] + d[0] * l, c.loc[1] + d[1] * l, this.st.t, k]); rips.length = Math.min(rips.length, 10); return true; }
    /** beat: milliseconds between frames before the walk, on this screen and in this power mode. */
    begin(beat = 16.7, long = LONG, home = false) { Object.assign(this, { beat, long, home, wait: 0, late: [], time: 0, x: home ? 1 : 0, s: home ? 1 : 0, arrived: 0, skip: false, held: false, rate: 1, xray: 0, times: [] }); }
    /** One frame of the walk. True once the room has taken over. room: null until it can be drawn. */
    frame(t, dt, room) {
        const { st, home } = this;
        if (!this.time && !this.keys.has(this.s)) { this.wait += dt; this.keys.near(this.s).catch(() => {}); if (this.wait < 5) { home ? room.frame(t, dt) : st.frame(t, dt); return false; } st.zoom = null; st.fade = 1; if (home) return true; }      // the pictures for this end of the street are not unpacked yet
        this.times.push(dt * 1000); this.pace(dt * 1000); this.time += dt;
        const ease = r => 1 - Math.exp(-dt * r), aim = this.aim || st.mouse; for (const i of [0, 1]) this.look[i] += (Math.max(-1, Math.min(1, aim[i])) - this.look[i]) * ease(3);
        this.xray += ((this.held && !this.skip ? 1 : 0) - this.xray) * ease(this.held ? 2.2 : 5); if (!this.held && this.xray < .01) this.xray = 0; if (this.held && this.xray > .97) this.xray = 1; this.rate += ((this.held ? .18 : 1) - this.rate) * ease(4);      // while the street is seen through, the walk slows down
        if (this.time > WAIT && !this.skip) this.x = home ? Math.max(0, this.x - dt * this.rate / this.long) : Math.min(room ? 1 : .74, this.x + dt * this.rate / this.long);      // the last steps need the room to walk to
        const x = this.x; this.s = x < .22 ? x * x / .44 / .78 : x > .78 ? 1 - (1 - x) ** 2 / .44 / .78 : (x - .11) / .78;
        const blend = (f, draw) => { const to = st.to; st.to = q => { to.call(st, q); if (!q && f < 1) { const { gl } = st; gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, f); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } }; try { draw(); } finally { st.to = to; st.gl.disable(st.gl.BLEND); } };
        if (home) {
            const over = smooth(this.time / .5); if (over < 1) { room.fade = room.goal = 1; room.frame(t, dt); } if (x <= 0 || this.skip) this.arrived += dt / (this.skip ? .5 : BLEND); const f = Math.min(1, this.arrived); if (f < 1) { st.power(t, dt); this.draw(t, this.s, room, over); }
            if (f) { st.zoom = null; st.fade = 1; st.dirty = true; blend(f, () => st.frame(t, dt)); } return f >= 1;
        }
        const over = smooth(this.time / BLEND), here = room?.base; if (over < 1) { st.zoom = null; st.fade = 1; st.frame(t, dt); } else st.power(t, dt); if ((x >= 1 || this.skip) && here) this.arrived += dt / .5; this.draw(t, this.s, room, over); if (!this.arrived) return false;
        const f = Math.min(1, this.arrived); room.fade = room.goal = 1; blend(f, () => room.frame(t, dt)); return f >= 1;
    }
    /** Fewer pixels when frames come late; the last pass (rain, grain, tone) always runs at the screen's own size. */
    pace(ms) { if (this.fixed || this.time < .6) return; this.late.push(ms); if (this.late.length < 40) return; const m = this.late.sort((a, b) => a - b)[28]; this.late = []; if (m > Math.max(19, this.beat * 1.2) && this.budget > 6e5) this.budget = Math.min(this.budget, this.st.w * this.st.h) * .7; }
}
