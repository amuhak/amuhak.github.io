import './fonts/fonts.css';
import './home.css';
import { SHOPS, LINKS } from './shops/list.js';
import { Street } from './street/street.js';
import land from './art/street/land.json';
import port from './art/street/port.json';
import toneUrl from './art/tone.bin';

const files = require.context('./art/street', true, /\.(avif|webp)$/), $ = q => document.querySelector(q), ALL = { ...SHOPS, ...LINKS }, SIX = Object.keys(SHOPS);
const still = $('#still img'), canvas = $('#live'), signs = $('#signs'), caption = $('#caption'), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, net = navigator.connection || {};
let street, view, meta, lit = new Set(), born = performance.now(); const marks = window.marks = {}, mark = k => { marks[k] ??= Math.round(performance.now()); };

const pictured = () => { $('#still').classList.add('in'); document.body.classList.add('pictured'); mark('picture'); };
if (still.complete && still.naturalWidth) pictured(); else { still.addEventListener('load', pictured, { once: true }); }

for (const [k, s] of Object.entries(ALL)) {      // real links, laid over the signs; they work without the canvas
    const a = document.createElement('a'); a.href = s.href || `projects.html#${k}`; a.dataset.k = k; a.innerHTML = '<span></span>'; a.firstChild.textContent = `${s.name}: ${s.line}`; signs.append(a);
    const show = on => { caption.classList.toggle('on', on); if (on) { caption.innerHTML = '<b></b><i style="font-style:normal"></i>'; caption.children[0].textContent = s.name; caption.children[1].textContent = s.line; } glow(k, on); };
    a.onpointerenter = () => show(true); a.onpointerleave = () => show(false); a.onfocus = () => show(true); a.onblur = () => show(false);
    a.onclick = e => { if (street && SIX.includes(k)) { e.preventDefault(); lit.has(k) ? lit.delete(k) : lit.add(k); power(k); } };
}
const base = k => lit.has(k) ? 1 : .07, city = () => .055 + .945 * Math.pow(lit.size / 6, 1.3);
function power(k) { if (!street) return; const t = street.t; if (lit.has(k) && !reduced) street.strike(k, base(k), t); else street.set(k, base(k)); street.set('city', city()); }
function glow(k, on) { if (street?.layers[k]) street.set(k, on ? (lit.has(k) ? 1.45 : .42) : base(k)); }
function place() {
    const w = innerWidth, h = innerHeight; street?.resize(w, h, Math.min(devicePixelRatio || 1, 3), 3840); if (!meta) return;
    const o = 1 / meta.over, A = meta.aspect, a = w / h, sx = Math.min(1, a / A) * o, sy = Math.min(1, A / a) * o;
    for (const e of signs.children) { const r = meta.hot[e.dataset.k]; if (!r) { e.style.display = 'none'; continue; } const p = 10; Object.assign(e.style, { display: '', left: `${(r[0] - (1 - sx) / 2) / sx * w - p}px`, top: `${(r[1] - (1 - sy) / 2) / sy * h - p}px`, width: `${(r[2] - r[0]) / sx * w + 2 * p}px`, height: `${(r[3] - r[1]) / sy * h + 2 * p}px` }); }
}
async function start() {
    view = innerWidth / innerHeight < .85 ? 'port' : 'land'; meta = view === 'port' ? port : land; place(); if (!still.complete) await new Promise(r => { still.addEventListener('load', r, { once: true }); still.addEventListener('error', r, { once: true }); });
    if (net.saveData && !/[?&]full/.test(location.search)) return;
    const type = /\.webp(\?|$)/.test(still.currentSrc) ? 'webp' : /\.avif/.test(still.currentSrc) ? 'avif' : null; if (!type) return;
    const need = Math.min(devicePixelRatio || 1, 3) * Math.max(innerWidth, innerHeight * meta.aspect) * meta.over, tier = meta.tiers.find(t => t[0] >= need * .94) || meta.tiers.at(-1);
    const load = async n => { const u = files(`./${view}-${tier[0]}/${n}.${type}`); for (let i = 0; ; i++) try { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch (e) { if (i) throw e; } };
    const tone = new Uint8Array(await (await fetch(toneUrl)).arrayBuffer()); let s;
    s = new Street(canvas, meta, tier, load, tone, { reduced }); await Promise.all(['depth', 'signs', 'name', 'city'].map(n => s.add(n))); mark('live'); street = s; window.street = s; s.set('name', 1, true); s.set('city', city(), true); place();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); canvas.classList.remove('on'); street = null; });
    let last = performance.now(), shown = false; const loop = n => { if (street !== s) return; requestAnimationFrame(loop); if (document.hidden) { last = n; return; } const dt = Math.min(.1, (n - last) / 1000); last = n; s.frame(n / 1000, dt); if (!shown) { shown = true; canvas.classList.add('on'); } }; requestAnimationFrame(loop);
    let px = 0, py = 0; addEventListener('pointermove', e => { const x = e.clientX / innerWidth, y = e.clientY / innerHeight; if (e.pointerType === 'mouse') s.mouse = [x * 2 - 1, 1 - y * 2]; if (Math.hypot(e.clientX - px, e.clientY - py) > 34 && s.ripple(x, y, .28)) { px = e.clientX; py = e.clientY; } }, { passive: true });
    addEventListener('pointerdown', e => s.ripple(e.clientX / innerWidth, e.clientY / innerHeight, .8), { passive: true });
    for (const k of SIX) { await s.add(k); s.level[k] = 0; reduced ? s.set(k, base(k)) : s.strike(k, base(k), s.t); mark(k); }
    mark('all');
}
addEventListener('resize', place); start().catch(e => { console.warn('Live street unavailable, showing the picture.', e); canvas.classList.remove('on'); });
