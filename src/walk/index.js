// Walking test: the same walk from the opening view to the arcade door, drawn four ways.
import { Street } from '../street/street.js';
import { QUAD, texture, target } from '../street/gl.js';
import { Keys } from './keys.js';
import { Splats } from './splats.js';
import land from '../art/street/land.json';
import toneUrl from '../art/tone.bin';
const files = require.context('../art/street/land-2016', false, /\.(avif|webp)$/), Q = new URLSearchParams(location.search), $ = q => document.querySelector(q), DATA = Q.get('data') || 'data/';
const NAMES = { push: 'Picture only', splats: 'Splats', baked: 'Baked', both: 'Combined' }, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const need = async u => { const r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); return r; }, weigh = { }; let into = 'page';
const bytes = async u => { const b = await (await need(u)).arrayBuffer(); weigh[into] = (weigh[into] || 0) + b.byteLength; return b; }, unzip = async b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const image = async u => { const b = await bytes(u); return createImageBitmap(new Blob([b], { type: /avif/.test(u) ? 'image/avif' : 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
const avif = () => new Promise(r => { const i = new Image(); i.onload = () => r(i.width > 0); i.onerror = () => r(false); i.src = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A='; });

/** Where the eye is at s (0 to 1) along the walk. */
class Path {
    constructor(p) { this.p = p; }
    at(s) { const n = this.p.length - 1, x = Math.min(n - 1e-6, Math.max(0, s * n)), i = Math.floor(x), q = mix(this.p[i], this.p[i + 1], x - i); return { loc: q.slice(0, 3), F: norm(q.slice(3)) }; }
}
/** A camera: tan of the half angles, and the part of that picture the screen shows [w, h, x, y]. */
function lens({ loc, F }, tan, map, w, h) {
    const R = norm(cross(F, [0, 0, 1])), U = cross(R, F), fx = w / (2 * tan[0] * map[0]), fy = h / (2 * tan[1] * map[1]), cx = w * (.5 - map[2]) / map[0], cy = h * (.5 - map[3]) / map[1], D = U.map(v => -v), t = [-dot(R, loc), -dot(D, loc), -dot(F, loc)];
    const view = new Float32Array([R[0], D[0], F[0], 0, R[1], D[1], F[1], 0, R[2], D[2], F[2], 0, ...t, 1]);      // x right, y down, z forward
    const a = 2 * fx / w, b = 2 * cx / w - 1, c = 2 * fy / h, d = 2 * cy / h - 1, n = .1, vp = new Float32Array(16);      // row 0 of every picture is its top, so clip y also points down; z reaches infinity
    for (let i = 0; i < 4; i++) { const [x, y, z, o] = view.subarray(i * 4, i * 4 + 4); vp[i * 4] = a * x + b * z; vp[i * 4 + 1] = c * y + d * z; vp[i * 4 + 2] = z - 2 * n * (i === 3 ? 1 : 0); vp[i * 4 + 3] = z; }
    return { view, vp, lens: [fx, fy, cx, cy], F, R, U, loc };
}
class Walk {
    constructor(street) { this.st = street; this.gl = street.gl; const gl = this.gl; this.none = texture(gl, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 128, 0, 255])); this.gain = 1; }
    size(w, h) { if (this.main?.w === w && this.main?.h === h) return; [this.main, this.back, ...(this.chain || [])].forEach(t => t?.free()); this.main = target(this.gl, w, h); this.back = target(this.gl, w, h); this.chain = []; for (let i = 1; i <= 7; i++) this.chain.push(target(this.gl, Math.max(4, w >> i), Math.max(4, h >> i))); }
    /** The picture before the lens, in linear light. `gain`: [everything else, the arcade]. */
    light(kind, cam, s, w, h, gain = [1, this.gain]) {
        if (kind === 'splats') return this.splats.draw(this.main.f, w, h, cam.view, cam.lens, gain[1]);
        this.keys.draw(kind === 'both' ? this.back.f : this.main.f, w, h, cam.vp, s, gain); if (kind === 'both') this.extra.draw(this.main.f, w, h, cam.view, cam.lens, gain[1], this.back.t);
    }
    /** Bloom, rain, haze, tone: the street's own last pass. */
    finish(cam, tan, t, fade = 1) {
        const s = this.st, { gl } = this, keep = [s.main, s.chain]; s.main = this.main; s.chain = this.chain; s.bloom(); [s.main, s.chain] = keep; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, s.w, s.h);
        s.use(s.pg.frame, { scene: this.main.t, glow: this.chain[1].t, wide: this.chain[4].t, aux: this.none, tone: s.tone, map: [1, 1, 0, 0], near: 6, size: [s.w, s.h], t: t % 1000, wet: 0, rain: reduced ? 0 : .55, grain: .022, fade, cam: cam.loc, F: cam.F, R: cam.R, U: cam.U, tanv: tan, sway: [0, 0], rip: new Float32Array(40) }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    pixels() { const { gl } = this, { w, h, f } = this.main, a = new Float32Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a); const o = new Uint16Array(w * h * 3); for (let i = 0; i < w * h; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = Math.min(65535, Math.log1p(Math.min(12, Math.max(0, a[i * 4 + j])) * 80) / 6.867974 * 65535 + .5); return o; }
}
(async () => {
    const canvas = $('#c'), type = await avif() ? 'avif' : 'webp', tone = new Uint8Array(await (await need(toneUrl)).arrayBuffer()), st = new Street(canvas, land, [2016, 1134], n => image(files(`./${n}.${type}`)), tone, { reduced }), W = new Walk(st), gl = st.gl; into = 'push';
    const names = Object.keys(land.hot).filter(k => files.keys().includes(`./${k}.${type}`)); await Promise.all(['depth', 'signs', 'name', 'city', ...names].map(n => st.add(n))); ['name', 'city', ...names].forEach(k => st.set(k, 1, true));
    const path = new Path(await (await need(DATA + 'path.json')).json()), fail = {}; const part = async (k, f) => { into = k; try { await f(); } catch (e) { fail[k] = String(e.message || e); console.warn(k, e); } };
    await part('baked', async () => { const m = await (await need(DATA + 'keys/keys.json')).json(); W.keys = new Keys(gl, QUAD, m); await Promise.all(m.keys.map((_, i) => W.keys.load(i, async n => n.endsWith('tiles') ? unzip(await bytes(`${DATA}keys/${n}.bin.gz`)) : image(`${DATA}keys/${n}.${type}`)))); });
    const cloud = async n => new Splats(gl, QUAD, await (await need(`${DATA}${n}.json`)).json(), await unzip(await bytes(`${DATA}${n}.bin.gz`)));
    await part('splats', async () => { W.splats = await cloud('splats'); }); await part('both', async () => { if (!W.keys?.k[0].ready) throw new Error('needs the baked street'); W.extra = await cloud('extra'); });
    const can = { push: 1, splats: W.splats, baked: W.keys?.k[0]?.ready, both: W.extra }; let kind = can[Q.get('v')] ? Q.get('v') : ['both', 'splats', 'baked', 'push'].find(k => can[k]), s = +(Q.get('t') || 0), walking = null, times = [], shown = 0;
    const eye = k => { const e = path.at(k), T = Math.tan(31 * Math.PI / 180), a = st.w / st.h, m0 = st.map, t0 = st.view.tan, x = Math.min(1, k * 5), y = x * x * (3 - 2 * x), tan = [t0[0] * m0[0] * (1 - y) + Math.min(T, T * a / 1.6) * y, 0]; tan[1] = tan[0] / a; const sh = [(.5 - m0[2] - m0[0] / 2) / m0[0] * (1 - y), (.5 - m0[3] - m0[1] / 2) / m0[1] * (1 - y)]; return { e, tan, map: [1, 1, -sh[0], -sh[1]] }; };
    const draw = (t, dt) => {
        st.resize(innerWidth, innerHeight, devicePixelRatio, +(Q.get('cap') || 1920)); const h = land.hot.arcade;
        if (kind === 'push') { const e = s; st.zoom = s > 0 ? { at: [(h[0] + h[2]) / 2, h[3] + .06], k: 1 + 1.5 * e } : null; st.fade = Math.min(1, (1 - s) * 2.2); return st.frame(t, dt); }
        const { e, tan, map } = eye(s), k = Math.min(1, +(Q.get('scale') || 1)), w = Math.round(st.w * k), hh = Math.round(st.h * k), c = lens(e, tan, map, w, hh); W.size(w, hh); W.light(kind, c, s, w, hh); W.finish(c, tan, t, s > .97 ? Math.max(0, (1 - s) / .03) : 1);
    };
    const pick = $('#pick'); for (const k in NAMES) { const b = document.createElement('button'); b.textContent = NAMES[k]; b.disabled = !can[k]; b.onclick = () => { kind = k; mark(); }; b.dataset.k = k; pick.append(b); }
    const mark = () => pick.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind)); mark(); $('#at').value = s; $('#at').oninput = e => { walking = null; s = +e.target.value; }; const LONG = { push: 1.3 }, go = () => { walking = performance.now(); times = []; }; $('#play').onclick = go;
    let last = 0; const loop = n => { requestAnimationFrame(loop); if (n - last < 1000 / 60 - 3) return; const dt = Math.min(.1, (n - last) / 1000); if (walking) { times.push(n - last); const x = Math.min(1, (n - walking) / 1000 / (LONG[kind] || 8)); s = x * x * x * (x * (6 * x - 15) + 10); $('#at').value = s; if (x >= 1) walking = null; } last = n; draw(n / 1000, dt); if (n - shown > 500) { shown = n; const q = times.slice(-60).sort((a, b) => a - b), mb = k => ((weigh[k] || 0) + (k === 'both' ? weigh.baked || 0 : 0)) / 1e6; $('#say').textContent = `${NAMES[kind]}: ${mb(kind).toFixed(1)} MB${q.length > 20 ? `, ${(1000 / q[q.length >> 1]).toFixed(0)} frames a second, slowest ${q.at(-2).toFixed(0)} ms` : ''}${fail[kind] ? ' ' + fail[kind] : ''}`; } };
    // for scripts: exact pictures from any camera
    window.test = { W, st, can, fail, weigh, set: (k, x) => { kind = k; s = x; walking = null; mark(); }, go, times: () => times, frame: async (k, x) => { kind = k; s = x; if (k === 'splats' || k === 'both') { const { e, tan, map } = eye(x), c = lens(e, tan, map, st.w, st.h); await (k === 'both' ? W.extra : W.splats).sorted(c.view); } draw(performance.now() / 1000, .016); },
        shot: async (k, cam, x, w, h, gain) => { const F = norm(sub(cam.aim, cam.loc)), t = Math.tan(cam.hfov * Math.PI / 360), c = lens({ loc: cam.loc, F }, [t, t * h / w], [1, 1, 0, 0], w, h); W.size(w, h); if (k === 'splats' || k === 'both') await (k === 'both' ? W.extra : W.splats).sorted(c.view); W.light(k, c, x, w, h, gain); return W.pixels(); } };
    if (!Q.has('still')) requestAnimationFrame(loop); document.body.dataset.ready = 1;
})().catch(e => { $('#say').textContent = String(e.message || e); document.body.dataset.ready = 'failed'; console.error(e); });
