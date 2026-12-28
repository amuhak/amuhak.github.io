import './fonts/fonts.css';
import './home.css';
import { SHOPS, LINKS } from './shops/list.js';
import { Street, topOf } from './street/street.js';
import { Room } from './street/room.js';
import arcade from './art/rooms/arcade.json';
import workshop from './art/rooms/workshop.json';
import station from './art/rooms/station.json';
import jobs from './art/rooms/jobs.json';
import school from './art/rooms/school.json';
import post from './art/rooms/post.json';
import land from './art/street/land.json';
import mid from './art/street/mid.json';
import port from './art/street/port.json';
import toneUrl from './art/tone.bin';

const ROOMS = { arcade, workshop, station, jobs, school, post };
const files = require.context('./art/street', true, /\.(avif|webp)$/), roomFiles = require.context('./art/rooms', true, /\.(avif|webp)$/), $ = q => document.querySelector(q), ALL = { ...SHOPS, ...LINKS }, SIX = Object.keys(SHOPS), SMALL = Object.keys(LINKS);
addEventListener('pointerdown', e => { finger = e.pointerType === 'touch'; document.body.classList.remove('keys'); if (!e.target.closest?.('#signs a')) { armed = null; $('#caption').classList.remove('on'); } }, true);
const still = $('#still img'), canvas = $('#live'), signs = $('#signs'), caption = $('#caption'), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, net = navigator.connection || {};
let finger = false, armed = null, gone = false, room = null, going = 0, type = null, street, view, meta, lit = new Set(), born = performance.now(); const marks = window.marks = {}, mark = k => { marks[k] ??= Math.round(performance.now()); };

const pictured = () => { $('#still').classList.add('in'); document.body.classList.add('pictured'); mark('picture'); };
if (still.complete && still.naturalWidth) pictured(); else { still.addEventListener('load', pictured, { once: true }); }

