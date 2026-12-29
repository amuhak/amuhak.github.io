// The sheet on the counter: a pen writes on it, then it goes into its envelope and comes out again at the other end.
const W = 1024, H = 768, INK = '#131c46', RED = '#c0392b', LEFT = 84, WIDE = 866, TOP = 222, LINE = 66, K = .69, TAU = Math.PI * 2;
const HAND = "46px 'Klee One', YuKyokasho, 'Yu Kyokasho', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif CJK JP', serif"; // what the pen has no strokes for
export const LINES = 7, SEAL = { x: 922, y: 676, r: 60 };
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t), make = (w = W, h = H) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, wob = i => Math.sin(i * 12.9898) * 43758.5453 % 1;
export const split = globalThis.Intl?.Segmenter ? s => Array.from(new Intl.Segmenter().segment(s), x => x.segment) : s => [...s];

function fibres(g, n, dark, light) { for (let i = 0; i < n; i++) { const x = rnd() * W, y = rnd() * H, a = rnd() * TAU, l = 6 + rnd() * 26; g.strokeStyle = i & 1 ? dark : light; g.lineWidth = .6 + rnd(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + .7) * l * 1.6, y + Math.sin(a + .7) * l * 1.6); g.stroke(); } }
const say = (g, s, x, y, size, color, font = 'Oboro', align = 'left', gap = 0, w = 500) => { g.font = `${w} ${size}px '${font}', 'Oboro JP', sans-serif`; g.fillStyle = color; g.textAlign = align; g.letterSpacing = gap + 'px'; g.fillText(s, x, y); g.letterSpacing = '0px'; };

function drawSheet() {
    const c = make(), g = c.getContext('2d', { alpha: false }); g.fillStyle = '#f1e8d6'; g.fillRect(0, 0, W, H); fibres(g, 900, 'rgba(120,90,50,.07)', 'rgba(255,255,255,.35)');
    say(g, '〒', LEFT - 4, 104, 58, RED, 'Oboro JP'); say(g, '朧郵便局', LEFT + 72, 88, 36, RED, 'Oboro JP', 'left', 6); say(g, 'Oboro Post Office', LEFT + 73, 116, 24, RED, 'Oboro', 'left', .6);
    g.fillStyle = RED; g.fillRect(LEFT, 134, W - 2 * LEFT + 10, 3); g.fillRect(LEFT, 140, W - 2 * LEFT + 10, 1);
    g.globalAlpha = .42; for (let i = 0; i < LINES; i++) g.fillRect(LEFT, TOP + i * LINE + 13, i > LINES - 3 ? 738 : W - 2 * LEFT + 10, 1.4); g.globalAlpha = 1;
    say(g, 'github.com/amuhak/chatapp', LEFT, 718, 25, RED, 'Oboro', 'left', .3);
    g.strokeStyle = RED; g.lineWidth = 2.4; g.globalAlpha = .75; g.setLineDash([7, 6]); g.beginPath(); g.arc(SEAL.x, SEAL.y, SEAL.r, 0, TAU); g.stroke(); g.setLineDash([]); say(g, '封', SEAL.x, SEAL.y + 21, 58, RED, 'Oboro JP', 'center'); g.globalAlpha = 1; say(g, 'Seal to send', SEAL.x - 2, SEAL.y - 74, 29, RED, 'Oboro', 'center', .2);
    return c;
}
/** A red ink stamp, worn at the edges. */
function stamp(size, paint) {
    const c = make(size, size), g = c.getContext('2d'); paint(g, size); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < size * 2.4; i++) { g.globalAlpha = .25 + rnd() * .6; g.beginPath(); g.arc(rnd() * size, rnd() * size, .5 + rnd() * 1.5, 0, TAU); g.fill(); } return c;
}
const sealStamp = () => stamp(190, (g, s) => { g.fillStyle = '#c8321f'; g.beginPath(); g.arc(95, 95, 88, 0, TAU); g.fill(); g.strokeStyle = '#ecd9b0'; g.lineWidth = 3; g.beginPath(); g.arc(95, 95, 77, 0, TAU); g.stroke(); say(g, '封', 95, 133, 106, '#f3e3bf', 'Oboro JP', 'center'); });
const mark = (word, time) => stamp(210, g => { g.strokeStyle = g.fillStyle = '#2c2a33'; g.lineWidth = 5; g.beginPath(); g.arc(105, 105, 96, 0, TAU); g.stroke(); g.lineWidth = 2.5; g.beginPath(); g.moveTo(14, 78); g.lineTo(196, 78); g.moveTo(14, 132); g.lineTo(196, 132); g.stroke(); say(g, '朧', 105, 60, 42, '#2c2a33', 'Oboro JP', 'center'); say(g, time, 105, 119, 38, '#2c2a33', 'Oboro', 'center', 0, 600); say(g, word, 105, 172, 32, '#2c2a33', 'Oboro JP', 'center', 4); });

