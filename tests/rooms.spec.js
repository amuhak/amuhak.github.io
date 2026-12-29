import { test, expect } from '@playwright/test';
// A room on a device that cannot keep up draws its surroundings smaller. What must not change: the picture at full size, brightness, words, and where things can be clicked.
const SHOPS = ['arcade', 'workshop', 'station', 'jobs', 'school', 'post', 'raytracing', 'onebrc'], PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true };
const open = async (page, k) => { await page.goto(`/#${k}`); await page.waitForFunction(k => window.room?.k === k, k, { timeout: 80_000 }); };
/** Stops the page and gives it `shot(size)`: the room at that size, always at the same moment, in numbers. `canvases` puts a drawing of ours on every surface. */
const stop = page => page.evaluate(() => {
    const r = window.held = window.room, { gl } = r.s; window.requestAnimationFrame = () => 0; r.shop.tick = () => []; delete r.shop.spare; r.hold(1e12); r.sway = [.004, -.002]; r.fade = r.goal = 1; r.pace(0);
    window.shot = k => { r.s.pace.fixed = k; r.dirty = true; for (let i = 0; i < 4; i++) { r.frame(12.34, .016); while (r.part !== k && k < 1 && !r.able()) { /* its programs are still being made */ } } const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, p = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p); return { w, h, p, at: (x, y) => { const i = ((h - 1 - Math.round(y)) * w + Math.round(x)) * 4; return p[i] + p[i + 1] + p[i + 2]; } }; };
    window.canvases = draw => { for (const q of r.surf) { const c = r.shop.canvas[q.k], d = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }); draw(d.getContext('2d'), c.width, c.height, q); gl.bindTexture(gl.TEXTURE_2D, q.tex.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D); } r.dirty = true; };
});

test.describe('on a phone', () => {
    test.use(PHONE);
    for (const k of SHOPS) test(`${k}: smaller, it is as bright, its words are as sharp, clicks land where things are seen, and full size comes back as it was`, async ({ page }) => {
        test.setTimeout(150_000); await open(page, k); await stop(page);
        const m = await page.evaluate(() => {
            const mean = s => { let n = 0; for (let i = 0; i < s.p.length; i += 4) n += s.p[i] + s.p[i + 1] + s.p[i + 2]; return n / s.p.length * 4 / 3; }, spots = [], area = q => { const m = window.held.map, X = q.q.map(p => (p[0] - m[2]) / m[0]), Y = q.q.map(p => (p[1] - m[3]) / m[1]); return (Math.max(...X) - Math.min(...X)) * (Math.max(...Y) - Math.min(...Y)); }, read = window.held.surf.filter(q => !q.light && area(q) > .015); window.canvases((g, W, H, q) => { g.fillStyle = q.kind === 2 ? '#fff' : '#000'; g.fillRect(0, 0, W, H); g.fillStyle = q.kind === 2 ? '#000' : '#fff'; g.font = `${Math.round(H / 9)}px sans-serif`; for (let i = 1; i < 9; i++) g.fillText('Meet me under the big lantern 0123456789', W * .04, i * H / 8.6); });
            // how much neighbours differ along a line: what is left of it says how sharp the words are
            const edges = s => read.map(q => { const m = window.held.map, X = q.q.map(p => (p[0] - m[2]) / m[0] * s.w), Y = q.q.map(p => (p[1] - m[3]) / m[1] * s.h), x0 = Math.max(X[0], X[3]) + 12, x1 = Math.min(X[1], X[2]) - 12, y0 = Math.max(Y[0], Y[1]) + 12, y1 = Math.min(Y[2], Y[3]) - 12; let n = 0; for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1 - 1; x++) n += Math.abs(s.at(x + 1, y) - s.at(x, y)); return n; });
            const a = window.shot(1), b = window.shot(.5), size = [window.held.target.w, window.held.soft.w], c = window.shot(1); let same = 0; for (let i = 0; i < a.p.length; i++) if (a.p[i] !== c.p[i]) same++; const [ea, eb] = [edges(a), edges(b)];
            // a dot on each surface, looked for where the room says it is
            for (const q of read) for (const [u, v] of [[.5, .5], [.2, .3], [.8, .7]]) {
                let R; window.canvases((g, W, H, o) => { R = [W, H]; const paper = o.kind === 2; g.fillStyle = paper ? '#fff' : '#000'; g.fillRect(0, 0, W, H); if (o === q) { g.fillStyle = paper ? '#000' : '#fff'; const d = Math.min(W, H) * .16; g.fillRect(u * W - d / 2, v * H - d / 2, d, d); } }); const s = window.shot(.5); let x0 = 0, y0 = 0, best = 9;
                for (let y = 0; y < 1; y += .004) for (let x = 0; x < 1; x += .004) { const p = window.held.at(x, y); if (p?.[0] !== q.k) continue; const e = Math.hypot(p[1] - u, p[2] - v); if (e < best) { best = e; x0 = x; y0 = y; } }
                const here = s.at(x0 * s.w, y0 * s.h); window.canvases((g, W, H, o) => { g.fillStyle = o.kind === 2 ? '#fff' : '#000'; g.fillRect(0, 0, W, H); }); const none = window.shot(.5).at(x0 * s.w, y0 * s.h); spots.push([q.k, best, Math.abs(here - none)]);
            }
            return { size, full: [window.held.full[0], window.street.w], same, bright: mean(b) - mean(a), sharp: ea.map((e, i) => eb[i] / e), spots, error: window.street.gl.getError() };
        });
        expect(m.size).toEqual(m.full.map(w => Math.round(w / 2))); expect(m.same, 'numbers that differ once it is back at full size').toBe(0); expect(Math.abs(m.bright), 'brightness, of 255').toBeLessThan(.7); for (const s of m.sharp) expect(s, 'sharpness of the words').toBeGreaterThan(.95); for (const [q, , d] of m.spots) expect(d, `the dot on ${q}`).toBeGreaterThan(24); expect(m.error).toBe(0);
    });
    test('the lens shop holds its rays back while the room looks for its size', async ({ page }) => {
        test.setTimeout(120_000); await page.addInitScript(() => { const o = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return /timer/.test(n) ? null : o.call(this, n); }; }); await open(page, 'raytracing'); await page.waitForFunction(() => window.room.shop.state()?.n > 2, null, { timeout: 60_000 });
        await page.evaluate(() => { const p = window.street.pace; p.step = () => true; Object.defineProperty(p, 'state', { value: 'late', writable: true }); }); await page.waitForFunction(() => !window.room.shop.spare(), null, { timeout: 60_000 });      // what is on its way is let through
        const n = await page.evaluate(() => window.room.shop.state().n); await page.waitForTimeout(2500); expect(await page.evaluate(() => [window.room.shop.state().n, window.room.shop.spare()])).toEqual([n, false]);
        await page.evaluate(() => { window.street.pace.state = 'fine'; }); await page.waitForFunction(n => window.room.shop.state().n > n, n, { timeout: 60_000 });
    });
});

