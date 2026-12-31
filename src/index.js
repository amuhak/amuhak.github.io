import './fonts/fonts.css';
import './home.css';
import { SHOPS, LINKS } from './shops/list.js';
import { Street, topOf } from './street/street.js';
import { Room } from './street/room.js';
import { reduced, saver } from './wants.js';
import { named, soft } from './chip.js';
import arcade from './art/rooms/arcade.json';
import workshop from './art/rooms/workshop.json';
import station from './art/rooms/station.json';
import jobs from './art/rooms/jobs.json';
import school from './art/rooms/school.json';
import post from './art/rooms/post.json';
import raytracing from './art/rooms/raytracing.json';
import onebrc from './art/rooms/onebrc.json';
import land from './art/street/land.json';
import mid from './art/street/mid.json';
import port from './art/street/port.json';
import toneUrl from './art/tone.bin';
import koiUrl from './art/koi/koi.bin';

const ROOMS = { arcade, workshop, station, jobs, school, post, raytracing, onebrc };
const files = require.context('./art/street', true, /\.(avif|webp)$/), roomFiles = require.context('./art/rooms', true, /\.(avif|webp)$/), $ = q => document.querySelector(q), ALL = { ...SHOPS, ...LINKS }, OPEN = Object.keys(SHOPS), SMALL = Object.keys(LINKS);
addEventListener('pointerdown', e => { finger = e.pointerType === 'touch'; document.body.classList.remove('keys'); if (!e.target.closest?.('#signs a')) { armed = null; $('#caption').classList.remove('on'); } }, true);
const still = $('#still img'), canvas = $('#live'), signs = $('#signs'), caption = $('#caption'), net = navigator.connection || {};
let hovered = null, finger = false, armed = null, gone = false, room = null, going = 0, type = null, street, view, meta, lit = window.lit = new Set(), born = performance.now(); const marks = window.marks = {}, mark = k => { marks[k] ??= Math.round(performance.now()); };

const pictured = () => { $('#still').classList.add('in'); document.body.classList.add('pictured'); mark('picture'); };
if (still.complete && still.naturalWidth) pictured(); else { still.addEventListener('load', pictured, { once: true }); }

