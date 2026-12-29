import { test, expect } from '@playwright/test';
// Kasumi Optics sizes its work to the graphics chip: the picture must keep growing, start afresh when the lens moves, and the counter must be what was really traced.
for (const clock of [true, false]) test(`the ground glass fills up and starts again when the lens moves${clock ? '' : ', without a clock on the chip'}`, async ({ page }) => {
    test.setTimeout(150_000); if (!clock) await page.addInitScript(() => { const o = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return /timer/.test(n) ? null : o.call(this, n); }; });
    const state = () => page.evaluate(() => window.room.shop.state()); await page.goto('/#raytracing'); await page.waitForFunction(() => window.room?.k === 'raytracing' && window.room.shop.state().n > 12 && window.room.shop.state().rate > 0, null, { timeout: 90_000 });
    const [n, ms, s] = await page.evaluate(async () => { const q = () => window.room.shop.state(), a = q(), t = performance.now(); let b, sum = 0, k = 0; do { await new Promise(r => setTimeout(r, 500)); b = q(); sum += b.rate; k++; } while (performance.now() - t < 3000 || b.n - a.n < 4 && performance.now() - t < 40_000); return [b.n - a.n, performance.now() - t, { ...b, rate: sum / k }]; });
    expect(n, 'passes added').toBeGreaterThan(0); if (s.k === 1 && n > 20) expect(s.rate / (n * s.w * s.h / ms * 1000), 'counter against passes').toBeGreaterThan(.4);
    const before = (await state()).n; await page.keyboard.press('ArrowRight'); await page.waitForFunction(b => window.room.shop.state().n < b, before, { timeout: 20_000 }); const low = (await state()).n; await page.waitForFunction(b => window.room.shop.state().n > b, low, { timeout: 30_000 });
});
