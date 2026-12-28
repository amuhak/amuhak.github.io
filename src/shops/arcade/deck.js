// Backlit caps. Light leaks around a cap when its letter is known to be in the word.
const P = 94, W = 1024, H = 384, keys = [], TONE = { idle: [255, 214, 160], 1: [56, 214, 255], 2: [255, 63, 49] };
['QWERTYUIOP', 'ASDFGHJKL', '>ZXCVBNM<'].forEach((row, r) => { let x = (W - P * 10) / 2 + (r === 1 ? P / 2 : 0); for (const c of row) { const w = r === 2 && /[<>]/.test(c) ? P * 1.5 : P; keys.push({ c, x: x + 5, y: 14 + r * 100, w: w - 10, h: 88 }); x += w; } });
const PLATE = { x: 262, y: 324, w: 500, h: 44 };
export function deck(canvas, reduced) {
    const g = canvas.getContext('2d', { alpha: false }), state = new Map(keys.map(k => [k.c, { level: .5, to: .5, know: -1, down: 0, hit: 0, k }])); let all = true, held = null;
    const settle = q => { q.to = q.know === 0 ? .07 : q.know > 0 ? 1 : .5; };
    function cap(q) {
        const { k, know } = q, d = q.down * 3, tone = TONE[know > 0 ? know : 'idle'], lit = Math.min(1.25, q.level + q.hit * .5), col = (a, m = 1) => `rgba(${tone.map(v => Math.min(255, v * m)).join()},${a})`, { x, w, h } = k, y = k.y + d;
        g.fillStyle = '#000'; g.fillRect(k.x - 5, k.y - 6, w + 10, h + 12); g.save(); g.beginPath(); g.rect(k.x - 5, k.y - 6, w + 10, h + 12); g.clip();
        g.shadowColor = col(Math.min(1, lit)); g.shadowBlur = 10; g.fillStyle = col((know > 0 ? .75 : .16) * lit); g.beginPath(); g.roundRect(x - 1, k.y, w + 2, h + 2, 15); g.fill(); g.shadowBlur = 0;
        const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, '#1a1b20'); f.addColorStop(.12, '#101116'); f.addColorStop(1, '#08090b'); g.fillStyle = f; g.beginPath(); g.roundRect(x + 1, y, w - 2, h - 3, 13); g.fill();
        const r = g.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, 52); r.addColorStop(0, col((know > 0 ? .34 : .1) * lit)); r.addColorStop(1, col(0)); g.fillStyle = r; g.fill();
        g.strokeStyle = 'rgba(255,240,220,.07)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x + 8, y + 5, w - 16, h - 18, 9); g.stroke();
        g.shadowColor = col(.9 * Math.min(1, lit)); g.shadowBlur = 12 * lit; g.globalAlpha = Math.min(1, .1 + lit); g.fillStyle = g.strokeStyle = know > 0 ? col(1, 1.15) : '#ffe9cd'; const cx = x + w / 2, cy = y + h / 2 - 2;
        if (/[<>]/.test(k.c)) { g.lineWidth = 4; g.lineCap = g.lineJoin = 'round'; g.beginPath(); if (k.c === '>') { g.moveTo(cx + 20, cy - 14); g.lineTo(cx + 20, cy + 6); g.lineTo(cx - 20, cy + 6); g.moveTo(cx - 9, cy - 5); g.lineTo(cx - 20, cy + 6); g.lineTo(cx - 9, cy + 17); } else { g.moveTo(cx - 24, cy); g.lineTo(cx - 8, cy - 15); g.lineTo(cx + 24, cy - 15); g.lineTo(cx + 24, cy + 15); g.lineTo(cx - 8, cy + 15); g.closePath(); g.moveTo(cx + 1, cy - 6); g.lineTo(cx + 13, cy + 6); g.moveTo(cx + 13, cy - 6); g.lineTo(cx + 1, cy + 6); } g.stroke(); }
        else { g.font = '500 42px "Oboro"'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(k.c, cx, cy + 15); }
        g.restore();
    }
    function plate() {
        const { x, y, w, h } = PLATE; g.fillStyle = '#0c0b0a'; g.beginPath(); g.roundRect(x, y, w, h, 5); g.fill(); g.strokeStyle = '#3a3128'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#463a2e'; for (const sx of [x + 15, x + w - 15]) { g.beginPath(); g.arc(sx, y + h / 2, 4, 0, 7); g.fill(); }
        g.fillStyle = '#b08d5e'; g.font = '500 20px "Oboro"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '1.5px'; g.fillText('Wordle solver, built with Arshad', x + w / 2, y + h / 2 + 1); g.letterSpacing = '0px';
    }
    return {
        canvas, get held() { return held; },
        clear() { for (const q of state.values()) { q.know = -1; settle(q); } },
        know(c, f) { const q = state.get(c); if (f > q.know) { q.know = f; settle(q); } },
        press(c) { const q = state.get(c); if (q && !reduced) q.hit = 1; },
        hold(c) { held = c; const q = state.get(c); if (q) q.hit = 1; },
        hit(u, v) { const x = u * W, y = v * H, k = keys.find(k => x >= k.x - 5 && x < k.x + k.w + 5 && y >= k.y - 6 && y < k.y + k.h + 6); return k ? k.c : x > PLATE.x && x < PLATE.x + PLATE.w && y > PLATE.y - 4 ? 'plate' : null; },
        tick(dt) {
            let drew = all; if (all) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); plate(); }
            for (const q of state.values()) {
                const hit = held === q.k.c ? 1 : q.hit > .01 ? q.hit * Math.exp(-dt * 9) : 0, near = Math.abs(q.to - q.level) < .01, level = reduced || near ? q.to : q.level + (q.to - q.level) * (1 - Math.exp(-dt * 8)), down = hit > .4 ? 1 : 0;
                if (all || hit !== q.hit || level !== q.level || q.know !== q.seen) { q.hit = hit; q.level = level; q.down = down; q.seen = q.know; cap(q); drew = true; }
            }
            all = false; return drew;
        }
    };
}
