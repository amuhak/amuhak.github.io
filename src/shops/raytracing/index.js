// Kasumi Optics: a ground glass that shows the Ray Tracing project's own scene, traced ray by ray on the visitor's graphics chip. Drag the lens; tap a big ball to have it made of something else.
import { Tracer } from './tracer.js';
export const surfaces = { glass: { w: 1280, h: 800 }, counter: { w: 640, h: 128 } };
export const sounds = ['glass', 'tick'];
const MADE = [['clay', [.4, .2, .1, 2]], ['glass', [1, 1, 1, 3]], ['chrome', [.7, .6, .5, 0]]], BALL = ['middle', 'far', 'near'], MOST = 4096, make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export async function open(ctx) {
    const { tall, phone, sound, say, signal } = ctx, [W, H] = tall ? [960, 1120] : [1280, 800], canvas = make(W, H), counter = make(640, 128), c = counter.getContext('2d'), gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    let T = null, plain = null, closed = false, held = null, hot = null, made = ctx.keep?.made ?? [1, 0, 2], own = ctx.keep?.lens, rate = 0, wheels = [-1, -1], first = true;
    try { if (!gl) throw new Error('no WebGL2'); T = new Tracer(gl, { depth: phone ? 10 : 16 }); T.lens = own ?? (tall ? [-.1, -.05] : [-.36, .02]); T.size(W, H); if (ctx.keep) made.forEach((m, i) => T.look(i, MADE[m][1])); } catch (e) { console.warn(e); plain = make(W, H); const g = plain.getContext('2d'); g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, W, H); g.fillStyle = '#b8b2a4'; g.font = "34px 'Oboro', sans-serif"; g.textAlign = 'center'; g.fillText('This graphics chip cannot trace rays here.', W / 2, H / 2); }
    // The brass counter's drums: white figures on black, each turning to its number.
    const digits = n => String(Math.min(999999, Math.round(n))).padStart(6, '0');
    function drums() {
        const now = [T ? T.n : 0, rate / 1e6]; if (now.every((v, i) => Math.round(v) === wheels[i])) return false; wheels = now.map(Math.round); c.fillStyle = '#d8d2c4'; c.fillRect(0, 0, 640, 128);
        now.forEach((v, i) => { const x0 = 16 + i * 316; [...digits(v)].forEach((d, j) => { const x = x0 + j * 48, q = c.createLinearGradient(0, 38, 0, 116); q.addColorStop(0, '#050505'); q.addColorStop(.5, '#26241f'); q.addColorStop(1, '#050505'); c.fillStyle = q; c.fillRect(x, 38, 44, 78); c.fillStyle = '#f2ecdc'; c.font = "500 58px 'Oboro Mono', monospace"; c.textAlign = 'center'; c.fillText(d, x + 22, 97); }); c.fillStyle = '#17130d'; c.textAlign = 'left'; c.font = "500 20px 'Oboro', 'Oboro JP', sans-serif"; c.fillText(['RAYS PER PIXEL', 'MILLION RAYS A SECOND'][i], x0, 26); }); return true;
    }
    // how much of each frame the card spends on rays: nearly all of it, half on a laptop's battery, and less as soon as the page falls behind the screen
    let k = 1, passes = 1, cost = 0, slow = 0, full = phone ? .7 : .85, share = full, beat = 100, last = 0, gaps = [], jobs = [], busy = 0, drawn = -1, tally = 0, since = 0, began = 0; const clock = gl?.getExtension('EXT_disjoint_timer_query_webgl2'); let probing = false, probed = false, unit = 0, roof = 1, room = 'fine', loud = false, again = false, next = 0;      // room: how the room itself is doing, see tick. loud: rays are on their way
    if (!phone) navigator.getBattery?.().then(b => { const f = () => { full = b.charging ? .85 : .45; share = Math.min(share, full); }; f(); b.addEventListener('chargingchange', f, { signal }); }).catch(() => {});
    /** Clean enough? 4096 rays a pixel are; a card that is there in no time goes on for a while, so that the counter has something to count. */
    const enough = () => phone ? T.n >= MOST / 4 : T.n >= MOST && (T.n >= MOST * 16 || full < .5 || performance.now() - began > 20000);
    let still = false, check = 0;      // a dozen frames without rays, to see the screen's own pace, and when the next ones are due
    /** What the card has finished, asked once a frame. The next piece of work is sized by how long this one took on the card's own clock. */
    function reap() {
        while (T && jobs.length) {
            const [j] = jobs; if (gl.clientWaitSync(j.fence, 0, 0) === gl.TIMEOUT_EXPIRED || j.q && !gl.getQueryParameter(j.q, gl.QUERY_RESULT_AVAILABLE)) return; jobs.shift(); gl.deleteSync(j.fence); tally += T.w * T.h * j.did;
            if (!j.q) continue;
            const ms = gl.getParameter(clock.GPU_DISJOINT_EXT) ? 0 : gl.getQueryParameter(j.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(j.q); if (!ms || j.size !== T.w) continue; cost = ms / j.did; busy = ms; passes = Math.max(.08, Math.min(j.did * Math.max(.5, Math.min(2, beat * share / ms)), phone ? 8 : 512));
        }
    }
    /** A frame's worth of rays, in pieces of 8 ms at most so that others get a turn on the card in between. A slow card gets through a pass in several frames. */
    function work() {
        if (closed || !T || gl.isContextLost()) return; const j = { did: 0, size: T.w, q: clock && gl.createQuery() }; if (!T.n) began = performance.now(); else loud = true; if (j.q) gl.beginQuery(clock.TIME_ELAPSED_EXT, j.q);
        if (T.row || passes < 1 && T.n) j.did = T.add(1, Math.ceil(T.h * Math.min(1, passes))); else for (let left = Math.max(1, Math.floor(passes)), one = Math.max(1, Math.floor(8 / (cost || 8))); left > 0; left -= one) { j.did += T.add(Math.min(left, one)); gl.flush(); }
        if (j.q) gl.endQuery(clock.TIME_ELAPSED_EXT); j.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); jobs.push(j);
    }
    /** Where the browser has no such clock (iPhones): first a few frames without rays, which show how fast this room is by itself; then how long a few passes take, less the time the news of it needs. */
    async function probe(turn = 0) {
        probing = true; const all = turn < 2, alive = () => !closed && T && !gl.isContextLost(), rest = ms => new Promise(q => setTimeout(q, ms)), frame = () => new Promise(requestAnimationFrame), go = async n => { loud = true; const t = performance.now(); tally += T.w * T.h * T.add(n); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (alive() && gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - t < 2000) await rest(1); gl.deleteSync(f); return performance.now() - t; };
        while (alive() && jobs.length) { await frame(); reap(); } loud = false; let l = await frame(), g = []; for (let i = 0; i < 12 && alive(); i++) { const n = await frame(); g.push(n - l); l = n; } while (alive() && room === 'new') await frame(); if (!alive()) return; if (room === 'late') { probing = false; again = true; return; } g.sort((a, b) => a - b); beat = Math.max(6, g.slice(0, 9).reduce((a, b) => a + b, 0) / 9);
        if (all) { const one = async () => alive() ? go(1) : 0; if (T.row) await one(); const news = Math.min(await one(), await one()); let n = 1, ms = 0; while (alive() && ms < 24 && n < 32) { n *= 2; ms = await go(n) - news; } if (!alive()) return; unit = Math.max(ms, .3) / (n - 1) / (k * k); cost = unit * k * k; }
        gaps = []; roof = 1; probing = false; const later = () => { if (alive() && !probing) enough() ? next = setTimeout(later, 3000) : probe(turn + 1); }; clearTimeout(next); next = setTimeout(later, turn ? 12000 : 3000);
    }
    /** The screen's pace, and whether the page still keeps it. */
    function pace(now) {
        const gap = now - last; last = now; if (gap > 1500) { since = 0; return; }
        if (!clock) {      // the rays get what the room leaves over: less when the last frames were slower than without them, and then only slowly up to there again
            if (!probing && unit) { gaps.push(Math.min(gap, beat * 3)); if (gaps.length > 7) { if (gaps.reduce((a, b) => a + b, 0) / gaps.length > beat * 1.1) { roof = Math.max(.12, share * .9); share = Math.max(.06, share * .75); gaps = []; } else { share = Math.min(full, share + (share < roof ? .01 : .0004)); gaps.shift(); } } passes = Math.max(.08, Math.min(beat * share / cost, phone ? 8 : 512)); }
        } else {
            // a screen can change its pace (another monitor, a battery saver): a dozen frames without rays show it, every 15 s, or after 2 s where most frames come late
            const mid = () => Math.max(6, [...gaps].sort((a, b) => a - b)[gaps.length >> 1]); check ||= now + 15000; gaps.push(gap); if (gaps.length > 20) gaps.shift();
            if (still) { if (gaps.length > 14) { gaps.splice(0, 2); beat = mid(); still = false; check = now + 15000; } } else if (T.n && (now > check || now > check - 13000 && gaps.length > 9 && mid() > beat * 1.3)) { still = true; gaps = []; } else if (gaps.length > 9) beat = Math.min(beat, mid());
            if (!still) if (gap < beat * 1.6) share = Math.min(full, share + .005); else if (busy > beat * .3) share = Math.max(.25, share * .8);      // late, and the rays may be why
        }
        if (!since) { since = now; tally = 0; } else if (now - since > (rate ? 500 : 250) && tally || now - since > 4000) { const v = tally / (now - since) * 1000; rate = rate ? rate + (v - rate) * .5 : v; since = now; tally = 0; }
        // one ray a pixel must not take longer than two frames: rather fewer pixels, until there is room for more again
        if (probing) return; if (cost > 34) { slow ||= now; if (now - slow > 700 && k > .28) { k = Math.max(.28, k * Math.min(.8, Math.sqrt(24 / cost))); resize(); } } else { slow = 0; if (k < 1 && cost && cost / .52 < 18) { k = Math.min(1, k / .72); resize(); } }
    }
    const resize = () => { T.size(Math.round(W * k), Math.round(H * k)); cost = unit * k * k; slow = 0; passes = 1; drawn = -1; };
    /** A new view: it is shown whatever number of rays it has, and no dozen frames without rays go on under it. */
    const afresh = () => { T.again(); drawn = -1; if (still) { still = false; gaps = []; } };
    const swap = i => { if (!T) return; made[i] = (made[i] + 1) % 3; T.look(i, MADE[made[i]][1]); afresh(); sound('glass'); say(`The ${BALL[i]} ball is ${MADE[made[i]][0]} now.`); }, clamp = (v, m) => Math.max(-m, Math.min(m, v)), move = (x, y) => { T.lens = own = [clamp(x, .86), clamp(y, .8)]; afresh(); };
    const controls = document.createElement('div'); controls.className = 'raytracing-controls'; if (T) BALL.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${n[0].toUpperCase()}${n.slice(1)} ball`; b.onclick = () => swap(i); controls.append(b); }); drums();
    const stop = () => { closed = true; if (T) { T.free(); T = null; } }; signal?.addEventListener('abort', stop, { once: true });
    /** The chip gave up the glass: a phone was away for a while, or the driver started afresh. It is dark again, as before the picture, and the counter stands at nothing. */
    let dark = false; canvas.addEventListener('webglcontextlost', () => { if (!closed && T) { T = null; rate = 0; dark = true; controls.remove(); say('The graphics chip stopped, and the glass is dark.'); } });
    return {
        canvas: { glass: plain || canvas, counter }, tall: !!tall, keep: () => ({ made, lens: own }), controls, further: T ? ['traced.html', 'Trace the street'] : null, state: () => T && { rate, n: T.n, k, w: T.w, h: T.h, cost, passes, share, beat },
        spare: () => !!T && loud && (probing || share > (clock ? .3 : .13)),
        tick(t, dt, state = 'fine') {
            if (dark) { dark = false; drums(); return ['glass', 'counter']; }
            if (closed || !T || gl.isContextLost()) return []; const out = []; room = state;
            if (enough()) { since = 0; loud = false; } else if (state === 'late' && T.n && !probing) { reap(); loud = jobs.length > 0; again = !clock; last = performance.now(); since = 0; gaps = []; }      // the room is making itself smaller: no rays until it has found its size, then their pace is measured afresh
            else if (again) { again = false; probed = true; probe(unit ? 2 : 0); } else { pace(performance.now()); reap(); if (!clock && T.n && !probed) { probed = true; probe(); } else if (!probing && !still || !T.n) if (jobs.length < 2) { if (!T.n || !clock) work(); else setTimeout(work); } else if (clock) share = Math.max(.2, share * .97); }      // the page's own picture goes to the card first, the rays after it; only a new view is not kept waiting
            if (T.n && T.n !== drawn) { drawn = T.n; T.draw(W, H); out.push('glass'); if (first) { first = false; say('A picture is being traced on the ground glass, ray by ray. Arrow keys move the lens; 1, 2 and 3 change the balls.'); } } if (drums()) out.push('counter'); return out;
        },
        pointer(s, type, u, v) {
            if (!T || s !== 'glass') return; const a = type === 'cancel' ? null : T.at(u, v);
            if (type === 'down') { if (a === 'lens') { held = [u * 2 - 1 - T.lens[0], 1 - v * 2 - T.lens[1]]; sound('glass'); } else hot = a; } else if (type === 'move' && held) move(u * 2 - 1 - held[0], 1 - v * 2 - held[1]); else if (type === 'up' || type === 'cancel') { if (type === 'up' && !held && hot !== null && hot === a) swap(hot); held = hot = null; }
        },
        cursor(s, u, v) { if (!T || s !== 'glass') return ''; const a = T.at(u, v); return held ? 'grabbing' : a === 'lens' ? 'grab' : a === null ? '' : 'pointer'; },
        key(e) { if (!T || e.ctrlKey || e.metaKey || e.altKey) return false; const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) { move(T.lens[0] + d[0] * .05, T.lens[1] + d[1] * .06); return true; } if ('123'.includes(e.key) && e.key) { swap(+e.key - 1); return true; } return false; },
        close() { stop(); signal?.removeEventListener('abort', stop); controls.remove(); },
    };
}
