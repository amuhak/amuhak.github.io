// The speed test: walks the real pages in a frame, one part after the other, and measures how they run on this device. Reached only by its address; the pages know nothing of it.
import './fonts/fonts.css';
import './speed.css';
import p1280 from './art/speed/1280.avif';
import p2560 from './art/speed/2560.avif';
import p3840 from './art/speed/3840.avif';
const BOX = 'https://oboro-speed.amuly-jain.workers.dev/run', $ = q => document.querySelector(q), site = $('#site'), rest = ms => new Promise(q => setTimeout(q, ms)), round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d, num = v => Number.isFinite(v);
const count = n => n >= 1e9 ? `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} billion` : `${Math.round(n / 1e6)} million`;
let run, win = null, seen = null, beat = 16.7;

/** Every frame of this window, which draws in step with the page inside it. */
class Frames {
    constructor() { this.ms = []; this.bad = []; this.t0 = performance.now(); let last = 0; const f = t => { if (this.over) return; if (last) { const d = t - last; this.ms.push(d); this.each?.(d); if (d > 50) this.bad.push([Math.round(t - this.t0), Math.round(d)]); } last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }
    stop() { if (this.over) return this.over; const s = [...this.ms].sort((a, b) => a - b), at = q => round(s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0); return this.over = { n: s.length, ms: at(.5), p95: at(.95), worst: at(1), long: this.bad.length, bad: this.bad.sort((a, b) => b[1] - a[1]).slice(0, 6), secs: round((performance.now() - this.t0) / 1000) }; }
}
/** Wait for something, but not forever; what it was worth, or null. */
async function until(f, secs = 20) { const t = performance.now(); for (;;) { let v = null; try { v = f(); } catch { /* the page is still changing */ } if (v) return v; if (performance.now() - t > secs * 1000) return null; await rest(20); } }
/** Open one of the site's pages in the frame, and listen for its complaints from the first moment. */
async function visit(url) {
    const old = win?.document; site.src = url; const name = url.split(/[?#]/)[0];
    await until(() => { const w = site.contentWindow; if (w.document === old || !w.location.pathname.endsWith(name) && !w.location.pathname.endsWith(name.replace('.html', ''))) return null; win = w; return w.document.documentElement; }, 30); if (seen === win.document) return; seen = win.document;
    const w = win, note = (...a) => { if (run.errors.length < 12) run.errors.push(a.map(x => x?.message || String(x)).join(' ').replace(/https?:\/\/[^\s/]+/g, '').slice(0, 200)); }; w.performance.setResourceTimingBufferSize?.(3000); w.addEventListener('error', e => note(e.message || `missing ${e.target?.src || ''}`), true); w.addEventListener('unhandledrejection', e => note(e.reason)); for (const k of ['warn', 'error']) { const real = w.console[k]; w.console[k] = (...a) => { note(...a); real.apply(w.console, a); }; }
    w.rows = new Map(); if (w.Worker) w.Worker = class extends w.Worker { constructor(...a) { super(...a); this.addEventListener('message', ({ data: d }) => { if (num(d?.rows) && num(d.ms)) w.rows.set(this, [d.rows, d.ms]); }); } };      // what the bank's counters report
    try { w.busy = 0; new w.PerformanceObserver(l => { for (const e of l.getEntries()) w.busy += e.duration; }).observe({ type: 'longtask', buffered: true }); } catch { w.busy = null; }
}
const bytes = () => { const o = { mb: 0, cached: 0, files: 0 }; for (const e of win.performance.getEntriesByType('resource')) { o.files++; if (e.transferSize) o.mb += e.transferSize; else o.cached += e.encodedBodySize || 0; } return { files: o.files, mb: round(o.mb / 1e6, 2), cached: round(o.cached / 1e6, 2) }; };
const inside = async (k, secs = 30) => { const t = performance.now(); win.location.hash = k; const ok = await until(() => win.room?.k === k, secs); return ok ? { open: Math.round(performance.now() - t) } : { late: true }; };

const PARTS = [
    ['load', 'Loading the street', 9, async () => {
        const f = new Frames(); await visit(`index.html${location.search}`); const m = () => win.marks || {}, all = await until(() => m().all, 60), b = bytes(); return { ...f.stop(), picture: m().picture, live: m().live, all: m().all, late: !all, ...b };
    }],
    ['street', 'The street, standing still', 4, async () => { const f = new Frames(); await rest(4000); return f.stop(); }],
    ['walk', 'Walking down the street', 20, async () => {
        const t = performance.now(), way = await until(() => win.way?.ready && win.way, win.way || win.matchMedia('(pointer: coarse)').matches === false || innerHeight > innerWidth ? 20 : 3), ready = Math.round(performance.now() - t); if (!way) return { none: true };
        const wheel = () => win.dispatchEvent(new win.WheelEvent('wheel', { deltaY: 100, bubbles: true })), len = way.tour?.trip?.len ?? 0, f = new Frames(), s0 = performance.now(); let wait = 0, slow = 0, s = way.s, lead = 1.5, still = 0, far = 0; wheel();
        f.each = ms => {      // about six metres a second; anything slower is waiting for pictures
            const d = Math.abs(way.s - s); s = way.s; far = Math.max(far, s); if (performance.now() - s0 < 1200) return; if (d < ms * .0015) { wait += ms; still += ms; } else still = 0; if (way.rate < .5) slow += ms; if (still > 1200) { lead = Math.min(6, lead * 1.3); wheel(); still = 0; } if (num(way.want)) way.want = Math.min(len, s + lead);
        };
        await until(() => len && far > len - 2, 22); const m = f.stop(); return { ...m, ready, len: round(len), far: round(far), wait: Math.round(wait), slow: Math.round(slow), ...bytes() };
    }],
    ['arcade', 'Inside the arcade', 11, async () => { const o = await inside('arcade'); if (o.late) return o; await rest(400); const f = new Frames(); await rest(4000); return { ...f.stop(), ...o }; }],
    ['kasumi', 'Kasumi Optics', 9, async () => { const o = await inside('raytracing'); if (o.late) return o; await rest(1000); const f = new Frames(); await rest(5000); const s = win.room?.shop.state?.(); return { ...f.stop(), ...o, rays: s ? Math.round(s.rate) : null, n: s?.n, size: s ? [s.w, s.h] : null }; }],
    ['bank', 'Billion Rows Bank', 9, async () => {
        const o = await inside('onebrc'); if (o.late) return o; const b = await until(() => { const b = win.document.querySelector('.onebrc-controls button'); return b && !b.disabled && b; }, 15); if (!b) return { ...o, late: true }; win.rows.clear(); const f = new Frames(); b.click(); await rest(4500); let rate = 0; for (const [n, ms] of win.rows.values()) rate += n / ms * 1000; return { ...f.stop(), ...o, rows: Math.round(rate), workers: win.rows.size };
    }],
    ['traced', 'The street, traced live', 24, async () => {
        const t = performance.now(); await visit('traced.html'); const words = () => win.document.querySelector('#wait').textContent, ok = await until(() => win.live?.born || /cannot|did not|gave up/.test(words()), 60); if (!win.live?.born) return { none: true, late: !ok, why: words().slice(0, 80) }; const open = Math.round(performance.now() - t), b = bytes(), f = new Frames(); await until(() => win.live.test || win.live.rate, 25); const m = f.stop(); await until(() => win.live.rate, 10); return { ...m, open, ...b, rays: Math.round(win.live.rate), size: [win.live.T?.w, win.live.T?.h] };
    }],
    ['unpack', 'Unpacking pictures', 7, async () => {      // how large the walk's pictures may be: what one of each size costs to decode and to hand to the graphics chip
        site.src = 'about:blank'; win = null; const files = await Promise.all([p1280, p2560, p3840].map(async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} picture`); return r.blob(); })), gl = document.createElement('canvas').getContext('webgl2'), open = b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), mid = a => round(a.sort((x, y) => x - y)[a.length >> 1]), sizes = []; await rest(600);
        const f = gl?.createFramebuffer(), px = new Uint8Array(4), up = b => { const t = performance.now(), x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ms = performance.now() - t; gl.deleteTexture(x); return ms; };
        for (const [i, b] of files.entries()) { const open5 = [], up5 = []; let w = 0; for (let n = 0; n < 5; n++) { const t = performance.now(), m = await open(b); open5.push(performance.now() - t); w = m.width; if (gl) up5.push(up(m)); m.close(); await rest(30); } await rest(200); const fr = new Frames(); await rest(120); for (let n = 0; n < 3; n++) { const m = await open(b); if (gl) up(m); m.close(); } await rest(120); sizes.push({ w, kb: Math.round(b.size / 1000), open: mid(open5), up: gl ? mid(up5) : null, gap: fr.stop().worst }); }
        gl?.getExtension('WEBGL_lose_context')?.loseContext(); return { sizes };
    }],
];

async function device() {
    const n = navigator, c = n.connection, o = { ua: n.userAgent, cores: n.hardwareConcurrency, memory: n.deviceMemory, screen: [screen.width, screen.height], view: [innerWidth, innerHeight], ratio: round(devicePixelRatio, 2), touch: matchMedia('(pointer: coarse)').matches, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, net: c ? { type: c.type, kind: c.effectiveType, mbps: c.downlink, rtt: c.rtt, saver: c.saveData } : null };
    try { const h = await n.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']); o.model = h.model || h.platform; o.system = `${h.platform} ${h.platformVersion}`; o.browser = h.fullVersionList?.filter(b => !/not.?a.?brand/i.test(b.brand)).map(b => `${b.brand} ${b.version.split('.')[0]}`).join(', '); } catch { /* not every browser says */ }
    try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); o.gpu = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)).slice(0, 160); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { o.gpu = null; } return o;
}
const only = new URLSearchParams(location.search).get('only')?.split(','), parts = PARTS.filter(p => !only || only.includes(p[0]));      // ?only=load,walk for a shorter test
const id = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

async function test() {
    run = { id: id(), v: 1, build: __BUILD__, walk: new URLSearchParams(location.search).get('walk') || undefined, parts: [], errors: [], away: 0 }; $('#start').hidden = $('#end').hidden = true; site.hidden = $('#shield').hidden = $('#now').hidden = false; const [words, line] = $('#now').children;
    let lock = null; const awake = async () => { try { lock = await navigator.wakeLock.request('screen'); } catch { /* fine without */ } }, off = () => { if (document.hidden) run.away++; else awake(); }; await awake(); document.addEventListener('visibilitychange', off); const t0 = performance.now();
    words.textContent = 'Getting ready'; line.style.cssText = 'transition: none; transform: scaleX(0)'; run.device = await device(); const f = new Frames(); await rest(1200); beat = f.stop().ms || 16.7; run.beat = beat; const all = parts.reduce((s, p) => s + p[2], 0); let done = 0;
    for (const [k, name, secs, go] of parts) {
        words.textContent = `${run.parts.length + 1} of ${parts.length}: ${name}`; done += secs; line.style.cssText = `transition: transform ${secs}s linear; transform: scaleX(${done / all})`; let r; const b = win?.busy;
        try { r = await go(); } catch (e) { r = { failed: String(e?.message || e).slice(0, 160) }; } if (num(win?.busy)) r.busy = Math.round(win.busy - (k === 'load' || k === 'traced' ? 0 : b || 0)); run.parts.push({ k, ...r });
    }
    run.secs = round((performance.now() - t0) / 1000); document.removeEventListener('visibilitychange', off); lock?.release().catch(() => {}); site.src = 'about:blank'; win = null; site.hidden = $('#shield').hidden = $('#now').hidden = true; tell(); send();
}

/** In plain words. A screen that shows few pictures a second is not the site's doing, so its own pace counts. */
function judge(p) {
    if (p.none) return ['', p.k === 'walk' ? 'No walk here' : 'Not possible here']; if (p.failed || p.late) return ['poor', 'Did not finish']; if (p.k === 'unpack') return ['', 'Measured']; if (p.k === 'load') return p.all < 6000 ? ['good', 'Quick'] : p.all < 15000 ? ['fair', 'A bit slow'] : ['poor', 'Slow'];
    return p.ms <= Math.max(18.5, beat * 1.2) && p.p95 <= Math.max(34, beat * 2.2) ? p.worst > 250 || p.wait > 1500 ? ['fair', 'Smooth, with a stop'] : ['good', 'Smooth'] : p.ms <= Math.max(34, beat * 1.5) ? ['fair', 'A bit slow'] : ['poor', 'Slow'];
}
const secs = ms => num(ms) ? `${(ms / 1000).toFixed(1)} s` : '?';
function detail(p) {
    if (p.none) return p.why || (p.k === 'walk' ? 'The walk needs an upright phone or a wide window, and motion turned on.' : ''); if (p.failed) return p.failed; if (p.late && !p.ms) return 'It took too long to open.'; if (p.k === 'load') return `First picture after ${secs(p.picture)}, moving after ${secs(p.live)}, every sign lit after ${secs(p.all)}. ${p.mb >= .5 ? `${p.mb.toFixed(1)} MB loaded.` : 'Most of it was here already from an earlier visit.'}`;
    if (p.sizes) return `${p.sizes.map(z => `${z.w} pixels wide: ${Math.round(z.open + (z.up || 0))} ms`).join('; ')}.`;
    const o = [`${Math.round(1000 / p.ms)} frames a second, longest pause ${(p.worst / 1000).toFixed(2)} s`]; if (p.k === 'walk') o.push(p.wait > 300 ? `stood waiting for pictures for ${secs(p.wait)}` : 'never waited for pictures'); if (p.rays) o.push(`${count(p.rays)} rays a second`); if (p.rows) o.push(`${count(p.rows)} rows a second`); return `${o.join('; ')}.`;
}
function tell() {
    const j = run.parts.map(judge), bad = j.filter(q => q[0] === 'poor').length, fair = j.filter(q => q[0] === 'fair').length, h = $('#end h1'); $('#end').hidden = false; h.textContent = bad > 2 ? 'The street is slow here' : bad + fair > 1 ? 'Mostly smooth, with some slow parts' : 'The street runs smoothly here'; h.focus(); scrollTo(0, 0);
    $('#sum').textContent = `${run.away ? 'The page was in the background for a while, so please test again. ' : ''}Your screen shows ${Math.round(1000 / beat)} frames a second.`; $('#end dl').replaceChildren(...run.parts.map((p, i) => { const d = document.createElement('div'); d.innerHTML = '<dt><span></span><b></b></dt><dd></dd>'; d.querySelector('span').textContent = parts[i][1]; Object.assign(d.querySelector('b'), { textContent: j[i][1], className: j[i][0] }); d.lastChild.textContent = detail(p); return d; }));
}
async function send() {
    const s = $('#sent'), b = $('#resend'); b.hidden = true; s.textContent = 'Sending the result.'; window.sent = null;
    try { const r = await fetch(BOX, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(run), credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(r.status); s.textContent = `Sent, thank you. This test is number ${run.id}.`; window.sent = run.id; } catch (e) { console.warn('Not sent.', e); s.textContent = 'The result could not be sent.'; b.hidden = false; }
}
window.speed = { get run() { return run; } }; $('#go').onclick = $('#again').onclick = test; $('#resend').onclick = send;
