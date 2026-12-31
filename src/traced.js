// The street, traced live: fetch the lighter street, build its tree, and let the picture grow out of noise next to an ordinary game's.
import './fonts/fonts.css';
import './traced.css';
import MEASURED from './live/measured.js';
import view from './art/live/view.json';
import mesh from './art/live/mesh.bin';
import depth from './art/live/depth.bin';
import tone from './art/tone.bin';
import { reduced } from './wants.js';
const pics = require.context('./art/live', false, /\.avif$/), $ = q => document.querySelector(q), body = document.body.classList, wait = $('#wait'), line = $('#line'), phone = matchMedia('(pointer: coarse)').matches, MOST = 4096, rest = ms => new Promise(q => setTimeout(q, ms)); let canvas = $('#view'), want = new URLSearchParams(location.search).get('engine');      // ?engine=webgl or webgpu: that one or none
const L = window.live = { cut: 0, rate: 0, rays: 0 }, big = n => n >= 1e9 ? `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} billion` : `${Math.round(n / 1e6)} million`;
const cut = (v, by) => { L.cut = Math.max(0, Math.min(1, v)); if (by) { L.held = true; body.add('knows'); } document.documentElement.style.setProperty('--cut', L.cut); line.setAttribute('aria-valuenow', Math.round(L.cut * 100)); $('#plain').classList.toggle('gone', L.cut < .16); $('#rays').classList.toggle('gone', L.cut > .84); L.dirty = true; };
// the files, counted as they come
const names = pics.keys().map(k => k.slice(2, -5)), files = [mesh, depth, tone, ...pics.keys().map(pics)]; let got = 0, all = 0;
async function get(u) { const r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); all += +r.headers.get('content-length') || 0; const parts = [], d = r.body.getReader(); for (;;) { const { done, value } = await d.read(); if (done) break; parts.push(value); got += value.length; tell(); } return new Blob(parts, { type: r.headers.get('content-type') }); }
let told = 0; const tell = () => { const now = performance.now(); if (told && now - told < 2500) return; told = now;      // a screen reader says every one of these
    wait.textContent = `Fetching the street: ${(got / 1e6).toFixed(1)}${all > got ? ` of ${(all / 1e6).toFixed(1)}` : ''} MB`; }, unzip = b => new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
