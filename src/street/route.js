// Where a walker can go: one line down the street and a branch from it to every shop. Ways are given as points an equal step apart, [x, y, z, looking x, y, z].
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); }, STEP = .35, JOIN = 7, TURN = 6;
// Where a passer-by looks at each shop from: metres off the middle (left is more than 0), metres before its door. DOOR: metres down the street.
const DOOR = { post: 29.85, arcade: 38.1, raytracing: 38.35, onebrc: 42.85, station: 48.1, workshop: 51.95, school: 58.65, jobs: 74.1, soon: 84.2 }, LOOK = [['post', 2.6, 5.5], ['raytracing', 1.7, 6.2], ['arcade', -1.5, 4.4], ['onebrc', 2.6, 5.4], ['station', 2.6, 5.6], ['workshop', -1.9, 5.3], ['school', 2.6, 5.4], ['jobs', -2.9, 5.5], ['soon', 2.6, 5.3]];
/** Smooth through points [x, y] without overshooting. */
function curve(P) {
    const h = P.slice(1).map((p, i) => p[0] - P[i][0]), d = h.map((l, i) => (P[i + 1][1] - P[i][1]) / l), m = P.map((_, i) => !i || i === d.length || d[i - 1] * d[i] <= 0 ? 0 : (w => 3 * (h[i] + h[i - 1]) / w)((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]));
    return x => { let i = 0; while (i < h.length - 1 && x > P[i + 1][0]) i++; const t = clamp((x - P[i][0]) / h[i]), a = t * t * (3 - 2 * t); return P[i][1] * (1 - a) + P[i + 1][1] * a + h[i] * t * (1 - t) * (m[i] * (1 - t) - m[i + 1] * t); };
}
// Each point of a trip: place and look (6), then four measures from 0 to 1: the opening view's lens, the room's lens, how far the head may turn, how much rain falls here; last the way's number and the metres along it.
export class Route {
    /** ways: ways.json, { main: { len, path }, shop: { len, at, door, path } }. at: where the branch leaves the street. door: the pavement outside. */
    constructor(ways, tall) { this.tall = tall; this.ways = ways; this.names = Object.keys(ways); this.shops = this.names.filter(n => n !== 'main'); this.end = ways.main.len; }
    at(way, d) {
        const w = this.ways[way], n = w.path.length - 1, x = clamp(d / w.len * n, 0, n - 1e-6), i = Math.floor(x), t = x - i, a = w.path[i], b = w.path[i + 1], p = a.map((v, j) => v + (b[j] - v) * t), m = way === 'main', c = m ? d : w.at + d, in_ = m ? 0 : d - w.door;
        return [...p, 1 - smooth(c / 11), m ? 0 : smooth(in_ / (w.len - w.door)), smooth(c / 8) * (1 - smooth((in_ - 1.5) / 4)), 1 - smooth((in_ - .5) / 3.3), this.names.indexOf(way), d];
    }
    line(way, a, b) { const n = Math.max(1, Math.ceil(Math.abs(b - a) / STEP)); return Array.from({ length: n + 1 }, (_, i) => this.at(way, a + (b - a) * i / n)); }
    /** From one way onto another that runs beside it. a, b: metres on each. turn: 1 when the step changes from backwards to forwards, else 0. */
    cross(from, a, to, b, turn) {
        const n = Math.ceil(TURN / STEP); return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, o = turn ? TURN * (u * u - u) * .7 : TURN * u, k = smooth(u), p = this.at(from, a + o), q = this.at(to, b + o); return p.map((v, j) => j > 9 ? (k < .5 ? v : q[j]) : v + (q[j] - v) * k); });
    }
    /** The walk that scrolling follows: always on down the street, drifting a little towards each shop while the head turns to its front (LOOK).
     *  stops: { way, s, a, b }, in measures of the trip; between a and b the walker is looking at it. */
    tour() {
        const M = this.ways.main, Y = M.path.map(p => -p[1]), at = y => { let i = 1; while (i < Y.length - 1 && Y[i] < y) i++; return M.len * (i - 1 + (y - Y[i - 1]) / (Y[i] - Y[i - 1])) / (Y.length - 1); }, tall = this.tall, look = tall ? 56 : 53;
        const S = LOOK.map(([way, x, ahead]) => ({ way, x, y: DOOR[way] - ahead, side: Math.sign(x) })), start = this.at('main', at(13)), X = [[13, start[0]], ...S.map(q => [q.y, q.x]), [Y.at(-1), M.path.at(-1)[0]]], T = [[0, null], [S[0].y - 8, 0]];
        S.forEach((q, i) => { const n = S[i + 1], gap = (n?.y ?? Y.at(-1)) - q.y; T.push([q.y - .4, q.side * (look - 1.5)], [q.y + .4, q.side * (look + 1.5)]); if (!n) T.push([Y.at(-1) - .5, 0]); else if (gap > 7) T.push([q.y + Math.min(4, gap * .42), 0], [n.y - Math.min(5.5, gap * .5), 0]); else if (n.side === q.side) T.push([q.y + gap / 2, q.side * 26]); });
        const x = curve(X), turn = curve(T.map(([y, a]) => [y, a ?? 0])), P = [], yaws = [], N = Math.ceil(Y.at(-1) / .06), y0 = Y[0];
        for (let i = 0; i <= N; i++) { const y = y0 + (Y.at(-1) - y0) * i / N, p = this.at('main', at(y)), a = turn(Math.max(0, y)) * Math.PI / 180, l = Math.hypot(p[3], p[4]), b = Math.atan2(p[3], -p[4]) + a; if (y > 13) p[0] = x(y); p[3] = Math.sin(b) * l; p[4] = -Math.cos(b) * l; p[8] *= 1 - .7 * Math.min(1, Math.abs(a)); P.push(p); yaws.push(a); }
        const trip = new Trip(P, 4.2), m = trip.m, stops = S.map(q => { let i = Math.round((q.y - y0) / (Y.at(-1) - y0) * N), a = i, b = i; const on = i => yaws[i] * q.side > look * .72 * Math.PI / 180; while (on(a - 1)) a--; while (on(b + 1)) b++; return { way: q.way, s: m[i], a: m[a], b: m[b] }; });
        return { trip, stops: [{ way: 'main', s: 0, a: 0, b: .5 }, ...stops, { way: 'main', s: trip.len, a: trip.len - 1.2, b: trip.len }] };
    }
    /** Out of a shop, backwards through the door, and onto the walk at s. */
    leave(way, walk, s) { const L = this.ways[way].len, n = 24; return [...this.line(way, L, 16), ...Array.from({ length: n }, (_, i) => { const u = (i + 1) / n, k = smooth(u), q = walk.at(s - 3 * (1 - u)); return this.at(way, 16 - 5 * u).map((v, j) => j > 9 ? (k < .5 ? v : q[j]) : v + (q[j] - v) * k); })]; }
    /** The place on a shop's branch nearest to p. */
    beside(way, p) { const w = this.ways[way]; let best = Infinity, d = 0; for (let x = 4; x < w.door; x += STEP) { const q = this.at(way, x), m = Math.hypot(q[0] - p[0], q[1] - p[1]) + 1.5 * Math.hypot(q[3] - p[3], q[4] - p[4]); if (m < best) { best = m; d = x; } } return d; }
    /** The points from { way, d } to { way, d }. p: where the walker really stands. */
    path(f, t, p) {
        const { ways: w, end } = this; if (f.way === t.way) return this.line(f.way, f.d, t.d);
        if (f.way === 'main') {
            const X = t.way, A = w[X].at; if (f.d <= A) return [...this.line('main', f.d, A), ...this.line(X, 0, t.d)]; if (p && f.d <= A + 15.5) return this.line(X, this.beside(X, p), t.d);
            if (f.d <= A + JOIN) return [...this.cross('main', f.d, X, f.d - A, 0), ...this.line(X, f.d - A + TURN, t.d)];
            return [...this.line('main', f.d, A + JOIN), ...this.cross('main', A + JOIN, X, JOIN, 1), ...this.line(X, JOIN, t.d)];
        }
        if (t.way === 'main') {
            const X = f.way, A = w[X].at; if (t.d <= A) return [...this.line(X, f.d, 0), ...this.line('main', A, t.d)];
            return f.d <= JOIN ? [...this.cross(X, f.d, 'main', A + f.d, 0), ...this.line('main', Math.min(end, A + f.d + TURN), t.d)] : [...this.line(X, f.d, JOIN), ...this.cross(X, JOIN, 'main', A + JOIN, 1), ...this.line('main', A + JOIN, t.d)];
        }
        const a = w[f.way].at, b = w[t.way].at, m = b > a ? Math.max(a + JOIN, Math.min(b, end)) : a; return [...this.path(f, { way: 'main', d: m }), ...this.path({ way: 'main', d: m }, t)];
    }
}
/** A line of points to walk along, measured in metres. turn: how many metres turning the head by a radian counts for. */
export class Trip {
    constructor(points, turn = 0) {
        const P = this.p = points.filter((p, i) => !i || Math.hypot(...[0, 1, 2].map(j => p[j] - points[i - 1][j])) > 1e-5 || i === points.length - 1); this.m = [0]; for (let i = 1; i < P.length; i++) this.m.push(this.m[i - 1] + Math.max(1e-6, Math.hypot(...[0, 1, 2].map(j => P[i][j] - P[i - 1][j]), turn && turn * Math.hypot(...[3, 4, 5].map(j => P[i][j] - P[i - 1][j]))))); this.len = this.m.at(-1);
    }
    /** What is at s metres. */
    at(s) { const { m, p } = this; if (p.length < 2 || s <= 0) return p[0]; if (s >= this.len) return p.at(-1); let a = 0, b = m.length - 1; while (b - a > 1) { const c = a + b >> 1; m[c] <= s ? a = c : b = c; } const t = (s - m[a]) / (m[b] - m[a]); return p[a].map((v, j) => j === 10 ? (t < .5 ? v : p[b][j]) : j === 11 && p[a][10] !== p[b][10] ? (t < .5 ? v : p[b][j]) : v + (p[b][j] - v) * t); }
}