test('the pace of a room: made-up devices on a made-up clock', async ({ page }) => {
    test.setTimeout(120_000); await open(page, 'jobs');
    const run = o => page.evaluate(({ hz = 60, secs = 40, base = 0, room = 0, hiccup = 0, hot = null, busy = false, least = .5 }) => {      // base: ms a frame that no smaller room saves; room: ms at full size
        const p = new window.street.pace.constructor(), beat = 1000 / hz, seen = [], late = []; let t = 0, n = 0, out = 0; p.enter(); while (t < secs * 1000) { const go = p.step(t, least, busy), k = p.k, x = hot && t > hot[0] * 1000 && t < hot[1] * 1000 ? hot[2] : 1; if (!go) out++; if (seen.at(-1) !== k) seen.push(k); let c = go ? (base + room * k * k) * x : 0; if (hiccup && ++n % hiccup === 0) c += 150; const d = Math.max(c, beat); if (t > 5000) late.push(d); t += d; }
        late.sort((a, b) => a - b); return { k: p.k, seen, out, ms: late[late.length >> 1], p90: late[Math.floor(late.length * .9)] };
    }, o);
    for (const [name, o] of Object.entries({ 'a quick phone': { room: 12 }, 'with hiccups': { room: 12, hiccup: 45 }, 'a quick 120 Hz screen': { room: 6, hz: 120 }, 'a 120 Hz screen that shows 65 a second': { room: 15, hz: 120 } })) expect(await run(o), name).toMatchObject({ seen: [1], out: 0 });
    expect(await run({ room: 20, hz: 30 }), 'saving power: 30 a second is all the screen shows').toMatchObject({ seen: [1], out: 6 });
    const slow = await run({ base: 6, room: 44 }); expect(slow.k).toBeLessThan(1); expect(slow.ms).toBeLessThan(18); expect(slow.p90).toBeLessThan(20); expect(slow.out).toBeLessThan(13); expect(slow.seen.length, 'few changes of size').toBeLessThan(9);
    const more = await run({ base: 6, room: 44, hiccup: 100 }); expect(more.ms).toBeLessThan(18); const warm = await run({ room: 14, hot: [8, 20, 3], secs: 140 }); expect(Math.min(...warm.seen)).toBeLessThan(.75); expect(warm.k, 'cool again').toBe(1);
    const cpu = await run({ base: 40, room: 1, secs: 14 }); expect(cpu.seen, 'smaller did not help: back to full size').toEqual([1, .8, .68, .58, .5, 1]); expect((await run({ base: 6, room: 44, busy: true })).seen, 'the shop gives way first').toEqual([1]); expect(Math.min(...(await run({ base: 6, room: 80, least: .68 })).seen)).toBe(.68);
});
