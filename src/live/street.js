// The whole street as it really is, for photo mode: its own mesh, and pictures of it in two dozen blocks, each fetched as sharp as the camera can tell. street-gpu.js has the chip's side of it.
import near from '../art/street/near.json';
import far from '../art/street/far.json';
import near1 from '../art/street/blocks.near.json';
import far1 from '../art/street/blocks.far.json';
import set from '../art/street/set.json';      // where the pictures and meshes lie: too many for the repository
import { Air } from './air.js';
import { chip } from './gpu.js';
import { LEVELS, SIDE, pool } from './street-gpu.js';
const PICS = ['base', 'mat', 'nrm', 'emit'], LAST = LEVELS - 1, rest = ms => new Promise(q => setTimeout(q, ms));
/** Good places to stand, in the order of the walk: where, and which way to look (free): on down the street, as one comes along it, and never back. */
export const PLACES = { 'Where the walk begins': [-12.7, -27.3, 0.85, 1.361, 0.057], 'The post office': [8, -24, 1.7, .60, .03], 'The arcade': [-9, -30, 1.7, 2.40, .03], 'Inside the arcade': [-17.75, -36, 1.6, 2.25, -0.05], 'Kasumi Optics': [8, -32.6, 1.7, .55, .03], 'The bank': [8, -39, 1.7, .55, .03], 'The bookshop': [-8, -40.5, 1.7, 2.62, .03], 'The station': [8, -43.5, 1.7, .55, .03], 'The workshop': [-8, -46.5, 1.7, 2.62, .03], 'The night school': [8, -56, 1.7, .55, .03], 'The job office': [-8, -69, 1.7, 2.62, .03], 'Middle of the road': [-3, -30, 1.7, 1.57, .055], 'Above the street': [-9, -24, 14, 1.196, -0.380] };
/** How much has to come before there is anything to see, in bytes. */
export const FIRST = set.first;
export const ROOM = [[-26, -84, .35], [26, 0, 32]];      // as far as the camera may go
const blocks = [...near1, ...far1], charts = blocks.reduce((n, b) => n + b.n, 0), first = Math.ceil((near.tris + far.tris) / 2048) * 2048;
async function once(name, count) { const u = (__STREET__ || set.at) + name, r = await fetch(u); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${u}`); const d = r.body.getReader(), parts = [], type = r.headers.get('content-type'); for (;;) { const { done, value } = await d.read(); if (done) break; parts.push(value); count?.(value.length); } return new Blob(parts, { type }); }
/** Three tries: with hundreds of files, one that fails on the way is nothing unusual. */
async function get(name, count) { for (let i = 1; ; i++) { let n = 0; try { return await once(name, v => { n += v; count?.(v); }); } catch (e) { count?.(-n); if (i > 2) throw e; await rest(i * 800); } } }
const open = (blobs) => new Response(new Blob(blobs).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), two = (b, n, k) => { const o = new Uint16Array(n); for (let i = 0; i < n; i++) o[i] = b[k * n + i] | b[(k + 1) * n + i] << 8; return o; };
/** A block's flat pieces: which way each one lies, packed in 15 bytes (six for the direction, one for how large its points are, eight for where it starts), as two times four numbers without their place in the picture; blocks.py in reverse. */
function flat(b, info) {
    const { n, size } = info, x = two(b, n, 0), y = two(b, n, 2), turn = two(b, n, 4), id = b.subarray(6 * n), lo = new Float32Array(new Uint8Array(8 * n).map((_, i) => b[(9 + (i & 7)) * n + (i >> 3)]).buffer), out = new Float32Array(8 * n);
    for (let i = 0; i < n; i++) {
        let p = x[i] / 65535 * 2 - 1, q = y[i] / 65535 * 2 - 1, r = 1 - Math.abs(p) - Math.abs(q); const t = Math.max(-r, 0); p -= p >= 0 ? t : -t; q -= q >= 0 ? t : -t; let l = Math.hypot(p, q, r); p /= l; q /= l; r /= l;
        let a, c, e; if (Math.abs(r) < .7) { l = Math.hypot(p, q); a = -q / l; c = p / l; e = 0; } else { l = Math.hypot(p, r); a = r / l; c = 0; e = -p / l; } const f = q * e - r * c, g = r * a - p * e, h = p * c - q * a, w = turn[i] * 2 * Math.PI / 65536, C = Math.cos(w), S = Math.sin(w), s = size[id[i]], o = i * 8;
        out[o] = (a * C + f * S) / s; out[o + 1] = (c * C + g * S) / s; out[o + 2] = (e * C + h * S) / s; out[o + 3] = lo[i * 2]; out[o + 4] = (f * C - a * S) / s; out[o + 5] = (g * C - c * S) / s; out[o + 6] = (h * C - e * S) / s; out[o + 7] = lo[i * 2 + 1];
    }
    return out;
}
/** Can this computer have it at all? The street takes about a gigabyte and a half on the chip. */
export const fits = T => T.kind === 'webgpu' && !chip.fallback && !/swiftshader|llvmpipe|basic render/i.test(Object.values(chip).join(' ')) && T.d.limits.maxTextureDimension2D >= SIDE && T.d.features.has('texture-compression-bc') && (navigator.deviceMemory ?? 8) >= 8 && !navigator.connection?.saveData;
/** Everything but the pictures. count: bytes as they come; alive: false stops it. */
export async function street(view, count, alive) {
    const kept = new Map(blocks.flatMap(b => [...PICS.map(k => `${b.name}_${LAST}.${k}.avif`), `${b.name}_${LAST}.bin`]).map(n => [n, null])), rough = Promise.all([...kept.keys()].map(async n => kept.set(n, await get(n, count)))), parts = (n, k) => Array.from({ length: k }, (_, i) => get(`${n}.${i}.bin`, count)), all = await Promise.all([Promise.all(parts('near', near.parts)).then(open), Promise.all(parts('far', far.parts)).then(open), get('charts.bin', count).then(b => open([b])), get('charts2.bin', count).then(b => open([b])), ...blocks.map(b => get(`${b.name}.bin`, count).then(b => open([b]))), rough]); all.pop(); if (!alive()) throw new Error('left');
    const [mesh, mesh2, next, next2, ...own] = all, sheen = new Uint8Array(charts), coat = new Uint8Array(charts), W = { kept, total: 0, near, far: { ...far }, box: null, charts, blocks: blocks.map((b, i) => { const u = new Uint8Array(own[i]); sheen.set(u.subarray(7 * b.n, 8 * b.n), b.at); coat.set(u.subarray(8 * b.n, 9 * b.n), b.at); return { ...b, i, raw: u, spots: [], want: LAST, bad: new Set() }; }) };
    W.box = [near.lo, near.lo.map((v, k) => v + near.step[k] * 65535)]; const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    W.data = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = e => no(new Error(e.message || 'worker')); w.postMessage({ mesh, view: { ...view, ...near, lamps: view.lamps.map((l, i) => ({ ...l, dry: i > 241 })) /* the nine at the shop doors light no haze */ }, more: { mesh: mesh2, view: far, charts: { next, next2, sheen, coat, first } } }, [mesh, mesh2, next, next2, sheen.buffer, coat.buffer]); }).finally(() => w.terminate()); W.far.root = W.data.far; if (!alive()) throw new Error('left');
    const at = new Air(W.data, near, null, ROOM, 0), off = new Air(W.data, far, null, ROOM, W.data.far); at.seen = (o, d) => { const t = at.ray(o, d, .02); return t < Infinity ? t : off.ray(o, d, .02); }; W.air = at; return Object.assign(W, WORK);
}
/** A camera that turns all the way round. turn: to the right from east, and up. */
export const free = P => { const all = P.all; return Object.assign(P, {
    look(x, y) { this.turn = [x % (2 * Math.PI), Math.max(-1.45, Math.min(1.45, y))]; },
    all(b) { const u = all.call(this, b), [x, y] = this.turn, c = Math.cos(y), F = [Math.cos(x) * c, -Math.sin(x) * c, Math.sin(y)], R = [-Math.sin(x), -Math.cos(x), 0]; return Object.assign(u, { vF: F, vR: R, vU: [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]] }); },
}); };
export const turned = ([x, y, z]) => [Math.atan2(-y, x), Math.asin(Math.max(-1, Math.min(1, z)))];
const area = (b, l) => (SIDE >> l) * b.tall[l];
const WORK = {
    /** Onto a chip: a pool as large as it gives. */
    async on(T, most = T.d.adapterInfo?.vendor === 'intel' ? 3 : 5) { if (this.pool && this.chip === T && !T.lost()) return this; for (let l = most; ; l--) try { this.pool = await pool(T, this, l); break; } catch (e) { if (l < 3 || T.lost()) throw e; } const { pool: p } = this; for (const b of this.blocks) b.spots = []; Object.assign(this, { layout: p.layout, path: p.path, guide: p.guide, group: p.group, own: { street: this, root: 0, data: this.data, lit: this.data }, chip: T, busy: null }); return this; },
    free() { this.pool?.free(); this.pool = null; },
    /** How sharp each block has to be: a point of its picture no larger than a point of the camera's, as long as there is room. eye: where the camera is; fine: the size of a point of its picture, a metre away. */
    plan(eye, fine, F) {
        const all = this.blocks.map(b => { const d = Math.max(.5, Math.hypot(...eye.map((v, k) => Math.max(b.lo[k] - v, 0, v - b.hi[k])))), sharp = d * fine * 1.25 / (b.mm / 1000); return { b, sharp, l: Math.min(LAST, Math.max(0, Math.floor(Math.log2(sharp)))) }; }), room = this.pool.layers * SIDE * SIDE * .92 - this.blocks.reduce((n, b) => n + area(b, LAST), 0), cost = () => all.reduce((n, { b, l }) => n + (l < LAST ? area(b, l) : 0), 0);
        while (cost() > room) { const q = all.filter(a => a.l < LAST).sort((a, b) => b.sharp / 2 ** b.l - a.sharp / 2 ** a.l)[0]; q.l++; } for (const { b, l, sharp } of all) { if (b.want !== l) b.bad.clear(); b.want = l; b.near = F && [0, 1, 2].reduce((n, k) => n + (F[k] > 0 ? b.hi[k] : b.lo[k]) * F[k] - eye[k] * F[k], 0) < 0 ? 1e4 + sharp : sharp; /* what lies behind the camera comes last */ } this.total = this.left();
    },
    /** What is still to be done, the most urgent first: all blocks at their coarsest, then the nearest. */
    next() { const now = b => b.spots.findIndex(Boolean), raw = this.blocks.filter(b => !b.spots[LAST] && !b.bad.has(LAST)); if (raw.length) return [raw.sort((a, b) => a.near - b.near)[0], LAST]; const b = this.blocks.filter(b => b.spots[LAST] && b.want !== now(b) && !b.bad.has(b.want)).sort((a, b) => (now(b) < b.want) - (now(a) < a.want) || a.near - b.near)[0]; return b && [b, b.want]; },
    /** The coarsest pictures came with the street and stay; the others are fetched, and the browser keeps them. */
    async file(name) { return this.kept.get(name) ?? get(name); },
    /** Every block at its coarsest, so that nothing is ever bare. */
    async rough(alive, tell) { for (const b of this.blocks) { b.want = LAST; b.near = 0; } const n = this.blocks.length; for (let i = 0; alive() && this.left() && i < 2 * n; i++) { await this.step(alive); tell(1 - this.left() / n); } },
    /** One block at one level. -> whether the picture has changed */
    async step(alive) {
        const n = this.next(), { pool: p } = this; if (!n) return false; this.last = n; const [b, l] = n, drop = k => { const s = b.spots[k]; b.spots[k] = undefined; if (s) p.give(s); }; b.flat ??= flat(b.raw, b); b.raw = null; if (b.spots[l]) { await this.set(b, l); for (let k = 0; k < LAST; k++) if (k !== l) drop(k); return true; }
        const pics = Object.fromEntries(await Promise.all(PICS.map(async k => [k, await createImageBitmap(await this.file(`${b.name}_${l}.${k}.avif`), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })]))); try {
            b.place ??= []; b.place[l] ??= await (async () => { const u = new Uint8Array(await open([await this.file(`${b.name}_${l}.bin`)])); return [two(u, b.n, 0), two(u, b.n, 2)]; })(); if (!alive() || p !== this.pool || b.want !== l && l < LAST) return false;
            let s = await p.take(pics); if (!s && b.spots.some((v, k) => v && k < LAST)) { await this.set(b, LAST); for (let k = 0; k < LAST; k++) drop(k); s = await p.take(pics); } if (p !== this.pool) return false; if (!s) { b.bad.add(l); if (l + 1 < LAST) b.want = l + 1; return true; }
            b.spots[l] = s; if (l < LAST || !b.spots.some((v, k) => v && k < LAST)) await this.set(b, l); if (l < LAST) for (let k = 0; k < LAST; k++) if (k !== l) drop(k); return true;
        } finally { Object.values(pics).forEach(x => x.close()); }
    },
    /** From now on the triangles of a block read their pictures there. */
    async set(b, l) { const s = b.spots[l], [x, y] = b.place[l], F = b.flat.slice(), k = 2 ** l; for (let i = 0, o = 0; i < b.n; i++, o += 8) { for (let j = 0; j < 7; j++) if (j !== 3) F[o + j] /= k; F[o + 3] = x[i] + 2 - F[o + 3] / k + s.x + s.l * SIDE; F[o + 7] = y[i] + 2 - F[o + 7] / k + s.y; } this.pool.frames(b.at, F); b.now = l; },
    /** How many blocks still wait, and what is where. */
    left() { return this.blocks.filter(b => b.spots[LAST] ? b.want !== b.spots.findIndex(Boolean) && !b.bad.has(b.want) : !b.bad.has(LAST)).length; },
    /** Keep at it until the camera leaves. eye(): [where it is, how fine, which way it looks]; changed(): a block has changed. */
    async tend(eye, changed, alive, wait) { let was = ''; for (; alive();) { if (!this.pool || wait() || this.chip.lost()) { await rest(100); continue; } const [e, f, F] = eye(), key = `${e.map(v => Math.round(v * 2))} ${Math.round(Math.log2(f) * 4)} ${F.map(v => Math.round(v * 1.5))}`; if (key !== was) { was = key; this.plan(e, f, F); } try { if (await this.step(alive)) changed(); else await rest(120); } catch (x) { if (alive()) { console.warn(x); this.last[0].bad.add(this.last[1]); await rest(1000); } } } },
};
