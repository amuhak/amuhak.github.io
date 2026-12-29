// Kasumi Optics: a ground glass that shows the Ray Tracing project's own scene, traced ray by ray on the visitor's graphics chip. Drag the lens; tap a big ball to have it made of something else.
import { Tracer } from './tracer.js';
export const surfaces = { glass: { w: 1280, h: 800 }, counter: { w: 640, h: 128 } };
export const sounds = ['glass', 'tick'];
const MADE = [['clay', [.4, .2, .1, 2]], ['glass', [1, 1, 1, 3]], ['chrome', [.7, .6, .5, 0]]], BALL = ['middle', 'far', 'near'], MOST = 4096, make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export async function open(ctx) {
    const { tall, phone, sound, say, signal } = ctx, [W, H] = tall ? [960, 1120] : [1280, 800], canvas = make(W, H), counter = make(640, 128), c = counter.getContext('2d'), gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    let T = null, plain = null, k = 1, spp = 1, slow = 0, sent = 0, fence = null, closed = false, held = null, hot = null, made = [1, 0, 2], rate = 0, wheels = [-1, -1], first = true;
    try { if (!gl) throw new Error('no WebGL2'); T = new Tracer(gl, { depth: phone ? 10 : 16 }); T.lens = tall ? [-.1, -.05] : [-.36, .02]; T.size(W, H); } catch (e) { console.warn(e); plain = make(W, H); const g = plain.getContext('2d'); g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, W, H); g.fillStyle = '#b8b2a4'; g.font = "34px 'Oboro', sans-serif"; g.textAlign = 'center'; g.fillText('This graphics chip cannot trace rays here.', W / 2, H / 2); }
    // The brass counter's drums: white figures on black, each turning to its number.
    const digits = n => String(Math.min(999999, Math.round(n))).padStart(6, '0');
    function drums() {
        const now = [T ? T.n : 0, rate / 1e6]; if (now.every((v, i) => Math.round(v) === wheels[i])) return false; wheels = now.map(Math.round); c.fillStyle = '#d8d2c4'; c.fillRect(0, 0, 640, 128);
        now.forEach((v, i) => { const x0 = 16 + i * 316; [...digits(v)].forEach((d, j) => { const x = x0 + j * 48, q = c.createLinearGradient(0, 38, 0, 116); q.addColorStop(0, '#050505'); q.addColorStop(.5, '#26241f'); q.addColorStop(1, '#050505'); c.fillStyle = q; c.fillRect(x, 38, 44, 78); c.fillStyle = '#f2ecdc'; c.font = "500 58px 'Oboro Mono', monospace"; c.textAlign = 'center'; c.fillText(d, x + 22, 97); }); c.fillStyle = '#17130d'; c.textAlign = 'left'; c.font = "500 20px 'Oboro', 'Oboro JP', sans-serif"; c.fillText(['RAYS PER PIXEL', 'MILLION RAYS A SECOND'][i], x0, 26); }); return true;
    }
    const swap = i => { made[i] = (made[i] + 1) % 3; T.look(i, MADE[made[i]][1]); T.n = 0; sound('glass'); say(`The ${BALL[i]} ball is ${MADE[made[i]][0]} now.`); }, clamp = (v, m) => Math.max(-m, Math.min(m, v)), move = (x, y) => { T.lens = [clamp(x, .86), clamp(y, .8)]; T.n = 0; };
    const controls = document.createElement('div'); controls.className = 'raytracing-controls'; if (T) BALL.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${n[0].toUpperCase()}${n.slice(1)} ball`; b.onclick = () => swap(i); controls.append(b); }); drums();
    const stop = () => { closed = true; if (T) { T.free(); T = null; } }; signal?.addEventListener('abort', stop, { once: true });
    return {
        canvas: { glass: plain || canvas, counter }, tall: !!tall, controls, further: T ? ['traced.html', 'Trace the street'] : null,
        tick(t) {
            if (closed || !T || gl.isContextLost()) return []; const out = [], now = performance.now();
            if (fence) {
                const s = gl.clientWaitSync(fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return []; gl.deleteSync(fence); fence = null; const ms = now - sent; rate += (T.w * T.h * spp / ms * 1000 - rate) * (rate ? .1 : 1);
                // as many rays a frame as this chip takes in its stride; if one a pixel is too many, fewer pixels
                if (ms > 34) { if (spp > 1) spp = Math.max(1, spp >> 1); else if (++slow > 2 && k > .3) { k *= .72; slow = 0; T.size(Math.round(W * k), Math.round(H * k)); rate = 0; } } else { slow = 0; if (ms < 19 && spp < 8 && T.n > 8) spp++; }
            }
            if (T.n < (phone ? MOST / 4 : MOST)) { T.add(T.n ? spp : Math.min(spp, 4)); T.draw(W, H); sent = now; fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); out.push('glass'); if (first) { first = false; say('A picture is being traced on the ground glass, ray by ray. Arrow keys move the lens; 1, 2 and 3 change the balls.'); } } if (drums()) out.push('counter'); return out;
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
