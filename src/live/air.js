// The street as the processor knows it: what the camera would run into, and how far away the thing is that somebody points at.
const R = .25, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], on = (a, d, t) => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The point of triangle a, a + u, a + v that is nearest to p. */
function nearest(p, a, u, v) {
    const w = sub(p, a), d1 = dot(u, w), d2 = dot(v, w); if (d1 <= 0 && d2 <= 0) return a; const b = sub(w, u), d3 = dot(u, b), d4 = dot(v, b); if (d3 >= 0 && d4 <= d3) return on(a, u, 1); const c = sub(w, v), d5 = dot(u, c), d6 = dot(v, c); if (d6 >= 0 && d5 <= d6) return on(a, v, 1);
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return on(a, u, d1 / (d1 - d3)); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return on(a, v, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return on(on(a, u, 1), sub(v, u), (d4 - d3) / (d4 - d3 + d5 - d6));
    const k = 1 / (va + vb + vc); return on(on(a, u, vb * k), v, vc * k);
}
export class Air {
    /** dist: the standpoint's distances (eye.js); box: as far as the camera may go, lowest and highest corner; root: where the tree starts */
    constructor(data, view, dist, box, root = data.root) { Object.assign(this, { N: data.nodes, T: data.tris, view, dist, box, root }); }
    /** What hangs on node i (worker.js says how it is laid out): f gets each child's box in metres, lowest and highest corner, and where it leads; below zero: -1 - eight times the first triangle, less how many. */
    kids(i, f) {
        const { N, view: { lo, step } } = this, o = i * 16, at = [N[o] & 65535, N[o] >>> 16, N[o + 1] & 65535], w = [N[o + 1] >>> 16, N[o + 2] & 65535, N[o + 2] >>> 16], n = N[o + 3] >>> 28; let t = N[o + 4];
        for (let c = 0; c < 6; c++) { const k = N[o + 5] >>> c * 4 & 15, a = [0, 0, 0], b = [0, 0, 0]; if (c >= n && !k) continue; for (let e = 0; e < 3; e++) { const l = c < 4 ? N[o + 6 + e] >>> c * 8 & 255 : N[o + 12 + e] >>> (c - 4) * 8 & 255, h = c < 4 ? N[o + 9 + e] >>> c * 8 & 255 : N[o + 12 + e] >>> (c - 2) * 8 & 255; a[e] = lo[e] + (at[e] + l * w[e] / 128) * step[e]; b[e] = lo[e] + (at[e] + h * w[e] / 128) * step[e]; } f(a, b, c < n ? (N[o + 3] & 0xfffffff) + c : -1 - t * 8 - k); t += k; }
    }
    /** Triangle i: a corner and the two sides from there. */
    tri(i) { const { T, view: { lo, step } } = this, o = i * 8, v = [T[o] & 65535, T[o] >>> 16, T[o + 1] & 65535, T[o + 1] >>> 16, T[o + 2] & 65535, T[o + 2] >>> 16, T[o + 3] & 65535, T[o + 3] >>> 16, T[o + 4] & 65535], s = k => [0, 1, 2].map(e => (v[k * 3 + e] - v[e]) * step[e]); return [[0, 1, 2].map(e => lo[e] + v[e] * step[e]), s(1), s(2)]; }
    /** How far it is to the first triangle between a and b, else Infinity. */
    ray(p, d, a = 0, b = Infinity) {
        const v = d.map(c => 1 / ((c >= 0 ? 1 : -1) * Math.max(Math.abs(c), 1e-8))), st = [[a, this.root]]; let best = b;
        while (st.length) {
            const [near, k] = st.pop(); if (near > best) continue;
            if (k >= 0) { const go = []; this.kids(k, (l, h, to) => { let n = a, f = best; for (let i = 0; i < 3; i++) { const x = (l[i] - p[i]) * v[i], y = (h[i] - p[i]) * v[i]; n = Math.max(n, Math.min(x, y)); f = Math.min(f, Math.max(x, y)); } if (n <= f) go.push([n, to]); }); st.push(...go.sort((x, y) => y[0] - x[0])); continue; }
            for (let i = -1 - k >> 3, e = i + (-1 - k & 7); i < e; i++) { const [o, e1, e2] = this.tri(i), h = cross(d, e2), c = dot(e1, h); if (Math.abs(c) < 1e-12) continue; const w = sub(p, o), x = dot(w, h) / c; if (x < 0 || x > 1) continue; const m = cross(w, e1), y = dot(d, m) / c; if (y < 0 || x + y > 1) continue; const t = dot(e2, m) / c; if (t > a && t < best) best = t; }
        }
        return best < b ? best : Infinity;
    }
    /** What the picture shows along a ray, as the shader's find() sees it: the standpoint's own picture first, the mesh where that one cannot see. */
    seen(o, d) {
        const { view: V, dist: Z } = this; if (!Z) return this.ray(o, d, .02); const [W, H] = V.size, r = sub(o, V.eye), A = [dot(r, V.R) / V.tan[0], dot(r, V.U) / V.tan[1], dot(r, V.F)], B = [dot(d, V.R) / V.tan[0], dot(d, V.U) / V.tan[1], dot(d, V.F)]; let a = 0, b = 400, side = 0; for (const [c, e] of [[A[2] - A[0], B[2] - B[0]], [A[2] + A[0], B[2] + B[0]], [A[2] - A[1], B[2] - B[1]], [A[2] + A[1], B[2] + B[1]], [A[2] - .7, B[2]]]) { if (e === B[2]) side = a; if (e > 1e-7) a = Math.max(a, -c / e); else if (e < -1e-7) b = Math.min(b, -c / e); else if (c < 0) b = -1; }
        if (b <= a) return this.ray(o, d, .02); if (side > .3) { const t = this.ray(o, d, .02, side); if (t < Infinity) return t; }
        const at = t => { const z = A[2] + B[2] * t; return [(A[0] + B[0] * t) / z, (A[1] + B[1] * t) / z, 1 / z]; }, p = at(a), q = at(b), n = Math.min(400, Math.max(1, Math.ceil(Math.max(Math.abs(q[0] - p[0]) * W, Math.abs(q[1] - p[1]) * H) / 2))), look = s => { const i = Math.min(W - 1, Math.max(0, Math.floor((p[0] + (q[0] - p[0]) * s + 1) / 2 * W))), j = Math.min(H - 1, Math.max(0, Math.floor((1 - p[1] - (q[1] - p[1]) * s) / 2 * H))), z = Z[j * W + i]; return z > 0 ? 1 / z : 0; }, deep = s => p[2] + (q[2] - p[2]) * s, far = s => { const z = 1 / deep(s); return Math.abs(B[2]) > 1e-5 ? (z - A[2]) / B[2] : a + (b - a) * s; }; let hid = -1, was = 0, last = 0;
        for (let k = 0; k <= n; k++) { const s = k / n, m = look(s); if (deep(s) >= m) { if (hid >= 0) { const t = this.ray(o, d, Math.max(.02, hid), far(s)); if (t < Infinity) return t; hid = -1; } was = s; last = m; } else if (hid < 0) { if (k && Math.abs(m - last) < .004 + .015 * m) { const z = 1 / m; return Math.abs(B[2]) > 1e-5 ? (z - A[2]) / B[2] : far((s + was) / 2); } hid = k ? far(was) : a; } }
        return hid >= 0 ? this.ray(o, d, Math.max(.02, hid)) : Infinity;
    }
    /** p moved out of everything that is nearer than the camera is wide. */
    out(p) {
        const { box: [lo, hi] } = this;
        for (let turn = 0; turn < 5; turn++) {
            let best = R * R, c = null, on_ = null; const st = [this.root];
            while (st.length) { const k = st.pop(); if (k >= 0) { this.kids(k, (l, h, to) => { let s = 0; for (let i = 0; i < 3; i++) { const d = Math.max(l[i] - p[i], 0, p[i] - h[i]); s += d * d; } if (s < best) st.push(to); }); continue; } for (let i = -1 - k >> 3, e = i + (-1 - k & 7); i < e; i++) { const t = this.tri(i), x = nearest(p, ...t), w = sub(p, x), s = dot(w, w); if (s < best) { best = s; c = x; on_ = t; } } }
            if (!c) break; let w = sub(p, c), l = Math.sqrt(best); if (l < 1e-4) { w = cross(on_[1], on_[2]); l = Math.hypot(...w) || 1; } p = on(c, w, (R + 1e-3) / l);
        }
        return p.map((v, i) => Math.min(hi[i], Math.max(lo[i], v)));
    }
    /** From p by d, in steps too short to pass through anything; along a wall it slides. Where there is no room it stays. */
    go(p, d) {
        const n = Math.max(1, Math.ceil(Math.hypot(...d) / (R * .5))), s = d.map(v => v / n);
        for (let i = 0; i < n; i++) { const q = this.out(on(p, s, 1)), w = sub(q, p), l = Math.hypot(...w); if (l > R || l > 1e-6 && this.ray(p, w.map(v => v / l), 0, l) < l) return p; p = q; } return p;
    }
}
