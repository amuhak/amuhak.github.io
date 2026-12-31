import { test, expect } from '@playwright/test';
// The speed test's page. Its letter box is played by the test: nothing here reaches the network.
async function box(page, answer = 204) { const got = []; await page.route(/^https:/, r => { const q = r.request(); if (q.method() === 'POST') got.push(JSON.parse(q.postData())); return r.fulfill({ status: q.method() === 'OPTIONS' ? 204 : answer, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' } }); }); return got; }
test('says beforehand what it sends, and stays out of search engines', async ({ page }) => {
    const got = await box(page); await page.goto('/speed.html'); await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/); await expect(page.locator('#start .small')).toContainText(/device model, browser and system version, screen size, graphics chip/); await expect(page.locator('#go')).toBeVisible(); await page.waitForTimeout(500); expect(got).toHaveLength(0);
    await page.goto('/'); expect(await page.locator('a[href*="speed"]').count()).toBe(0);
});
test('measures the real page, shows the result and sends it once', async ({ page, context }) => {
    const got = await box(page); await page.goto('/speed.html?only=load,street,unpack'); await page.click('#go'); await expect(page.locator('#site')).toBeVisible(); await expect(page.locator('#sent')).toContainText('Sent', { timeout: 80_000 }); await expect(page.locator('#end dl div')).toHaveCount(3); expect(got).toHaveLength(2); expect(got[0].id).toBe(got[1].id); expect(got[0].parts).toHaveLength(0);      // one at the start, in case the browser gives up
    const run = got[1]; expect(run.now).toBeUndefined(); expect(run.id).toMatch(/^[a-z0-9]{8}$/); expect(run.v).toBe(1); expect(run.parts.map(p => p.k)).toEqual(['load', 'street', 'unpack']); expect(run.parts[1].ms).toBeGreaterThan(0); expect(run.parts[2].sizes.map(z => z.w)).toEqual([1280, 2560, 3840]); expect(run.device.screen).toHaveLength(2); expect(JSON.stringify(run).length).toBeLessThan(24_000); expect(await context.cookies()).toHaveLength(0);
});
test('waits while its tab is hidden, and goes on when it is back', async ({ page }) => {
    await page.route(/^https:/, r => r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' } })); const hide = v => page.evaluate(v => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v), part = page.locator('#now b');
    await page.goto('/speed.html?only=load,street'); const title = await page.title(); await page.click('#go'); await expect(part).toContainText('1 of 2', { timeout: 30_000 }); await hide(true); await expect(page).toHaveTitle(/^Waiting/); await page.waitForTimeout(9000); await expect(part).toContainText('1 of 2'); await hide(false); await expect(page).toHaveTitle(title); await expect(part).toContainText('2 of 2', { timeout: 60_000 });
    await expect(page.locator('#sent')).toContainText('Sent', { timeout: 60_000 }); await expect(page.locator('#sum')).toContainText('waited'); const run = await page.evaluate(() => window.speed.run); expect(run.away).toBe(1); expect(run.parts.every(p => !p.late)).toBe(true);
});
test('offers to send again when the letter box is shut', async ({ page }) => {
    await box(page, 503); await page.goto('/speed.html?only=unpack'); await page.click('#go'); await expect(page.locator('#resend')).toBeVisible({ timeout: 60_000 }); const got = await box(page); await page.click('#resend'); await expect(page.locator('#sent')).toContainText('Sent'); expect(got).toHaveLength(1);
});
test('asks at the end what no script can see, and sends the answers with the same run', async ({ page, isMobile }) => {
    const got = await box(page); await page.goto('/speed.html?only=net'); await page.click('#go'); await expect(page.locator('#sent')).toContainText('Sent', { timeout: 60_000 }); await page.click('#more');
    if (isMobile) for (let i = 0; i < 2; i++) await page.locator('#step button', { hasText: 'Skip' }).click({ timeout: 60_000 });
    await page.check('[name=heard][value=no]'); await page.check('[name=read][value=most]'); await page.fill('[name=note]', 'Nice rain.'); await page.click('#hand [type=submit]'); await expect(page.locator('#sent')).toContainText('Sent'); const run = got.at(-1); expect(run.id).toBe(got[0].id); expect(run.hand).toMatchObject({ heard: 'no', read: 'most', note: 'Nice rain.' }); await expect(page.locator('#byhand')).toBeHidden();
});
for (const [how, max] of [['no WebGL', 0], ['only small pictures', 2048]]) test(`${how}: the page says so before anything starts, and the street is its still picture`, async ({ page }) => {
    await page.addInitScript(max => { const f = HTMLCanvasElement.prototype.getContext, g = WebGL2RenderingContext.prototype.getParameter; if (max) WebGL2RenderingContext.prototype.getParameter = function (k) { return k === 0x0D33 ? max : g.call(this, k); }; else HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : f.call(this, t, ...a); }; }, max);
    await page.goto('/speed.html'); await expect(page.locator('#chip')).toContainText('cannot draw in 3D'); await expect(page.locator('#go')).toBeHidden(); await page.goto('/'); await expect(page.locator('body')).toHaveClass(/pictured/); await page.waitForTimeout(3000); expect(await page.evaluate(() => [window.marks.live ?? null, document.querySelector('canvas').classList.contains('on')])).toEqual([null, false]);
});
test('walks for someone who asked for less motion too, and says so first; the site itself still keeps still', async ({ page }) => {
    const got = await box(page); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/speed.html?only=load,walk'); await expect(page.locator('#moves')).toBeVisible(); await page.click('#go'); await expect(page.locator('#site')).toBeVisible();
    await expect(page.locator('#sent')).toContainText('Sent', { timeout: 100_000 }); const run = got.at(-1); expect(run.device.reduced).toBe(true); expect(run.parts[1].none).toBeUndefined(); expect(run.parts[1].far).toBeGreaterThan(1);
    await page.goto('/'); await page.waitForFunction(() => window.marks?.all, null, { timeout: 60_000 }); await page.waitForTimeout(1500); expect(await page.evaluate(() => !!window.way)).toBe(false);
    await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.goto('/speed.html'); await expect(page.locator('#moves')).toBeHidden();
});
const drawnBy = (page, name) => page.addInitScript(name => { const g = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (k) { return k === 0x9246 || k === 0x1F01 ? name : g.call(this, k); }; }, name);
test('drawn by the processor: the street and the speed test say so, and the street only until it is read', async ({ page }) => {
    await drawnBy(page, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'); await page.goto('/'); const box = page.locator('#slow'); await expect(box).toBeVisible({ timeout: 60_000 }); await expect(box).toContainText('hardware acceleration'); await box.locator('button').click(); await expect(box).toBeHidden(); await page.reload(); await page.waitForFunction(() => window.marks?.live, null, { timeout: 60_000 }); await page.waitForTimeout(500); await expect(box).toBeHidden();
    await page.goto('/speed.html'); await expect(page.locator('#soft')).toBeVisible();
});
test('drawn by a graphics chip: nothing is said', async ({ page }) => {
    await drawnBy(page, 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Laptop GPU (0x0000249D) Direct3D11 vs_5_0 ps_5_0, D3D11)'); await page.goto('/'); await page.waitForFunction(() => window.marks?.live, null, { timeout: 60_000 }); await page.waitForTimeout(500); await expect(page.locator('#slow')).toBeHidden(); await page.goto('/speed.html'); await expect(page.locator('#soft')).toBeHidden(); await expect(page.locator('#small')).toBeHidden();
});
test('whoever closes the page in the middle says so on the way out', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium'); await box(page); await page.addInitScript(() => { navigator.sendBeacon = (u, d) => { sessionStorage.last = d; return true; }; }); await page.goto('/speed.html?only=load,street'); await page.click('#go'); await expect(page.locator('#now b')).toContainText('2 of 2', { timeout: 60_000 }); await page.goto('/about.html'); const run = JSON.parse(await page.evaluate(() => sessionStorage.last)); expect(run.left).toBe(true); expect(run.parts.map(p => p.k)).toEqual(['load']);
});