for (const [k, s] of Object.entries(ALL)) {      // real links, laid over the signs; they work without the canvas
    const a = document.createElement('a'); a.href = ROOMS[k] ? `#${k}` : s.href || `projects.html#${k}`; a.dataset.k = k; a.innerHTML = '<span></span>'; a.firstChild.textContent = `${s.name}: ${s.line}`; signs.append(a);
    const show = on => { caption.classList.toggle('on', on); if (on) { caption.innerHTML = '<b></b><i style="font-style:normal"></i>'; caption.children[0].textContent = s.name; caption.children[1].textContent = s.line; beside(a); } hovered = on ? k : hovered === k ? null : hovered; glow(k, on); };
    a.onpointerenter = () => show(true); a.onpointerleave = () => show(false); a.onfocus = () => { if (document.body.classList.contains('keys')) show(true); }; a.onblur = () => show(false);
    if (ROOMS[k]) a.addEventListener('pointerenter', () => { if (street) roomArt(k).catch(() => {}); }, { once: true });
    // still loading: the address changes now and start() walks in. A finger cannot hover: the first tap on a sign that leaves the site says what it is, the second one goes there
    a.onclick = e => { if (ROOMS[k]) { onFoot = true; if (gone) { e.preventDefault(); location.href = `projects.html#${k}`; } else if (!street) show(true); return; } if (finger && armed !== k) { e.preventDefault(); armed = k; show(true); const i = document.createElement('small'); i.textContent = `Tap again for ${a.host === location.host ? 'the projects page' : a.host}`; caption.append(i); beside(a); } };
    a.addEventListener('blur', () => { if (armed === k) armed = null; });
}
/** The caption stands under its sign, or above it where the bar is in the way. */
function beside(a) { const r = a.getBoundingClientRect(), w = caption.offsetWidth / 2 + 12, h = caption.offsetHeight, y = r.bottom + h > innerHeight - bar.offsetHeight - 8 ? Math.max(8, r.top - h) : r.bottom; Object.assign(caption.style, { left: `${Math.max(w, Math.min(innerWidth - w, (r.left + r.right) / 2))}px`, top: `${y}px` }); }
const city = () => .24 + .76 * Math.pow(lit.size / OPEN.length, 1.3), base = k => !SHOPS[k] ? city() : lit.has(k) ? 1 : .10, level = () => { for (const k of ['city', ...SMALL]) street.set(k, city()); };      // the small signs burn with the street until someone looks at them
function power(k) { if (!street) return; const t = street.t; if (lit.has(k) && !reduced) { const f = street.strike(k, base(k), t); voice?.light(f.n.map(q => [q[0] - t, q[2]]), f.end - t, { pan: FRONTS[k][0] > 0 ? -.5 : .5 }); } else street.set(k, base(k)); level(); }
function glow(k, on) { if (street?.layers[k]) street.set(k, on ? Math.max(SHOPS[k] ? .42 : .75, base(k) * 1.45) : base(k)); }
function place() {
    const w = innerWidth, h = innerHeight; street?.resize(w, h, Math.min(devicePixelRatio || 1, 3), 3840); if (room) { room.opt.bar = bar.offsetHeight; room.resize(); } if (stroll?.room && !stroll.room.dead) stroll.room.resize(); if (!meta) return;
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
    $('#further').hidden = true; const afoot = stroll && !stroll.opening, foot = (onFoot || afoot) && way?.ready && way.v === shape(), id = ++going, s = street; onFoot = false; if (!foot || !afoot) leave(true); if (!lit.has(k) || !foot) { lit.add(k); power(k); } document.body.classList.add('inside'); caption.classList.remove('on'); hint(false); document.title = `${SHOPS[k].name} · Amulya Jain`;
    const h = meta.hot[k], at = [(h[0] + h[2]) / 2, view === 'port' ? (h[1] + h[3]) / 2 : h[3] + .06], t0 = s.t, stop = new AbortController(); if (foot) { if (!stroll) setOut('street'); if (stroll.old) stroll.room = null; stroll.opening = true; way.go(k, 'room', strolled ? 9 : 5.5); strolled = true; } else walk = t => { const x = Math.min(1, (t - t0) / 1.3), e = x * x * (3 - 2 * x); s.zoom = { at, k: 1 + (reduced ? 0 : 1.5 * e) }; s.fade = Math.min(1, (1 - x) * 2.2); };
    try {
        const [{ m, t, get, v, mod }] = await Promise.all([roomArt(k), ...['Oboro', 'Oboro JP', 'Oboro Mono'].map(f => document.fonts.load(`16px "${f}"`, 'A朧').catch(() => {}))]); if (id !== going) return;
        const phone = matchMedia('(pointer: coarse)').matches, ctx = { phone, tall: v === 'port', reduced, sound(n) { voice?.play(n); }, say(x) { said.textContent = x; }, visit(u) { open(u, '_blank', 'noopener'); }, signal: stop.signal }, shop = await mod.open(ctx);
        const r = new Room(s, m, t, shop, { reduced, bar: bar.offsetHeight, items: () => [...bar.querySelectorAll('a, button')].filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return { left: r.left / innerWidth, right: r.right / innerWidth, top: r.top / innerHeight, bottom: r.bottom / innerHeight }; }) }); Object.assign(r, { stop, k, v, ctx }); if (foot && stroll?.opening) { r.resize(); stroll.room = r; } await r.load(n => picture(get(n))); const left = 1.3 - (s.t - t0); if (foot) { if (id === going && stroll) await new Promise(q => { stroll.done = q; }); if (id === going) { s.zoom = { at, k: 2.5 }; s.fade = 0; } } else if (left > 0) await new Promise(q => setTimeout(q, left * 1000));
        if (id !== going || street !== s) { stop.abort(); r.free(); return; } room = window.room = r; walk = grip = null; if (shop.controls) hands.append(shop.controls); const f = $('#further'); f.hidden = !shop.further; if (shop.further) [f.href, f.textContent] = shop.further; under.replaceChildren(...Object.values(shop.canvas)); out.focus({ preventScroll: true }); mark('room');
    } catch (e) { stop.abort(); if (id !== going) return; console.warn('This shop could not open.', e); history.replaceState(null, '', location.pathname + location.search); leave(); location.href = `projects.html#${k}`; }
}
let walk = null, back = null;
// the way into a shop and out of it is on foot, once the walk's first pictures are here: slowly the first time, then quicker
const beats = [], beat = () => [...beats].sort((a, b) => a - b)[beats.length >> 1], shut = r => { r.stop.abort(); r.free(); }; let way = null, stroll = null, strolled = false, onFoot = false;
async function pave() {
    const v = view === 'port' && shape() === 'port' ? 'port' : view !== 'port' && shape() === 'land' && (!matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) >= 600) ? 'land' : null /* a phone on its side is too low for it; the 4:3 street has the wide one's camera */, s = street; if (way && way.v !== v && !stroll) { way.free(); way = null; }
    if (!v || way || !s || reduced || type !== 'avif' || saver || /2g|3g/.test(net.effectiveType || '')) return; way = { v, free() { this.dead = true; } }; const me = way;
    try { const { walkway } = await import('./walkway.js'), w = await walkway(s, v, { reduced, phone: matchMedia('(pointer: coarse)').matches }, u => again(async i => { const r = await fetch(u, { priority: 'low', ...(i ? { cache: 'reload' } : {}) }); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); return r; })); if (me.dead || street !== s) return w.free(); way = window.way = w; const ready = () => { if (way !== w || w.dead) return; if (!w.ready) setTimeout(ready, 200); else { cameras(); if (!resume() && !strolled && canWalk()) hint(true); } }; ready(); } catch (e) { console.warn('No walk this time.', e); if (way === me) way = null; }
}
// ---- a photo from here: photo mode opens where the walker stands, looking the same way, and whoever comes back stands there again. It needs the real street, and that a chip with WebGPU and room
const shoot = $('#shoot'), kept = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); return true; } catch { return false; /* private windows, or no room */ } } };
let camera = null; const cameras = () => camera ??= (async () => { if (self !== top || !navigator.gpu || matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8) < 8 || saver) return; const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); shoot.hidden = !a || !!(a.info?.isFallbackAdapter ?? a.isFallbackAdapter) || !a.features.has('texture-compression-bc') || a.limits.maxTextureDimension2D < 8192; })().catch(() => {});
shoot.onclick = e => {
    if (!stroll || stroll.opening || way.leg) { e.preventDefault(); return; } const c = way.eye(way.pos, null), w = Math.min(1600, canvas.width), p = document.createElement('canvas'); let pic = null; try { way.draw(street.t, way.pos, null); p.width = w; p.height = Math.round(w * canvas.height / canvas.width); p.getContext('2d').drawImage(canvas, 0, 0, p.width, p.height); pic = p.toDataURL('image/jpeg', .85); } catch { /* it opens without it */ }
    const shot = { stand: c.loc, F: c.F, tan: c.tan }; kept.set('shot', { ...shot, pic }) || kept.set('shot', shot); if (!e.ctrlKey && !e.metaKey && !e.shiftKey) kept.set('walk', { s: way.s, v: way.v, lit: [...lit] });
};
let left = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' ? kept.get('walk') : null; kept.set('walk'); kept.set('shot'); addEventListener('pageshow', e => { if (e.persisted) { kept.set('walk'); kept.set('shot'); } });      // the browser may have kept the whole page: then nothing has to be found again
/** Back from the camera, to where the walker stood. */
function resume() { const q = left; left = null; if (!q || q.v !== way.v || location.hash || !canWalk()) return false; for (const k of q.lit) if (OPEN.includes(k) && !lit.has(k)) { lit.add(k); street.set(k, base(k)); } level(); setOut('street'); way.s = way.want = Math.max(0, Math.min(way.trip.len, q.s)); way.at_stop(); feet(); return true; }
$('#skip').onclick = () => { if (stroll) stroll.way.skip = true; };
/** Start walking, out of the opening view or out of a shop (r). */
function setOut(from, r = null) { way.begin(from === 'room' ? r.k : null, beat()); stroll = { way, room: r, old: r }; document.body.classList.add('inside', 'strolling'); caption.classList.remove('on'); hint(false); }
/** The opening view again. */
function home() { const { old, done } = stroll; stroll = null; if (old) shut(old); street.fade = 1; street.zoom = null; street.dirty = true; feet(); document.body.classList.remove('inside', 'ending'); credits.inert = true; if (location.hash === '#about') history.replaceState(null, '', location.pathname + location.search); came = false; document.title = 'Amulya Jain'; place(); done?.(); back?.focus({ preventScroll: true }); back = null; }
// where things are on the street, in metres: the shops' fronts, and the signs of the sideways and the upright street
const FRONTS = { post: [17.7, -33.1, -26.6], arcade: [-16.4, -42, -34.2], station: [17.2, -51.1, -45.1], workshop: [-17.4, -55.1, -48.6], school: [16.2, -65.1, -57.1], jobs: [-17.5, -77.1, -71.1], raytracing: [17.5, -40.6, -36.1], onebrc: [17.5, -45.1, -40.6], soon: [15.4, -86, -79.1] }, BOXES = {
    land: { arcade: [-17, -36.8, 5.7, -13.9, -36.2, 14.5], post: [13.9, -36.1, 5.2, 16.9, -32.9, 13.7], station: [13.9, -49.1, 5.6, 17.6, -45.9, 17.6], workshop: [-17.5, -53.6, 6, -14.1, -50.4, 18.3], school: [13.5, -65.6, 6.1, 16.9, -62.4, 18.3], jobs: [-16.5, -73.6, 5.4, -13.5, -70.4, 18.5], bridge: [-14.7, -34.5, 4.2, -14.3, -28.5, 5.4], ghostwriter: [-14.7, -48, 4.3, -14.3, -42.8, 5.25], onebrc: [14.4, -45.3, 4.2, 14.7, -39.3, 5.4], raytracing: [14.4, -39.1, 4, 14.7, -33.1, 5.1] },
    port: { arcade: [-16.9, -47.3, 20, -12.5, -46.7, 35.5], post: [11.9, -50.6, 26, 16.9, -47.4, 40], station: [13.1, -57.6, 12.6, 17.6, -54.4, 26.3], workshop: [-17.5, -60.6, 11.1, -12.8, -57.4, 23.9], school: [12.6, -75.6, 13.1, 16.9, -72.4, 27], jobs: [-16.5, -87.6, 15.2, -10.4, -84.4, 36], bridge: [-12.9, -44.4, 2.4, -9.3, -43.8, 4.4], ghostwriter: [-8.9, -44.4, 2.4, -4.1, -43.8, 4.4], onebrc: [4.1, -44.4, 2.4, 7.3, -43.9, 4.4], raytracing: [7.7, -44.4, 2.4, 12.9, -43.9, 4.4] } };
