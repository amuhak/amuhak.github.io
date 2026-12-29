// A street in blocks, each with textures of its own in several levels: what is near comes sharp, and only that much is held as fits. In memory it is one long list of boxes and one of triangles; every block's share is moved to its place there, and a small tree above them points at those that count now, so a tracer walks it like any other tree.
const TOP = 512, BOXES = 512, TRIS = 2048;      // room is given out in whole rows of WebGL's pictures: that many boxes, that many triangles
/** Room for things of one kind, in pieces: the first gap that is long enough. */
class Room {
    constructor(n) { this.full = new Uint8Array(n); }
    take(n) { for (let i = 0, free = 0; i < this.full.length; i++) { free = this.full[i] ? 0 : free + 1; if (free === n) { this.full.fill(1, i - n + 1, i + 1); return i - n + 1; } } return -1; }
    give(at, n) { this.full.fill(0, at, at + n); }
}
export class Blocks {
    /** url: the list of blocks; room: how many triangles, pages and glowing pages may be there at once */
    constructor(url, { tris, pages, glows }) { const t = Math.ceil(tris / TRIS), n = Math.ceil(tris / 2 / BOXES) + 1; Object.assign(this, { url, pages, glows, tris: new Float32Array(t * TRIS * 12), nodes: new Float32Array(n * BOXES * 16), here: new Map(), room: { tris: new Room(t), nodes: new Room(n), pages: new Room(pages), glows: new Room(glows) }, root: 0, glass: -1, version: 0, jobs: new Map(), fails: new Map(), n: 0, sink: null }); this.room.nodes.take(TOP / BOXES); }
    ask(o, move = []) { this.w ??= Object.assign(new Worker(new URL('./blocks-worker.js', import.meta.url), { type: 'module' }), { onmessage: ({ data: { id, o, error } }) => { const [ok, no] = this.jobs.get(id); this.jobs.delete(id); if (error) no(new Error(error)); else ok(o); }, onerror: e => { for (const [, no] of this.jobs.values()) no(new Error(e.message || 'worker')); this.jobs.clear(); } }); const id = ++this.n; return new Promise((ok, no) => { this.jobs.set(id, [ok, no]); this.w.postMessage({ ...o, id }, move); }); }
    async get(name, as = 'arrayBuffer') { const r = await fetch(new URL(name, this.url)); if (!r.ok || /html/.test(r.headers.get('content-type'))) throw new Error(`${r.status} ${name}`); return r[as](); }
    /** Light and the plainest level of everything come first, so the street is whole from the start. */
    async open() {
        this.list = await this.get(this.url, 'json'); const { air, lamps } = this.list, [glow, free] = await Promise.all([this.get('lamps.bin'), this.get('air.bin', 'blob')]); this.glow = glow; this.lit = [await this.ask({ file: glow, lamps, dark: false }), null]; this.free = new Uint8Array(await new Response(free.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); this.box = [air.lo.map(v => v + .3), air.lo.map((v, i) => v + air.cells[i] * air.cell - .3)];
        for (let b = 0; b < this.list.blocks.length; b++) if (!await this.load(b, this.list.blocks[b].levels.length - 1)) throw new Error('The street does not fit.'); this.top();
    }
    /** May the camera be here? */
    may(p) { const { lo, cells, cell } = this.list.air, [x, y, z] = p.map((v, i) => Math.floor((v - lo[i]) / cell)); if (x < 0 || y < 0 || z < 0 || x >= cells[0] || y >= cells[1] || z >= cells[2]) return false; const i = (z * cells[1] + y) * cells[0] + x; return !!(this.free[i >> 3] >> (i & 7) & 1); }
    cost(b, l) { const Q = this.list.blocks[b].levels[l], t = Q.tris + Q.charts; return { tris: Math.ceil(t / TRIS), nodes: Math.ceil(t / 2 / BOXES), pages: Q.pages, glows: Q.glow.length }; }
    /** The level each block should have: the plainest whose texels are no larger than a point of the picture there, or the next one that still fits; the nearest choose first. fine: the angle of one point. */
    plan(eye, fine) {
        const { room, list: { blocks } } = this, left = Object.fromEntries(Object.entries(room).map(([k, r]) => [k, r.full.length])), pay = c => { for (const k in left) left[k] -= c[k]; }, now = performance.now(), last = b => blocks[b].levels.length - 1; left.nodes -= TOP / BOXES; blocks.forEach((_, b) => pay(this.cost(b, last(b))));
        return this.wish = blocks.map((q, b) => ({ b, d: Math.hypot(...eye.map((v, k) => Math.max(q.lo[k] - v, 0, v - q.hi[k]))) })).sort((p, q) => p.d - q.d).map(({ b, d }) => { let l = last(b); while (l && blocks[b].levels[l].texel > Math.max(d, .5) * fine) l--; for (; l < last(b); l++) { const c = this.cost(b, l); if (Object.keys(left).every(k => c[k] <= left[k]) && !(now - this.fails.get(`${b}.${l}`) < 20000)) { pay(c); break; } } return { b, l }; });
    }
    has(b, l) { return this.here.get(`${b}.${l}`); }
    /** One more block as it should be, if anything is missing; what did not come or fit is tried again after a while. -> true when the street has changed */
    async step(eye, fine) {
        if (this.busy) return false; this.busy = true; const v = this.version;
        try { const next = this.plan(eye, fine).find(({ b, l }) => !this.has(b, l)); if (next) { const { b, l } = next; let ok = false; try { ok = await this.load(b, l); } catch (e) { console.warn(e); } if (!ok) { this.fails.set(`${b}.${l}`, performance.now()); this.version++; } } this.top(); return v !== this.version; } finally { this.busy = false; }
    }
    /** All that is missing, before a large picture is made. */
    async settle(eye, fine) { let any = false; for (let i = 0; i < 99; i++) { while (this.busy) await new Promise(q => setTimeout(q, 30)); if (!await this.step(eye, fine)) break; any = true; } return any; }
    async load(b, l) {
        const Q = this.list.blocks[b].levels[l], need = this.cost(b, l); if (!this.make(need)) return false;
        const [file, ...pics] = await Promise.all([this.get(`${Q.file}.bin`), ...Array.from({ length: Q.pages }, (_, p) => ['a', 'b', 'c', ...Q.glow.includes(p) ? ['d'] : []].map(k => this.get(`${Q.file}.${p}.${k}.avif`, 'blob').then(f => ({ p, k, f })))).flat()]), o = await this.ask({ file, part: Q }, [file]); need.nodes = Math.ceil(o.nodes.length / 16 / BOXES);
        if (!this.make(need)) return false; const { room } = this, at = { tris: room.tris.take(need.tris), nodes: room.nodes.take(need.nodes), pages: [], glows: [] }; for (let i = 0; i < need.pages; i++) at.pages.push(room.pages.take(1)); for (let i = 0; i < need.glows; i++) at.glows.push(room.glows.take(1));
        const T = at.tris * TRIS, N = at.nodes * BOXES, { nodes: n, tris: t } = o; for (let i = 3; i < n.length; i += 16) for (const k of [i, i + 4]) n[k] += n[k] < 0 ? -T * 8 : N; for (let i = 0; i < Q.tris; i++) t[i * 12 + 3] -= T + Q.tris; for (let c = Q.tris * 12; c < t.length; c += 12) { t[c + 8] = at.pages[t[c + 8]]; if (t[c + 9] >= 0) t[c + 9] = at.glows[t[c + 9]]; }
        const me = { b, l, at, need, root: o.root + N, glass: o.glass < 0 ? -1 : o.glass + N, deep: o.deep, pics: pics.map(q => ({ k: q.k, f: q.f, at: q.k === 'd' ? at.glows[Q.glow.indexOf(q.p)] : at.pages[q.p] })) }; this.nodes.set(n, N * 16); this.tris.set(t, T * 12); this.here.set(`${b}.${l}`, me); await this.send(me); return true;
    }
    /** Is there room, or can some be made? What the plan does without goes, never the plainest level. */
    make(need) {
        const enough = () => Object.entries(this.room).every(([k, { full }]) => { let free = 0; return k === 'tris' || k === 'nodes' ? full.some(v => (free = v ? 0 : free + 1) >= need[k]) : full.reduce((s, v) => s + !v, 0) >= need[k]; }), go = [...this.here.values()].filter(q => q.l < this.list.blocks[q.b].levels.length - 1 && !this.wish?.some(w => w.b === q.b && w.l === q.l)); while (!enough()) { if (!go.length) return false; this.drop(go.shift()); } return true;
    }
    drop({ b, l, at, need }) { const { room } = this; this.here.delete(`${b}.${l}`); this.top(); room.tris.give(at.tris, need.tris); room.nodes.give(at.nodes, need.nodes); at.pages.forEach(p => room.pages.give(p, 1)); at.glows.forEach(p => room.glows.give(p, 1)); }
    /** The tree above the blocks: the sharpest level there is of each. -> has anything changed? */
    top() {
        const show = this.list.blocks.map((_, b) => [...this.here.values()].filter(q => q.b === b).sort((p, q) => p.l - q.l)[0]).filter(Boolean), key = show.map(q => `${q.b}.${q.l}@${q.at.tris}`).join(); if (key === this.shown) return false; this.shown = key; const N = this.nodes, box = r => { const o = r * 16; return [0, 1, 2].map(k => Math.min(N[o + k], N[o + 8 + k])).concat([0, 1, 2].map(k => Math.max(N[o + 4 + k], N[o + 12 + k]))); }; let n = 0;
        const over = a => { if (a.length < 2) return a[0] ?? { r: -1 }; const w = [0, 1, 2].map(k => { const c = a.map(q => q.m[k] + q.m[k + 3]); return Math.max(...c) - Math.min(...c); }), k = w.indexOf(Math.max(...w)), s = [...a].sort((p, q) => p.m[k] + p.m[k + 3] - q.m[k] - q.m[k + 3]), i = n++, x = over(s.slice(0, s.length >> 1)), y = over(s.slice(s.length >> 1)); N.set([...x.m.slice(0, 3), x.r, ...x.m.slice(3), y.r, ...y.m.slice(0, 3), 0, ...y.m.slice(3), 0], i * 16); return { r: i, m: box(i) }; };
        this.root = over(show.map(q => ({ r: q.root, m: box(q.root) }))).r; this.glass = over(show.filter(q => q.glass >= 0).map(q => ({ r: q.glass, m: box(q.glass) }))).r; this.sink?.nodes(0, N.subarray(0, TOP * 16)); this.version++; return true;
    }
    async send({ at, need, pics }) { const { sink } = this; if (!sink) return; sink.nodes(at.nodes * BOXES, this.nodes.subarray(at.nodes * BOXES * 16, (at.nodes + need.nodes) * BOXES * 16)); sink.tris(at.tris * TRIS, this.tris.subarray(at.tris * TRIS * 12, (at.tris + need.tris) * TRIS * 12)); for (const { k, f, at } of pics) { const b = await createImageBitmap(f, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); if (this.sink === sink) sink.page(k, at, b); b.close(); } }
    /** Everything to this tracer: the first one, or another after a chip was lost. */
    async give(sink) { this.sink = sink; sink.nodes(0, this.nodes); for (const q of this.here.values()) await this.send(q); }
    async signs(on) { this.lit[on ? 0 : 1] ??= await this.ask({ file: this.glow, lamps: this.list.lamps, dark: !on }); return this.lit[on ? 0 : 1]; }
    shut() { this.w?.terminate(); this.sink?.free(); this.sink = null; }
}
