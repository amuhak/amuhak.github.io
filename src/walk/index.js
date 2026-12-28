// Walking test: the same walk from the opening view to the arcade door, drawn four ways.
import { Street } from '../street/street.js';
import { QUAD, texture, target } from '../street/gl.js';
import { Keys } from './keys.js';
import { Splats } from './splats.js';
import { run } from './run.js';
import LAND from '../art/street/land.json';
import PORT from '../art/street/port.json';
import { Room } from '../street/room.js';
import ROOM from '../art/rooms/arcade.json';
import * as arcade from '../shops/arcade/index.js';
import '../fonts/fonts.css';
import toneUrl from '../art/tone.bin';
const tall = innerWidth / innerHeight < .85, land = tall ? PORT : LAND, FRAME = tall ? 'port-1134' : 'land-2016', files = require.context('../art/street', true, /\.(avif|webp)$/), roomFiles = require.context('../art/rooms/arcade', true, /\.(avif|webp)$/), Q = new URLSearchParams(location.search), $ = q => document.querySelector(q), DATA = Q.get('data') || 'data/';
const KEYS = tall ? 'keys_port/' : 'keys/', NAMES = { push: 'Picture only', splats: 'Splats', baked: 'Baked', both: 'Combined' }, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
    constructor(street) { this.st = street; this.gl = street.gl; const gl = this.gl; this.none = texture(gl, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); this.gain = 1; }
    size(w, h) { if (this.main?.w === w && this.main?.h === h) return; [this.main, this.back, ...(this.chain || [])].forEach(t => t?.free()); this.main = target(this.gl, w, h); this.back = target(this.gl, w, h); this.chain = []; for (let i = 1; i <= 7; i++) this.chain.push(target(this.gl, Math.max(4, w >> i), Math.max(4, h >> i))); }
    /** The picture before the lens, in linear light. `gain`: [everything else, the arcade]. */
    light(kind, cam, s, w, h, gain = [1, this.gain]) {
        if (kind === 'splats') return this.splats.draw(this.main.f, w, h, cam.view, cam.lens, gain[1]);
        this.keys.draw(kind === 'both' ? this.back.f : this.main.f, w, h, cam.vp, s, gain); if (kind === 'both') this.extra.draw(this.main.f, w, h, cam.view, cam.lens, gain[1], this.back.t);
    }
    /** Bloom, rain, haze, tone: the street's own last pass. */
    finish(cam, tan, t, fade = 1, rain = 1, over = 1, veil = null) {
        const s = this.st, { gl } = this, keep = [s.main, s.chain]; s.main = this.main; s.chain = this.chain; s.bloom(); [s.main, s.chain] = keep; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, s.w, s.h);
        s.use(s.pg.frame, { scene: this.main.t, glow: this.chain[1].t, wide: this.chain[4].t, aux: veil || this.none, veil: 1, tone: s.tone, map: [1, 1, 0, 0], near: 6, size: [s.w, s.h], t: t % 1000, wet: 0, rain: reduced ? 0 : .55 * rain, grain: .022, fade, cam: cam.loc, F: cam.F, R: cam.R, U: cam.U, tanv: tan, sway: [0, 0], rip: new Float32Array(40) }); if (over < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, over); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    }
    pixels() { const { gl } = this, { w, h, f } = this.main, a = new Float32Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a); const o = new Uint16Array(w * h * 3); for (let i = 0; i < w * h; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = Math.min(65535, Math.log1p(Math.min(12, Math.max(0, a[i * 4 + j])) * 80) / 6.867974 * 65535 + .5); return o; }
}
(async () => {
    const canvas = $('#c'), type = await avif() ? 'avif' : 'webp', tone = new Uint8Array(await (await need(toneUrl)).arrayBuffer()), st = new Street(canvas, land, land.tiers.find(t => FRAME.endsWith(t[0])), n => image(files(`./${FRAME}/${n}.${type}`)), tone, { reduced }), W = new Walk(st), gl = st.gl; into = 'push';
    const names = Object.keys(land.hot).filter(k => files.keys().includes(`./${FRAME}/${k}.${type}`)); await Promise.all(['depth', 'signs', 'name', 'city', ...names].map(n => st.add(n))); ['name', 'city', ...names].forEach(k => st.set(k, 1, true));
    const path = new Path(await (await need(DATA + (tall ? 'path_port.json' : 'path.json'))).json()), fail = {}; const part = async (k, f) => { into = k; try { await f(); } catch (e) { fail[k] = String(e.message || e); console.warn(k, e); } };
    await part('baked', async () => { const m = await (await need(DATA + KEYS + 'keys.json')).json(); W.keys = new Keys(gl, QUAD, m); await Promise.all(m.keys.map(async (_, i) => { const u = `${DATA}${KEYS}k${i}-`, [r, a, t] = await Promise.all([bytes(`${u}rest.${type}`), bytes(`${u}arcade.${type}`), bytes(`${u}tiles.bin.gz`)]), b = q => new Blob([q], { type: `image/${type}` }); await W.keys.load(i, { rest: b(r), arcade: b(a) }, await unzip(t)); })); await W.keys.near(0); });
    const cloud = async n => tall ? Promise.reject(new Error('sideways only')) : new Splats(gl, QUAD, await (await need(`${DATA}${n}.json`)).json(), await unzip(await bytes(`${DATA}${n}.bin.gz`)));
    await part('splats', async () => { W.splats = await cloud('splats'); }); await part('both', async () => { if (!W.keys?.k[0].loaded) throw new Error('needs the baked street'); W.extra = await cloud('extra'); });
    const can = { push: 1, splats: W.splats, baked: W.keys?.k[0]?.loaded, both: W.extra }; let kind = can[Q.get('v')] ? Q.get('v') : ['both', 'splats', 'baked', 'push'].find(k => can[k]), s = +(Q.get('t') || 0), walking = null, times = [], shown = 0;
    // the real shop waits at the end: the walk's last frame is this room's own view
    let room = null, arrived = 0; await part('room', async () => { const v = tall ? ROOM.port : ROOM.land, t = v.tiers[0], get = n => image(roomFiles(`./${tall ? 'port' : 'land'}-${t[0]}/${n}.${type}`)); await document.fonts.load('16px "Oboro"').catch(() => {}); const shop = await arcade.open({ phone: matchMedia('(pointer: coarse)').matches, tall, reduced, sound() {}, say() {}, visit() {}, signal: new AbortController().signal }); room = new Room(st, v, t, shop, { reduced }); st.resize(innerWidth, innerHeight, devicePixelRatio, +(Q.get('cap') || 1920)); await room.load(get); room.fade = 1; });
    /** What part of the world the screen shows: [half width, half height, shift x, shift y]. */
    const win = (tan, m) => [tan[0] * m[0], tan[1] * m[1], .5 - (.5 - m[2]) / m[0], .5 - (.5 - m[3]) / m[1]], smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    const eye = k => { const e = path.at(k), T = Math.tan(31 * Math.PI / 180), a = st.w / st.h, tx = tall ? .727 * a : Math.min(T, T * a / 1.6), end = room ? win(room.view.tan, room.map) : [tx, tx / a, 0, 0], q = mix(mix(win(st.view.tan, st.map), [tx, tx / a, 0, 0], smooth(k * 5)), end, smooth((k - .8) / .2)); return { e, tan: q.slice(0, 2), map: [1, 1, q[2], q[3]] }; };
    const enter = (t, dt) => {      // laid over the last frame of the walk
        if (!room) return; const to = st.to, f = Math.min(1, arrived / .5); st.to = x => { to.call(st, x); if (!x && f < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, f); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } }; try { room.frame(t, dt); } finally { st.to = to; gl.disable(gl.BLEND); }
    };
    const draw = (t, dt) => {
        const w0 = st.w, h0 = st.h; st.resize(innerWidth, innerHeight, devicePixelRatio, +(Q.get('cap') || 1920)); if (room && (st.w !== w0 || st.h !== h0)) room.resize(); const h = land.hot.arcade; arrived = s >= 1 ? arrived + dt : 0; if (arrived > .6 && room) return enter(t, dt);
        if (kind === 'push') { st.zoom = s > 0 ? { at: [(h[0] + h[2]) / 2, h[3] + .06], k: 1 + 1.5 * s } : null; st.fade = Math.min(1, (1 - s) * 2.2); st.frame(t, dt); if (arrived) enter(t, dt); return; }
        const over = walking ? smooth((performance.now() - walking) / 350) : s > 0 ? 1 : 0; if (over < 1) { st.zoom = null; st.fade = 1; st.frame(t, dt); if (!over) return; }      // out of the live street before the first step
        const { e, tan, map } = eye(s), k = Math.min(1, Math.sqrt(budget / (st.w * st.h))), w = Math.round(st.w * k), hh = Math.round(st.h * k), c = lens(e, tan, map, w, hh); W.size(w, hh); W.light(kind, c, s, w, hh); W.finish(c, tan, t, 1, 1 - smooth((s - .78) / .06), over, kind === 'splats' ? null : W.keys.veil); if (arrived) enter(t, dt);
    };
    // millions of pixels the walk may draw; the last pass (rain, grain, tone) always runs at the screen's own size
    let budget = +(Q.get('budget') || (matchMedia('(pointer: coarse)').matches ? 2.2 : 3.8)) * 1e6, late = [];
    const pace = ms => { late.push(ms); if (late.length < 40) return; const m = late.sort((a, b) => a - b)[28]; late = []; if (m > 19 && budget > 6e5 && !Q.has('budget')) budget = Math.min(budget, st.w * st.h) * .7; };
    const touch = (e, what) => { if (s < 1 || !room) return; const q = room.at(e.clientX / innerWidth, e.clientY / innerHeight); if (q) room.shop.pointer?.(q[0], what, q[1], q[2]); }; canvas.addEventListener('pointerdown', e => touch(e, 'down')); canvas.addEventListener('pointerup', e => touch(e, 'up'));
    const pick = $('#pick'); for (const k in NAMES) { const b = document.createElement('button'); b.textContent = NAMES[k]; b.disabled = !can[k]; b.onclick = () => { kind = k; mark(); }; b.dataset.k = k; pick.append(b); }
    const sayer = { on: true }; const mark = () => pick.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind)); mark(); $('#at').value = s; $('#at').oninput = e => { walking = null; s = +e.target.value; }; const LONG = { push: 1.3 }, go = () => { walking = performance.now(); times = []; }; $('#play').onclick = go;
    let last = 0, done = null; const loop = n => { requestAnimationFrame(loop); if (n - last < 1000 / 60 - 3) return; const dt = Math.min(.1, (n - last) / 1000); if (walking) { times.push(n - last); if (kind !== 'push' && n - walking > 600) pace(n - last); const wait = kind === 'push' ? 0 : 320, x = Math.min(1, Math.max(0, n - walking - wait) / 1000 / (LONG[kind] || 10)); s = x < .22 ? x * x / .44 / .78 : x > .78 ? 1 - (1 - x) ** 2 / .44 / .78 : (x - .11) / .78; $('#at').value = s; if (x >= 1) { walking = null; done?.(times); done = null; } } last = n; draw(n / 1000, dt); if (n - shown > 500 && sayer.on) { shown = n; const q = times.slice(-60).sort((a, b) => a - b), mb = k => ((weigh[k] || 0) + (k === 'both' ? weigh.baked || 0 : 0)) / 1e6; $('#say').textContent = `${NAMES[kind]}: ${mb(kind).toFixed(1)} MB${q.length > 20 ? `, ${(1000 / q[q.length >> 1]).toFixed(0)} frames a second, slowest ${q.at(-2).toFixed(0)} ms` : ''}${fail[kind] ? ' ' + fail[kind] : ''}`; } };
    // for scripts: exact pictures from any camera
    window.test = { W, st, budget: () => budget, can, fail, weigh, set: (k, x) => { kind = k; s = x; walking = null; mark(); }, go, times: () => times, frame: async (k, x) => { kind = k; s = x; if (k === 'baked' || k === 'both') await W.keys.near(x); if (k === 'splats' || k === 'both') { const { e, tan, map } = eye(x), c = lens(e, tan, map, st.w, st.h); await (k === 'both' ? W.extra : W.splats).sorted(c.view); } draw(performance.now() / 1000, .016); },
        shot: async (k, cam, x, w, h, gain) => { const F = norm(sub(cam.aim, cam.loc)), t = Math.tan(cam.hfov * Math.PI / 360), c = lens({ loc: cam.loc, F }, [t, t * h / w], [1, 1, 0, 0], w, h); W.size(w, h); if (k === 'baked' || k === 'both') await W.keys.near(x); if (k === 'splats' || k === 'both') await (k === 'both' ? W.extra : W.splats).sorted(c.view); W.light(k, c, x, w, h, gain); return W.pixels(); } };
    if (!Q.has('still')) requestAnimationFrame(loop); document.body.dataset.ready = 1;
    if (Q.has('run') || Q.has('long')) {
        sayer.on = false; $('#pick').hidden = $('#play').hidden = $('#at').hidden = true; const bar = document.createElement('div'); bar.textContent = 'This page sends performance results: speed, browser, graphics chip and screen size.'; $('#bar').append(bar);
        const about = async () => { const d = gl.getExtension('WEBGL_debug_renderer_info'), h = await navigator.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).catch(() => null); return { ua: navigator.userAgent, model: h?.model || null, os: h?.platformVersion || null, gpu: gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER), webgpu: !!navigator.gpu, type, screen: [screen.width, screen.height, devicePixelRatio], drawn: [st.w, st.h], load: Math.round(performance.now()), bytes: weigh, fail, cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory || null, reduced }; };
        window.test.log = await run({ kinds: Object.keys(NAMES).filter(k => can[k]), names: NAMES, about, long: Q.has('long'), say: x => { $('#say').textContent = x; }, size: () => Math.round(Math.min(budget, st.w * st.h) / 1e4) / 100, play: k => new Promise(r => { kind = k; s = 0; setTimeout(() => { done = t => setTimeout(() => r(t), 900); go(); }, 700); }) });
    }
})().catch(e => { $('#say').textContent = String(e.message || e); document.body.dataset.ready = 'failed'; console.error(e); });