for (const [k, s] of Object.entries(ALL)) {      // real links, laid over the signs; they work without the canvas
    const a = document.createElement('a'); a.href = ROOMS[k] ? `#${k}` : s.href || `projects.html#${k}`; a.dataset.k = k; a.innerHTML = '<span></span>'; a.firstChild.textContent = `${s.name}: ${s.line}`; signs.append(a);
    const show = on => { caption.classList.toggle('on', on); if (on) { caption.innerHTML = '<b></b><i style="font-style:normal"></i>'; caption.children[0].textContent = s.name; caption.children[1].textContent = s.line; beside(a); } glow(k, on); };
    a.onpointerenter = () => show(true); a.onpointerleave = () => show(false); a.onfocus = () => { if (document.body.classList.contains('keys')) show(true); }; a.onblur = () => show(false);
    if (ROOMS[k]) a.addEventListener('pointerenter', () => { if (street) roomArt(k).catch(() => {}); }, { once: true });
    // still loading: the address changes now and start() walks in. A finger cannot hover: the first tap on a sign that leaves the site says what it is, the second one goes there
    a.onclick = e => { if (ROOMS[k]) { onFoot = true; if (gone) { e.preventDefault(); location.href = `projects.html#${k}`; } else if (!street) show(true); return; } if (finger && armed !== k) { e.preventDefault(); armed = k; show(true); const i = document.createElement('small'); i.textContent = `Tap again for ${a.host === location.host ? 'the projects page' : a.host}`; caption.append(i); beside(a); } };
    a.addEventListener('blur', () => { if (armed === k) armed = null; });
}
/** The caption stands under its sign, or above it where the bar is in the way. */
function beside(a) { const r = a.getBoundingClientRect(), w = caption.offsetWidth / 2 + 12, h = caption.offsetHeight, y = r.bottom + h > innerHeight - bar.offsetHeight - 8 ? Math.max(8, r.top - h) : r.bottom; Object.assign(caption.style, { left: `${Math.max(w, Math.min(innerWidth - w, (r.left + r.right) / 2))}px`, top: `${y}px` }); }
const city = () => .24 + .76 * Math.pow(lit.size / 6, 1.3), base = k => !SHOPS[k] ? city() : lit.has(k) ? 1 : .10, level = () => { for (const k of ['city', ...SMALL]) street.set(k, city()); };      // the small signs burn with the street until someone looks at them
function power(k) { if (!street) return; const t = street.t; if (lit.has(k) && !reduced) street.strike(k, base(k), t); else street.set(k, base(k)); level(); }
function glow(k, on) { if (street?.layers[k]) street.set(k, on ? Math.max(SHOPS[k] ? .42 : .75, base(k) * 1.45) : base(k)); }
function place() {
    const w = innerWidth, h = innerHeight; street?.resize(w, h, Math.min(devicePixelRatio || 1, 3), 3840); if (room) { room.opt.bar = bar.offsetHeight; room.resize(); } stroll?.room?.resize(); if (!meta) return;
    const o = 1 / meta.over, A = meta.aspect, a = w / h, sx = Math.min(1, a / A) * o, sy = Math.min(1, A / a) * o, top = street ? street.map[3] : topOf(sy, A); still.style.objectPosition = `50% ${sy < o - .001 ? Math.max(0, (top - (1 - o) / 2) / (o - sy)) * 100 : 50}%`;
    const n = meta.hot.name, t = $('h1'); if (n) Object.assign(t.style, { left: `${((n[0] + n[2]) / 2 - (1 - sx) / 2) / sx * w}px`, top: `${((n[1] + n[3]) / 2 - top) / sy * h}px`, transform: `translate(-50%, -50%) scale(${(n[2] - n[0]) / sx * w / t.offsetWidth})` });      // the loading name sits on the real sign
    for (const e of signs.children) { const r = meta.hot[e.dataset.k]; if (!r) { e.style.display = 'none'; continue; } const p = 10; Object.assign(e.style, { display: '', left: `${(r[0] - (1 - sx) / 2) / sx * w - p}px`, top: `${(r[1] - top) / sy * h - p}px`, width: `${(r[2] - r[0]) / sx * w + 2 * p}px`, height: `${(r[3] - r[1]) / sy * h + 2 * p}px` }); }
}
// a file missing during a deploy may come back as a web page that the browser keeps for a year, so later tries go past the cache
const picture = u => again(async i => { const r = await fetch(u, i ? { cache: 'reload' } : {}); if (!r.ok || !/^image/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); });
/** Try a download up to 5 times. Without a connection it waits for one, says so, and that does not count as a try. */
const waits = new Set();
async function again(f) {
    const me = {}, tell = () => { document.body.classList.toggle('offline', waits.size > 0); };
    try { for (let i = 0; ;) try { return await f(i); } catch (e) {
        if (!navigator.onLine) { waits.add(me); tell(); await new Promise(q => { addEventListener('online', q, { once: true }); setTimeout(q, 15000); }); waits.delete(me); tell(); if (!i) i = 1; continue; }
        if (++i > 4) throw e; await new Promise(q => setTimeout(q, 400 * 2 ** i));
    } } finally { waits.delete(me); tell(); }
}
const fit = m => { const need = Math.min(devicePixelRatio || 1, 3) * Math.max(innerWidth, innerHeight * m.aspect) * m.over; return m.tiers.find(t => t[0] >= need * .94) || m.tiers.at(-1); };