const facade = k => { const [x, a, b] = FRONTS[k]; return [x - .2, a, .1, x + .2, b, 4.2]; };
/** The shop a walker could step into now: the one they are looking at, or at the end of the street the first that is still dark. */
function nearby() { const k = way.parked; return OPEN.includes(k) ? k : way.stop === way.tour.stops.length - 1 ? OPEN.find(q => !lit.has(q)) : null; }
/** What a walker sees: buttons, the next shop, and links laid over the signs that hang in view. */
function feet() {
    const b = document.body.classList, l = stroll?.way.leg, free = !!stroll && !stroll.opening && !l, k = free ? nearby() : null; b.toggle('strolling', !!stroll); b.toggle('led', !!l && (l.to !== 'stay' || !!l.tour)); b.toggle('near', !!k); const n = stroll && !stroll.opening ? 'Home' : 'Back to the street'; if (out.textContent !== n) out.textContent = n; const p = free ? way.parked : null, q = OPEN.includes(p) ? p : null; const fresh = q !== stood; if (fresh) { stood = q; b.toggle('door', !!q); hint(!!q, q && `${SHOPS[q].name}\n${SHOPS[q].line}`); }
    if (q) { const r = way.spot(facade(q)), w = innerWidth, m = (fresh ? half = Math.max(110, $('#hint').offsetWidth / 2) + 14 : half), x = w < 640 ? w / 2 : Math.max(m, Math.min(w - m, r ? (Math.max(r[0], 0) + Math.min(r[2], 1)) / 2 * w : FRONTS[q][0] > 0 ? m : w - m)); label = fresh ? x : label + (x - label) * .12; document.body.style.setProperty('--at', `${label.toFixed(1)}px`); }      // the words stand under the shop they are about
    if (k) { const g = $('#goin'), w = way.parked === k ? 'Go in' : `Visit ${SHOPS[k].name}`; g.dataset.k = k; if (g.textContent !== w) g.textContent = w; }
    if (!stroll) { if (awake) { awake = false; for (const q of OPEN) if (!lit.has(q)) street?.set(q, base(q)); } return; }
    awake = true; const y = way.pos[1]; if (stood && !lit.has(stood)) { lit.add(stood); power(stood); }      // its light comes on for whoever looks at it
    for (const q of OPEN) if (!lit.has(q)) { const m = Math.abs(y - (FRONTS[q][1] + FRONTS[q][2]) / 2), x = Math.min(1, Math.max(0, (36 - m) / 22)), v = hovered === q ? .7 : .1 + .32 * x * x * (3 - 2 * x); if (Math.abs((street.goal[q] ?? 0) - v) > .02) street.set(q, v); }      // the others are half awake while someone passes
    if (free) for (const a of signs.children) { const r = way.spot(BOXES[way.v][a.dataset.k]), on = r && r[2] > .01 && r[0] < .99 && r[3] > .01 && r[1] < .92 && r[2] - r[0] > .008; if (!on) { if (a.style.display !== 'none') a.style.display = 'none'; continue; } const w = innerWidth, h = innerHeight, p = 6; Object.assign(a.style, { display: '', left: `${r[0] * w - p}px`, top: `${r[1] * h - p}px`, width: `${(r[2] - r[0]) * w + 2 * p}px`, height: `${(r[3] - r[1]) * h + 2 * p}px` }); }
}
let awake = false, stood = null, label = 0, half = 190;
const hint = (on, say) => { const h = $('#hint'); if (on) h.textContent = say || (matchMedia('(pointer: coarse)').matches ? 'Swipe up to walk' : 'Scroll to walk'); h.classList.toggle('on', on); if (on) h.classList.toggle('say', !!say); };
const canWalk = () => way?.ready && way.v === shape() && !room && !walk && !stroll && !document.body.classList.contains('inside');
/** The visitor walks on by m metres; the first step leaves the opening view. */
function stride(m) { if (!stroll) { if (m <= 0 || !canWalk()) return; setOut('street'); feet(); } caption.classList.remove('on'); stroll.way.push(m); }
function goIn(k) { onFoot = true; if (location.hash === `#${k}`) go(); else location.hash = k; }
/** Whoever is on the way into a shop turns round. */
function halt() { going++; const { done } = stroll; stroll.done = null; if (stroll.opening) { stroll.opening = false; stroll.room = null; document.title = 'Amulya Jain'; } done?.(); }
function leave(quiet) {
    $('#further').hidden = true;
    if (stroll && !quiet) { halt(); if (way.leg?.to === 'street') way.skip = true; else way.go('main', 0, 12); return; }      // home; asked twice, at once
    if (stroll) { street.fade = 0; if (stroll.old) shut(stroll.old); const { done } = stroll; stroll = null; done?.(); } feet();
    if (room && !quiet && way?.ready && way.v === room.v && way.v === shape()) {      // out onto the street
        going++; const r = room; room = window.room = null; setOut('room', r); way.go(r.k, 'out', 5); feet(); hands.replaceChildren(); under.replaceChildren(); document.title = 'Amulya Jain'; said.textContent = ''; canvas.style.cursor = ''; return;
    }
    if (room) { room.stop.abort(); room.free(); room = window.room = null; } hands.replaceChildren(); under.replaceChildren(); if (quiet) return; going++; const s = street, t0 = s.t, z = s.zoom, f = s.fade; document.title = 'Amulya Jain'; said.textContent = '';
    walk = t => { const x = Math.min(1, (t - t0) / 1.1), e = 1 - (1 - x) ** 3; if (z) s.zoom = { at: z.at, k: 1 + (z.k - 1) * (1 - e) }; s.fade = Math.min(1, Math.max(f, 0) + x * 1.8); if (x === 1) { s.zoom = null; walk = null; document.body.classList.remove('inside'); back?.focus({ preventScroll: true }); back = null; } };
}
function go() { const k = location.hash.slice(1); if (!street) return; if (k === 'about') return about(); if (ROOMS[k]) enter(k); else if (document.body.classList.contains('inside')) { const from = document.title; leave(); back = [...signs.children].find(a => from.startsWith(ALL[a.dataset.k].name)) || back; } }
addEventListener('hashchange', go);

