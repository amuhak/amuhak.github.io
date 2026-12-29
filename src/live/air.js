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
    /** The same for a street in blocks, which knows its free air. */
    in(W) { Object.assign(this, { N: W.nodes, T: W.tris, dist: null, box: W.box, root: W.root, may: p => W.may(p) }); }
    /** How far it is to the first triangle between a and b, else Infinity. */
    ray(p, d, a = 0, b = Infinity) {
        const { N, T } = this, v = d.map(c => 1 / ((c >= 0 ? 1 : -1) * Math.max(Math.abs(c), 1e-8))), st = []; let k = this.root, best = b;
        for (;;) {
            if (k >= 0) {
                const o = k * 16, near = q => { let n = a, f = best; for (let i = 0; i < 3; i++) { const x = (N[q + i] - p[i]) * v[i], y = (N[q + 4 + i] - p[i]) * v[i]; n = Math.max(n, Math.min(x, y)); f = Math.min(f, Math.max(x, y)); } return n <= f ? n : Infinity; }, x = near(o), y = near(o + 8), i = N[o + 3], j = N[o + 7];
                if (x < Infinity && y < Infinity) { st.push(y < x ? i : j); k = y < x ? j : i; continue; } if (x < Infinity) { k = i; continue; } if (y < Infinity) { k = j; continue; }
            } else for (let q = -k - 1, i = q >> 3, e = i + (q & 7); i <= e; i++) { const o = i * 12, e1 = T.subarray(o + 4, o + 7), e2 = T.subarray(o + 8, o + 11), h = cross(d, e2), c = dot(e1, h); if (Math.abs(c) < 1e-12) continue; const w = [p[0] - T[o], p[1] - T[o + 1], p[2] - T[o + 2]], x = dot(w, h) / c; if (x < 0 || x > 1) continue; const m = cross(w, e1), y = dot(d, m) / c; if (y < 0 || x + y > 1) continue; const t = dot(e2, m) / c; if (t > a && t < best) best = t; }
            if (!st.length) return best < b ? best : Infinity; k = st.pop();
        }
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
        const { N, T, box: [lo, hi] } = this;
        for (let turn = 0; turn < 5; turn++) {
            let best = R * R, c = null, tri = 0; const st = [this.root], gap = q => { let s = 0; for (let i = 0; i < 3; i++) { const d = Math.max(N[q + i] - p[i], 0, p[i] - N[q + 4 + i]); s += d * d; } return s < best; };
            while (st.length) { const k = st.pop(); if (k >= 0) { const o = k * 16; if (gap(o)) st.push(N[o + 3]); if (gap(o + 8)) st.push(N[o + 7]); continue; } for (let q = -k - 1, i = q >> 3, e = i + (q & 7); i <= e; i++) { const o = i * 12, x = nearest(p, T.subarray(o, o + 3), T.subarray(o + 4, o + 7), T.subarray(o + 8, o + 11)), w = sub(p, x), s = dot(w, w); if (s < best) { best = s; c = x; tri = o; } } }
            if (!c) break; let w = sub(p, c), l = Math.sqrt(best); if (l < 1e-4) { w = cross(T.subarray(tri + 4, tri + 7), T.subarray(tri + 8, tri + 11)); l = Math.hypot(...w) || 1; } p = on(c, w, (R + 1e-3) / l);
        }
        return p.map((v, i) => Math.min(hi[i], Math.max(lo[i], v)));
    }
    /** From p by d, in steps too short to pass through anything; along a wall it slides. Where there is no room it stays. */
    go(p, d) {
        const n = Math.max(1, Math.ceil(Math.hypot(...d) / (R * .5))), s = d.map(v => v / n);
        for (let i = 0; i < n; i++) { const q = this.out(on(p, s, 1)), w = sub(q, p), l = Math.hypot(...w); if (l > R || l > 1e-6 && this.ray(p, w.map(v => v / l), 0, l) < l || this.may && !this.may(q)) return p; p = q; } return p;
    }
}
