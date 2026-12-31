// Night school: a chalkboard that asks linear algebra, and a shelf of notebooks. For LockIn.
import { Slate } from './slate.js';
import { line, rng, path } from './hand.js';
import bank from './questions.js';
import { shelf } from './spines.js';
import { ballast } from './tube.js';

export const surfaces = { blackboard: { w: 1536, h: 768 }, spines: { w: 1024, h: 256 }, tube: { w: 64, h: 8 } };
export const sounds = ['chalk', 'wipe', 'tap', 'book'];

// The wide board has the answers in a column at the right. A phone's is tall: question, working, answers two by two, and the class corner along the foot.
const WIDE = { W: 1536, H: 768, EDGE: 1322, FOOT: 792, BAR: 1282, WORK: 728, NEXT: 1116, TALLY: [1366, 398], LOCK: [1345, 530, 1536, 710], FLOWER: [838, 676] };
const TALL = { W: 1024, H: 1152, EDGE: 1050, FOOT: 990, BAR: 980, WORK: 640, NEXT: 806, TALLY: [420, 1040], LOCK: [30, 1010, 390, 1152], FLOWER: [900, 560] };
const LEFT = 54, SPEED = 3000, LOCKIN = 'https://lockin.amuhak.com/', RETURN = [4, 12, 30];   // LockIn's own review intervals, in questions
const KAN = '〇一二三四五六七八九十', kanji = n => (n > 19 ? KAN[n / 10 | 0] : '') + (n > 9 ? '十' : '') + (n % 10 ? KAN[n % 10] : '');
const today = () => { const d = new Date(); return kanji(d.getMonth() + 1) + '月' + kanji(d.getDate()) + '日'; };
const plain = s => s.replace(/\[([^\]]*)\]/g, (_, m) => '[' + m.replace(/;/g, '; ') + ']').replace(/\^T/g, ' transpose').replace(/\^\{−1\}/g, ' inverse').replace(/\^\{?(−?\w+)\}?/g, ' to the $1').replace(/√\{(\w+)\}/g, 'root $1').replace(/[{}_]/g, '');

function bake(signal, { W, H }, tall) {
    return new Promise((ok, no) => {
        const w = new Worker(new URL('./bake.js', import.meta.url), { type: 'module' }), end = f => v => { w.terminate(); f(v); };
        w.onmessage = end(e => ok(e.data)); w.onerror = end(no); signal?.addEventListener('abort', end(() => no(new DOMException('left', 'AbortError'))), { once: true });
        w.postMessage({ w: W, h: H, day: today(), tall });
    });
}

