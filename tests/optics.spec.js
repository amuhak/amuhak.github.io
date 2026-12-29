import { test, expect } from '@playwright/test';
// Kasumi Optics sizes its work to the graphics chip: the picture must keep growing, start afresh when the lens moves, and the counter must be what was really traced.
for (const clock of [true, false]) test(`the ground glass fills up and starts again when the lens moves${clock ? '' : ', no clock on the chip'}`, async ({ page }) => {
    test.setTimeout(150_000); if (!clock) await page.addInitScript(() => { const o = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return /timer/.test(n) ? null : o.call(this, n); }; });
    const state = () => page.evaluate(() => window.room.shop.state()); await page.goto('/#raytracing'); await page.waitForFunction(() => window.room?.k === 'raytracing' && window.room.shop.state().n > 12 && window.room.shop.state().rate > 0, null, { timeout: 90_000 });
    const [n, ms, s] = await page.evaluate(async () => { const q = () => window.room.shop.state(); let a = q(), t = performance.now(), b, sum = 0, k = 0; do { await new Promise(r => setTimeout(r, 500)); b = q(); if (b.w !== a.w) { a = b; t = performance.now(); sum = k = 0; continue; } sum += b.rate; k++; } while (performance.now() - t < 3000 || !k || b.n - a.n < 4 && performance.now() - t < 40_000); return [b.n - a.n, performance.now() - t, { ...b, rate: sum / k }]; });
    expect(n, 'passes added').toBeGreaterThan(0); if (s.k === 1 && n > 20) expect(s.rate / (n * s.w * s.h / ms * 1000), 'counter against passes').toBeGreaterThan(.4);
    const before = (await state()).n; await page.keyboard.press('ArrowRight'); await page.waitForFunction(b => window.room.shop.state().n < b, before, { timeout: 20_000 }); const low = (await state()).n; await page.waitForFunction(b => window.room.shop.state().n > b, low, { timeout: 30_000 });
});
for (const clock of [true, false]) test(`the glass follows the lens in every frame of a drag${clock ? '' : ', no clock on the chip'}`, async ({ page }) => {
    test.setTimeout(150_000); if (!clock) await page.addInitScript(() => { const o = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return /timer/.test(n) ? null : o.call(this, n); }; });
    await page.goto('/#raytracing'); await page.waitForFunction(() => window.room?.k === 'raytracing' && window.room.shop.state().n > 12, null, { timeout: 90_000 }); await page.waitForTimeout(4000);
    const [frames, drawn] = await page.evaluate(async () => {
        const { shop } = window.room, { tick } = shop; let frames = 0, drawn = 0, at = null; for (let v = .02; v < 1 && !at; v += .04) for (let u = .02; u < 1 && !at; u += .04) if (shop.cursor('glass', u, v) === 'grab') at = [u, v]; shop.pointer('glass', 'down', ...at);
        await new Promise(done => { shop.tick = (...a) => { const r = tick.apply(shop, a); if (frames) drawn += r.includes('glass'); if (frames++ === 40) { shop.tick = tick; done(); } shop.pointer('glass', 'move', at[0] + frames * .003, at[1]); return r; }; }); shop.pointer('glass', 'up', ...at); return [frames - 1, drawn];
    });
    expect(drawn / frames, 'frames of the drag that showed the glass anew').toBeGreaterThan(.6);
});
for (const clock of [true, false]) test(`the glass goes dark, and says so once, when the chip gives it up${clock ? '' : ' while it is being timed'}`, async ({ page }) => {
    test.setTimeout(150_000); const bad = []; page.on('pageerror', e => bad.push(e.message)); if (!clock) await page.addInitScript(() => { const o = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return /timer/.test(n) ? null : o.call(this, n); }; });
    await page.goto('/#raytracing'); await page.waitForFunction(c => window.room?.k === 'raytracing' && window.room.shop.state().n > (c ? 12 : 0), clock, { timeout: 90_000 });
    await page.evaluate(() => { const { shop } = window.room, { tick } = shop; window.drawn = []; window.frames = 0; shop.tick = (...a) => { const r = tick.apply(shop, a); window.frames++; if (window.lost) window.drawn.push(...r); return r; }; const c = shop.canvas.glass; c.addEventListener('webglcontextlost', () => { window.lost = true; window.frames = 0; }); c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
    await expect(page.locator('#said')).toHaveText('The graphics chip stopped, and the glass is dark.'); await page.waitForFunction(() => window.frames > 20, null, { timeout: 30_000 }); for (const k of ['ArrowRight', '1']) await page.keyboard.press(k); await page.waitForTimeout(1000);
    expect(await page.evaluate(() => { const { glass } = window.room.shop.canvas, c = new OffscreenCanvas(64, 64).getContext('2d'); c.drawImage(glass, 0, 0, 64, 64); return [window.drawn, window.room.shop.state(), c.getImageData(0, 0, 64, 64).data.some((v, i) => i % 4 < 3 && v)]; })).toEqual([['glass', 'counter'], null, false]); expect(bad).toEqual([]);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.body.classList.contains('inside'), null, { timeout: 40_000 });
});