// ---- going into a shop and out again; the address carries it, so Back works
const art = {}, bar = $('#bar'), out = $('#out'), hands = $('#hands'), said = $('#said'), under = $('#under');
const shape = () => innerWidth / innerHeight < .85 ? 'port' : 'land';      // a room has two frames, and changes between them earlier than the street does
const roomArt = (k, v = shape()) => art[k + v] ??= (async () => { const m = ROOMS[k][v], t = fit(m), get = n => roomFiles(`./${k}/${v}-${t[0]}/${n}.${type}`); const got = await again(() => Promise.all([import(`./shops/${k}/index.js`), ...['base', 'live', 'depth'].map(n => fetch(get(n), { priority: 'low' }))])); return { m, t, get, v, mod: got[0] }; })().catch(e => { delete art[k + v]; throw e; });
async function enter(k) {
    const foot = onFoot && k === 'arcade' && way?.ready && way.v === shape(); onFoot = false; const id = ++going, s = street; leave(true); lit.add(k); power(k); document.body.classList.add('inside'); caption.classList.remove('on'); document.title = `${SHOPS[k].name} · Amulya Jain`;
    const h = meta.hot[k], at = [(h[0] + h[2]) / 2, view === 'port' ? (h[1] + h[3]) / 2 : h[3] + .06], t0 = s.t, stop = new AbortController(); if (foot) { way.begin(beat(), strolled ? 5 : 10); strolled = true; stroll = { way, room: null }; document.body.classList.add('strolling'); } else walk = t => { const x = Math.min(1, (t - t0) / 1.3), e = x * x * (3 - 2 * x); s.zoom = { at, k: 1 + (reduced ? 0 : 1.5 * e) }; s.fade = Math.min(1, (1 - x) * 2.2); };
    try {
        const [{ m, t, get, v, mod }] = await Promise.all([roomArt(k), ...['Oboro', 'Oboro JP', 'Oboro Mono'].map(f => document.fonts.load(`16px "${f}"`, 'A朧').catch(() => {}))]); if (id !== going) return;
        const phone = matchMedia('(pointer: coarse)').matches, ctx = { phone, tall: v === 'port', reduced, sound() {}, say(x) { said.textContent = x; }, visit(u) { open(u, '_blank', 'noopener'); }, signal: stop.signal }, shop = await mod.open(ctx);
        const r = new Room(s, m, t, shop, { reduced, bar: bar.offsetHeight, items: () => [...bar.querySelectorAll('a, button')].filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return { left: r.left / innerWidth, right: r.right / innerWidth, top: r.top / innerHeight, bottom: r.bottom / innerHeight }; }) }); Object.assign(r, { stop, k, v, ctx }); if (foot && stroll) { r.resize(); stroll.room = r; } await r.load(n => picture(get(n))); const left = 1.3 - (s.t - t0); if (foot) { if (stroll) await new Promise(q => { stroll.done = q; }); s.zoom = { at, k: 2.5 }; s.fade = 0; } else if (left > 0) await new Promise(q => setTimeout(q, left * 1000));
        if (id !== going || street !== s) { stop.abort(); r.free(); return; } room = window.room = r; walk = null; if (shop.controls) hands.append(shop.controls); under.replaceChildren(...Object.values(shop.canvas)); out.focus({ preventScroll: true }); mark('room');
    } catch (e) { stop.abort(); if (id !== going) return; console.warn('This shop could not open.', e); history.replaceState(null, '', location.pathname + location.search); leave(); location.href = `projects.html#${k}`; }
}
let walk = null, back = null;
// the way into the arcade and out of it is on foot, once the walk's pictures are here: slowly the first time, then quicker
const beats = [], beat = () => [...beats].sort((a, b) => a - b)[beats.length >> 1], shut = r => { r.stop.abort(); r.free(); }; let way = null, stroll = null, strolled = false, onFoot = false;
async function pave() {
    const v = view === 'port' && shape() === 'port' ? 'port' : view === 'land' && shape() === 'land' && !matchMedia('(pointer: coarse)').matches ? 'land' : null, s = street; if (way && way.v !== v && !stroll) { way.free(); way = null; }
    if (!v || way || !s || reduced || type !== 'avif' || net.saveData || /2g|3g/.test(net.effectiveType || '')) return; way = { v, free() { this.dead = true; } }; const me = way;
    try { const { walkway } = await import('./walkway.js'), w = await walkway(s, v, { reduced, phone: matchMedia('(pointer: coarse)').matches }, u => again(async i => { const r = await fetch(u, { priority: 'low', ...(i ? { cache: 'reload' } : {}) }); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); return r; })); if (!w) { if (way === me) way = null; return; } if (me.dead || street !== s) return w.free(); way = window.way = w; } catch (e) { console.warn('No walk this time.', e); if (way === me) way = null; }
}
const xray = $('#xray'), hold = on => { if (stroll) stroll.way.held = on; xray.setAttribute('aria-pressed', !!(on && stroll)); };
xray.addEventListener('pointerdown', e => { xray.setPointerCapture(e.pointerId); hold(true); }); for (const n of ['pointerup', 'pointercancel', 'blur']) xray.addEventListener(n, () => hold(false)); xray.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (stroll && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'x' || e.target === xray && (e.key === ' ' || e.key === 'Enter'))) hold(true); }); addEventListener('keyup', e => { if (stroll && (e.key.toLowerCase() === 'x' || e.target === xray)) hold(false); }); addEventListener('blur', () => hold(false));
$('#skip').onclick = () => { if (stroll) stroll.way.skip = true; };
function leave(quiet) {
    if (stroll?.home && !quiet) { stroll.way.skip = true; return; }      // already on the way out
    if (stroll) { street.fade = 0; if (stroll.home) shut(stroll.room); stroll.done?.(); stroll = null; } document.body.classList.remove('strolling', 'homeward'); hold(false);
    if (room && !quiet && room.k === 'arcade' && way?.ready && way.v === room.v && way.v === shape()) {
        going++; way.begin(beat(), 5, true); stroll = { way, room, home: true, done: () => { document.body.classList.remove('inside', 'homeward'); back?.focus({ preventScroll: true }); back = null; } }; room = window.room = null; hands.replaceChildren(); under.replaceChildren(); document.title = 'Amulya Jain'; said.textContent = ''; canvas.style.cursor = ''; document.body.classList.add('strolling', 'homeward'); $('#skip').focus({ preventScroll: true }); return;
    }
    if (room) { room.stop.abort(); room.free(); room = null; } hands.replaceChildren(); under.replaceChildren(); if (quiet) return; going++; const s = street, t0 = s.t, z = s.zoom, f = s.fade; document.title = 'Amulya Jain'; said.textContent = '';
    walk = t => { const x = Math.min(1, (t - t0) / 1.1), e = 1 - (1 - x) ** 3; if (z) s.zoom = { at: z.at, k: 1 + (z.k - 1) * (1 - e) }; s.fade = Math.min(1, Math.max(f, 0) + x * 1.8); if (x === 1) { s.zoom = null; walk = null; document.body.classList.remove('inside'); back?.focus({ preventScroll: true }); back = null; } };
}
function go() { const k = location.hash.slice(1); if (!street) return; if (ROOMS[k]) enter(k); else if (document.body.classList.contains('inside')) { const from = document.title; leave(); back = [...signs.children].find(a => from.startsWith(ALL[a.dataset.k].name)) || back; } }
addEventListener('hashchange', go);
// "Back to the street" undoes the step that led in, so the browser's own Back is never sent in again
let came = false; addEventListener('hashchange', e => { came = !new URL(e.oldURL).hash && !!location.hash; }, true);
out.onclick = e => { e.preventDefault(); if (came) history.back(); else { history.replaceState(null, '', location.pathname + location.search); go(); } };
addEventListener('keydown', e => { if (!document.body.classList.contains('inside')) return; if (e.key === 'Escape') { out.click(); return; } if (e.target.closest?.('input, textarea, button, a') && !(e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key === ' ' || e.target.matches('input, textarea'))) return; if (room?.shop.key?.(e)) { room.hold(); e.preventDefault(); if (document.activeElement === out) out.blur(); } });      // or the next Enter would follow the link and leave
hands.addEventListener('input', () => room?.hold());
let grip = null; const spot = e => [e.clientX / innerWidth, e.clientY / innerHeight];
// a finger on the walk turns the head
let turnFrom = null; canvas.addEventListener('pointerdown', e => { if (stroll && e.pointerType === 'touch') turnFrom = spot(e); }); addEventListener('pointermove', e => { if (stroll && turnFrom && e.pointerType === 'touch') { const p = spot(e); stroll.way.aim = [(turnFrom[0] - p[0]) * 3, (p[1] - turnFrom[1]) * 3]; } }, { passive: true }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { turnFrom = null; if (way) way.aim = null; });
canvas.addEventListener('pointerdown', e => { const q = room?.at(...spot(e)); if (!q) return; grip = [q[0], e.pointerId]; room.hold(Infinity); canvas.setPointerCapture(e.pointerId); room.shop.pointer?.(q[0], 'down', q[1], q[2]); });
// the browser takes the focus back at the end of a tap on a picture, and the phone's keyboard would go with it
canvas.addEventListener('mousedown', e => { const q = document.activeElement?.matches('textarea, input') && room?.at(...spot(e)); if (q && room.shop.cursor?.(...q)) e.preventDefault(); });
canvas.addEventListener('pointermove', e => { if (!room) return; if (grip) { if (grip[1] === e.pointerId) room.shop.pointer?.(...((q) => [q[0], 'move', q[1], q[2]])(room.on(grip[0], ...spot(e)))); return; } const q = room.at(...spot(e)); canvas.style.cursor = (q && room.shop.cursor?.(...q)) || ''; if (q && e.pointerType === 'mouse') room.shop.pointer?.(q[0], 'move', q[1], q[2]); });
for (const type of ['up', 'cancel']) canvas.addEventListener('pointer' + type, e => { if (!grip || grip[1] !== e.pointerId) return; if (room) { room.hold(); const q = room.on(grip[0], ...spot(e)); room.shop.pointer?.(q[0], type, q[1], q[2]); } grip = null; });

