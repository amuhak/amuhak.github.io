// The walk from the opening view to the arcade's door: pictures that carry their own geometry (keys.js), under the street's own rain, haze and lens.
import { QUAD, target } from './gl.js';
import { Keys, PICS, SWITCHES } from './keys.js';
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export const DOOR = .77;      // how far along the way the pavement outside the shop is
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
    constructor(street, meta, path, opt = {}) { Object.assign(this, { st: street, path, opt, keys: new Keys(street.gl, QUAD, meta), budget: (opt.phone ? 2.2 : 3.8) * 1e6, late: [], look: [0, 0], aim: null, xray: 0 }); this.n = meta.keys.length; this.metres = path.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - path[i][0], q[1] - path[i][1], q[2] - path[i][2]), 0); this.still = new Float32Array(40); }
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
        const v = mix(mix(win(st.view.tan, st.map), way, smooth(s * 5)), room ? win(room.view.tan, room.map) : way, smooth((s - .8) / .2)); let F = norm(q.slice(3)); const R = norm(cross(F, [0, 0, 1])), U = cross(R, F), g = smooth(s * 7) * (1 - smooth((s - .80) / .1)); F = norm(F.map((f, i) => f + (R[i] * this.look[0] * .105 + U[i] * this.look[1] * .06) * g));      // 6 and 3.5 degrees: as far as the pictures reach past the screen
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
    /** Set out from the 'street' or from the 'room'. beat: milliseconds between frames before that, on this screen and in this power mode. */
    begin(from = 'street', beat = 16.7) { Object.assign(this, { from, beat, late: [], wait: 0, time: 0, end: null, door: DOOR, s: from === 'room' ? 1 : 0, arrived: 0, held: false, rate: 1, xray: 0, step: 0, speed: 0, times: [] }); this.stay(); return this; }
    /** Be led to `to`: 1 is the room, 0 the opening view. secs: for the whole length of the way. */
    go(to, secs = LONG) { this.leg = { a: this.s, b: to, p: 0, secs: Math.max(1.4, secs * Math.abs(to - this.s)) }; this.skip = false; return this; }
    /** Stand here; from now on the visitor does the walking (push, step). */
    stay() { this.leg = null; this.skip = false; this.want = Math.min(this.s, DOOR); return this; }
    /** Walk on by so many metres, back if less than nothing. */
    push(m) { if (!this.leg && !this.arrived) this.want = Math.max(0, Math.min(DOOR, this.want + m / this.metres)); }
    /** One frame. False while walking, then 'room' or 'street': who draws from now on. room: null until it can be drawn. */
    frame(t, dt, room) {
        const { st, from } = this, before = () => { if (from === 'room') { room.fade = room.goal = 1; room.frame(t, dt); } else { st.zoom = null; st.fade = 1; st.frame(t, dt); } };
        if (!this.time && !this.keys.has(this.s)) { this.wait += dt; this.keys.near(this.s).catch(() => {}); if (this.wait < 5) { before(); return false; } if (from === 'room') { st.zoom = null; st.fade = 1; return 'street'; } }      // the pictures for this end of the street are not unpacked yet
        this.times.push(dt * 1000); this.pace(dt * 1000); this.time += dt;
        const ease = r => 1 - Math.exp(-dt * r), aim = this.aim || st.mouse; for (const i of [0, 1]) this.look[i] += (Math.max(-1, Math.min(1, aim[i])) - this.look[i]) * ease(3);
        this.xray += ((this.held && !this.skip ? 1 : 0) - this.xray) * ease(this.held ? 2.2 : 5); if (!this.held && this.xray < .01) this.xray = 0; if (this.held && this.xray > .97) this.xray = 1; this.rate += ((this.held && this.leg ? .18 : 1) - this.rate) * ease(4);      // while the street is seen through, whoever is led walks slowly
        const l = this.leg; let end = null;
        if (l) {
            if ((this.time > WAIT || from === 'room') && !this.skip && !(l.b === 1 && !room && this.s > DOOR)) l.p = Math.min(1, l.p + dt * this.rate / l.secs);      // the last steps need the room to walk to
            const x = l.p, f = x < .22 ? x * x / .44 / .78 : x > .78 ? 1 - (1 - x) ** 2 / .44 / .78 : (x - .11) / .78; this.s = l.a + (l.b - l.a) * f; if (x >= 1 || this.skip) { if (l.b === 1) end = room?.base ? 'room' : null; else if (l.b === 0) end = 'street'; else this.stay(); }
        } else {
            if (this.step) this.push(this.step * 5.5 * dt); const v = Math.max(-9, Math.min(9, (this.want - this.s) * this.metres * 4)); this.speed += (v - this.speed) * ease(9); this.s = Math.max(0, Math.min(DOOR, this.s + this.speed * dt / this.metres)); if (this.want <= 0 && this.s < .0015 && this.time > .6) end = 'street';
        }
        if (end || this.arrived) { this.end ??= end; this.arrived += dt / (this.skip || this.end === 'room' ? .5 : BLEND); } else this.end = null;
        const over = smooth(this.time / (from === 'room' ? .5 : BLEND)), f = Math.min(1, this.arrived); if (over < 1) before(); else st.power(t, dt); if (f < 1) this.draw(t, this.s, room, over); if (!f) return false;
        const to = st.to; st.to = q => { to.call(st, q); if (!q && f < 1) { const { gl } = st; gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, f); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } };
        try { if (this.end === 'room') { room.fade = room.goal = 1; room.frame(t, dt); } else { st.zoom = null; st.fade = 1; st.dirty = true; st.frame(t, dt); } } finally { st.to = to; st.gl.disable(st.gl.BLEND); } return f >= 1 && this.end;
    }
    /** Where a box of the street [x, y, z, x, y, z] is on the screen, [left, top, right, bottom] from 0 to 1; null if any of it is behind the eye. */
    spot([x0, y0, z0, x1, y1, z1]) {
        const m = this.cam?.vp, r = [9, 9, -9, -9]; if (!m) return null;
        for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) { const c = [0, 1, 3].map(i => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12]); if (c[2] < .2) return null; const u = c[0] / c[2] / 2 + .5, v = c[1] / c[2] / 2 + .5; r[0] = Math.min(r[0], u); r[1] = Math.min(r[1], v); r[2] = Math.max(r[2], u); r[3] = Math.max(r[3], v); } return r;
    }
    /** Fewer pixels when frames come late; the last pass (rain, grain, tone) always runs at the screen's own size. */
    pace(ms) { if (this.fixed || this.time < .6) return; this.late.push(ms); if (this.late.length < 40) return; const m = this.late.sort((a, b) => a - b)[28]; this.late = []; if (m > Math.max(19, this.beat * 1.2) && this.budget > 6e5) this.budget = Math.min(this.budget, this.st.w * this.st.h) * .7; }
}