export async function open(ctx) {
    const { reduced, sound, say, visit, signal, tall } = ctx, plan = tall ? TALL : WIDE, { W, H, EDGE } = plan, slate = new Slate(W, H, await bake(signal, plan, tall)), rand = rng(Date.now() | 1);
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    const books = shelf(rand), tube = ballast(reduced, rand), todo = [];   // what the chalk has still to do
    let phase = 'write', seq = 0, next = 0, now, rows = [], left = 0, total = 1, barAt = 0, right = 0, ends = 0, closed = false, due = new Map(); if (ctx.keep) ({ seq, next, due, right } = ctx.keep);      // the phone was turned: the same lesson, on another board
    slate.touch(0, 0, W, H); show();

    function show() { const b = slate.box; if (!b) return false; slate.box = null; g.putImageData(slate.pixels(new ImageData(b[2] - b[0], b[3] - b[1]), b), b[0], b[1]); return true; }
    const chalk = (p, wide, hue = 0) => todo.push({ p, i: 0, wide, hue, seed: rand() * 9 }), call = f => todo.push({ f }), rest = s => todo.push({ rest: s });
    function write(str, x, y, cap, wide, hue) { const l = line(str, cap, rand); l.strokes(x, y).forEach(p => chalk(p, wide, hue)); return l; }
    function wipe(x0, x1, y0, y1, keep, s = 176) { let d = 1; for (let y = y0, end = false; !end; y += s * .82, d = -d) { if (y + s >= y1) { y = Math.max(y0, y1 - s); end = true; } const a = d > 0 ? x0 : x1, b = d > 0 ? x1 : x0; todo.push({ felt: [a, b, y, s], at: a, keep, load: slate.load(s >> 1) }); } }

    // The chalk line along the top is the time left; it is wiped away from the right.
    const BAR = [LEFT, plan.BAR, 44], barX = f => BAR[0] + (BAR[1] - BAR[0]) * f;
    function pick() {
        let q = null; for (const [i, d] of due) if (d.at <= seq && (!q || d.at < due.get(q.i).at)) q = { i, again: true };
        if (!q) { while (due.has(next % bank.length) && due.size < bank.length) next++; q = { i: next++ % bank.length, again: false }; }
        return q;
    }
    function ask(old) {
        const { i, again } = old ?? pick(), q = bank[i], order = old?.order ?? q.a.map((_, j) => j); if (!old) for (let j = order.length; j-- > 1;) { const k = rand() * (j + 1) | 0; [order[j], order[k]] = [order[k], order[j]]; }
        if (!old) seq++; now = { q, i, again, order, y: 0 }; phase = 'write'; call(() => sound('chalk'));
        chalk(path([Array.from({ length: 9 }, (_, i) => [i * (BAR[1] - BAR[0]) / 8, Math.sin(i * .7) * 2])], BAR[0], BAR[2], 1, rand, 1.6), 11, 1);
        for (let s = 15; s < q.t; s += 15) chalk(path([[[0, 0], [0, 1]]], barX(s / q.t), BAR[2] + 12, 12, rand, .1), 4, 0);
        const k = write(q.k, LEFT, 104, 26, 4.8, 3); now.tag = LEFT + k.w + 36; if (again) now.tag += write('asked again', now.tag, 104, 26, 4.8, 2).w + 36;
        now.long = []; let y = 126; for (const s of q.q) { const l = line(s, 46, rand); y += l.up + 12; now.long.push([y - l.up, y + l.down, LEFT + l.w]); l.strokes(LEFT, y).forEach(p => chalk(p, 8.4)); y += Math.max(l.down, 14) + 16; } now.y = y;
        call(() => sound('chalk')); rows = []; const lines = order.map(j => line(q.a[j], /[[{]/.test(q.a[j]) ? 40 : 46, rand)), high = lines.map(l => l.up + l.down), gap = (H - 118 - 34 - high.reduce((a, b) => a + b)) / 4; let r = 118;
        lines.forEach((l, j) => { const x = tall ? 60 + (j & 1) * 480 : 968; if (tall) r = 650 + (j >> 1) * 164; const top = r, base = tall ? r + 82 + (l.up - l.down) / 2 : r + gap / 2 + l.up, mid = base - 23; write(String(j + 1), x, base, 28, 5, 3); l.strokes(x + 56, base).forEach(p => chalk(p, 8.4)); r += tall ? 164 : high[j] + gap; rows.push({ x: x + 56, x0: x - 30, x1: tall ? x + 450 : EDGE, y0: top, y1: r, mid: base + (l.down - l.up) / 2, w: l.w, h: high[j], right: !order[j], base: mid }); });
        call(() => { phase = 'ask'; left = total = q.t; barAt = 1; label(); say([...again ? ['Asked again.'] : [], ...q.q.map(plain), ...order.map((j, n) => `${n + 1}: ${plain(q.a[j])}.`), `${q.t} seconds.`].join(' ')); });
    }
    function ring(r, hue, wide) { const a = r.w / 2 + 34, b = r.h / 2 + 12, x = r.x + r.w / 2, p = []; for (let i = 0; i <= 14; i++) { const t = -2.2 + i * .5, k = 1 + i * .006; p.push([x + Math.cos(t) * a * k, r.mid + Math.sin(t) * b * k]); } chalk(path([p], 0, 0, 1, rand, 2.5), wide, hue); }
    // The flower a teacher draws round good work.
    function flower(x, y, s) {
        const p = [], q = []; for (let i = 0; i <= 26; i++) { const t = i * .62, k = 4 + i * 1.12; p.push([x + Math.cos(t) * k * s, y + Math.sin(t) * k * s]); } chalk(path([p], 0, 0, 1, rand, 1), 6, 2);
        for (let i = 0; i <= 32; i++) { const t = -1.4 + i * Math.PI / 16, k = i % 4 === 0 ? 36 : i % 4 === 2 ? 52 : 48; q.push([x + Math.cos(t) * k * s, y + Math.sin(t) * k * s]); } chalk(path([q], 0, 0, 1, rand, 1), 6, 2);
    }
    const TALLY = [['2 2 18 2'], ['10 2 10 18'], ['10 10 16 10'], ['5 9 5 18'], ['1 18 19 18']].map(([s]) => { const n = s.split(' ').map(Number); return [[[n[0], n[1]], [n[2], n[3]]]]; });
    const mark = n => { const c = (n / 5 | 0) % 6; chalk(path(TALLY[n % 5], plan.TALLY[0] + c % 3 * 50, plan.TALLY[1] + (c / 3 | 0) * 52, 1.7, rand, .4), 4.4, 0); };
    function answer(n) {
        if (phase === 'write') { rush(); return; } if (phase !== 'ask') return;
        const { q, i } = now, ok = n >= 0 && rows[n].right, good = rows.find(r => r.right); phase = 'mark'; sound(n < 0 ? 'chalk' : 'tap');
        ring(good, 1, 7);
        if (ok) mark(right++);
        else if (n >= 0) { const r = rows[n]; chalk(path([[[-26, 10], [r.w / 2, -4], [r.w + 24, -12]]], r.x, r.mid, 1, rand, 3), 7, 2); }
        let back = 0; if (!ok) { due.set(i, { at: seq + RETURN[0], box: 0 }); back = RETURN[0]; } else if (due.has(i)) { const d = due.get(i); if (++d.box > 2) due.delete(i); else d.at = seq + RETURN[d.box]; }
        rest(.35); call(() => sound('chalk')); const ls = q.w.map(s => line(s, 40, rand)), sum = ls.reduce((a, l) => a + l.up + Math.max(l.down, 10), 0), room = plan.WORK - now.y, gap = Math.min(26, (room - sum) / (ls.length + .5)); let y = Math.max(now.y + gap, now.y + (room - sum - gap * ls.length) * .45);
        ls.forEach(l => { y += l.up + gap / 2; now.long.push([y - l.up, y + l.down, LEFT + 40 + l.w]); l.strokes(LEFT + 40, y).forEach(p => chalk(p, 7.2, 1)); y += Math.max(l.down, 10) + gap / 2; });
        if (ok) { const X = plan.FLOWER[0], free = Array.from({ length: 24 }, (_, j) => 170 + j * 22).filter(c => c <= plan.FLOWER[1] && now.long.every(([a, b, r]) => r < X - 84 || c + 78 < a || c - 78 > b)).sort((a, b) => Math.abs(a - good.mid) - Math.abs(b - good.mid)); if (free.length) flower(X, free[0], 1.35); }
        const x = barX(barAt); if (x > plan.NEXT - 56) wipe(plan.NEXT - 46, plan.BAR + 18, 14, 74, .08, 64); if (back) write(`comes back in ${back}`, now.tag, 104, 26, 4.8, 2); write('next →', plan.NEXT, 68, 36, 6.4);
        say(`${ok ? 'Right.' : n < 0 ? 'Time.' : 'No.'} The answer is ${plain(q.a[0])}. ${q.w.map(plain).join('. ')}.${back ? ` It comes back after ${back} questions.` : ''}`); call(() => { phase = 'read'; label(); }); label();
        if (reduced) rush();
    }
    function onward() { if (phase !== 'read') return; phase = 'write'; sound('wipe'); wipe(-20, EDGE, -24, plan.FOOT, .06); rest(.12); ask(); label(); if (reduced) rush(); }
    function rush() { while (todo.length) step(1e9); }
    // Spends up to `px` of chalk travel on the queue.
    function step(px) {
        while (px > 0 && todo.length) {
            const j = todo[0];
            if (j.f) j.f(); else if (j.rest) { const s = px / SPEED; if (s < j.rest) { j.rest -= s; return; } px -= j.rest * SPEED; }
            else if (j.felt) { const [a, b, y, s] = j.felt, d = Math.sign(b - a), to = Math.abs(b - j.at) <= px * 2.6 ? b : j.at + d * px * 2.6; slate.felt(j.at, to, y, s, j.keep, j.load); px -= Math.abs(to - j.at) / 2.6; j.at = to; if (to !== b) return; }
            else { const n = j.p.length / 2, to = Math.min(n, j.i + Math.max(1, Math.ceil(px / 1.5))); slate.stroke(j.p, j.i, to, j.wide, j.hue, j.seed); px -= (to - j.i) * 1.5 + 14; j.i = to; if (to < n) return; }
            todo.shift();
        }
    }

    // Real buttons for thumbs, keys and screen readers.
    const controls = document.createElement('div'); controls.className = 'school-controls'; const btn = Array.from({ length: 5 }, (_, n) => { const b = document.createElement('button'); b.type = 'button'; b.onclick = () => n < 4 ? answer(n) : onward(); controls.append(b); return b; }); for (const { url, name } of books.links) { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => visit(url); controls.append(b); }
    function label() { btn.forEach((b, n) => { b.hidden = n < 4 ? phase !== 'ask' : phase !== 'read'; b.textContent = n < 4 ? now ? plain(now.q.a[now.order[n]]) : '' : 'Next question'; }); }

    const at = (u, v) => { const x = u * W, y = v * H; const [a, b, c, d] = plan.LOCK; if (x > a && y > b && x < c && y < d) return 'lockin'; if (phase === 'read' && x < EDGE && y < plan.FOOT) return 'next'; if (phase === 'ask') { const n = rows.findIndex(r => x > r.x0 && x < r.x1 && y >= r.y0 && y < r.y1); return n < 0 ? null : n; } return null; };
    let held = null;
    label(); for (let n = 0; n < right; n++) mark(n); rush(); ask(ctx.keep?.now); if (reduced) { rush(); show(); }

    return {
        canvas: { blackboard: canvas, spines: books.canvas, tube: tube.canvas }, tall, keep: () => ({ seq, next, due, right, now: phase === 'write' || phase === 'ask' ? now : null }), controls,
        tick(t, dt) {
            if (closed) return [];
            const out = []; if (todo.length) step(SPEED * dt);
            else if (phase === 'ask') {
                left -= dt; const f = Math.max(0, left / total), every = reduced ? 5 : .25;
                if (barX(barAt) - barX(f) >= (BAR[1] - BAR[0]) * every / total || !f) { slate.felt(barX(barAt) + 6, barX(f), BAR[2] - 16, 34, .12, slate.load(17)); barAt = f; }
                if (!f) answer(-1);
            }
            if (show()) out.push('blackboard'); if (books.tick(dt, reduced)) out.push('spines'); if (tube.tick(dt)) out.push('tube'); return out;
        },
        pointer(s, type, u, v) {
            if (s === 'spines') { const b = books.at(u, v); if (type === 'move') books.hover(b); else if (type === 'down') { held = b; books.press(b); } else { if (type === 'up' && b && b === held && b.url) { sound('book'); visit(b.url); } held = null; books.press(null); } return; }
            if (type === 'down') { held = at(u, v); if (phase === 'write' && todo.length) held = 'rush'; } else if (type === 'cancel') held = null;
            else if (type === 'up') { const h = at(u, v), was = held; held = null; if (was === 'rush') rush(); else if (h === null || h !== was || h < 0) return; else if (h === 'lockin') visit(LOCKIN); else if (h === 'next') onward(); else answer(h); }
        },
        cursor(s, u, v) { if (s === 'spines') return books.at(u, v)?.url ? 'pointer' : ''; const h = at(u, v); return h === null || h < 0 ? '' : 'pointer'; },
        key(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return false; const n = '1234'.indexOf(e.key);
            if (n >= 0 && e.key.length === 1 && phase === 'ask') { answer(n); return true; } if (phase === 'read' && ['Enter', ' ', 'n', 'ArrowRight'].includes(e.key)) { onward(); return true; } return false;
        },
        close() { closed = true; todo.length = 0; controls.remove(); canvas.width = canvas.height = books.canvas.width = books.canvas.height = 0; slate.cov = slate.hue = slate.tooth = slate.base = null; },
    };
}
