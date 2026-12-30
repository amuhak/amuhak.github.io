// What photo mode puts on top of either tracer: a camera that moves, with a lens. It borrows everything a tracer has (programs, street, chip) and keeps pictures of its own, so the page's are as they were when it leaves.
import { Eye } from './eye.js';
/** T: a tracer that is ready. more: what differs between WebGPU and WebGL. */
export const camera = (T, more) => Object.assign(Object.create(T), {
    w: 0, h: 0, n: 0, g: 16, row: 0, ask: null, turn: [...T.turn], stand: [...T.view.eye], zoom: 1, lens: 0, focus: 8, gain: 1, dark: false, root: T.data.paved, full: null, at: [0, 0], lit: T.data,
    game() { this.g = 16; },
    wide(a) { return Eye.prototype.wide.call(this, a) / this.zoom; },
    /** The numbers for the shader. In a tile the picture is larger than what is being traced. */
    all(bounces) { const { w, h, full } = this; if (full) [this.w, this.h] = full; const u = T.all.call(this, bounces); Object.assign(this, { w, h }); return Object.assign(u, { root: new Int32Array([this.root]), own: new Int32Array([this.lit.own]), many: new Int32Array([this.lit.count]), stand: this.stand, lens: this.lens, focus: this.focus, dark: this.dark ? 1 : 0, part: this.at }); },
    /** The way out of the lens through a point of the picture, 0 to 1 from its upper left corner; and which way is straight on. */
    toward(x, y) { const u = this.all(0), a = (x * 2 - 1) * u.vtan[0], b = (1 - y * 2) * u.vtan[1], d = u.vF.map((f, i) => f + u.vR[i] * a + u.vU[i] * b), l = Math.hypot(...d); return { d: d.map(v => v / l), F: u.vF, R: u.vR, l }; },
}, more);
