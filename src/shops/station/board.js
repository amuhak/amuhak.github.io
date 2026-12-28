// The split-flap departure board. Each cell turns through its whole drum, one flap at a time, as the real ones do.
import { gate, results } from './data.js';
const FH = 54, DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.:-↓', STEP = .042;
const W = 1024, H = 680, CW = 42, FW = 40, X0 = 16, NAME = 10, N = NAME + 12, COL = [480, 664, 848], ROW = i => i ? 230 + (i - 1) * 62 : 126;
const SHORT = { '8K PERPLEXITY↓': '8K PPL↓', 'BFCL V3 TOOLS': 'BFCL V3', 'GPQA-DIAMOND': 'GPQA' }, INK = ['#efe9dc', '#ffb45e'];

export function makeBoard(reduced, sound) {
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = canvas.getContext('2d', { alpha: false });
    const atlas = drums(), cells = [], moving = new Set();
    for (let r = 0; r < 8; r++) for (let c = 0; c < N; c++) cells.push(cell(c < NAME ? X0 + c * CW : COL[(c - NAME) >> 2] + ((c - NAME) & 3) * CW, ROW(r), .05 * r + .012 * c));
    const clock = [0, 1, 2, 3, 4].map(i => cell(W - X0 - 5 * CW + i * CW + 3, 22, .02 * i));
    function cell(x, y, lag) { return { x, y, lag, at: 0, to: 0, ink: 0, was: 0, p: 0, wait: 0 }; }

    g.fillStyle = '#000'; g.fillRect(0, 0, W, H); print(g); for (const c of [...cells, ...clock]) still(c);

    function still(c) { g.drawImage(atlas[c.was], c.at * FW, 0, FW, FH, c.x, c.y, FW, FH); }
    function turn(c) {
        const next = (c.at + 1) % DRUM.length, m = FH / 2, a = atlas[c.was], b = atlas[c.ink], { x, y, p } = c;
        g.drawImage(b, next * FW, 0, FW, m, x, y, FW, m); g.drawImage(a, c.at * FW, m, FW, m, x, y + m, FW, m);
        const h = m * Math.abs(1 - 2 * p); if (h < 1) return;
        if (p < .5) g.drawImage(a, c.at * FW, 0, FW, m, x, y + m - h, FW, h); else g.drawImage(b, next * FW, m, FW, m, x, y + m, FW, h);
        g.fillStyle = `rgba(0,0,0,${.55 * (1 - h / m)})`; g.fillRect(x, p < .5 ? y + m - h : y + m, FW, h);
    }
    function set(list, text, ink = 0) {
        for (let i = 0; i < list.length; i++) {
            const c = list[i], to = Math.max(0, DRUM.indexOf(text[i] ?? ' ')); if (c.to === to && c.ink === ink) continue;
            c.to = to; c.ink = to ? ink : 0; c.wait = c.lag;
            if (reduced) { c.at = to; c.was = c.ink; still(c); dirty = true; } else moving.add(c);
        }
        if (moving.size && !reduced) sound('flaps');
    }
    const row = (r, a, b) => cells.slice(r * N + a, r * N + b); let dirty = true, minute = '';
    const api = {
        canvas,
        gate(i) { const s = gate[i]; set(row(0, 0, NAME), `GATE ${s.q}`); [s.toks, s.times, s.gsm].forEach((v, k) => set(row(0, NAME + 4 * k, NAME + 4 + 4 * k), v)); },
        results() { results.forEach((r, i) => { set(row(i + 1, 0, NAME), SHORT[r.name] ?? r.name); r.v.forEach((v, k) => set(row(i + 1, NAME + 4 * k, NAME + 4 + 4 * k), v, +(k === r.best))); }); },
        /** Sends one row round its drums again. */
        riffle(v) { if (reduced) return; const r = v * H < 190 ? 0 : Math.floor((v * H - 227) / 62) + 1; if (r < 0 || r > 7) return; for (const c of row(r, 0, N)) if (c.to && !moving.has(c)) { c.wait = c.lag; c.lap = true; moving.add(c); } sound('flaps'); },
        tick(dt) {
            const d = new Date(), now = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; if (now !== minute) set(clock, minute = now);
            for (const c of moving) {
                if (c.wait > 0) { c.wait -= dt; continue; }
                c.p += dt / STEP; while (c.p >= 1) { c.p -= 1; c.at = (c.at + 1) % DRUM.length; c.was = c.ink; c.lap = false; if (c.at === c.to) { c.p = 0; break; } }
                if (c.at === c.to && !c.lap && c.was === c.ink && !c.p) { still(c); moving.delete(c); } else turn(c); dirty = true;
            }
            const was = dirty; dirty = false; return was;
        },
    };
    return api;
}

/** One strip of cards per ink. */
function drums() {
    return INK.map(ink => {
        const a = Object.assign(document.createElement('canvas'), { width: FW * DRUM.length, height: FH }), g = a.getContext('2d');
        for (let i = 0; i < DRUM.length; i++) {
            const x = i * FW, m = FH / 2; let s = g.createLinearGradient(0, 0, 0, m); s.addColorStop(0, '#15171b'); s.addColorStop(1, '#22252a'); g.fillStyle = s; g.beginPath(); g.roundRect(x, 0, FW, m, [4, 4, 0, 0]); g.fill();
            s = g.createLinearGradient(0, m, 0, FH); s.addColorStop(0, '#181a1e'); s.addColorStop(1, '#101114'); g.fillStyle = s; g.beginPath(); g.roundRect(x, m, FW, m, [0, 0, 4, 4]); g.fill();
            g.fillStyle = ink; g.font = "600 46px Oboro, 'Oboro JP', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(DRUM[i], x + FW / 2, 45, FW - 6);
            g.fillStyle = '#000'; g.fillRect(x, m - .75, FW, 1.5); g.fillRect(x, m - 5, 2, 10); g.fillRect(x + FW - 2, m - 5, 2, 10); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 3, m + 1, FW - 6, 1);
        }
        return a;
    });
}
/** What is printed on the frame rather than flapped. */
function print(g) {
    const t = (s, x, y, size, color, w = 500, f = 'Oboro', align = 'left', gap = 0) => { g.font = `${w} ${size}px ${f}, 'Oboro JP', sans-serif`; g.fillStyle = color; g.textAlign = align; g.letterSpacing = `${gap}px`; g.fillText(s, x, y); g.letterSpacing = '0px'; };
    t('朧環状線', X0, 58, 42, '#ffe4bf', 400, "'Oboro JP'", 'left', 4); t('Oboro Loop Line', X0 + 202, 56, 30, '#ffe4bf', 500, 'Oboro', 'left', .5);
    const head = '#a8a294', line = (y, size, a, c) => { t(a, X0, y, size, head); c.forEach((w, i) => t(w, COL[i], y, size, head)); };
    line(114, 29, 'Exit gate', ['Tokens/s', 'vs 3 laps', 'GSM8K %']); line(216, 29, '% right. ↓ Less is better', ['6B one pass', '6B looped', '20B + RL']);
}