/** Envelope, seen from the back: lining, pocket, flap, all the size of the counter spot. */
function envelope() {
    const lining = make(), pocket = make(), flap = make(), kraft = '#cfb283'; let g = lining.getContext('2d'); g.fillStyle = '#8d9bab'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(40,55,90,.4)'; g.lineWidth = 3; for (let y = -20; y < H; y += 22) for (let x = (y / 22 & 1) * 22 - 22; x < W + 22; x += 44) { g.beginPath(); g.arc(x, y + 22, 20, Math.PI, TAU); g.stroke(); g.beginPath(); g.arc(x, y + 22, 10, Math.PI, TAU); g.stroke(); }
    const face = (g, path) => { g.save(); path(); g.clip(); g.fillStyle = kraft; g.fillRect(0, 0, W, H); fibres(g, 1100, 'rgba(90,60,25,.10)', 'rgba(255,240,205,.15)'); g.restore(); };
    g = pocket.getContext('2d'); face(g, () => { g.beginPath(); g.moveTo(0, 26); g.lineTo(488, 420); g.quadraticCurveTo(512, 436, 536, 420); g.lineTo(W, 26); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); });
    g.strokeStyle = 'rgba(95,65,25,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 26); g.lineTo(488, 420); g.quadraticCurveTo(512, 436, 536, 420); g.lineTo(W, 26); g.stroke(); g.strokeStyle = 'rgba(95,65,25,.35)'; g.beginPath(); g.moveTo(0, H); g.lineTo(430, 373); g.moveTo(W, H); g.lineTo(594, 373); g.stroke();
    g = flap.getContext('2d'); const tri = () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 40); g.lineTo(472, 452); g.quadraticCurveTo(512, 486, 552, 452); g.lineTo(W, 40); g.lineTo(W, 0); g.closePath(); }; face(g, tri); g.fillStyle = 'rgba(255,240,210,.10)'; tri(); g.fill(); g.strokeStyle = 'rgba(95,65,25,.7)'; g.lineWidth = 2.5; g.stroke();
    return { lining, pocket, flap };
}