// ---- the end of the film: when every shop has its light back, or somebody comes near, the koi starts up over the far end of the street, and there the credits stand under it. About leads there at any time
const credits = $('#credits'), POSES = { land: { at: [0, -121, 8.8], from: [-62, 17.6, .24], to: [-121, 8.9, .39], yaw: 2, pitch: 0, bank: .35, bend: .4, scale: .41, round: { a: 18, k: 1.2, near: .6, low: .8, high: 2.6, secs: 20 } }, port: { at: [0, -122, 14], from: [-122, 51.4, .43], to: [-122, 13.9, .3], yaw: 2.6, pitch: 0, bank: .3, bend: .35, scale: .41, round: { a: 20, k: .75, near: .5, low: .6, high: 1.5, secs: 20 } } }; let fish = null, asked = false;
const all = () => OPEN.every(k => lit.has(k));
/** The fish, asleep: fetched and made ready before it is needed. */
function rouse() { const s = street; if (s && !s.koi) fish ??= (async () => { const [Koi, data] = await again(async i => { const { Koi, unpack } = await import('./street/koi.js'), r = await fetch(koiUrl, { priority: 'low', ...(i ? { cache: 'reload' } : {}) }); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} koi`); return [Koi, await unpack(r)]; }); if (street === s) s.koi = new Koi(s.gl, data, POSES[view === 'port' ? 'port' : 'land']); })().catch(e => { console.warn('No koi this time.', e); setTimeout(() => { fish = null; }, 60000); }); }      // this is asked every frame, so after a failure it waits a minute
/** Every frame outside the shops. */
function ending(t) {
    const s = street, k = s.koi; if (k) { const p = POSES[view === 'port' ? 'port' : 'land'], x = Math.min(1, Math.max(0, stroll && way?.here ? -way.pos[1] / 60 : 0)), u = x * x * (3 - 2 * x); p.from.forEach((v, i) => { const q = v + (p.to[i] - v) * u; if (i < 2) k.pose.at[i + 1] = q; else k.pose.scale = q; }); }      // seen from the start of the street it swims clear above the name; whoever walks is led by it, down to the end
    if (!k) { if (way?.ready) rouse(); return; }
    const here = stroll && !stroll.opening && way.here, near = here && here.way === 'main' && here.d > way.route.end - 55; k.soon = near || OPEN.filter(n => !lit.has(n)).length < 2; k.step(t, here && !k.soon && Math.abs(way.speed) > .5);
    const free = stroll && !stroll.opening, at = free && way.here, end = way?.route?.end; if (k.born === null && (all() && (!stroll || free && !stood) || at && at.way === 'main' && at.d > end - 30)) { k.boot(t, reduced); if (!reduced) voice?.wake(); if (!asked) { said.textContent = 'The koi is back over the end of the street.'; hint(true, 'The koi is back'); setTimeout(() => { if (!stood) hint(false); }, 6000); } }
    const on = !!(k.born !== null && t - k.born > 1.2 && at && at.way === 'main' && at.d > end - 5 && way.parked !== 'soon'); if (on !== document.body.classList.contains('ending')) { document.body.classList.toggle('ending', on); credits.inert = !on; if (on) hint(false); }
}
/** Down to the end of the street. Without the walk, About is a page. */
function about() { if (!way?.ready || way.v !== shape() || reduced) { location.replace('about.html'); return; } if (room) leave(); if (!stroll) { if (document.body.classList.contains('inside')) return; setOut('street'); } halt(); asked = true; rouse(); document.title = 'About · Amulya Jain'; way.go('main', way.route.end, 13).leg.tour = true; feet(); }
$('#bar a[href="about.html"]').onclick = e => { if (e.ctrlKey || e.metaKey || e.shiftKey || !way?.ready || way.v !== shape() || !stroll && !canWalk()) return; e.preventDefault(); if (location.hash === '#about') about(); else location.hash = 'about'; };
// "Back to the street" undoes the step that led in, so the browser's own Back is never sent in again
let came = false; addEventListener('hashchange', e => { came = !new URL(e.oldURL).hash && !!location.hash; }, true);
out.onclick = e => { e.preventDefault(); if (came) { came = false; history.back(); } else { history.replaceState(null, '', location.pathname + location.search); go(); } };
addEventListener('keydown', e => { if (!document.body.classList.contains('inside')) return; if (e.key === 'Escape') { out.click(); return; } if (e.target.closest?.('input, textarea, button, a') && !(e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key === ' ' || e.target.matches('input, textarea'))) return; if (room?.shop.key?.(e)) { room.hold(); e.preventDefault(); if (document.activeElement === out) out.blur(); } });      // or the next Enter would follow the link and leave
hands.addEventListener('input', () => room?.hold());
let grip = null; const spot = e => [e.clientX / innerWidth, e.clientY / innerHeight];
// a finger on the walk turns the head
let drag = null, swiped = -1e9; addEventListener('pointerdown', e => { if (!room && e.pointerType === 'touch' && e.isPrimary && e.target.closest?.('#street')) drag = { x0: e.clientX, y0: e.clientY, y: e.clientY, t: e.timeStamp, v: 0, way: 0 }; });
addEventListener('pointermove', e => {      // up and down walks, sideways looks
    const d = drag; if (!d || room || e.pointerType !== 'touch' || !e.isPrimary) return; const dx = e.clientX - d.x0, dy = d.y - e.clientY; if (!d.way && Math.hypot(dx, d.y0 - e.clientY) > 12) d.way = Math.abs(dx) > Math.abs(d.y0 - e.clientY) ? 1 : 2; if (d.way === 1 && stroll) way.aim = [-dx / innerWidth * 3, 0];
    if (d.way === 2) { const m = dy / innerHeight * 22, s = Math.max(1, e.timeStamp - d.t) / 1000; stride(m); d.v += (m / s - d.v) * .4; d.t = e.timeStamp; } d.y = e.clientY;
}, { passive: true });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { const d = drag; if (!d || !e.isPrimary) return; drag = null; if (way) way.aim = null; if (d.way) swiped = e.timeStamp; if (d.way === 2 && stroll && e.timeStamp - d.t < 80) way.push(Math.max(-6, Math.min(6, d.v * .3))); });      // let go while moving: a few steps more
addEventListener('click', e => { if (e.timeStamp - swiped < 300 && e.target.closest?.('#street')) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('wheel', e => { if (!room && !e.ctrlKey) stride(e.deltaY * [1, 32, innerHeight][e.deltaMode] / 100 * 2.2); }, { passive: true });
const STEP = { ArrowUp: 1, w: 1, W: 1, ArrowDown: -1, s: -1, S: -1 }; addEventListener('keydown', e => { const k = STEP[e.key]; if (!k || room || e.ctrlKey || e.metaKey || e.altKey) return; if (!stroll) stride(k * .1); if (stroll) { way.step = k; e.preventDefault(); } }); addEventListener('keyup', e => { if (STEP[e.key] && way) way.step = 0; }); addEventListener('blur', () => { if (way) way.step = 0; });
// the shops' own fronts, wherever they are on the screen; what stands nearer comes first
const doorAt = e => { if (!stroll || stroll.opening || way.leg) return null; const [x, y] = spot(e), p = way.pos; let n = null; for (const k of OPEN) { const r = way.route.ways[k] && way.spot(facade(k)), m = Math.hypot(FRONTS[k][0] - p[0], (FRONTS[k][1] + FRONTS[k][2]) / 2 - p[1]); if (r && m < 34 && x > r[0] && x < r[2] && y > r[1] && y < r[3] && (!n || m < n[1])) n = [k, m]; } return n?.[0]; };
canvas.addEventListener('click', e => { const k = doorAt(e); if (k) goIn(k); }); canvas.addEventListener('pointermove', e => { if (stroll && e.pointerType === 'mouse') canvas.style.cursor = doorAt(e) ? 'pointer' : ''; });
{   // nobody walks past a door somebody is about to open: a hand that moves over Go in stops the walker, the next scroll goes on
    const g = $('#goin'), stay = () => { if (way && !way.leg && !way.rest) { way.rest = true; way.want = way.s; } }; let at = ''; g.addEventListener('pointermove', e => { const q = `${e.clientX},${e.clientY}`; if (at && at !== q) stay(); at = q; }); for (const n of ['pointerdown', 'focus']) g.addEventListener(n, stay); for (const n of ['pointerleave', 'blur']) g.addEventListener(n, () => { at = ''; if (way) way.rest = false; }); addEventListener('pointermove', e => { if (e.target !== g) at = `${e.clientX},${e.clientY}`; }, { passive: true, capture: true });
}
$('#goin').onclick = e => goIn(e.currentTarget.dataset.k);
canvas.addEventListener('pointerdown', e => { if (grip && !e.isPrimary) return; const q = room?.at(...spot(e)); if (!q) return; canvas.setPointerCapture(e.pointerId); grip = [q[0], e.pointerId]; room.hold(Infinity); room.shop.pointer?.(q[0], 'down', q[1], q[2]); });
// the browser takes the focus back at the end of a tap on a picture, and the phone's keyboard would go with it
canvas.addEventListener('mousedown', e => { const q = document.activeElement?.matches('textarea, input') && room?.at(...spot(e)); if (q && room.shop.cursor?.(...q)) e.preventDefault(); });
canvas.addEventListener('pointermove', e => { if (!room) return; if (grip) { if (grip[1] === e.pointerId) room.shop.pointer?.(...((q) => [q[0], 'move', q[1], q[2]])(room.on(grip[0], ...spot(e)))); return; } const q = room.at(...spot(e)); canvas.style.cursor = (q && room.shop.cursor?.(...q)) || ''; if (q && e.pointerType === 'mouse') room.shop.pointer?.(q[0], 'move', q[1], q[2]); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, e => { if (!grip || grip[1] !== e.pointerId) return; if (room) { room.hold(); const q = room.on(grip[0], ...spot(e)); room.shop.pointer?.(q[0], type === 'pointerup' ? 'up' : 'cancel', q[1], q[2]); } grip = null; });

// focus always moves for screen readers; the ring shows only to people using a keyboard
addEventListener('keydown', () => document.body.classList.add('keys'), true); 

// ---- sound: off until somebody turns it on, and fetched only then
let voice = null, air = null; const soundOn = $('#sound'), press = on => { soundOn.setAttribute('aria-pressed', on); };
soundOn.onclick = async () => { const on = soundOn.getAttribute('aria-pressed') !== 'true'; press(on); try { if (!on) { voice ? voice.off() : air?.suspend(); return; } air ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); air.resume(); /* Safari lets sound in only here, within the click itself */ if (!voice) { const { Sound } = await import('./sound.js'); voice ??= window.voice = new Sound(air, u => again(async i => { const r = await fetch(u, i ? { cache: 'reload' } : {}); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); return r; })); } if (soundOn.getAttribute('aria-pressed') === 'true') { await voice.on(); if (soundOn.getAttribute('aria-pressed') !== 'true') voice.off(); } } catch (e) { console.warn('No sound this time.', e); press(false); air?.suspend(); } };
document.addEventListener('visibilitychange', () => { if (soundOn.getAttribute('aria-pressed') === 'true') document.hidden ? voice?.off() : voice?.on(); });
/** What is to be heard from here: rain, walls, and the signs that are lit nearby. */
function listen() {
    if (!voice?.want) return; if (room && !stroll) return voice.scene({ rain: 1, inside: 1, hum: .5, lit: lit.size / OPEN.length }); const q = stroll ? way.pos : [0, 1, 1.6, 0, 0, 0, 0, 0, 0, 1]; let hum = .25; for (const k of OPEN) if (lit.has(k)) hum += 1.2 / (1 + (Math.hypot(FRONTS[k][0] * .85 - q[0], (FRONTS[k][1] + FRONTS[k][2]) / 2 - q[1]) / 5) ** 2);
    const b = street.koi?.born, woke = b != null && street.t - b > .9, d = stroll && !stroll.opening && way.here?.way === 'main' ? way.route.end - way.here.d : 99, near = Math.min(1, Math.max(0, 1.1 - d / 60));
    voice.scene({ rain: q[9], inside: stroll ? q[7] : 0, hum: Math.min(hum, 1.3), lit: lit.size / OPEN.length, koi: woke ? .4 + .6 * near : 0 });
}

// ---- full screen: phones only, only when asked, and not when opened from the home screen (already without bars)
const full = $('#full');
if (document.fullscreenEnabled && matchMedia('(pointer: coarse)').matches && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) {
    full.hidden = false; full.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
    document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; full.setAttribute('aria-pressed', on); full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); });
}

// ---- the window changed shape (a turned phone, a resized window): take the other frame of the street, or a sharper one
const wanted = () => { const a = innerWidth / innerHeight; return a <= 1.02 ? 'port' : a < 1.5 ? 'mid' : 'land'; }, FRAMES = { port, mid, land }; let ready = false, turning = 0, timer = 0, wide = innerWidth, plain = false;
async function turn() {
    if (plain) return litUp(); if (stroll && !stroll.opening && way.v !== shape()) { street.fade = 0; home(); } const s = street, inside = document.body.classList.contains('inside'), typing = document.activeElement?.matches('input, textarea') && innerWidth === wide; if (!s || !ready || typing) return;      // a phone's keyboard also shrinks the window
    const v = wanted(), rv = shape(), m = FRAMES[v]; let t = fit(m); if (v === view && t[0] <= s.tier[0]) { if (!room || room.v === rv) { if (!way) setTimeout(pave, 400); return; } t = m.tiers.find(q => q[0] === s.tier[0]); } if (walk || (inside && !room)) { timer = setTimeout(turn, 300); return; }
    let lost = false; const id = ++turning, old = room, get = n => picture(files(`./${v}-${t[0]}/${n}.${type}`)), names = ['depth', 'signs', 'name', 'city', ...SMALL, ...OPEN]; wide = innerWidth; if (v !== view && !old) canvas.classList.remove('on');
    try {
        const other = old && old.v !== rv && 'tall' in old.shop;      // this shop draws its boards differently for a tall screen: open it again
        const [A, B] = await Promise.all([Promise.all(names.map(get)), old && roomArt(old.k, rv).then(async a => ({ ...a, img: Object.fromEntries(await Promise.all(['base', 'live', 'depth'].map(async n => [n, await picture(a.get(n))]))) }))]);
        if (id !== turning || street !== s || room !== old || walk) { [...A, ...Object.values(B?.img || {})].forEach(i => i.close()); if (id === turning) timer = setTimeout(turn, 300); return; }
        view = v; meta = m; s.wear(m, t, Object.fromEntries(names.map((n, i) => [n, A[i]]))); place(); if (s.zoom) { const h = m.hot[old?.k]; if (h) s.zoom.at = [(h[0] + h[2]) / 2, (h[1] + h[3]) / 2]; }
        if (old) {
            const ctx = { ...old.ctx, tall: rv === 'port', keep: old.shop.keep?.() }, shop = other ? await B.mod.open(ctx) : old.shop, r = new Room(s, B.m, B.t, shop, old.opt); Object.assign(r, { k: old.k, v: rv, stop: old.stop, ctx, fade: 1 }); await r.load(n => B.img[n]);
            if (room === old) { room = window.room = r; grip = null; if (other) { hands.replaceChildren(...[shop.controls].filter(Boolean)); under.replaceChildren(...Object.values(shop.canvas)); } old.free(!other); } else r.free(!other);
        }
    } catch (e) { lost = true; console.warn('Kept the earlier frame.', e); }
    if (street === s) { canvas.classList.add('on'); if (id === turning && !lost) { turn(); pave(); } }      // what does not load now is asked for again when the window next changes
}
addEventListener('resize', () => { place(); clearTimeout(timer); timer = setTimeout(turn, 150); });
function litUp() {      // no WebGL: the finished picture with every sign on
    const v = wanted(), u = files(`./${v}-${fit(FRAMES[v])[0]}/lit.${type}`); if (still.dataset.u === u) return; still.dataset.u = u; view = v; meta = FRAMES[v]; place();
    const lit = new Image(); lit.onload = () => { still.parentNode.querySelectorAll('source').forEach(s => s.remove()); still.src = u; }; lit.src = u;
}

/** The graphics chip gave up: a driver starts over, or a phone wants its memory back. Everything closes, and the finished picture shows. */
function lose(e) {
    e.preventDefault(); const r = room, w = way, { old, done } = stroll || {}; gone = plain = true; going++; room = window.room = stroll = way = walk = street = grip = null; canvas.classList.remove('on'); feet(); hint(false); document.body.classList.remove('inside', 'ending'); credits.inert = true; $('#further').hidden = true; hands.replaceChildren(); under.replaceChildren(); said.textContent = ''; document.title = 'Amulya Jain'; litUp();
    done?.(); w?.free(); for (const q of [r, old]) if (q) shut(q);
}
/** The chip is back: the page starts over, in the same shop. Once a visit, so that it can never go round in a circle. */
function relight() { try { if (sessionStorage.relit) return; sessionStorage.relit = 1; } catch { return; } location.reload(); }
/** There will be no live street here: a shop's address leads to the projects page instead. */
function none() { gone = true; const k = location.hash.slice(1); if (ROOMS[k]) location.replace(`projects.html#${k}`); }
/** Drawn by the processor, or no 3D at all: said once, and not again to whoever has read it. */
function slow() {
    const box = $('#slow'); if (self !== top) return; try { if (localStorage.slow) return; } catch { /* then it is said every time */ } box.hidden = false; box.querySelector('button').onclick = () => { box.hidden = true; try { localStorage.slow = 1; } catch { /* as above */ } };
}
async function start() {
    view = wanted(); meta = FRAMES[view]; place(); if (!still.complete) await new Promise(r => { still.addEventListener('load', r, { once: true }); still.addEventListener('error', r, { once: true }); });
    if (saver && !/[?&]full/.test(location.search)) return none();
    type = /\.webp(\?|$)/.test(still.currentSrc) ? 'webp' : /\.avif/.test(still.currentSrc) ? 'avif' : null; if (!type) return none();
    const tier = fit(meta), load = n => picture(files(`./${view}-${tier[0]}/${n}.${type}`));
    const tone = await again(async i => { const r = await fetch(toneUrl, i ? { cache: 'reload' } : {}); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} tone`); return new Uint8Array(await r.arrayBuffer()); }); let s;
    s = new Street(canvas, meta, tier, load, tone, { reduced }); canvas.addEventListener('webglcontextlost', lose); canvas.addEventListener('webglcontextrestored', relight); await Promise.all(['depth', 'signs', 'name', 'city', ...SMALL].map(n => s.add(n))); if (gone) return; mark('live'); street = s; window.street = s; if (soft(named(s.gl))) slow(); s.set('name', 1, true); for (const k of ['city', ...SMALL]) s.set(k, city(), true); place();
    let last = performance.now(), shown = false; const loop = n => { if (street !== s) return; requestAnimationFrame(loop); if (document.hidden) { last = n; return; } const dt = Math.min(.1, (n - last) / 1000); last = n; if (!room) ending(n / 1000); listen(); if (stroll) { const q = stroll, end = q.way.frame(n / 1000, dt, q.room, q.old ?? q.room); if (q.old && q.way.time > .6) { shut(q.old); q.old = null; } if (!q.opening && !q.way.leg) q.room = null; if (end === 'room') { stroll = null; feet(); q.done?.(); } else if (end) home(); else feet(); } else if (room) { if (room.pace(n)) room.frame(n / 1000, dt); } else { walk?.(s.t ?? n / 1000); s.frame(n / 1000, dt); beats.push(dt * 1000); if (beats.length > 60) beats.shift(); } if (!shown) { shown = true; canvas.classList.add('on'); } }; requestAnimationFrame(loop);
    let px = 0, py = 0; addEventListener('pointermove', e => { const x = e.clientX / innerWidth, y = e.clientY / innerHeight; if (e.pointerType === 'mouse') s.mouse = [x * 2 - 1, 1 - y * 2]; if (!room && Math.hypot(e.clientX - px, e.clientY - py) > 34 && (stroll?.way || s).ripple(x, y, .28)) { px = e.clientX; py = e.clientY; } }, { passive: true });
    addEventListener('pointerdown', e => room || (stroll?.way || s).ripple(e.clientX / innerWidth, e.clientY / innerHeight, .8), { passive: true });
    for (const k of OPEN) { await s.add(k); s.level[k] = 0; reduced ? s.set(k, base(k)) : s.strike(k, base(k), s.t); mark(k); }
    mark('all'); ready = true; await turn(); if (!document.body.classList.contains('inside')) go();
}
document.fonts.ready.then(place);
start().catch(e => { console.warn('Live street unavailable, showing the picture.', e); canvas.classList.remove('on'); if (type && meta) { plain = true; litUp(); } if (!document.createElement('canvas').getContext('webgl2')) slow(); none(); });
