// Strokes to 28 x 28 the way MNIST was made: the ink fits a 20 x 20 box, antialiased, its center of mass at the middle.
export const PEN = 2.8;                                                        // pen width in those pixels; scripts/workshop_check.mjs
export function image(strokes, least = 0, pen = PEN, out = new Float32Array(784)) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    out.fill(0); if (x1 < x0) return out; const k = (20 - pen) / Math.max(x1 - x0, y1 - y0, least, 1e-6), ox = 14 - (x0 + x1) / 2 * k, oy = 14 - (y0 + y1) / 2 * k, a = new Float32Array(784), r = pen / 2 + .5;
    const line = (ax, ay, bx, by) => {
        const dx = bx - ax, dy = by - ay, d2 = dx * dx + dy * dy || 1e-9; for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r)); y <= Math.min(27, Math.max(ay, by) + r); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r)); x <= Math.min(27, Math.max(ax, bx) + r); x++) {
            const px = x + .5 - ax, py = y + .5 - ay, t = Math.min(1, Math.max(0, (px * dx + py * dy) / d2)), v = r - Math.hypot(px - t * dx, py - t * dy), i = y * 28 + x; if (v > a[i]) a[i] = Math.min(1, v);
        }
    };
    for (const s of strokes) for (let i = 0; i < s.length; i++) { const p = s[Math.max(0, i - 1)], q = s[i]; line(p[0] * k + ox, p[1] * k + oy, q[0] * k + ox, q[1] * k + oy); }
    let m = 0, mx = 0, my = 0; for (let i = 0; i < 784; i++) { m += a[i]; mx += a[i] * (i % 28 + .5); my += a[i] * ((i / 28 | 0) + .5); }
    const sx = Math.round(14 - mx / m), sy = Math.round(14 - my / m); for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const u = x - sx, v = y - sy; if (u >= 0 && u < 28 && v >= 0 && v < 28) out[y * 28 + x] = a[v * 28 + u]; }
    return out;
}
