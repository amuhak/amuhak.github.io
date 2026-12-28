import './fonts/fonts.css';
import './home.css';
import { SHOPS, LINKS } from './shops/list.js';
import { Street } from './street/street.js';
import { Room } from './street/room.js';
import arcade from './art/rooms/arcade.json';
import land from './art/street/land.json';
import port from './art/street/port.json';
import toneUrl from './art/tone.bin';

const ROOMS = { arcade };
const files = require.context('./art/street', true, /\.(avif|webp)$/), roomFiles = require.context('./art/rooms', true, /\.(avif|webp)$/), $ = q => document.querySelector(q), ALL = { ...SHOPS, ...LINKS }, SIX = Object.keys(SHOPS);
const still = $('#still img'), canvas = $('#live'), signs = $('#signs'), caption = $('#caption'), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, net = navigator.connection || {};
let room = null, going = 0, type = null, street, view, meta, lit = new Set(), born = performance.now(); const marks = window.marks = {}, mark = k => { marks[k] ??= Math.round(performance.now()); };

const pictured = () => { $('#still').classList.add('in'); document.body.classList.add('pictured'); mark('picture'); };
if (still.complete && still.naturalWidth) pictured(); else { still.addEventListener('load', pictured, { once: true }); }

for (const [k, s] of Object.entries(ALL)) {      // real links, laid over the signs; they work without the canvas
    const a = document.createElement('a'); a.href = ROOMS[k] ? `#${k}` : s.href || `projects.html#${k}`; a.dataset.k = k; a.innerHTML = '<span></span>'; a.firstChild.textContent = `${s.name}: ${s.line}`; signs.append(a);
    const show = on => { caption.classList.toggle('on', on); if (on) { caption.innerHTML = '<b></b><i style="font-style:normal"></i>'; caption.children[0].textContent = s.name; caption.children[1].textContent = s.line; } glow(k, on); };
    a.onpointerenter = () => show(true); a.onpointerleave = () => show(false); a.onfocus = () => show(true); a.onblur = () => show(false);
    if (ROOMS[k]) a.addEventListener('pointerenter', () => { if (street) roomArt(k).catch(() => {}); }, { once: true });
    a.onclick = e => { if (ROOMS[k] && !street) { e.preventDefault(); location.href = `projects.html#${k}`; } };
}
const base = k => lit.has(k) ? 1 : .07, city = () => .055 + .945 * Math.pow(lit.size / 6, 1.3);
function power(k) { if (!street) return; const t = street.t; if (lit.has(k) && !reduced) street.strike(k, base(k), t); else street.set(k, base(k)); street.set('city', city()); }
function glow(k, on) { if (street?.layers[k]) street.set(k, on ? (lit.has(k) ? 1.45 : .42) : base(k)); }
function place() {
    const w = innerWidth, h = innerHeight; street?.resize(w, h, Math.min(devicePixelRatio || 1, 3), 3840); room?.resize(); if (!meta) return;
    const o = 1 / meta.over, A = meta.aspect, a = w / h, sx = Math.min(1, a / A) * o, sy = Math.min(1, A / a) * o;
    for (const e of signs.children) { const r = meta.hot[e.dataset.k]; if (!r) { e.style.display = 'none'; continue; } const p = 10; Object.assign(e.style, { display: '', left: `${(r[0] - (1 - sx) / 2) / sx * w - p}px`, top: `${(r[1] - (1 - sy) / 2) / sy * h - p}px`, width: `${(r[2] - r[0]) / sx * w + 2 * p}px`, height: `${(r[3] - r[1]) / sy * h + 2 * p}px` }); }
}
const picture = async u => { for (let i = 0; ; i++) try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { if (i) throw e; } };
const fit = m => { const need = Math.min(devicePixelRatio || 1, 3) * Math.max(innerWidth, innerHeight * m.aspect) * m.over; return m.tiers.find(t => t[0] >= need * .94) || m.tiers.at(-1); };

