// Photo mode of the traced street: fly, zoom, focus, blur, brightness, shape, signs on and off, and a picture of any size to keep. Fetched only when somebody asks for it; the page's own tracer waits underneath and comes back as it was.
import './photo.css';
import signs from './art/live/signs.bin';
import mesh from './art/live/mesh.bin';
import depth from './art/live/sharp/depth.bin';
import veil from './art/live/sharp/signs.bin';
import depth2 from './art/live/sharp/behind/depth.bin';
import veil2 from './art/live/sharp/behind/signs.bin';
import tiles from './art/live/sharp/behind/tiles.bin';
import { Air } from './live/air.js';
import { distances } from './live/eye.js';
import { Shoot, able } from './live/shoot.js';
const FINE = require.context('./art/live/sharp', false, /\.avif$/), BEHIND = require.context('./art/live/sharp/behind', false, /\.avif$/);
// How far today's pictures hold up from where they were taken (metres, lowest and highest corner), and how far one can zoom into them. Goes when the whole street is recorded.
const ROOM = [[-15.1, -33.3, .4], [-11.1, -26.3, 3.4]], LONGEST = 2.1;
const STOPS = [0, 22, 16, 11, 8, 5.6, 4, 2.8, 2, 1.4, 1, .7], NEAR = .4, FAR = 100, SHAPES = [['Window', 0], ['3 : 2', 1.5], ['4 : 3', 4 / 3], ['16 : 9', 16 / 9], ['Film, 2.39 : 1', 2.39], ['Square', 1], ['4 : 5', .8], ['2 : 3', 2 / 3], ['9 : 16', .5625]], SIZES = [[1920, 'Full HD'], [2560, '2.5K'], [3840, '4K']], MANY = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096], USUAL = 2;
const NET = 25;      // the denoiser's work on one point, counted in samples: a guess until it has run here once
const HTML = `<div id="pad" role="group" aria-label="Move the camera"><button type="button" data-go="0 0 -1" aria-label="Down">↓</button><button type="button" data-go="1 0 0" aria-label="Forward">▲</button><button type="button" data-go="0 0 1" aria-label="Up">↑</button><button type="button" data-go="0 -1 0" aria-label="Left">◀</button><button type="button" data-go="-1 0 0" aria-label="Back">▼</button><button type="button" data-go="0 1 0" aria-label="Right">▶</button></div>
<p id="said" role="status"></p><i id="dot"></i><button id="show" type="button">Show the controls</button>
<form id="knobs" aria-label="Camera">
<label>Zoom <i aria-hidden="true"></i><input id="zoom" type="range" min="0" max="100" step="1"></label>
<label>Blur <i aria-hidden="true"></i><input id="blur" type="range" min="0" max="${STOPS.length - 1}" step="1"></label>
<label>Focus <i aria-hidden="true"></i><input id="focus" type="range" min="0" max="100" step="1"></label>
<label>Brightness <i aria-hidden="true"></i><input id="light" type="range" min="-3" max="3" step=".25"></label>
<label>Shape<select id="shape">${SHAPES.map(([n], i) => `<option value="${i}">${n}</option>`).join('')}</select></label>
<label class="tick">Signs<input id="signs" type="checkbox" role="switch" checked></label>
<label>Size<select id="size"></select></label>
<label>Samples<select id="many">${MANY.map((n, i) => `<option${i === USUAL ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
<label class="tick" hidden>Denoise<input id="tidy" type="checkbox" role="switch" checked></label>
<p id="guess"></p>
<span><button id="make" type="button">Take the picture</button><button id="reset" type="button">Start over</button><button id="hide" type="button">Hide</button><button id="done" type="button">Done</button></span>
</form>
<div id="making" role="group" aria-label="The picture" hidden><p id="far"><b></b><progress max="1" value="0" aria-label="The picture"></progress></p><label class="tick" hidden>Denoise<input id="clean" type="checkbox" role="switch"></label><span><button id="stop" type="button">Stop</button><button id="save" type="button">Save as PNG</button><button id="cam2" type="button">Back to the camera</button></span></div>`;
const store = { get() { try { return self === top && JSON.parse(sessionStorage.getItem('photo')); } catch { return null; } }, set(v) { try { if (self !== top) return; if (v) sessionStorage.setItem('photo', JSON.stringify(v)); else sessionStorage.removeItem('photo'); } catch { /* private windows */ } } }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sized = (l, a) => [a >= 1 ? l : l * a, a >= 1 ? l / a : l].map(v => Math.round(v / 2) * 2);
const passes = n => `${n} ${n === 1 ? 'sample' : 'samples'}`, time = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; }, metres = v => v < 10 ? v.toFixed(1) : Math.round(v);
export async function enter(L, page) {
    const { $, body, view, wait } = page; while (L.test) { L.stop = true; await page.rest(20); } const T0 = L.T, was = { cut: L.cut, held: L.held, tested: L.tested, cost: L.cost }, first = { stand: [...view.eye], turn: [...T0.turn], zoom: 1, stop: 0, focus: 8, light: 0, shape: 0, signs: true }, cam = { ...first }; L.tested = true; /* or the page would start its speed check in the middle of this */ let P = null, job = null, world = null, dark = null, alive = true, talk = 0;
    // which triangles, picture points and lamps belong to signs: a bit each, and a byte for a lamp
    const flags = new Uint8Array(await (await fetch(signs)).blob().then(page.unzip)), bit = i => flags[i >> 3] >> (i & 7) & 1, pics = Math.ceil(view.tris / 8), size = view.size.map(v => v / 2), many = size[0] * size[1], mask = { size, px: Uint8Array.from({ length: many }, (_, i) => bit(pics * 8 + i) * 255) }, lamps = pics + many / 8;
    const wrap = async T => { const { photo } = T.kind === 'webgpu' ? await import('./live/photo-gpu.js') : await import('./live/photo-gl.js'); return photo(T, mask); };
    /** The street twice as fine, for pictures to keep: fetched behind the knobs. Whatever it fails on, the page's own pictures stay. state: what is still to come, in bytes; true: it is in; false: it is not going to be. */
    const fine = { state: Infinity, files: null, async get() {
        const all = [...FINE.keys().map(k => [k.slice(2, -5), FINE(k)]), ...BEHIND.keys().map(k => [`${k.slice(2, -5)}2`, BEHIND(k)]), ...Object.entries({ depth, veil, depth2, veil2, tiles })], left = new Map(); return Object.fromEntries(await Promise.all(all.map(async ([k, u]) => {
            const r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); const type = r.headers.get('content-type'), d = r.body.getReader(), parts = []; left.set(k, +r.headers.get('content-length') || 0);
            for (;;) { const { done, value } = await d.read(); if (done) break; if (!alive) { d.cancel(); throw new Error('left'); } parts.push(value); left.set(k, Math.max(0, left.get(k) - value.length)); if (left.size === all.length) fine.state = [...left.values()].reduce((a, b) => a + b) + 1; } left.set(k, 0); return [k, new Blob(parts, { type })]; })));
    }, async put(P) {
        const f = fine.files, size = view.size.map(v => v * 2), [D, M, D2, M2, where] = await Promise.all([f.depth, f.veil, f.depth2, f.veil2, f.tiles].map(page.unzip)), low = [size[0], D2.byteLength / 4 / size[0] * 2], far = (a, size) => ({ size, px: distances(a, size) }), bits = (a, [w, h]) => { const b = new Uint8Array(a), size = [w / 2, h / 2]; return { size, px: Uint8Array.from({ length: size[0] * size[1] }, (_, i) => (b[i >> 3] >> (i & 7) & 1) * 255) }; };
        await P.finer({ dist: [far(D, size), far(D2, low)], mask: [bits(M, size), bits(M2, low)], tiles: { size: size.map(v => v / 32), px: new Uint16Array(where) }, pics: FINE.keys().map(k => k.slice(2, -5)).map(k => [k, ...[f[k], f[`${k}2`]].map(b => async () => { if (!alive) throw new Error('left'); return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); })]) });
    }, async load(risky) {
        const note = v => { try { if (v) localStorage.setItem('fine', v); else localStorage.removeItem('fine'); } catch { /* private windows */ } }, fell = () => { try { return Date.now() - localStorage.getItem('fine') < 864e5; } catch { return false; } };      // still there the next time: the browser gave the page up over it. A day later it may try again
        try { if (risky || (navigator.deviceMemory ?? 8) < 4 || fell()) throw new Error('too large for this device'); fine.files = await fine.get(); for (;;) { const p = P; note(Date.now()); try { await fine.put(p); } catch (e) { if (p === P && !p.lost()) throw e; while (alive && (p === P || !L.born)) await page.rest(100); if (alive) continue; } break; } if (alive) { fine.state = true; L.turned = true; } } catch (e) { if (alive) console.warn('The finer street stays away:', e.message); fine.state = false; } note();
    } };
    const born = L.born, box = document.createElement('section'), q = s => box.querySelector(s), out = id => q(`#${id}`).previousElementSibling; L.born = 0; box.id = 'cam'; box.setAttribute('aria-label', 'Photo mode'); box.innerHTML = HTML; const say = (s, ms = 6000) => { q('#said').textContent = s; clearTimeout(talk); if (ms) talk = setTimeout(() => { q('#said').textContent = ''; }, ms); };
    try { wait.textContent = 'Setting up the camera'; P = await wrap(T0); } catch (e) { wait.textContent = ''; T0.w = 0; page.fit(); page.on(born); throw e; }
    const air = new Air(page.data(), view, distances(page.packed().D, view.size), ROOM, P.root); L.T = P; L.tested = L.held = true; L.cut = 0;
    // what the camera's knobs mean for the tracer
    const mm = () => { const a = P.w / P.h, t = P.wide(a); return 18 / Math.max(t, t / a); };      // as on a camera with film 36 mm wide
    function apply(moved = true) {
        const n = STOPS[cam.stop]; Object.assign(P, { stand: [...cam.stand], zoom: cam.zoom, focus: cam.focus, gain: 2 ** cam.light }); P.lens = n ? mm() / 2000 / n : 0; P.look(...cam.turn); cam.turn = [...P.turn]; if (moved) L.turned = true; L.dirty = true;
        const show = (id, v, words) => { const e = q(`#${id}`); if (+e.value !== v) e.value = v; e.setAttribute('aria-valuetext', words); out(id).textContent = words; };
        show('zoom', Math.round(Math.log(cam.zoom) / Math.log(LONGEST) * 100), `${Math.round(mm())} mm`); show('blur', cam.stop, n ? `f/${n}` : 'off'); show('focus', Math.round(Math.log(cam.focus / NEAR) / Math.log(FAR / NEAR) * 100), `${metres(cam.focus)} m`); show('light', cam.light, cam.light ? `${cam.light > 0 ? '+' : '−'}${Math.abs(cam.light)}` : 'as it is'); q('#shape').value = cam.shape; q('#signs').checked = cam.signs;
        const s = q('#size'), k = s.selectedIndex < 0 ? page.phone ? 0 : 2 : s.selectedIndex, words = SIZES.map(([l, n]) => `${innerWidth < 480 ? '' : `${n}, `}${sized(l, P.w / P.h).join(' × ')}`); if (words.join() !== s.dataset.for) { s.dataset.for = words.join(); s.replaceChildren(...words.map((t, i) => new Option(t, i))); s.selectedIndex = k; }
    }
    const refit = () => { page.fit(); apply(); };
    L.photo = {
        cam, job: () => job, tidy, /** Out of the picture, saved or not. */ drop: () => finish(true), wrong: () => wrong, ready: () => !tidying, fine: () => fine.state,
        /** The picture's place: its shape, as large as fits above the controls, or beside them on a phone held sideways. */
        frame() { const k = q(job ? '#making' : '#knobs'), bare = body.contains('bare'), beside = k.offsetWidth < innerWidth, low = bare || beside ? 0 : k.offsetHeight, W = innerWidth - (beside && !bare ? k.offsetWidth : 0), H = Math.max(80, innerHeight - low), a = SHAPES[cam.shape][1] || W / H, [w, h] = (a > W / H ? [W, W / a] : [H * a, H]).map(Math.round), x = W - w >> 1; Object.assign(page.canvas().style, { width: `${w}px`, height: `${h}px`, left: `${x}px`, top: `${H - h >> 1}px` }); box.style.setProperty('--low', `${low}px`); box.style.setProperty('--side', `${x}px`); return [w, h]; },
        /** The page has found another way to the chip after one was lost: the camera goes on there, and so does the picture being made. */
        async back() { P = await wrap(L.T); was.cost = L.cost; L.T = P; net?.free(); net = null; if (P.dark === cam.signs && dark) P.lights(dark, true); if (fine.state === true) try { await fine.put(P); } catch (e) { console.warn(e); fine.state = false; } listen(); await page.tune(P); apply(); if (job) { await job.use(P); say(`The graphics chip gave up. The picture is still here and goes on after ${passes(job.n)}.`, 0); } },
        lost: () => job ? 'The graphics chip gave up and took the picture with it. Loading the page again starts afresh.' : undefined,
    };
    // moving: keys and buttons push, the camera follows softly, walls stop it
    const held = new Set(), turning = new Set(), touch = new Map(), KEYS = { KeyW: [1, 0, 0], KeyS: [-1, 0, 0], KeyA: [0, -1, 0], KeyD: [0, 1, 0], KeyE: [0, 0, 1], KeyQ: [0, 0, -1] }, LOOK = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }; let speed = [0, 0, 0], then = 0, fast = false;
    /** d: metres forward, right and up. false: something stands there. */
    function push(d) { const { F, R } = P.toward(.5, .5), v = [0, 1, 2].map(i => F[i] * d[0] + R[i] * d[1] + (i === 2 ? d[2] : 0)), to = air.go(cam.stand, v), gone = Math.hypot(...to.map((x, i) => x - cam.stand[i])); if (gone > 1e-5) { cam.stand = to; apply(); } return gone > Math.hypot(...v) * .2; }
    const stuck = () => { const edge = cam.stand.some((v, i) => v <= air.box[0][i] + 1e-3 || v >= air.box[1][i] - 1e-3); say(edge ? 'As far as the camera goes for now.' : 'Something is in the way.', 2500); };
    let looked = 0; const walk = now => {
        if (!alive) return; requestAnimationFrame(walk); if (now - looked > 400) { looked = now; if (job) { tell(); tidy(); } else guess(); } const dt = Math.min(.25, (now - then) / 1000 || 0), way = [0, 0, 0]; then = now; if (job || !L.born) return; for (const h of held) (KEYS[h] ?? h).forEach((v, i) => { way[i] += v; }); const soft = 1 - Math.exp(-dt * 9), k = fast ? 3.5 : 1.2; speed = speed.map((v, i) => { const s = v + (way[i] * k - v) * soft; return Math.abs(s) < .01 && !way[i] ? 0 : s; });
        const goes = speed.some(v => v); if (goes && !push(speed.map(v => v * dt)) && way.some(v => v) && dt) { speed = [0, 0, 0]; stuck(); } if (turning.size) { const s = dt * .5 / cam.zoom; for (const k of turning) cam.turn = cam.turn.map((v, i) => v + LOOK[k][i] * s); apply(); } L.turning = goes || turning.size > 0 || touch.size > 0 && L.turning;
    };
    const zoom = z => { cam.zoom = clamp(z, 1, LONGEST); apply(); };
    /** What is at this point of the picture becomes sharp. */
    function sharp(x, y) { const { d, l } = P.toward(x, y), t = air.seen(cam.stand, d); cam.focus = clamp(t < Infinity ? t / l : FAR, NEAR, FAR); apply(cam.stop > 0); say(`Sharp at ${metres(cam.focus)} m${cam.stop ? '' : '. Blur is off, so everything is sharp'}.`, 3000); }
    function listen() {
        const c = page.canvas(); c.tabIndex = 0; c.setAttribute('aria-label', 'The picture. Arrow keys turn the camera, W A S D move it, Q and E take it down and up, Enter makes the middle sharp.'); let far = 0, pinch = null; const two = () => { const [a, b] = [...touch.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
        c.onpointerdown = e => { if (!L.born || job) return; c.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 1) far = 0; pinch = touch.size === 2 ? { ...two(), zoom: cam.zoom } : null; };
        c.onpointermove = e => {
            const o = touch.get(e.pointerId); if (!o || !L.born) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; if (far + Math.hypot(dx, dy) < 5) return; far = 5; touch.set(e.pointerId, [e.clientX, e.clientY]); L.turning = true;
            if (pinch && touch.size === 2) { const t = two(); cam.zoom = clamp(pinch.zoom * t.d / pinch.d, 1, LONGEST); push([0, (pinch.x - t.x) * .006, (t.y - pinch.y) * .006]); pinch.x = t.x; pinch.y = t.y; apply(); } else if (touch.size === 1) { const k = 1.3 / Math.max(c.clientWidth, c.clientHeight) / cam.zoom; cam.turn = [cam.turn[0] - dx * k, cam.turn[1] + dy * k]; apply(); }
        };
        c.onpointerup = c.onpointercancel = e => { if (!touch.delete(e.pointerId)) return; pinch = null; if (touch.size) return; L.turning = false; if (far || e.type !== 'pointerup') return; const r = c.getBoundingClientRect(), dot = q('#dot'); sharp((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); Object.assign(dot.style, { left: `${e.clientX}px`, top: `${e.clientY}px` }); dot.className = ''; void dot.offsetWidth; dot.className = 'on'; };
        c.onwheel = e => { e.preventDefault(); if (!job && L.born) zoom(cam.zoom * Math.exp(-e.deltaY * .001)); };
    }
    const press = e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') { e.preventDefault(); if (body.contains('bare')) bare(false); else if (job) finish(); else leave(); return; } if (e.target.tagName === 'SELECT') return; if (e.code === 'KeyH') { bare(!body.contains('bare')); return; } if (job) return; fast = e.shiftKey;
        if (KEYS[e.code]) { held.add(e.code); e.preventDefault(); } else if (e.target === page.canvas()) { if (LOOK[e.key]) { turning.add(e.key); e.preventDefault(); } else if (e.key === 'Enter') sharp(.5, .5); else if (e.key === '+' || e.key === '=') zoom(cam.zoom * 1.1); else if (e.key === '-') zoom(cam.zoom / 1.1); }
    }, release = e => { fast = e.shiftKey; held.delete(e.code); turning.delete(e.key); }, still = () => { held.clear(); turning.clear(); touch.clear(); };
    for (const b of box.querySelectorAll('[data-go]')) { const d = b.dataset.go.split(' ').map(Number); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); held.add(d); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => held.delete(d); b.onclick = e => { if (!e.detail && !push(d.map(v => v * .25))) stuck(); }; b.oncontextmenu = e => e.preventDefault(); }      // detail 0: pressed by a key or a screen reader, one short step
    const bare = on => { body.toggle('bare', on); if (job) page.fit(); else refit(); q(on ? '#show' : job ? '#stop' : '#hide').focus(); }, knob = (id, f, moved = true) => { q(`#${id}`).oninput = e => { f(+e.target.value); apply(moved); }; };
    knob('zoom', v => { cam.zoom = LONGEST ** (v / 100); }); knob('blur', v => { cam.stop = v; }); knob('focus', v => { cam.focus = NEAR * (FAR / NEAR) ** (v / 100); }); knob('light', v => { cam.light = v; }, false); q('#shape').onchange = e => { cam.shape = +e.target.value; refit(); }; q('#knobs').onsubmit = e => e.preventDefault(); q('#hide').onclick = () => bare(true); q('#show').onclick = () => bare(false);
    /** Without its signs the street has other lamps: the same worker sorts it once more, with the signs' glow and lamps left out. */
    async function light(on) {
        cam.signs = on; if (!on && !dark) {
            say('The signs go out', 0); const m = await (await fetch(mesh)).blob().then(page.unzip), b = new Uint8Array(m), n = view.tris, o = 6 * view.points + 12 * n; for (let i = 0; i < n; i++) if (bit(i)) b[o + i] = b[o + n + i] = b[o + 2 * n + i] = 0; const w = new Worker(new URL('./live/worker.js', import.meta.url), { type: 'module' });
            dark = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message || 'worker')); w.postMessage({ mesh: m, view: { ...view, lamps: view.lamps.filter((_, i) => !flags[lamps + i]) } }, [m]); }).finally(() => w.terminate()); say('');
        } if (alive && P.dark === cam.signs) { P.lights(cam.signs ? page.data() : dark, !cam.signs); L.turned = true; }
    }
    const sign = on => light(on).catch(e => { console.warn(e); cam.signs = true; apply(); say('The signs stay on: the street did not arrive a second time.'); }); q('#signs').onchange = e => sign(e.target.checked); q('#reset').onclick = () => { Object.assign(cam, first, { stand: [...first.stand], turn: [...first.turn] }); refit(); sign(true); };
    // the picture to keep
    let lock = null, unsaved = false, saving = false; const awake = async on => { try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* a wish, not a need */ } };
    // how long it will take: from how fast the chip was measured with this camera, or better, from the last picture
    const known = () => { try { return +localStorage.getItem('denoise-way') || 0; } catch { return 0; } }; let rate = 0, way = Math.max(known(), L.chip?.vendor === 'qualcomm' ? 1 : 0) /* see clean.js */, wrong = [], net = null, tidying = null, fails = 0; const pace = () => rate || P.w / L.cost * .8, ratio = { get() { try { return +localStorage.getItem('denoise') || NET; } catch { return NET; } }, set(v) { try { localStorage.setItem('denoise', v); } catch { /* private windows */ } } };
    const need = ([w, h], n, clean) => w * h * (n + (clean ? ratio.get() : 0)) / pace() + 600, about = ms => ms < 1500 ? 'about a second' : ms < 55e3 ? `about ${ms < 1e4 ? Math.round(ms / 1000) : Math.round(ms / 5000) * 5} s` : ms < 54e5 ? `about ${Math.round(ms / 6e4)} min` : `about ${Math.round(ms / 36e5)} h`;
    function guess() {
        const [w, h] = sized(SIZES[q('#size').selectedIndex][0], P.w / P.h), s = `Takes ${about(need([w, h], MANY[q('#many').selectedIndex], q('#tidy').checked && !q('#tidy').parentNode.hidden))}${typeof fine.state === 'number' ? `, once the finer street is here${fine.state < Infinity ? ` (${(fine.state / 1e6).toFixed(1)} MB to go)` : ''}` : ''}`; if (q('#guess').textContent !== s) q('#guess').textContent = s;
    }
    const done = () => job.n >= job.goal, tell = () => {
        if (!job) return; const { n, part, goal, ms } = job, left = part > .03 && ms > 2000 ? ms * (1 - part) / part : need(job.full, goal * (1 - part)), b = q('#far b'), s = `${job.full.join(' × ')}, ${done() ? passes(n) : `${job.on ? Math.floor(part * goal) : n} of ${passes(goal)}`}${tidying ? `, ${tidying}` : done() ? `, ${time(ms)}` : job.on ? `, ${about(left)} left` : ', stopped'}`; if (b.textContent !== s) b.textContent = s; if (!saving && !tidying) q('progress').value = part; q('#save').disabled = saving || !n || !!tidying; q('#stop').textContent = job.on && !done() ? 'Stop' : 'Go on'; q('#stop').disabled = q('#clean').disabled = saving;
    };
    /** The picture rests, and the grain should go: a clean twin beside the plain one, which stays. again: even if there is one, for the speed test. */
    async function tidy(again) {
        const j = job, rests = () => alive && j === job && j.n > 0 && !j.pend && (!j.on || j.n >= j.goal) && q('#clean').checked; if (!j || tidying || saving || !L.born || !rests()) return; if (!again && j.tiles.every(t => t.clean)) { if (!j.clean) j.look(true); return; }
        tidying = net ? 'denoising' : 'fetching the denoiser'; tell(); try {
            if (!net) { const { Clean } = await import(/* webpackChunkName: "clean" */ './live/clean.js'); const made = await Clean.make(P, way); if (!rests()) { made.free(); return; } net = made; } tidying = 'denoising'; tell(); const ms = await net.run(j, P, v => { q('progress').value = v; }, rests);
            if (ms) { fails = 0; j.took = { make: net.took, ...ms, ...net.kind, wrong }; ratio.set(Math.round((ms.guide + ms.net) * pace() / j.full[0] / j.full[1] * 100) / 100); j.look(true); say('Denoised. The switch shows the picture with its grain, and either can be saved.'); }
        } catch (e) { console.warn(e); net?.free(); net = null; if (e.off !== undefined && way < 2) { wrong.push(e.off); way++; try { localStorage.setItem('denoise-way', way); } catch { /* private windows */ } } /* the next look at it, a moment later, takes a safer way */ else if (j === job && (++fails > 1 || !P.lost())) { q('#clean').checked = false; say('Denoising did not work here. The picture stays as it is.', 0); } } finally { tidying = null; tell(); }
    }
    async function start() {
        if (q('#make').disabled) return; still(); L.turning = false; q('#make').disabled = true; try { if (typeof fine.state === 'number') { say('The picture starts as soon as the finer street is here.', 0); while (alive && typeof fine.state === 'number') await page.rest(100); say(''); } } finally { q('#make').disabled = false; } if (!alive || job) return; while (L.turned) await page.rest(20); const k = q('#size').selectedIndex; q('#clean').checked = q('#tidy').checked && !q('#tidy').parentNode.hidden; fails = 0; job = new Shoot(L, L.photo.only /* for the tests */ ?? sized(SIZES[k][0], P.w / P.h), MANY[q('#many').selectedIndex], () => { unsaved = true; tell(); }); q('#knobs').hidden = true; q('#making').hidden = false; body.add('making'); page.fit();
        const j = job; if (!j) return; try { await j.use(P); if (j !== job) return; L.job = job; store.set({ cam, size: k, many: q('#many').selectedIndex, tidy: q('#tidy').checked }); awake(true); tell(); q('#stop').focus(); say('The picture clears up while you watch. Stop it whenever you like it.'); } catch (e) { console.warn(e); finish(true); say('There is not enough memory for a picture of this size. A smaller one may work.', 0); }
    }
    function finish(sure) { if (saving || !job || !sure && unsaved && job.n > 8 && !confirm('Leave without saving the picture?')) return; const j = job; if (j.ms > 3000 && j.part) rate = j.full[0] * j.full[1] * (j.goal * j.part) / j.ms; L.job = job = null; j.free(); unsaved = false; store.set(null); awake(false); body.remove('making'); q('#knobs').hidden = false; q('#making').hidden = true; say(''); refit(); q('#make').focus(); }
    async function save(again) {
        const j = job; saving = true; tell(); say('Saving', 0);
        try { const f = await j.file(v => { q('progress').value = v; }), a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = `oboro-${j.full.join('x')}.png`; unsaved = saving = false; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); say(`Saved after ${passes(j.n)}, ${j.clean && j.tiles.every(t => t.clean) ? 'denoised, ' : ''}${(f.size / 1e6).toFixed(1)} MB.${j.on && j.n < j.goal ? ' It goes on clearing up.' : ''}`); }
        catch (e) { console.warn(e); for (let i = 0; !again && i < 200 && (!L.born || P.lost()); i++) await page.rest(100); if (!again && !P.lost()) return save(true); saving = false; say('Saving did not work. The picture is still here.', 0); } tell();
    }
    q('#make').onclick = start; q('#save').onclick = () => save(); q('#cam2').onclick = () => finish(); q('#stop').onclick = () => { if (done()) { job.goal = Math.min(65536, job.goal * 2); job.on = true; } else job.on = !job.on; job.at = undefined; if (job.on) job.clean = false; awake(job.on); tell(); tidy(); }; q('#clean').onchange = e => { if (e.target.checked) tidy(); else job.look(false); };
    const seen = () => { if (document.hidden) { still(); if (job?.on) say('Paused: a page out of sight cannot draw.', 0); } else if (job?.on) { job.at = undefined; awake(true); say(`Paused while the page was out of sight. It goes on after ${passes(job.n)}.`); } }, stay = e => { if (job && unsaved) e.preventDefault(); }, sizes = () => requestAnimationFrame(() => { if (alive && L.born) apply(!job); });
    function leave(sure) {
        if (!alive || !sure && !L.born) return; alive = false; still(); clearTimeout(talk); L.born = 0; net?.free(); net = null; P.leave(); L.T = Object.getPrototypeOf(P); L.photo = null; L.turning = L.turned = false; for (const [n, f] of HEAR) removeEventListener(n, f); document.removeEventListener('visibilitychange', seen); box.remove(); body.remove('photo', 'bare', 'making');
        const c = page.canvas(); c.removeAttribute('style'); c.removeAttribute('tabindex'); c.onpointermove = c.onwheel = null; Object.assign(c, hands); c.setAttribute('aria-label', label); Object.assign(L, was); L.T.turn = [...first.turn]; page.fit(); page.on(born); $('#photo').focus();
    }
    const c = page.canvas(), label = c.getAttribute('aria-label'), hands = { onpointerdown: c.onpointerdown, onpointerup: c.onpointerup, onpointercancel: c.onpointercancel }, HEAR = [['keydown', press], ['keyup', release], ['blur', still], ['beforeunload', stay], ['pagehide', () => store.set(null)], ['resize', sizes]]; for (const [n, f] of HEAR) addEventListener(n, f); document.addEventListener('visibilitychange', seen); q('#done').onclick = () => leave();
    $('main').append(box); body.add('photo'); listen(); const left = store.get(); store.set(null); if (left?.cam) Object.assign(cam, left.cam); try { await page.tune(P); } catch (e) { leave(true); throw e; } finally { wait.textContent = ''; } apply(); page.on(born); requestAnimationFrame(walk); c.focus({ preventScroll: true }); if (!cam.signs) sign(false); fine.load(!!left);
    if (await able(T0)) for (const id of ['#tidy', '#clean']) q(id).parentNode.hidden = false; refit(); if (left) { q('#size').selectedIndex = Math.min(left.size ?? 0, SIZES.length - 1); q('#many').selectedIndex = left.many ?? USUAL; q('#tidy').checked = left.tidy ?? true; say('The browser closed this page while a picture was being made, and the picture is gone. The camera stands where it stood.', 0); } else say(page.phone ? 'Drag to look around, two fingers to zoom, tap what should be sharp.' : 'W A S D to move, Q and E for down and up, drag to look around, click what should be sharp.', 9000);
}
