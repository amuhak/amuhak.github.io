// A picture of any size, made in tiles while the page stays usable. What is known of it rests in the page's memory, so it can be stopped or saved at any time and outlives the graphics chip.
const TILE = 1024;
export class Shoot {
    /** L: the page's own state; full: [width, height]; news: called when something can be said */
    constructor(L, full, news) {
        const [W, H] = full, nx = Math.ceil(W / TILE), ny = Math.ceil(H / TILE), cut = (n, i, of) => Math.round(n * i / of), mid = t => Math.hypot(t.x + t.w / 2 - W / 2, t.y + t.h / 2 - H / 2); Object.assign(this, { L, full, news, pend: 0, tiles: [], on: true, ms: 0 });
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = cut(W, i, nx), y = cut(H, j, ny); this.tiles.push({ i, j, x, y, w: cut(W, i + 1, nx) - x, h: cut(H, j + 1, ny) - y, n: 0, px: null }); } this.nx = nx; this.ny = ny; this.order = [...this.tiles].sort((a, b) => mid(a) - mid(b));
    }
    /** Passes that every part of it has; and how far the next round of all tiles is. */
    get n() { return Math.min(...this.tiles.map(t => t.n)); }
    get part() { const { tiles, now, O } = this, n = this.n, to = n + turn(n), s = now ? (O.n - now.n + O.row / O.h) / (now.to - now.n) : 0; return Math.min(1, (tiles.filter(t => t.n >= to).length + s) / tiles.length); }
    /** Work with this camera from now on: at the start, and again after a chip was lost. */
    async use(P) { this.O?.shut(); this.O = null; this.now = null; this.pend = 0; this.P = P; const t = this.tiles; this.O = await P.tiles(this.full, [Math.max(...t.map(t => t.w)), Math.max(...t.map(t => t.h))]); this.draw(); }
    /** All of it on the screen again, after the window has changed; one quick pass where there is nothing yet. */
    draw() { const { P, O } = this; if (!O) return; P.reset(); P.add(P.h); for (const t of this.tiles) if (t.px) O.recall(t); this.now = null; this.L.dirty = true; }
    /** One frame's share of work: ms is what the chip may spend on it. */
    step(ms) {
        const { L, O, P } = this, now = performance.now(), q = L.sent ??= []; if (!O) return; while (q.length && P.done(q[0][0], now - q[0][1] > 4000)) q.shift(); L.idle = !q.length; if (P.n !== 1) this.draw(); if (q.length > 5 || !this.on || this.busy || this.n >= 4096) return; let some = false; this.ms += Math.min(100, now - (this.at ?? now)); this.at = now;
        for (let left = Math.max(P.step, ms / L.cost); left >= 1;) { const t = this.now ??= this.next(); if (!t) break; const n = Math.max(1, Math.min(Math.round(left * P.w / t.w / P.step) * P.step, (t.to - O.n) * t.h - O.row)); O.add(n); left -= Math.max(1, n * t.w / P.w); some = true; if (O.n >= t.to) this.shut(t); } if (some) q.push([P.mark(), now]);
    }
    /** The tile that has the fewest passes, from the middle outwards. */
    next() { let t = null; for (const q of this.order) if (!q.out && (!t || q.n < t.n)) t = q; if (!t) return null; t.to = t.n + turn(t.n); this.O.open(t); return t; }
    shut(t) { const { O } = this, to = t.to; this.now = null; t.out = true; this.pend++; O.close().then(px => { if (O !== this.O) return; t.px = px; t.n = to; this.news(); }, () => {}).finally(() => { t.out = false; if (O === this.O) this.pend--; }); this.L.dirty = true; }
    /** The file, from what every tile has by now. say: how much of it is done, 0 to 1. */
    async file(say) {
        const { P, O, tiles, nx, ny, full: [W] } = this, rest = ms => new Promise(q => setTimeout(q, ms)); while (this.n < 1 && this.O === O) await rest(50); this.busy = true; const w = new Worker(new URL('./png.js', import.meta.url), { type: 'module' });
        try {
            const heard = []; let hear = null; w.onmessage = ({ data }) => { heard.push(data); hear?.(); }; w.onerror = e => { heard.push({ error: e.message || 'worker' }); hear?.(); }; const answer = async () => { while (!heard.length) await new Promise(q => { hear = q; }); const a = heard.shift(); if (a.error) throw new Error(a.error); return a; };
            while (this.pend && this.O === O) await rest(10); P.show(0); w.postMessage({ size: this.full });
            for (let j = ny - 1; j >= 0; j--) { const h = tiles[j * nx].h, a = new Uint8Array(W * h * 4); for (let i = 0; i < nx; i++) { const t = tiles[j * nx + i], px = await O.develop(t); for (let y = 0; y < h; y++) a.set(px.subarray(y * t.w * 4, (y + 1) * t.w * 4), (y * W + t.x) * 4); say(((ny - 1 - j) * nx + i + 1) / nx / ny); } w.postMessage({ rows: a }, [a.buffer]); await answer(); }
            w.postMessage({}); return new Blob((await answer()).parts, { type: 'image/png' });
        } finally { w.terminate(); this.busy = false; this.now = null; this.L.dirty = true; }
    }
    free() { this.O?.shut(); this.O = null; this.tiles.forEach(t => { t.px = null; }); }
}
/** How many passes a tile gets at a time: few at first, so that all of the picture is there soon. */
const turn = n => Math.max(1, Math.min(16, n));