// ---- going into a shop and out again; the address carries it, so Back works
const art = {}, bar = $('#bar'), out = $('#out'), hands = $('#hands'), said = $('#said'), under = $('#under');
const roomArt = (k, v = view) => art[k + v] ??= (async () => { const m = ROOMS[k][v], t = fit(m), get = n => roomFiles(`./${k}/${v}-${t[0]}/${n}.${type}`); await Promise.all([...['base', 'live', 'depth'].map(n => fetch(get(n), { priority: 'low' })), import(`./shops/${k}/index.js`)]); return { m, t, get }; })().catch(e => { delete art[k + v]; throw e; });
async function enter(k) {
    const id = ++going, s = street; leave(true); lit.add(k); power(k); document.body.classList.add('inside'); caption.classList.remove('on'); document.title = `${SHOPS[k].name} · Amulya Jain`;
    const h = meta.hot[k], at = [(h[0] + h[2]) / 2, view === 'port' ? (h[1] + h[3]) / 2 : h[3] + .06], t0 = s.t, stop = new AbortController(); walk = t => { const x = Math.min(1, (t - t0) / 1.3), e = x * x * (3 - 2 * x); s.zoom = { at, k: 1 + (reduced ? 0 : 1.5 * e) }; s.fade = Math.min(1, (1 - x) * 2.2); };
    try {
        const [{ m, t, get }, mod] = await Promise.all([roomArt(k), import(`./shops/${k}/index.js`), document.fonts.ready]); if (id !== going) return;
        const phone = matchMedia('(pointer: coarse)').matches, shop = await mod.open({ phone, reduced, sound() {}, say(x) { said.textContent = x; }, visit(u) { open(u, '_blank', 'noopener'); }, signal: stop.signal });
        const r = new Room(s, m, t, shop, { reduced, bar: bar.offsetHeight }); r.stop = stop; r.k = k; await r.load(n => picture(get(n))); const left = 1.3 - (s.t - t0); if (left > 0) await new Promise(q => setTimeout(q, left * 1000));
        if (id !== going || street !== s) { stop.abort(); r.free(); return; } room = window.room = r; walk = null; if (shop.controls) hands.append(shop.controls); under.replaceChildren(...Object.values(shop.canvas)); out.focus({ preventScroll: true }); mark('room');
    } catch (e) { stop.abort(); if (id !== going) return; console.warn('This shop could not open.', e); history.replaceState(null, '', location.pathname + location.search); leave(); location.href = `projects.html#${k}`; }
}
let walk = null, back = null;
function leave(quiet) {
    if (room) { room.stop.abort(); room.free(); room = null; } hands.replaceChildren(); under.replaceChildren(); if (quiet) return; going++; const s = street, t0 = s.t, z = s.zoom, f = s.fade; document.title = 'Amulya Jain'; said.textContent = '';
    walk = t => { const x = Math.min(1, (t - t0) / 1.1), e = 1 - (1 - x) ** 3; if (z) s.zoom = { at: z.at, k: 1 + (z.k - 1) * (1 - e) }; s.fade = Math.min(1, Math.max(f, 0) + x * 1.8); if (x === 1) { s.zoom = null; walk = null; document.body.classList.remove('inside'); back?.focus({ preventScroll: true }); back = null; } };
}
function go() { const k = location.hash.slice(1); if (!street) return; if (ROOMS[k]?.[view]) enter(k); else if (document.body.classList.contains('inside')) { const from = document.title; leave(); back = [...signs.children].find(a => from.startsWith(ALL[a.dataset.k].name)); } }
addEventListener('hashchange', go);
out.onclick = e => { e.preventDefault(); if (history.state?.in) history.back(); else location.hash = ''; };
addEventListener('keydown', e => { if (!document.body.classList.contains('inside')) return; if (e.key === 'Escape') { out.click(); return; } if (e.target.closest?.('input, textarea, button, a') && (e.key === 'Enter' || e.key === ' ' || e.target.matches('input, textarea'))) return; if (room?.shop.key?.(e)) e.preventDefault(); });
let grip = null; const spot = e => [e.clientX / innerWidth, e.clientY / innerHeight];
canvas.addEventListener('pointerdown', e => { const q = room?.at(...spot(e)); if (!q) return; grip = [q[0], e.pointerId]; canvas.setPointerCapture(e.pointerId); room.shop.pointer?.(q[0], 'down', q[1], q[2]); });
canvas.addEventListener('pointermove', e => { if (!room) return; if (grip) { if (grip[1] === e.pointerId) room.shop.pointer?.(...((q) => [q[0], 'move', q[1], q[2]])(room.on(grip[0], ...spot(e)))); return; } const q = room.at(...spot(e)); canvas.style.cursor = (q && room.shop.cursor?.(...q)) || ''; if (q && e.pointerType === 'mouse') room.shop.pointer?.(q[0], 'move', q[1], q[2]); });
for (const type of ['up', 'cancel']) canvas.addEventListener('pointer' + type, e => { if (!grip || grip[1] !== e.pointerId) return; if (room) { const q = room.on(grip[0], ...spot(e)); room.shop.pointer?.(q[0], type, q[1], q[2]); } grip = null; });

// focus always moves for screen readers; the ring shows only to people using a keyboard
addEventListener('keydown', () => document.body.classList.add('keys'), true); addEventListener('pointerdown', () => document.body.classList.remove('keys'), true);

// ---- full screen: phones only, only when asked, and not when opened from the home screen (already without bars)
const full = $('#full');
if (document.fullscreenEnabled && matchMedia('(pointer: coarse)').matches && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
    full.hidden = false; full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
    document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; full.setAttribute('aria-pressed', on); full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); });
}

