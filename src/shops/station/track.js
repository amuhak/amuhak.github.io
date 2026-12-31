// What moves beyond the platform's edge: rain past the roof, and now and then a train. Both are drawn flat, side on, onto a clear pane along the edge; the engine lays the pane into the picture,
// behind the bench and whoever is waiting. Its part below the platform holds the reflection on the wet concrete. The train is opaque: `shade` takes away what is behind it. On a phone the platform is out of view, and only the light of the windows crosses the tiles.
const Y = [2.4, 11.4], Z = [-1.9, 2.8], P = 1536 / 9, W = 1536, H = Math.round((Z[1] - Z[0]) * P), CAR = 19.5, GAP = .55, CARS = 4, SPEED = 15.5, make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), z = v => (Z[1] - v) * P;
const rnd = s => () => (s = Math.imul(s ^ s >>> 15, s | 1), s ^= s + Math.imul(s ^ s >>> 7, s | 61), ((s ^ s >>> 14) >>> 0) / 4294967296);

/** One car seen from the platform, lit from inside, already smeared along its way by a sixtieth of a second. */
function car(seed, lead) {
    const w = Math.ceil(CAR * P), r = rnd(seed), c = make(w, H), g = c.getContext('2d'), m = v => v * P, box = (x, a, b, y, f) => { g.fillStyle = f; g.fillRect(m(x), z(y), m(a), m(b)); };
    const steel = g.createLinearGradient(0, z(2.62), 0, z(-1)); [[0, '#0c0f10'], [.05, '#30383a'], [.16, '#262c2e'], [.5, '#1f2527'], [.74, '#15191a'], [1, '#050607']].forEach(q => steel.addColorStop(...q)); g.fillStyle = steel; g.beginPath(); g.roundRect(m(.06), z(2.62), m(CAR - .12), m(3.42), [m(.22), m(.22), m(.05), m(.05)]); g.fill();
    for (let y = -.6; y < .5; y += .085) box(.06, CAR - .12, .012, y, 'rgba(0,0,0,.35)'); box(.06, CAR - .12, .13, .66, '#0e5c46'); box(.06, CAR - .12, .03, .50, '#0e5c46'); box(.06, CAR - .12, .07, 2.16, '#0e5c46');
    const lamp = g.createLinearGradient(0, z(1.86), 0, z(.8)); [[0, '#fff6dc'], [.10, '#ffeec6'], [.14, '#d2b688'], [.55, '#b3966a'], [1, '#4a3826']].forEach(q => lamp.addColorStop(...q));
    const pane = (x, a, y0, y1, k) => {      // a window: lit ceiling, the windows across, straps, heads
        g.save(); g.beginPath(); g.roundRect(m(x), z(y1), m(a), m(y1 - y0), m(.05)); g.clip(); g.fillStyle = lamp; g.fillRect(m(x), z(y1), m(a), m(y1 - y0)); { const far = g.createLinearGradient(0, z(1.62), 0, z(1.10)); far.addColorStop(0, 'rgba(18,24,34,.62)'); far.addColorStop(.86, 'rgba(18,24,34,.50)'); far.addColorStop(1, 'rgba(18,24,34,0)'); box(x + a * .10, a * .80, .52, 1.62, far); box(x, a, .24, 1.06, 'rgba(26,62,48,.85)'); }
        for (let i = x + .14; i < x + a; i += .27) { g.strokeStyle = 'rgba(40,30,18,.75)'; g.lineWidth = m(.012); g.beginPath(); g.moveTo(m(i), z(1.83)); g.lineTo(m(i), z(1.66)); g.stroke(); g.beginPath(); g.arc(m(i), z(1.61), m(.045), 0, 7); g.stroke(); }
        for (let i = x + r() * .5; i < x + a; i += .42 + r() * .9) { if (r() > k) continue; const up = r() < .4, h = up ? 1.42 + r() * .24 : 1.08 + r() * .10; g.fillStyle = ['#1b1512', '#22201f', '#171a22', '#2a1c16'][r() * 4 | 0]; g.beginPath(); g.ellipse(m(i), z(h), m(.095), m(.125), 0, 0, 7); g.fill(); g.beginPath(); g.roundRect(m(i - .22), z(h - .15), m(.44), m(1.1), m(.13)); g.fill(); }
        g.restore();
    };
    for (let d = 0; d < 4; d++) { const x = 1.55 + d * 4.82; box(x, 1.32, 1.92, 1.92, '#0b0d0e'); for (const s of [0, 1]) { box(x + .02 + s * .65, .63, 1.88, 1.90, '#262c2e'); pane(x + .09 + s * .65, .49, .78, 1.76, .35); } if (d < 3) for (const s of [0, 1]) { box(x + 1.55 + s * 1.62, 1.55, 1.04, 1.86, '#14181a'); pane(x + 1.59 + s * 1.62, 1.47, .86, 1.82, .75); } }
    pane(.42, .72, .9, 1.80, .3); box(CAR - 3.1, 1.0, .20, 2.06, '#120a04'); g.fillStyle = '#ff9d3c'; g.font = `600 ${m(.15)}px 'Oboro JP', sans-serif`; g.textAlign = 'center'; g.fillText('環状線', m(CAR - 2.6), z(1.90)); if (lead) box(CAR - .5, .44, .8, 1.75, '#0a0c0e');
    const o = make(w + 40, H), q = o.getContext('2d'), n = 14; for (let i = 0; i < n; i++) { q.globalAlpha = 1 / (i + 1); q.drawImage(c, i * 40 / n, 0); } c.width = 0; return o;
}
/** A sheet of falling drops that repeats downwards. */
function sheet(seed, n, len, wide, light) { const c = make(W, H), g = c.getContext('2d'), r = rnd(seed); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, l = len * (.6 + r() * .8) * P, k = light * (.45 + r() * .55); for (const s of [0, -H]) { const f = g.createLinearGradient(0, y + s, 0, y + s + l); f.addColorStop(0, 'rgba(170,200,225,0)'); f.addColorStop(1, `rgba(190,215,235,${k})`); g.strokeStyle = f; g.lineWidth = wide * (.7 + r() * .6); g.beginPath(); g.moveTo(x, y + s); g.lineTo(x - l * .05, y + s + l); g.stroke(); } } return c; }

