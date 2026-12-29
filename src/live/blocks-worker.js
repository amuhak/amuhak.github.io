// A block as it comes from the file, sorted into a tree of its own; and the lamps of a street whose lamps come by themselves. Both use what the page's worker has.
import { read, shine, tree } from './worker.js';
const unzip = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), lum = e => .2126 * e[0] + .7152 * e[1] + .0722 * e[2];
/** -> nodes, and triangles as the tracer reads them, with the charts behind them: [U, V, page and glow page], one triangle's room each. A triangle's first spare number is -1 - its chart. */
async function block({ file, part: Q }) {
    const buf = await unzip(file), { P, m, own } = read(buf, Q), C = new Float32Array(m * 3), L = new Float32Array(m * 3), H = new Float32Array(m * 3), order = new Uint32Array(m).map((_, i) => i), solid = m - Q.glass, at = { n: 0 }, nodes = new Float32Array(m * 16);
    for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) { const a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k]; L[i * 3 + k] = Math.min(a, b, c); H[i * 3 + k] = Math.max(a, b, c); C[i * 3 + k] = (L[i * 3 + k] + H[i * 3 + k]) / 2; }
    const A = tree(P, C, L, H, order, 0, solid, nodes, at), G = Q.glass > 1 ? tree(P, C, L, H, order, solid, m, nodes, at) : null, tris = new Float32Array((m + Q.charts) * 12), chart = new Uint16Array(m), F = new Float32Array(buf.slice(buf.byteLength - Q.charts * 36)); for (let i = 0, s = 0; i < m; i++) chart[i] = s = s + own[i] + own[m + i] * 256 & 65535;
    for (let q = 0; q < m; q++) { const i = order[q], p = i * 9, o = q * 12, B = k => own[m * k + i], mark = B(6); for (let k = 0; k < 3; k++) { tris[o + k] = P[p + k]; tris[o + 4 + k] = P[p + 3 + k] - P[p + k]; tris[o + 8 + k] = P[p + 6 + k] - P[p + k]; } tris[o + 3] = -1 - chart[i]; tris[o + 7] = B(2) * 65536 + B(3) * 256 + B(4); tris[o + 11] = B(5) + 256 * mark; }
    for (let c = 0; c < Q.charts; c++) { const o = (m + c) * 12, g = Q.glow.indexOf(F[c * 9 + 8]); tris.set(F.subarray(c * 9, c * 9 + 9), o); tris[o + 9] = g; } return { nodes: nodes.slice(0, at.n * 16), tris, root: A.root, glass: G ? G.root : -1, deep: Math.max(A.deep, G?.deep || 0) + 2 };
}
/** file: corner, sides' ends, brightness and a mark for signs, 13 numbers a triangle. */
async function lamps({ file, lamps, dark }) {
    const F = new Float32Array(await unzip(file)), glow = []; for (let o = 0; o < F.length; o += 13) { if (dark && F[o + 12]) continue; const p = [...F.subarray(o, o + 3)], u = p.map((v, k) => F[o + 3 + k] - v), v = p.map((v, k) => F[o + 6 + k] - v), c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a = Math.hypot(...c) / 2, e = [...F.subarray(o + 9, o + 12)]; glow.push({ p, u, v, a, e, c: p.map((x, k) => x + (u[k] + v[k]) / 3), n: c.map(x => x / a / 2), w: lum(e) * a }); }
    return shine({ lamps: lamps.filter(l => !dark || !l.sign) }, glow);
}
onmessage = async ({ data }) => { try { const o = data.part ? await block(data) : await lamps(data); postMessage({ id: data.id, o }, Object.values(o).filter(v => v?.buffer).map(v => v.buffer)); } catch (e) { postMessage({ id: data.id, error: String(e.message || e) }); } };