export async function makeLetter(reduced, sound) {
    const pen = await (await fetch(new URL('./pen.json', import.meta.url))).json();
    const canvas = make(), g = canvas.getContext('2d', { alpha: false }), sheet = drawSheet(), ink = make(), k = ink.getContext('2d'), env = envelope(), wax = sealStamp();
    let glyphs = layout(''), done = 0, part = 0, dirty = true, nib = false, from = 0, to = 0, beat = 0, act = null, front = null, post = null, got = null, slide = 1, seen = 0;
    k.lineCap = k.lineJoin = 'round';

    /** The width of one character as it is drawn. Emoji and the like come from the system's own fonts, wide or narrow, and may paint past their own box. */
    const wide = new Map(), width = c => { if (pen[c]) return pen[c][0] * K; let w = wide.get(c); if (w === undefined) { k.font = HAND; k.textAlign = 'left'; const m = k.measureText(c); wide.set(c, w = Math.max(m.width, m.actualBoundingBoxRight) + 3); } return w; };
    /** Where every character goes: [glyph, x, y, tilt], and in `stops` where the caret stands before each index of the text. Null when it does not fit on the sheet. */
    function layout(text) {
        const out = [], stops = out.stops = []; let x = 0, y = 0, n = 0; const stop = () => { stops[n] = { x: LEFT + x, y }; };
        const put = word => { for (const c of word) { const p = pen[c], i = out.length, w = width(c); if (x + w > WIDE - (y > LINES - 3 ? 126 : 0)) { if (c === ' ') { stop(); n++; continue; } x = 0; y++; } stop(); out.push({ c, p, n, w, x: LEFT + x, y: TOP + y * LINE + wob(i) * 1.8, a: wob(i + 50) * .018 }); x += w; n += c.length; } };
        for (const [i, para] of text.split('\n').entries()) {
            if (i) { stop(); n++; x = 0; y++; }
            for (const word of para.split(/(?<= )/)) { if (y >= LINES) return null; const cs = split(word), w = cs.reduce((n, c) => n + width(c), 0) - (word.endsWith(' ') ? pen[' '][0] * K : 0); if (x && x + w > WIDE - (y > LINES - 3 ? 126 : 0) && w < WIDE * .7) { x = 0; y++; } put(cs); }
        }
        stop(); return y < LINES ? out : null;
    }
    /** Strokes of one character from point `a` to `b` (counted over all its strokes). A slanted nib: thin along the slant, wide across it. */
    function write(q, a, b) {
        k.save(); k.translate(q.x, q.y); k.rotate(q.a); k.strokeStyle = k.fillStyle = INK;
        if (!q.p) { if (b >= 1) { k.font = HAND; k.textAlign = 'left'; k.fillText(q.c, 0, 0); } k.restore(); return; }
        k.scale(K, -K); k.lineWidth = 3.1; let n = 0;
        for (let nib = -1.5; nib <= 1.5; nib += .75) {
            k.beginPath(); n = 0;
            for (let s = 1; s < q.p.length; s++) { const p = q.p[s], m = p.length / 2, i0 = Math.max(0, Math.floor(a) - n), i1 = Math.min(m - 1, b - n); n += m; if (i1 < 0 || i0 >= m) continue; const X = i => p[2 * i] + nib * 1.05, Y = i => p[2 * i + 1] + nib * .85; k.moveTo(X(i0), Y(i0)); for (let i = i0 + 1; i <= i1; i++) if (i < m - 1) k.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2); else k.lineTo(X(i), Y(i)); if (m === 1) k.lineTo(X(0) + .5, Y(0)); }
            k.stroke();
        }
        k.restore();
    }
    const stopAt = i => { while (!glyphs.stops[i]) i--; return glyphs.stops[i]; };
    /** The index nearest to `x` on line `y` of the sheet. */
    function near(x, y) { const all = glyphs.stops, l = Math.max(0, Math.min(all.at(-1).y, y)); let best = 0, d = Infinity; all.forEach((s, i) => { if (s.y === l && Math.abs(s.x - x) < d) { d = Math.abs(s.x - x); best = i; } }); return best; }
    function drawSelection() { const rows = []; for (const q of glyphs) if (q.n >= from && q.n < to) { const y = glyphs.stops[q.n].y, r = rows[y] ??= [q.x, 0]; r[1] = q.x + q.w; } g.fillStyle = 'rgba(192,57,43,.2)'; rows.forEach((r, y) => g.fillRect(r[0], TOP + y * LINE - 42, r[1] - r[0], 56)); }
    const points = q => q.p ? q.p.slice(1).reduce((n, s) => n + s.length / 2, 0) : 1;
    function rewrite(list, upto) { k.clearRect(0, 0, W, H); for (let i = 0; i < upto; i++) write(list[i], 0, 1e9); }
    function drawEnvelope(rise, drop, shut) { // rise: pocket up. drop: sheet pushed in. shut: flap closed
        if (drop > 0) g.drawImage(env.lining, 0, 0); g.drawImage(front, 0, drop * 520); if (rise > 0) g.drawImage(env.pocket, 0, H * (1 - rise));
        if (shut > 0) { g.save(); g.scale(1, Math.max(.01, shut)); g.drawImage(env.flap, 0, 0); if (shut < 1) { g.globalAlpha = .35 * (1 - shut); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#3a2610'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 40); g.lineTo(512, 470); g.lineTo(W, 40); g.lineTo(W, 0); g.fill(); } g.restore(); }
    }
    function thump(img, x, y, t, turn = 0) { if (t <= 0) return; const s = 1 + .5 * (1 - Math.min(1, t / .09)); g.save(); g.globalAlpha = Math.min(1, t / .06) * .94; g.translate(x, y); g.rotate(turn); g.scale(s, s); g.drawImage(img, -img.width / 2, -img.height / 2); g.restore(); }
    function label() { // stuck on by the clerk: all the office needs to know
        g.fillStyle = '#f6f1e4'; g.fillRect(58, 566, 440, 148); g.strokeStyle = RED; g.lineWidth = 2; g.strokeRect(67, 575, 422, 130); say(g, '宛先', 84, 612, 27, RED, 'Oboro JP', 'left', 3); say(g, `To ${post.to.length} devices`, 152, 611, 24, RED);
        post.to.forEach((d, i) => say(g, d.slice(-12), 84, 650 + i * 38, 30, '#23222a', 'Oboro Mono', 'left', 1));
    }
    const beats = { seal: [.55, .95, 1.4, 1.75, 2.15], open: [.45, .95, 1.5] };
    function draw() {
        if (!act) { const at = nib && !got && slide >= 1; g.drawImage(sheet, 0, 0); if (at && from < to) drawSelection(); g.drawImage(ink, 0, 0); if (at && from === to && beat % 1.1 < .6) { const s = stopAt(from), y = TOP + s.y * LINE; g.strokeStyle = RED; g.lineWidth = 3; g.beginPath(); g.moveTo(s.x - 4, y + 11); g.lineTo(s.x + 5, y - 38); g.stroke(); } if (got) { cover(); thump(got.mark, 868, 652, 1, -.16); } if (slide < 1) { const y = H * ease(slide); g.drawImage(old, 0, y); g.fillStyle = 'rgba(110,80,40,.35)'; g.fillRect(0, y - 2, W, 2); } return; }
        const t = act.t, b = beats[act.kind];
        if (act.kind === 'seal') {
            drawEnvelope(ease(t / b[0]), ease((t - b[0]) / (b[1] - b[0])), ease((t - b[1]) / (b[2] - b[1]))); thump(wax, 512, 432, t - b[2], .07);
            if (post && t > b[3]) label(); if (post) thump(post.mark, 850, 626, t - b[4], .2);
        } else drawEnvelope(1 - ease((t - b[1]) / (b[2] - b[1])), 1 - ease((t - b[0]) / (b[1] - b[0])), 1 - ease(t / b[0]));
    }
    function cover() { g.fillStyle = '#f1e8d6'; g.fillRect(SEAL.x - 92, SEAL.y - 104, 184, 38); g.beginPath(); g.arc(SEAL.x, SEAL.y, SEAL.r + 4, 0, TAU); g.fill(); g.fillStyle = 'rgba(110,80,40,.13)'; g.fillRect(0, 255, W, 1.6); g.fillRect(0, 511, W, 1.6); }
    let old = null, thumps = [], end = null;
    const clock = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    function play(kind, at) { act = { kind, t: reduced ? 99 : 0 }; thumps = reduced ? [] : at; dirty = true; }
    return {
        canvas, fits: t => !!layout(t),
        /** Shows `text`, the pen writing whatever is new at the end of it. */
        text(t, now = reduced) {
            const next = layout(t) ?? glyphs; let same = 0; while (same < next.length && same < glyphs.length && next[same].c === glyphs[same].c && next[same].x === glyphs[same].x && Math.abs(next[same].y - glyphs[same].y) < .01) same++;
            if (same < glyphs.length || now) { if (same < done || part || now) { done = now ? next.length : Math.min(same, done); part = 0; rewrite(next, done); } dirty = true; } glyphs = next;
        },
        fresh() { if (!reduced) { old = make(); old.getContext('2d').drawImage(canvas, 0, 0); slide = 0; sound('paper'); } act = null; got = null; front = null; post = null; glyphs = layout(''); done = part = 0; k.clearRect(0, 0, W, H); dirty = true; },
        seal() { front = make(); const f = front.getContext('2d'); if (done < glyphs.length) { done = glyphs.length; part = 0; rewrite(glyphs, done); } f.drawImage(sheet, 0, 0); f.drawImage(ink, 0, 0); play('seal', [[0, 'paper'], [beats.seal[2], 'stamp'], [beats.seal[4], 'stamp']]); },
        /** The office's side of the envelope: who it goes to and when it came. */
        posted(to, date) { post = { to, mark: mark('引受', clock(date)) }; dirty = true; },
        /** The far end: the text here came out of the recipient's decryption. */
        opened(text, date) {
            glyphs = layout(text) ?? layout(''); done = glyphs.length; part = 0; rewrite(glyphs, done); got = { mark: mark('配達', clock(date)) };
            act = null; draw(); front = make(); front.getContext('2d').drawImage(canvas, 0, 0); if (reduced) { dirty = true; return Promise.resolve(); }
            play('open', [[0, 'tear'], [beats.open[0], 'paper']]); return new Promise(r => { end = r; });
        },
        /** True once the envelope is shut, then once it is postmarked. */
        get shut() { return act?.kind === 'seal' && act.t > beats.seal[2]; }, get marked() { return act?.kind === 'seal' && act.t > beats.seal[4]; },
        /** The caret, or what is selected, between two indices of the text. */
        caret(on, a, b) { nib = on; from = a; to = b; beat = 0; dirty = true; },
        /** The index under a point of the sheet, and the one a key leads to from index `i`; `x` is the column that Up and Down keep to. */
        index: (x, y) => near(x, Math.round((y + 16 - TOP) / LINE)), column: i => stopAt(i).x,
        step(i, key, x) { const { y } = stopAt(i), last = glyphs.stops.at(-1).y; return key === 'Home' ? near(-1e9, y) : key === 'End' ? near(1e9, y) : key === 'ArrowUp' ? (y ? near(x, y - 1) : 0) : y < last ? near(x, y + 1) : glyphs.stops.length - 1; },
        tick(dt) {
            if (nib && !act && !got && !reduced) { const a = beat % 1.1 < .6; beat += dt; if (a !== beat % 1.1 < .6) dirty = true; }
            if (slide < 1) { slide += dt / .4; dirty = true; if (slide >= 1) old = null; }
            if (act) {
                const last = beats[act.kind].at(-1) + .3; if (act.t < last) { act.t += dt; dirty = true; while (thumps.length && act.t >= thumps[0][0]) sound(thumps.shift()[1]); }
                else if (act.kind === 'open') { act = null; dirty = true; end?.(); end = null; }
            } else if (done < glyphs.length && slide >= 1) { // the pen keeps up with the typist: faster the further behind it is
                let n = dt * (190 + 26 * (glyphs.length - done)); if (seen++ % 24 === 0) sound('pen');
                while (n > 0 && done < glyphs.length) { const q = glyphs[done], m = points(q), to = Math.min(m, part + n); write(q, Math.max(0, part - 1), to); n -= to - part + .01; if (to >= m) { done++; part = 0; } else part = to; }
                dirty = true;
            }
            if (!dirty) return false; dirty = false; draw(); return true;
        },
        close() { for (const c of [canvas, sheet, ink, env.lining, env.pocket, env.flap, wax]) c.width = c.height = 0; end?.(); },
    };
}