// ---- the window changed shape (a turned phone, a resized window): take the other frame of the street, or a sharper one
const wanted = () => innerWidth / innerHeight < .85 ? 'port' : 'land', FRAMES = { port, land }; let ready = false, turning = 0, timer = 0, wide = innerWidth, plain = false;
async function turn() {
    if (plain) return litUp(); const s = street, inside = document.body.classList.contains('inside'), typing = document.activeElement?.matches('input, textarea') && innerWidth === wide; if (!s || !ready || typing) return;      // a phone's keyboard also shrinks the window
    const v = wanted(), m = FRAMES[v], t = fit(m); if (v === view && t[0] <= s.tier[0]) return; if (walk || (inside && !room)) { timer = setTimeout(turn, 300); return; }
    const id = ++turning, old = room, get = n => picture(files(`./${v}-${t[0]}/${n}.${type}`)), names = ['depth', 'signs', 'name', 'city', ...SIX]; wide = innerWidth; if (v !== view && !old) canvas.classList.remove('on');
    try {
        const [A, B] = await Promise.all([Promise.all(names.map(get)), old && roomArt(old.k, v).then(async a => ({ ...a, img: Object.fromEntries(await Promise.all(['base', 'live', 'depth'].map(async n => [n, await picture(a.get(n))]))) }))]);
        if (id !== turning || street !== s || room !== old || walk) { [...A, ...Object.values(B?.img || {})].forEach(i => i.close()); if (id === turning) timer = setTimeout(turn, 300); return; }
        view = v; meta = m; s.wear(m, t, Object.fromEntries(names.map((n, i) => [n, A[i]]))); place(); if (s.zoom) { const h = m.hot[old?.k]; if (h) s.zoom.at = [(h[0] + h[2]) / 2, (h[1] + h[3]) / 2]; }
        if (old) { const r = new Room(s, B.m, B.t, old.shop, old.opt); Object.assign(r, { k: old.k, stop: old.stop, fade: 1 }); await r.load(n => B.img[n]); if (room === old) { room = window.room = r; grip = null; old.free(true); } else r.free(true); }
    } catch (e) { console.warn('Kept the earlier frame.', e); }
    if (street === s) { canvas.classList.add('on'); if (id === turning) turn(); }
}
addEventListener('resize', () => { place(); clearTimeout(timer); timer = setTimeout(turn, 150); });
function litUp() {      // no WebGL: the finished picture with every sign on
    const v = wanted(), u = files(`./${v}-${fit(FRAMES[v])[0]}/lit.${type}`); if (still.dataset.u === u) return; still.dataset.u = u; view = v; meta = FRAMES[v]; place();
    const lit = new Image(); lit.onload = () => { still.parentNode.querySelectorAll('source').forEach(s => s.remove()); still.src = u; }; lit.src = u;
}

async function start() {
    view = wanted(); meta = FRAMES[view]; place(); if (!still.complete) await new Promise(r => { still.addEventListener('load', r, { once: true }); still.addEventListener('error', r, { once: true }); });
    if (net.saveData && !/[?&]full/.test(location.search)) return;
    type = /\.webp(\?|$)/.test(still.currentSrc) ? 'webp' : /\.avif/.test(still.currentSrc) ? 'avif' : null; if (!type) return;
    const tier = fit(meta), load = n => picture(files(`./${view}-${tier[0]}/${n}.${type}`));
    const tone = new Uint8Array(await (await fetch(toneUrl)).arrayBuffer()); let s;
    s = new Street(canvas, meta, tier, load, tone, { reduced }); await Promise.all(['depth', 'signs', 'name', 'city'].map(n => s.add(n))); mark('live'); street = s; window.street = s; s.set('name', 1, true); s.set('city', city(), true); place();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.classList.remove('on'); room = null; street = null; document.body.classList.remove('inside'); });
    let last = performance.now(), shown = false; const loop = n => { if (street !== s) return; requestAnimationFrame(loop); if (document.hidden) { last = n; return; } const dt = Math.min(.1, (n - last) / 1000); last = n; if (room) room.frame(n / 1000, dt); else { walk?.(s.t ?? n / 1000); s.frame(n / 1000, dt); } if (!shown) { shown = true; canvas.classList.add('on'); } }; requestAnimationFrame(loop);
    let px = 0, py = 0; addEventListener('pointermove', e => { const x = e.clientX / innerWidth, y = e.clientY / innerHeight; if (e.pointerType === 'mouse') s.mouse = [x * 2 - 1, 1 - y * 2]; if (!room && Math.hypot(e.clientX - px, e.clientY - py) > 34 && s.ripple(x, y, .28)) { px = e.clientX; py = e.clientY; } }, { passive: true });
    addEventListener('pointerdown', e => room || s.ripple(e.clientX / innerWidth, e.clientY / innerHeight, .8), { passive: true });
    for (const k of SIX) { await s.add(k); s.level[k] = 0; reduced ? s.set(k, base(k)) : s.strike(k, base(k), s.t); mark(k); }
    mark('all'); ready = true; await turn(); go();
}
start().catch(e => { console.warn('Live street unavailable, showing the picture.', e); canvas.classList.remove('on'); if (type && meta) { plain = true; litUp(); } });
