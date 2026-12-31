// A tuning bench: draw a digit on the tube and the network from github.com/amuhak/BackPropagation reads it as you go.
import { network } from './brain.js';
import { image } from './ink.js';
import { write } from './hand.js';
import { tubes, plate, cells } from './metal.js';
export const surfaces = { scope: { w: 1024, h: 768 }, tubes: { w: 1280, h: 256 }, plate: { w: 640, h: 256 }, cells: { w: 1020, h: 36 } };
export const sounds = ['trace', 'strike', 'dark'];
const X = 40, Y = 64, S = 640, NX = 732, NY = 66, UY = 374, TEAL = '#3fffcd', HOLD = 5, FADE = 1.4, PAUSE = 1.8, SPAN = 1.6;

export async function open({ phone, reduced, sound, say, visit, signal }) {
    const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), net = network(await (await fetch(new URL('./net.bin', import.meta.url), { signal })).arrayBuffer());
    const scope = make(1024, 768), g = scope.getContext('2d', { alpha: false }), back = make(1024, 768), soft = make(256, 192), s = soft.getContext('2d', { alpha: false }), row = tubes(make(1280, 256)), brass = plate(make(640, 256)), cards = cells(make(1020, 36));
    const seen = make(28, 28), sg = seen.getContext('2d'), si = sg.createImageData(28, 28), maps = make(28, 280), mg = maps.getContext('2d'), mi = mg.createImageData(28, 280);
    const x = new Float32Array(784), strokes = []; let live = false, down = false, since = 0, light = 1, dirty = true, closed = false, plateNew = true, script = null, rest = 1.2, now = 0, best = -1, told = '', own = false, bag = [], beam = null, fresh = false;
    const RATE = .65, units = Array.from({ length: 10 }, () => ({ v: 0, phase: 0, spikes: [], flash: 0 }));
    graticule();

    function graticule() {
        const b = back.getContext('2d'); b.fillStyle = '#000'; b.fillRect(0, 0, 1024, 768); b.strokeStyle = b.fillStyle = TEAL; b.lineWidth = 1.5; b.globalAlpha = .13; b.beginPath();
        for (let i = 0; i <= 8; i++) { const d = i * S / 8; b.moveTo(X + d, Y); b.lineTo(X + d, Y + S); b.moveTo(X, Y + d); b.lineTo(X + S, Y + d); } b.stroke(); b.globalAlpha = .3; b.beginPath();
        for (let i = 0; i <= 40; i++) { const d = i * S / 40, l = i % 5 ? 5 : 9; b.moveTo(X + d, Y + S / 2 - l); b.lineTo(X + d, Y + S / 2 + l); b.moveTo(X + S / 2 - l, Y + d); b.lineTo(X + S / 2 + l, Y + d); } b.stroke();
        b.globalAlpha = .16; b.strokeRect(NX - 3, NY - 3, 258, 258); b.globalAlpha = .66; b.font = '19px "Oboro Mono"'; b.textBaseline = 'alphabetic'; b.fillText('28 × 28 = 784', NX - 3, 48); b.fillText('10 HIDDEN', NX - 3, 356);
        b.globalAlpha = .2; b.lineWidth = 1.5; for (let i = 0; i < 10; i++) { const [ux, uy] = place(i); b.strokeRect(ux - 2, uy - 2, 60, 60); b.beginPath(); b.moveTo(ux + 66, uy + 50); b.lineTo(ux + 124, uy + 50); b.stroke(); }
    }
    function place(i) { return [NX - 1 + (i % 2) * 130, UY + (i >> 1) * 67]; }

    // ---- the network
    function read() {
        const p = image(strokes, 90, undefined, x) && net.read(x); fresh = false;
        for (let i = 0; i < 784; i++) { si.data.set([40 + 90 * x[i] ** 3, 215, 178 + 20 * x[i], 255 * x[i] ** .8], i * 4); }
        for (let h = 0; h < 10; h++) for (let i = 0; i < 784; i++) { const c = x[i] ? net.weight(h, i) * x[i] : 0, a = Math.min(1, (Math.abs(c) * 1.6) ** .6); mi.data.set(c > 0 ? [63, 255, 205, 255 * a] : [255, 63, 49, 255 * a], (h * 784 + i) * 4); }
        sg.putImageData(si, 0, 0); mg.putImageData(mi, 0, 0); units.forEach((u, i) => { u.v = net.hidden[i]; }); row.set(net.out); if (p !== best && net.out[p] > .5) { best = p; sound('strike'); }
    }
    const tell = () => { const p = net.out.indexOf(Math.max(...net.out)), t = `The network reads ${p}, ${Math.round(net.out[p] * 100)} percent.`; if (t !== told) say(told = t); };
    const wipe = () => { strokes.length = 0; own = false; live = down = false; light = 1; best = -1; beam = null; x.fill(0); units.forEach(u => { u.v = 0; u.spikes = []; u.phase = 0; }); row.set(null); dirty = true; };

    // ---- drawing
    const line = (pts, w, a, color) => { g.lineWidth = w; g.globalAlpha = a; g.strokeStyle = color; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); if (pts.length === 1) g.lineTo(pts[0][0] + .1, pts[0][1]); g.stroke(); };
    function draw() {
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(back, 0, 0); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
        if (live) {
            for (const k of strokes) { line(k, 15, .3 * light, TEAL); line(k, 6.5, .95 * light, TEAL); line(k, 2.5, .8 * light, '#fff'); }
            if (beam) { const k = strokes.at(-1).slice(-9); for (let i = 1; i < k.length; i++) line(k.slice(i - 1, i + 1), 11, .75 * i / k.length, '#eafff8'); g.globalAlpha = 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(beam[0], beam[1], 9, 0, 7); g.fill(); }
            g.imageSmoothingEnabled = false; g.globalAlpha = light; g.drawImage(seen, NX, NY, 252, 252); g.globalCompositeOperation = 'source-over'; g.globalAlpha = .55; g.fillStyle = '#000'; for (let i = 0; i <= 28; i++) { g.fillRect(NX + i * 9 - 1, NY, 2, 252); g.fillRect(NX, NY + i * 9 - 1, 252, 2); } g.globalCompositeOperation = 'lighter';
            units.forEach((u, i) => {
                const [ux, uy] = place(i), on = Math.min(1, u.v / 9); g.globalAlpha = light * Math.min(1, .34 + .55 * on + .4 * u.flash * (u.v > 0)); g.drawImage(maps, 0, i * 28, 28, 28, ux, uy, 56, 56); if (!u.v) return;
                g.strokeStyle = TEAL; g.lineWidth = 2.4; g.globalAlpha = light * .95; g.beginPath(); for (const t of u.spikes) { const px = ux + 124 - (now - t) / SPAN * 58; if (px > ux + 65) { g.moveTo(px, uy + 49); g.lineTo(px, uy + 49 - 12 - 34 * on); } } g.stroke();
            });
            g.imageSmoothingEnabled = true;
        }
        s.globalCompositeOperation = 'copy'; s.imageSmoothingQuality = 'high'; s.drawImage(scope, 0, 0, 256, 192); s.drawImage(soft, 0, 0, 256, 192, 0, 0, 64, 48); g.imageSmoothingQuality = 'high'; g.globalAlpha = .6; g.drawImage(soft, 0, 0, 64, 48, 0, 0, 1024, 768); g.globalAlpha = 1;
    }

    // ---- the pen: a visitor's, or the bench's own
    const pen = (px, py, first) => { const p = [Math.min(X + S, Math.max(X, px)), Math.min(Y + S, Math.max(Y, py))]; if (first) strokes.push([p]); else { const k = strokes.at(-1), q = k.at(-1); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3) return; k.push(p); } beam = p; live = fresh = true; since = 0; light = 1; };
    function* hand(d, told) {
        const k = 4.7 + Math.random() * .7, ox = X + S / 2 - 50 * k, oy = Y + S / 2 - 50 * k; sound('trace');
        for (const st of write(d)) { for (let i = 0; i < st.length; i++) { pen(ox + st[i][0] * k, oy + st[i][1] * k, !i); yield .006 + .012 * Math.abs(Math.cos(i / st.length * 9)); } beam = null; yield .16; } if (told) { if (fresh) read(); tell(); }
    }
    const auto = (d, told) => { wipe(); own = true; script = hand(d, told); rest = 0; if (reduced) { while (!script.next().done); script = null; beam = null; } };
    const draught = () => { if (!bag.length) bag = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - .5); return bag.pop(); };

    // Keyboard and screen-reader path; on phones the scope itself is within reach, so it hangs inside that canvas.
    const box = document.createElement('div'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Write a digit on the scope'); box.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
    for (let d = 0; d < 10; d++) { const b = document.createElement('button'); b.type = 'button'; b.textContent = d; b.setAttribute('aria-label', `Write a ${d}`); b.onclick = () => auto(d, true); box.append(b); } if (phone) scope.append(box);

    if (reduced) auto(draught());
    const shop = {
        canvas: { scope, tubes: row.canvas, plate: brass, cells: cards.canvas }, controls: phone ? null : box,
        tick(t, dt) {
            if (closed) return []; const out = []; now += dt;
            if (script) { rest -= dt; while (script && rest <= 0) { const r = script.next(); if (r.done) { script = null; beam = null; } else rest += r.value; } dirty = true; }
            else if (!live && !reduced && (rest -= dt) <= 0) auto(draught());
            if (live && !down && !script) { since += dt; if (!reduced) { light = Math.min(1, Math.max(0, 1 - (since - HOLD) / FADE)); if (light < 1) row.dim(light); if (!light) { wipe(); sound('dark'); rest = 2.6; } } }
            if (fresh) { read(); dirty = true; }
            if (live && !reduced) { dirty = true; for (const u of units) { u.flash *= Math.exp(-dt * 9); u.phase += u.v * dt * RATE; if (u.phase >= 1) { u.phase %= 1; u.spikes.push(now); u.flash = 1; if (u.spikes.length > 40) u.spikes.shift(); } } }
            else if (live && dirty) for (const u of units) u.spikes = u.v ? Array.from({ length: Math.min(30, u.v * RATE * SPAN | 0) }, (_, i) => now - (i + .5) / (u.v * RATE)) : [];
            if (dirty) { dirty = false; draw(); out.push('scope'); } if (row.tick(dt, reduced)) out.push('tubes'); if (cards.tick(net.hidden, live ? light : 0)) out.push('cells'); if (plateNew) { plateNew = false; out.push('plate'); } return out;
        },
        pointer(surface, type, u, v) {
            if (surface === 'plate') { if (type === 'up') visit('https://github.com/amuhak/BackPropagation'); return; } if (surface !== 'scope') return; const px = u * 1024, py = v * 768;
            if (type === 'down') { if (px > X + S + 24) return; if (own || !live || since > PAUSE) wipe(); script = null; down = true; sound('trace'); pen(px, py, true); }
            else if (down && type === 'move') pen(px, py); else if (down) { down = false; beam = null; since = 0; dirty = true; if (type === 'up') { if (fresh) read(); tell(); } }
        },
        cursor: (surface, u) => surface === 'scope' && u * 1024 < X + S + 24 ? 'crosshair' : surface === 'plate' ? 'pointer' : '',
        key(e) { if (e.ctrlKey || e.metaKey || e.altKey || !/^[0-9]$/.test(e.key)) return false; auto(+e.key, true); return true; },
        close() { if (closed) return; closed = true; script = null; box.remove(); for (const c of [scope, back, soft, seen, maps, row.canvas, brass, cards.canvas, ...row.sprites]) c.width = c.height = 0; }
    };
    signal?.addEventListener('abort', shop.close, { once: true }); if (signal?.aborted) shop.close(); return shop;
}