// focus always moves for screen readers; the ring shows only to people using a keyboard
addEventListener('keydown', () => document.body.classList.add('keys'), true); 

// ---- full screen: phones only, only when asked, and not when opened from the home screen (already without bars)
const full = $('#full');
if (document.fullscreenEnabled && matchMedia('(pointer: coarse)').matches && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
    full.hidden = false; full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
    document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; full.setAttribute('aria-pressed', on); full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); });
}

// ---- the window changed shape (a turned phone, a resized window): take the other frame of the street, or a sharper one
const wanted = () => { const a = innerWidth / innerHeight; return a <= 1.02 ? 'port' : a < 1.5 ? 'mid' : 'land'; }, FRAMES = { port, mid, land }; let ready = false, turning = 0, timer = 0, wide = innerWidth, plain = false;
async function turn() {
    if (plain) return litUp(); const s = street, inside = document.body.classList.contains('inside'), typing = document.activeElement?.matches('input, textarea') && innerWidth === wide; if (!s || !ready || typing) return;      // a phone's keyboard also shrinks the window
    const v = wanted(), rv = shape(), m = FRAMES[v]; let t = fit(m); if (v === view && t[0] <= s.tier[0]) { if (!room || room.v === rv) return; t = m.tiers.find(q => q[0] === s.tier[0]); } if (walk || (inside && !room)) { timer = setTimeout(turn, 300); return; }
    const id = ++turning, old = room, get = n => picture(files(`./${v}-${t[0]}/${n}.${type}`)), names = ['depth', 'signs', 'name', 'city', ...SMALL, ...SIX]; wide = innerWidth; if (v !== view && !old) canvas.classList.remove('on');
    try {
        const other = old && old.v !== rv && 'tall' in old.shop;      // this shop draws its boards differently for a tall screen: open it again
        const [A, B] = await Promise.all([Promise.all(names.map(get)), old && roomArt(old.k, rv).then(async a => ({ ...a, img: Object.fromEntries(await Promise.all(['base', 'live', 'depth'].map(async n => [n, await picture(a.get(n))]))) }))]);
        if (id !== turning || street !== s || room !== old || walk) { [...A, ...Object.values(B?.img || {})].forEach(i => i.close()); if (id === turning) timer = setTimeout(turn, 300); return; }
        view = v; meta = m; s.wear(m, t, Object.fromEntries(names.map((n, i) => [n, A[i]]))); place(); if (s.zoom) { const h = m.hot[old?.k]; if (h) s.zoom.at = [(h[0] + h[2]) / 2, (h[1] + h[3]) / 2]; }
        if (old) {
            const ctx = { ...old.ctx, tall: rv === 'port', keep: old.shop.keep?.() }, shop = other ? await B.mod.open(ctx) : old.shop, r = new Room(s, B.m, B.t, shop, old.opt); Object.assign(r, { k: old.k, v: rv, stop: old.stop, ctx, fade: 1 }); await r.load(n => B.img[n]);
            if (room === old) { room = window.room = r; grip = null; if (other) { hands.replaceChildren(...[shop.controls].filter(Boolean)); under.replaceChildren(...Object.values(shop.canvas)); } old.free(!other); } else r.free(!other);
        }
    } catch (e) { console.warn('Kept the earlier frame.', e); }
    if (street === s) { canvas.classList.add('on'); if (id === turning) { turn(); pave(); } }
}
addEventListener('resize', () => { place(); clearTimeout(timer); timer = setTimeout(turn, 150); });
function litUp() {      // no WebGL: the finished picture with every sign on
    const v = wanted(), u = files(`./${v}-${fit(FRAMES[v])[0]}/lit.${type}`); if (still.dataset.u === u) return; still.dataset.u = u; view = v; meta = FRAMES[v]; place();
    const lit = new Image(); lit.onload = () => { still.parentNode.querySelectorAll('source').forEach(s => s.remove()); still.src = u; }; lit.src = u;
}

