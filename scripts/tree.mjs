// node scripts/tree.mjs [DIR=src/art/live] : sorts the traced street into its search tree once and for all, so that no visitor's machine has to. After scene/live_pack.py, which leaves the triangles in any order.
import { readFileSync, writeFileSync } from 'fs'; import { gunzipSync, gzipSync } from 'zlib'; import { fileURLToPath } from 'url';
const area = (X, i) => { const o = i * 6, x = X[o + 3] - X[o], y = X[o + 4] - X[o + 1], z = X[o + 5] - X[o + 2]; return x * y + y * z + z * x; };
const both = (X, a, b) => { a *= 6; b *= 6; const x = Math.max(X[a + 3], X[b + 3]) - Math.min(X[a], X[b]), y = Math.max(X[a + 4], X[b + 4]) - Math.min(X[a + 1], X[b + 1]), z = Math.max(X[a + 5], X[b + 5]) - Math.min(X[a + 2], X[b + 2]); return x * y + y * z + z * x; };
/** Every triangle's box, six numbers each. */
export function boxes(P, from, to) { const B = new Float64Array((to - from) * 6); for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { const o = (i - from) * 6, a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k]; B[o + k] = Math.min(a, b, c); B[o + 3 + k] = Math.max(a, b, c); } return B; }
/** Two children in every node, one triangle in every leaf; split where the two halves cost least to search, every place tried where few are left. */
export function binary(B, bins = 128) {
    const n = B.length / 6, C = new Float64Array(n * 3), X = new Float64Array(n * 12), kid = new Int32Array(n * 4).fill(-1), dad = new Int32Array(n * 2).fill(-1), what = new Int32Array(n * 2).fill(-1), order = new Uint32Array(n).map((_, i) => i), stack = [[0, 0, n]]; let c = 1; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = B[i * 6 + k] + B[i * 6 + 3 + k];
    const cnt = new Int32Array(bins), b = new Float64Array(bins * 6), right = new Float64Array(Math.max(bins, 4097)), r = new Float64Array(6), NONE = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], add = (t, o, s) => { for (let e = 0; e < 3; e++) { if (s[o + e] < t[e]) t[e] = s[o + e]; if (s[o + 3 + e] > t[e + 3]) t[e + 3] = s[o + 3 + e]; } };
    while (stack.length) {
        const [me, i, j] = stack.pop(), box = X.subarray(me * 6, me * 6 + 6); box.set(NONE); for (let q = i; q < j; q++) add(box, order[q] * 6, B); if (j - i === 1) { what[me] = order[i]; continue; } let best = Infinity, ax = -1, cut = 0, mid = i + j >> 1;
        if (j - i <= 4096) { for (let k = 0; k < 3; k++) { const s = Array.from(order.subarray(i, j)).sort((a, b) => C[a * 3 + k] - C[b * 3 + k]), m = s.length; r.set(NONE); for (let q = m - 1; q > 0; q--) { add(r, s[q] * 6, B); right[q] = area(r, 0) * (m - q); } r.set(NONE); for (let q = 1; q < m; q++) { add(r, s[q - 1] * 6, B); const v = area(r, 0) * q + right[q]; if (v < best) { best = v; ax = k; mid = i + q; } } } if (ax >= 0) order.set(Array.from(order.subarray(i, j)).sort((a, b) => C[a * 3 + ax] - C[b * 3 + ax]), i); }
        else {
            const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let q = i; q < j; q++) for (let k = 0; k < 3; k++) { const v = C[order[q] * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
            for (let k = 0; k < 3; k++) { const w = hi[k] - lo[k]; if (w < 1e-6) continue; const f = bins * .99999 / w; cnt.fill(0); for (let z = 0; z < bins; z++) b.set(NONE, z * 6); for (let q = i; q < j; q++) { const t = order[q], z = (C[t * 3 + k] - lo[k]) * f | 0; cnt[z]++; add(b.subarray(z * 6, z * 6 + 6), t * 6, B); } let s = 0; r.set(NONE); for (let z = bins - 1; z > 0; z--) { add(r, z * 6, b); s += cnt[z]; right[z] = s ? area(r, 0) * s : 0; } s = 0; r.set(NONE); for (let z = 0; z < bins - 1; z++) { add(r, z * 6, b); s += cnt[z]; const v = (s ? area(r, 0) * s : 0) + right[z + 1]; if (s && s < j - i && v < best) { best = v; ax = k; cut = lo[k] + (z + 1) / f; } } }
            if (ax >= 0) { mid = i; let q = j - 1; while (mid <= q) { if (C[order[mid] * 3 + ax] < cut) mid++; else { const t = order[mid]; order[mid] = order[q]; order[q--] = t; } } if (mid <= i || mid >= j) mid = i + j >> 1; }
        }
        const l = c++, q = c++; kid[me * 2] = l; kid[me * 2 + 1] = q; dad[l] = dad[q] = me; stack.push([l, i, mid], [q, mid, j]);
    }
    return { X, kid, dad, what, c };
}
/** Take branches out, the largest first, and put each back where it fits best (Bittner 2013, Meister and Bittner 2018). Returns how much smaller all boxes together have become. */
export function reinsert({ X, kid, dad, c }, part = 1) {
    const beside = i => { const p = dad[i] * 2; return kid[p] === i ? kid[p + 1] : kid[p]; }, refit = (i, sure = 0) => { for (; i >= 0; i = dad[i]) { const l = kid[i * 2] * 6, r = kid[i * 2 + 1] * 6, o = i * 6; let same = true; for (let k = 0; k < 3; k++) { const a = Math.min(X[l + k], X[r + k]), b = Math.max(X[l + 3 + k], X[r + 3 + k]); if (a !== X[o + k] || b !== X[o + 3 + k]) { same = false; X[o + k] = a; X[o + 3 + k] = b; } } if (same && sure-- <= 0) break; } };
    const A = new Float64Array(c).map((_, i) => area(X, i)), list = new Uint32Array(c - 1).map((_, i) => i + 1).sort((a, b) => A[b] - A[a]).subarray(0, Math.floor((c - 1) * part)), sd = new Float64Array(4096), si = new Int32Array(4096), piv = new Float64Array(6), T = new Float64Array(6); let won = 0;
    for (const x of list) {
        const p = dad[x]; if (p <= 0) continue; const ax = area(X, x); let gain = 0, to = -1, diff = area(X, p), sib = beside(x), pivot = p; for (let e = 0; e < 6; e++) piv[e] = X[sib * 6 + e];
        do {
            let sp = 0; sd[0] = diff; si[sp++] = sib; while (sp) { const y = si[--sp], d = sd[sp]; if (d - ax <= gain) continue; const left = d - both(X, x, y); if (left > gain && y !== beside(x)) { gain = left; to = y; } if (kid[y * 2] >= 0 && sp < 4090) { const m = left + area(X, y); if (m - ax > gain) { sd[sp] = m; si[sp++] = kid[y * 2]; sd[sp] = m; si[sp++] = kid[y * 2 + 1]; } } }
            if (pivot !== p) { for (let e = 0; e < 3; e++) { piv[e] = Math.min(piv[e], X[sib * 6 + e]); piv[e + 3] = Math.max(piv[e + 3], X[sib * 6 + 3 + e]); } T.set(piv); diff += area(X, pivot) - area(T, 0); } if (pivot === 0) break; sib = beside(pivot); pivot = dad[pivot];
        } while (pivot >= 0);
        if (to < 0 || to === p || gain <= 1e-9) continue; const g = dad[p], s = beside(x); if (g < 0) continue; kid[g * 2 + (kid[g * 2] === p ? 0 : 1)] = s; dad[s] = g; const q = dad[to]; kid[q * 2 + (kid[q * 2] === to ? 0 : 1)] = p; dad[p] = q; kid[p * 2] = to; kid[p * 2 + 1] = x; dad[to] = p; dad[x] = p; refit(g); refit(p, 2); won += gain;
    }
    return won;
}
/** What it costs to search a tree, for a ray that crosses the whole of it. */
export const cost = T => { let s = 0; for (let i = 0; i < T.c; i++) s += area(T.X, i); return s / area(T.X, 0); };
/** Up to WIDE children in every node and up to `most` triangles in a leaf, joined so that searching costs least (Ylitie 2017). at: how often a ray comes to a node, where the size of its box is not what decides. */
export function wide(T, { WIDE = 4, most = 4, node = 1, tri = .5, at } = {}) {
    const { X, kid, what, c } = T, N = WIDE - 1, cost = new Float64Array(c * WIDE), how = new Int8Array(c * (WIDE + 1)), many = new Uint32Array(c), back = new Uint32Array(c); { let n = 0; const s = [0]; while (s.length) { const i = s.pop(); back[n++] = i; if (kid[i * 2] >= 0) s.push(kid[i * 2], kid[i * 2 + 1]); } }
    // how: [j] for "at most j pieces": 0 one piece less, k left gets k of them; [1] -1 leaf, 1 node; [WIDE] how a node shares its places
    const split = (i, j) => { let best = Infinity, k_ = 1; const l = kid[i * 2] * WIDE, r = kid[i * 2 + 1] * WIDE; for (let k = Math.max(1, j - N); k < j && k <= N; k++) { const v = cost[l + k] + cost[r + j - k]; if (v < best) { best = v; k_ = k; } } return [best, k_]; };
    for (let q = c - 1; q >= 0; q--) { const i = back[q], a = at ? at[i] : area(X, i), o = i * WIDE, h = i * (WIDE + 1), leaf = kid[i * 2] < 0; many[i] = leaf ? 1 : many[kid[i * 2]] + many[kid[i * 2 + 1]]; let one = many[i] <= most ? a * many[i] * tri : Infinity; how[h + 1] = -1; if (!leaf) { const [v, k] = split(i, WIDE); how[h + WIDE] = k; if (v + a * node < one || i === 0) { one = v + a * node; how[h + 1] = 1; } } cost[o + 1] = one; for (let j = 2; j <= N; j++) { cost[o + j] = cost[o + j - 1]; how[h + j] = 0; if (!leaf) { const [v, k] = split(i, j); if (v < cost[o + j]) { cost[o + j] = v; how[h + j] = k; } } } }
    const nodes = [], pieces = (i, j, to) => { const h = i * (WIDE + 1); if (j === 1) { to.push(i); return; } const k = how[h + j]; if (k === 0) return pieces(i, j - 1, to); pieces(kid[i * 2], k, to); pieces(kid[i * 2 + 1], j - k, to); }, leaves = (i, to) => { const s = [i]; while (s.length) { const x = s.pop(); if (what[x] >= 0) to.push(what[x]); else s.push(kid[x * 2 + 1], kid[x * 2]); } return to; };
    const make = i => { const me = nodes.length, to = []; nodes.push(null); const k = how[i * (WIDE + 1) + WIDE]; pieces(kid[i * 2], k, to); pieces(kid[i * 2 + 1], WIDE - k, to); nodes[me] = to.map(x => ({ at: x, box: X.slice(x * 6, x * 6 + 6), leaf: how[x * (WIDE + 1) + 1] < 0 ? leaves(x, []) : null })); return me; }; const todo = [[0, null]]; while (todo.length) { const [i, up] = todo.pop(), me = make(i); if (up) up.kid = me; for (const k of [...nodes[me]].reverse()) if (!k.leaf) todo.push([k.at, k]); }
    return Object.assign(nodes, { cost: cost[1] / area(X, 0) });
}
/** The packed street taken apart: which points each triangle has, where they are, and what else is said of it. */
function open(DIR) {
    const V = JSON.parse(readFileSync(`${DIR}/view.json`)), b = gunzipSync(readFileSync(`${DIR}/mesh.bin`)), n = V.points, m = V.tris, Q = [0, 1, 2].map(a => { const q = new Uint16Array(n); for (let i = 0, s = 0, o = a * 2 * n; i < n; i++) q[i] = s = s + b[o + i] + b[o + n + i] * 256 & 65535; return q; }), o = 6 * n, c = 3 * m, idx = new Uint32Array(c), P = new Float32Array(m * 9);
    for (let i = 0, top = 0; i < c; i++) { const k = idx[i] = top - (b[o + i] + b[o + c + i] * 256 + b[o + 2 * c + i] * 65536); if (k === top) top++; for (let a = 0; a < 3; a++) P[i * 3 + a] = V.lo[a] + Q[a][k] * V.step[a]; } return { V, n, m, Q, idx, P, own: b.subarray(o + 3 * c, o + 3 * c + 7 * m) };
}
/** Everything back into one file, the triangles now in the order in which the tree has them, and behind them what hangs on each node: two bytes, how many of its children are nodes (3 bits), then the number of triangles in each of the others (2 bits a child). A node's children stand next to each other, branch by branch. */
function pack({ V, n, m, Q, idx, own }, trees) {
    trees = trees.map(X => { for (const k of X) k.sort((a, b) => !!a.leaf - !!b.leaf); const N = [X[0]], s = [X[0]]; while (s.length) { const inner = s.pop().filter(k => !k.leaf).map(k => X[k.kid]); N.push(...inner); s.push(...inner.reverse()); } return N; });
    const ord = trees.flatMap(N => N.flatMap(k => k.flatMap(c => c.leaf ?? []))), rank = new Int32Array(n).fill(-1), pts = [], back = new Uint8Array(9 * m), dp = new Uint8Array(6 * n), mine = new Uint8Array(7 * m), hang = trees.flatMap(N => N.flatMap(k => { const h = k.reduce((s, c, i) => s | (c.leaf?.length ?? 0) << 3 + i * 2, k.filter(c => !c.leaf).length); return [h & 255, h >> 8]; }));
    if (ord.length !== m || new Set(ord).size !== m) throw new Error('triangles have gone missing'); ord.forEach((t, q) => { for (let e = 0; e < 3; e++) { const k = idx[t * 3 + e], i = q * 3 + e, d = pts.length - (rank[k] < 0 ? pts.length : rank[k]); if (rank[k] < 0) { rank[k] = pts.length; pts.push(k); } back[i] = d; back[3 * m + i] = d >> 8; back[6 * m + i] = d >> 16; } for (let k = 0; k < 7; k++) mine[k * m + q] = own[k * m + t]; });
    for (let a = 0; a < 3; a++) for (let i = 0, l = 0; i < n; i++) { const v = Q[a][pts[i]], d = v - l; l = v; dp[a * 2 * n + i] = d; dp[a * 2 * n + n + i] = d >> 8; } return { V: { ...V, nodes: trees.map(N => N.length) }, mesh: Buffer.concat([dp, back, mine, Uint8Array.from(hang)]), ord };
}
/** What the browser makes of it (src/live/worker.js), run here. */
function unpack({ V, mesh }) { let D; const W = new Function('postMessage', `let onmessage; ${readFileSync(new URL('../src/live/worker.js', import.meta.url), 'utf8')}; return { onmessage, read };`)(o => { D = o; }), copy = () => mesh.buffer.slice(mesh.byteOffset, mesh.byteOffset + mesh.length); W.onmessage({ data: { mesh: copy(), view: V } }); return Object.assign(D, { P: W.read(copy(), V).P, V }); }
const st = new Uint32Array(256), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
/** A ray through the finished tree, step by step as the shaders do it. */
function ray({ nodes: N, P, V }, p, d, a, b, just) {
    const g = p.map((x, e) => (x - V.lo[e]) / V.step[e]), v = d.map((x, e) => V.step[e] / (Math.abs(x) < 1e-8 ? x < 0 ? -1e-8 : 1e-8 : x)), half = (o, i) => N[o + (i >> 1)] >>> (i & 1) * 16 & 65535; let T = b, hit = -1, sp = 0, base = 0, left = 1, pick = 0, steps = 0, high = 0;
    for (;;) {
        left &= ~(1 << pick); if (left) { st[sp++] = base << 8 | left; high = Math.max(high, sp); } steps++; const o = (base + pick) * 16, n = N[o + 3] >>> 28; let best = Infinity, leaves = 0; left = 0; base = N[o + 3] & 0xfffffff;
        for (let c = 0; c < 6; c++) { let near = a, far = T; for (let e = 0; e < 3; e++) { const l = c < 4 ? N[o + 6 + e] >>> c * 8 & 255 : N[o + 12 + e] >>> (c - 4) * 8 & 255, h = c < 4 ? N[o + 9 + e] >>> c * 8 & 255 : N[o + 12 + e] >>> (c - 2) * 8 & 255, B = (half(o, e) - g[e]) * v[e], S = half(o, 3 + e) / 128 * v[e]; near = Math.max(near, B + (v[e] < 0 ? h : l) * S); far = Math.min(far, B + (v[e] < 0 ? l : h) * S); } if (!(near <= far)) continue; if (c >= n) leaves |= 1 << c; else { if (just ? !left : near < best) { best = near; pick = c; } left |= 1 << c; } }
        for (let c = n, q = N[o + 4]; c < 6; c++) { const e = q + (N[o + 5] >>> c * 4 & 15); if (leaves >> c & 1) for (let i = q; i < e; i++) { const t = strike(P, i * 9, p, d); if (t > a && t < T) { T = t; hit = i; if (just) return { T, hit, steps, high }; } } q = e; }
        if (!left) { if (!sp) return { T, hit, steps, high }; const k = st[--sp]; base = k >>> 8; left = k & 255; pick = 31 - Math.clz32(left & -left); }
    }
}
function strike(P, o, p, d) { const a = P[o + 3] - P[o], b = P[o + 4] - P[o + 1], c = P[o + 5] - P[o + 2], e = P[o + 6] - P[o], f = P[o + 7] - P[o + 1], g = P[o + 8] - P[o + 2], h0 = d[1] * g - d[2] * f, h1 = d[2] * e - d[0] * g, h2 = d[0] * f - d[1] * e; let k = a * h0 + b * h1 + c * h2; if (Math.abs(k) < 1e-12) return -1; k = 1 / k; const w0 = p[0] - P[o], w1 = p[1] - P[o + 1], w2 = p[2] - P[o + 2], x = (w0 * h0 + w1 * h1 + w2 * h2) * k; if (x < 0 || x > 1) return -1; const m0 = w1 * c - w2 * b, m1 = w2 * a - w0 * c, m2 = w0 * b - w1 * a, y = (d[0] * m0 + d[1] * m1 + d[2] * m2) * k; return y < 0 || x + y > 1 ? -1 : (e * m0 + f * m1 + g * m2) * k; }
let seed = 1; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** The street's own rays: from the standpoint, three times around the corner, a lamp asked at each. [from, direction, nearest, farthest, a lamp's?] */
function rays(D, want) {
    const { V, P } = D, R = [], draw = r => { let i = (r * 64 + (rnd() * 64 | 0)) * 4; if (rnd() >= D.grid[i + 2]) i = (r * 64 + D.grid[i + 3]) * 4; return D.grid[i]; };
    while (R.length < want) {
        const x = (rnd() * 2 - 1) * V.tan[0] * .7, y = (rnd() * 2 - 1) * V.tan[1] * .7; let p = V.eye, d = unit(V.F.map((f, k) => f + V.R[k] * x + V.U[k] * y)), h = ray(D, p, d, .05, 165);
        for (let b = 0; b < 3 && h.hit >= 0; b++) {
            const o = h.hit * 9, a = [3, 4, 5].map(k => P[o + k] - P[o + k - 3]), c = [6, 7, 8].map(k => P[o + k] - P[o + k - 6]), n = unit([a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]), g = dot(n, d) > 0 ? -1 : 1; for (let k = 0; k < 3; k++) n[k] *= g; p = p.map((v, k) => v + d[k] * h.T + n[k] * .01);
            const q = p.map((v, k) => Math.max(0, Math.min(D.cells[k] - 1, Math.floor((v - D.from[k]) / D.cube)))), i = draw((q[2] * D.cells[1] + q[1]) * D.cells[0] + q[0]) * 20, l = p.map((v, k) => D.lamps[i + k] - v), far = Math.hypot(...l), e = unit(l); if (dot(e, n) > 0 && far > .1) R.push([p, e, .01, far * .985 - .03, true]);
            const z = rnd() * 2 - 1, w = rnd() * 2 * Math.PI, r = Math.sqrt(1 - z * z); d = unit([n[0] + r * Math.cos(w), n[1] + r * Math.sin(w), n[2] + z]); R.push([p, d, .01, 400, false]); h = ray(D, p, d, .01, 400);
        }
    }
    return R;
}
/** How often those rays come to each part of the tree, and how often a lamp's ray ends there. order: the triangle at each place in D. */
function learn({ X, kid, what, dad, c }, D, R, order) {
    const at = new Float64Array(c), stop = new Float64Array(c), leaf = new Map(); for (let i = 0; i < c; i++) if (what[i] >= 0) leaf.set(what[i], i); const s = [];
    for (const [p, d, a, b, just] of R) { const h = ray(D, p, d, a, b, just), far = h.hit < 0 ? b : h.T, v = d.map(x => 1 / (Math.abs(x) < 1e-8 ? 1e-8 : x)); if (just && h.hit >= 0) for (let i = leaf.get(order[h.hit]); i >= 0; i = dad[i]) stop[i]++; s.push(0); while (s.length) { const i = s.pop(); at[i]++; if (kid[i * 2] >= 0) for (const k of [kid[i * 2], kid[i * 2 + 1]]) { let n = a, f = far; for (let e = 0; e < 3; e++) { const x = (X[k * 6 + e] - p[e]) * v[e], y = (X[k * 6 + 3 + e] - p[e]) * v[e]; n = Math.max(n, Math.min(x, y)); f = Math.min(f, Math.max(x, y)); } if (n <= f) s.push(k); } } }
    const whole = area(X, 0); return { at: at.map((n, i) => .3 * area(X, i) / whole * 8 + .7 * n / R.length), stop };      // the size still counts for a third: photographs are taken from elsewhere
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const DIR = process.argv[2] || 'src/art/live', S = open(DIR), solid = S.m - S.V.glass, t0 = performance.now(), say = (...a) => console.log(`[tree] ${((performance.now() - t0) / 1000).toFixed(1)} s`, ...a), grow = (a, b) => { const T = binary(boxes(S.P, a, b)); for (let i = 0; i < 8; i++) if (!reinsert(T, i < 2 ? .3 : 1)) break; for (let i = 0; i < T.c; i++) if (T.what[i] >= 0) T.what[i] += a; return T; }, most = { WIDE: 6, most: 3 };
    const T = grow(0, solid), G = S.V.glass ? grow(solid, S.m) : null, glass = G ? [wide(G, most)] : [], count = (D, R) => R.reduce((s, r) => s + ray(D, ...r).steps, 0) / R.length; say('sorted', S.m, 'triangles'); let N = wide(T, most), out = pack(S, [N, ...glass]), D = unpack(out); const R = rays(D, 300000), test = R.splice(0, 12000), { at, stop } = learn(T, D, R, out.ord), before = count(D, test);
    N = wide(T, { ...most, at }); for (const n of N) n.sort((a, b) => stop[b.at] - stop[a.at]); out = pack(S, [N, ...glass]); D = unpack(out); say('nodes a ray looks into:', before.toFixed(1), 'and knowing the street', count(D, test).toFixed(1), '; longest list', R.reduce((m, r) => Math.max(m, ray(D, ...r).high), 0));
    let wrong = 0; for (const [p, d, a, b] of test.filter((_, i) => i % 60 === 0)) { let T = b; for (let i = 0; i < solid; i++) { const t = strike(D.P, i * 9, p, d); if (t > a && t < T) T = t; } if (Math.abs(T - ray(D, p, d, a, b).T) > 1e-3) wrong++; } if (wrong) throw new Error(`${wrong} rays go wrong`);      // against every triangle there is
    const all = gzipSync(out.mesh, { level: 9 }); writeFileSync(`${DIR}/mesh.bin`, all); writeFileSync(`${DIR}/view.json`, JSON.stringify(out.V)); say(N.length, 'nodes,', all.length, 'bytes');
}
