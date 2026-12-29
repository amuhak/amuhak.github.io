// Photo mode of the traced street: fly, zoom, focus, blur, brightness, shape, signs on and off, and a picture of any size to keep. Fetched only when somebody asks for it; the page's own tracer waits underneath and comes back as it was.
import './photo.css';
import signs from './art/live/signs.bin';
import mesh from './art/live/mesh.bin';
import { Air } from './live/air.js';
import { pave } from './live/cam.js';
import { Blocks } from './live/blocks.js';
import { distances } from './live/eye.js';
import { Shoot } from './live/shoot.js';
// How far today's pictures hold up from where they were taken (metres, lowest and highest corner), and how far one can zoom into them. Goes when the whole street is recorded.
const ROOM = [[-15.1, -33.3, .4], [-11.1, -26.3, 3.4]]; let LONGEST = 2.1;
const STOPS = [0, 22, 16, 11, 8, 5.6, 4, 2.8, 2, 1.4, 1, .7], NEAR = .4, FAR = 100, SHAPES = [['Window', 0], ['3 : 2', 1.5], ['4 : 3', 4 / 3], ['16 : 9', 16 / 9], ['Film, 2.39 : 1', 2.39], ['Square', 1], ['4 : 5', .8], ['2 : 3', 2 / 3], ['9 : 16', .5625]], SIZES = [[1920, 'Full HD'], [2560, '2.5K'], [3840, '4K'], [5760, '6K'], [7680, '8K']];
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
<span><button id="make" type="button">Make the picture</button><button id="reset" type="button">Start over</button><button id="hide" type="button">Hide</button><button id="done" type="button">Done</button></span>
</form>
<div id="making" role="group" aria-label="The picture" hidden><p id="far"><b></b><progress max="1" value="0" aria-label="This round"></progress></p><span><button id="stop" type="button">Stop</button><button id="save" type="button">Save as PNG</button><button id="cam2" type="button">Back to the camera</button></span></div>`;
const store = { get() { try { return JSON.parse(sessionStorage.getItem('photo')); } catch { return null; } }, set(v) { try { if (v) sessionStorage.setItem('photo', JSON.stringify(v)); else sessionStorage.removeItem('photo'); } catch { /* private windows */ } } }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sized = (l, a) => [a >= 1 ? l : l * a, a >= 1 ? l / a : l].map(v => Math.round(v / 2) * 2);
const passes = n => `${n} ${n === 1 ? 'pass' : 'passes'}`, time = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; }, metres = v => v < 10 ? v.toFixed(1) : Math.round(v);
export async function enter(L, page) {
    const { $, body, view, wait } = page; while (L.test) { L.stop = true; await page.rest(20); } const T0 = L.T, was = { cut: L.cut, held: L.held, tested: L.tested, cost: L.cost }, first = { stand: [...view.eye], turn: [...T0.turn], zoom: 1, stop: 0, focus: 8, light: 0, shape: 0, signs: true }, cam = { ...first }; let P = null, job = null, world = null, dark = null, alive = true, talk = 0;
    // which triangles, picture points and lamps belong to signs: a bit each, and a byte for a lamp
    const flags = new Uint8Array(await (await fetch(signs)).blob().then(page.unzip)), bit = i => flags[i >> 3] >> (i & 7) & 1, pics = Math.ceil(view.tris / 8), size = view.size.map(v => v / 2), many = size[0] * size[1], mask = { size, px: Uint8Array.from({ length: many }, (_, i) => bit(pics * 8 + i) * 255) }, lamps = pics + many / 8;
    const wrap = async T => { const { photo } = T.kind === 'webgpu' ? await import('./live/photo-gpu.js') : await import('./live/photo-gl.js'); return photo(T, mask); };
    const born = L.born, box = document.createElement('section'), q = s => box.querySelector(s), out = id => q(`#${id}`).previousElementSibling; L.born = 0; box.id = 'cam'; box.setAttribute('aria-label', 'Photo mode'); box.innerHTML = HTML; const say = (s, ms = 6000) => { q('#said').textContent = s; clearTimeout(talk); if (ms) talk = setTimeout(() => { q('#said').textContent = ''; }, ms); };
    try { wait.textContent = 'Setting up the camera'; P = await wrap(T0); } catch (e) { wait.textContent = ''; T0.w = 0; page.fit(); page.on(born); throw e; }
    const air = new Air(page.data(), view, distances(page.packed().D, view.size), ROOM, P.root); L.T = P; L.tested = L.held = true; L.cut = 0;
    // what the camera's knobs mean for the tracer
    const mm = () => { const a = P.w / P.h, t = P.wide(a); return 18 / Math.max(t, t / a); };      // as on a camera with film 36 mm wide
    function apply(moved = true) {
        const n = STOPS[cam.stop]; Object.assign(P, { stand: [...cam.stand], zoom: cam.zoom, focus: cam.focus, gain: 2 ** cam.light }); P.lens = n ? mm() / 2000 / n : 0; P.look(...cam.turn); cam.turn = [...P.turn]; if (moved) L.turned = true; L.dirty = true;
        const show = (id, v, words) => { const e = q(`#${id}`); if (+e.value !== v) e.value = v; e.setAttribute('aria-valuetext', words); out(id).textContent = words; };
        show('zoom', Math.round(Math.log(cam.zoom) / Math.log(LONGEST) * 100), `${Math.round(mm())} mm`); show('blur', cam.stop, n ? `f/${n}` : 'off'); show('focus', Math.round(Math.log(cam.focus / NEAR) / Math.log(FAR / NEAR) * 100), `${metres(cam.focus)} m`); show('light', cam.light, cam.light ? `${cam.light > 0 ? '+' : '−'}${Math.abs(cam.light)}` : 'as it is'); q('#shape').value = cam.shape; q('#signs').checked = cam.signs;
        const s = q('#size'), k = s.selectedIndex < 0 ? page.phone ? 0 : 2 : s.selectedIndex, words = SIZES.map(([l, n]) => `${n}, ${sized(l, P.w / P.h).join(' × ')}`); if (words.join() !== s.dataset.for) { s.dataset.for = words.join(); s.replaceChildren(...words.map((t, i) => new Option(t, i))); s.selectedIndex = k; }
    }
    const refit = () => { page.fit(); apply(); };
    L.photo = {
        cam, job: () => job,
        /** The picture's place: its shape, as large as fits above the controls, or beside them on a phone held sideways. */
        frame() { const k = q(job ? '#making' : '#knobs'), bare = body.contains('bare'), beside = k.offsetWidth < innerWidth, low = bare || beside ? 0 : k.offsetHeight, W = innerWidth - (beside && !bare ? k.offsetWidth : 0), H = Math.max(80, innerHeight - low), a = SHAPES[cam.shape][1] || W / H, [w, h] = (a > W / H ? [W, W / a] : [H * a, H]).map(Math.round), x = W - w >> 1; Object.assign(page.canvas().style, { width: `${w}px`, height: `${h}px`, left: `${x}px`, top: `${H - h >> 1}px` }); box.style.setProperty('--low', `${low}px`); box.style.setProperty('--side', `${x}px`); return [w, h]; },
        /** The page has found another way to the chip after one was lost: the camera goes on there, and so does the picture being made. */
        async back() { P = await wrap(L.T); was.cost = L.cost; L.T = P; if (world) await settle(); else if (P.dark === cam.signs && dark) P.lights(dark, true); listen(); await page.tune(P); apply(); if (job) { await job.use(P); say(`The graphics chip gave up. The picture is still here and goes on after ${passes(job.n)}.`, 0); } },
        /** The street in blocks, from its list at url (blocks.js). Nothing on the site calls this yet: it waits for the recording of the whole street, and until then a small stand-in proves it (scene/blocks.py, tests/photo.spec.js). much: { tris, pages, glows } to hold at once. */
        async street(url, much) { const W = new Blocks(new URL(url, location.href).href, much ?? (page.phone ? { tris: 4e5, pages: 10, glows: 5 } : { tris: 1.1e6, pages: 40, glows: 20 })); await W.open(); world = W; await settle(); LONGEST = 8; air.in(W); first.stand = [...W.list.start]; cam.stand = [...first.stand]; apply(); return W; },
        lost: () => job ? 'The graphics chip gave up and took the picture with it. Loading the page again starts afresh.' : undefined,
    };
    const settle = async () => { await world.give(await P.street(world, world.lit[0])); if (!cam.signs) world.sink.lights(await world.signs(false), true); }, fine = () => 2 * P.wide(P.w / P.h) / Math.max(P.w, job?.full[0] ?? 0); let asked = 0;      // the angle of one point of the picture
    // moving: keys and buttons push, the camera follows softly, walls stop it
    const held = new Set(), turning = new Set(), touch = new Map(), KEYS = { KeyW: [1, 0, 0], KeyS: [-1, 0, 0], KeyA: [0, -1, 0], KeyD: [0, 1, 0], KeyE: [0, 0, 1], KeyQ: [0, 0, -1] }, LOOK = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }; let speed = [0, 0, 0], then = 0, fast = false;
    /** d: metres forward, right and up. false: something stands there. */
    function push(d) { const { F, R } = P.toward(.5, .5), v = [0, 1, 2].map(i => F[i] * d[0] + R[i] * d[1] + (i === 2 ? d[2] : 0)), to = air.go(cam.stand, v), gone = Math.hypot(...to.map((x, i) => x - cam.stand[i])); if (gone > 1e-5) { cam.stand = to; apply(); } return gone > Math.hypot(...v) * .2; }
    const stuck = () => { const edge = cam.stand.some((v, i) => v <= air.box[0][i] + 1e-3 || v >= air.box[1][i] - 1e-3); say(edge ? 'As far as the camera goes for now.' : 'Something is in the way.', 2500); };
    const walk = now => {
        if (!alive) return; requestAnimationFrame(walk); const dt = Math.min(.25, (now - then) / 1000 || 0), way = [0, 0, 0]; then = now; if (job || !L.born) return; if (world && now - asked > 500) { asked = now; world.step(cam.stand, fine()).then(v => { if (v) { air.root = world.root; L.turned = true; } }); } for (const h of held) (KEYS[h] ?? h).forEach((v, i) => { way[i] += v; }); const soft = 1 - Math.exp(-dt * 9), k = fast ? 3.5 : 1.2; speed = speed.map((v, i) => { const s = v + (way[i] * k - v) * soft; return Math.abs(s) < .01 && !way[i] ? 0 : s; });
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
        cam.signs = on; if (world) { world.sink.lights(await world.signs(on), !on); L.turned = true; return; } if (!on && !dark) {
            say('The signs go out', 0); const m = await (await fetch(mesh)).blob().then(page.unzip), b = new Uint8Array(m), n = view.tris, o = 6 * view.points + 12 * n; for (let i = 0; i < n; i++) if (bit(i)) b[o + i] = b[o + n + i] = b[o + 2 * n + i] = 0; const w = new Worker(new URL('./live/worker.js', import.meta.url), { type: 'module' });
            dark = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message || 'worker')); w.postMessage({ mesh: m, view: { ...view, lamps: view.lamps.filter((_, i) => !flags[lamps + i]) } }, [m]); }).finally(() => w.terminate()); pave(dark, view); say('');
        } if (alive && P.dark === cam.signs) { P.lights(cam.signs ? page.data() : dark, !cam.signs); L.turned = true; }
    }
    const sign = on => light(on).catch(e => { console.warn(e); cam.signs = true; apply(); say('The signs stay on: the street did not arrive a second time.'); }); q('#signs').onchange = e => sign(e.target.checked); q('#reset').onclick = () => { Object.assign(cam, first, { stand: [...first.stand], turn: [...first.turn] }); refit(); sign(true); };
    // the picture to keep
    let lock = null, unsaved = false, saving = false; const awake = async on => { try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* a wish, not a need */ } };
    const tell = () => { if (!job) return; const n = job.n; q('#far b').textContent = `${job.full.join(' × ')}, ${n ? passes(n) : 'first pass'}, ${time(job.ms)}`; q('progress').value = job.part; q('#save').disabled = saving || !n; q('#stop').textContent = job.on ? 'Stop' : 'Go on'; };
    async function start() {
        still(); L.turning = false; while (L.turned) await page.rest(20); const k = q('#size').selectedIndex; job = new Shoot(L, sized(SIZES[k][0], P.w / P.h), () => { unsaved = true; tell(); }); q('#knobs').hidden = true; q('#making').hidden = false; body.add('making'); page.fit(); if (world) { say('Fetching the street as sharp as this picture needs it', 0); await world.settle(cam.stand, fine()); air.root = world.root; }      // from here on nothing is swapped
        const j = job; if (!j) return; try { await j.use(P); if (j !== job) return; L.job = job; store.set({ cam, size: k }); awake(true); tell(); q('#stop').focus(); say('The picture clears up while you watch. Save it whenever you like it.'); } catch (e) { console.warn(e); finish(true); say('There is not enough memory for a picture of this size. A smaller one may work.', 0); }
    }
    function finish(sure) { if (saving || !job || !sure && unsaved && job.n > 8 && !confirm('Leave without saving the picture?')) return; const j = job; L.job = job = null; j.free(); unsaved = false; store.set(null); awake(false); body.remove('making'); q('#knobs').hidden = false; q('#making').hidden = true; say(''); refit(); q('#make').focus(); }
    async function save(again) {
        const j = job; saving = true; tell(); say('Saving', 0);
        try { const f = await j.file(v => { q('progress').value = v; }), a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = `oboro-${j.full.join('x')}.png`; unsaved = saving = false; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); say(`Saved after ${passes(j.n)}, ${(f.size / 1e6).toFixed(1)} MB.${j.on ? ' It goes on clearing up.' : ''}`); }
        catch (e) { console.warn(e); for (let i = 0; !again && i < 200 && (!L.born || P.lost()); i++) await page.rest(100); if (!again && !P.lost()) return save(true); saving = false; say('Saving did not work. The picture is still here.', 0); } tell();
    }
    q('#make').onclick = start; q('#save').onclick = () => save(); q('#cam2').onclick = () => finish(); q('#stop').onclick = () => { job.on = !job.on; job.at = undefined; awake(job.on); tell(); };
    const seen = () => { if (document.hidden) { still(); if (job?.on) say('Paused: a page out of sight cannot draw.', 0); } else if (job?.on) { job.at = undefined; awake(true); say(`Paused while the page was out of sight. It goes on after ${passes(job.n)}.`); } }, stay = e => { if (job && unsaved) e.preventDefault(); }, sizes = () => requestAnimationFrame(() => { if (alive && L.born) apply(!job); });
    function leave(sure) {
        if (!alive || !sure && !L.born) return; alive = false; still(); clearTimeout(talk); L.born = 0; world?.shut(); P.leave(); L.T = Object.getPrototypeOf(P); L.photo = null; L.turning = L.turned = false; for (const [n, f] of HEAR) removeEventListener(n, f); document.removeEventListener('visibilitychange', seen); box.remove(); body.remove('photo', 'bare', 'making');
        const c = page.canvas(); c.removeAttribute('style'); c.removeAttribute('tabindex'); c.onpointermove = c.onwheel = null; Object.assign(c, hands); c.setAttribute('aria-label', label); Object.assign(L, was); L.T.turn = [...first.turn]; page.fit(); page.on(born); $('#photo').focus();
    }
    const c = page.canvas(), label = c.getAttribute('aria-label'), hands = { onpointerdown: c.onpointerdown, onpointerup: c.onpointerup, onpointercancel: c.onpointercancel }, HEAR = [['keydown', press], ['keyup', release], ['blur', still], ['beforeunload', stay], ['pagehide', () => store.set(null)], ['resize', sizes]]; for (const [n, f] of HEAR) addEventListener(n, f); document.addEventListener('visibilitychange', seen); q('#done').onclick = () => leave();
    $('main').append(box); body.add('photo'); listen(); const left = store.get(); store.set(null); if (left?.cam) Object.assign(cam, left.cam); try { await page.tune(P); } catch (e) { leave(true); throw e; } finally { wait.textContent = ''; } apply(); page.on(born); requestAnimationFrame(walk); c.focus({ preventScroll: true }); if (!cam.signs) sign(false);
    if (left) { q('#size').selectedIndex = left.size ?? 0; say('The browser closed this page while a picture was being made, and the picture is gone. The camera stands where it stood.', 0); } else say(page.phone ? 'Drag to look around, two fingers to zoom, tap what should be sharp.' : 'W A S D to move, Q and E for down and up, drag to look around, click what should be sharp.', 9000);
}
