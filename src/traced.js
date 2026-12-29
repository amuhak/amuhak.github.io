// The street, traced live: fetch the lighter street, build its tree, and let the picture grow out of noise next to an ordinary game's.
import './fonts/fonts.css';
import './traced.css';
import { Tracer } from './live/tracer.js';
import MEASURED from './live/measured.js';
import view from './art/live/view.json';
import mesh from './art/live/mesh.bin';
import depth from './art/live/depth.bin';
import tone from './art/tone.bin';
const pics = require.context('./art/live', false, /\.avif$/), $ = q => document.querySelector(q), body = document.body.classList, wait = $('#wait'), line = $('#line'), canvas = $('#view'), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(pointer: coarse)').matches, MOST = 4096;
const L = window.live = { cut: 0, rate: 0, rays: 0 }, big = n => n >= 1e9 ? `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} billion` : `${Math.round(n / 1e6)} million`;
const cut = (v, by) => { L.cut = Math.max(0, Math.min(1, v)); if (by) { L.held = true; body.add('knows'); } document.documentElement.style.setProperty('--cut', L.cut); line.setAttribute('aria-valuenow', Math.round(L.cut * 100)); $('#plain').classList.toggle('gone', L.cut < .16); $('#rays').classList.toggle('gone', L.cut > .84); L.dirty = true; };
// the files, counted as they come
const names = pics.keys().map(k => k.slice(2, -5)), files = [mesh, depth, tone, ...pics.keys().map(pics)]; let got = 0, all = 0;
async function get(u) { const r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); all += +r.headers.get('content-length') || 0; const parts = [], d = r.body.getReader(); for (;;) { const { done, value } = await d.read(); if (done) break; parts.push(value); got += value.length; tell(); } return new Blob(parts, { type: r.headers.get('content-type') }); }
const tell = () => { wait.textContent = `Fetching the street: ${(got / 1e6).toFixed(1)}${all > got ? ` of ${(all / 1e6).toFixed(1)}` : ''} MB`; }, unzip = b => new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), rest = ms => new Promise(q => setTimeout(q, ms));
async function start() {
    const T = L.T = new Tracer(canvas), [m, d, t, ...p] = await Promise.all(files.map(get)); wait.textContent = `Sorting ${view.tris.toLocaleString('en')} triangles`; await rest(20);
    const [M, D, C, ...P] = await Promise.all([unzip(m), unzip(d), t.arrayBuffer(), ...p.map(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))]), w = new Worker(new URL('./live/worker.js', import.meta.url), { type: 'module' }), data = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message || 'worker')); w.postMessage({ mesh: M, view }, [M]); }); w.terminate();
    T.fill(view, data, Object.fromEntries(names.map((n, i) => [n, P[i]])), D, new Uint8Array(C)); P.forEach(b => b.close()); wait.textContent = 'Teaching your graphics chip to trace light'; while (!T.ready()) await rest(40); if (innerWidth < innerHeight * .85) T.turn = [-.165, 0]; fit(); const slow = await pace() / (phone ? 150 : 100); if (slow > 1) T.k = Math.max(.34, Math.sqrt(1 / slow)); fit(true); wait.textContent = ''; L.born = performance.now(); body.add('on'); requestAnimationFrame(frame);
}
/** As many pixels as this machine keeps up with; the canvas itself stays as sharp as the screen. */
function fit(again) { const { T } = L, r = Math.min(devicePixelRatio || 1, 3), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r); canvas.width = w; canvas.height = h; const k = Math.min(1, Math.sqrt((phone ? 5e5 : 2.3e6) / (w * h))) * T.k; T.size(Math.max(64, Math.round(w * k)), Math.max(64, Math.round(h * k))); L.dirty = true; if (T.g || !again) T.look(...T.turn); restart(); }
function restart() { L.T.reset(); L.T.ask = null; L.rays = 0; L.fence = null; L.dirty = true; L.since = performance.now(); }
/** One more piece of work. If the last one was done by the next frame, the next is bigger; if it took several, smaller. */
function work(most = Infinity) {
    const { T } = L, { gl } = T, now = performance.now(); if (L.fence) { L.frames++; const s = gl.clientWaitSync(L.fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED && now - L.sent < 4000) return false; gl.deleteSync(L.fence); L.fence = null; if (L.did >= L.rows * .9) L.rows = Math.max(4, Math.min(T.h * 16, L.rows * (L.frames < 2 ? 1.25 : L.frames < 3 ? .95 : .6))); }
    if (T.n >= MOST && !L.test) return false; const n = T.n ? Math.max(1, Math.round(Math.min(L.rows, most))) : T.h; T.add(n); L.did = n; L.sent = now; L.frames = 0; L.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); L.dirty = true; return true;
}
/** How long one path for every pixel takes here, in ms, before anybody is watching. */
async function pace() { const { T } = L, { gl } = T; let n = 8, ms = 0, warm = 2, best = Infinity, more = 5; for (;;) { const t = performance.now(); T.add(n); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED) await rest(1); gl.deleteSync(f); ms = performance.now() - t; if (warm-- > 0) continue; /* the first ones also set the chip up */ if (ms > 40 || n >= T.h * 4) { best = Math.min(best, ms / n); if (!--more || ms > 200) break; continue; } n *= ms < 10 ? 4 : 2; } /* a card that was asleep takes a moment to reach its speed */ ms = best * n; L.rows = Math.max(4, n / ms * 16); return ms / n * T.h; }
function frame() {
    const { T } = L, { gl } = T, now = performance.now(), age = (now - L.born) / 1000; if (gl.isContextLost()) { sorry('The graphics chip gave up. Loading the page again starts it afresh.'); return; } requestAnimationFrame(frame); if (L.test) return;
    // at first the light comes in slowly enough to be seen; then the line slides in with the other picture
    const early = now - L.since < 1600 && !reduced && !L.turning, one = T.h * (early ? .34 : 1e9); if (T.g < 16) { T.game(); L.dirty = true; } work(one);
    if (!L.held && !L.slid && age > (reduced ? .3 : 4.2)) { body.add('split'); const x = reduced ? 1 : Math.min(1, (age - 4.2) / 1.8), e = x * x * (3 - 2 * x); cut(.46 * e); if (x === 1) { L.slid = true; setTimeout(() => body.add('knows'), 7000); } } else if (L.held) body.add('split');
    if (L.dirty) { T.show(L.cut); L.dirty = false; if (now - (L.told || 0) > 200) { L.told = now; $('#count').textContent = `Pass ${T.n.toLocaleString('en')}`; } }
    if (!L.tested && age > 8 && !L.turning && !document.hidden) test();
}
/** Three seconds flat out, with nothing else going on: how many rays a second this machine traces. */
async function test() {
    L.test = L.tested = true; const { T } = L, { gl } = T, ch = new MessageChannel(), turn = () => new Promise(q => { ch.port1.onmessage = q; ch.port2.postMessage(0); }), done = async () => { while (L.fence) { const s = gl.clientWaitSync(L.fence, 0, 0); if (s !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(L.fence); L.fence = null; } else await turn(); } }, rays = async () => { T.ask = null; T.count(); gl.flush(); for (;;) { const r = T.count(); if (r) return r.rays; await turn(); } };
    try {
        await done(); const a = await rays(), t0 = performance.now(); let shown = t0, q = []; while (performance.now() - t0 < 3000 && !L.stop) { if (q.length < 2) { const n = Math.round(Math.max(4, L.rows)); T.add(n); q.push([gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), performance.now()]); gl.flush(); } else await turn(); while (q.length && gl.clientWaitSync(q[0][0], 0, 0) !== gl.TIMEOUT_EXPIRED) { const [s, at] = q.shift(); gl.deleteSync(s); L.rows = Math.max(4, Math.min(T.h * 16, L.rows * Math.max(.7, Math.min(1.3, 24 / (performance.now() - at))))); } if (performance.now() - shown > 120) { shown = performance.now(); T.show(L.cut); $('#count').textContent = 'Counting rays, flat out'; await new Promise(requestAnimationFrame); } }
        for (const [s] of q) { L.fence = s; await done(); } if (L.stop) { L.tested = false; return; } const b = await rays(), s = (performance.now() - t0) / 1000; L.rate = (b - a) / s; score();
    } finally { L.test = L.stop = false; L.fence = null; L.told = 0; L.dirty = true; ch.port1.close(); }
}
function score() { const row = (n, v, you) => { const d = document.createElement('div'); if (you) { d.className = 'you'; d.innerHTML = '<dt></dt>'; d.firstChild.textContent = `Your machine traces ${big(v)} rays a second`; } else { d.innerHTML = '<dt></dt><dd></dd>'; d.children[0].textContent = n; d.children[1].textContent = big(v * 1e6); } return d; }; $('#score').replaceChildren(row('', L.rate, true), ...[...MEASURED].sort((a, b) => b[1] - a[1]).map(([n, v]) => row(n, v))); body.add('scored'); }
const sorry = s => { body.remove('on', 'split', 'scored'); wait.textContent = s; };
// hands: the line slides, the rest of the picture turns the head
line.onpointerdown = e => { line.setPointerCapture(e.pointerId); const off = e.clientX - L.cut * innerWidth; line.onpointermove = e => cut((e.clientX - off) / innerWidth, true); }; line.onpointerup = line.onpointercancel = () => { line.onpointermove = null; }; line.onkeydown = e => { const d = { ArrowLeft: -.04, ArrowDown: -.04, ArrowRight: .04, ArrowUp: .04, Home: -1, End: 1 }[e.key]; if (d) { cut(L.cut + d, true); e.preventDefault(); } };
canvas.onpointerdown = e => { if (!L.born) return; canvas.setPointerCapture(e.pointerId); const { T } = L, [a, b] = T.turn, x = e.clientX, y = e.clientY, k = 1.3 / Math.max(innerWidth, innerHeight); canvas.onpointermove = e => { if (Math.hypot(e.clientX - x, e.clientY - y) < 4 && !L.turning) return; if (L.test) L.stop = true; L.turning = true; body.add('knows'); T.look(a - (e.clientX - x) * k, b + (e.clientY - y) * k); L.turned = true; }; }; canvas.onpointerup = canvas.onpointercancel = () => { canvas.onpointermove = null; if (L.turning) { L.turning = false; } };
const turned = () => { requestAnimationFrame(turned); if (L.turned && !L.test) { L.turned = false; restart(); L.since = 0; } }; turned();
addEventListener('keydown', e => { if (e.key === 'Escape') location.href = $('#back').href; }); addEventListener('resize', () => { if (L.born) { if (L.test) L.stop = true; const go = () => L.test ? setTimeout(go, 50) : fit(); go(); } });
cut(0); start().catch(e => { console.warn(e); sorry(/no WebGL2|chip/.test(e.message) ? 'This graphics chip cannot trace the street. A computer or a newer phone can.' : 'The street did not arrive. Loading the page again may help.'); });
