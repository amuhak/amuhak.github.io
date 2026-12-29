// Turns the packed street into what the tracer reads: triangles, a tree of boxes over them, the lamps, and which lamps matter where.
const ln = Math.log1p(80 * 12), light = b => Math.expm1(b / 255 * ln) / 80, WIDE = 2048, tall = n => Math.ceil(n / WIDE), lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const pack = (n, wide = WIDE) => new Float32Array(wide * Math.max(1, Math.ceil(n / wide)) * 4);
/** Points are differences, corners count back from the newest point. */
export function read(buf, V) {
    const b = new Uint8Array(buf), n = V.points, m = V.tris, P = new Float32Array(m * 9), Q = new Float32Array(n * 3); let o = 0;
    for (let a = 0; a < 3; a++) { let s = 0; for (let i = 0; i < n; i++) { s = s + b[o + i] + b[o + n + i] * 256 & 65535; Q[i * 3 + a] = V.lo[a] + s * V.step[a]; } o += 2 * n; }
    const c = m * 3; for (let i = 0, top = 0; i < c; i++) { const k = top - (b[o + i] + b[o + c + i] * 256 + b[o + 2 * c + i] * 65536); if (k === top) top++; P[i * 3] = Q[k * 3]; P[i * 3 + 1] = Q[k * 3 + 1]; P[i * 3 + 2] = Q[k * 3 + 2]; } o += 3 * c;
    return { P, m, own: b.subarray(o) };      // own: colour, glow and roughness of each triangle, one row of bytes for each
}
/** A tree for triangles a to b: split where two halves would cost least to search. Every inner box holds both its children's boxes. */
export function tree(P, C, L, H, order, a, b, nodes, at) {
    const N = 14, stack = [[a, b, -1, 0, 0]], root = at.n, cnt = new Int32Array(N), bl = new Float32Array(N * 3), bh = new Float32Array(N * 3), right = new Float32Array(N), out = (p, side, v) => { if (p < 0) return; nodes[p * 16 + (side ? 7 : 3)] = v; }; let deep = 0;
    const box = (i, j) => { let r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let q = i; q < j; q++) { const t = order[q] * 3; for (let k = 0; k < 3; k++) { if (L[t + k] < r[k]) r[k] = L[t + k]; if (H[t + k] > r[k + 3]) r[k + 3] = H[t + k]; } } return r; };
    while (stack.length) {
        const [i, j, up, side, d] = stack.pop(); deep = Math.max(deep, d); if (j - i <= 3 && up >= 0) { out(up, side, -(i * 8 + (j - i - 1)) - 1); continue; }
        let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let q = i; q < j; q++) { const t = order[q] * 3; for (let k = 0; k < 3; k++) { const v = C[t + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } }
        let best = Infinity, ax = 0, cut = 0;
        if (d < 40) for (let k = 0; k < 3; k++) {
            const w = hi[k] - lo[k]; if (w < 1e-5) continue; cnt.fill(0); bl.fill(1e9); bh.fill(-1e9); const f = N * .9999 / w;
            for (let q = i; q < j; q++) { const t = order[q] * 3, z = (C[t + k] - lo[k]) * f | 0, y = z * 3; cnt[z]++; for (let e = 0; e < 3; e++) { if (L[t + e] < bl[y + e]) bl[y + e] = L[t + e]; if (H[t + e] > bh[y + e]) bh[y + e] = H[t + e]; } }
            const half = (r, n) => { const x = r[3] - r[0], y = r[4] - r[1], z = r[5] - r[2]; return n ? (x * y + y * z + z * x) * n : 0; }; let r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], n = 0; const grow = z => { for (let e = 0; e < 3; e++) { r[e] = Math.min(r[e], bl[z * 3 + e]); r[e + 3] = Math.max(r[e + 3], bh[z * 3 + e]); } n += cnt[z]; };
            for (let z = N - 1; z > 0; z--) { grow(z); right[z] = half(r, n); } r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; n = 0; for (let z = 0; z < N - 1; z++) { grow(z); const c = half(r, n) + right[z + 1]; if (n && n < j - i && c < best) { best = c; ax = k; cut = lo[k] + (z + 1) / f; } }
        }
        let m = i; if (best < Infinity) { let q = j - 1; while (m <= q) { if (C[order[m] * 3 + ax] < cut) m++; else { const t = order[m]; order[m] = order[q]; order[q--] = t; } } } if (m <= i || m >= j) m = i + j >> 1;
        const me = at.n++, x = box(i, m), y = box(m, j), o = me * 16; for (let k = 0; k < 3; k++) { nodes[o + k] = x[k]; nodes[o + 4 + k] = x[k + 3]; nodes[o + 8 + k] = y[k]; nodes[o + 12 + k] = y[k + 3]; } out(up, side, me); stack.push([i, m, me, 0, d + 1], [m, j, me, 1, d + 1]);
    }
    return { root, deep };
}
/** Pick one of a row's lamps in one throw, each as often as its weight says (alias table): lamp, its chance, keep below, else take. */
function alias(w, ids, n, to, at, row) {
    let s = 0; for (let i = 0; i < n; i++) s += w[i]; if (!s) { for (let i = 0; i < row; i++) to.set([0, 1, 1, i], (at + i) * 4); return; }
    const q = new Float64Array(row), al = new Int32Array(row).map((_, i) => i), small = [], big = []; for (let i = 0; i < row; i++) { q[i] = i < n ? w[i] / s * row : 0; (q[i] < 1 ? small : big).push(i); }
    while (small.length && big.length) { const a = small.pop(), b = big[big.length - 1]; al[a] = b; q[b] -= 1 - q[a]; if (q[b] < 1) small.push(big.pop()); } for (let i = 0; i < row; i++) to.set([i < n ? ids[i] : ids[0], Math.max(1e-9, i < n ? w[i] / s : 0), al[i] === i ? 2 : q[i], al[i]], (at + i) * 4);
}
/** The lamps as the tracer reads them, Blender's own first, then glowing triangles { p, u, v: corner and sides, c: middle, n: normal, a: area, e: brightness, w: power }; and which of them matter where. */
export function shine(V, glow) {
    const n = V.lamps.length + glow.length, lamps = pack(n * 5), cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n), W = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n), kind = new Uint8Array(n), tight = new Float32Array(n);
    V.lamps.forEach((l, i) => {
        const o = i * 20, e = l.e; cx[i] = l.p[0]; cy[i] = l.p[1]; cz[i] = l.p[2]; nx[i] = l.n[0]; ny[i] = l.n[1]; nz[i] = l.n[2];
        if (l.k === 'A') {      // a panel: watts to brightness, times its size; a narrow one is brighter in the middle, as in Cycles
            const h = Math.min(l.a / 2, Math.PI / 2 - 1e-4), wide = l.a > 3.13, th = Math.tan(h), k = wide ? 1 : 1 / (th - h); lamps.set([...l.p, l.r ? 1 : 0, ...l.x.map(c => c * l.s[0] / 2), wide ? 0 : th, ...l.y.map(c => c * l.s[1] / 2), k, ...l.n, l.g, ...e.map(c => c / Math.PI), 0], o); W[i] = lum(...e) / Math.PI * (wide ? 1 : k * th); kind[i] = 1; tight[i] = wide ? -.1 : Math.cos(h);
        } else { const s = l.k === 'S', co = s ? Math.cos(l.a[0] / 2) : -2; lamps.set([...l.p, 2, co, s ? Math.max(1e-4, (1 - co) * l.a[1]) : 1, l.s[0], 0, 0, 0, 0, 0, ...l.n, l.g, ...e.map(c => c / (4 * Math.PI)), 0], o); W[i] = lum(...e) / (4 * Math.PI); kind[i] = s ? 1 : 0; tight[i] = co; }
    });
    glow.forEach((g, j) => { const i = V.lamps.length + j; lamps.set([...g.p, 3, ...g.u, 0, ...g.v, 0, ...g.n, 0, ...g.e.map(c => c * g.a), 0], i * 20); cx[i] = g.c[0]; cy[i] = g.c[1]; cz[i] = g.c[2]; nx[i] = g.n[0]; ny[i] = g.n[1]; nz[i] = g.n[2]; W[i] = g.w; kind[i] = 2; });
    // which lamps matter in each four-metre cube, and along each patch of the view (for the haze)
    const GX = 16, GY = 48, GZ = 7, S = 4, X0 = -32, Y0 = 2 - GY * S, ROW = 64, grid = pack(GX * GY * GZ * ROW), w = new Float32Array(n), keep = new Uint32Array(ROW), kw = new Float32Array(ROW);
    const strongest = () => { let c = 0, low = 0, li = 0; for (let i = 0; i < n; i++) { const v = w[i]; if (v <= low && c === ROW) continue; if (!(v > 0)) continue; if (c < ROW) { keep[c] = i; kw[c++] = v; if (c < ROW) continue; } else { keep[li] = i; kw[li] = v; } low = Infinity; for (let k = 0; k < ROW; k++) if (kw[k] < low) { low = kw[k]; li = k; } } return c; };
    for (let c = 0; c < GX * GY * GZ; c++) {
        const x = X0 + (c % GX + .5) * S, y = Y0 + ((c / GX | 0) % GY + .5) * S, z = ((c / GX / GY | 0) + .5) * S - .5;
        for (let i = 0; i < n; i++) { const dx = x - cx[i], dy = y - cy[i], dz = z - cz[i], d2 = dx * dx + dy * dy + dz * dz, v = W[i] / Math.max(d2, 5); if (!kind[i]) { w[i] = v; continue; } const d = Math.sqrt(d2) + .01, k = (dx * nx[i] + dy * ny[i] + dz * nz[i]) / d, soft = Math.min(1, 3 / d), f = kind[i] === 2 ? Math.abs(k) : k; w[i] = kind[i] === 1 && f < tight[i] - soft ? 0 : v * Math.min(1, Math.max(.05, f) + soft); }
        const c_ = strongest(); alias(kw, keep, c_, grid, c * ROW, ROW);
    }
    const all = { lamps, grid, cells: [GX, GY, GZ], from: [X0, Y0, -.5], cube: S, row: ROW, own: V.lamps.length, count: n }; if (!V.eye) return all;
    const HX = 32, HY = 20, haze = pack(HX * HY * ROW); const { eye, F, R, U, tan } = V;
    for (let c = 0; c < HX * HY; c++) {
        const a = ((c % HX + .5) / HX * 2 - 1) * tan[0], b = (1 - ((c / HX | 0) + .5) / HY * 2) * tan[1], d = F.map((f, k) => f + R[k] * a + U[k] * b), l = Math.hypot(...d); for (let k = 0; k < 3; k++) d[k] /= l;
        for (let i = 0; i < n; i++) { const x = cx[i] - eye[0], y = cy[i] - eye[1], z = cz[i] - eye[2], t = Math.max(0, x * d[0] + y * d[1] + z * d[2]), h = Math.hypot(x - t * d[0], y - t * d[1], z - t * d[2]); w[i] = W[i] / Math.max(h, 1.2) * Math.exp(-t * .006) * (kind[i] === 1 ? .6 : 1) / (1 + h * .15); }
        const c_ = strongest(); alias(kw, keep, c_, haze, c * ROW, ROW);
    }
    return { ...all, haze, tile: [HX, HY] };
}
onmessage = ({ data: { mesh, view: V } }) => {
    const t0 = performance.now(), { P, m, own } = read(mesh, V), C = new Float32Array(m * 3), L = new Float32Array(m * 3), H = new Float32Array(m * 3), order = new Uint32Array(m).map((_, i) => i), solid = m - V.glass;
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) { const a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k]; C[i * 3 + k] = (L[i * 3 + k] = Math.min(a, b, c)) + (H[i * 3 + k] = Math.max(a, b, c)); C[i * 3 + k] /= 2; }
    let nodes = new Float32Array(m * 16); const at = { n: 0 }, A = tree(P, C, L, H, order, 0, solid, nodes, at), G = V.glass > 1 ? tree(P, C, L, H, order, solid, m, nodes, at) : null, t1 = performance.now();
    // lamps: Blender's own, then the triangles that glow most
    const glow = []; for (let i = 0; i < solid; i++) {
        const e = [light(own[m * 3 + i]), light(own[m * 4 + i]), light(own[m * 5 + i])], l = lum(...e); if (l < .04) continue; const p = i * 9, u = [P[p + 3] - P[p], P[p + 4] - P[p + 1], P[p + 5] - P[p + 2]], v = [P[p + 6] - P[p], P[p + 7] - P[p + 1], P[p + 8] - P[p + 2]], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a = Math.hypot(...c) / 2; if (a > 1e-6) glow.push({ i, e, u, v, a, p: P.subarray(p, p + 3), c: C.subarray(i * 3, i * 3 + 3), n: c.map(q => q / a / 2), w: l * a });
    }
    glow.sort((a, b) => b.w - a.w); glow.length = Math.min(glow.length, 12000); const listed = new Uint8Array(m); glow.forEach(g => { listed[g.i] = 1; });
    const lit = shine(V, glow);
    const tris = pack(m * 3); for (let q = 0; q < m; q++) { const i = order[q], p = i * 9, o = q * 12, B = k => own[m * k + i]; for (let k = 0; k < 3; k++) { tris[o + k] = P[p + k]; tris[o + 4 + k] = P[p + 3 + k] - P[p + k]; tris[o + 8 + k] = P[p + 6 + k] - P[p + k]; } tris[o + 3] = B(0) * 65536 + B(1) * 256 + B(2); tris[o + 7] = B(3) * 65536 + B(4) * 256 + B(5); tris[o + 11] = B(6) + 256 * listed[i]; }
    nodes = nodes.slice(0, WIDE * tall(at.n * 4) * 4); const { lamps, grid, haze } = lit, o = { nodes, tris, ...lit, root: A.root, glass: G ? G.root : -1, deep: Math.max(A.deep, G?.deep || 0) + 2, ms: [Math.round(t1 - t0), Math.round(performance.now() - t1)], boxes: at.n };
    postMessage(o, [nodes.buffer, tris.buffer, lamps.buffer, grid.buffer, haze.buffer]);
};
