// Paper: each listing printed on one of the stocks an office like this would have lying about.
export const make = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
const SANS = "'Oboro', 'Oboro JP', sans-serif", MONO = "'Oboro Mono', monospace", face = (z, wt, f = SANS) => `${wt} ${z}px ${f}`;
export const date = s => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
let tile;
function fibre(rand) {
    if (tile) return tile; tile = make(256, 256); const g = tile.getContext('2d'), m = g.createImageData(256, 256), d = m.data; for (let i = 0; i < d.length; i += 4) { const v = rand(); d[i] = d[i + 1] = d[i + 2] = v < .5 ? 40 : 255; d[i + 3] = Math.abs(v - .5) * 26; } g.putImageData(m, 0, 0);
    for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${rand() < .6 ? '70,55,35' : '255,255,255'},${rand() * .2})`; g.lineWidth = .7; const x = rand() * 256, y = rand() * 256; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rand() * 8, y + rand() * 8 - 4, x + rand() * 16 - 8, y + rand() * 12 - 6); g.stroke(); } return tile;
}
export function wrap(g, s, w, max) {
    const out = []; let cur = ''; for (let word of s.split(' ')) { while (g.measureText(word).width > w && word.length > 3) { out.broke = true; let n = word.length - 1; while (n > 2 && g.measureText(word.slice(0, n)).width > w) n--; if (cur) { out.push(cur); cur = ''; } out.push(word.slice(0, n)); word = word.slice(n); } const t = cur ? cur + ' ' + word : word; if (cur && g.measureText(t).width > w) { out.push(cur); cur = word; } else cur = t; }
    if (cur) out.push(cur); if (out.length <= max) return out; const cut = out.slice(0, max); let l = cut[max - 1]; while (l && g.measureText(l + '…').width > w) l = l.slice(0, -1); cut[max - 1] = l.trimEnd() + '…'; cut.cut = true; cut.broke = out.broke; return cut;
}
// The largest size at which the text fits; returns the box it filled.
export function fit(g, s, x, y, w, h, big, small, wt, f = SANS, lead = 1.14, mid = false) {
    let z = big, lines; for (; ; z -= 1) { g.font = face(z, wt, f); lines = wrap(g, s, w, Math.max(1, Math.floor(h / (z * lead)))); if (!lines.cut && !lines.broke && lines.every(l => g.measureText(l).width <= w) || z <= small) break; }
    const T = lines.length * z * lead, y0 = mid ? y + (h - T) / 2 : y; g.textBaseline = 'alphabetic'; lines.forEach((l, i) => g.fillText(l, g.textAlign === 'center' ? x + w / 2 : x, y0 + z * (.92 + i * lead))); return [x - 6, y0 - 3, Math.min(w, Math.max(...lines.map(l => g.measureText(l).width))) + 12, T + 6];
}
const season = r => r.se === 'summer' ? 'Summer' : r.se === 'off' ? 'Off season' : '', places = r => r.l.length ? r.l.slice(0, 2).join(' / ') : '';
const STOCK = {
    // 求人票, the job ticket of a Japanese labour office, green ink on white
    ticket(g, r, w, h) {
        const G = '#2c5a4b', m = 16, L = 78, b = {}; g.fillStyle = G; g.font = face(27, 600); ['求', '人', '票'].forEach((c, i) => g.fillText(c, m + 2 + i * 40, 42)); g.font = face(14, 650); g.textAlign = 'right'; g.fillText(date(r.d * 1000).toUpperCase(), w - m, 40); g.textAlign = 'left';
        const rows = [['職種', h - 54 - m - 52 * 2 - (r.s && h > 330 ? 54 : 0)], ['会社', 52], ['勤務地', 52], ...r.s && h > 330 ? [['スキル', 54]] : []]; let y = 54; g.strokeStyle = G; g.lineWidth = 2.5; g.strokeRect(m, y, w - 2 * m, h - y - m); g.lineWidth = 1.2; g.fillStyle = 'rgba(44,90,75,.13)'; g.fillRect(m, y, L - m + 6, h - y - m); g.beginPath(); g.moveTo(L + 6, y); g.lineTo(L + 6, h - m); g.stroke();
        const x = L + 20, W = w - m - x - 10; rows.forEach(([jp, rh], i) => {
            if (i) { g.beginPath(); g.moveTo(m, y); g.lineTo(w - m, y); g.stroke(); } g.fillStyle = G; g.font = face(jp.length > 2 ? 17 : 18, 400); g.fillText(jp, m + (jp.length > 2 ? 9 : 15), y + rh / 2 + 7); g.fillStyle = '#17191c';
            if (!i) b.title = fit(g, r.t, x, y + 6, W, rh - 12, 46, 20, 680, SANS, 1.1, true); else if (i === 1) b.company = fit(g, r.c, x, y + 4, W, rh - 8, 25, 14, 560, SANS, 1.14, true); else if (i === 2) b.place = fit(g, [places(r), season(r)].filter(Boolean).join(', '), x, y + 4, W, rh - 8, 22, 13, 420, SANS, 1.14, true); else fit(g, r.s, x, y + 5, W, rh - 10, 16, 12.5, 400, SANS, 1.25, true); y += rh;
        }); return b;
    },
    // Photocopied on goldenrod, with tabs to tear off
    flyer(g, r, w, h) {
        const m = 24, T = h - 104, b = {}; g.fillStyle = '#15130c'; g.fillRect(m, 26, w - 2 * m, 9); g.font = face(15, 720); g.fillText((season(r) || 'Wanted').toUpperCase(), m, 60); g.textAlign = 'right'; g.fillText(date(r.d * 1000).toUpperCase(), w - m, 60); g.textAlign = 'left';
        b.title = fit(g, r.t, m, 74, w - 2 * m, T - 74 - 112, 58, 24, 800, SANS, 1.02); g.fillRect(m, T - 104, w - 2 * m, 2.5); b.company = fit(g, r.c, m, T - 94, w - 2 * m, 40, 29, 15, 640); b.place = fit(g, places(r), m, T - 50, w - 2 * m, 32, 22, 13, 440);
        const n = 9, tw = w / n; g.setLineDash([]); g.lineWidth = 1; for (let i = 0; i < n; i++) { g.save(); g.translate(i * tw + tw / 2, h - 52); g.rotate(-Math.PI / 2); g.textAlign = 'center'; let z = 14, l; do { g.font = face(z, 620); l = wrap(g, r.c, 90, 2); } while ((l.cut || l.broke) && --z > 9); const [a, c] = l; g.fillText(a, 0, c ? -3 : 5); if (c) g.fillText(c, 0, 13); g.restore(); if (i) { g.fillStyle = 'rgba(40,30,0,.55)'; g.fillRect(i * tw - .6, T, 1.2, 104); g.fillStyle = '#15130c'; } } return b;
    },
    // Ruled index card, typed
    card(g, r, w, h) {
        g.fillStyle = 'rgba(60,90,130,.32)'; for (let y = 78; y < h - 6; y += 27) g.fillRect(0, y, w, 1.2); g.fillStyle = 'rgba(180,50,45,.6)'; g.fillRect(0, 50, w, 1.8); g.fillStyle = '#26241f'; const b = {};
        b.company = fit(g, r.c, 16, 16, w - 32, 30, 21, 13, 400, MONO, 1.1, true); b.title = fit(g, r.t, 16, 58, w - 32, h - 58 - 44, 31, 17, 400, MONO, 1.12, true); b.place = fit(g, places(r), 16, h - 38, w - 116, 26, 17, 11, 400, MONO, 1.1, true); g.textAlign = 'right'; g.font = face(15, 400, MONO); g.fillStyle = '#a33028'; g.fillText(date(r.d * 1000), w - 14, h - 20); return b;
    },
    // Carbonless copy: the ink is the colour of the chemistry
    copy(g, r, w, h) {
        const I = '#3a3f8c', b = {}; g.strokeStyle = g.fillStyle = I; g.globalAlpha = .8; g.lineWidth = 1.4; g.strokeRect(14, 14, w - 28, h - 28); g.beginPath(); g.moveTo(14, h - 88); g.lineTo(w - 14, h - 88); g.moveTo(14, h - 50); g.lineTo(w - 14, h - 50); g.moveTo(w - 108, h - 50); g.lineTo(w - 108, h - 14); g.stroke(); g.globalAlpha = .93;
        b.title = fit(g, r.t, 28, 22, w - 56, h - 118, 36, 17, 620, SANS, 1.12, true); b.company = fit(g, r.c, 28, h - 84, w - 56, 30, 21, 13, 520, SANS, 1.14, true); b.place = fit(g, places(r), 28, h - 47, w - 144, 30, 17, 11, 440, SANS, 1.14, true); g.font = face(16, 440); g.fillText(date(r.d * 1000), w - 96, h - 26); return b;
    },
    // Till roll
    roll(g, r, w, h) { g.fillStyle = '#4a474d'; g.textAlign = 'center'; const b = {}; b.company = fit(g, r.c, 12, 24, w - 24, 48, 18, 12, 400, MONO, 1.15, true); g.fillText('- - - - - - - - - - - - '.slice(0, (w - 24) / 8.5 | 0), w / 2, 88); b.title = fit(g, r.t, 12, 96, w - 24, h - 96 - 96, 25, 14, 400, MONO, 1.16, true); g.font = face(14, 400, MONO); g.fillText('- - - - - - - - - - - - '.slice(0, (w - 24) / 8.5 | 0), w / 2, h - 76); b.place = fit(g, places(r), 12, h - 70, w - 24, 24, 14, 10, 400, MONO); g.fillText(date(r.d * 1000), w / 2, h - 28); return b; },
    // Office printer
    sheet(g, r, w, h) { g.fillStyle = '#1c1d20'; const b = {}; b.title = fit(g, r.t, 26, 34, w - 52, h - 34 - 118, 42, 20, 700, SANS, 1.08); g.fillRect(26, h - 112, 44, 5); b.company = fit(g, r.c, 26, h - 96, w - 52, 34, 24, 14, 560); b.place = fit(g, [places(r), season(r)].filter(Boolean).join(', '), 26, h - 58, w - 52, 28, 18, 12, 420); return b; },
};
const PAPER = { ticket: '#e8e6db', flyer: '#dfb63c', card: '#e2d6b6', roll: '#dcdad6', sheet: '#e6e4df' };

export function slip(r, kind, w, h, rand, tint) {
    const c = make(w, h), g = c.getContext('2d'), sh = make(w + 60, h + 60), k = sh.getContext('2d'); outline(g, kind, w, h, rand); g.fillStyle = tint || PAPER[kind]; g.fill(); g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = .93; const boxes = STOCK[kind](g, r, w, h); g.globalAlpha = 1; g.textAlign = 'left'; age(g, w, h, kind, rand);
    k.shadowColor = 'rgba(0,0,0,.6)'; k.shadowBlur = 9; k.shadowOffsetY = 4; k.shadowOffsetX = 1.5; k.drawImage(c, 30, 30); return { art: c, sh, boxes, w, h };
}
export function age(g, w, h, kind, rand) {
    g.fillStyle = g.createPattern(fibre(rand), 'repeat'); g.fillRect(0, 0, w, h);
    if (kind === 'ticket' || kind === 'sheet' || kind === 'flyer') for (const y of [h / 3, h * 2 / 3].map(v => v + rand() * 4)) { g.fillStyle = 'rgba(60,45,25,.13)'; g.fillRect(0, y, w, 1); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, y + 1, w, 1.4); const f = g.createLinearGradient(0, y - 26, 0, y); f.addColorStop(0, 'rgba(60,45,25,0)'); f.addColorStop(1, 'rgba(60,45,25,.07)'); g.fillStyle = f; g.fillRect(0, y - 26, w, 26); }
    for (let i = 0; i < 5; i++) { const x = rand() * w, y = rand() * h, q = 30 + rand() * 90, f = g.createRadialGradient(x, y, 0, x, y, q); f.addColorStop(0, `rgba(120,85,40,${.03 + rand() * .06})`); f.addColorStop(1, 'rgba(120,85,40,0)'); g.fillStyle = f; g.fillRect(0, 0, w, h); }
    const e = g.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(255,255,255,.08)'); e.addColorStop(.75, 'rgba(90,60,20,0)'); e.addColorStop(1, 'rgba(90,60,20,.14)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
}
function outline(g, kind, w, h, rand) {
    g.beginPath(); const j = () => rand() * 1.4; g.moveTo(j(), j()); for (let x = 60; x < w; x += 60) g.lineTo(x, j()); g.lineTo(w - j(), j());
    if (kind === 'flyer') { const n = 9, t = w / n, gone = new Set([Math.floor(rand() * 4), 5 + Math.floor(rand() * 4)]); for (let i = n - 1; i >= 0; i--) { const y = gone.has(i) ? h - 104 : h - rand() * 2, s = gone.has(i) ? 0 : (rand() - .5) * 3; g.lineTo((i + 1) * t - 1, h - 104); if (gone.has(i)) for (let q = 1; q < 6; q++) g.lineTo((i + 1) * t - q * t / 6, y + rand() * 7); else { g.lineTo((i + 1) * t - 1 + s, y); g.lineTo(i * t + 1 + s, y); } g.lineTo(i * t + 1, h - 104); } }
    else if (kind === 'roll') for (let x = w, i = 0; x > 0; x -= 5, i++) g.lineTo(x, h - (i % 2 ? 0 : 5)); else { g.lineTo(w - j(), h - j()); g.lineTo(j(), h - j()); } g.closePath();
}
// The office's own notice, stamped with how fresh the board is.
export function notice(f, w, h, rand) {
    const c = make(w, h), g = c.getContext('2d'), sh = make(w + 60, h + 60), k = sh.getContext('2d'); outline(g, 'card', w, h, rand); g.fillStyle = '#a5281f'; g.fill(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#f0e6d0';
    g.font = face(112, 400); g.fillText('求人', 22, 122); g.font = face(39, 800); g.fillText('HELP', 268, 68); g.fillText('WANTED', 268, 108); g.fillRect(26, 146, w - 52, 3); g.font = face(27, 640); g.fillText('jobs.amuhak.com', 26, 184); g.font = face(17, 460); if (f.count) g.fillText(`${f.count.toLocaleString('en')} listings${f.days ? ` in ${f.days} days` : ''}`, 26, h - 14);
    age(g, w, h, 'ticket', rand); k.shadowColor = 'rgba(0,0,0,.6)'; k.shadowBlur = 9; k.shadowOffsetY = 4; k.drawImage(c, 30, 30); return { art: c, sh, w, h };
}
export function stampSlip(f, rand) {
    const w = 176, h = 92, c = make(w, h), g = c.getContext('2d'), sh = make(w + 60, h + 60), k = sh.getContext('2d'), d = new Date(f.at); outline(g, 'card', w, h, rand); g.fillStyle = '#e9e3d0'; g.fill(); g.globalCompositeOperation = 'source-atop';
    g.save(); g.translate(w / 2, h / 2); g.rotate(-.045); g.strokeStyle = g.fillStyle = f.live ? '#1f4f8f' : '#b3261e'; g.lineWidth = 3; g.strokeRect(-76, -34, 152, 68); g.textAlign = 'center'; g.font = face(17, 700); g.fillText(f.live ? 'UPDATED' : 'SAVED', 0, -12); g.font = face(25, 760); g.fillText(f.live ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toUpperCase(), 0, 13); g.font = face(13, 600); g.fillText(f.live ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase() : d.getFullYear(), 0, 29); g.restore();
    age(g, w, h, 'card', rand); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(233,227,208,${rand() * .8})`; g.fillRect(rand() * w, rand() * h, 1 + rand() * 1.6, 1 + rand()); }
    k.shadowColor = 'rgba(0,0,0,.6)'; k.shadowBlur = 7; k.shadowOffsetY = 3; k.drawImage(c, 30, 30); return { art: c, sh, w, h };
}
