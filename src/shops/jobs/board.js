// The cork board: pins, slips, and which of them is lifted or away at the machine.
import { slip, notice, stampSlip, make, age } from './slips.js';
export const WIDE = { W: 1536, H: 1024, head: [284, 150], stamp: [440, 262] }, TALL = { W: 1024, H: 860, head: [262, 140], stamp: [418, 252] };      // a phone gets fewer slips, so their words are larger
// centre x, y, width, height, degrees, stock, tint
WIDE.slots = [
    [798, 206, 452, 356, -1.6, 'ticket'], [216, 562, 372, 474, 1.5, 'flyer'], [1190, 146, 336, 236, 2.6, 'card'], [584, 540, 336, 262, -3.1, 'copy', '#cfa3a2'], [1302, 452, 424, 330, 1, 'ticket'], [926, 520, 326, 226, 2.2, 'card'], [1440, 158, 172, 270, -2.4, 'roll'],
    [604, 836, 344, 262, 2.2, 'copy', '#cfc07c'], [930, 822, 306, 334, -1.4, 'sheet'], [228, 912, 366, 190, -2.2, 'copy', '#9fb4bd'], [1232, 728, 312, 206, -2.8, 'card'], [1432, 802, 176, 330, 1.7, 'roll'], [1206, 928, 318, 150, 1.4, 'copy', '#bfa57c'],
];
TALL.slots = [[772, 160, 446, 276, 1.4, 'ticket'], [212, 562, 372, 474, -1.4, 'flyer'], [574, 486, 330, 256, 2.6, 'copy', '#cfa3a2'], [868, 640, 288, 334, -1.8, 'sheet'], [568, 730, 330, 206, -2.2, 'card'], [866, 386, 286, 176, -2.6, 'copy', '#9fb4bd']];
const PINS = ['#b8322a', '#c9a24a', '#d8d2c4', '#2f5f8f', '#3f7a5a'], rad = Math.PI / 180;

