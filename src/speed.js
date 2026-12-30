// The speed test: walks the real pages in a frame, one part after the other, and measures how they run on this device. Reached only by its address; the pages know nothing of it.
import './fonts/fonts.css';
import './speed.css';
import p1280 from './art/speed/1280.avif';
import p2560 from './art/speed/2560.avif';
import p3840 from './art/speed/3840.avif';
const BOX = 'https://oboro-speed.amuly-jain.workers.dev/run', $ = q => document.querySelector(q), site = $('#site'), rest = ms => new Promise(q => setTimeout(q, ms)), round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d, num = v => Number.isFinite(v);
const count = n => n >= 1e9 ? `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} billion` : `${Math.round(n / 1e6)} million`;
let run, win = null, beat = 16.7;
// A tab nobody sees draws nothing, so the test holds its breath until it is back in front
let hid = 0, since = 0, hides = 0; const clock = () => (document.hidden ? since : performance.now()) - hid, title = document.title; document.addEventListener('visibilitychange', () => { if (document.hidden) { since = performance.now(); hides++; } else hid += performance.now() - since; document.title = document.hidden && run?.now ? 'Waiting for you: speed test' : title; });

/** Every frame of this window, which draws in step with the page inside it. */
class Frames {
    constructor() { this.ms = []; this.bad = []; this.t0 = performance.now(); let last = 0, seen = hides; const f = t => { if (this.over) return; if (last && seen === hides) { const d = t - last; this.ms.push(d); this.each?.(d); if (d > 50) this.bad.push([Math.round(t - this.t0), Math.round(d)]); } last = t; seen = hides; requestAnimationFrame(f); }; requestAnimationFrame(f); }
    stop() { if (this.over) return this.over; const s = [...this.ms].sort((a, b) => a - b), at = q => round(s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0); return this.over = { n: s.length, ms: at(.5), p95: at(.95), worst: at(1), long: this.bad.length, bad: this.bad.sort((a, b) => b[1] - a[1]).slice(0, 6), secs: round((performance.now() - this.t0) / 1000) }; }
}
/** Wait for something, but not forever; what it was worth, or null. */
async function until(f, secs = 20) { const t = clock(); for (;;) { let v = null; try { v = f(); } catch { /* the page is still changing */ } if (v) return v; if (clock() - t > secs * 1000) return null; await rest(20); } }
/** Open one of the site's pages in the frame, and listen for its complaints from the first moment. */
async function visit(url) {
    tally(); const old = win?.document; site.src = url; const ok = await until(() => { const w = site.contentWindow; if (w.document === old || w.document.URL === 'about:blank') return null; win = w; return w.document.documentElement; }, 30); if (!ok) throw new Error('The page did not come.');
    const w = win; let gone = false; w.addEventListener('pagehide', () => { gone = true; }); const note = (...a) => { if (!gone && run.errors.length < 12) run.errors.push(a.map(x => x?.message || String(x)).join(' ').replace(/https?:\/\/[^\s/]+/g, '').slice(0, 200)); }; w.performance.setResourceTimingBufferSize?.(3000); w.addEventListener('error', e => note(e.message || `missing ${e.target?.src || ''}`), true); w.addEventListener('unhandledrejection', e => note(e.reason)); w.addEventListener('webglcontextlost', () => note('the graphics chip gave up'), true); for (const k of ['warn', 'error']) { const real = w.console[k]; w.console[k] = (...a) => { note(...a); real.apply(w.console, a); }; }
    w.rows = new Map(); if (w.Worker) w.Worker = class extends w.Worker { constructor(...a) { super(...a); this.addEventListener('message', ({ data: d }) => { if (num(d?.rows) && num(d.ms)) w.rows.set(this, [d.rows, d.ms]); }); } };      // what the bank's counters report
    try { w.busy = 0; new w.PerformanceObserver(l => { for (const e of l.getEntries()) w.busy += e.duration; }).observe({ type: 'longtask', buffered: true }); } catch { w.busy = null; }
}
const bytes = () => { const o = { mb: 0, cached: 0, files: 0 }; for (const e of win.performance.getEntriesByType('resource')) { o.files++; if (e.transferSize) o.mb += e.transferSize; else o.cached += e.encodedBodySize || 0; } return { files: o.files, mb: round(o.mb / 1e6, 2), cached: round(o.cached / 1e6, 2) }; };
/** What this page has fetched, before the next one takes its place. */
const tally = () => { try { run.mb = round((run.mb || 0) + bytes().mb, 1); } catch { /* nothing there yet */ } };
const heap = () => num(performance.memory?.usedJSHeapSize) ? Math.round(performance.memory.usedJSHeapSize / 1e6) : undefined;      // Chrome only
/** On the way somewhere on foot: how long, and how long of that was waiting for pictures. */
async function trip(go, there, secs = 30) { const t = clock(), f = new Frames(); let wait = 0; f.each = ms => { if (win.way?.leg && win.way.rate < .6) wait += ms; }; go(); const ok = await until(there, secs), m = f.stop(); return ok ? { ms: Math.round(clock() - t), wait: Math.round(wait), p95: m.p95, worst: m.worst } : null; }
const press = (key, ctrlKey = false) => win.room?.shop.key?.({ key, ctrlKey, metaKey: false, altKey: false, target: null, preventDefault() {} }), body = c => win.document.body.classList.contains(c);
/** Into a shop, busy there, and out again. */
async function shop(k, busy, secs = 3) {
    if (run.parts.filter(p => p.late || p.stuck).length > 1) return { none: true };      // too slow for this: the test would never end
    const i = await trip(() => { win.location.hash = k; }, () => win.room?.k === k && !body('strolling')); if (!i) return { late: true }; await rest(400); const f = new Frames(), t = performance.now(); let more = {}; try { more = await busy?.() || {}; } catch (e) { more = { failed: String(e?.message || e).slice(0, 120) }; } await rest(Math.max(0, secs * 1000 - (performance.now() - t))); const m = f.stop();
    const o = await trip(() => { win.location.hash = ''; }, () => !win.room && !win.way?.leg && (body('strolling') || !body('inside'))); return { ...m, ...more, open: i.ms, wait: i.wait + (o?.wait ?? 0), way95: Math.max(i.p95, o?.p95 ?? 0), way: Math.max(i.worst, o?.worst ?? 0), out: o?.ms, ...(o ? {} : { stuck: true }), heap: heap() };
}

