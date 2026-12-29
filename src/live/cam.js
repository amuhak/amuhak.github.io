// What photo mode puts on top of either tracer: a camera that moves, with a lens. It borrows everything a tracer has (programs, street, chip) and keeps pictures of its own, so the page's are as they were when it leaves.
import { Eye } from './eye.js';
/** T: a tracer that is ready. more: what differs between WebGPU and WebGL. */
export const camera = (T, more) => Object.assign(Object.create(T), {
    w: 0, h: 0, n: 0, g: 16, row: 0, ask: null, turn: [...T.turn], stand: [...T.view.eye], zoom: 1, lens: 0, focus: 8, gain: 1, dark: false, root: pave(T.data, T.view), full: null, at: [0, 0], world: null,
    game() { this.g = 16; },
    wide(a) { return Eye.prototype.wide.call(this, a) / this.zoom; },
    /** With a street in blocks there is no old picture whose edges would hold the view. */
    into(W) { this.world = W; this.view = { ...this.view, F: [0, -1, 0], R: [-1, 0, 0], U: [0, 0, 1] }; },
    look(x, y) { if (this.world) this.turn = [x - Math.round(x / Math.PI / 2) * Math.PI * 2, Math.max(-1.5, Math.min(1.5, y))]; else T.look.call(this, x, y); },
    /** The numbers for the shader. In a tile the picture is larger than what is being traced. */
    all(bounces) { const { w, h, full } = this; if (full) [this.w, this.h] = full; const u = T.all.call(this, bounces); Object.assign(this, { w, h }); const W = this.world; if (W) Object.assign(u, { glass: new Int32Array([W.glass]), own: new Int32Array([W.lit[this.dark ? 1 : 0].own]) }); return Object.assign(u, { root: new Int32Array([W ? W.root : this.root]), stand: this.stand, lens: this.lens, focus: this.focus, dark: this.dark ? 1 : 0, part: this.at }); },
    /** The way out of the lens through a point of the picture, 0 to 1 from its upper left corner; and which way is straight on. */
    toward(x, y) { const u = this.all(0), a = (x * 2 - 1) * u.vtan[0], b = (1 - y * 2) * u.vtan[1], d = u.vF.map((f, i) => f + u.vR[i] * a + u.vU[i] * b), l = Math.hypot(...d); return { d: d.map(v => v / l), F: u.vF, R: u.vR, l }; },
}, more);
/** Today's mesh has no pavement: its long triangles reached past the end of the street and were left out, so light falls through it. Two slabs in the room left at the end of the lists, and a box above the old tree's; only photo mode starts there. Goes when the street is recorded again. */
export function pave(data, view) {
    const { nodes, tris, boxes: n } = data, m = view.tris, { lo, hi, colour, rough } = PAVEMENT; if ((n + 1) * 16 > nodes.length || (m + 4) * 12 > tris.length) return 0; let o = m * 12; const c = colour.reduce((s, v) => s * 256 + v, 0);
    for (const s of [-1, 1]) for (const [a, b, c2] of [[0, 1, 2], [3, 2, 1]]) { const p = [[s * lo[0], lo[1]], [s * hi[0], lo[1]], [s * lo[0], hi[1]], [s * hi[0], hi[1]]], A = p[a], B = p[b], C = p[c2]; tris.set([A[0], A[1], lo[2], c, B[0] - A[0], B[1] - A[1], 0, 0, C[0] - A[0], C[1] - A[1], 0, rough], o); o += 12; }
    const r = [0, 1, 2].map(k => [Math.min(nodes[k], nodes[8 + k]), Math.max(nodes[4 + k], nodes[12 + k])]); nodes.set([...r.map(q => q[0]), 0, ...r.map(q => q[1]), -(m * 8 + 3) - 1, -hi[0], lo[1], lo[2] - .001, 0, hi[0], hi[1], lo[2] + .001, 0], n * 16); return n;
}
const PAVEMENT = { lo: [11.15, -197, .15], hi: [17.6, 4, .15], colour: [98, 97, 96], rough: 120 };
