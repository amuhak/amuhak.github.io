// The sorting machine's fluorescent display. It is given the office's record of a letter and nothing else.
const LIT = '#9dffe6', DIM = '#4fa896';
// The machine in the wide room has its words at the left of the bytes; the one a phone sees has them above.
export const SIZE = { wide: { w: 1280, h: 512 }, tall: { w: 800, h: 600 } };

export function makeSorter(reduced, sound, tall) {
    const { w: W, h: H } = SIZE[tall ? 'tall' : 'wide'], X = tall ? 32 : 420, EDGE = tall ? 32 : 40, WIDE = W - EDGE - X, make = (w = W, h = H) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const canvas = make(), g = canvas.getContext('2d', { alpha: false }), full = make(), f = full.getContext('2d', { alpha: false });
    let areas = [], held = 0, scan = 1, dirty = true, repaint = true;
    const say = (c, s, x, y, size, color, font = 'Oboro', align = 'left', w = 500, gap = 0) => { c.font = `${w} ${size}px '${font}', 'Oboro JP', monospace`; c.fillStyle = color; c.textAlign = align; c.letterSpacing = gap + 'px'; c.shadowColor = color; c.shadowBlur = color === LIT ? 10 : 0; c.fillText(s, x, y); c.shadowBlur = 0; c.letterSpacing = '0px'; };

    /** One byte is one cell, brightness by value. */
    function cells(bytes, y, h) { let s = Math.sqrt(WIDE * h / bytes.length), cols = Math.ceil(WIDE / s); while (Math.ceil(bytes.length / cols) * WIDE / cols > h) cols++; s = WIDE / cols; return Array.from(bytes, (v, i) => ({ v, x: X + (i % cols) * s, y: y + Math.floor(i / cols) * s, s: s * .86 })); }
    function cell(c, q, color, alpha) { c.globalAlpha = alpha; c.fillStyle = color; c.fillRect(q.x, q.y, q.s, q.s); c.globalAlpha = 1; }
    function paint() {
        f.fillStyle = '#000'; f.fillRect(0, 0, W, H);
        for (const a of areas) { if (a.burn >= 1) continue; a.words.forEach(([s, x, y, size, color, font, align]) => say(f, s, x, a.y + y, size, color, font, align)); for (const q of a.cells) cell(f, q, LIT, .05 + .95 * (q.v / 255) ** 1.6); }
    }
    function head(c) {
        const B = tall ? 34 : 38; c.fillStyle = '#000'; c.fillRect(0, 0, W, 92); say(c, '仕分', EDGE, 62, B, LIT, 'Oboro JP', 'left', 400, 4); say(c, 'Sorter', EDGE + (tall ? 88 : 96), 60, 30, DIM);
        say(c, '保管', W - EDGE - (tall ? 218 : 222), 62, B, held ? LIT : DIM, 'Oboro JP', 'left', 400, 4); say(c, 'Held', W - EDGE - 126, 60, 30, DIM); say(c, held, W - EDGE, 65, 46, held ? LIT : DIM, 'Oboro Mono', 'right');
        c.fillStyle = DIM; c.fillRect(EDGE, 88, W - 2 * EDGE, 1.5); if (!areas.length) { holes(c); say(c, 'Nothing held', W / 2, H / 2 + 44, tall ? 40 : 44, DIM, 'Oboro', 'center'); }
    }
    /** An empty rack: every pigeonhole dark, its number barely lit, and the tube's own glow behind the glass. */
    function holes(c) {
        const cols = tall ? 6 : 10, rows = tall ? 5 : 4, T = 104, w = (W - 2 * EDGE) / cols, h = (H - T - 20) / rows, s = c.createRadialGradient(W * .5, H * .58, 0, W * .5, H * .58, W * .62); s.addColorStop(0, 'rgba(60,170,150,.17)'); s.addColorStop(1, 'rgba(40,120,110,.05)'); c.fillStyle = s; c.fillRect(0, 92, W, H - 92);
        for (let i = 0; i < cols * rows; i++) { const x = EDGE + (i % cols) * w, y = T + Math.floor(i / cols) * h, q = c.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, 'rgba(0,0,0,.62)'); q.addColorStop(1, 'rgba(0,0,0,.12)'); c.fillStyle = q; c.fillRect(x + 5, y + 5, w - 10, h - 10); c.strokeStyle = 'rgba(79,168,150,.30)'; c.lineWidth = 1.5; c.strokeRect(x + 5, y + 5, w - 10, h - 10); if (tall ? i < 12 || i > 17 : i < 10 || i > 29 || i % 10 < 3 || i % 10 > 6) say(c, String(i + 1).padStart(2, '0'), x + 13, y + h - 14, 17, 'rgba(79,168,150,.5)', 'Oboro Mono'); }
        const e = c.createLinearGradient(W * .10, 92, W * .52, H); e.addColorStop(0, 'rgba(190,255,240,0)'); e.addColorStop(.36, 'rgba(190,255,240,.085)'); e.addColorStop(.47, 'rgba(190,255,240,.05)'); e.addColorStop(.475, 'rgba(190,255,240,0)'); e.addColorStop(.52, 'rgba(190,255,240,.04)'); e.addColorStop(.60, 'rgba(190,255,240,0)'); c.fillStyle = e; c.fillRect(0, 92, W, H - 92);
    }
    const tail = id => id.slice(-12), size = n => n.toLocaleString('en-US') + ' bytes';
    return {
        canvas,
        /** record: { from, chat, time, payload, keys: { [device]: bytes } } */
        show(record) {
            const d = new Date(record.time), now = [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
            const key = (id, i) => tall ? { y: 98 + i * 92, h: 90, words: [[`To ${tail(id)}`, X, 32, 29, LIT, 'Oboro Mono'], ['Key', W - EDGE - 176, 32, 27, DIM, 'Oboro', 'right'], [size(id && record.keys[id].length), W - EDGE, 32, 27, DIM, 'Oboro', 'right']], at: 44, deep: 42 } : { y: 104 + i * 84, h: 80, words: [[`To ${tail(id)}`, EDGE, 32, 29, LIT, 'Oboro Mono'], [`Key, ${size(record.keys[id].length)}`, EDGE, 64, 26, DIM]], at: 6, deep: 66 };
            areas = Object.entries(record.keys).map(([id, bytes], i) => { const k = key(id, i); return { id, ...k, cells: cells(bytes, k.y + k.at, k.deep), burn: 0 }; });
            areas.push(tall ? { id: '', y: 284, h: 316, cells: cells(record.payload, 284 + 84, 218), burn: 0, words: [['Letter', X, 34, 29, DIM], [size(record.payload.length), W - EDGE, 37, 40, LIT, 'Oboro', 'right'], [`From ${tail(record.from)}`, X, 70, 25, DIM, 'Oboro Mono'], [now, W - EDGE, 70, 27, LIT, 'Oboro Mono', 'right']] }
                : { id: '', y: 276, h: 236, cells: cells(record.payload, 282, 206), burn: 0, words: [['Letter', EDGE, 27, 29, DIM], [size(record.payload.length), EDGE, 70, 44, LIT], [`From ${tail(record.from)}`, EDGE, 117, 26, DIM, 'Oboro Mono'], [`Chat ${tail(record.chat)}`, EDGE, 150, 26, DIM, 'Oboro Mono'], [now, EDGE, 200, 32, LIT, 'Oboro Mono']] });
            for (const a of areas) for (const q of a.cells) q.at = (q.x - EDGE) / (W - 2 * EDGE) * .78 + Math.random() * .16;
            held = 1; scan = reduced ? 1 : 0; paint(); dirty = repaint = true; if (!reduced) sound('scan');
        },
        /** Gone from the office: '' is the letter itself. */
        burn(id) { const a = areas.find(a => a.id === id); if (!a) return; a.burn = reduced ? 1 : 1e-6; if (!id) held = 0; if (reduced) { paint(); repaint = true; } else sound('burn'); dirty = true; },
        tick(dt) {
            if (!dirty) return false; dirty = false;
            if (repaint || scan < 1) {
                scan = Math.min(1, scan + dt / 1.1); const x = W * scan; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); if (scan > 0) g.drawImage(full, 0, 0, Math.max(1, x), H, 0, 0, Math.max(1, x), H);
                if (scan < 1) { const s = g.createLinearGradient(x - 90, 0, x, 0); s.addColorStop(0, 'rgba(157,255,230,0)'); s.addColorStop(1, 'rgba(157,255,230,.5)'); g.fillStyle = s; g.fillRect(x - 90, 100, 90, H - 112); g.fillStyle = '#e8fffa'; g.fillRect(x - 3, 100, 3, H - 112); dirty = true; }
                repaint = false; head(g);
            }
            for (const a of areas) if (a.burn > 0 && a.burn < 1) {
                a.burn = Math.min(1, a.burn + dt / 1.7); dirty = true; const t = a.burn * 1.12;
                // the words on the left char first, then the front runs through the bytes
                const x = EDGE + (W - 2 * EDGE) / .78 * t; g.fillStyle = '#000'; g.fillRect(EDGE - 4, a.y, tall ? Math.max(0, x - 60) : Math.min(X - 24 - EDGE, Math.max(0, x - 60)), tall ? a.at ?? 80 : a.h);
                for (const q of a.cells) {
                    const u = t - q.at; if (u < 0 || q.gone) continue; g.fillStyle = '#000'; g.fillRect(q.x - .8, q.y - .8, q.s + 1.6, q.s + 1.6);
                    if (u > .15) { q.gone = true; continue; } const k = u / .15; cell(g, q, k < .25 ? '#fff1cf' : k < .55 ? '#ffa84b' : '#ff3f31', (.35 + .65 * q.v / 255) * (1 - k * .7));
                }
                if (a.burn >= 1) { g.fillStyle = '#000'; g.fillRect(0, a.y, W, a.h); } head(g);
            }
            if (areas.length && areas.every(a => a.burn >= 1)) { areas = []; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); head(g); }
            return true;
        },
        close() { areas = []; for (const c of [canvas, full]) c.width = c.height = 0; },
    };
}
