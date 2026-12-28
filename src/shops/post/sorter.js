// The sorting machine's fluorescent display. It is given the office's record of a letter and nothing else.
const W = 1280, H = 512, LIT = '#9dffe6', DIM = '#4fa896', X = 420, WIDE = W - 40 - X, ROWS = 4;
const make = (w = W, h = H) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export function makeSorter(reduced, sound) {
    const canvas = make(), g = canvas.getContext('2d', { alpha: false }), full = make(), f = full.getContext('2d', { alpha: false });
    let areas = [], held = 0, scan = 1, dirty = true, repaint = true;
    const say = (c, s, x, y, size, color, font = 'Oboro', align = 'left', w = 500, gap = 0) => { c.font = `${w} ${size}px '${font}', 'Oboro JP', monospace`; c.fillStyle = color; c.textAlign = align; c.letterSpacing = gap + 'px'; c.shadowColor = color; c.shadowBlur = color === LIT ? 10 : 0; c.fillText(s, x, y); c.shadowBlur = 0; c.letterSpacing = '0px'; };

    /** One byte is one cell. A key is a strip, brightness by value; the letter is hex. */
    function strip(bytes, y) { const cols = Math.ceil(bytes.length / ROWS), w = WIDE / cols; return Array.from(bytes, (v, i) => ({ v, x: X + (i % cols) * w, y: y + Math.floor(i / cols) * 13, w: w - .7, h: 11.5 })); }
    function hex(bytes, y, h) {
        let size = 34, cols, rows; do { size -= 1; cols = Math.floor((WIDE + size * .45) / (size * 1.66)); rows = Math.ceil(bytes.length / cols); } while (rows * size * 1.3 > h && size > 9);
        const w = (WIDE + size * .45) / cols; return Array.from(bytes, (v, i) => ({ v, t: v.toString(16).padStart(2, '0'), size, x: X + (i % cols) * w, y: y + Math.floor(i / cols) * size * 1.3, w: size * 1.25, h: size * 1.2 }));
    }
    function cell(c, q, color, alpha = 1) { c.globalAlpha = alpha; if (q.t) { c.font = `${q.size}px 'Oboro Mono', monospace`; c.textAlign = 'left'; c.fillStyle = color; c.fillText(q.t, q.x, q.y + q.size * .92); } else { c.fillStyle = color; c.fillRect(q.x, q.y, q.w, q.h); } c.globalAlpha = 1; }
    function side(a) { a.words.forEach(([s, y, size, color, font]) => say(f, s, 40, a.y + y, size, color, font)); }
    function paint() {
        f.fillStyle = '#000'; f.fillRect(0, 0, W, H);
        for (const a of areas) { if (a.burn >= 1) continue; side(a); f.shadowColor = LIT; f.shadowBlur = a.cells[0].t ? 7 : 0; for (const q of a.cells) cell(f, q, LIT, q.t ? .95 : .06 + .94 * q.v / 255); f.shadowBlur = 0; }
    }
    function head(c) {
        c.fillStyle = '#000'; c.fillRect(0, 0, W, 92); say(c, '仕分', 40, 62, 38, LIT, 'Oboro JP', 'left', 400, 4); say(c, 'Sorter', 136, 60, 30, DIM);
        say(c, '保管', W - 262, 62, 38, held ? LIT : DIM, 'Oboro JP', 'left', 400, 4); say(c, 'Held', W - 166, 60, 30, DIM); say(c, held, W - 40, 65, 46, held ? LIT : DIM, 'Oboro Mono', 'right');
        c.fillStyle = DIM; c.fillRect(40, 88, W - 80, 1.5);
    }
    const tail = id => id.slice(-12), size = n => n.toLocaleString('en-US') + ' bytes';
    return {
        canvas,
        /** record: { from, chat, time, payload, keys: { [device]: bytes } } */
        show(record) {
            const d = new Date(record.time), now = [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
            areas = Object.entries(record.keys).map(([id, bytes], i) => { const y = 112 + i * 78; return { id, y, h: 74, cells: strip(bytes, y), burn: 0, words: [[`To ${tail(id)}`, 23, 27, LIT, 'Oboro Mono'], [`Key, ${size(bytes.length)}`, 53, 25, DIM]] }; });
            areas.push({ id: '', y: 276, h: 236, cells: hex(record.payload, 276, 208), burn: 0, words: [['Letter', 23, 27, DIM], [size(record.payload.length), 66, 42, LIT], [`From ${tail(record.from)}`, 117, 25, DIM, 'Oboro Mono'], [`Chat ${tail(record.chat)}`, 150, 25, DIM, 'Oboro Mono'], [now, 196, 30, LIT, 'Oboro Mono']] });
            for (const a of areas) for (const q of a.cells) q.at = (q.x - 40) / (W - 80) * .78 + Math.random() * .16;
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
                const x = 40 + (W - 80) / .78 * t; g.fillStyle = '#000'; g.fillRect(36, a.y - 6, Math.min(X - 44, Math.max(0, x - 60)), a.h + 4);
                for (const q of a.cells) {
                    const u = t - q.at; if (u < 0 || q.gone) continue; g.fillStyle = '#000'; const p = q.t ? 7 : .8; g.fillRect(q.x - p, q.y - p, q.w + 2 * p, q.h + 2 * p);
                    if (u > .15) { q.gone = true; continue; } const k = u / .15; cell(g, q, k < .25 ? '#fff1cf' : k < .55 ? '#ffa84b' : '#ff3f31', q.t ? 1 - k * .75 : (.35 + .65 * q.v / 255) * (1 - k * .7));
                }
                if (a.burn >= 1) { g.fillStyle = '#000'; g.fillRect(0, a.y - 8, W, a.h + 8); } head(g);
            }
            if (areas.length && areas.every(a => a.burn >= 1)) areas = [];
            return true;
        },
        close() { areas = []; for (const c of [canvas, full]) c.width = c.height = 0; },
    };
}
