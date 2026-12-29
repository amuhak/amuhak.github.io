// Turns the packed street into what the tracer reads: triangles, a tree of boxes over them, the lamps, and which lamps matter where.
const ln = Math.log1p(80 * 12), light = b => Math.expm1(b / 255 * ln) / 80, WIDE = 2048, tall = n => Math.ceil(n / WIDE), lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b;
const pack = (n, wide = WIDE) => new Float32Array(wide * Math.max(1, Math.ceil(n / wide)) * 4);
/** Points are differences, corners count back from the newest point. */
function read(buf, V) {
    const b = new Uint8Array(buf), n = V.points, m = V.tris, P = new Float32Array(m * 9), G = new Uint16Array(m * 9), Q = new Uint16Array(n * 3); let o = 0;
    for (let a = 0; a < 3; a++) { let s = 0; for (let i = 0; i < n; i++) { Q[i * 3 + a] = s = s + b[o + i] + b[o + n + i] * 256 & 65535; } o += 2 * n; }
    const c = m * 3; for (let i = 0, top = 0; i < c; i++) { const k = top - (b[o + i] + b[o + c + i] * 256 + b[o + 2 * c + i] * 65536); if (k === top) top++; for (let a = 0; a < 3; a++) P[i * 3 + a] = V.lo[a] + (G[i * 3 + a] = Q[k * 3 + a]) * V.step[a]; } o += 3 * c;
    return { P, G, m, own: b.subarray(o) };      // P: in metres, G: on the grid, own: colour, glow and roughness of each triangle, one row of bytes for each
}
/** The tree over them, sorted beforehand by scripts/tree.mjs. The file only says what hangs on each node, two bytes: how many of its six children are nodes (they come first, and stand next to each other), then two bits for each of the others, a leaf's triangles; the boxes are taken from the triangles, the last nodes first. 16 numbers a node, everything in steps of the street's own grid: its corner and the size of a 1/128 step, 16 bits each; first child and number of nodes among them (<< 20), first triangle, leaf sizes (4 bits a child); lowest x, y, z and highest x, y, z of the first four children, one byte each, rounded outwards; then the same for the last two, an axis at a time. */
function tree(G, hang, count, first, at, u) {
    const end = at + count, B = new Uint16Array(count * 6), box = new Uint16Array(36), st = [at], size = (h, c) => c < (h & 7) ? 0 : h >> 3 + c * 2 & 3, of = i => hang[i * 2] | hang[i * 2 + 1] << 8, wrap = (t, b, a, o, l, h) => { for (let e = 0; e < 3; e++) { if (a[o + l + e] < t[b + e]) t[b + e] = a[o + l + e]; if (a[o + h + e] > t[b + 3 + e]) t[b + 3 + e] = a[o + h + e]; } }, none = (t, b) => { t.fill(65535, b, b + 3); t.fill(0, b + 3, b + 6); }; let next = at + 1, t = first;
    while (st.length) { const i = st.pop(), k = of(i) & 7; u[i * 16 + 3] = next | k << 20; for (let c = k; c--;) st.push(next + c); next += k; } if (next !== end) return -1;
    for (let i = at; i < end; i++) { const h = of(i); u[i * 16 + 4] = t; for (let c = 0; c < 6; c++) { u[i * 16 + 5] |= size(h, c) << c * 4; t += size(h, c); } }
    for (let i = end; i-- > at;) {
        const o = i * 16, h = of(i), me = (i - at) * 6, inner = h & 7, kid = (u[o + 3] & 0xfffff) - at; let q = u[o + 4]; none(B, me);
        for (let c = 0; c < 6; c++) { const b = c * 6, n = size(h, c); none(box, b); if (c < inner) wrap(box, b, B, (kid + c) * 6, 0, 3); else for (const e = q + n; q < e; q++) for (let k = 0; k < 9; k += 3) wrap(box, b, G, q * 9, k, k); if (c < inner || n) wrap(B, me, box, b, 0, 3); }
        const w = [0, 1, 2].map(e => Math.max(1, Math.ceil((B[me + 3 + e] - B[me + e]) / 255 * 128))); u[o] = B[me] | B[me + 1] << 16; u[o + 1] = B[me + 2] | w[0] << 16; u[o + 2] = w[1] | w[2] << 16;
        for (let e = 0; e < 3; e++) for (let c = 0; c < 6; c++) { const some = c < inner || size(h, c), l = some ? Math.floor((box[c * 6 + e] - B[me + e]) * 128 / w[e]) : 255, g = some ? Math.min(255, Math.ceil((box[c * 6 + 3 + e] - B[me + e]) * 128 / w[e])) : 0; if (c < 4) { u[o + 6 + e] |= l << c * 8; u[o + 9 + e] |= g << c * 8; } else { u[o + 12 + e] |= l << (c - 4) * 8 | g << (c - 2) * 8; } }
    }
    return t;
}
/** Pick one of a row's lamps in one throw, each as often as its weight says (alias table): lamp, its chance, keep below, else take. */
function alias(w, ids, n, to, at, row) {
    let s = 0; for (let i = 0; i < n; i++) s += w[i]; if (!s) { for (let i = 0; i < row; i++) to.set([0, 1, 1, i], (at + i) * 4); return; }
    const q = new Float64Array(row), al = new Int32Array(row).map((_, i) => i), small = [], big = []; for (let i = 0; i < row; i++) { q[i] = i < n ? w[i] / s * row : 0; (q[i] < 1 ? small : big).push(i); }
    while (small.length && big.length) { const a = small.pop(), b = big[big.length - 1]; al[a] = b; q[b] -= 1 - q[a]; if (q[b] < 1) small.push(big.pop()); } for (let i = 0; i < row; i++) to.set([i < n ? ids[i] : ids[0], Math.max(1e-9, i < n ? w[i] / s : 0), al[i] === i ? 2 : q[i], al[i]], (at + i) * 4);
}
onmessage = ({ data: { mesh, view: V } }) => {
    const t0 = performance.now(), { P, G, m, own } = read(mesh, V), C = new Float32Array(m * 3), solid = m - V.glass, [N, NG] = V.nodes;
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) { const a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k]; C[i * 3 + k] = (Math.min(a, b, c) + Math.max(a, b, c)) / 2; }
    const nodes = new Uint32Array(WIDE * tall((N + NG) * 4) * 4), hang = own.subarray(m * 7), end = tree(G, hang, N, 0, 0, nodes); if ((NG ? tree(G, hang, NG, end, N, nodes) : end) !== m) throw new Error('tree and street do not belong together'); const t1 = performance.now();
    // lamps: Blender's own, then the triangles that glow most
    const glow = []; for (let i = 0; i < solid; i++) {
        const e = [light(own[m * 3 + i]), light(own[m * 4 + i]), light(own[m * 5 + i])], l = lum(...e); if (l < .04) continue; const p = i * 9, u = [P[p + 3] - P[p], P[p + 4] - P[p + 1], P[p + 5] - P[p + 2]], v = [P[p + 6] - P[p], P[p + 7] - P[p + 1], P[p + 8] - P[p + 2]], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a = Math.hypot(...c) / 2; if (a > 1e-6) glow.push({ i, e, u, v, a, n: c.map(q => q / a / 2), w: l * a });
    }
    glow.sort((a, b) => b.w - a.w); glow.length = Math.min(glow.length, 12000); const listed = new Uint8Array(m); glow.forEach(g => { listed[g.i] = 1; });
    const n = V.lamps.length + glow.length, lamps = pack(n * 5), cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n), W = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n), kind = new Uint8Array(n), tight = new Float32Array(n);
    V.lamps.forEach((l, i) => {
        const o = i * 20, e = l.e; cx[i] = l.p[0]; cy[i] = l.p[1]; cz[i] = l.p[2]; nx[i] = l.n[0]; ny[i] = l.n[1]; nz[i] = l.n[2];
        if (l.k === 'A') {      // a panel: watts to brightness, times its size; a narrow one is brighter in the middle, as in Cycles
            const h = Math.min(l.a / 2, Math.PI / 2 - 1e-4), wide = l.a > 3.13, th = Math.tan(h), k = wide ? 1 : 1 / (th - h); lamps.set([...l.p, l.r ? 1 : 0, ...l.x.map(c => c * l.s[0] / 2), wide ? 0 : th, ...l.y.map(c => c * l.s[1] / 2), k, ...l.n, l.g, ...e.map(c => c / Math.PI), 0], o); W[i] = lum(...e) / Math.PI * (wide ? 1 : k * th); kind[i] = 1; tight[i] = wide ? -.1 : Math.cos(h);
        } else { const s = l.k === 'S', co = s ? Math.cos(l.a[0] / 2) : -2; lamps.set([...l.p, 2, co, s ? Math.max(1e-4, (1 - co) * l.a[1]) : 1, l.s[0], 0, 0, 0, 0, 0, ...l.n, l.g, ...e.map(c => c / (4 * Math.PI)), 0], o); W[i] = lum(...e) / (4 * Math.PI); kind[i] = s ? 1 : 0; tight[i] = co; }
    });
    glow.forEach((g, j) => { const i = V.lamps.length + j, p = g.i * 9; lamps.set([P[p], P[p + 1], P[p + 2], 3, ...g.u, 0, ...g.v, 0, ...g.n, 0, ...g.e.map(c => c * g.a), 0], i * 20); cx[i] = C[g.i * 3]; cy[i] = C[g.i * 3 + 1]; cz[i] = C[g.i * 3 + 2]; nx[i] = g.n[0]; ny[i] = g.n[1]; nz[i] = g.n[2]; W[i] = g.w; kind[i] = 2; });
    // which lamps matter in each four-metre cube, and along each patch of the view (for the haze)
    const GX = 16, GY = 48, GZ = 7, S = 4, X0 = -32, Y0 = 2 - GY * S, ROW = 64, grid = pack(GX * GY * GZ * ROW), w = new Float32Array(n), keep = new Uint32Array(ROW), kw = new Float32Array(ROW);
    const strongest = () => { let c = 0, low = 0, li = 0; for (let i = 0; i < n; i++) { const v = w[i]; if (v <= low && c === ROW) continue; if (!(v > 0)) continue; if (c < ROW) { keep[c] = i; kw[c++] = v; if (c < ROW) continue; } else { keep[li] = i; kw[li] = v; } low = Infinity; for (let k = 0; k < ROW; k++) if (kw[k] < low) { low = kw[k]; li = k; } } return c; };
    for (let c = 0; c < GX * GY * GZ; c++) {
        const x = X0 + (c % GX + .5) * S, y = Y0 + ((c / GX | 0) % GY + .5) * S, z = ((c / GX / GY | 0) + .5) * S - .5;
        for (let i = 0; i < n; i++) { const dx = x - cx[i], dy = y - cy[i], dz = z - cz[i], d2 = dx * dx + dy * dy + dz * dz, v = W[i] / Math.max(d2, 5); if (!kind[i]) { w[i] = v; continue; } const d = Math.sqrt(d2) + .01, k = (dx * nx[i] + dy * ny[i] + dz * nz[i]) / d, soft = Math.min(1, 3 / d), f = kind[i] === 2 ? Math.abs(k) : k; w[i] = kind[i] === 1 && f < tight[i] - soft ? 0 : v * Math.min(1, Math.max(.05, f) + soft); }
        const c_ = strongest(); alias(kw, keep, c_, grid, c * ROW, ROW);
    }
    const HX = 32, HY = 20, haze = pack(HX * HY * ROW); const { eye, F, R, U, tan } = V;
    for (let c = 0; c < HX * HY; c++) {
        const a = ((c % HX + .5) / HX * 2 - 1) * tan[0], b = (1 - ((c / HX | 0) + .5) / HY * 2) * tan[1], d = F.map((f, k) => f + R[k] * a + U[k] * b), l = Math.hypot(...d); for (let k = 0; k < 3; k++) d[k] /= l;
        for (let i = 0; i < n; i++) { const x = cx[i] - eye[0], y = cy[i] - eye[1], z = cz[i] - eye[2], t = Math.max(0, x * d[0] + y * d[1] + z * d[2]), h = Math.hypot(x - t * d[0], y - t * d[1], z - t * d[2]); w[i] = W[i] / Math.max(h, 1.2) * Math.exp(-t * .006) * (kind[i] === 1 ? .6 : 1) / (1 + h * .15); }
        const c_ = strongest(); alias(kw, keep, c_, haze, c * ROW, ROW);
    }
    // eight numbers a triangle: its corners on the grid, 16 bits each; then roughness (<< 16) and whether it is among the lamps (<< 31); colour; glow
    const tris = new Uint32Array(WIDE * tall(m * 2) * 4); for (let i = 0; i < m; i++) { const g = i * 9, o = i * 8, B = k => own[m * k + i]; for (let k = 0; k < 4; k++) tris[o + k] = G[g + k * 2] | G[g + k * 2 + 1] << 16; tris[o + 4] = G[g + 8] | B(6) << 16 | listed[i] << 31; tris[o + 5] = B(0) << 16 | B(1) << 8 | B(2); tris[o + 6] = B(3) << 16 | B(4) << 8 | B(5); }
    const o = { nodes, tris, lamps, grid, haze, root: 0, glass: NG ? N : -1, cells: [GX, GY, GZ], from: [X0, Y0, -.5], cube: S, row: ROW, tile: [HX, HY], own: V.lamps.length, count: n, ms: [Math.round(t1 - t0), Math.round(performance.now() - t1)], boxes: N + NG };
    postMessage(o, [nodes.buffer, tris.buffer, lamps.buffer, grid.buffer, haze.buffer]);
};
