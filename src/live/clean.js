// Takes the grain out of a finished picture: Intel's Open Image Denoise, a small network trained on traced pictures, run on the graphics chip through WebGPU by oidn-webgpu. It is shown the light and, without any grain, what colour each surface has and which way it faces. Fetched only when somebody asks for it.
import { loadDenoiser } from 'oidn-webgpu';
import weights from '../art/live/oidn/rt_hdr_alb_nrm.tza';
const WRONG = .3, EDGE = 96;      // points around a tile that the network looks at as well, so that no seams show
/** Three numbers of nine bits and the power of two they share, as photo-gpu.js packs them. */
const pack = (r, g, b) => { const m = Math.max(r, g, b); let e = m > 2 ** -24 ? Math.min(31, Math.max(0, Math.floor(Math.log2(m)) + 16)) : 0; if (m / 2 ** (e - 24) >= 511 && e < 31) e++; const k = 2 ** (24 - e), v = x => Math.min(511, Math.max(0, Math.round(x * k) || 0)); return (v(r) | v(g) << 9 | v(b) << 18 | e << 27) >>> 0; };
const POWER = Float32Array.from({ length: 32 }, (_, e) => 2 ** (e - 24)), words = t => new Uint32Array(t.px.buffer, t.px.byteOffset, t.w * t.h);
/** The chip: the tracer's own where that is WebGPU, else one just for this. */
async function chip(T) {
    if (T.kind === 'webgpu') return { d: T.d, own: false }; const a = await navigator.gpu?.requestAdapter(); if (!a) throw new Error('no WebGPU'); const l = a.limits; return { d: await a.requestDevice({ requiredFeatures: ['shader-f16', 'subgroups'].filter(f => a.features.has(f)), requiredLimits: { maxStorageBufferBindingSize: l.maxStorageBufferBindingSize, maxBufferSize: l.maxBufferSize } }), own: true };
}
export class Clean {
    /** way: 0 the fastest; 1 plain convolutions, because the fast ones come out in stripes on a Galaxy S22's Adreno 730; 2 those in full precision. */
    static async make(T, way) { const t0 = performance.now(), c = Object.assign(new Clean(), await chip(T)); try { c.net = await loadDenoiser(weights, { device: c.d, hdr: true, targetSubmitMs: 30, ...(way > 1 && { precision: 'fp32' }), ...(way && { experimental: { kernel: 'direct' } }) }); const i = c.net.getRuntimeInfo(); c.kind = { bits: i.precision, sub: c.d.features.has('subgroups'), own: c.own, way }; } catch (e) { c.free(); throw e; } c.took = Math.round(performance.now() - t0); return c; }
    /** Every tile of the picture gets a clean twin, t.clean, made with P's camera. say: how far it is, 0 to 1; go(): false to give up. -> how long it took, in ms: { guide, net } */
    async run({ full: [W, H], tiles }, P, say, go = () => true) {
        const { d } = this, B = GPUBufferUsage, most = [Math.min(W, Math.max(...tiles.map(t => t.w)) + EDGE * 2), Math.min(H, Math.max(...tiles.map(t => t.h)) + EDGE * 2)], size = most[0] * most[1] * 16, ms = { guide: 0, net: 0 }; if (size > Math.min(d.limits.maxStorageBufferBindingSize, d.limits.maxBufferSize)) throw new Error('out of memory');
        // one brightness for the whole picture, or its tiles would come out differently
        let sum = 0, n = 0; for (const t of tiles) { const a = words(t); for (let i = 0; i < a.length; i += 7) { const p = POWER[a[i] >>> 27]; sum += Math.log2(((a[i] & 511) * .2127 + (a[i] >>> 9 & 511) * .7152 + (a[i] >>> 18 & 511) * .0722) * p + 1e-4); n++; } } const inputScale = .18 / 2 ** (sum / n), done = new Map();
        d.pushErrorScope('out-of-memory'); const [color, albedo, normal] = [0, 1, 2].map(() => d.createBuffer({ size, usage: B.STORAGE | B.COPY_SRC | B.COPY_DST })), back = d.createBuffer({ size, usage: B.COPY_DST | B.MAP_READ }), light = new Float32Array(size / 4); if (await d.popErrorScope()) throw new Error('out of memory');
        try {
            for (const [i, t] of tiles.entries()) {
                const x = Math.max(0, t.x - EDGE), y = Math.max(0, t.y - EDGE), w = Math.min(W, t.x + t.w + EDGE) - x, h = Math.min(H, t.y + t.h + EDGE) - y, image = b => ({ data: b, width: w, height: h });
                for (const q of tiles) { const a = words(q), x0 = Math.max(x, q.x), x1 = Math.min(x + w, q.x + q.w), y0 = Math.max(y, q.y), y1 = Math.min(y + h, q.y + q.h); for (let j = y0; j < y1; j++) for (let k = x0, o = ((j - y) * w + x0 - x) * 4, s = (j - q.y) * q.w + x0 - q.x; k < x1; k++, o += 4, s++) { const v = a[s], p = POWER[v >>> 27]; light[o] = (v & 511) * p; light[o + 1] = (v >>> 9 & 511) * p; light[o + 2] = (v >>> 18 & 511) * p; light[o + 3] = 1; } }
                let t0 = performance.now(); const guide = await P.guide([W, H], x, y, w, h); ms.guide += performance.now() - t0; if (!go()) return null; t0 = performance.now();
                d.queue.writeBuffer(color, 0, light, 0, w * h * 4); d.queue.writeBuffer(albedo, 0, guide[0]); d.queue.writeBuffer(normal, 0, guide[1]); const { output } = await this.net.denoise({ color: image(color), albedo: image(albedo), normal: image(normal) }, { inputScale, progress: ({ index, count }) => say((i + (index + 1) / count) / tiles.length) });
                const e = d.createCommandEncoder(); e.copyBufferToBuffer(output.data, 0, back, 0, w * h * 16); d.queue.submit([e.finish()]); await back.mapAsync(GPUMapMode.READ, 0, w * h * 16); const o = new Float32Array(back.getMappedRange(0, w * h * 16)), c = new Uint32Array(t.w * t.h); for (let j = 0; j < t.h; j++) for (let k = 0, s = ((j + t.y - y) * w + t.x - x) * 4; k < t.w; k++, s += 4) c[j * t.w + k] = pack(o[s], o[s + 1], o[s + 2]); back.unmap(); done.set(t, new Uint8Array(c.buffer)); ms.net += performance.now() - t0; if (!go()) return null;
            }
            // the grain goes, but every patch keeps its brightness: where it does not, the chip has miscounted
            let off = 0, all = 0; const Q = 8, part = (v, c) => Math.min(2, (v >>> c * 9 & 511) * POWER[v >>> 27]); done.forEach((px, t) => { const a = words(t), b = new Uint32Array(px.buffer); for (let y = 0; y + Q <= t.h; y += Q * 3) for (let x = 0; x + Q <= t.w; x += Q * 3) for (let c = 0; c < 3; c++) { let p = 0, q = 0; for (let j = 0; j < Q; j++) for (let k = 0, i = (y + j) * t.w + x; k < Q; k++, i++) { p += part(a[i], c); q += part(b[i], c); } off += Math.abs(p - q); all += p; } });
            off = Math.round(off / (all || 1) * 1000) / 1000; if (!(off < WRONG)) throw Object.assign(new Error(`a wrong picture, ${off} off`), { off }); done.forEach((px, t) => { t.clean = px; }); return { guide: Math.round(ms.guide), net: Math.round(ms.net), off };
        } finally { [color, albedo, normal, back].forEach(b => b.destroy()); }
    }
    free() { this.net?.dispose(); this.net = null; if (this.own) this.d.destroy(); }
}
