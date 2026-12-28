import { accuracy, steps } from './net.js';
const P = 128, H = 256;
/** Ten glow tubes. A tube's light is the output itself; the canvas is sRGB, so the glow is laid on at p^(1/2.2). */
export function tubes(canvas) {
    const g = canvas.getContext('2d', { alpha: false }), make = () => Object.assign(document.createElement('canvas'), { width: P, height: H }), glass = c => { c.beginPath(); c.moveTo(18, 236); c.lineTo(18, 70); c.bezierCurveTo(18, 30, 44, 14, 64, 14); c.bezierCurveTo(84, 14, 110, 30, 110, 70); c.lineTo(110, 236); c.closePath(); };
    const digit = (c, d) => { c.font = '300 132px "Oboro"'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(d, 64, 180); };
    const off = Array.from({ length: 10 }, (_, d) => {
        const m = make(), c = m.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, P, H); glass(c); c.save(); c.clip(); const f = c.createLinearGradient(18, 0, 110, 0); [[0, '#15171b'], [.12, '#07080a'], [.5, '#030304'], [.88, '#07080a'], [1, '#121418']].forEach(([a, v]) => f.addColorStop(a, v)); c.fillStyle = f; c.fillRect(0, 0, P, H);
        c.strokeStyle = 'rgba(190,170,150,.09)'; c.lineWidth = 1; c.beginPath(); for (let y = 58; y < 206; y += 7) for (let x = 24 + (y / 7 & 1) * 4; x < 106; x += 8) { c.moveTo(x + 3, y); c.arc(x, y, 3, 0, 7); } c.stroke();
        c.fillStyle = 'rgba(200,160,130,.17)'; digit(c, d); c.fillStyle = '#0c0b0a'; c.fillRect(18, 212, 92, 24); c.strokeStyle = 'rgba(200,190,180,.16)'; c.beginPath(); for (let x = 32; x <= 96; x += 16) { c.moveTo(x, 200); c.lineTo(x, 214); } c.stroke(); c.restore(); glass(c); c.strokeStyle = 'rgba(190,205,225,.26)'; c.lineWidth = 2; c.stroke(); return m;
    });
    const lit = off.map((_, d) => {
        const m = make(), c = m.getContext('2d'); glass(c); c.clip(); const r = c.createRadialGradient(64, 134, 10, 64, 134, 105); r.addColorStop(0, 'rgba(255,92,24,.34)'); r.addColorStop(1, 'rgba(255,60,10,.05)'); c.fillStyle = r; c.fillRect(0, 0, P, H);
        for (const [b, s, f] of [[34, '#ff4a12', '#ff5a1c'], [14, '#ff6a24', '#ff7430']]) { c.shadowBlur = b; c.shadowColor = s; c.fillStyle = f; digit(c, d); } return m;
    });
    const core = off.map((_, d) => { const m = make(), c = m.getContext('2d'); c.shadowBlur = 4; c.shadowColor = '#ffb070'; c.fillStyle = '#ffcf9e'; digit(c, d); return m; });
    const to = new Float32Array(10), at = new Float32Array(10).fill(-1); let power = 1;
    return {
        canvas, sprites: [...off, ...lit, ...core], set(p) { power = 1; if (p) to.set(p); else to.fill(0); }, dim(k) { power = k; },
        tick(dt, reduced) {
            let drew = false; for (let d = 0; d < 10; d++) { const t = to[d] * power, a = at[d]; if (a === t) continue; let v = a < 0 || reduced ? t : a + (t - a) * (1 - Math.exp(-dt * (t > a ? 16 : 9))); if (Math.abs(v - t) < .0008) v = t; at[d] = v; g.globalAlpha = 1; g.drawImage(off[d], d * P, 0); if (v > 0) { g.globalAlpha = v ** (1 / 2.2); g.drawImage(lit[d], d * P, 0); g.globalAlpha = v; g.drawImage(core[d], d * P, 0); } drew = true; } return drew;
        }
    };
}
/** The ten lamps on the cards, one for each hidden neuron. */
export function cells(canvas) {
    const g = canvas.getContext('2d', { alpha: false }), at = new Float32Array(10).fill(-1);
    return { canvas, tick(v, light) { let drew = false; for (let i = 0; i < 10; i++) { const a = Math.round(Math.min(1, v[i] / 9) ** .6 * light * 60) / 60; if (a === at[i]) continue; at[i] = a; drew = true; const x = i * 102 + 51; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(i * 102, 0, 102, 36); g.fillStyle = '#2a0f04'; g.beginPath(); g.arc(x, 18, 11, 0, 7); g.fill(); if (!a) continue; const c = g.createRadialGradient(x, 18, 3, x, 18, 46); c.addColorStop(0, 'rgba(255,120,30,.75)'); c.addColorStop(1, 'rgba(255,90,10,0)'); g.globalAlpha = a; g.fillStyle = c; g.fillRect(i * 102, 0, 102, 36); g.fillStyle = '#ffc27a'; g.beginPath(); g.arc(x, 18, 11, 0, 7); g.fill(); } return drew; } };
}
/** The spec plate: bare metal and black-filled engraving; the room lights it. */
export function plate(canvas) {
    const g = canvas.getContext('2d'); g.fillStyle = '#c9c1b2'; g.fillRect(0, 0, 640, 256); let r = 7; const rand = () => (r = r * 48271 % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) { g.fillStyle = rand() > .5 ? 'rgba(255,248,235,.05)' : 'rgba(25,20,15,.05)'; g.fillRect(rand() * 760 - 120, rand() * 256, 60 + rand() * 260, .8); }
    g.strokeStyle = g.fillStyle = '#17130f'; g.lineWidth = 2; g.strokeRect(13, 13, 614, 230); for (const x of [32, 608]) for (const y of [32, 224]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const line = (t, y, f) => { g.font = `${f} "Oboro"`; g.fillText(t, 320, y); }; line('784 → 10 → 10', 82, '600 56px'); g.fillRect(60, 104, 520, 2);
    line(`7,960 parameters   ·   ${accuracy.toFixed(2)}% on 10,000 test digits`, 139, '500 21px'); line(`trained from scratch in C++ and CUDA   ·   ${steps.toLocaleString('en-US')} iterations`, 174, '500 21px'); const w = [...'141× faster than a naive single-threaded CPU version'.split(/(-)/)], at = w.map(t => g.measureText(t).width); let x = 320 - at.reduce((a, b) => a + b - 2.5, 2.5) / 2; g.textAlign = 'left'; w.forEach((t, i) => { g.fillText(t, x, 209); x += at[i] - 2.5; }); /* Inter sets this hyphen loose */ return canvas;
}
