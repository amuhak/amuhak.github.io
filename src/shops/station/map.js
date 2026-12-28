// The lit line map: 4 prelude layers, a loop of 20 shared layers, a gate, 4 coda layers. Schematic: one train is one token,
// and its number of laps is drawn from the measured exit shares at the chosen threshold.
import { gate, layers } from './data.js';
const S = 1024, CX = 512, CY = 412, R = [344, 316, 288], Y = 780, GW = 92, LAP = ['#3fffcd', '#ffa84b', '#ff3f31'], PACE = 7.4, HEAD = .854, DIAL = 198;
const TAU = Math.PI * 2, EDGE = 28 * TAU / 360, STOP = i => TAU / 4 - EDGE - i * (TAU - 2 * EDGE) / 19; // canvas angle of core stop i, counterclockwise from the gate
const QS = gate.map(s => +s.q), dialAt = q => (150 + (q - .5) * 480) * TAU / 360;
export const DEPART = { x: 64, y: 912, w: 236, h: 68 }, EXIT = { x: 800, y: 912, w: 160, h: 68 };

export function makeMap(reduced, sound, arrive) {
    const make = () => Object.assign(document.createElement('canvas'), { width: S, height: S });
    const canvas = make(), g = canvas.getContext('2d', { alpha: false }), base = make(), b = base.getContext('2d'), glow = {};
    for (const c of ['#ffffff', ...LAP]) { const s = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), q = s.getContext('2d'), r = q.createRadialGradient(48, 48, 0, 48, 48, 48); r.addColorStop(0, c + '88'); r.addColorStop(.35, c + '2a'); r.addColorStop(1, c + '00'); q.fillStyle = r; q.fillRect(0, 0, 96, 96); glow[c] = s; }
    let set = 0, knob = QS[0], trains = [], log = [], lamp = null, dirty = true, press = 0;

    // ---- where a train is after s layers. prelude 0..4, then each lap 21.5 (1.5 in the gate), then the coda
    const LAPLEN = layers.core + 1.5, x0 = 74, dx = 82;
    function place(s, laps) {
        if (s < layers.prelude + .5) return [x0 + (s - .5) * dx, Y, 0];
        s -= layers.prelude + .75; const n = Math.floor(s / LAPLEN);
        if (s < 0 || n >= laps) { const u = s < 0 ? 0 : s - laps * LAPLEN; return s < 0 ? [CX - GW, Y, 0] : [CX + GW + (u - .3) * dx, Y, laps - 1]; }
        const f = s - n * LAPLEN; if (f < .75 || f > LAPLEN - .75) return null; // inside the gate
        const a = STOP(0) - (f - 1.25) * (TAU - 2 * EDGE) / 19; return [CX + R[n] * Math.cos(a), CY + R[n] * Math.sin(a), n, a];
    }
    const total = laps => layers.prelude + .75 + laps * LAPLEN + layers.coda + 1.6;

    function text(c, s, x, y, size, color, w = 500, align = 'left', gap = 0) { c.font = `${w} ${size}px Oboro, 'Oboro JP', sans-serif`; c.fillStyle = color; c.textAlign = align; c.letterSpacing = gap + 'px'; c.fillText(s, x, y); c.letterSpacing = '0px'; }
    const jp = (c, s, x, y, size, color, align = 'left', gap = 0) => { c.font = `${size}px 'Oboro JP', sans-serif`; c.fillStyle = color; c.textAlign = align; c.letterSpacing = gap + 'px'; c.fillText(s, x, y); c.letterSpacing = '0px'; };
    function lit(c, color, width, blur, path) { c.save(); c.lineCap = 'round'; c.strokeStyle = color; c.lineWidth = width; c.shadowColor = color; c.shadowBlur = blur; c.beginPath(); path(c); c.stroke(); c.restore(); }

    function paintBase() {
        b.fillStyle = '#000'; b.fillRect(0, 0, S, S);
        const v = b.createRadialGradient(CX, CY, 60, CX, CY, 640); v.addColorStop(0, '#0b0f13'); v.addColorStop(1, '#030405'); b.fillStyle = v; b.fillRect(0, 0, S, S);
        jp(b, '朧環状線', 52, 78, 40, '#ffe4bf', 'left', 3); text(b, 'Loop Line', 52, 114, 26, '#a89b86'); jp(b, '環状', S - 48, 78, 40, '#eef2f4', 'right', 4); text(b, '20 layers,', S - 52, 114, 26, '#9aa1a6', 500, 'right'); text(b, 'shared', S - 52, 144, 26, '#9aa1a6', 500, 'right');
        // tracks
        lit(b, '#8d959b', 9, 6, c => { c.moveTo(-20, Y); c.lineTo(S + 20, Y); });
        LAP.forEach((k, i) => { b.globalAlpha = .46; lit(b, k, 9, 9, c => c.arc(CX, CY, R[i], 0, TAU)); b.globalAlpha = 1; });
        // core stops: one platform across all three laps, because the layers are the same
        for (let i = 0; i < layers.core; i++) {
            const a = STOP(i), c = Math.cos(a), s = Math.sin(a);
            lit(b, '#000', 21, 0, p => { p.moveTo(CX + (R[2] - 4) * c, CY + (R[2] - 4) * s); p.lineTo(CX + (R[0] + 4) * c, CY + (R[0] + 4) * s); });
            lit(b, '#e9eef0', 15, 3, p => { p.moveTo(CX + (R[2] - 4) * c, CY + (R[2] - 4) * s); p.lineTo(CX + (R[0] + 4) * c, CY + (R[0] + 4) * s); });
            lit(b, '#0a0c0e', 9, 0, p => { p.moveTo(CX + (R[2] - 4) * c, CY + (R[2] - 4) * s); p.lineTo(CX + (R[0] + 4) * c, CY + (R[0] + 4) * s); });
            b.textBaseline = 'middle'; text(b, i + 4, CX + (R[0] + 36) * c, CY + (R[0] + 36) * s, 20, '#8b9196', 500, 'center'); b.textBaseline = 'alphabetic';
        }
        for (let i = 0; i < 8; i++) { const x = i < 4 ? x0 + (i + .5) * dx : S - x0 - (7.5 - i) * dx; b.fillStyle = '#e9eef0'; b.beginPath(); b.arc(x, Y, 13, 0, TAU); b.fill(); b.fillStyle = '#0a0c0e'; b.beginPath(); b.arc(x, Y, 8, 0, TAU); b.fill(); text(b, i < 4 ? i : i + 20, x, Y + 42, 20, '#8b9196', 500, 'center'); }
        jp(b, '序奏', 64, Y + 100, 40, '#eef2f4', 'left', 4); text(b, 'Prelude', 164, Y + 97, 27, '#eef2f4');
        jp(b, '終結', 960 - 4, Y + 100, 40, '#eef2f4', 'right', 4); text(b, 'Coda', 860, Y + 97, 27, '#eef2f4', 500, 'right');
        // exit sign, as in any Japanese station: black on yellow
        b.fillStyle = '#ffd23a'; b.beginPath(); b.roundRect(EXIT.x, EXIT.y, EXIT.w, EXIT.h, 6); b.fill(); jp(b, '出口', EXIT.x + 16, EXIT.y + 47, 36, '#111'); text(b, 'Exit', EXIT.x + 98, EXIT.y + 45, 25, '#111', 600);
        text(b, 'One train, one token. Laps drawn from measured exits, GSM8K, n = 1,319', CX, 1008, 18, '#82888d', 500, 'center');
    }

    function face() { // the dial in the middle
        g.lineCap = 'butt'; const s = gate[set], a0 = dialAt(.5), a1 = dialAt(1), at = dialAt(knob);
        g.strokeStyle = '#2a3035'; g.lineWidth = 5; g.beginPath(); g.arc(CX, CY, DIAL, a0, a1); g.stroke();
        g.strokeStyle = '#ffe4bf'; g.beginPath(); g.arc(CX, CY, DIAL, a0, Math.max(a0 + .001, at)); g.stroke();
        g.textBaseline = 'middle';
        QS.forEach((q, i) => { const a = dialAt(q), c = Math.cos(a), n = Math.sin(a), on = i === set; g.fillStyle = on ? '#ffe4bf' : '#59626a'; g.beginPath(); g.arc(CX + DIAL * c, CY + DIAL * n, 7, 0, TAU); g.fill(); text(g, gate[i].q, CX + (DIAL + 50) * c, CY + (DIAL + 50) * n, 23, on ? '#ffe4bf' : '#8b9196', on ? 600 : 500, 'center'); });
        g.textBaseline = 'alphabetic';
        const kx = CX + DIAL * Math.cos(at), ky = CY + DIAL * Math.sin(at); g.fillStyle = '#000'; g.beginPath(); g.arc(kx, ky, 19, 0, TAU); g.fill(); g.fillStyle = '#ffe4bf'; g.beginPath(); g.arc(kx, ky, 14, 0, TAU); g.fill();
        jp(g, '開門', CX, CY - 106, 30, '#ffe4bf', 'center', 6); text(g, 'Gate opens at confidence', CX, CY - 72, 22, '#b3aa9a', 500, 'center');
        text(g, s.q, CX, CY + 32, 112, '#fff3df', 300, 'center', -3);
        s.exits.forEach((p, i) => { const x = CX + (i - 1) * 108; text(g, (p % 100 ? p.toFixed(1) : p) + '%', x, CY + 88, 30, p ? LAP[i] : '#4a5157', 600, 'center'); text(g, `${i + 1} lap${i ? 's' : ''}`, x, CY + 117, 21, '#9aa1a6', 500, 'center'); });
    }
    function gateBox() {
        const open = lamp?.open, on = lamp && lamp.t > 0, k = on ? Math.min(1, lamp.t * 3) : 0, x = CX - GW, y = 688, w = 2 * GW, h = 124, c = open ? '#61ff82' : LAP[Math.min(2, lamp?.lap ?? 0)];
        g.fillStyle = '#050607'; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); g.strokeStyle = '#e9eef0'; g.lineWidth = 4; g.stroke();
        jp(g, '門', CX - 30, y + 60, 46, '#eef2f4', 'center'); text(g, 'Gate', CX + 34, y + 56, 27, '#eef2f4', 500, 'center');
        g.fillStyle = '#171b1e'; g.beginPath(); g.roundRect(x + 18, y + 82, w - 36, 22, 4); g.fill();
        if (k) { g.globalAlpha = k; g.fillStyle = c; g.beginPath(); if (open) g.roundRect(x + 18, y + 82, w - 36, 22, 4); else for (let i = 0; i < 5; i++) g.roundRect(x + 18 + i * 31, y + 82, 24, 22, 4); g.fill(); g.globalCompositeOperation = 'lighter'; g.drawImage(glow[open ? LAP[0] : c], x - 30, y + 30, w + 60, 126); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    }
    function train(t) {
        const p = place(t.s, t.laps), lap = p?.[2] ?? t.lap; t.lap = lap; const color = t.s < layers.prelude + 1 ? '#ffffff' : LAP[lap];
        if (p?.[3] !== undefined) { g.globalAlpha = .9; g.strokeStyle = color; g.lineWidth = 9; g.beginPath(); const tail = Math.min(STOP(0) + EDGE * .55, p[3] + .9); const grad = 6; for (let i = 0; i < grad; i++) { g.globalAlpha = .9 * (1 - i / grad); g.beginPath(); g.arc(CX, CY, R[lap], p[3] + (tail - p[3]) * i / grad, p[3] + (tail - p[3]) * (i + 1) / grad); g.stroke(); } g.globalAlpha = 1; }
        const at = [0, .16, .32, .36, .52, .68, .72, .88, 1.04].map(d => place(t.s - d, t.laps)); // three cars, each bent once
        g.lineCap = g.lineJoin = 'round';
        for (const [w, c] of [[20, '#000'], [13, '#fff']]) for (let i = 0; i < 9; i += 3) { const q = at.slice(i, i + 3); if (q.some(x => !x) || Math.hypot(q[0][0] - q[2][0], q[0][1] - q[2][1]) > 60) continue; g.strokeStyle = c; g.lineWidth = w; g.lineCap = w > 13 ? 'round' : 'butt'; g.beginPath(); q.forEach(x => g.lineTo(x[0], x[1])); g.stroke(); }
        if (p) { g.globalCompositeOperation = 'lighter'; g.drawImage(glow[color], p[0] - 70, p[1] - 70, 140, 140); g.globalCompositeOperation = 'source-over'; }
    }
    function arrivals() {
        const n = 20, w = 19, x = CX - (n - 1) * w / 2; jp(g, '到着', CX, 888, 24, '#9aa1a6', 'center', 4);
        for (let i = 0; i < n; i++) { const l = log[i]; g.fillStyle = l === undefined ? '#1a1f23' : LAP[l - 1]; g.beginPath(); g.roundRect(x + i * w - 6, 912 + (l === undefined ? 40 : 60 - 20 * l), 12, l === undefined ? 4 : 4 + 20 * l - 4, 2); g.fill(); }
    }
    function button() { const d = DEPART, k = press > 0; g.fillStyle = k ? '#d6ffde' : '#123018'; g.strokeStyle = '#61ff82'; g.lineWidth = 3; g.beginPath(); g.roundRect(d.x, d.y, d.w, d.h, 34); g.fill(); g.stroke(); jp(g, '発車', d.x + 30, d.y + 47, 36, k ? '#123018' : '#8dffa4'); text(g, 'Depart', d.x + 118, d.y + 45, 26, k ? '#123018' : '#8dffa4', 600); }
    function draw() { g.drawImage(base, 0, 0); face(); for (const t of trains) train(t); gateBox(); arrivals(); button(); }

    paintBase();
    const pick = () => { const e = gate[set].exits; let u = Math.random() * (e[0] + e[1] + e[2]); return (u -= e[0]) < 0 ? 1 : (u -= e[1]) < 0 ? 2 : 3; };
    function land(laps, mine) { if (log.length === 20) log = []; log.push(laps); dirty = true; if (mine) arrive(laps); }
    let queue = 0, asked = 0, gap = 0;
    return {
        canvas,
        get busy() { return trains.length + queue > 0; },
        set(i, count) { set = i; log = []; lamp = null; trains = trains.filter(t => t.s < 1); queue = count; asked = 0; dirty = true; if (reduced) { knob = QS[i]; queue = 0; } },
        send(mine) { press = .25; dirty = true; if (reduced) { const n = pick(); lamp = { open: true, lap: n - 1, t: 1 }; land(n, mine); press = 0; } else if (queue < 24) { queue++; if (mine) asked++; } },
        hit(u, v) { const x = u * S, y = v * S, r = Math.hypot(x - CX, y - CY), a = d => x > d.x - 12 && x < d.x + d.w + 12 && y > d.y - 14 && y < d.y + d.h + 14; return a(DEPART) ? 'depart' : a(EXIT) ? 'exit' : r > 120 && r < 270 ? 'dial' : ''; },
        /** Nearest measured threshold to a point on the dial. */
        detent(u, v) { let a = (Math.atan2(v * S - CY, u * S - CX) * 360 / TAU + 360) % 360; if (a < 90) a += 360; const q = .5 + (a - 150) / 480; return QS.reduce((m, x, i) => Math.abs(x - q) < Math.abs(QS[m] - q) ? i : m, 0); },
        tick(dt) {
            const k = QS[set]; if (Math.abs(knob - k) > .0005) { knob += (k - knob) * Math.min(1, dt * 14); dirty = true; } else knob = k;
            if (press > 0) { press -= dt; dirty = true; }
            if (lamp?.t > 0 && !reduced) { lamp.t -= dt; dirty = true; }
            gap -= dt; if (queue && gap <= 0) { queue--; gap = HEAD; trains.push({ s: -.5, laps: pick(), lap: 0, seen: 0, mine: queue < asked }); asked = Math.min(asked, queue); sound('train'); }
            for (const t of trains) {
                t.s += dt * PACE; const passed = Math.floor((t.s - layers.prelude) / LAPLEN); // times it has come back to the gate
                if (passed > t.seen && passed <= t.laps) { t.seen = passed; lamp = { open: passed === t.laps, lap: passed, t: .8 }; sound('gate'); }
                if (t.s > total(t.laps)) { t.done = true; land(t.laps, t.mine); }
            }
            if (trains.length) { trains = trains.filter(t => !t.done); dirty = true; }
            if (!dirty) return false; dirty = false; draw(); return true;
        },
    };
}
