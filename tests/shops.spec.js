import { test, expect } from '@playwright/test';
// What the shops do when something goes wrong around them, and what a turned phone carries over to the other board.
const errors = []; test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', e => errors.push(e.message)); });
const live = async (page, path = '/') => { await page.goto(path); await page.waitForFunction(() => window.marks?.all, null, { timeout: 60_000 }); }, inside = (page, k) => page.waitForFunction(k => window.room?.k === k, k, { timeout: 60_000 });
const keep = page => page.evaluate(() => window.room.shop.keep()), hide = (page, on) => page.evaluate(on => { Object.defineProperty(document, 'hidden', { get: () => on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
/** The window takes the other shape, and the shop is there again with its other board. */
const turn = async (page, width, height) => { await page.evaluate(() => { window.old = window.room; }); await page.setViewportSize({ width, height }); await page.waitForFunction(() => window.room !== window.old && window.room.shop !== window.old.shop, null, { timeout: 60_000 }); };

for (const k of ['arcade', 'onebrc', 'post', 'jobs', 'school']) test(`${k}: when its worker does not load, the projects page takes over`, async ({ page }) => {
    await live(page); await page.evaluate(k => { const W = Worker; window.Worker = class extends W { constructor(u, o) { super('/gone.js', o); } }; location.hash = k; }, k); await expect(page).toHaveURL(new RegExp(`projects\\.html#${k}$`), { timeout: 30_000 });
});
test('arcade: when the word list does not load, the projects page takes over', async ({ page }) => {
    await live(page); await page.context().route(/words\.[0-9a-f]+\.bin/, r => r.fulfill({ status: 404, body: '' })); await page.evaluate(() => { location.hash = 'arcade'; }); await expect(page).toHaveURL(/projects\.html#arcade$/, { timeout: 30_000 });
});

test('the counting house: a count during which the page was hidden is dropped, and the next one counts', async ({ page }) => {
    test.setTimeout(120_000); await live(page, '/#onebrc'); await inside(page, 'onebrc'); const said = page.locator('#said'), go = page.locator('.onebrc-controls button'); await expect(go).toBeEnabled({ timeout: 30_000 }); await page.keyboard.press('c'); await expect(said).toHaveText('Counting a billion rows.');
    await page.waitForTimeout(1000); await hide(page, true); await expect(said).toHaveText(/count was dropped/); await hide(page, false); await expect(go).toBeEnabled(); expect(await keep(page)).toMatchObject({ state: 'idle', total: 0, last: null, runs: 0 }); await page.waitForTimeout(500);
    await page.keyboard.press('c'); await expect(said).toHaveText('Counting a billion rows.'); await expect(said).toHaveText(/Main\.java took 5\.9/, { timeout: 60_000 }); expect((await keep(page)).runs).toBe(1); await hide(page, true); expect((await keep(page)).state).toBe('done');
});
test('the counting house: a turned phone goes on counting, and keeps its receipt', async ({ page }) => {
    test.setTimeout(150_000); await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 })); await page.setViewportSize({ width: 400, height: 800 }); await live(page, '/#onebrc'); await inside(page, 'onebrc'); const said = page.locator('#said'), go = page.locator('.onebrc-controls button'); await expect(go).toBeEnabled({ timeout: 30_000 }); await page.keyboard.press('c'); await expect(said).toHaveText('Counting a billion rows.');
    const a = await keep(page); await turn(page, 960, 540); const b = await keep(page); expect([b.state, b.start]).toEqual(['run', a.start]); await expect(go).toBeDisabled(); await expect(said).toHaveText(/Main\.java took 5\.9/, { timeout: 60_000 }); await expect(go).toBeEnabled();
    const { last } = await keep(page); expect(last.n).toBeGreaterThan(b.total); await turn(page, 400, 800); expect(await keep(page)).toMatchObject({ state: 'done', last }); await page.waitForTimeout(500); await page.keyboard.press('c'); await expect(said).toHaveText('Counting a billion rows.'); await expect.poll(async () => (await keep(page)).total, { timeout: 15_000 }).toBeGreaterThan(0);
});
test('the night school: a turned phone gets the same question, and keeps its marks', async ({ page }) => {
    test.setTimeout(150_000); await page.setViewportSize({ width: 400, height: 800 }); await live(page, '/#school'); await inside(page, 'school'); const said = page.locator('#said'), asked = /1: .+4: .+seconds\./; await expect(said).toHaveText(asked, { timeout: 45_000 });
    const n = (await keep(page)).now.order.indexOf(0) + 1; await page.keyboard.press(String(n)); await expect(said).toHaveText(/^Right\./); await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible({ timeout: 30_000 }); await page.keyboard.press('Enter'); await expect(said).toHaveText(asked, { timeout: 45_000 });
    const words = await said.textContent(), a = await keep(page); expect([a.right, a.seq]).toEqual([1, 2]); await page.evaluate(() => { document.querySelector('#said').textContent = ''; }); await turn(page, 960, 540); await expect(said).toHaveText(words, { timeout: 45_000 }); const b = await keep(page); expect([b.right, b.seq, b.now.order]).toEqual([1, 2, a.now.order]);
});
test('the lens shop: a turned phone keeps the lens and the balls', async ({ page }) => {
    test.setTimeout(150_000); await page.setViewportSize({ width: 400, height: 800 }); await live(page, '/#raytracing'); await inside(page, 'raytracing'); await page.keyboard.press('2'); for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp'); const a = await keep(page); expect(a.made).toEqual([1, 1, 2]);
    await turn(page, 960, 540); expect(await keep(page)).toEqual(a); expect(await page.evaluate(([x, y]) => window.room.shop.cursor('glass', (x + 1) / 2, (1 - y) / 2), a.lens)).toBe('grab'); expect(errors).toEqual([]);
});
