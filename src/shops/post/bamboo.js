// The shadow of the garden's bamboo on the paper window, swaying. Small on purpose: scaled up, its edges go soft as a shadow's do.
const N = 384, TAU = Math.PI * 2;
export function bamboo(still) {
    let seed = 20; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a), canvas = Object.assign(document.createElement('canvas'), { width: N, height: N }), g = canvas.getContext('2d', { alpha: false });
    const paper = Object.assign(document.createElement('canvas'), { width: N, height: N }); { const p = paper.getContext('2d'); p.fillStyle = '#75868a'; p.fillRect(0, 0, N, N); for (const [x, y, r, c] of [[.62, .30, .62, '176,196,200'], [.20, .98, .60, '206,150,86']]) { const s = p.createRadialGradient(x * N, y * N, 0, x * N, y * N, r * N); s.addColorStop(0, `rgba(${c},.95)`); s.addColorStop(1, `rgba(${c},0)`); p.fillStyle = s; p.fillRect(0, 0, N, N); } for (let i = 0; i < 900; i++) { p.strokeStyle = rnd() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(60,70,70,.05)'; const x = rnd() * N, y = rnd() * N, a = rnd() * TAU, l = R(5, 26); p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); p.stroke(); } }
    // culms from far (pale, blurred by layers) to near; each bends from its foot, and carries twigs of drooping leaves
    const culms = Array.from({ length: 7 }, (_, i) => { const near = i / 6; return { x: [.08, .93, .42, .74, .20, .58, .86][i] * N + R(-8, 8), w: 5 + near * 9, lean: R(-.09, .09), ink: .20 + near * .34, soft: 3.4 - near * 2.2, ph: R(0, TAU), nodes: R(38, 58), twigs: Array.from({ length: 5 + (near * 4 | 0) }, () => ({ at: R(.12, .92), side: rnd() < .5 ? -1 : 1, len: R(26, 70), rise: R(.2, .8), ph: R(0, TAU), leaves: Array.from({ length: 6 + (rnd() * 5 | 0) }, () => ({ at: R(.35, 1.05), a: R(-.55, .75), l: R(20, 44), w: R(2.6, 5) })) })) }; });
    let t = 0, wait = 0, first = true;
    function draw() {
        g.globalAlpha = 1; g.drawImage(paper, 0, 0); const gust = .5 + .32 * Math.sin(t * .23) + .18 * Math.sin(t * .61 + 1.3);
        for (const c of culms) {
            const sway = (Math.sin(t * .55 + c.ph) * .6 + Math.sin(t * .93 + c.ph * 2.1) * .3) * (.35 + gust) * 15, X = h => c.x + c.lean * N * h + sway * h * h * 1.3, Y = h => N * (1.04 - 1.1 * h); g.strokeStyle = g.fillStyle = '#0b1715'; g.lineCap = 'butt';
            for (let pass = 0; pass < 3; pass++) {      // three light passes, each a little wider: a soft edge without a blur filter
                const e = pass * c.soft; g.globalAlpha = c.ink / (pass ? 2.2 : 1.35); g.lineWidth = c.w + e; g.beginPath(); for (let i = 0; i <= 10; i++) g.lineTo(X(i / 10), Y(i / 10)); g.stroke(); if (!pass) for (let y = c.nodes * .4; y < N * 1.1; y += c.nodes) { const h = y / (N * 1.1); g.fillRect(X(h) - c.w / 2 - 1.6, Y(h) - 1.4, c.w + 3.2, 2.8); }
                g.beginPath();
                for (const w of c.twigs) {
                    const x = X(w.at), y = Y(w.at), f = Math.sin(t * 1.35 + w.ph) * (.25 + gust) * .13, a = -w.rise + f, dx = Math.cos(a) * w.len * w.side, dy = Math.sin(a) * w.len; g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.lineTo(x + dx, y + dy + 1.6 + e * .4); g.lineTo(x, y + 1.8);
                    for (const l of w.leaves) { const q = l.a + 1.0 + f * 2.2 + Math.sin(t * 2.1 + w.ph + l.at * 9) * .07 * (.3 + gust), lx = x + dx * l.at, ly = y + dy * l.at, ex = lx + Math.cos(q) * l.l * w.side, ey = ly + Math.sin(q) * l.l, nx = -Math.sin(q) * (l.w + e * .5) * w.side, ny = Math.cos(q) * (l.w + e * .5), mx = lx + (ex - lx) * .38, my = ly + (ey - ly) * .38; g.moveTo(lx, ly); g.quadraticCurveTo(mx + nx, my + ny, ex, ey); g.quadraticCurveTo(mx - nx, my - ny, lx, ly); }
                }
                g.fill();
            }
        }
        g.globalAlpha = 1;
    }
    return { canvas, tick(dt) { if (still && !first) return false; t += Math.min(dt, .1); wait -= dt; if (wait > 0) return false; wait = first ? 0 : 1 / 31; first = false; draw(); return true; }, close() { canvas.width = canvas.height = paper.width = paper.height = 0; } };
}
