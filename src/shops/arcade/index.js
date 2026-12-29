// KOTODAMA: a cabinet that plays Wordle against itself. The moon is the word list, one star a word.
import { trace } from './glyphs.js';
import { moon } from './moon.js';
import { deck } from './deck.js';
import { here } from '../here.js';
export const surfaces = { screen: { w: 768, h: 1024 }, keys: { w: 1024, h: 384 } };
export const sounds = ['key', 'sweep', 'judge', 'sift', 'caught', 'escaped', 'refuse'];
const AMBER = '#ffcd83', RED = '#ff3f31', CYAN = '#38d6ff', PALE = '#ffe4bf', TAU = Math.PI * 2, CX = 384, CY = 370, R = 222;
const POW = [1, 3, 9, 27, 81], digits = fb => POW.map(p => Math.floor(fb / p) % 3), ease = x => 1 - (1 - x) ** 3;

export async function open({ phone, reduced, sound, say, visit, signal }) {
    const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const screen = make(768, 1024), g = screen.getContext('2d', { alpha: false }), soft = make(192, 256), s = soft.getContext('2d', { alpha: false }), lines = make(1, 6);
    { const l = lines.getContext('2d'); [.26, .08, 0, 0, .08, .26].forEach((a, y) => { l.fillStyle = `rgba(0,0,0,${a})`; l.fillRect(0, y, 1, 1); }); } const scan = g.createPattern(lines, 'repeat');
    const board = deck(make(1024, 384), reduced), worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    let words = [], cut = 0, index = new Map(), sky = null, closed = false, dirty = true, show = null, wait = 0, tweens = [], asked = 0, caught = 0, idle = 0;
    // What the tube shows.
    const V = { rows: [], count: 0, best: null, arm: -1, marks: [], entry: null, refused: false, end: null, yours: '', glow: 0 };

    // ---- drawing
    const text = (t, x, y, h, color, align, alpha = 1, w = h / 10 + .9) => { g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); trace(g, t, x, y, h, align); g.stroke(); g.globalAlpha = 1; };
    const ring = (x, y, r, a = 0, b = TAU) => { g.beginPath(); g.arc(x, y, r, a, b); };
    function draw() {
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, 768, 1024); g.lineCap = g.lineJoin = 'round';
        g.font = '58px "Oboro JP"'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = RED; g.fillText('言霊', 40, 90);
        text('KOTODAMA', 178, 46, 26, PALE); text('PLAYS WORDLE', 178, 82, 13, AMBER, -1, .62, 1.8);
        if (caught) { text(String(caught), 728, 46, 26, AMBER, 1); text('CAUGHT', 728, 82, 13, AMBER, 1, .62, 1.8); }
        if (sky) heavens(); rows();
        if (V.entry === null && !V.mine && V.lure) text('HIDE A WORD FROM ME. TYPE IT BELOW.', CX, 996, 17, CYAN, 0, .95, 2.2);
        s.globalCompositeOperation = 'copy'; s.imageSmoothingQuality = 'high'; s.drawImage(screen, 0, 0, 192, 256); s.drawImage(soft, 0, 0, 192, 256, 0, 0, 64, 85);
        g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high'; g.globalAlpha = .55; g.drawImage(soft, 0, 0, 64, 85, 0, 0, 768, 1020);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = scan; g.fillRect(0, 0, 768, 1024);
    }
    function heavens() {
        const typing = V.entry !== null, far = typing ? .16 : V.end ? .5 : 1;
        g.globalAlpha = far; g.globalCompositeOperation = 'lighter'; g.drawImage(sky.canvas, CX - 240, CY - 240); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        sky.rim.forEach(({ a, letter, left }) => text(letter, CX + Math.sin(a) * (R + 21), CY - Math.cos(a) * (R + 21) - 6, 12, AMBER, 0, (left ? .95 : .2) * (typing ? .3 : 1), 1.7));
        if (V.arm >= 0) {
            g.strokeStyle = CYAN; g.lineWidth = 2.5; for (let i = 0; i < 26; i++) { const a = V.arm - i * .011; if (a < 0) break; g.globalAlpha = i ? .3 * (1 - i / 26) : 1; g.beginPath(); g.moveTo(CX, CY); g.lineTo(CX + Math.sin(a) * (R + 6), CY - Math.cos(a) * (R + 6)); g.stroke(); } g.globalAlpha = 1;
        }
        g.strokeStyle = CYAN; g.lineWidth = 3; V.marks.forEach((a, i) => { g.globalAlpha = i === V.marks.length - 1 ? 1 : .4; g.beginPath(); for (const r of [R + 3, R + 11]) g[r === R + 3 ? 'moveTo' : 'lineTo'](CX + Math.sin(a) * r, CY - Math.cos(a) * r); g.stroke(); }); g.globalAlpha = 1;
        if (typing) return entry();
        if (V.end) return ending();
        text(Math.round(V.count).toLocaleString('en-US'), 40, 134, 34, PALE); text(Math.round(V.count) === 1 ? 'WORD LEFT' : 'WORDS LEFT', 40, 180, 13, AMBER, -1, .62, 1.8);
        if (V.best) { text(V.best[0], 728, 134, 34, CYAN, 1); text(V.best[1], 728, 180, 13, CYAN, 1, .8, 1.8); }
        if (V.yours) { text(V.yours, 728, 566, 24, PALE, 1); text('YOUR WORD', 728, 602, 13, AMBER, 1, .62, 1.8); }
        names();
    }
    // With a dozen left, the stars get their names.
    function names() {
        const l = sky.few(); if (!l.length || V.count > 12.5 || V.arm >= 0) return; for (const side of [-1, 1]) {
            const list = l.filter(p => (p.x < CX ? -1 : 1) === side).sort((a, b) => a.y - b.y); let last = -1e9; const ys = list.map(p => last = Math.max(p.y, last + 25)), over = Math.max(0, (ys.at(-1) ?? 0) - (CY + R)), mean = list.reduce((m, p, i) => m + ys[i] - p.y, 0) / (list.length || 1);
            list.forEach((p, i) => { const y = ys[i] - Math.max(over, mean), x = p.x + side * (list.length > 1 ? 34 : 18); g.strokeStyle = AMBER; g.globalAlpha = .5; g.lineWidth = 1.5; g.beginPath(); g.moveTo(p.x + side * 7, p.y); g.lineTo(x, y); g.stroke(); text(words[p.word].toUpperCase(), x + side * 6, y - 8, 16, PALE, -side, 1, 2.2); });
        }
    }
    function entry() {
        const bad = V.refused; text(V.short ? 'FIVE LETTERS' : 'HIDE A WORD', CX, 262, 22, bad || V.short ? RED : AMBER, 0, .9);
        for (let i = 0; i < 5; i++) { const x = CX + (i - 2) * 76; g.strokeStyle = bad ? RED : i === V.entry.length ? CYAN : AMBER; g.globalAlpha = i === V.entry.length ? 1 : .5; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 27, 408); g.lineTo(x + 27, 408); g.stroke(); if (V.entry[i]) text(V.entry[i], x, 330, 60, bad ? RED : PALE, 0, 1, 5); }
        g.globalAlpha = 1; if (bad) text(`NOT ONE OF THE ${words.length.toLocaleString('en-US')}`, CX, 446, 16, RED, 0, .9);
    }
    // 4.12: all 14,855 words played by the C++ solver, 14,828 of them caught within six turns.
    function ending() {
        const { word, turns, won } = V.end, a = V.glow, color = won ? PALE : RED; g.fillStyle = '#000'; g.globalAlpha = .62 * a; g.fillRect(CX - 214, CY - 78, 428, 150); g.globalAlpha = 1;
        text(word, CX, CY - 50, 76, color, 0, a, 6); text(won ? `CAUGHT IN ${turns}` : 'IT GOT AWAY', CX, CY + 48, 22, won ? AMBER : RED, 0, a);
        g.strokeStyle = won ? AMBER : RED; g.lineWidth = 3; g.globalAlpha = a; ring(CX, CY, R + 4, -Math.PI / 2, -Math.PI / 2 + TAU * a); g.stroke(); g.globalAlpha = 1;
        text('AVERAGE 4.12 TURNS', 40, 602, 13, AMBER, -1, .62 * a, 1.8);
    }
    // Six turns. The bar runs from knowing nothing to knowing the word: log2 of the list, 13.86 bits.
    function rows() {
        const Y = 686, H = 57, X0 = 372, X1 = 728, all = Math.log2(words.length || 2), at = b => X0 + (X1 - X0) * Math.min(1, b / all);
        text('BITS', X0, Y - 48, 13, AMBER, -1, .62, 1.8); text('HOPED', X1 - 66, Y - 48, 13, CYAN, 1, .8, 1.8); text('GOT', X1, Y - 48, 13, AMBER, 1, 1, 1.8);
        for (let r = 0; r < 6; r++) {
            const y = Y + r * H, row = V.rows[r];
            for (let i = 0; i < 5; i++) {
                const x = 62 + i * 58, c = row?.word[i], f = row?.shown > i ? row.fb[i] : -1;
                if (!c) { g.fillStyle = AMBER; g.globalAlpha = .22; ring(x, y, 2.5); g.fill(); g.globalAlpha = 1; continue; }
                if (f === 2) { g.fillStyle = RED; ring(x, y, 24); g.fill(); text(c, x, y - 13, 26, '#000', 0, 1, 5); }
                else if (f === 1) { g.strokeStyle = CYAN; g.lineWidth = 3.4; ring(x, y, 22.5); g.stroke(); text(c, x, y - 12, 24, CYAN, 0, 1, 3.4); }
                else text(c, x, y - 13, 26, f ? PALE : AMBER, 0, f ? 1 : .38, 3.2);
            }
            g.fillStyle = AMBER; g.globalAlpha = .16; g.fillRect(X0, y + 13, X1 - X0, 2); g.globalAlpha = 1; if (!row || row.bar < 0) continue;
            const from = at(row.from), to = at(row.from + (row.got - 0) * row.bar), hope = at(row.from + row.hoped); g.fillStyle = AMBER; if (row.got > .005) g.fillRect(from, y + 9, Math.max(4, to - from), 10); g.fillStyle = CYAN; g.fillRect(hope - 1.5, y + 4, 3, 20);
            if (row.got > .005) { text((row.got * row.bar).toFixed(1), X1, y - 21, 16, AMBER, 1, 1, 2.2); text(row.hoped.toFixed(1), X1 - 66, y - 21, 16, CYAN, 1, .8, 2.2); }
        }
    }

    // ---- the show: a generator that yields how long to hold
    const tween = (d, fn) => { if (reduced) fn(1); else tweens.push({ t: 0, d, fn }); };
    const pick = i => words[i].toUpperCase();
    function* perform({ answer: a, turns }, yours) {
        Object.assign(V, { rows: [], best: null, arm: -1, marks: [], entry: null, end: null, yours: yours ? pick(a) : '', glow: 0 }); sky.reset(); board.clear(); const n0 = V.count; tween(.7, k => { V.count = n0 + (words.length - n0) * ease(k); }); yield .9;
        let known = 0;
        for (const { guess, bits, climb, fb, before, left } of turns) {
            if (climb.length) {                                                     // the arm reads every guess, a to z, and keeps the best
                sound('sweep'); V.marks = []; const steps = climb.map(([i, b]) => [sky.angle(i), pick(i), `${b.toFixed(2)} BITS`]); let k = 0;
                tween(V.rows.length ? 1.25 : 1.8, x => { V.arm = x < 1 ? x * TAU : -1; while (k < steps.length && (x === 1 || steps[k][0] <= x * TAU)) { V.marks.push(steps[k][0]); V.best = steps[k++].slice(1); } }); yield V.rows.length ? 1.6 : 2.15;
            } else { V.marks = [sky.angle(guess)]; V.best = [pick(guess), left.length === 1 && before === 1 ? 'CERTAIN' : 'EVEN ODDS']; dirty = true; yield .5; }
            const row = { word: '', fb: digits(fb), shown: 0, bar: -1, from: known, got: Math.log2(before / left.length), hoped: bits }; V.rows.push(row);
            for (const c of pick(guess)) { row.word += c; board.press(c); sound('key'); dirty = true; yield .13; } board.press('>'); yield .35; sound('judge');
            for (let i = 0; i < 5; i++) { row.shown = i + 1; board.know(row.word[i], row.fb[i]); dirty = true; yield .13; } yield .15;
            sound('sift'); sky.keep(left); row.bar = 0; const n = V.count; tween(.9, x => { row.bar = ease(x); V.count = Math.exp(Math.log(n) + (Math.log(left.length) - Math.log(n)) * ease(x)); }); known += row.got;
            V.best = null; V.marks = []; yield fb === 242 ? .5 : left.length <= 12 ? 2 : 1.5;
        }
        const won = turns.at(-1).fb === 242; if (won) caught++; V.end = { word: pick(a), turns: turns.length, won }; V.best = null; V.marks = []; V.count = won ? 1 : V.count; tween(.8, x => { V.glow = x; }); sound(won ? 'caught' : 'escaped');
        if (yours) say(`${won ? `Caught in ${turns.length}` : 'It got away'}. Guesses: ${turns.map(t => words[t.guess]).join(', ')}.`); yield yours ? 6 : 3.6;
        if (!reduced) next();
    }
    const send = i => { worker.postMessage({ id: ++asked, answer: i }); };
    const next = () => { V.mine = false; send(cut + Math.floor(Math.random() * (words.length - cut))); };          // the common words end the list
    worker.onmessage = ({ data }) => {
        if (closed) return;
        if (data.cut) { words = data.words.match(/.{5}/g); cut = data.cut; index = new Map(words.map((w, i) => [w, i])); sky = moon(words, cut, R, CX, CY, reduced); if (V.entry === null) next(); dirty = true; return; }
        if (data.id !== asked || V.entry !== null) return; tweens = []; wait = 0; show = perform(data, V.mine); if (reduced) { while (!show.next().done); show = null; } dirty = true;
    };

    // ---- a visitor's word
    const enter = c => {
        if (closed) return; idle = 0; dirty = true; if (/^[A-Z]$/.test(c)) sound('key'); board.press(c);
        V.short = false; if (V.entry === null) { if (!/^[A-Z]$/.test(c)) return; V.entry = ''; show = null; asked++; tweens = []; V.arm = -1; V.marks = []; V.rows = []; V.end = null; V.best = null; V.yours = ''; sky?.reset(); board.clear(); }
        if (c === '<') { V.entry = V.entry.slice(0, -1); V.refused = false; } else if (c !== '>') { if (V.refused) { V.entry = ''; V.refused = false; } if (V.entry.length < 5) V.entry += c; }
        else if (V.entry.length === 5 && words.length) {
            const i = index.get(V.entry.toLowerCase()); if (i === undefined) { V.refused = true; sound('refuse'); say(`${V.entry} is not in the word list.`); }
            else { say(`Hunting ${V.entry}.`); V.entry = null; V.mine = true; V.yours = pick(i); send(i); }
        }
        else if (words.length) { V.short = true; sound('refuse'); say('It takes five letters.'); }
        if (input.value.toUpperCase() !== (V.entry ?? '')) input.value = V.entry ?? '';
    };
    // Keyboard and screen-reader path: unseen until focused. On phones it hangs inside the keys canvas.
    const form = document.createElement('form'), input = Object.assign(document.createElement('input'), { type: 'text', maxLength: 5, autocomplete: 'off', autocapitalize: 'none', spellcheck: false }), go = Object.assign(document.createElement('button'), { textContent: 'Hunt it' }), label = document.createElement('label');
    label.append('Hide a five-letter word for the cabinet to find ', input); const source = Object.assign(document.createElement('a'), { href: 'https://github.com/amuhak/WordleSolver', target: '_blank', rel: 'noopener', textContent: 'Source on GitHub' }); form.append(label, go, source); form.className = 'arcade-controls';
    input.oninput = () => { const v = input.value.toUpperCase().replace(/[^A-Z]/g, ''); if (V.entry === null && v) { enter(v[0]); } if (V.entry !== null) V.entry = v; V.refused = false; input.value = v; idle = 0; dirty = true; };
    form.onsubmit = e => { e.preventDefault(); enter('>'); }; if (phone) board.canvas.append(form);

    const shop = {
        canvas: { screen, keys: board.canvas }, controls: phone ? null : form,
        tick(t, dt) {
            if (closed) return []; const out = [], lure = reduced || t % 2.4 < 1.7; if (lure !== V.lure) { V.lure = lure; if (V.entry === null) dirty = true; }
            if (tweens.length) { dirty = true; for (const w of tweens) { w.t += dt; w.fn(Math.min(1, w.t / w.d)); } tweens = tweens.filter(w => w.t < w.d); }
            if (show && (wait -= dt) <= 0) { const r = show.next(); if (r.done) show = null; else wait = Math.max(0, wait + r.value); }
            if (V.entry !== null && !reduced && (idle += dt) > 25) { V.entry = null; V.refused = false; input.value = ''; if (words.length) next(); }
            if (sky?.tick(dt, V.count)) dirty = true; if (dirty) { dirty = false; draw(); out.push('screen'); } if (board.tick(dt)) out.push('keys'); return out;
        },
        pointer(surface, type, u, v) { if (surface !== 'keys') return; const k = board.hit(u, v); if (type === 'down') { board.hold(k); if (k && k !== 'plate') enter(k); } else if (type === 'up') { if (k === 'plate' && board.held === 'plate') visit('https://github.com/amuhak/WordleSolver'); board.hold(null); } else if (type === 'cancel') board.hold(null); },
        cursor: (surface, u, v) => surface === 'keys' && board.hit(u, v) ? 'pointer' : '',
        key(e) { if (e.ctrlKey || e.metaKey || e.altKey) return false; const c = e.key === 'Enter' ? '>' : e.key === 'Backspace' ? '<' : /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : ''; if (!c || (V.entry === null && c.length && !/[A-Z]/.test(c))) return false; enter(c); return true; },
        close() { if (closed) return; closed = true; worker.terminate(); show = null; tweens = []; form.remove(); for (const c of [screen, soft, lines, board.canvas, sky?.canvas]) if (c) c.width = c.height = 0; }
    };
    signal?.addEventListener('abort', shop.close, { once: true }); if (signal?.aborted) shop.close(); await here(worker, signal); return shop;
}