const PARTS = [
    ['load', 'Loading the street', 5, 'The street wakes up, one sign after the other.', async () => {
        const f = new Frames(); await visit(`index.html${location.search}`); const m = () => win.marks || {}, all = await until(() => m().all, 60), b = bytes(); return { ...f.stop(), picture: m().picture, live: m().live, all: m().all, late: !all, ...b };
    }],
    ['net', 'Your connection', 3, 'While it rains: how fast do pictures reach you?', async () => {      // a picture of half a megabyte, twice at a time, past the cache
        const get = async () => { try { return (await (await fetch(p3840, { cache: 'no-store' })).arrayBuffer()).byteLength; } catch { await rest(200); return 0; } }, t0 = performance.now(), n = [], far = []; await Promise.all([0, 1].map(async () => { while (performance.now() - t0 < 2500 && n.length < 40) n.push(await get()); })); const s = (performance.now() - t0) / 1000; for (let i = 0; i < 5; i++) { const t = performance.now(); await fetch('robots.txt', { method: 'HEAD', cache: 'no-store' }).catch(() => {}); far.push(performance.now() - t); }
        return { mbps: round(n.reduce((a, b) => a + b, 0) * 8 / 1e6 / s), ping: Math.round(far.sort((a, b) => a - b)[2]) };
    }],
    ['street', 'The street, standing still', 5, 'Rain, puddles and neon, standing still.', async () => { const f = new Frames(); await rest(4000); return f.stop(); }],
    ['sound', 'The sound of the street', 5, 'Listen: rain on the street, and the hum of the signs.', async () => {
        if (!win.AudioContext && !win.webkitAudioContext) return { none: true };
        const b = win.document.querySelector('#sound'), f = new Frames(), t = performance.now(); if (!b) return { none: true }; b.click(); const ok = await until(() => win.voice?.bits, 15), open = Math.round(performance.now() - t); await rest(3500); const m = f.stop(), state = win.voice?.c?.state; if (b.getAttribute('aria-pressed') === 'true') b.click(); return { ...m, open, state, ...(ok ? {} : { late: true }) };
    }],
    ['walk', 'Down the street', 21, 'At a run. Every few steps a new picture takes over.', async () => {
        const t = performance.now(), way = await until(() => win.way?.ready && win.way, win.way || win.matchMedia('(pointer: coarse)').matches === false || innerHeight > innerWidth ? 20 : 3), ready = Math.round(performance.now() - t); if (!way) return { none: true };
        const wheel = () => win.dispatchEvent(new win.WheelEvent('wheel', { deltaY: 100, bubbles: true })), len = way.tour?.trip?.len ?? 0, f = new Frames(), s0 = performance.now(); let wait = 0, slow = 0, s = way.s, lead = 1.5, still = 0, far = 0; wheel();
        f.each = ms => {      // about six metres a second; anything slower is waiting for pictures
            const d = Math.abs(way.s - s); s = way.s; far = Math.max(far, s); if (performance.now() - s0 < 1200) return; if (d < ms * .0015) { wait += ms; still += ms; } else still = 0; if (way.rate < .5) slow += ms; if (still > 1200) { lead = Math.min(6, lead * 1.3); wheel(); still = 0; } if (num(way.want)) way.want = Math.min(len, s + lead);
        };
        await until(() => len && far > len - 2, 28); const m = f.stop(); return { ...m, ready, len: round(len), far: round(far), wait: Math.round(wait), slow: Math.round(slow), koi: win.street?.koi?.took, ...bytes() };
    }],
    ['xray', 'Back up, with X-ray', 18, 'Walking backwards. X-ray shows the shapes that carry the pictures.', async () => {
        const way = win.way; if (!way?.ready || !body('strolling')) return { none: true }; const f = new Frames(), t0 = performance.now(); let wait = 0, s = way.s; f.each = ms => { const d = Math.abs(way.s - s), t = performance.now() - t0; s = way.s; if (t > 1200 && d < ms * .0015) wait += ms; way.want = Math.max(4, s - 1.5); way.held = t % 6500 > 2500; };
        await until(() => way.s < 5.5, 26); const m = f.stop(); way.held = false; way.want = way.s; await rest(500); return { ...m, wait: Math.round(wait) };
    }],
    ['post', 'Post office', 22, 'A letter is written, sealed and sent. The sorter only ever sees it locked.', () => shop('post', async () => { const a = win.document.querySelector('.post-text'); if (!a) return { failed: 'nothing to write on' }; let slow = 0; a.value = ''; for (const c of 'Rain again tonight. Bring the umbrella.') { a.value += c; const t = performance.now(); a.dispatchEvent(new win.Event('input', { bubbles: true })); slow = Math.max(slow, performance.now() - t); await rest(70); } await rest(2600); press('Enter', true); return { key: round(slow) }; }, 12)],
    ['arcade', 'Arcade', 41, 'The cabinet hunts for a hidden five-letter word: CRANE.', () => shop('arcade', async () => { for (const c of [...'crane', 'Enter']) { press(c); await rest(220); } await until(() => /Caught|got away/.test(win.document.querySelector('#said').textContent), 32); await rest(2500); }, 14)],
    ['kasumi', 'Kasumi Optics', 25, 'Path tracing, first course: light through glass, ray by ray.', () => shop('raytracing', async () => { await rest(5000); const first = win.room?.shop.state?.()?.rate; for (let i = 0; i < 40; i++) { press(i % 20 < 10 ? 'ArrowRight' : 'ArrowLeft'); await rest(90); } press('2'); await rest(6000); const s = win.room?.shop.state?.(); return { first: first && Math.round(first), rays: s ? Math.round(s.rate) : null, per: s?.n, size: s ? [s.w, s.h] : null, beat: s && round(s.beat), passes: s && round(s.passes) }; }, 15)],
    ['bank', 'Billion Rows Bank', 19, 'A billion temperature readings, counted on every core you have.', () => shop('onebrc', async () => { const b = await until(() => { const b = win.document.querySelector('.onebrc-controls button'); return b && !b.disabled && b; }, 15); if (!b) return { late: true }; win.rows.clear(); b.click(); await rest(4500); let rate = 0; for (const [n, ms] of win.rows.values()) rate += n / ms * 1000; await until(() => !b.disabled, 22); await rest(3000); return { rows: Math.round(rate), workers: win.rows.size }; }, 9)],
    ['station', 'Loop line station', 21, 'A train comes through.', () => shop('station', async () => { press('Enter'); }, 11)],
    ['workshop', 'Backprop workshop', 20, 'A small handwritten network reads each digit as it is drawn.', () => shop('workshop', async () => { for (const d of '735') { press(d); await rest(3200); } }, 10)],
    ['school', 'Night school', 21, 'Tonight: one problem on the board, and maybe the right answer.', () => shop('school', async () => { await rest(4500); press(String(1 + Math.floor(Math.random() * 4))); await rest(3500); press('Enter'); }, 12)],
    ['jobs', 'Job board', 20, 'New slips go up, the machine fills in a form. Nothing is really sent.', () => shop('jobs', async () => { await until(() => press('s'), 11); await rest(3000); }, 11)],
    ['end', 'The koi, and home', 24, 'All the shops are lit, so the koi is back over the end of the street.', async () => {
        if (!win.way?.ready) return { none: true }; const go = await trip(() => { win.location.hash = 'about'; }, () => body('ending'), 25); if (!go) return { late: true }; const f = new Frames(); await rest(9000); const m = f.stop(), koi = num(win.street?.koi?.born), back = await trip(() => { win.location.hash = ''; }, () => !body('inside'), 20); return { ...m, koi, open: go.ms, wait: go.wait + (back?.wait ?? 0), out: back?.ms, ...(back ? {} : { stuck: true }), heap: heap() };
    }],
    ['warm', 'Home again, now warm', 4, 'Is it still as smooth now that your device has been working?', async () => { const f = new Frames(); await rest(4000); return f.stop(); }],
    ['sharp', 'Full-size pictures', 3, 'Pictures load behind the street at the size of the last render.', async () => {      // three of the walk's sharp pictures at the size of the last render, beside the street that is already in memory, a strip a frame as the walk does it
        const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return { none: true }; const [w, h] = innerHeight > innerWidth ? [1728, 3072] : [3840, 2240], b = await (await fetch(p3840)).blob(), opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, next = () => new Promise(q => requestAnimationFrame(q)), f = new Frames(), t0 = performance.now(), keep = [];
        for (let i = 0; i < 3; i++) {
            const m = await createImageBitmap(b, opt), x = gl.createTexture(), n = Math.round(w * h / 1e6), ys = Array.from({ length: n + 1 }, (_, j) => Math.round(h * j / n)); keep.push(x); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
            for (let j = 0; j < n; j++) { await next(); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, ys[j] % (m.height - ys[1] - 1)); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, ys[j], w, ys[j + 1] - ys[j], gl.RGBA, gl.UNSIGNED_BYTE, m); } m.close(); await next(); gl.generateMipmap(gl.TEXTURE_2D);
        }
        const each = Math.round((performance.now() - t0) / 3); await rest(500); const m = f.stop(), err = gl.getError(), lost = gl.isContextLost() || !win.street; keep.forEach(x => gl.deleteTexture(x)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return { ...m, each, size: [w, h], ...(err || lost ? { failed: lost ? 'The graphics chip gave up.' : `Graphics error ${err}` } : {}) };
    }],
    ['turn', 'Turning the screen', 4, 'As if you turned the screen, and back.', async () => {      // the frame lies down, or stands up, and back again
        if (!win.street) return { none: true }; const w = innerWidth, h = innerHeight, tall = h > w, f = new Frames(), change = async css => { const t = performance.now(), old = win.street.meta; site.style.cssText = css; const ok = await until(() => win.street?.meta !== old && win.document.querySelector('#live').classList.contains('on'), 15), ms = Math.round(performance.now() - t); await rest(1200); return ok ? ms : null; };
        const there = await change(tall ? `inset: auto; left: ${(w - h) / 2}px; top: ${(h - w) / 2}px; width: ${h}px; height: ${w}px; transform: rotate(90deg)` : `inset: auto; left: ${(w - h / 2) / 2}px; top: 0; width: ${h / 2}px; height: ${h}px`), back = await change(''); return { ...f.stop(), there, back, ...(there === null || back === null ? { stuck: true } : {}) };
    }],
    ['again', 'Coming back later', 2, 'Most of it is already here this time.', async () => { const f = new Frames(); await visit(`index.html${location.search}`); const m = () => win.marks || {}, all = await until(() => m().all, 40), b = bytes(); return { ...f.stop(), picture: m().picture, live: m().live, all: m().all, late: !all, ...b }; }],
    ['traced', 'The street, path traced', 16, 'Real geometry, lit only by following rays, starting from pure noise.', async () => {
        const t = performance.now(); await visit('traced.html'); const words = () => win.document.querySelector('#wait').textContent, ok = await until(() => win.live?.born || /cannot|did not|gave up/.test(words()), 60); if (!win.live?.born) return { none: true, late: !ok, why: words().slice(0, 80) }; const open = Math.round(performance.now() - t), b = bytes(), f = new Frames(); await until(() => win.live.test || win.live.rate, 25); const m = f.stop(); await until(() => win.live.rate, 10); const { T, why, chip } = win.live; return { ...m, open, ...b, rays: Math.round(win.live.rate), size: [T?.w, T?.h], engine: T?.kind, why: why?.slice(0, 120), chip };
    }],
    ['look', 'Looking around', 8, 'Every step throws the picture away and starts a new one.', async () => {      // every step throws the picture away and starts a new one
        const L = win?.live; if (!L?.born) return { none: true }; const [a, b] = L.T.turn, look = (...v) => { if (L.born) L.T.look(...v); } /* L.T: the tracer may change on the way */, f = new Frames(), t0 = performance.now(); L.turning = true; f.each = () => { const t = (performance.now() - t0) / 1000; look(a + .16 * Math.sin(t * 1.6), b + .03 * Math.sin(t * 2.3)); L.turned = true; }; await rest(7000); const m = f.stop(); look(a, b); L.turned = true; L.turning = false; await rest(200); return m;
    }],
    ['long', 'Ten views, path traced', 160, 'Every view starts as noise and grows clear, path by path.', async () => {      // does it slow down as the chip gets warm? Rays a second flat out before and after, and how the pictures grow in between
        const L = win?.live; if (!L?.born) return { none: true }; const mine = L.T.kind, first = L.rate, look = (...v) => { if (L.born) L.T.look(...v); }, f = new Frames(), grow = [], per = [], home = [...L.T.turn]; look(9, 9); const lim = [...L.T.turn]; look(...home);
        const key = k => win.document.querySelector('#line').dispatchEvent(new win.KeyboardEvent('keydown', { key: k })), slide = async to => { for (let i = 0; i < 40 && Math.abs(L.cut - to) > .03; i++) { key(L.cut < to ? 'ArrowRight' : 'ArrowLeft'); await rest(34); } };
        const VIEWS = [[0, 0], [-.8, .2], [-.3, -.6], [.5, .1], [.9, -.3], [-.5, .5], [-.1, .2], [.7, .6], [1, 0], [0, 0]], WORDS = [, 'Left: lit like an ordinary game. Right: every ray followed, right now.', , 'The game has one frozen reflection. The traced side finds each by itself.', 'The haze glows because light really scatters in it.', 'Lamp, wall, puddle, eye: that is how light gets around corners.', 'Phones slow down when they get warm, and this is where it shows.', , 'Almost there.', 'One last view, then flat out once more.'];
        for (const [i, v] of VIEWS.entries()) {
            if (run.stopped) break; if (WORDS[i]) say(WORDS[i]); const a = [...L.T.turn ?? home], b = v.map((x, j) => x * lim[j]), t0 = performance.now(); L.turning = true; for (let t = 0; t < 1; await new Promise(q => requestAnimationFrame(q))) { t = Math.min(1, (performance.now() - t0) / 1800); const e = t * t * (3 - 2 * t); look(...a.map((x, j) => x + (b[j] - x) * e)); L.turned = true; } L.turning = false; await rest(150);
            const t1 = performance.now(), { T } = L, n1 = T.n; await rest(5500); if (i % 3 === 1) { await slide(.85); await rest(900); await slide(.12); await rest(900); await slide(.5); } else if (i % 3 === 2) await slide(.04); else if (i) await slide(.46); await rest(Math.max(0, 13000 - (performance.now() - t1))); const s = (performance.now() - t1) / 1000, n = T === L.T ? T.n - n1 : 0; if (T === L.T) per.push(n); if (n > 0 && T.n < 4000) grow.push(round(n * T.w * T.h / 1e6 / s));
        }
        const m = f.stop(), all = per.reduce((a, b) => a + b, 0), clean = all ? round(256 / (all / per.length / 13)) : null; L.rate = 0; L.tested = false; const ok = await until(() => L.rate && !L.test, 20); await rest(2500); return { ...m, passes: all, clean, grow, ...(L.T.kind === mine ? { first: Math.round(first) } : { was: mine }), rays: ok ? Math.round(L.rate) : null, size: [L.T.w, L.T.h], engine: L.T.kind };
    }],
    ['both', 'WebGPU against WebGL', 24, 'A browser has two ways to the graphics chip. The same view, once with each.', async () => {      // after the long part, when the chip is as warm as it gets. Which goes first is left to chance, and both draw as many points as the slower one would choose for itself
        const L = win?.live; if (!L?.born) return { none: true }; const mine = L.T.kind, turn = [...L.T.turn], ways = {}, order = Math.random() < .5 ? ['webgpu', 'webgl'] : ['webgl', 'webgpu'], use = async k => { if (L.T.kind === k && L.born) return true; try { await L.use(k, turn); return true; } catch (e) { ways[k] = { available: false, why: String(e?.message || e).slice(0, 120) }; return false; } }; let k = L.T.k;
        if (mine === 'webgl') ways.webgpu = { available: false, why: (L.why || 'not chosen').slice(0, 120) }; else if (await use('webgl')) k = Math.min(k, L.T.k);
        for (const w of order) if (!ways[w] && await use(w)) { const r = await L.race(k).catch(e => ({ rays: 0, e })); ways[w] = r.rays > 0 ? { ...r, ready: L.took[w] } : { available: false, why: L.T.lost() || r.e?.message || 'no count' }; }
        return { order: order.filter(w => ways[w].rays), chip: L.chip, ...ways };
    }],
    ['denoise', 'Taking a photo', 45, 'A camera in the street: a grainy picture first, then a small neural network cleans it up on your graphics chip.', async () => {      // a Full HD picture for at most 15 seconds, then the denoiser twice: the first time it also builds its programs
        if (!win?.live?.born) { await visit('traced.html'); if (!await until(() => win.live?.born && win.live.rate && !win.live.test, 90)) return { none: true, why: 'The traced street did not open.' }; } const L = win.live, W = win.document, q = s => W.querySelector(s); if (L.T.kind !== 'webgpu' && !L.why) await L.use('webgpu', [...L.T.turn]).catch(() => {}); await until(() => L.born && !L.test, 20); q('#photo').click();
        const P = await until(() => L.photo?.ready && L.born && q('#many') && q('#guess')?.textContent && L.photo, 40); if (!P) return { failed: 'The camera did not open.' }; const engine = L.T.kind; if (q('#tidy').parentNode.hidden) return { none: true, engine, why: 'The denoiser needs WebGPU, which this browser does not offer.' }; await rest(1500);
        q('#shape').value = 3; q('#shape').onchange({ target: q('#shape') }); q('#size').selectedIndex = 0; q('#many').selectedIndex = 1; q('#tidy').checked = true; await rest(3200); const guess = q('#guess').textContent.slice(6); q('#make').click(); const j = await until(() => P.job()?.O && P.job(), 20); if (!j) return { failed: 'No memory for the picture.' }; const goal = j.goal; await until(() => j.n >= goal, 15); if (j.n < goal) { await until(() => j.n > 0, 40); if (j.on && j.n < goal) q('#stop').click(); }
        const over = () => P.ready() && (j.took || !q('#clean').checked), f = new Frames(); await until(over, 90); const m = f.stop(), first = j.took; if (!first) { const said = q('#said').textContent.slice(0, 100); P.drop(); return { wrong: P.wrong(), failed: said || 'It took too long.', engine, samples: j.n }; } j.took = null; P.tidy(true); await until(() => j.took && P.ready(), 60); await rest(1500); q('#clean').click(); await rest(1500); q('#clean').click(); await rest(1800); const again = j.took; P.drop(); q('#done').click(); return { engine, off: (again ?? first).off, wrong: first.wrong, way: first.way, size: j.full, samples: j.n, trace: Math.round(j.ms), guess, make: first.make, first: first.net, guide: again?.guide ?? first.guide, net: again?.net ?? first.net, bits: first.bits, sub: first.sub, gap: m.worst };
    }],
    ['unpack', 'Unpacking pictures', 4, 'Last one: how long the largest pictures take to open.', async () => {      // how large the walk's pictures may be: what one of each size costs to decode and to hand to the graphics chip
        tally(); $('#plate').src = p2560; $('#plate').hidden = false; site.src = 'about:blank'; win = null; const files = await Promise.all([p1280, p2560, p3840].map(async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} picture`); return r.blob(); })), gl = document.createElement('canvas').getContext('webgl2'), open = b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), mid = a => round(a.sort((x, y) => x - y)[a.length >> 1]), sizes = []; await rest(600);
        const f = gl?.createFramebuffer(), px = new Uint8Array(4), up = b => { const t = performance.now(), x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ms = performance.now() - t; gl.deleteTexture(x); return ms; };
        for (const [i, b] of files.entries()) { const open5 = [], up5 = []; let w = 0; for (let n = 0; n < 5; n++) { const t = performance.now(), m = await open(b); open5.push(performance.now() - t); w = m.width; if (gl) up5.push(up(m)); m.close(); await rest(30); } await rest(200); const fr = new Frames(); await rest(120); for (let n = 0; n < 3; n++) { const m = await open(b); if (gl) up(m); m.close(); } await rest(120); sizes.push({ w, kb: Math.round(b.size / 1000), open: mid(open5), up: gl ? mid(up5) : null, gap: fr.stop().worst }); }
        gl?.getExtension('WEBGL_lose_context')?.loseContext(); return { sizes };
    }],
];

/** The graphics chip the browser has picked. On Windows a page cannot pick: Chrome and its relatives stay on the one the system gives them, on laptops often the small one. */
const CHIP = (() => { try { const g = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)).slice(0, 160); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return null; } })();
const chip = (CHIP?.match(/Vulkan [\d.]+ \((.+?)(?: \(0x|\)\))/)?.[1] || CHIP?.match(/^ANGLE \([^,]*, (.*?)(?: \(0x[^)]*\)| Direct3D| \(|, )/)?.[1] || CHIP || 'none that a page can use').replace(/ ?\((?:R|TM)\)| Direct3D.*/g, '').replace(/^ANGLE Metal Renderer: |, or similar$/g, ''), small = /Windows/.test(navigator.userAgent) && /Intel(?!.*\bArc.*\b[AB]\d{3})|Radeon Graphics|Radeon \d{3}M\b|Vega \d+ Graphics/i.test(chip);
async function device() {
    const n = navigator, c = n.connection, o = { ua: n.userAgent, cores: n.hardwareConcurrency, memory: n.deviceMemory, screen: [screen.width, screen.height], view: [innerWidth, innerHeight], ratio: round(devicePixelRatio, 2), touch: matchMedia('(pointer: coarse)').matches, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, net: c ? { type: c.type, kind: c.effectiveType, mbps: c.downlink, rtt: c.rtt, saver: c.saveData } : null };
    try { const h = await n.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']); o.model = h.model || h.platform; o.system = `${h.platform} ${h.platformVersion}`; o.browser = h.fullVersionList?.filter(b => !/not.?a.?brand/i.test(b.brand)).map(b => `${b.brand} ${b.version.split('.')[0]}`).join(', '); } catch { /* not every browser says */ }
    o.gpu = CHIP; return o;
}
const only = new URLSearchParams(location.search).get('only')?.split(','), parts = PARTS.filter(p => !only || only.includes(p[0]));      // ?only=load,walk for a shorter test
const id = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

const say = t => { $('#now p').textContent = t; };
/** What the panel shows while the test runs: the time left, and how smoothly it goes right now. */
const meter = {
    ms: [], until(all, secs) { Object.assign(this, { all, secs, t0: performance.now() }); },
    start() {
        const c = $('#now canvas'), g = c.getContext('2d'), time = $('#now time'), fps = $('#now output'); this.on = true; this.ms = []; this.all = 0; let last = 0, drawn = 0;
        const f = t => {
            if (!this.on) return; requestAnimationFrame(f); if (last) this.ms.push(t - last); last = t; if (this.ms.length > 90) this.ms.shift(); if (t - drawn < 200) return; drawn = t; const { width: w, height: h } = c, s = [...this.ms].sort((a, b) => a - b), left = Math.max(this.all - this.secs, this.all - (performance.now() - this.t0) / 1000);
            time.textContent = this.all ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} left` : ''; fps.textContent = s.length > 20 ? `${Math.round(1000 / s[s.length >> 1])} fps` : ''; g.clearRect(0, 0, w, h); this.ms.forEach((m, i) => { const y = Math.min(h, m / 60 * h); g.fillStyle = m > Math.max(50, beat * 2.4) ? '#ff8f78' : '#ffa84b'; g.fillRect(i * w / 90, h - y, w / 90 - 1, y); });
        }; requestAnimationFrame(f);
    },
    stop() { this.on = false; },
};
const SAVE = ['walk', 'kasumi', 'workshop', 'end', 'traced', 'long', 'both', 'denoise'];      // if the browser gives up in the middle, what was measured until then is already here
const post = () => fetch(BOX, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(run), credentials: 'omit', referrerPolicy: 'no-referrer' }).then(r => { if (!r.ok) throw new Error(r.status); });
post.quiet = () => post().catch(() => {});
async function test() {
    run = { id: id(), v: 1, full: 3, build: __BUILD__, parts: [], errors: [], away: 0 }; $('#start').hidden = $('#end').hidden = $('#hand').hidden = true; site.hidden = $('#shield').hidden = $('#now').hidden = false; const line = $('#now > i'), part = $('#now b'); $('#plate').hidden = true; meter.start();
    const stop = $('#now button'); stop.hidden = false; stop.onclick = () => { run.stopped = true; stop.hidden = true; say('Stopping after this part.'); }; let lock = null; const awake = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch { /* fine without */ } }, off = () => { if (document.hidden) run.away++; else awake(); }; await awake(); document.addEventListener('visibilitychange', off); const t0 = performance.now();
    part.textContent = 'Getting ready'; say(''); line.style.cssText = 'transition: none; transform: scaleX(0)'; run.device = await device(); post.quiet(); const f = new Frames(); await rest(1200); beat = f.stop().ms || 16.7; run.beat = beat; const all = parts.reduce((s, p) => s + p[2], 0); let done = 0;
    for (const [k, name, secs, words, go] of parts) {
        while (document.hidden) await rest(200); if (run.stopped) break; part.textContent = `${run.parts.length + 1} of ${parts.length} · ${name}`; say(words); meter.until(all - done, secs); done += secs; run.now = k; line.style.cssText = `transition: transform ${secs}s linear; transform: scaleX(${done / all})`; let r; const b = win?.busy, h = hides;
        try { r = await go(); } catch (e) { r = { failed: String(e?.message || e).slice(0, 160) }; } if (num(win?.busy)) r.busy = Math.round(win.busy - (['load', 'again', 'traced'].includes(k) ? 0 : b || 0)); if (hides !== h) r.away = hides - h; run.parts.push({ k, ...r }); if (SAVE.includes(k) && k !== parts.at(-1)[0] /* that one could arrive after the last word */) post.quiet();
    }
    delete run.now; run.secs = round((performance.now() - t0) / 1000); document.removeEventListener('visibilitychange', off); lock?.release().catch(() => {}); site.src = 'about:blank'; win = null; site.hidden = $('#shield').hidden = $('#now').hidden = $('#plate').hidden = true; meter.stop(); tell(); send();
}

