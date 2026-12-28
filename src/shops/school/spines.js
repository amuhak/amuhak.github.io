// A shelf of notebooks, spines out. Titles are inked by the same hand as the board.
import { line } from './hand.js';
const W = 1024, H = 256, repo = 'https://github.com/amuhak/LockIn', part = p => `${repo}/tree/main/internal/${p}`;
// width, height, cover, binding tape, title, small line, link
const BOOKS = [
    [30, 214, '#5d5a52', '#44423c'], [104, 243, '#2b3c58', '#7f6a3a', 'MATH 1554', 'notes', 'https://math1554.amuhak.com/'], [86, 241, '#31435f', '#7f6a3a', 'MATH 1554', 'source', 'https://github.com/amuhak/MATH1554'], [22, 206, '#a3977c', '#7c725a'],
    [100, 236, '#2a2926', '#a54a24', 'LockIn', 'in progress', repo], [74, 225, '#33312d', '#8f4526', 'questions', '', part('question')], [70, 225, '#2d2c29', '#964622', 'mastery', '', part('mastery')], [76, 225, '#38352f', '#8a4124', 'rooms', '', part('room')], [26, 232, '#6b4a3a', '#4f3529'],
    [74, 225, '#2b2a27', '#9b4823', 'library', '', part('library')], [70, 225, '#35322d', '#874023', 'agents', '', part('agent')], [76, 225, '#2f2d2a', '#934525', 'exports', '', part('export')], [36, 204, '#978d75', '#6f664f'], [28, 228, '#4c3034', '#352023'], [46, 216, '#6f6c5b', '#504e42'],
];
export function shelf(rand) {
    const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), canvas = make(W, H), g = canvas.getContext('2d', { alpha: false }); let x = 0, dirty = true, hot = null, down = null;
    const pad = (W - BOOKS.reduce((a, b) => a + b[0], 0)) / BOOKS.length;
    const books = BOOKS.map(([w, h, cover, tape, title, small, url]) => { const b = { x: x + pad / 2, w, h, url, up: 0, art: cloth(w, h, cover, tape, title, small) }; x += w + pad; return b; });
    function cloth(w, h, cover, tape, title, small) {
        const c = make(w, h), k = c.getContext('2d'); k.fillStyle = cover; k.beginPath(); k.roundRect(0, 0, w, h, [3, 3, 1, 1]); k.fill(); k.globalCompositeOperation = 'source-atop';
        if (title) { k.fillStyle = tape; k.fillRect(0, 0, w, 26); k.fillRect(0, h - 30, w, 30); } else { k.fillStyle = tape; k.fillRect(0, h * .72, w, 7); k.fillRect(0, h * .72 + 12, w, 2); }
        for (let i = 0; i < w * h / 5; i++) { k.fillStyle = rand() < .5 ? `rgba(0,0,0,${rand() * .16})` : `rgba(255,250,235,${rand() * .1})`; rand() < .5 ? k.fillRect(rand() * w | 0, rand() * h | 0, 1, 2 + rand() * 7) : k.fillRect(rand() * w | 0, rand() * h | 0, 2 + rand() * 5, 1); }
        for (let i = 0; i < 26; i++) { k.fillStyle = `rgba(240,230,208,${.1 + rand() * .3})`; const s = rand() < .5; k.fillRect(s ? rand() < .5 ? 0 : w - 1 : rand() * w, s ? rand() * h : rand() < .6 ? 0 : h - 1, 1 + rand(), 1 + rand() * (s ? 9 : 1)); }
        const r = k.createLinearGradient(0, 0, w, 0); r.addColorStop(0, 'rgba(0,0,0,.5)'); r.addColorStop(.16, 'rgba(0,0,0,.06)'); r.addColorStop(.42, 'rgba(255,255,255,.05)'); r.addColorStop(.86, 'rgba(0,0,0,.1)'); r.addColorStop(1, 'rgba(0,0,0,.55)');
        if (title) {
            const m = Math.round(w * .13), y0 = 34, y1 = h - 38; k.save(); k.translate(w / 2, (y0 + y1) / 2); k.rotate((rand() - .5) * .014); k.fillStyle = '#d9d1bc'; k.fillRect(-w / 2 + m, (y0 - y1) / 2, w - 2 * m, y1 - y0); k.strokeStyle = 'rgba(120,60,50,.55)'; k.lineWidth = 1.5; k.strokeRect(-w / 2 + m + 4, (y0 - y1) / 2 + 4, w - 2 * m - 8, y1 - y0 - 8);
            for (let i = 0; i < 160; i++) { k.fillStyle = `rgba(110,85,50,${rand() * .13})`; k.fillRect((rand() - .5) * (w - 2 * m), (rand() - .5) * (y1 - y0), 1 + rand() * 2, 1 + rand() * 2); }
            k.rotate(Math.PI / 2); const long = y1 - y0 - 26, ink = (s, cap, y, color, lw) => { let l = line(s, cap, rand); if (l.w > long) l = line(s, cap *= long / l.w, rand); k.strokeStyle = color; k.lineCap = k.lineJoin = 'round'; for (const p of l.strokes(-l.w / 2, y + cap / 2)) { k.lineWidth = lw * (.85 + rand() * .3); k.beginPath(); for (let i = 0; i < p.length; i += 2) k.lineTo(p[i], p[i + 1]); k.stroke(); } };
            ink(title, small ? 30 : 32, small ? -11 : /[gqy]/.test(title) ? -3 : 0, '#20232c', 3.1); if (small) ink(small, 19, w * .2, '#84382a', 2.2); k.restore();
        }
        k.fillStyle = r; k.fillRect(0, 0, w, h); return c;
    }
    const wood = make(W, H); { const k = wood.getContext('2d'); k.fillStyle = '#17110d'; k.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { k.fillStyle = `rgba(${rand() < .5 ? '70,48,32' : '0,0,0'},${rand() * .22})`; k.fillRect(rand() * W - 200, rand() * H, 200 + rand() * 500, 1 + rand() * 2); } }
    return {
        canvas, at: (u, v) => { const X = u * W, Y = v * H; return books.find(b => X >= b.x && X < b.x + b.w && Y > H - b.h - 6) || null; }, hover(b) { hot = b; }, press(b) { down = b; },
        tick(dt, still) {
            for (const b of books) { const to = !b.url ? 0 : b === down ? 9 : b === hot ? 4 : 0, d = to - b.up; if (d) { b.up = still || Math.abs(d) < .1 ? to : b.up + d * Math.min(1, dt * 14); dirty = true; } }
            if (!dirty) return false; dirty = false; g.drawImage(wood, 0, 0); for (const b of books) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(b.x - 2, H - b.h - b.up + 4, b.w + 4, H); g.drawImage(b.art, b.x, H - b.h - b.up); } return true;
        },
    };
}
