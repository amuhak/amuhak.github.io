// The walk: down the street, up to any door, and back. Pictures that carry their own geometry (keys.js), under the street's own rain, haze and lens.
import { QUAD, target, lens } from './gl.js';
import { Keys, SIGNS } from './keys.js';
import { Route, Trip } from './route.js';
import { Drops } from './drops.js';
const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const WAIT = .32, BLEND = .35;      // seconds: the pause before the first step, and the change out of the live street, which is over by then
export class Walk {
    /** street: a Street. meta: keys.json. ways: ways.json. fetched(name, kind) -> the compressed file. */
    constructor(street, meta, { drips, ...ways }, fetched, opt = {}) { Object.assign(this, { st: street, opt, route: new Route(ways), keys: new Keys(street.gl, QUAD, meta, fetched, opt.phone ? 4 : 5), budget: (opt.phone ? 2.2 : 3.8) * 1e6, late: [], look: [0, 0], aim: null, xray: 0, s: 0, slip: 0 }); this.still = new Float32Array(40); if (drips) this.drops = new Drops(street.gl, drips); this.trip = new Trip(this.route.line('main', 0, this.route.end)); }
    /** The first pictures, so that whoever sets out does not wait. */
    async load() { await this.keys.near([this.trip.at(0), this.trip.at(3)]); if (this.dead || this.st.dead) return; this.warm(); this.ready = true; this.ahead(); }
    /** Where the walker is: { way, d }. */
    get here() { const p = this.pos; return { way: this.route.names[p[10]], d: p[11] }; }
    get pos() { const q = this.trip.at(this.s); return this.slip > .001 ? q.map((v, i) => i < 10 ? v + this.gap[i] * this.slip : v) : q; }
    /** Change to another line without a jump: what is left between the two is walked off in the next second. */
    onto(trip, s) { const a = this.pos; Object.assign(this, { trip, s }); const b = trip.at(s); this.gap = a.map((v, i) => v - b[i]); this.slip = 1; }
    /** Ask for what comes next. Whoever is led only needs what lies on the way; whoever strolls may turn round, or be drawn to a door nearby. */
    ahead() {
        const { trip, s, leg } = this, dir = leg ? Math.sign(leg.b - leg.a) || 1 : this.speed < -.2 ? -1 : 1, p = [trip.at(s)]; this.keys.near([p[0], trip.at(s + 2.6 * dir), trip.at(s + 5 * dir), trip.at(s - 2 * dir)]).catch(() => {});
        for (let d = 2; d < (leg ? 60 : 36); d += 2) { p.push(trip.at(s + d * dir)); if (!leg && d < 9) p.push(trip.at(s - d * dir)); } if (!leg) { const { way, d } = this.here; if (way === 'main') for (const k of this.route.shops) { const w = this.route.ways[k]; if (Math.abs(w.at + 4 - d) < 9) for (let q = 2; q < w.len; q += 2.4) p.push(this.route.at(k, q)); } } this.keys.plan(p);
    }
    free() { this.dead = true; this.ready = false; this.keys.free(); this.drops?.free(); [this.main, ...(this.chain || [])].forEach(t => t?.free()); }
    size(w, h) { if (this.main?.w === w && this.main?.h === h) return; [this.main, ...(this.chain || [])].forEach(t => t?.free()); this.main = target(this.st.gl, w, h); this.chain = []; for (let i = 1; i <= 7; i++) this.chain.push(target(this.st.gl, Math.max(4, w >> i), Math.max(4, h >> i))); }
    /** The picture before the lens, in linear light. Every sign burns as it does on the street; `gain` overrides that. */
    light(cam, t, gain) { const { now = {}, ripBuf, koi } = this.st, { w, h, f } = this.main, dim = koi?.city(t) ?? 1; this.keys.draw(f, w, h, cam, (gain || [now.city ?? 1, ...SIGNS.map(k => now[k] ?? 1)]).map(g => g * dim), { t, rain: this.opt.reduced ? 0 : .55, rip: ripBuf || this.still, guest: koi && ((to, w, h, veil, level) => koi.draw(to, w, h, cam, veil, t, { level })) }, smooth(this.xray)); if (koi && this.xray < .97) { koi.draw(f, w, h, cam, this.keys.veil, t); this.st.gl.bindVertexArray(this.keys.plain); } if (this.drops && !this.opt.reduced && this.xray < .97) { this.st.gl.bindFramebuffer(this.st.gl.FRAMEBUFFER, f); this.drops.draw(cam, w, h, this.keys.veil, this.chain[4].t, t); } }
    /** Bloom, rain, haze, tone: the street's own last pass. */
    finish(cam, t, rain, over) {
        const s = this.st, { gl } = s, keep = [s.main, s.chain]; s.main = this.main; s.chain = this.chain; if (this.xray < .97) s.bloom(); [s.main, s.chain] = keep; s.to(null);
        s.use(s.pg.frame, { scene: this.main.t, glow: this.chain[1].t, wide: this.chain[4].t, aux: this.keys.veil, veil: 1, tone: s.tone, map: [1, 1, 0, 0], near: 6, size: [s.w, s.h], t: t % 1000, wet: 0, rain: this.opt.reduced ? 0 : .55 * rain, grain: .022, fade: 1, cam: cam.loc, F: cam.F, R: cam.R, U: cam.U, tanv: cam.tan, sway: [0, 0], rip: this.still }); this.over(over); if (over === 1) this.keys.show();
    }
    /** Lay what is drawn last over what is already on the screen. */
    over(k) { const { gl } = this.st; if (k < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
    /** The eye at a point of the trip: it starts in the street's own view and ends in the room's. */
    eye(q, room) {
        const { st } = this, win = (tan, m) => [tan[0] * m[0], tan[1] * m[1], .5 - (.5 - m[2]) / m[0], .5 - (.5 - m[3]) / m[1]], T = Math.tan(31 * Math.PI / 180), a = st.w / st.h, tx = a < .85 ? .727 * a : Math.min(T, T * a / 1.6), way = [tx, tx / a, 0, 0];
        const v = mix(mix(way, win(st.view.tan, st.map), q[6]), room ? win(room.view.tan, room.map) : way, q[7]); let F = norm(q.slice(3, 6)); const R = norm(cross(F, [0, 0, 1])), U = cross(R, F), g = q[8]; F = norm(F.map((f, i) => f + (R[i] * this.look[0] * .105 + U[i] * this.look[1] * .06) * g));      // 6 and 3.5 degrees: as far as the pictures reach past the screen
        return { loc: q.slice(0, 3), F, tan: v.slice(0, 2), map: [1, 1, v[2], v[3]] };
    }
    look_at(q, room) { const { st } = this, e = this.eye(q, room), k = Math.min(1, Math.sqrt(this.budget / (st.w * st.h))); this.size(Math.round(st.w * k), Math.round(st.h * k)); return this.cam = lens(e, e.tan, e.map, this.main.w, this.main.h); }
    /** One picture nobody sees, so that the first step does not wait for memory and shaders. */
    warm() { if (!this.st.map) return; this.light(this.look_at(this.trip.at(0)), 0); this.st.dirty = true; }
    draw(t, q, room, over = 1) { this.light(this.look_at(q, room), t); this.finish(this.cam, t, q[9], over); }
    /** A finger or the pointer on the water. */
    ripple(x, y, k = 1) { const c = this.cam; if (!c) return; const p = [(x * c.map[0] + c.map[2]) * 2 - 1, (y * c.map[1] + c.map[3]) * 2 - 1], d = norm(c.F.map((f, i) => f + c.R[i] * p[0] * c.tan[0] - c.U[i] * p[1] * c.tan[1])); if (d[2] > -.01) return; const l = -c.loc[2] / d[2], { rips } = this.st; rips.unshift([c.loc[0] + d[0] * l, c.loc[1] + d[1] * l, this.st.t, k]); rips.length = Math.min(rips.length, 10); return true; }
    /** Set out from the opening view, or from the inside of a shop. beat: milliseconds between frames before that, on this screen and in this power mode. */
    begin(shop = null, beat = 16.7) { const { ways } = this.route; Object.assign(this, { from: shop ? 'room' : 'street', beat, late: [], wait: 0, time: 0, end: null, arrived: 0, held: false, rate: 1, xray: 0, step: 0, speed: 0, times: [], leg: null, trip: new Trip(shop ? this.route.path({ way: shop, d: ways[shop].len }, { way: shop, d: ways[shop].door }) : this.route.line('main', 0, this.route.end)), s: 0, slip: 0 }); this.stay(); this.slip = 0; return this; }
    /** Be led to a place: a shop's room (way, 'room'), its pavement (way, 'door'), or the opening view ('main', 0). pace: metres a second. */
    go(way, d, pace = 5.5) {
        const w = this.route.ways[way], to = { way, d: d === 'room' ? w.len : d === 'door' ? w.door : d }; this.onto(new Trip(this.route.path(this.here, to)), 0); const l = this.trip.len; this.leg = { a: 0, b: l, p: 0, to: d === 'room' ? 'room' : way === 'main' && !d ? 'street' : 'stay', way, secs: Math.max(1.4, Math.min(12, l / pace)) }; this.skip = false; this.ahead(); return this;
    }
    /** Stand here; from now on the visitor does the walking (push, step): back to the opening view one way, down to the end of the street the other. */
    stay() {
        this.leg = null; this.skip = false; const at = this.here, { route } = this, main = { way: 'main', d: route.end }, on = at.way === 'main' ? null : route.path(at, main); if (on) { const a = new Trip(route.path({ way: 'main', d: 0 }, at)); this.onto(new Trip([...a.p, ...on.slice(1)]), a.len); } else { const m = new Trip(route.line('main', 0, route.end)); this.onto(m, Math.min(at.d / route.end, 1) * m.len); } this.want = this.s; this.off = at.way !== 'main'; return this;
    }
    /** Walk on by so many metres, back if less than nothing. */
    push(m) { if (!this.leg && !this.arrived) this.want = Math.max(0, Math.min(this.trip.len, this.want + m)); }
    /** One frame. False while walking, then 'room' or 'street': who draws from now on. room: null until it can be drawn. old: the shop just left, until it has faded. */
    frame(t, dt, room, old = room) {
        const { st, from } = this, before = () => { if (from === 'room') { if (old) { old.fade = old.goal = 1; old.frame(t, dt); } } else { st.zoom = null; st.fade = 1; st.frame(t, dt); } }; if (!this.time || t - (this.asked ?? 0) > .12) { this.asked = t; this.ahead(); }
        if (!this.time && !this.keys.has(this.pos)) { this.wait += dt; if (this.wait < 5) { before(); return false; } if (from === 'room') { st.zoom = null; st.fade = 1; return 'street'; } }      // the pictures for this end of the street are not unpacked yet
        this.times.push(dt * 1000); if (this.times.length > 2000) this.times.splice(0, 1000); this.pace(dt * 1000); this.time += dt;
        const ease = r => 1 - Math.exp(-dt * r), aim = this.aim || st.mouse; for (const i of [0, 1]) this.look[i] += (Math.max(-1, Math.min(1, aim[i])) - this.look[i]) * ease(3);
        this.slip *= Math.exp(-dt * 3.5); this.xray += ((this.held && !this.skip ? 1 : 0) - this.xray) * ease(this.held ? 2.2 : 5); if (!this.held && this.xray < .01) this.xray = 0; if (this.held && this.xray > .97) this.xray = 1;
        const l = this.leg, dir = l ? 1 : Math.sign(this.want - this.s), late = !this.keys.has(this.trip.at(this.s + dir * .8)); this.rate += ((late ? .06 : this.held && l ? .18 : 1) - this.rate) * ease(late ? 8 : 4); let end = null;      // walk slowly while the street is seen through, and wait for pictures that are still on their way
        if (l) {
            if ((this.time > WAIT || from === 'room') && !this.skip && !(l.to === 'room' && !room && this.here.way === l.way && this.here.d > this.route.ways[l.way].door)) l.p = Math.min(1, l.p + dt * this.rate / l.secs);      // the last steps need the room to walk to
            const x = l.p, f = x < .22 ? x * x / .44 / .78 : x > .78 ? 1 - (1 - x) ** 2 / .44 / .78 : (x - .11) / .78; this.s = l.b * f; if (x >= 1 || this.skip) { if (l.to === 'room') end = room?.base ? 'room' : null; else if (l.to === 'street') end = 'street'; else { this.s = l.b; this.stay(); } }
        } else {
            if (this.step) this.push(this.step * 5.5 * dt); const v = Math.max(-9, Math.min(9, (this.want - this.s) * 4)) * this.rate; this.speed += (v - this.speed) * ease(9); this.s = Math.max(0, Math.min(this.trip.len, this.s + this.speed * dt)); const { way, d } = this.here; if (this.off && way === 'main') { const w = this.want - this.s; const m = new Trip(this.route.line('main', 0, this.route.end)); this.off = false; this.onto(m, d / this.route.end * m.len); this.want = Math.max(0, Math.min(this.trip.len, this.s + w)); }
            if (this.want <= 0 && this.s < .08 && this.time > .6) end = 'street';
        }
        if (end || this.arrived) { this.end ??= end; this.arrived += dt / (this.skip || this.end === 'room' ? .5 : BLEND); } else this.end = null;
        const over = smooth(this.time / (from === 'room' ? .5 : BLEND)), f = Math.min(1, this.arrived); if (over < 1) before(); else st.power(t, dt); if (f < 1) this.draw(t, this.pos, room, over); if (!f) return false;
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
