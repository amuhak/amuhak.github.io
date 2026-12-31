// What the two tracers share: where the eye looks, and the numbers their shaders ask for. Nothing in here touches the graphics chip.
const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export class Eye {
    constructor() { this.turn = [0, 0]; this.k = 1; }
    see(view, data) { Object.assign(this, { view, data }); }
    look(x, y) { const lim = (v, m) => Math.max(-m, Math.min(m, v)), a = this.w / this.h, tx = this.wide(a); this.turn = [lim(x, Math.max(0, Math.atan(this.view.tan[0]) - Math.atan(tx) - .07)), lim(y, Math.max(0, Math.atan(this.view.tan[1]) - Math.atan(tx / a) - .07))]; }
    wide(a) { return Math.min(Math.tan(this.view.fov * Math.PI / 360), .86 * a); }
    all(bounces) {
        const V = this.view, D = this.data, I = (...a) => new Int32Array(a), a = this.w / this.h, [x, y] = this.turn, cy = Math.cos(y), F0 = V.F.map((f, i) => f * Math.cos(x) + V.R[i] * Math.sin(x)), vF = norm(F0.map((f, i) => f * cy + V.U[i] * Math.sin(y))), vR = norm(cross(vF, [0, 0, 1])), vU = cross(vR, vF), tx = this.wide(a);
        return { eye: V.eye, F: V.F, R: V.R, U: V.U, vF, vR, vU, tanv: V.tan, vtan: [tx, tx / a], size: [this.w, this.h], sigma: V.fog.color.map(c => c * V.fog.density), glow: V.fog.glow, hg: V.fog.g, far: V.far, from: D.from, lo: V.lo, grain: V.step, fine: V.step.map(v => 1 / v), cube: D.cube, cells: I(...D.cells), tile: D.tile, root: I(D.root), glass: I(D.glass), own: I(D.own), many: I(D.count), n: I(0), bounces: I(bounces) };
    }
    /** The eight lamps that count most for an ordinary game. */
    strongest() { const { view } = this, own = view.lamps.map((l, i) => [i, l.e.reduce((s, c) => s + c, 0) / Math.max(20, Math.hypot(...l.p.map((c, k) => c - view.eye[k] - view.F[k] * 8)) ** 2)]).sort((a, b) => b[1] - a[1]); return new Int32Array(own.slice(0, 8).map(q => q[0])); }
}
/** env.avif: all round down to a little below the horizon (3072 x 814), and under it the end of the street once more, eight times as fine (2016 x 1872). ends: left, right, top and bottom of that part, in turns of the whole and in half turns from straight up. scene/live_more.py packs it so. */
export const AROUND = { size: [3072, 2686], ring: 814, fine: [2016, 1872], ends: [.453125, .53515625, .359375, .51171875] };
/** The distances come packed as differences to their neighbours. */
export function distances(depth, [w, h]) { const n = w * h, b = new Uint8Array(depth), z = new Float32Array(n), q = new Int32Array(w); for (let y = 0; y < h; y++) { let left = 0, corner = 0; for (let x = 0; x < w; x++) { const i = y * w + x, c = b[i] | b[n + i] << 8, r = c & 1 ? -(c >> 1) - 1 : c >> 1, top = q[x], v = left + top - corner + r & 65535; corner = top; q[x] = left = v; z[i] = v ? 32767.5 / v : 0; } } return z; }
