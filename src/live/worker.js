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
/** The tree over them, sorted beforehand by scripts/tree.mjs. The file only says what hangs on each node, two bytes: how many of its six children are nodes (they come first, and stand next to each other), then two bits for each of the others, a leaf's triangles; the boxes are taken from the triangles, the last nodes first. 16 numbers a node, everything in steps of the street's own grid: its corner and the size of a 1/128 step, 16 bits each; first child and number of nodes among them (<< 28), first triangle, leaf sizes (4 bits a child); lowest x, y, z and highest x, y, z of the first four children, one byte each, rounded outwards; then the same for the last two, an axis at a time. */
function tree(G, hang, count, first, at, u, low = 0, from = 0) {      // low, from: the first node and the first triangle that hang and G speak of
    const end = at + count, B = new Uint16Array(count * 6), box = new Uint16Array(36), st = [at], size = (h, c) => c < (h & 7) ? 0 : h >> 3 + c * 2 & 3, of = i => hang[(i - low) * 2] | hang[(i - low) * 2 + 1] << 8, wrap = (t, b, a, o, l, h) => { for (let e = 0; e < 3; e++) { if (a[o + l + e] < t[b + e]) t[b + e] = a[o + l + e]; if (a[o + h + e] > t[b + 3 + e]) t[b + 3 + e] = a[o + h + e]; } }, none = (t, b) => { t.fill(65535, b, b + 3); t.fill(0, b + 3, b + 6); }; let next = at + 1, t = first;
    while (st.length) { const i = st.pop(), k = of(i) & 7; u[i * 16 + 3] = next | k << 28; for (let c = k; c--;) st.push(next + c); next += k; } if (next !== end) return -1;
    for (let i = at; i < end; i++) { const h = of(i); u[i * 16 + 4] = t; for (let c = 0; c < 6; c++) { u[i * 16 + 5] |= size(h, c) << c * 4; t += size(h, c); } }
    for (let i = end; i-- > at;) {
        const o = i * 16, h = of(i), me = (i - at) * 6, inner = h & 7, kid = (u[o + 3] & 0xfffffff) - at; let q = u[o + 4]; none(B, me);
        for (let c = 0; c < 6; c++) { const b = c * 6, n = size(h, c); none(box, b); if (c < inner) wrap(box, b, B, (kid + c) * 6, 0, 3); else for (const e = q + n; q < e; q++) for (let k = 0; k < 9; k += 3) wrap(box, b, G, (q - from) * 9, k, k); if (c < inner || n) wrap(B, me, box, b, 0, 3); }
        const w = [0, 1, 2].map(e => Math.max(1, Math.ceil((B[me + 3 + e] - B[me + e]) / 255 * 128))); u[o] = B[me] | B[me + 1] << 16; u[o + 1] = B[me + 2] | w[0] << 16; u[o + 2] = w[1] | w[2] << 16;
        for (let e = 0; e < 3; e++) for (let c = 0; c < 6; c++) { const some = c < inner || size(h, c), l = some ? Math.floor((box[c * 6 + e] - B[me + e]) * 128 / w[e]) : 255, g = some ? Math.min(255, Math.ceil((box[c * 6 + 3 + e] - B[me + e]) * 128 / w[e])) : 0; if (c < 4) { u[o + 6 + e] |= l << c * 8; u[o + 9 + e] |= g << c * 8; } else { u[o + 12 + e] |= l << (c - 4) * 8 | g << (c - 2) * 8; } }
    }
    return t;
}
/** Today's mesh has no pavement: its long triangles reached past the end of the street and were left out, so light falls through it. Two slabs behind all other triangles, and a node above the old root that has them for leaves; only photo mode starts there. Goes when the street is recorded again. */
function pave(u, t, n, m, V) {
    const at = (v, a) => Math.min(65535, Math.max(0, Math.round((v - V.lo[a]) / V.step[a]))), Z = at(.15, 2), Y = [at(-197, 1), at(4, 1)], X = [[-17.6, -11.15], [11.15, 17.6]].map(s => s.map(v => at(v, 0))); let o = m * 8;
    for (const [a, b] of X) for (const c of [[a, Y[0], b, Y[0], a, Y[1]], [b, Y[1], a, Y[1], b, Y[0]]]) { t.set([c[0] | c[1] << 16, Z | c[2] << 16, c[3] | Z << 16, c[4] | c[5] << 16, Z | 120 << 16, 98 << 16 | 97 << 8 | 96], o); o += 8; }
    const kids = [[[0, 0, 0], [65535, 65535, 65535]], ...X.map(x => [[x[0], Y[0], Z], [x[1], Y[1], Z]])], w = 32897 /* 255 of these steps reach across the grid */; o = n * 16; u[o + 1] = w << 16; u[o + 2] = w | w << 16; u[o + 3] = 1 << 28; u[o + 4] = m; u[o + 5] = 2 << 4 | 2 << 8;
    for (let e = 0; e < 3; e++) for (let c = 0; c < 6; c++) { const k = kids[c], l = k ? Math.floor(k[0][e] * 128 / w) : 255, h = k ? Math.min(255, Math.ceil(k[1][e] * 128 / w)) : 0; if (c < 4) { u[o + 6 + e] |= l << c * 8; u[o + 9 + e] |= h << c * 8; } else u[o + 12 + e] |= l << (c - 4) * 8 | h << (c - 2) * 8; }
}
/** Pick one of a row's lamps in one throw, each as often as its weight says (alias table): lamp, its chance, keep below, else take. */
function alias(w, ids, n, to, at, row) {
    let s = 0; for (let i = 0; i < n; i++) s += w[i]; if (!s) { for (let i = 0; i < row; i++) to.set([0, 1, 1, i], (at + i) * 4); return; }
    const q = new Float64Array(row), al = new Int32Array(row).map((_, i) => i), small = [], big = []; for (let i = 0; i < row; i++) { q[i] = i < n ? w[i] / s * row : 0; (q[i] < 1 ? small : big).push(i); }
    while (small.length && big.length) { const a = small.pop(), b = big[big.length - 1]; al[a] = b; q[b] -= 1 - q[a]; if (q[b] < 1) small.push(big.pop()); } let top = 0; for (let i = 1; i < n; i++) if (w[i] > w[top]) top = i; for (let i = 0; i < row; i++) { if (al[i] === i && !w[i]) { al[i] = top; q[i] = 0; } to.set([ids[i], w[i] / s, al[i] === i ? 2 : q[i], al[i]], (at + i) * 4); }
}
/** more: { mesh, view }: a second mesh on a grid of its own, for what is farther away, with a tree of its own behind the others; charts: which flat piece each triangle of the first belongs to (street.js), their sheen and their varnish's roughness. */
onmessage = ({ data: { mesh, view: V, more } }) => {
    const t0 = performance.now(), { P, G, m, own } = read(mesh, V), solid = m - V.glass, [N, NG = 0] = V.nodes, Z = more && read(more.mesh, more.view), NF = Z ? more.view.nodes[0] : 0, both = m + (Z?.m ?? 0);
    const nodes = new Uint32Array(WIDE * tall((N + NG + NF + 1) * 4) * 4), hang = own.subarray(m * 7), end = tree(G, hang, N, 0, 0, nodes); if ((NG ? tree(G, hang, NG, end, N, nodes) : end) !== m || Z && tree(Z.G, Z.own.subarray(Z.m * 7), NF, m, N + NG, nodes, N + NG, m) !== both) throw new Error('tree and street do not belong together'); const t1 = performance.now();
    // lamps: Blender's own, then the triangles that glow most
    const glow = [], look = (P, own, m, solid, at) => { for (let i = 0; i < solid; i++) {
        const e = [light(own[m * 3 + i]), light(own[m * 4 + i]), light(own[m * 5 + i])], l = lum(...e); if (l < .04) continue; const p = i * 9, u = [P[p + 3] - P[p], P[p + 4] - P[p + 1], P[p + 5] - P[p + 2]], v = [P[p + 6] - P[p], P[p + 7] - P[p + 1], P[p + 8] - P[p + 2]], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a = Math.hypot(...c) / 2; if (a > 1e-6) glow.push({ i: at + i, p: [P[p], P[p + 1], P[p + 2]], c: [0, 1, 2].map(k => (Math.min(P[p + k], P[p + 3 + k], P[p + 6 + k]) + Math.max(P[p + k], P[p + 3 + k], P[p + 6 + k])) / 2), e, u, v, a, n: c.map(q => q / a / 2), w: l * a });
    } }; look(P, own, m, solid, 0); if (Z) look(Z.P, Z.own, Z.m, Z.m, m);
    glow.sort((a, b) => b.w - a.w); glow.length = Math.min(glow.length, 12000); const listed = new Uint8Array(both); glow.forEach(g => { listed[g.i] = 1; });
    const n = V.lamps.length + glow.length, lamps = pack(n * 5), cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n), W = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n), kind = new Uint8Array(n), tight = new Float32Array(n);
    V.lamps.forEach((l, i) => {
        const o = i * 20, e = l.e; cx[i] = l.p[0]; cy[i] = l.p[1]; cz[i] = l.p[2]; nx[i] = l.n[0]; ny[i] = l.n[1]; nz[i] = l.n[2];
        if (l.k === 'A') {      // a panel: watts to brightness, times its size; a narrow one is brighter in the middle, as in Cycles
            const h = Math.min(l.a / 2, Math.PI / 2 - 1e-4), wide = l.a > 3.13, th = Math.tan(h), k = wide ? 1 : 1 / (th - h); lamps.set([...l.p, l.r ? 1 : 0, ...l.x.map(c => c * l.s[0] / 2), wide ? 0 : th, ...l.y.map(c => c * l.s[1] / 2), k, ...l.n, l.g, ...e.map(c => c / Math.PI), l.dry ? 1 : 0], o); W[i] = lum(...e) / Math.PI * (wide ? 1 : k * th); kind[i] = 1; tight[i] = wide ? -.1 : Math.cos(h);
        } else { const s = l.k === 'S', co = s ? Math.cos(l.a[0] / 2) : -2; lamps.set([...l.p, 2, co, s ? Math.max(1e-4, (1 - co) * l.a[1]) : 1, l.s[0], 0, 0, 0, 0, 0, ...l.n, l.g, ...e.map(c => c / (4 * Math.PI)), l.dry ? 1 : 0], o); W[i] = lum(...e) / (4 * Math.PI); kind[i] = s ? 1 : 0; tight[i] = co; }
    });
    glow.forEach((g, j) => { const i = V.lamps.length + j; lamps.set([...g.p, 3, ...g.u, 0, ...g.v, 0, ...g.n, 0, ...g.e.map(c => c * g.a), 0], i * 20); [cx[i], cy[i], cz[i]] = g.c; nx[i] = g.n[0]; ny[i] = g.n[1]; nz[i] = g.n[2]; W[i] = g.w; kind[i] = 2; });
    // which lamps matter in each four-metre cube, and along each patch of the view (for the haze): the 63 strongest by name, in order of their numbers. The 64th place stands for both the others and points to a longer list, one for every 32 metres (or quarter of the view), where each lamp has a place
    const GX = 16, GY = 48, GZ = 7, S = 4, X0 = -32, Y0 = 2 - GY * S, ROW = 64, TOP = ROW - 1, w = new Float32Array(n), all = Uint32Array.from(w, (_, i) => i);
    const lists = (rows, parts, part, weigh) => {
        const to = pack((rows * ROW + parts * n)), rest = Array.from({ length: parts }, () => new Float64Array(n)), ids = new Uint32Array(rows * ROW), kw = new Float64Array(rows * ROW), low = new Float32Array(TOP);
        for (let r = 0; r < rows; r++) {
            weigh(r); const o = r * ROW, q = rest[part(r)]; let c = 0, at = 0, sum = 0; for (let i = 0; i < n; i++) { const v = w[i]; if (!(v > 0)) continue; sum += v; if (c < TOP) low[c++] = v; else if (v > low[at]) low[at] = v; else continue; if (c === TOP) { at = 0; for (let k = 1; k < TOP; k++) if (low[k] < low[at]) at = k; } }
            const t = c < TOP ? 0 : low[at]; let over = 0, k = 0, left = 0; for (let j = 0; j < c; j++) if (low[j] > t) over++; let same = c - over; for (let i = 0; i < n; i++) { const v = w[i]; if (v > t || (v === t && v > 0 && same-- > 0)) { ids[o + k] = i; kw[o + k++] = v; } else if (v > 0) left += v; }
            for (; k < TOP; k++) ids[o + k] = n; ids[o + TOP] = n; kw[o + TOP] = left; if (left) { let j = 0; for (let i = 0; i < n; i++) if (ids[o + j] === i) j++; else q[i] += w[i] / left; }
        }
        rest.forEach((q, p) => alias(q, all, n, to, rows * ROW + p * n, n));
        for (let r = 0; r < rows; r++) { const o = r * ROW, b = rows * ROW + part(r) * n; alias(kw.subarray(o, o + ROW), ids.subarray(o, o + ROW), ROW, to, o, ROW); to[(o + TOP) * 4] = -1 - b; const left = to[(o + TOP) * 4 + 1]; for (let k = o; k < o + TOP; k++) if (ids[k] < n) to[k * 4 + 1] += left * to[(b + ids[k]) * 4 + 1]; }      // a lamp with a name can come up both ways
        for (let i = rows * ROW; i < rows * ROW + parts * n; i++) { const b = rows * ROW + Math.floor((i - rows * ROW) / n) * n; to[i * 4] = to[(b + to[i * 4 + 3]) * 4 + 1]; }      // in the long lists a place is its lamp's number, so the first number can be how likely the other lamp is: one look instead of two
        return to;
    };
    const grid = lists(GX * GY * GZ, 12, c => (c % GX >> 3) + ((c / GX | 0) % GY >> 3) * 2, c => {
        const x = X0 + (c % GX + .5) * S, y = Y0 + ((c / GX | 0) % GY + .5) * S, z = ((c / GX / GY | 0) + .5) * S - .5;
        for (let i = 0; i < n; i++) { const dx = x - cx[i], dy = y - cy[i], dz = z - cz[i], d2 = dx * dx + dy * dy + dz * dz, v = W[i] / Math.max(d2, 5); if (!kind[i]) { w[i] = v; continue; } const d = Math.sqrt(d2) + .01, k = (dx * nx[i] + dy * ny[i] + dz * nz[i]) / d, soft = Math.min(1, 3 / d), f = kind[i] === 2 ? Math.abs(k) : k; w[i] = kind[i] === 1 && Math.cos(Math.max(0, Math.acos(Math.max(-1, Math.min(1, f))) - Math.asin(Math.min(1, 3.47 / d)))) < tight[i] /* no corner of the cube is in its light */ ? 0 : v * Math.min(1, Math.max(.05, f) + soft); }
    });
    const HX = 32, HY = 20, { eye, F, R, U, tan } = V, haze = lists(HX * HY, 4, c => (c % HX >> 4) + (c < HX * HY / 2 ? 0 : 2), c => {
        const a = ((c % HX + .5) / HX * 2 - 1) * tan[0], b = (1 - ((c / HX | 0) + .5) / HY * 2) * tan[1], d = F.map((f, k) => f + R[k] * a + U[k] * b), l = Math.hypot(...d); for (let k = 0; k < 3; k++) d[k] /= l;
        for (let i = 0; i < n; i++) { const x = cx[i] - eye[0], y = cy[i] - eye[1], z = cz[i] - eye[2], t = Math.max(0, x * d[0] + y * d[1] + z * d[2]), h = Math.hypot(x - t * d[0], y - t * d[1], z - t * d[2]); w[i] = W[i] / Math.max(h, 1.2) * Math.exp(-t * .006) * (kind[i] === 1 ? .6 : 1) / (1 + h * .15); }
    });
    // eight numbers a triangle: its corners on the grid, 16 bits each; then roughness (<< 16) and whether it is among the lamps (<< 31); colour; glow
    const tris = new Uint32Array(WIDE * tall((Z ? both : m + 4) * 2) * 4), write = (G, own, m, at) => { for (let i = 0; i < m; i++) { const g = i * 9, o = (at + i) * 8, B = k => own[m * k + i]; for (let k = 0; k < 4; k++) tris[o + k] = G[g + k * 2] | G[g + k * 2 + 1] << 16; tris[o + 4] = G[g + 8] | B(6) << 16 | listed[at + i] << 31; tris[o + 5] = B(0) << 16 | B(1) << 8 | B(2); tris[o + 6] = B(3) << 16 | B(4) << 8 | B(5); } }; write(G, own, m, 0);
    if (Z) { write(Z.G, Z.own, Z.m, m); const { next, next2, sheen, coat, first } = more.charts, belong = (buf, n, at) => { const b = new Uint8Array(buf); for (let i = 0, c = 0; i < n; i++) { c = c + b[i] + b[n + i] * 256 + b[2 * n + i] * 65536 & 0xffffff; if (c) { const o = (at + i) * 8; tris[o + 4] |= coat[c - 1] << 24; tris[o + 5] |= sheen[c - 1] << 24; tris[o + 7] = first + c - 1; } } }; belong(next, m, 0); belong(next2, Z.m, m); } else pave(nodes, tris, N + NG, m, V);
    const o = { nodes, tris, lamps, grid, haze, root: 0, paved: N + NG, far: Z ? N + NG : -1, glass: NG ? N : -1, cells: [GX, GY, GZ], from: [X0, Y0, -.5], cube: S, row: ROW, tile: [HX, HY], own: V.lamps.length, count: n, ms: [Math.round(t1 - t0), Math.round(performance.now() - t1)], boxes: N + NG };
    postMessage(o, [nodes.buffer, tris.buffer, lamps.buffer, grid.buffer, haze.buffer]);
};