export async function makeTrack(ctx) {
    if (ctx.phone && !ctx.tall || ctx.tall && ctx.reduced) return { canvas: {}, tick: () => [], close() {} };
    let next = 16 + Math.random() * 14, at = null; const run = CARS * (CAR + GAP);
    if (ctx.tall) {      // the windows' light over the tiles: a strip of soft panes, drawn once and pulled across
        const wall = make(96, 168), g = wall.getContext('2d', { alpha: false }), strip = make(480, 168), s = strip.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 96, 168);
        for (let x = 0; x < 480; x += 60) for (let i = 0; i < 12; i++) { s.fillStyle = `rgba(255,226,176,${.075 - .004 * i})`; s.beginPath(); s.roundRect(x + 6 - i * 1.1, 34 - i * 2.4, 40 + i * 2.2, 74 + i * 4.8, 8 + i); s.fill(); }
        return { canvas: { wall }, tick(dt) {
            if (at === null) { next -= dt; if (next > 0) return []; at = 0; } at += dt; const T = run / SPEED, e = Math.min(1, at / .7, Math.max(0, (T + .5 - at) / .7)); g.fillStyle = '#000'; g.fillRect(0, 0, 96, 168); if (at > T + .5) { at = null; next = 45 + Math.random() * 50; return ['wall']; }
            g.globalAlpha = e * e; const x = at * SPEED * 14 % 480; for (const q of [x - 480, x]) if (q < 96) g.drawImage(strip, q, 0); g.globalAlpha = 1; return ['wall'];
        }, close() { wall.width = strip.width = 0; } };
    }
    const track = make(W, H), g = track.getContext('2d', { alpha: false }), shade = make(W, H), s = shade.getContext('2d', { alpha: false }), front = make(W, H), sheets = [[sheet(3, 420, .20, 1.1, .20), 4.6, .8], [sheet(8, 170, .34, 1.8, .30), 7.4, 1.6], [sheet(5, 60, .52, 2.8, .36), 9.5, 2.4]], r = rnd(4), eaves = Array.from({ length: 22 }, () => ({ x: r() * W, p: 1.1 + r() * 2.2, o: r() * 3 })); let cars = null, wait = 0; const G = Math.round(z(0)), soft = make(160, 40), m = soft.getContext('2d', { alpha: false });
    s.fillStyle = '#fff'; s.fillRect(0, 0, W, H);
    // `front` is white where something stands before the pane: there the train takes nothing away
    const im = new Image(); im.src = new URL('./track-mask.avif', import.meta.url); im.decode().then(() => { const f = front.getContext('2d'); f.drawImage(im, 0, 0, W, H); f.globalCompositeOperation = 'difference'; f.fillStyle = '#fff'; f.fillRect(0, 0, W, H); front.ok = true; }).catch(() => { });
    function draw(t) {
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H); for (const [c, v, wind] of sheets) { const y = t * v * P % H, x = (Math.sin(t * .21 + v) * .5 - .5) * wind * 6; g.drawImage(c, x, y); g.drawImage(c, x, y - H); if (x < 0) { g.drawImage(c, x + W, y); g.drawImage(c, x + W, y - H); } }
        g.strokeStyle = 'rgba(200,222,240,.55)'; g.lineWidth = 3; g.beginPath(); for (const e of eaves) { const u = (t + e.o) % e.p, y = 4.9 * u * u * P; if (y < H) { g.moveTo(e.x, y); g.lineTo(e.x, y + 8 + u * 60); } } g.stroke();
    }
    /** What the platform mirrors: all of it upside down, and soft, since the concrete is rough. */
    function mirror() { m.drawImage(track, 0, 2 * G - H, W, H - G, 0, 0, 160, 40); g.save(); g.translate(0, 2 * G); g.scale(1, -1); g.drawImage(soft, 0, 2 * G - H, W, H - G); g.restore(); g.globalCompositeOperation = 'lighten'; g.fillStyle = '#2c2e2e'; g.fillRect(0, G, W, H - G); g.globalCompositeOperation = 'source-over'; }
    draw(0); mirror();
    return { canvas: { track, shade }, tick(dt, t) {
        if (ctx.reduced) return []; wait += dt; if (at === null) { next -= dt; if (next < 3 && !cars) cars = [car(11, true), car(23), car(37)]; if (next <= 0 && front.ok) at = 0; }
        if (wait < (at === null ? .03 : .012)) return []; const step = wait; wait = 0; draw(t); if (at === null) { mirror(); return ['track']; }
        // the train comes out of the distance (left) and runs past
        at += step; const head = at * SPEED * P, out = ['track', 'shade']; s.globalCompositeOperation = 'source-over'; s.fillStyle = '#fff'; s.fillRect(0, 0, W, H);
        const glow = g.createRadialGradient(head + 30, z(.35), 0, head + 30, z(.35), 340); glow.addColorStop(0, 'rgba(255,240,210,.55)'); glow.addColorStop(.25, 'rgba(255,232,190,.16)'); glow.addColorStop(1, 'rgba(255,232,190,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
        for (let i = 0; i < CARS; i++) { const x = head - (i + 1) * CAR * P - i * GAP * P - 20; if (x > W || x + CAR * P + 40 < 0) continue; const c = cars[i % 3]; g.drawImage(c, x, 0); s.fillStyle = '#000'; s.beginPath(); s.roundRect(x + 24, z(2.62), CAR * P - 16, H, [34, 34, 0, 0]); s.fill(); if (i) { s.fillRect(x + CAR * P + 4, z(2.2), GAP * P + 24, H); } }
        mirror(); s.globalCompositeOperation = 'lighten'; s.drawImage(front, 0, 0); if (head > (run + 10) * P) { at = null; next = 50 + Math.random() * 60; s.globalCompositeOperation = 'source-over'; s.fillStyle = '#fff'; s.fillRect(0, 0, W, H); } return out;
    }, close() { for (const c of [track, shade, front, soft, ...sheets.map(q => q[0]), ...cars || []]) c.width = c.height = 0; } };
}