/** There will be no live street here: a shop's address leads to the projects page instead. */
function none() { gone = true; const k = location.hash.slice(1); if (ROOMS[k]) location.replace(`projects.html#${k}`); }
async function start() {
    view = wanted(); meta = FRAMES[view]; place(); if (!still.complete) await new Promise(r => { still.addEventListener('load', r, { once: true }); still.addEventListener('error', r, { once: true }); });
    if (net.saveData && !/[?&]full/.test(location.search)) return none();
    type = /\.webp(\?|$)/.test(still.currentSrc) ? 'webp' : /\.avif/.test(still.currentSrc) ? 'avif' : null; if (!type) return none();
    const tier = fit(meta), load = n => picture(files(`./${view}-${tier[0]}/${n}.${type}`));
    const tone = await again(async i => { const r = await fetch(toneUrl, i ? { cache: 'reload' } : {}); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} tone`); return new Uint8Array(await r.arrayBuffer()); }); let s;
    s = new Street(canvas, meta, tier, load, tone, { reduced }); await Promise.all(['depth', 'signs', 'name', 'city', ...SMALL].map(n => s.add(n))); mark('live'); street = s; window.street = s; s.set('name', 1, true); for (const k of ['city', ...SMALL]) s.set(k, city(), true); place();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.classList.remove('on'); room = null; stroll = null; way = null; street = null; gone = true; document.body.classList.remove('inside'); });
    let last = performance.now(), shown = false; const loop = n => { if (street !== s) return; requestAnimationFrame(loop); if (document.hidden) { last = n; return; } const dt = Math.min(.1, (n - last) / 1000); last = n; if (stroll) { if (stroll.way.frame(n / 1000, dt, stroll.room)) { const { done, home, room: r } = stroll; stroll = null; document.body.classList.remove('strolling'); hold(false); if (home) shut(r); done?.(); } } else if (room) room.frame(n / 1000, dt); else { walk?.(s.t ?? n / 1000); s.frame(n / 1000, dt); beats.push(dt * 1000); if (beats.length > 60) beats.shift(); } if (!shown) { shown = true; canvas.classList.add('on'); } }; requestAnimationFrame(loop);
    let px = 0, py = 0; addEventListener('pointermove', e => { const x = e.clientX / innerWidth, y = e.clientY / innerHeight; if (e.pointerType === 'mouse') s.mouse = [x * 2 - 1, 1 - y * 2]; if (!room && Math.hypot(e.clientX - px, e.clientY - py) > 34 && (stroll?.way || s).ripple(x, y, .28)) { px = e.clientX; py = e.clientY; } }, { passive: true });
    addEventListener('pointerdown', e => room || (stroll?.way || s).ripple(e.clientX / innerWidth, e.clientY / innerHeight, .8), { passive: true });
    for (const k of SIX) { await s.add(k); s.level[k] = 0; reduced ? s.set(k, base(k)) : s.strike(k, base(k), s.t); mark(k); }
    mark('all'); ready = true; await turn(); setTimeout(pave, 400); if (!document.body.classList.contains('inside')) go();
}
document.fonts.ready.then(place);
start().catch(e => { console.warn('Live street unavailable, showing the picture.', e); canvas.classList.remove('on'); if (type && meta) { plain = true; litUp(); } none(); });
