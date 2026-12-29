// The clerk's machine: reads a slip, fills in a form for somebody who does not exist, and stops at Submit.
import { make, wrap } from './slips.js';
const W = 1024, H = 768, WARM = '#ffe4bf', AMBER = '#ffa84b', RED = '#ff3f31', DIM = 'rgba(255,196,130,.62)', LINE = 'rgba(255,176,96,.3)', F = "'Oboro', 'Oboro JP', sans-serif", M = "'Oboro Mono', 'Oboro JP', monospace";
const FX = 424, FR = 984, VX = 526, CELL = 17.6, COLS = 26, ROW = 53, TOP = 90, SUB = [664, 632, 320, 104], BED = [40, 96, 344, 494];

export function desk({ reduced, sound, say, rand }) {
    const canvas = make(W, H), g = canvas.getContext('2d', { alpha: false }); let job = null, t = 0, phase = 'empty', field = 0, typed = 0, blink = true, dirty = true, scan = 0, seal = 0, hover = false, pressed = false, shown = '';
    const text = (s, x, y, size, color, wt = 400, f = F, gap = 0) => { g.font = `${wt} ${size}px ${f}`; g.fillStyle = color; g.letterSpacing = gap + 'px'; g.fillText(s, x, y); g.letterSpacing = '0px'; };
    // The slip as the scanner sees it: one colour of light.
    function facsimile(s) {
        const k = Math.min(300 / s.w, 450 / s.h), c = make(s.w * k, s.h * k), q = c.getContext('2d'), whole = o => { q.globalCompositeOperation = o; q.fillRect(0, 0, c.width, c.height); }; q.drawImage(s.art, 0, 0, c.width, c.height); q.fillStyle = '#808080'; whole('saturation'); q.fillStyle = '#707070'; whole('color-burn'); q.fillStyle = '#f29a45'; whole('multiply');
        q.globalCompositeOperation = 'source-over'; q.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < c.height; y += 3) q.fillRect(0, y, c.width, 1); q.globalCompositeOperation = 'destination-in'; q.drawImage(s.art, 0, 0, c.width, c.height); return { c, k };
    }
    // Words onto the form's boxes, one letter each.
    function cut(s, rows) { g.font = `29px ${M}`; const u = g.measureText('0').width, l = wrap(g, s, u * COLS + 1, rows); return l.map(x => [...x]); }
    function take(slip) {
        const r = slip.r, fields = [['職種', 'Position', r.t, 'title'], ['会社', 'Company', r.c, 'company'], ['勤務地', 'Place', r.l.join(' / ') || 'Not given', 'place'], ['氏名', 'Name', 'Oboro Taro'], ['電話', 'Phone', '000-0000-0000'], ['メール', 'Email', 'taro@example.com'], ['学校', 'School', 'Oboro Night School'], ['時期', 'Start', r.se === 'off' ? 'Off season' : r.se === 'summer' ? 'Summer' : 'Any time']];
        job = { slip, fields: fields.map(f => ({ jp: f[0], en: f[1], v: cut(f[2], f[3] === 'title' ? 2 : 1), box: slip.boxes[f[3]], lines: f[3] === 'title' ? 2 : 1 })), ...facsimile(slip) }; for (const f of job.fields) f.n = f.v.reduce((a, l) => a + l.length, 0); slip.away = 1; phase = 'in'; t = field = typed = scan = seal = 0; dirty = true; sound('paper');
        if (reduced) { field = job.fields.length; scan = 1; wait(); }
    }
    function wait() { phase = 'wait'; t = 0; blink = true; dirty = true; say(`The machine has filled in ${job.slip.r.c}, ${job.slip.r.t}, for a made-up applicant. It stops at Submit and waits for a person.`); }
    function submit() { if (phase !== 'wait') return false; phase = 'sealed'; t = 0; seal = reduced ? 1 : .001; dirty = true; sound('stamp'); say('Stamped as a specimen. Nothing was sent.'); return true; }

    // Everything that stands still on the glass.
    const still = make(W, H); { const k = still.getContext('2d'), put = (s, x, y, z, c, wt, gap) => { k.font = `${wt} ${z}px ${F}`; k.fillStyle = c; k.letterSpacing = gap + 'px'; k.fillText(s, x, y); };
        k.fillStyle = '#000'; k.fillRect(0, 0, W, H); put('APPLY AGENT', 40, 55, 30, WARM, 700, 5); k.fillStyle = AMBER; k.fillRect(748, 27, 236, 36); put('開発中', 760, 52, 20, '#000', 400, 1); put('IN PROGRESS', 836, 52, 19, '#000', 720, 1); k.fillStyle = AMBER; k.fillRect(40, 74, FR - 40, 2);
        const [x, y, w, h] = BED; k.fillStyle = 'rgba(255,176,96,.17)'; for (let i = 14; i < w; i += 18) for (let j = 14; j < h; j += 18) k.fillRect(x + i, y + j, 2, 2); k.fillStyle = LINE; for (let i = 0; i <= h; i += 19) k.fillRect(x - 8, y + i, i % 95 ? 5 : 11, 1.5); k.strokeStyle = LINE; k.lineWidth = 1.5; k.strokeRect(x, y, w, h); }
    const rowAt = i => TOP + 30 + (i ? ROW * i + 34 : 0) + (i > 2 ? 32 : 0);
    function field_(f, i) {
        const y = rowAt(i), n = f.lines, now = phase === 'fill' && i === field, done = i < field || field >= job.fields.length, h = ROW + (n - 1) * 34; if (now) { g.fillStyle = 'rgba(255,168,75,.14)'; g.fillRect(FX, y, FR - FX, h - 2); g.fillStyle = AMBER; g.fillRect(FX - 10, y, 5, h - 2); }
        text(f.jp, FX + 6, y + 20, 14, now ? AMBER : DIM); text(f.en, FX + 6, y + 41, 18, now ? AMBER : DIM, 560); let left = done ? 999 : now ? typed : 0;
        for (let r = 0; r < n; r++) { const b = y + 43 + r * 34; g.fillStyle = now ? 'rgba(255,176,96,.75)' : LINE; g.fillRect(VX, b, CELL * COLS, 1.5); for (let c = 0; c <= COLS; c++) g.fillRect(VX + c * CELL - .7, b - 7, 1.4, 7); const l = f.v[r] || []; g.font = `29px ${M}`; g.fillStyle = WARM; g.textAlign = 'center'; l.slice(0, left).forEach((c, j) => g.fillText(c, VX + (j + .5) * CELL, b - 9)); g.textAlign = 'left'; if (now && left >= 0 && (left < l.length || r === f.v.length - 1 && left === l.length)) { g.fillStyle = AMBER; g.fillRect(VX + left * CELL + 1.5, b - 31, CELL - 3, 28); } left -= l.length; if (left < 0) left = -1; if (left < 0) for (r++; r < n; r++) { const q = y + 43 + r * 34; g.fillStyle = LINE; g.fillRect(VX, q, CELL * COLS, 1.5); for (let c = 0; c <= COLS; c++) g.fillRect(VX + c * CELL - .7, q - 7, 1.4, 7); } }
    }
    function draw() {
        g.drawImage(still, 0, 0); g.textBaseline = 'alphabetic'; if (!job) return;
        const { c, slip, k, fields } = job, e = phase === 'in' ? 1 - (1 - Math.min(1, t / .7)) ** 3 : 1, sx = BED[0] + (BED[2] - c.width) / 2, home = BED[1] + (BED[3] - c.height) / 2, sy = home - (1 - e) * (home + c.height - BED[1]);
        g.save(); g.beginPath(); g.rect(BED[0], BED[1], BED[2], BED[3]); g.clip(); g.drawImage(c, sx, sy);
        if (phase === 'read') { const y = sy + scan * c.height, l = g.createLinearGradient(0, y - 90, 0, y); l.addColorStop(0, 'rgba(255,224,170,0)'); l.addColorStop(1, 'rgba(255,232,190,.6)'); g.fillStyle = l; g.fillRect(BED[0], Math.max(sy, y - 90), BED[2], y - Math.max(sy, y - 90)); g.fillStyle = '#fff6e2'; g.fillRect(BED[0], y, BED[2], 4); }
        const b = phase === 'fill' && fields[field]?.box; if (b) { const x = Math.max(BED[0] + 4, sx + b[0] * k - 4), y = sy + b[1] * k - 3, w = Math.min(BED[0] + BED[2] - 4 - x, b[2] * k + 8), h = b[3] * k + 6, n = 14; g.lineCap = 'square'; for (const [col, lw] of [['#000', 8], ['#fff1d6', 4]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (const [X, Y, p, q] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) { g.moveTo(X + p * n, Y); g.lineTo(X, Y); g.lineTo(X, Y + q * n); } g.stroke(); } } g.restore();
        text('求人票  FROM THE SLIP', FX, TOP + 20, 15, DIM, 600, F, 1.8); text('見本  MADE-UP APPLICANT', FX, rowAt(3) - 10, 15, RED, 640, F, 1.8); fields.forEach(field_);
        const [X, Y, w, h] = SUB, ready = phase === 'wait', s = phase === 'sealed'; g.lineWidth = 2.5; g.strokeStyle = ready || s ? AMBER : LINE; if (ready) { g.fillStyle = pressed ? '#ffd9a6' : hover ? '#ffbe78' : AMBER; g.fillRect(X, Y, w, h); } g.strokeRect(X, Y, w, h); g.textAlign = 'center'; text('SUBMIT', X + w / 2 + 3, Y + 67, 43, ready ? '#000' : s ? AMBER : LINE, 740, F, 6); g.textAlign = 'left';
        if (ready) { g.strokeStyle = AMBER; g.lineWidth = 4; g.beginPath(); g.arc(58, Y + 52, 16, 0, 7); g.stroke(); if (blink) { g.fillStyle = AMBER; g.beginPath(); g.arc(58, Y + 52, 9, 0, 7); g.fill(); } text('Waiting for a person', 96, Y + 67, 44, WARM, 560); } else if (s) text('Specimen. Nothing sent.', 40, Y + 67, 44, WARM, 560);
        else { const n = 40, done = (field + (fields[field] ? typed / fields[field].n : 0)) / fields.length * n; for (let i = 0; i < n; i++) { g.fillStyle = i < done ? AMBER : LINE; g.fillRect(40 + i * 14.6, Y + 38, 9, 28); } }
        if (s) { const z = 1.5 - .5 * Math.min(1, seal * 3); g.save(); g.translate(X + w - 62, Y + 30); g.rotate(-.2); g.scale(z, z); g.globalAlpha = Math.min(1, seal * 4); g.fillStyle = '#000'; g.strokeStyle = RED; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 66, 0, 7); g.fill(); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 57, 0, 7); g.stroke(); g.textAlign = 'center'; text('見本', 0, 12, 48, RED); text('SPECIMEN', 0, 34, 14, RED, 700, F, 1); g.restore(); }
    }
    const over = (u, v) => { const x = u * W, y = v * H; return phase === 'wait' && x > SUB[0] - 10 && x < SUB[0] + SUB[2] + 10 && y > SUB[1] - 12 && y < SUB[1] + SUB[3] + 12; };
    return {
        canvas, take, submit, over, busy: () => job && phase !== 'empty', waiting: () => phase === 'wait', slip: () => job?.slip, hover(on, down) { if (hover !== on || pressed !== down) { hover = on; pressed = down; dirty = true; } },
        // Returns [redrawn, wants another slip].
        tick(dt) {
            let more = false; t += dt;
            if (phase === 'in') { dirty = true; if (t > .8) { phase = 'read'; t = 0; } }
            else if (phase === 'read') { scan = Math.min(1, t / .9); dirty = true; if (t > 1.05) { phase = 'fill'; t = 0; } }
            else if (phase === 'fill') { const f = job.fields[field], n = Math.max(0, Math.min(f.n, Math.floor((t - .22) * 30))); if (n !== typed) { if (!typed || n % 4 === 0) sound('keys'); typed = n; dirty = true; } if (t > .22 + f.n / 30 + .2) { field++; typed = 0; t = 0; dirty = true; if (field >= job.fields.length) wait(); } }
            else if (phase === 'wait' && !reduced) { const b = t > 9 || t % 1.2 < .75; if (b !== blink) { blink = b; dirty = true; } }
            else if (phase === 'sealed') { if (seal < 1) { seal = Math.min(1, seal + dt * 3); dirty = true; } if (t > (reduced ? 4 : 2.6)) { job.slip.away = 0; phase = 'empty'; more = true; } }
            if (!dirty) return [false, more]; dirty = false; draw(); return [true, more];
        },
        close() { job = null; phase = 'empty'; canvas.width = canvas.height = 0; },
    };
}
