// Off the main thread: the slate, last night's lesson half wiped off, and today's column at the right.
import { Slate } from './slate.js';
import { line, rng } from './hand.js';
onmessage = ({ data: { w, h, day, tall } }) => {
    const s = new Slate(w, h), r = rng(20), put = (t, x, y, cap, wide, hue = 0) => { const l = line(t, cap, r); for (const p of l.strokes(x - l.w * .5, y)) s.stroke(p, 0, p.length / 2, wide, hue, r() * 9); };
    const wipe = (x0, x1, keep, step = 158) => { let d = 1; for (let y = -30; y < h; y += step, d = -d) s.felt(d > 0 ? x0 : x1, d > 0 ? x1 : x0, y, 182, keep, s.load()); };
    put('det(A − λI) = 0', 420, 190, 50, 8); put('A = PDP^{−1}', 380, 330, 54, 8); put('[1 2 0;0 1 3;0 0 1]', 900, 330, 44, 8); put('x = (I − C)^{−1} d', 520, 530, 52, 8, 1); put('Nul A = Col A^T', 960, 610, 40, 8); wipe(-10, w + 10, .15);
    put('Ax = b', 300, 240, 58, 8); put('u · v = 0', 760, 420, 52, 8); put('[2 1;1 2]', 1120, 250, 48, 8); put('QR', 420, 600, 60, 8, 1); wipe(-10, w + 10, .11, 140);
    if (tall) {
        put('Nul A', 700, 860, 54, 8); put('λ_1 > λ_2', 300, 960, 48, 8); wipe(-10, w + 10, .11, 140);
        s.stroke(Float32Array.from({ length: 1300 }, (_, i) => i & 1 ? 1002 + Math.sin(i * .011) * 1.6 : 30 + (i >> 1) * 1.48), 0, 650, 4, 0);
        put('LockIn', 140, 1072, 46, 7.6, 1); put('in progress, invite only', 206, 1122, 25, 4.8); [...day].forEach((c, i) => put(c, 962 - ([...day].length - 1 - i) * 46, 1060, 36, 5.4)); ['日', '直'].forEach((c, i) => put(c, 916 + i * 46, 1120, 34, 5.2));
    } else {
    s.stroke(Float32Array.from({ length: 1000 }, (_, i) => i & 1 ? 24 + (i >> 1) * 1.45 : 1338 + Math.sin(i * .011) * 1.6), 0, 500, 4, 0);
    [...day].forEach((c, i) => put(c, 1476, 66 + i * 45, 34, 5.2)); ['日', '直'].forEach((c, i) => put(c, 1384, 66 + i * 45, 34, 5.2));
    put('LockIn', 1437, 584, 40, 7, 1); put('in progress,', 1437, 640, 25, 4.6); put('invite only', 1437, 682, 25, 4.6);
    }
    const { cov, hue, tooth, base } = s; postMessage({ cov, hue, tooth, base }, [cov.buffer, hue.buffer, tooth.buffer, base.buffer]);
};
