// Billion Rows Bank: this visitor's own processor counts a billion rows, one line per core, against the 5.9 seconds of the project's Main.java.
import CITIES from './cities.js';
import { here } from '../here.js';
export const surfaces = { board: { w: 1280, h: 800 }, machine: { w: 1024, h: 640 }, receipt: { w: 480, h: 720 } };
export const sounds = ['count', 'stamp', 'feed'];
const GOAL = 1e9, JAVA = 5.886, CAP = 20, AMBER = '#ffa84b', TEAL = '#3fffcd', COOL = '#9fdcff', HOT = '#ff8f78', DIM = 'rgba(255,214,170,.55)', F = "'Oboro', 'Oboro JP', sans-serif", M = "'Oboro Mono', 'Oboro JP', monospace", make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export async function open(ctx) {
    const { tall, reduced, sound, say, visit, signal } = ctx, cores = Math.max(1, Math.min(32, navigator.hardwareConcurrency || 4)), [BW, BH] = tall ? [960, 720] : [1280, 800], board = make(BW, BH), machine = make(1024, 640), receipt = make(480, 720), b = board.getContext('2d', { alpha: false }), m = machine.getContext('2d', { alpha: false }), r = receipt.getContext('2d', { alpha: false });
    const names = CITIES.map(c => c[0]), cols = 2, rows = tall ? 12 : 14, page = cols * rows, pages = Math.ceil(names.length / page), sum = new Map(); let team = [], state = 'idle', start = 0, time = 0, total = 0, closed = false, ready = 0, turn = 0, at = 0, dirty = { board: true, machine: true, receipt: true }, over = false, down = false, left = 0, print = 0, last = null, runs = 0; const me = {};
    if (ctx.keep) ({ team, state, start, time, total, ready, left, print, last, runs } = ctx.keep);      // the phone was turned: the counters go on, for another board
    const text = (g, s, x, y, size, color, o = {}) => { g.font = `${o.w || 400} ${size}px ${o.f || F}`; g.fillStyle = color; g.textAlign = o.a || 'left'; g.letterSpacing = (o.gap || 0) + 'px'; g.fillText(s, x, y); g.letterSpacing = '0px'; }, deg = v => (v / 10).toFixed(1).replace('-', '−');
    function drawBoard() {
        b.fillStyle = '#040505'; b.fillRect(0, 0, BW, BH); const w = (BW - 60) / cols, h = (BH - 78) / rows, S = tall ? 26 : Math.min(h * .66, 34), X = tall ? [w * .60, w * .77, w * .94] : [w * .60, w * .775, w * .95];
        for (let c = 0; c < cols; c++) {
            const x = 30 + c * w + c * 14; [['都市 CITY', 0], ['°C', X[0] - 58], ['MIN', X[0]], ['MEAN', X[1]], ['MAX', X[2]]].forEach(([s, q]) => text(b, s, x + q, 46, 22, DIM, { a: q ? 'right' : 'left', gap: 1 }));
            for (let i = 0; i < rows; i++) { const n = names[at * page + c * rows + i]; if (!n) continue; const y = 72 + h * (i + .72), q = sum.get(n); if (i % 2) { b.fillStyle = 'rgba(255,190,120,.045)'; b.fillRect(x - 10, y - h * .72, w - 8, h); } text(b, n, x, y, S, '#ffe4bf'); const v = q ? [deg(q[1]), deg(q[3] / q[0]), deg(q[2])] : ['–', '–', '–']; v.forEach((s, j) => text(b, s, x + X[j], y, S, q ? [COOL, AMBER, HOT][j] : 'rgba(255,214,170,.25)', { a: 'right', f: M, w: j === 1 ? 500 : 400 })); }
        }
    }
    const key = [664, 516, 320, 92], inKey = (u, v) => u * 1024 > key[0] - 16 && u * 1024 < key[0] + key[2] + 16 && v * 640 > key[1] - 16 && v * 640 < key[1] + key[3] + 24;
    function drawMachine() {
        const g = m, busy = state === 'run', L = 40, R = 984, wide = R - L; g.fillStyle = '#030404'; g.fillRect(0, 0, 1024, 640);
        text(g, Math.min(total, GOAL).toLocaleString('en-US').padStart(13), R, 96, 76, TEAL, { a: 'right', f: M, w: 500 }); text(g, '行 ROWS', L, 92, 30, DIM); const T = 136, B = 478, n = cores, h = Math.min((B - T) / n, 44), top = T + ((B - T) - h * n) / 2, java = Math.min(1, (busy ? time : state === 'done' ? Math.max(time, last?.s || 0) : 0) / JAVA);
        for (let i = 0; i < n; i++) { const y = top + i * h, p = Math.min(1, (team[i]?.rows || 0) / (GOAL / n)); g.fillStyle = 'rgba(63,255,205,.10)'; g.fillRect(L, y + h * .16, wide, h * .68); g.fillStyle = TEAL; g.fillRect(L, y + h * .16, wide * p, h * .68); }
        if (busy || state === 'done') { const x = L + wide * java; g.fillStyle = AMBER; g.fillRect(x - 3, T - 14, 6, B - T + 26); text(g, 'Main.java', x < 200 ? x + 12 : x - 12, B + 34, 24, AMBER, { a: x < 200 ? 'left' : 'right' }); }
        text(g, `${n} ${n > 1 ? 'cores' : 'core'}`, L, 596, 34, '#ffe4bf'); text(g, `${time.toFixed(2)} s`, L + 200, 596, 44, '#ffe4bf', { f: M, w: 500 }); const [x, y, w, k] = key, on = !busy && ready === cores; g.fillStyle = on ? (down ? '#c97a28' : over ? '#ffc179' : AMBER) : 'rgba(255,168,75,.16)'; g.beginPath(); g.roundRect(x, y, w, k, 10); g.fill(); text(g, busy ? 'COUNTING' : ready < cores ? 'WAIT' : runs ? 'COUNT AGAIN' : 'COUNT', x + w / 2, y + 60, 38, on ? '#1b0f04' : DIM, { a: 'center', w: 700, gap: 1 });
    }
    function drawReceipt() {
        const g = r, ink = '#1d1a17'; g.fillStyle = '#ece6d8'; g.fillRect(0, 0, 480, 720); const L = 36, R = 444, line = y => { g.strokeStyle = 'rgba(29,26,23,.5)'; g.setLineDash([6, 6]); g.lineWidth = 2; g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke(); g.setLineDash([]); }; g.save(); g.beginPath(); g.rect(0, 0, 480, last ? 720 * Math.min(1, print) : 720); g.clip();
        text(g, '十億行', 240, 82, 58, ink, { a: 'center', w: 700, gap: 6 }); text(g, 'BILLION ROWS BANK', 240, 120, 23, ink, { a: 'center', gap: 2 }); line(150); const pair = (y, a, z, s = 28) => { text(g, a, L, y, 26, ink); text(g, z, R, y, s, ink, { a: 'right', f: M, w: 500 }); };
        if (!last) { pair(214, 'Rows', '1,000,000,000', 26); pair(262, 'Main.java', '5.9 s'); line(300); text(g, 'Your time goes here.', L, 356, 26, 'rgba(29,26,23,.62)'); }
        else { pair(204, last.all ? 'Rows' : 'Rows so far', last.n.toLocaleString('en-US'), 26); pair(248, 'Cores', String(cores)); pair(292, 'Rows a second', `${Math.round(last.n / last.s / 1e6)} M`); line(326); text(g, last.all ? 'Your computer' : 'A billion would take', L, 378, 28, ink, { w: 700 }); text(g, `${last.whole.toFixed(1)} s`, R, 446, 66, ink, { a: 'right', f: M, w: 500 }); text(g, 'Main.java', L, 500, 28, ink, { w: 700 }); text(g, '5.9 s', R, 512, 44, ink, { a: 'right', f: M, w: 500 }); line(546); text(g, 'Your rows were in memory already.', L, 586, 21, ink); text(g, 'Java read 13.8 GB from a file.', L, 614, 21, ink); if (print > 1.25) { g.save(); g.translate(112, 428); g.rotate(-.2); g.globalAlpha = .82; g.strokeStyle = '#c0261a'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 42, 0, 7); g.stroke(); text(g, '済', 0, 18, 48, '#c0261a', { a: 'center', w: 700 }); g.restore(); } }
        text(g, 'github.com/amuhak/1brc', 240, 684, 23, ink, { a: 'center' }); g.restore();
    }
    const merge = () => { sum.clear(); for (const w of team) for (const [n, c, lo, hi, s] of w.table || []) { const q = sum.get(n); if (q) { q[0] += c; q[1] = Math.min(q[1], lo); q[2] = Math.max(q[2], hi); q[3] += s; } else sum.set(n, [c, lo, hi, s]); } dirty.board = true; };
    /** Nobody saw this one: the page was hidden, and a phone may have stood still meanwhile. */
    const drop = () => { if (document.hidden && state === 'run' && team[0].of === me) { runs--; last = null; finish(); } };
    function finish() { state = 'stopping'; left = cores; team.forEach(w => w.w.postMessage({ stop: true })); }
    function run() { if (state === 'run' || state === 'stopping' || ready < cores || closed || team[0].of !== me) return; state = 'run'; runs++; total = time = 0; print = 0; last = null; team.forEach(w => { w.rows = 0; w.table = null; }); sum.clear(); dirty = { board: true, machine: true, receipt: true }; start = performance.now(); team.forEach(w => w.w.postMessage({ run: 3600 })); go.disabled = true; sound('count'); say('Counting a billion rows.'); }
    if (!ctx.keep) for (let i = 0; i < cores; i++) { const w = new Worker(new URL('./count.js', import.meta.url), { type: 'module' }); team.push({ w, rows: 0, table: null }); w.postMessage({ make: 4 << 20, seed: 1 + i * 7919 }); }
    for (const q of team) {
        const { w } = q; q.of = me; w.onerror = e => { console.warn('A counter failed.', e.message); };
        w.onmessage = ({ data: d }) => {
            if (closed) return; if (d.ready) { if (++ready === cores) { go.disabled = false; dirty.machine = true; } return; }
            if (d.stopped) { q.table = d.table; if (!--left) { go.disabled = false; if (!last) { state = 'idle'; total = time = 0; for (const q of team) { q.rows = 0; q.table = null; } merge(); dirty.machine = true; say('The count was dropped, because the page was hidden.'); return; } state = 'done'; merge(); sound('feed'); say(last.all ? `Done: a billion rows in ${last.s.toFixed(1)} seconds on ${cores} cores. Main.java took 5.9.` : `A billion rows would take ${last.whole.toFixed(0)} seconds here. Main.java took 5.9.`); } return; }
            if (state !== 'run') return; q.rows = d.rows; if (d.table) q.table = d.table; total = team.reduce((s, q) => s + q.rows, 0); time = (performance.now() - start) / 1000; dirty.machine = true; if (total >= GOAL || time > CAP) { last = { n: total, s: time, all: total >= GOAL, whole: time * GOAL / total }; finish(); }
        };
    }
    const controls = document.createElement('div'), go = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Count a billion rows', onclick: run, disabled: ready < cores || state === 'run' || state === 'stopping' }); controls.className = 'onebrc-controls'; controls.append(go); let fresh = 0;
    const stop = () => { closed = true; document.removeEventListener('visibilitychange', drop); team.forEach(q => q.of === me && q.w.terminate()); }; signal?.addEventListener('abort', stop, { once: true }); document.addEventListener('visibilitychange', drop);
    if (ctx.keep) merge(); else await Promise.all(team.map(q => here(q.w, signal)));
    return {
        canvas: { board, machine, receipt }, tall: !!tall, keep: () => ({ team, state, start, time, total, ready, left, print, last, runs }), controls,
        tick(t, dt) {
            if (closed) return []; if (state === 'run') { time = (performance.now() - start) / 1000; dirty.machine = true; if ((fresh += dt) > .4) { fresh = 0; merge(); } }
            if (sum.size && (turn += dt) > (reduced ? 9 : 4.5)) { turn = 0; at = (at + 1) % pages; dirty.board = true; }
            if (state === 'done' && print < 1.5) { const p = print; print = reduced ? 1.5 : print + dt / 1.6; if (p <= 1.25 && print > 1.25) sound('stamp'); dirty.receipt = true; }
            const out = Object.keys(dirty).filter(k => dirty[k]); for (const k of out) ({ board: drawBoard, machine: drawMachine, receipt: drawReceipt })[k](); dirty = {}; return out;
        },
        pointer(s, type, u, v) { if (s === 'receipt') { if (type === 'up') visit('https://github.com/amuhak/1brc'); return; } if (s !== 'machine') return; const on = type !== 'cancel' && inKey(u, v); if (type === 'down') down = on; else if (type === 'up') { if (on && down) run(); down = false; } else if (type === 'cancel') down = false; if (on !== over || type !== 'move') { over = on; dirty.machine = true; } },
        cursor(s, u, v) { return s === 'receipt' || s === 'machine' && inKey(u, v) && state !== 'run' ? 'pointer' : ''; },
        key(e) { if (e.ctrlKey || e.metaKey || e.altKey || e.key !== 'Enter' && e.key !== 'c') return false; run(); return true; },
        close() { stop(); signal?.removeEventListener('abort', stop); controls.remove(); },
    };
}