export function corkboard(rand, { W, H, slots, head: HEAD, stamp: STAMP } = WIDE) {
    const canvas = make(W, H), g = canvas.getContext('2d', { alpha: false }), slips = [], extra = []; let cork = null, box = null; g.fillStyle = '#5a4029'; g.fillRect(0, 0, W, H);
    const dirty = s => { const r = Math.hypot(s.w, s.h) / 2 + 60, b = box ||= [W, H, 0, 0]; b[0] = Math.min(b[0], s.x - Math.min(r, s.w / 2 + 70)); b[1] = Math.min(b[1], s.y - Math.min(r, s.h / 2 + 90)); b[2] = Math.max(b[2], s.x + Math.min(r, s.w / 2 + 70)); b[3] = Math.max(b[3], s.y + Math.min(r, s.h / 2 + 90)); };
    const place = (o, [x, y, , h, a, kind], i) => Object.assign(o, { x, y, a: a * rad, in: 0, wait: .12 + i * .075, lift: 0, away: 0, gone: 0, pin: PINS[Math.floor(rand() * 5)], px: kind === 'card' || kind === 'copy' && h < 200 ? o.w * (.36 + rand() * .06) : kind === 'stamp' ? -o.w * .41 : (rand() - .5) * o.w * .16, pr: rand() * 6 });
    function pin(s) { const x = s.x + s.px * Math.cos(s.a) + (s.h / 2 - 13) * Math.sin(s.a), y = s.y + s.px * Math.sin(s.a) - (s.h / 2 - 13) * Math.cos(s.a); g.fillStyle = 'rgba(0,0,0,.34)'; g.beginPath(); g.ellipse(x + 3, y + 6, 9.5, 8.5, .5, 0, 7); g.fill(); g.fillStyle = s.pin; g.beginPath(); g.arc(x, y, 9.5, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.24)'; g.beginPath(); g.arc(x, y + .5, 6.4, 0, 7); g.fill(); g.fillStyle = s.pin; g.beginPath(); g.arc(x - .6, y - 1, 5.4, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(x - 1.8, y - 2.6, 2, 0, 7); g.fill(); }
    function draw(s) {
        if (s.in > 0 && s.gone < 1) { const e = 1 - (1 - s.in) ** 3, z = 1.12 - .12 * e + s.lift * .035, q = s.gone * s.gone; g.save(); g.globalAlpha = Math.min(1, s.in * 2) * (1 - s.gone); g.translate(s.x, s.y - s.lift * 5 - q * 60); g.rotate(s.a * (1 - s.lift * .55) + (1 - e) * .05 + q * .1); g.scale(z, z); g.drawImage(s.sh, -s.w / 2 - 30 + s.lift * 4, -s.h / 2 - 30 + s.lift * 9); g.drawImage(s.art, -s.w / 2, -s.h / 2); g.restore(); }
        if (s.in > .5) pin(s);
    }
    /** What hung there before: an old ticket, bleached and stamped. It is seen only while the slip over it is away at the machine. */
    function old([x, y, w, h, a]) {
        const c = make(w * .86, h * .88), k = c.getContext('2d'), W = c.width, H = c.height; k.fillStyle = '#a89a7e'; k.fillRect(0, 0, W, H); k.strokeStyle = k.fillStyle = 'rgba(70,72,58,.5)'; k.lineWidth = 2; k.strokeRect(14, 50, W - 28, H - 66); k.font = "600 25px 'Oboro', 'Oboro JP', sans-serif"; [...'求人票'].forEach((q, i) => k.fillText(q, 18 + i * 38, 37));
        for (let i = 0, n = Math.floor((H - 84) / 34); i < n; i++) { const Y = 74 + i * 34; k.fillRect(28, Y, 40, 8); k.fillRect(92, Y, (W - 130) * (.45 + rand() * .5), i ? 7 : 13); } age(k, W, H, 'ticket', rand);
        k.translate(W * .67, H * .60); k.rotate(-.16); k.globalAlpha = .72; k.strokeStyle = k.fillStyle = '#a5281c'; k.lineWidth = 5; const r = Math.min(H * .27, 64); k.beginPath(); k.arc(0, 0, r, 0, 7); k.stroke(); k.textAlign = 'center'; k.font = `600 ${r * 1.05}px 'Oboro JP', sans-serif`; k.fillText('済', 0, r * .30); k.font = `700 ${r * .27}px Oboro, sans-serif`; k.fillText('FILLED', 0, r * .70);
        g.save(); g.translate(x + 8, y + 5); g.rotate((a > 0 ? -1.1 : 1.3) * rad); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2; g.drawImage(c, -W / 2, -H / 2); g.restore(); c.width = 0;
    }
    const all = () => [...extra, ...slips];
    return {
        canvas, slips, extra, cork(b) { g.drawImage(b, 0, 0); b.close(); for (const s of slots) if (s[2] * s[3] > 7e4) old(s); cork = make(W, H); cork.getContext('2d').drawImage(canvas, 0, 0); box = [0, 0, W, H]; },
        // Prints one slip a frame, so a full board never holds up the page.
        hang(r, i) { const s = slots[i], o = place(slip(r, s[5], s[2], s[3], rand, s[6]), s, i); o.r = r; slips.push(o); return o; },
        head(f) { extra.push(place(notice(f, 476, 226, rand), [...HEAD, 0, 0, -.7], 0), place(stampSlip(f, rand), [...STAMP, 0, 0, 3.2, 'stamp'], 3)); extra[1].in = 0; extra[0].head = true; },
        at(u, v) { const X = u * W, Y = v * H, hit = s => { if (s.in < .6 || s.away) return false; const c = Math.cos(-s.a), k = Math.sin(-s.a), x = X - s.x, y = Y - s.y; return Math.abs(x * c - y * k) < s.w / 2 && Math.abs(x * k + y * c) < s.h / 2; }; return [...slips].reverse().find(hit) || extra.find(s => s.head && hit(s)) || null; },
        tick(dt, still, hot, thud) {
            for (const s of all()) {
                if (s.in < 1) { if ((s.wait -= dt) > 0 && !still) continue; const was = s.in; s.in = still ? 1 : Math.min(1, s.in + dt / .2); if (was < .6 && s.in >= .6 && !still) thud(); dirty(s); }
                const to = s === hot ? 1 : 0; if (s.lift !== to) { const d = to - s.lift; s.lift = still || Math.abs(d) < .02 ? to : s.lift + d * Math.min(1, dt * 16); dirty(s); }
                if (s.gone !== s.away) { const d = Math.sign(s.away - s.gone); s.gone = still ? s.away : Math.max(0, Math.min(1, s.gone + d * dt / .42)); dirty(s); }
            }
            if (!box || !cork) return false; const [x, y, X, Y] = box.map(Math.round); box = null; g.save(); g.beginPath(); g.rect(x, y, X - x, Y - y); g.clip(); g.drawImage(cork, 0, 0);
            const list = all().filter(s => s.x + s.w / 2 + 70 > x && s.x - s.w / 2 - 70 < X && s.y + s.h / 2 + 90 > y && s.y - s.h / 2 - 90 < Y); for (const s of list) if (s !== hot) draw(s); if (hot && list.includes(hot)) draw(hot); g.restore(); return true;
        },
        close() { if (cork) cork.width = 0; cork = null; canvas.width = canvas.height = 0; for (const s of all()) s.art.width = s.sh.width = 0; slips.length = extra.length = 0; },
    };
}
