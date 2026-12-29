// Where a walker can go: one line down the street and a branch from it to every shop. Ways are given as points an equal step apart, [x, y, z, looking x, y, z].
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); }, STEP = .35, JOIN = 7, TURN = 6;
// Each point of a trip: place and look (6), then four measures from 0 to 1: the opening view's lens, the room's lens, how far the head may turn, how much rain falls here; last the way's number and the metres along it.
export class Route {
    /** ways: ways.json, { main: { len, path }, shop: { len, at, door, path } }. at: where the branch leaves the street. door: the pavement outside. */
    constructor(ways) { this.ways = ways; this.names = Object.keys(ways); this.shops = this.names.filter(n => n !== 'main'); this.end = ways.main.len; }
    at(way, d) {
        const w = this.ways[way], n = w.path.length - 1, x = clamp(d / w.len * n, 0, n - 1e-6), i = Math.floor(x), t = x - i, a = w.path[i], b = w.path[i + 1], p = a.map((v, j) => v + (b[j] - v) * t), m = way === 'main', c = m ? d : w.at + d, in_ = m ? 0 : d - w.door;
        return [...p, 1 - smooth(c / 11), m ? 0 : smooth(in_ / (w.len - w.door)), smooth(c / 8) * (1 - smooth((in_ - 1.5) / 4)), 1 - smooth((in_ - .5) / 3.3), this.names.indexOf(way), d];
    }
    line(way, a, b) { const n = Math.max(1, Math.ceil(Math.abs(b - a) / STEP)); return Array.from({ length: n + 1 }, (_, i) => this.at(way, a + (b - a) * i / n)); }
    /** From one way onto another that runs beside it. a, b: metres on each. turn: 1 when the step changes from backwards to forwards, else 0. */
    cross(from, a, to, b, turn) {
        const n = Math.ceil(TURN / STEP); return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, o = turn ? TURN * (u * u - u) * .7 : TURN * u, k = smooth(u), p = this.at(from, a + o), q = this.at(to, b + o); return p.map((v, j) => j > 9 ? (k < .5 ? v : q[j]) : v + (q[j] - v) * k); });
    }
    /** From one shop's door to one further down: back off, turn past the street, and up to the next, without returning to the middle of the road when both are on the same side. */
    hop(f, t) {
        const w = this.ways, A = w[f.way].at, B = w[t.way].at, side = k => Math.sign(w[k].path.at(-1)[0]), a = side(f.way) === side(t.way) ? 16 : 10, b = A + a - B + 1.5, back = this.line(f.way, f.d, a);
        return b >= 0 ? [...back, ...this.cross(f.way, a, t.way, Math.min(b, t.d - 3), 1), ...this.line(t.way, Math.min(b, t.d - 3), t.d)] : [...back, ...this.cross(f.way, a, 'main', A + a + 1.5, 1), ...this.line('main', A + a + 1.5, B), ...this.line(t.way, 0, t.d)];
    }
    /** What scrolling follows: up to every door in turn, then to the end of the street. stops: { way, s }, s in metres along the trip. */
    tour() {
        const w = this.ways, P = [], stops = []; let f = { way: 'main', d: 0 }; for (const way of [...this.shops].sort((a, b) => w[a].at - w[b].at)) { const t = { way, d: w[way].len - w[way].door < 2 ? w[way].len : w[way].door }; P.push(...this.path(f, t)); stops.push({ way, s: new Trip(P).len }); f = t; }
        P.push(...this.path(f, { way: 'main', d: this.end })); const trip = new Trip(P); return { trip, stops: [{ way: 'main', s: 0 }, ...stops, { way: 'main', s: trip.len }] };
    }
    /** The points from { way, d } to { way, d }. */
    path(f, t) {
        const { ways: w, end } = this; if (f.way === t.way) return this.line(f.way, f.d, t.d);
        if (f.way === 'main') {
            const X = t.way, A = w[X].at; if (f.d <= A) return [...this.line('main', f.d, A), ...this.line(X, 0, t.d)];
            if (f.d <= A + JOIN) return [...this.cross('main', f.d, X, f.d - A, 0), ...this.line(X, f.d - A + TURN, t.d)];
            return [...this.line('main', f.d, A + JOIN), ...this.cross('main', A + JOIN, X, JOIN, 1), ...this.line(X, JOIN, t.d)];
        }
        if (t.way === 'main') {
            const X = f.way, A = w[X].at; if (t.d <= A) return [...this.line(X, f.d, 0), ...this.line('main', A, t.d)];
            return f.d <= JOIN ? [...this.cross(X, f.d, 'main', A + f.d, 0), ...this.line('main', Math.min(end, A + f.d + TURN), t.d)] : [...this.line(X, f.d, JOIN), ...this.cross(X, JOIN, 'main', A + JOIN, 1), ...this.line('main', A + JOIN, t.d)];
        }
        if (w[t.way].at >= w[f.way].at && f.d >= 16) return this.hop(f, t); const a = w[f.way].at, b = w[t.way].at, m = b > a ? Math.max(a + JOIN, Math.min(b, end)) : a; return [...this.path(f, { way: 'main', d: m }), ...this.path({ way: 'main', d: m }, t)];
    }
}
/** A line of points to walk along, measured in metres. */
export class Trip {
    constructor(points) {
        const P = this.p = points.filter((p, i) => !i || Math.hypot(...[0, 1, 2].map(j => p[j] - points[i - 1][j])) > 1e-5 || i === points.length - 1); this.m = [0]; for (let i = 1; i < P.length; i++) this.m.push(this.m[i - 1] + Math.max(1e-6, Math.hypot(...[0, 1, 2].map(j => P[i][j] - P[i - 1][j])))); this.len = this.m.at(-1);
    }
    /** What is at s metres. */
    at(s) { const { m, p } = this; if (p.length < 2 || s <= 0) return p[0]; if (s >= this.len) return p.at(-1); let a = 0, b = m.length - 1; while (b - a > 1) { const c = a + b >> 1; m[c] <= s ? a = c : b = c; } const t = (s - m[a]) / (m[b] - m[a]); return p[a].map((v, j) => j === 10 ? (t < .5 ? v : p[b][j]) : j === 11 && p[a][10] !== p[b][10] ? (t < .5 ? v : p[b][j]) : v + (p[b][j] - v) * t); }
}