/** In plain words. A screen that shows few pictures a second is not the site's doing, so its own pace counts. */
function judge(p) {
    if (p.none) return ['', p.k === 'walk' ? 'No walk here' : 'Left out']; if (p.failed || p.late) return ['poor', 'Did not finish']; if (p.stuck) return ['poor', 'Got stuck']; if (['unpack', 'net', 'both', 'denoise'].includes(p.k)) return ['', 'Measured']; if (p.k === 'load' || p.k === 'again') return p.all < 6000 ? ['good', 'Quick'] : p.all < 15000 ? ['fair', 'A bit slow'] : ['poor', 'Slow'];
    if (p.wait > 5000) return ['poor', 'Kept waiting']; return p.ms <= Math.max(18.5, beat * 1.2) && p.p95 <= Math.max(34, beat * 2.2) ? p.worst > 250 || p.wait > 1500 ? ['fair', 'Smooth, with a stop'] : ['good', 'Smooth'] : p.ms <= Math.max(34, beat * 1.5) ? ['fair', 'A bit slow'] : ['poor', 'Slow'];
}
const secs = ms => num(ms) ? `${(ms / 1000).toFixed(1)} s` : '?';
function detail(p) {
    if (p.none) return p.why || (p.k === 'walk' ? 'The walk needs an upright phone or a wide window, and motion turned on.' : ''); if (p.failed) return p.failed; if (p.late && !p.ms) return 'It took too long to open.'; if (p.k === 'net') return `${p.mbps} megabits a second, ${p.ping} ms there and back.`; if (p.k === 'load' || p.k === 'again') return `First picture after ${secs(p.picture)}, moving after ${secs(p.live)}, every sign lit after ${secs(p.all)}. ${p.mb >= .5 ? `${p.mb.toFixed(1)} MB loaded.` : 'Most of it was here already from an earlier visit.'}`;
    if (p.k === 'both') return `${[['WebGPU', p.webgpu], ['WebGL', p.webgl]].map(([n, w]) => `${n}: ${w.available === false ? `not available (${w.why})` : `${count(w.rays)} rays a second`}`).join('; ')}.`;
    if (p.k === 'denoise') return `${p.size.join(' × ')} with ${p.samples} ${p.samples === 1 ? 'sample' : 'samples'} a point after ${secs(p.trace)}, denoised in ${secs(p.guide + p.net)}.`;
    if (p.sizes) return `${p.sizes.map(z => `${z.w} pixels wide: ${Math.round(z.open + (z.up || 0))} ms`).join('; ')}.`;
    const o = [`${Math.round(1000 / p.ms)} frames a second, longest pause ${(p.worst / 1000).toFixed(2)} s`]; if (p.k === 'walk') o.push(p.wait > 300 ? `stood waiting for pictures for ${secs(p.wait)}` : 'never waited for pictures'); if (p.out) o.push(`${secs(p.open)} on the way in, ${secs(p.out)} on the way out${p.wait > 300 ? `, ${secs(p.wait)} of it waiting for pictures` : ''}`); if (p.there) o.push(`${secs(p.there)} to turn, ${secs(p.back)} to turn back`); if (p.each) o.push(`${secs(p.each)} for each picture`); if (p.k === 'sound') o.push(p.state === 'running' ? 'playing' : 'the browser kept it silent'); if (p.passes) o.push(`${p.passes.toLocaleString('en')} passes over ten views, each clear after about ${p.clean ?? '?'} s${p.rays && p.first ? `, ${p.rays < p.first * .95 ? `${Math.round((1 - p.rays / p.first) * 100)} % slower at the end` : 'as fast at the end as at the start'}` : ''}`); if (p.rays) o.push(`${count(p.rays)} rays a second${p.engine ? ` with ${p.engine === 'webgpu' ? 'WebGPU' : 'WebGL'}` : ''}`); if (p.rows) o.push(`${count(p.rows)} rows a second`); return `${o.join('; ')}.`;
}
function tell() {
    const j = run.parts.map(judge), bad = j.filter(q => q[0] === 'poor').length, fair = j.filter(q => q[0] === 'fair').length, h = $('#end h1'); $('#end').hidden = $('#byhand').hidden = false; h.textContent = bad > 2 ? 'The street is slow here' : bad + fair > 1 ? 'Mostly smooth, with some slow parts' : 'The street runs smoothly here'; h.focus(); scrollTo(0, 0);
    $('#sum').textContent = `${run.stopped ? 'You stopped the test early. ' : ''}${run.away ? 'The test waited while the page was in the background. ' : ''}Your screen shows ${Math.round(1000 / beat)} frames a second. Drawn by: ${/, or similar$/.test(CHIP) ? `${chip} or similar (your browser keeps the exact model to itself)` : chip}.`; $('#end dl').replaceChildren(...run.parts.map((p, i) => { const d = document.createElement('div'); d.innerHTML = '<dt><span></span><b></b></dt><dd></dd>'; d.querySelector('span').textContent = parts[i][1]; Object.assign(d.querySelector('b'), { textContent: j[i][1], className: j[i][0] }); d.lastChild.textContent = `${detail(p)}${p.away ? ' The page was in the background for part of this, so these numbers may be off.' : ''}`; return d; }));
}
async function send() {
    const s = $('#sent'), b = $('#resend'); b.hidden = true; s.textContent = 'Sending the result.'; window.sent = null;
    try { await post(); s.textContent = `Sent, thank you. This test is number ${run.id}.`; window.sent = run.id; } catch (e) { console.warn('Not sent.', e); s.textContent = 'The result could not be sent.'; b.hidden = false; }
}

