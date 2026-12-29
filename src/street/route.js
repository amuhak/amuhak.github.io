// Where a walker can go: one line down the street and a branch from it to every shop. Ways are given as points an equal step apart, [x, y, z, looking x, y, z].
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); }, STEP = .35, JOIN = 7, TURN = 6;
// How a passer-by looks at the shops: on down the middle of the street, glancing at the front that is best seen just then. DOOR: which side (left 1), metres down the street.
const DOOR = { post: [1, 29.85], arcade: [-1, 38.1], raytracing: [1, 38.35], onebrc: [1, 42.85], station: [1, 48.1], workshop: [-1, 51.95], school: [1, 58.65], jobs: [-1, 74.1], soon: [1, 84.2] };
// max: how far the head turns, degrees, sideways and upright screens. wide, soft: metres over which a front holds the eye, and over which the head follows. turn: metres of walking that a radian of turning counts for. ahead: how many metres before its door each front is looked at.
const WAYS = {
    glance: { max: [20, 22], wide: [3.8, 3.8], soft: [2, 1.2], turn: 4, ahead: [{ post: 26.6, arcade: 29.2, raytracing: 24.2, onebrc: 23.9, station: 25.8, workshop: 23.5, school: 23.3, jobs: 23.5, soon: 28.1 }, { post: 28.1, arcade: 30, raytracing: 23.8, onebrc: 24.5, station: 26.4, workshop: 24.3, school: 20.6, jobs: 22.2, soon: 21.2 }] },
    look: { max: [{ post: 18, arcade: 27, raytracing: 34, onebrc: 55, station: 19, workshop: 41, school: 55, jobs: 50, soon: 55 }, { post: 36, arcade: 34, raytracing: 47, onebrc: 41, station: 39, workshop: 47, school: 55, jobs: 55, soon: 52 }], wide: [3.09, 1.65], soft: [1.9, 1.08], turn: 8, ahead: [{ post: 18.8, arcade: 15.9, raytracing: 9.8, onebrc: 10.8, station: 12.6, workshop: 8.7, school: 4, jobs: 5.6, soon: 4 }, { post: 15.5, arcade: 18, raytracing: 10.4, onebrc: 11, station: 12.8, workshop: 10.5, school: 7.7, jobs: 7.2, soon: 7.4 }] } };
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
    /** The walk that scrolling follows. stops: { way, s, a, b }, in measures of the trip; between a and b that shop is the one being looked at. */
    tour(kind = 'glance') {
        const M = this.ways.main, Y = M.path.map(p => -p[1]), y0 = Y[0], y1 = Y.at(-1), v = this.tall ? 1 : 0, { turn } = WAYS[kind], [max, wide, soft, ahead] = ['max', 'wide', 'soft', 'ahead'].map(k => WAYS[kind][k][v]), dy = .06, N = Math.ceil((y1 - y0) / dy), D = Math.PI / 180, S = Object.entries(DOOR).map(([way, [side, d]]) => ({ way, side: side * (max[way] ?? max), y: d - ahead[way] })).sort((a, b) => a.y - b.y);
        const at = y => { let i = 1; while (i < Y.length - 1 && Y[i] < y) i++; return M.len * (i - 1 + (y - Y[i - 1]) / (Y[i] - Y[i - 1])) / (Y.length - 1); }, want = Array.from({ length: N + 1 }, (_, i) => { const y = y0 + i * dy; let a = 0, all = 0; for (const q of S) { const w = Math.exp(-(((q.y - y) / wide) ** 2)); a += w * q.side; all += w; } return a / Math.max(all, .6); });
        const k = Math.ceil(3 * soft / dy), G = Array.from({ length: 2 * k + 1 }, (_, i) => Math.exp(-(((i - k) * dy / soft) ** 2) / 2)), sum = G.reduce((a, b) => a + b), yaw = want.map((_, i) => G.reduce((s, g, j) => s + g * want[clamp(i + j - k, 0, N)], 0) / sum * smooth((i * dy - .5) / 5) * smooth((N - i) * dy / 5));
        const P = yaw.map((a, i) => { const p = this.at('main', at(y0 + i * dy)), l = Math.hypot(p[3], p[4]), b = Math.atan2(p[3], -p[4]) + a * D; p[0] += 1.4 * Math.sin(a * D); p[3] = Math.sin(b) * l; p[4] = -Math.cos(b) * l; p[8] *= 1 - .7 * Math.abs(a) / 48; return p; }), trip = new Trip(P, turn), s = y => trip.m[clamp(Math.round((y - y0) / dy), 0, trip.m.length - 1)], near = kind === 'look' ? 4.5 : 6;
        // a shop is only named while its door is in the picture
        const seen = (q, x) => { const p = trip.at(x), [side, d] = DOOR[q.way]; return Math.abs(Math.tan(Math.atan2(side * 14 - p[0], d + p[1]) - Math.atan2(p[3], -p[4]))) < (this.tall ? .31 : .56); }, reach = (q, to) => { const x = s(q.y), n = Math.ceil(Math.abs(to - x) / .1); let i = 0; while (i < n && (i < 10 || seen(q, x + (to - x) * (i + 1) / n))) i++; return n ? x + (to - x) * i / n : x; };
        return { trip, stops: [{ way: 'main', s: 0, a: 0, b: .5 }, ...S.map((q, i) => ({ way: q.way, s: s(q.y), a: reach(q, s(Math.max(q.y - near, i ? (q.y + S[i - 1].y) / 2 : -9))), b: reach(q, s(Math.min(q.y + near, S[i + 1] ? (q.y + S[i + 1].y) / 2 : y1 - 2.5))) })), { way: 'main', s: trip.len, a: trip.len - 1.2, b: trip.len }] };
    }
    /** Out of a shop, backwards through the door, and onto the walk at s. */
    leave(way, walk, s) {
        const w = this.ways[way], e = walk.at(s), d = clamp(e[11] - w.at, 0, 13), P = [...this.line(way, w.len, d), ...(d ? [] : this.line('main', w.at, e[11]))], m = [0]; for (let i = 1; i < P.length; i++) m.push(m[i - 1] + Math.hypot(...[0, 1, 2].map(j => P[i][j] - P[i - 1][j]))); const all = m.at(-1);
        return P.map((p, i) => { const k = smooth((m[i] - all + 9) / 9); return k ? p.map((v, j) => j > 9 ? (k < .5 ? v : e[j]) : v + (e[j] - v) * k) : p; });
    }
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