let packed, data; const note = () => { try { return self === top /* the speed test starts afresh */ && sessionStorage.getItem('photo'); } catch { return null; } };      // a picture was being made when the browser threw the page away
async function start() {
    wait.textContent = 'Fetching the street'; const T = await open(), [m, d, t, ...p] = await Promise.all(files.map(get)); wait.textContent = `Sorting ${view.tris.toLocaleString('en')} triangles`; await rest(20);
    const [M, D, C] = await Promise.all([unzip(m), unzip(d), t.arrayBuffer()]), w = new Worker(new URL('./live/worker.js', import.meta.url), { type: 'module' }); packed = { p, D, tone: new Uint8Array(C) }; data = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message || 'worker')); w.postMessage({ mesh: M, view }, [M]); }); w.terminate();
    wait.textContent = 'Teaching your graphics chip to trace light'; await ready(T, innerWidth < innerHeight * .85 ? [-.165, 0] : [0, 0]); wait.textContent = ''; on(performance.now()); if (shot) await photo(); body.add('on'); if (note()) $('#photo').click();
}
/** From the walk's own camera button: where the visitor stood, which way they looked and what they saw. That picture stays until the real street is there. */
const shot = (() => { try { return self === top && location.hash === '#photo' ? JSON.parse(sessionStorage.getItem('shot')) : null; } catch { return null; } })(), away = () => { if (history.length > 1) history.back(); else location.href = 'index.html'; };
if (shot) { body.add('shot'); Object.assign($('#back'), { textContent: 'Back to the street', href: 'index.html', onclick: e => { e.preventDefault(); away(); } }); if (shot.pic) Object.assign($('#here'), { src: shot.pic, hidden: false }); }
/** The way to the graphics chip: WebGPU where it works, else WebGL. not: why WebGPU is out of the question; tries: for a browser that has to start its graphics afresh after a crash, and has no WebGL to give until then. */
async function open(not, tries = 0) {
    if (!want && !navigator.gpu) not ||= 'no WebGPU';
    if (!not && want !== 'webgl') { const gpu = await import('./live/gpu.js'); try { return L.T = await gpu.open(canvas, want === 'webgpu'); } catch (e) { if (want) throw e; not = e.message; } finally { L.chip = gpu.chip; } }
    L.why = not; const { Tracer } = await import('./live/tracer.js'); for (;; await rest(500)) try { return L.T = new Tracer(canvas); } catch (e) { if (!tries--) throw e; }
}
/** Everything before the first picture. Whatever goes wrong with WebGPU on the way, WebGL starts over with the same files. */
async function ready(T, turn) {
    try {
        if (T.lost()) throw new Error(T.lost()); const t0 = performance.now(), P = await Promise.all(packed.p.map(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))); T.fill(view, data, Object.fromEntries(names.map((n, i) => [n, P[i]])), packed.D, packed.tone); P.forEach(b => b.close()); while (!T.ready()) await rest(40);
        (L.took ??= {})[T.kind] ??= Math.round(performance.now() - t0); T.turn = turn; await tune(T);
    } catch (e) { if ((T.kind !== 'webgpu' || want) && !L.photo) throw e; await change(turn, e.message); }
}
/** As many pixels as it can trace in good time. */
async function tune(T) { fit(); let slow, h; do { while (document.hidden && !T.lost()) await rest(200); h = hides; slow = await pace() / (phone ? 150 : 100); } while (hides !== h && !T.lost()); /* a tab nobody sees has a clock that ticks once a second */ if (T.lost()) throw new Error(T.lost()); if (slow > 1) T.k = Math.max(.34, Math.sqrt(1 / slow)); fit(true); }
/** Over to the other way, on a canvas of its own: one that was ever asked for WebGPU has no WebGL to give. The last picture stays until there is a new one, unless there is something to say meanwhile. */
async function change(turn, why, words) {
    const { T } = L, old = canvas; canvas = old.cloneNode(); old.onpointermove = null; for (const k of ['onpointerdown', 'onpointerup', 'onpointercancel']) canvas[k] = old[k]; if (words) { old.replaceWith(canvas); wait.textContent = words; } T.free(); await ready(await open(why, 12), turn); if (words) wait.textContent = ''; else old.replaceWith(canvas);
}
let hides = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { hides++; if (L.test) L.stop = true; } });
const on = born => { Object.assign(L, { born, sent: [], quick: false, turning: false }); requestAnimationFrame(frame); };
/** The chip is gone in the middle of it. */
async function again(T) { const { born, photo } = L; try { L.born = 0; if (T.kind !== 'webgpu' && !photo) throw new Error(T.lost()); await ready(T, T.turn); await photo?.back(); on(born); } catch (e) { console.warn(e); sorry(photo?.lost() ?? 'The graphics chip gave up. Loading the page again starts it afresh.'); } }
/** For the speed test: this way and no other, and how fast it is at a size that both ways can do. */
L.use = async (kind, turn) => { while (L.test) { L.stop = true; await rest(20); } want = kind; L.tested = true; L.born = 0; await change(turn, undefined, `The same view with ${kind === 'webgpu' ? 'WebGPU' : 'WebGL'}`); on(performance.now()); };
L.race = async k => { const { T } = L; while (L.test) { L.stop = true; await rest(20); } cut(0, true); T.k = k; fit(true); L.rate = 0; for (let i = 0; i < 5 && !L.rate && !T.lost(); i++) { while (document.hidden) await rest(200); await test(); L.tested = true; } return { rays: Math.round(L.rate), pass: Math.round(L.cost * T.h * 100) / 100, size: [T.w, T.h] }; };
/** As many pixels as this machine keeps up with; the canvas itself stays as sharp as the screen. */
function fit(again) { const { T } = L, r = Math.min(devicePixelRatio || 1, 3), [W, H] = L.photo?.frame() ?? [innerWidth, innerHeight], w = Math.round(W * r), h = Math.round(H * r); canvas.width = w; canvas.height = h; const k = Math.min(1, Math.sqrt((phone ? 5e5 : 2.3e6) / (w * h))) * T.k, was = T.w; T.size(Math.max(64, Math.round(w * k)), Math.max(64, Math.round(h * k))); if (was && L.cost) L.cost *= T.w / was; L.dirty = true; if (T.g || !again) T.look(...T.turn); restart(); }
function restart() { L.T.reset(); L.T.ask = null; L.rays = 0; L.dirty = true; L.since = performance.now(); }
// The screen's pace, learnt while the street is still being fetched, and how much of each frame the rays may have: less as soon as frames come late
let beat = 100, share = .8, roof = 1, last = 0, gaps = [], kept = 0, check = 0;
function keep(now) {
    const gap = now - last, mid = () => Math.max(4, [...gaps].sort((a, b) => a - b)[gaps.length >> 1]); last = now; if (gap > 1500) return; gaps.push(gap); if (gaps.length > 20) gaps.shift();
    // a screen can change its pace (another monitor, a battery saver): every so often a dozen frames go by with hardly any rays, and show it
    if (kept) { if (gaps.length > 12 || L.turning) { if (gaps.length > 12) beat = mid(); share = kept; kept = 0; check = now + 15000; } return; } if (!L.born) check = now + 15000; else if (now > check && !L.turning) { kept = share; share = 0; gaps = []; return; }
    if (gaps.length > 9) beat = share > .03 ? Math.min(beat, mid()) : mid();      // late even with hardly any rays: that is the screen as well
    if (L.born) share = gap < beat * 1.6 ? Math.min(Math.max(.9, L.idle ? 4 : share * .97), share + (share < roof || L.idle ? .006 : .0005)) : (roof = Math.max(.5, share * .95), Math.max(.03, share * .85));
}
const watch = now => { if (L.born) return; keep(now); requestAnimationFrame(watch); }; requestAnimationFrame(watch);
/** One more piece of work: as many rows as fit into this frame's share. What a row costs was measured flat out; how soon the news of it comes back says nothing, on many machines that alone takes three frames. */
function work(most = Infinity) {
    const { T } = L, now = performance.now(), q = L.sent ??= []; while (q.length && T.done(q[0][0], now - q[0][1] > 4000)) q.shift(); L.idle = !q.length; /* done before the next frame: there is room for more than was measured */ if (q.length > 5 || T.n >= MOST) return false;
    const n = T.n ? Math.max(1, Math.round(Math.min(T.h * 16, beat * share / L.cost, most) / T.step)) * T.step : T.h; if (!T.n && !T.row) L.quick = L.turning && L.cost * T.h > beat * 2; T.add(n, L.quick ? 1 : 3);      // a slow chip follows the light once around a corner while the head turns, and all the way when it rests
    q.push([T.mark(), now]); L.dirty = true; return true;
}
/** How long one path for every pixel takes here, in ms, before anybody is watching. */
async function pace() {
    const { T } = L; let news = 0; const go = async n => { const t = performance.now(); T.add(n); const f = T.mark(); while (!T.done(f)) await rest(1); const ms = performance.now() - t - news; return f?.ms > ms * .7 && f.ms < ms + news ? f.ms : ms; };      // the chip's own clock where there is one, unless it talks nonsense
    T.timing = true; await go(8); await go(8); let n = 4, best = Infinity; news = Math.min(await go(n), await go(n), await go(n));      // the first ones also set the chip up. Hardly any rows: that is how long the news alone takes, on some laptops three frames
    for (let more = 4; more;) { n = Math.min(n * 2, T.h * 4); const ms = await go(n); if (ms < 30 && n < T.h * 4) continue; best = Math.min(best, Math.max(ms, .5) / (n - 4)); more = ms > 200 ? 0 : more - 1; n /= 2; }      // a card that was asleep takes a moment to reach its speed
    T.timing = false; L.cost = best; return best * T.h;
}
function frame() {
    if (!L.born) return; const { T } = L, now = performance.now(), age = (now - L.born) / 1000; if (T.lost() && !L.test) { again(T); return; } requestAnimationFrame(frame); if (L.test) { last = now; return; } keep(now); if (L.quick && !L.turning) { L.quick = false; restart(); }
    // at first the light comes in slowly enough to be seen; then the line slides in with the other picture
    const early = now - L.since < 1600 && !reduced && !L.turning, one = T.h * (early ? .34 : 1e9); if (T.g < 16) { T.game(); L.dirty = true; } if (L.job) L.job.step(beat * share); else work(one);
    if (!L.held && !L.slid && age > (reduced ? .3 : 4.2)) { body.add('split'); const x = reduced ? 1 : Math.min(1, (age - 4.2) / 1.8), e = x * x * (3 - 2 * x); cut(.46 * e); if (x === 1) { L.slid = true; setTimeout(() => body.add('knows'), 7000); } } else if (L.held) body.add('split');
    if (L.dirty) { T.show(L.cut); L.dirty = false; if (now - (L.told || 0) > 200) { L.told = now; $('#count').textContent = `Pass ${T.n.toLocaleString('en')}`; } }
    if (!L.tested && age > 8 && !L.turning && !document.hidden) test();
}
/** Three seconds flat out, with nothing else going on: how many rays a second this machine traces. */
async function test() {
    L.test = L.tested = true; const { T } = L, ch = new MessageChannel(), turn = () => new Promise(q => { ch.port1.onmessage = q; ch.port2.postMessage(0); }), done = async q => { while (q?.length) if (T.done(q[0][0])) q.shift(); else await turn(); }, rays = async () => { T.ask = null; T.count(); for (;;) { const r = T.count(); if (r) return r.rays; await turn(); } };
    try {
        await done(L.sent); const a = await rays(), t0 = performance.now(); let shown = t0, q = [], rows = Math.max(4, Math.min(T.h * 16, 16 / L.cost)), sum = 0; while (performance.now() - t0 < 3000 && !L.stop && !T.lost()) { if (!q.length && sum) rows = Math.min(T.h * 16, rows * 1.3); if (q.length < 6) { const n = Math.max(1, Math.round(rows / T.step)) * T.step;      // enough on the way that the chip never waits for the news to get here and back
            T.add(n); sum += n; q.push([T.mark(), performance.now()]); } else await turn(); while (q.length && T.done(q[0][0])) { const [, at] = q.shift(); if (performance.now() - at > 300) rows = Math.max(4, rows * .8); } if (performance.now() - shown > 120) { shown = performance.now(); T.show(L.cut); $('#count').textContent = 'Counting rays, flat out'; await new Promise(requestAnimationFrame); } }
        await done(q); const took = performance.now() - t0; const b = L.stop ? null : await rays(), s = (performance.now() - t0) / 1000; if (b === null || T.lost()) { L.tested = false; return; } L.rate = (b - a) / s; L.cost = took / sum; score();
    } finally { L.test = L.stop = false; L.told = 0; L.dirty = true; ch.port1.close(); }
}
function score() { const row = (n, v, you) => { const d = document.createElement('div'); if (you) { d.className = 'you'; d.innerHTML = '<dt></dt>'; d.firstChild.textContent = `Your machine traces ${big(v)} rays a second`; } else { d.innerHTML = '<dt></dt><dd></dd>'; d.children[0].textContent = n; d.children[1].textContent = big(v * 1e6); } return d; }; $('#score').replaceChildren(row('', L.rate, true), ...[...MEASURED].sort((a, b) => b[1] - a[1]).map(([n, v]) => row(n, v))); body.add('scored'); }
const sorry = s => { body.remove('on', 'split', 'scored'); wait.textContent = s; };
// hands: the line slides, the rest of the picture turns the head
line.onpointerdown = e => { line.setPointerCapture(e.pointerId); const off = e.clientX - L.cut * innerWidth; line.onpointermove = e => cut((e.clientX - off) / innerWidth, true); }; line.onpointerup = line.onpointercancel = () => { line.onpointermove = null; }; line.onkeydown = e => { const d = { ArrowLeft: -.04, ArrowDown: -.04, ArrowRight: .04, ArrowUp: .04, Home: -1, End: 1 }[e.key]; if (d) { cut(L.cut + d, true); e.preventDefault(); } };
canvas.onpointerdown = e => { if (!L.born) return; canvas.setPointerCapture(e.pointerId); const { T } = L, [a, b] = T.turn, x = e.clientX, y = e.clientY, k = 1.3 / Math.max(innerWidth, innerHeight); canvas.onpointermove = e => { if (Math.hypot(e.clientX - x, e.clientY - y) < 4 && !L.turning) return; if (L.test) L.stop = true; L.turning = true; body.add('knows'); T.look(a - (e.clientX - x) * k, b + (e.clientY - y) * k); L.turned = true; }; }; canvas.onpointerup = canvas.onpointercancel = () => { canvas.onpointermove = null; if (L.turning) { L.turning = false; } };
const turned = () => { requestAnimationFrame(turned); if (L.turned && !L.test) { L.turned = false; restart(); L.since = 0; } }; turned();
addEventListener('keydown', e => { if (e.key === 'Escape' && !L.photo) location.href = $('#back').href; }); addEventListener('resize', () => { if (L.born) { if (L.test) L.stop = true; const go = () => L.test ? setTimeout(go, 50) : fit(); go(); } });
// photo mode: a camera instead of the comparison (photo.js), fetched when somebody wants it
const page = { $, body, wait, phone, view, packed: () => packed, data: () => data, canvas: () => canvas, unzip, rest, fit, tune, restart, on, shot, away }; $('#photo').hidden = self !== top; /* not inside the speed test */ const photo = $('#photo').onclick = async () => { if (!L.born || L.photo) return; try { const { enter } = await import(/* webpackChunkName: "photo" */ './photo.js'); await enter(L, page); } catch (e) { console.warn(e); $('#count').textContent = 'The camera did not arrive'; } };
cut(0); start().catch(e => { console.warn(e); sorry(/no WebGL2|WebGPU|chip/.test(e.message) ? 'This graphics chip cannot trace the street. A computer or a newer phone can.' : 'The street did not arrive. Loading the page again may help.'); });