// what no script can see: the real keyboard, the real turn, and a person's eyes and ears
const touch = matchMedia('(pointer: coarse)').matches, step = $('#step'), choice = (say, names) => new Promise(ok => { step.hidden = false; step.firstElementChild.textContent = say; step.lastElementChild.replaceChildren(...names.map(n => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { step.lastElementChild.replaceChildren(); ok(n.toLowerCase()); }; return b; })); });
async function byHand() {
    const h = run.hand = {}; $('#end').hidden = true;
    if (touch) {
        site.hidden = false; choice('Opening the street.', []); await visit('index.html'); await until(() => win.marks?.all && win.way?.ready, 30); let turns = 0, last = innerWidth > innerHeight; const turned = () => { const n = innerWidth > innerHeight; if (n !== last && Math.abs(innerWidth - innerHeight) > 60) { turns++; last = n; } }; addEventListener('resize', turned);
        h.turn = await choice('Turn the phone sideways, wait a moment, then turn it back. Did the street fill the screen both times? If your phone stays upright, tap Skip.', ['Yes', 'No', 'Skip']); removeEventListener('resize', turned); h.turns = turns;
        choice('Opening the post office.', []); win.location.hash = 'post'; await until(() => win.room?.k === 'post', 30); let up = 0, open = false; const v = window.visualViewport, full = v?.height ?? 0, keys = () => { const now = v.height < full * .8; if (now && !open) up++; open = now; }; v?.addEventListener('resize', keys);
        h.keys = await choice('Tap the letter and type a few words. Close the keyboard, then tap the letter again. Did the keyboard come back at the first tap?', ['Yes', 'No', 'Skip']); v?.removeEventListener('resize', keys); h.up = up; h.typed = win.document.querySelector('.post-text')?.value.length; win.document.activeElement?.blur(); step.hidden = true; site.src = 'about:blank'; win = null; site.hidden = true;
    }
    $('#hand').hidden = false; $('#hand h1').focus(); scrollTo(0, 0);
}
$('#hand form').onsubmit = async e => { e.preventDefault(); Object.assign(run.hand, Object.fromEntries([...new FormData(e.target)].filter(([, v]) => v))); $('#hand').hidden = true; $('#end').hidden = false; $('#byhand').hidden = true; scrollTo(0, 0); await send(); $('#sent').scrollIntoView({ block: 'center' }); }; $('#more').onclick = byHand;
$('#chip').textContent = `Your browser draws with: ${chip}.`; $('#small').hidden = !small;
window.speed = { get run() { return run; } }; $('#go').onclick = $('#again').onclick = test; $('#resend').onclick = send;
