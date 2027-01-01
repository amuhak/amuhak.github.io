import { test as base, expect } from '@playwright/test'; import Axe from '@axe-core/playwright';

// CSS px: upright and sideways with the browser's bars, then the whole screen. The S22 is measured from screenshots; the rest are estimates.
const PHONES = { 'S22 Ultra': [[360, 648], [702, 278], [360, 772]], 'S24 Ultra': [[360, 656], [710, 278], [360, 780]], Pixel: [[412, 785], [863, 313], [412, 915]], 'iPhone 16 Pro': [[402, 681], [750, 332], [402, 874]], 'iPhone 14 Pro and 15': [[393, 659], [734, 323], [393, 852]] };
const SHOPS = ['arcade', 'workshop', 'station', 'jobs', 'school', 'post', 'raytracing', 'onebrc'];

const test = base.extend({      // every test also fails on console errors, page errors, failed requests and calls to other sites
    quiet: [async ({ page, baseURL }, use, info) => {
        const bad = [], here = new URL(baseURL).origin; page.on('pageerror', e => bad.push(`page error: ${e.message}`)); page.on('console', m => m.type() === 'error' && bad.push(`console: ${m.text()}`));
        page.on('request', r => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && u.origin !== here) bad.push(`outside request: ${u.origin}`); }); page.on('response', r => r.status() >= 400 && bad.push(`${r.status()} ${r.url()}`));
        await use(bad); if (!info.annotations.some(a => a.type === 'noisy')) expect(bad).toEqual([]);
    }, { auto: true }],
});
const live = async (page, path = '/') => { await page.goto(path); await page.waitForFunction(() => window.marks?.all, null, { timeout: 60_000 }); };
const inside = page => page.waitForFunction(() => window.room, null, { timeout: 60_000 });
const enter = async (page, room = 'arcade') => { await page.evaluate(r => { window.room = null; location.hash = r; }, room); await inside(page); };

/** What is cut off, covered, overlapping or too small, in words. */
const faults = page => page.evaluate(SHOPS => {
    const W = innerWidth, H = innerHeight, bad = [], over = b => Math.max(0, -b[0], -b[1], b[2] - W, b[3] - H), s = window.street, bar = [...document.querySelectorAll('#bar a, #bar button')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
    bar.forEach((e, i) => { if (e.left < 0 || e.right > W || e.bottom > H) bad.push('bar item off screen'); if (bar.some((q, j) => j < i && q.left < e.right && q.right > e.left && q.top < e.bottom && q.bottom > e.top)) bad.push('bar items overlap'); });
    if (!window.room) {
        const r = s.rect(s.meta.hot.name), n = over([r.x * W, r.y * H, (r.x + r.w) * W, (r.y + r.h) * H]); if (n > 0) bad.push(`name cut by ${Math.ceil(n)}px`);
        for (const a of document.querySelectorAll('#signs a')) { const q = a.getBoundingClientRect(), x = Math.min(q.right, W) - Math.max(q.left, 0), y = Math.min(q.bottom, H) - Math.max(q.top, 0); if (x < 24 || y < 24) bad.push(`${a.dataset.k} sign is ${Math.round(x)}x${Math.round(y)}`); if (bar.some(e => e.left < q.right - 10 && e.right > q.left + 10 && e.top < q.bottom - 10 && e.bottom > q.top + 10)) bad.push(`${a.dataset.k} sign is under the menu`); } return bad;
    }
    const m = window.room.map; for (const f of window.room.surf) { if (f.light) continue; const X = f.q.map(q => (q[0] - m[2]) / m[0] * W), Y = f.q.map(q => (q[1] - m[3]) / m[1] * H), b = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)], n = over(b); if (n > 0 && f.k !== 'receipt') bad.push(`${f.k} cut by ${Math.ceil(n)}px`); if (bar.some(e => e.left < b[2] && e.right > b[0] && e.top < b[3] - 1 && e.bottom > b[1])) bad.push(`${f.k} is under the bar`); }
    return bad;
}, SHOPS);

for (const [name, [up, side, full]] of Object.entries(PHONES)) test.describe(`phone ${name}`, () => {
    test.skip(({ browserName }) => browserName !== (name.startsWith('iPhone') ? 'webkit' : 'chromium'), 'each phone in its own browser'); test.use({ isMobile: true, hasTouch: true, viewport: { width: up[0], height: up[1] } });
    test('nothing is cut off, whichever way it is held', async ({ page }) => {
        test.setTimeout(240_000);
        await live(page); const sizes = { up, side, full, 'full sideways': [full[1], full[0]] };
        for (const where of ['street', ...SHOPS]) { if (where !== 'street') await enter(page, where); for (const [k, [width, height]] of Object.entries(sizes)) { await page.setViewportSize({ width, height }); await expect.poll(() => faults(page), { message: `${where}, ${k}` }).toEqual([]); await expect.poll(() => page.evaluate(() => (window.street.meta.aspect > 1) === (innerWidth / innerHeight > 1.02))).toBe(true); } }
    });
});

test('walk in by clicking the sign, out by Escape, Back and the link; focus returns to the sign (slow connection, no walk)', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { effectiveType: '3g' } })); await live(page); const sign = page.locator('#signs a[data-k=arcade]');
    for (const way of ['Escape', 'back', 'link']) {
        await sign.click(); await inside(page); await expect(page).toHaveTitle(/WordleSolver/); await expect(page.locator('#out')).toBeFocused();
        if (way === 'Escape') await page.keyboard.press('Escape'); else if (way === 'back') await page.goBack(); else await page.locator('#out').click();
        await expect(sign).toBeFocused(); expect(await page.evaluate(() => [location.hash, document.body.classList.contains('inside'), document.title])).toEqual(['', false, 'Amulya Jain']);
        await page.waitForFunction(() => { window.room = null; return true; });
    }
});
const onFoot = async (page, path = '/') => { await live(page, path); await page.waitForFunction(() => window.way?.ready, null, { timeout: 90_000 }); }, D = page => page.evaluate(() => window.way.here), outside = (page, k = 'arcade') => expect.poll(() => page.evaluate(k => { const w = window.way, h = w?.here; const b = w && w.tour.stops.find(q => q.way === k).b; return !!h && !w.leg && h.way === 'main' && w.s > b && w.s < b + 3 && !window.room && document.body.classList.contains('strolling'); }, k), { timeout: 40_000 }).toBe(true);
const parked = (page, k) => expect.poll(() => page.evaluate(() => window.way.parked), { timeout: 60_000 }).toBe(k);
/** Scroll on, or back, until the walker looks at shop k. */
const walkTo = async (page, k) => { await page.mouse.move(640, 300); for (let i = 0; i < 300; i++) { const m = await page.evaluate(k => { const w = window.way, q = w.tour.stops.find(q => q.way === k); return w.parked === k && Math.abs(w.want - w.s) < .5 ? 0 : q.s - (w.want ?? 0); }, k); if (!m) break; if (Math.abs(m) > .3) await page.mouse.wheel(0, Math.max(-120, Math.min(120, m / 2.2 * 100))); await page.waitForTimeout(120); } await parked(page, k); };
test('a sign leads to its shop on foot; out onto the street a little further on, in again, and home', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await onFoot(page); const sign = page.locator('#signs a[data-k=arcade]'), body = page.locator('body'), out = page.locator('#out'), skip = page.locator('#skip'), goin = page.locator('#goin');
    await sign.click(); await expect(body).toHaveClass(/strolling/); await expect(skip).toBeVisible(); await expect(goin).toBeHidden();
    await skip.click(); await inside(page); await expect(body).not.toHaveClass(/strolling/); await expect(page).toHaveURL(/#arcade$/); await expect(skip).toBeHidden(); await expect(out).toHaveText('Back to the street');
    await page.keyboard.press('Escape'); await outside(page); await expect(page).not.toHaveURL(/#/); await expect(out).toHaveText('Home'); await expect(page).toHaveTitle('Amulya Jain'); await walkTo(page, 'arcade', -120); await expect(goin).toHaveText('Go in');
    await page.evaluate(() => { window.room = null; }); await goin.click(); await inside(page); await expect(page).toHaveURL(/#arcade$/); await page.goBack(); await outside(page);
    await out.click(); await expect(skip).toBeVisible(); await skip.click(); await expect(body).not.toHaveClass(/inside|strolling|led|near/, { timeout: 40_000 }); expect(await page.evaluate(() => [window.street.fade, window.street.zoom])).toEqual([1, null]); await expect(sign).toBeFocused();
});
for (const k of SHOPS.slice(1)) test(`${k}: in on foot, and out onto the street in front of it`, async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await onFoot(page); await page.locator(`#signs a[data-k=${k}]`).evaluate(a => a.click()); await expect(page.locator('body')).toHaveClass(/strolling/); await page.locator('#skip').click(); await inside(page); await expect(page).toHaveURL(new RegExp(`#${k}$`)); await page.keyboard.press('Escape'); await outside(page, k);
});
test('the visitor walks: a step is a step, each shop is named as it comes up, back and forth, by wheel and arrow keys, in and on', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(200_000); await onFoot(page); const body = page.locator('body'), hint = page.locator('#hint'), goin = page.locator('#goin'), d = async () => (await D(page)).d; await expect(hint).toHaveText('Scroll to walk'); await expect(hint).toHaveClass(/\bon\b/); await page.mouse.move(640, 300);
    await page.mouse.wheel(0, -300); await expect(body).not.toHaveClass(/strolling/); await page.mouse.wheel(0, 120); await expect(body).toHaveClass(/strolling/); await expect(hint).not.toHaveClass(/\bon\b/); await expect.poll(d, { timeout: 20_000 }).toBeGreaterThan(1); await page.waitForTimeout(2500); const a = await d(); await page.waitForTimeout(600); expect(Math.abs(await d() - a)).toBeLessThan(.1); expect(a).toBeLessThan(5);
    await walkTo(page, 'post'); await expect(goin).toHaveText('Go in'); await expect(goin).toHaveAccessibleName('Go in: E2EE Chat'); await expect(hint).not.toHaveClass(/\bon\b/); expect(await page.evaluate(() => window.lit.has('post'))).toBe(true); await walkTo(page, 'raytracing'); await walkTo(page, 'post');
    await page.waitForTimeout(500); const s = await page.evaluate(() => window.way.s); await page.keyboard.down('ArrowUp'); await expect.poll(() => page.evaluate(() => window.way.s), { timeout: 30_000 }).toBeGreaterThan(s + 3); await page.keyboard.up('ArrowUp'); await walkTo(page, 'arcade'); await goin.click(); await inside(page); await expect(page).toHaveURL(/#arcade$/); await page.keyboard.press('Escape'); await outside(page); await walkTo(page, 'onebrc');
    await page.locator('#out').click(); await page.locator('#skip').click(); await expect(body).not.toHaveClass(/inside|strolling|door/, { timeout: 40_000 }); expect(await page.evaluate(() => [window.street.fade, window.street.zoom, location.hash])).toEqual([1, null, '']);
});
test('scrolling without a pause passes every shop, evenly, never backs up, stays near the middle, and ends under the koi', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(300_000); await onFoot(page); const way = await page.evaluate(() => { const p = window.way.tour.trip.p; return { back: Math.max(...p.slice(1).map((q, i) => q[1] - p[i][1])), off: Math.max(...p.map(q => Math.abs(q[0]))), jump: Math.max(...p.slice(1).map((q, i) => Math.hypot(q[3] - p[i][3], q[4] - p[i][4]))) }; }); expect(way.back).toBeLessThanOrEqual(0); expect(way.off).toBeLessThan(2.6); expect(way.jump).toBeLessThan(.03);
    await page.mouse.move(640, 300); await page.evaluate(() => { window.seen = []; const f = () => { const k = window.way.parked; if (k && k !== window.seen.at(-1)) window.seen.push(k); requestAnimationFrame(f); }; f(); }); const t = Date.now(); while (await page.evaluate(() => window.way.stop) !== 10 && Date.now() - t < 200_000) { await page.mouse.wheel(0, 150); await page.waitForTimeout(80); }
    expect((await page.evaluate(() => window.seen)).filter((k, i) => i || k !== 'main')).toEqual(['post', 'arcade', 'raytracing', 'onebrc', 'station', 'workshop', 'school', 'jobs', 'soon', 'main']); await expect(page.locator('body')).toHaveClass(/ending/, { timeout: 40_000 }); expect(await page.evaluate(() => window.street.koi.born !== null)).toBe(true); expect(await page.evaluate(() => window.lit.size)).toBe(8);
});
test('the koi is there for whoever walks past every shop', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await onFoot(page); await page.mouse.move(640, 300); await page.mouse.wheel(0, 120); await expect(page.locator('body')).toHaveClass(/strolling/); await page.waitForTimeout(1500); await page.evaluate(() => { window.way.go('main', window.way.route.end, 30); }); await expect(page.locator('body')).toHaveClass(/ending/, { timeout: 60_000 }); await expect(page.locator('#goin')).toHaveText(/^Visit /);
    const swim = await page.evaluate(() => { const k = window.street.koi, T = 1e6, home = k.pose.at, far = q => Math.hypot(...q.at.map((v, i) => v - home[i])); k.next = T; const n = k.pose.round.secs * 10, way = Array.from({ length: n + 1 }, (_, i) => k.lie(T + i * .0999)), step = Math.max(...way.slice(1).map((q, i) => Math.hypot(...q.at.map((v, j) => v - way[i].at[j])))), turn = Math.max(...way.slice(1).map((q, i) => Math.abs(q.yaw - way[i].yaw))); const after = k.lie(T + n / 10 + .1); return { start: far(way[0]), out: Math.max(...way.map(far)), end: far(way[n]), step, turn, rest: far(after), wait: k.next - T - n / 10 - .1 }; });
    expect(swim.start).toBeLessThan(.1); expect(swim.out).toBeGreaterThan(12); expect(swim.end).toBeLessThan(.3); expect(swim.step).toBeLessThan(1.2); expect(swim.turn).toBeLessThan(.25); expect(swim.rest).toBe(0); expect(swim.wait).toBeGreaterThanOrEqual(6.99); expect(swim.wait).toBeLessThanOrEqual(20.01);
});
test('a phone held upright walks too: by swiping, in, and out', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium'); test.setTimeout(150_000); const c = await browser.newContext({ viewport: { width: 360, height: 772 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), page = await c.newPage(); await onFoot(page); expect(await page.evaluate(() => window.way.v)).toBe('port'); await expect(page.locator('#hint')).toHaveText('Swipe up to walk'); const body = page.locator('body'), t = await c.newCDPSession(page), goin = page.locator('#goin');
    const swipe = async (y0, y1, x = 180) => { await t.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] }); for (let i = 1; i <= 8; i++) await t.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / 8 }] }); await t.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    await swipe(640, 200, 60); await expect(body).toHaveClass(/strolling/); await expect(page).not.toHaveURL(/#/); await expect.poll(async () => (await D(page)).d, { timeout: 20_000 }).toBeGreaterThan(1.5); for (let i = 0; i < 40; i++) { if (await goin.isVisible()) { await page.waitForTimeout(1500); if (await goin.isVisible()) break; } await swipe(660, 480); await page.waitForTimeout(400); } await expect(goin).toHaveText('Go in');
    const fits = async () => { let last = -9; for (const b of await page.locator('#bar a:visible, #bar button:visible').all()) { if (await b.evaluate(e => getComputedStyle(e).position === 'fixed')) continue; const q = await b.boundingBox(); expect(q.x).toBeGreaterThanOrEqual(Math.max(0, last)); last = q.x + q.width; expect(last).toBeLessThanOrEqual(360); } }; await fits();
    await goin.tap(); await fits(); await inside(page); const k = await page.evaluate(() => window.room.k); await fits(); await page.locator('#out').tap(); await outside(page, k);
    await page.locator('#out').tap(); await page.locator('#skip').tap(); await expect(body).not.toHaveClass(/inside|strolling/, { timeout: 30_000 }); await c.close();
});
test('About is at the end of the street, under the koi, and Home leads back', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await onFoot(page); const body = page.locator('body'), credits = page.locator('#credits'); await expect(credits).not.toBeVisible(); await page.locator('#bar a[href="about.html"]').click(); await expect(page).toHaveURL(/#about$/); await page.locator('#skip').click(); await expect(body).toHaveClass(/ending/, { timeout: 40_000 }); await expect(page).toHaveTitle(/About/);
    await expect(credits.getByText('Computer engineering at Georgia Tech')).toBeVisible(); await expect(credits.getByRole('link', { name: 'LinkedIn' })).toBeVisible(); expect(await credits.textContent()).not.toMatch(/@|GPA|\d{3}.\d{3}.\d{4}/); await page.waitForTimeout(2500); const [r, bar] = await Promise.all([credits, page.locator('#bar')].map(l => l.boundingBox())); expect(r.y).toBeGreaterThan(0); expect(r.y + r.height).toBeLessThanOrEqual(bar.y + 20);
    await page.locator('#out').click(); await page.locator('#skip').click(); await expect(body).not.toHaveClass(/inside|strolling|ending/, { timeout: 40_000 }); await expect(page).not.toHaveURL(/#/);
});
test('a hand on Go in stops the walker, and the next scroll goes on', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await onFoot(page); await walkTo(page, 'station'); const b = await page.locator('#goin').boundingBox(); await page.evaluate(() => { const w = window.way; w.push(6); }); await page.mouse.move(b.x + 8, b.y + 8); await page.mouse.move(b.x + 20, b.y + 14); await page.waitForTimeout(600); const s = await page.evaluate(() => window.way.s); await page.waitForTimeout(800); expect(Math.abs(await page.evaluate(() => window.way.s) - s)).toBeLessThan(.15); await page.mouse.wheel(0, 200); await expect.poll(() => page.evaluate(() => window.way.s)).toBeGreaterThan(s + 1);
});
test('the closed shop is passed, and stays shut', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await onFoot(page); await page.mouse.move(640, 300); await page.mouse.wheel(0, 300); await expect(page.locator('body')).toHaveClass(/strolling/); await page.waitForTimeout(1500); await page.evaluate(() => { const w = window.way; w.s = w.want = w.tour.stops.find(q => q.way === 'soon').s; }); await parked(page, 'soon'); await expect(page.locator('#goin')).toBeHidden(); await page.waitForTimeout(1500); await page.mouse.click(300, 300); await page.waitForTimeout(500); expect(await page.evaluate(() => [location.hash, !!window.room, !!window.way.leg])).toEqual(['', false, false]);
});
test('a photo from the walk opens with what the walker saw, and Done leads back to where they stood', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium'); test.setTimeout(150_000); await page.addInitScript(() => { if (!/traced/.test(location.pathname)) Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => ({ info: {}, features: new Set(['texture-compression-bc']), limits: { maxTextureDimension2D: 16384 } }) } }); else Object.defineProperty(navigator, 'gpu', { value: undefined }); });
    await onFoot(page); const shoot = page.locator('#shoot'); await expect(shoot).toBeHidden(); await page.mouse.move(640, 300); await page.mouse.wheel(0, 120); await page.waitForTimeout(1500); await page.evaluate(() => { const w = window.way; w.s = w.want = w.tour.stops[1].s; }); await expect(shoot).toBeVisible({ timeout: 20_000 }); await page.waitForTimeout(1500); const s = await page.evaluate(() => window.way.s);
    await shoot.click(); await expect(page).toHaveURL(/traced\.html#photo$/); await expect(page.locator('#here')).toHaveAttribute('src', /^data:image\/jpeg/); await expect(page.locator('#back')).toHaveText('Back to the street');
    await page.waitForFunction(() => window.live?.photo, null, { timeout: 90_000 }); await expect(page.locator('#here')).toBeHidden({ timeout: 20_000 }); await page.locator('#done').click();      // without the real street it is the simpler one, and says so
    await expect(page).not.toHaveURL(/traced/); await page.waitForFunction(() => window.way?.trip && document.body.classList.contains('strolling'), null, { timeout: 90_000 }); expect(Math.abs(await page.evaluate(() => window.way.s) - s)).toBeLessThan(.5);
});
test('a chip that cannot show the real street is not offered a photo', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium'); await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined })); await onFoot(page); await page.mouse.move(640, 300); await page.mouse.wheel(0, 300); await expect(page.locator('body')).toHaveClass(/strolling/); await page.waitForTimeout(2500); await expect(page.locator('#shoot')).toBeHidden();
});
test('sound starts only when asked, and stops again', async ({ page }) => {
    await live(page); const b = page.locator('#sound'); expect(await page.evaluate(() => !!window.voice)).toBe(false); await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true'); await expect.poll(() => page.evaluate(() => window.voice?.c.state), { timeout: 15_000 }).toBe('running'); await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'false'); await expect.poll(() => page.evaluate(() => window.voice.c.state), { timeout: 15_000 }).toBe('suspended');
});
test('the traced street: from the lens shop, the picture gathers light, the line slides, the head turns, and back', async ({ page }) => {
    test.setTimeout(150_000); await live(page, '/#raytracing'); await inside(page); await page.locator('#further').click(); await expect(page).toHaveURL(/traced\.html$/); await page.waitForFunction(() => window.live?.born, null, { timeout: 90_000 }); const n = () => page.evaluate(() => window.live.T.n + window.live.T.row / 1e5); const a = await n(); await expect.poll(n, { timeout: 60_000 }).toBeGreaterThan(a + 1);
    const line = page.locator('#line'); await expect(line).toBeVisible({ timeout: 30_000 }); await line.press('End'); expect(await page.evaluate(() => window.live.cut)).toBe(1); for (let i = 0; i < 5; i++) await line.press('ArrowLeft'); expect(await page.evaluate(() => window.live.cut)).toBeCloseTo(.8, 5);
    await expect(page.locator('#score')).toHaveText(/traces [\d.]+ (million|billion) rays a second/, { timeout: 90_000 }); await page.mouse.move(900, 300); await page.mouse.down(); await page.mouse.move(800, 310, { steps: 4 }); await page.mouse.up(); await expect.poll(() => page.evaluate(() => window.live.T.turn[0]), { timeout: 10_000 }).toBeGreaterThan(.02); await page.locator('#back').click(); await expect(page).toHaveURL(/index\.html#raytracing$/); await inside(page);
});
test('the traced street says so when the chip cannot do it', async ({ page }) => { await page.addInitScript(() => { const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : f.call(this, t, ...a); }; }); await page.goto('/traced.html'); await expect(page.locator('#wait')).toHaveText(/cannot trace the street/); await expect(page.locator('#back')).toBeVisible(); });
test('the counting house: a key starts the count, and the visitor\'s own time is read out', async ({ page }) => { test.setTimeout(120_000); await live(page, '/#onebrc'); await inside(page); await page.waitForTimeout(3000); await page.keyboard.press('c'); const said = page.locator('#said'); await expect(said).toHaveText('Counting a billion rows.', { timeout: 15_000 }); await expect(said).toHaveText(/billion rows (in|would take) [\d.]+ seconds .*Main\.java took 5\.9/, { timeout: 60_000 }); });
test('another shop can be opened from the pavement', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await onFoot(page, '/#arcade'); await inside(page); await page.keyboard.press('Escape'); await expect(page.locator('body')).toHaveClass(/strolling/); await page.evaluate(() => { location.hash = '#workshop'; }); await expect(page.locator('body')).not.toHaveClass(/strolling|led|near/, { timeout: 40_000 }); await expect.poll(() => page.evaluate(() => window.room?.k), { timeout: 30_000 }).toBe('workshop');
});
test('turning the window while out walking brings back the opening view', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await onFoot(page); await page.mouse.move(640, 300); await page.mouse.wheel(0, 500); await expect(page.locator('body')).toHaveClass(/strolling/); await page.setViewportSize({ width: 400, height: 800 }); await expect(page.locator('body')).not.toHaveClass(/inside|strolling/, { timeout: 20_000 }); expect(await page.evaluate(() => window.street.fade)).toBe(1);
});
test('leaving halfway down the street leads back to it', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(120_000); await live(page); await page.waitForFunction(() => window.way?.ready, null, { timeout: 90_000 }); await page.locator('#signs a[data-k=arcade]').click(); await expect.poll(async () => (await D(page)).d, { timeout: 30_000 }).toBeGreaterThan(1.5); await page.keyboard.press('Escape');
    await expect(page.locator('body')).not.toHaveClass(/strolling|inside/); await expect(page).not.toHaveURL(/#/); await page.waitForTimeout(1500); expect(await page.evaluate(() => [window.street.fade, !!window.room])).toEqual([1, false]);
});
test('a deep link opens the arcade', async ({ page }) => { await page.goto('/#arcade'); await inside(page); await expect(page.locator('#out')).toBeVisible(); });
test('the cabinet finds a word typed on the keyboard', async ({ page }) => { await live(page, '/#arcade'); await inside(page); await page.waitForTimeout(1500); await page.keyboard.type('mouse', { delay: 60 }); await page.keyboard.press('Enter'); await expect(page.locator('#said')).toHaveText(/Caught in \d/, { timeout: 60_000 }); });
test('a word that is not a word is refused', async ({ page }) => { await live(page, '/#arcade'); await inside(page); await page.waitForTimeout(1500); await page.keyboard.type('zzzzz', { delay: 60 }); await page.keyboard.press('Enter'); await expect(page.locator('#said')).toHaveText(/not in the word list/); });
test('Enter with too few letters says so and stays in the arcade', async ({ page }) => { await live(page, '/#arcade'); await inside(page); await page.waitForTimeout(1500); await page.keyboard.type('mou', { delay: 60 }); await page.keyboard.press('Enter'); await expect(page.locator('#said')).toHaveText(/five letters/); expect(await page.evaluate(() => location.hash)).toBe('#arcade'); });
test('leaving by the link leaves no step behind it', async ({ page }) => { await page.goto('/about.html'); await live(page); await page.locator('#signs a[data-k=arcade]').click(); await inside(page); await page.locator('#out').click(); await expect.poll(() => page.evaluate(() => location.hash)).toBe(''); await page.goBack(); await expect(page).toHaveURL(/about/); });
test('a finger is told where a sign leads before it leaves the site', async ({ browser, browserName, baseURL }) => {
    const c = await browser.newContext({ baseURL, hasTouch: true, viewport: { width: 393, height: 659 } }), page = await c.newPage(); await live(page); const sign = page.locator('#signs a[href*="github.com"]').first(); await sign.tap(); await expect(page.locator('#caption')).toContainText('Tap again for github.com'); expect(new URL(page.url()).pathname).toBe('/'); await c.close();
});
test('turning the window keeps the game', async ({ page }) => {
    await live(page, '/#arcade'); await inside(page); await page.waitForTimeout(1500); await page.keyboard.type('mou', { delay: 60 }); const word = page.locator('#hands input'); await expect(word).toHaveValue(/mou/i);
    await page.setViewportSize({ width: 400, height: 800 }); await expect.poll(() => page.evaluate(() => window.room.meta.aspect < 1)).toBe(true); await expect(word).toHaveValue(/mou/i);
});
test('signs still light when the first frame comes late', async ({ page }) => {
    await page.addInitScript(() => { const r = requestAnimationFrame.bind(window); let first = true; window.requestAnimationFrame = f => { if (!first) return r(f); first = false; setTimeout(() => r(f), 2500); return 0; }; });
    await live(page); await expect.poll(() => page.evaluate(SHOPS => SHOPS.filter(k => !(window.street.now?.[k] > .06)), SHOPS), { timeout: 40_000 }).toEqual([]);
});
test('without WebGL: the lit picture, and signs lead to the projects page', async ({ page }) => {
    await page.addInitScript(() => { const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : f.call(this, t, ...a); }; });
    await page.goto('/'); await expect.poll(() => page.locator('#still img').evaluate(i => i.currentSrc)).toMatch(/\/lit\./); await page.locator('#signs a[data-k=arcade]').click(); await expect(page).toHaveURL(/projects\.html/);
});
test.describe('no script', () => { test.use({ javaScriptEnabled: false }); test('without JavaScript: the lit picture and the links', async ({ page }) => { await page.goto('/'); await expect(page.locator('#lit img')).toBeVisible(); for (const n of ['Projects', 'About', 'GitHub', 'LinkedIn']) await expect(page.locator('#bar').getByRole('link', { name: n })).toBeVisible(); }); });
test('reduced motion: no rain, no walk, signs come straight on', async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); await live(page); expect(await page.evaluate(() => [window.street.opt.reduced, Object.keys(window.street.flick).length])).toEqual([true, 0]); await enter(page); });
test('one lost download does not stop the street', async ({ page }) => { test.info().annotations.push({ type: 'noisy' }); let n = 0; await page.route(/\/art\/city\./, r => n++ ? r.continue() : r.abort()); await live(page); expect(n).toBeGreaterThan(1); });
test('full screen button on a phone', async ({ browser, browserName, baseURL }) => {
    test.skip(browserName !== 'chromium', 'iPhones do not offer it'); const c = await browser.newContext({ baseURL, isMobile: true, hasTouch: true, viewport: { width: 360, height: 648 } }), page = await c.newPage(); await live(page); await page.tap('#full'); await expect(page.locator('#full')).toHaveAttribute('aria-label', 'Leave full screen'); await enter(page); expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(true); await c.close();
});
test('accessibility: street and arcade', async ({ page }) => { await live(page); for (const where of ['street', ...SHOPS]) { if (where !== 'street') await enter(page, where); const r = await new Axe({ page }).analyze(); expect(r.violations.map(v => `${where}: ${v.id}: ${v.nodes.map(n => n.target).join(' ')}`)).toEqual([]); } });
for (const p of ['about', 'projects', 'traced']) test(`${p} page has its styles, without WebGL or with`, async ({ page }) => { await page.goto(`/${p}.html`); expect(await page.evaluate(() => [...document.styleSheets].reduce((n, s) => n + s.cssRules.length, 0))).toBeGreaterThan(20); });
test('a tap before the street is ready still leads into the arcade', async ({ page }) => { await page.route(/\/art\/(depth|city)\./, async r => { await new Promise(q => setTimeout(q, 2500)); await r.continue(); }); await page.goto('/', { waitUntil: 'commit' }); await page.locator('#signs a[data-k=arcade]').click(); expect(await page.evaluate(() => !!window.marks.live)).toBe(false); await inside(page); await expect(page).toHaveURL(/\/#arcade$/); });
test('a lost connection says so, and the street and the arcade carry on after it', async ({ page, context }) => {
    test.info().annotations.push({ type: 'noisy' }); let first = true; await page.route(/\/art\/city\./, async r => { if (first) { first = false; await context.setOffline(true); await r.abort(); } else await r.continue(); });
    await page.goto('/'); await expect(page.locator('#lost')).toBeVisible(); await context.setOffline(false); await page.waitForFunction(() => window.marks?.all, null, { timeout: 60_000 }); await expect(page.locator('#lost')).toBeHidden();
    await context.setOffline(true); await page.evaluate(() => { location.hash = 'arcade'; }); await expect(page.locator('#lost')).toBeVisible(); await context.setOffline(false); await inside(page); await expect(page).toHaveURL(/#arcade$/);
});
for (const [w, h] of [[800, 600], [1024, 768], [768, 1024], [1180, 820], [1000, 1000], [820, 860], [1366, 768], [2560, 1080]]) test(`window ${w}x${h}: every sign can be reached and nothing is cut`, async ({ page }) => { await page.setViewportSize({ width: w, height: h }); await live(page); await expect.poll(() => faults(page)).toEqual([]); await enter(page); await expect.poll(() => faults(page)).toEqual([]); });
test('a keyboard sees where it is inside the arcade', async ({ page }) => { await live(page, '/#arcade'); await inside(page); const form = page.locator('.arcade-controls'); for (const n of ['input', 'button', 'a']) { for (let i = 0; i < 12 && !await form.locator(n).evaluate(e => e === document.activeElement); i++) await page.keyboard.press('Tab'); const b = await form.locator(n).boundingBox(); expect(b.width).toBeGreaterThan(30); await expect(form.locator(n)).toBeInViewport(); } });
test('looking at a small sign lights that sign and no other', async ({ page }) => {
    await live(page); const now = () => page.evaluate(() => ({ ...window.street.now })), rest = await now(); await page.locator('#signs a[data-k=bridge]').hover();
    await expect.poll(async () => (await now()).bridge).toBeGreaterThan(.7); const on = await now(); for (const k of ['ghostwriter', 'city']) expect(on[k]).toBeCloseTo(rest[k], 2);
    await page.mouse.move(1, 1); await expect.poll(async () => (await now()).bridge).toBeLessThan(.3);
});

test('the workshop reads a digit from a key, and one drawn with the pointer', async ({ page }) => {
    await live(page, '/#workshop'); await inside(page); await page.waitForTimeout(1500); await page.keyboard.press('3'); await expect(page.locator('#said')).toHaveText(/reads 3/, { timeout: 15_000 });
    const [a, b, , d] = await page.evaluate(() => { const r = window.room, s = r.surf.find(s => s.k === 'scope'), m = r.map; return s.q.map(q => [(q[0] - m[2]) / m[0] * innerWidth, (q[1] - m[3]) / m[1] * innerHeight]); }), spot = (u, v) => [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v];
    await page.waitForTimeout(1700); const sway = () => page.evaluate(() => [...window.room.sway]);
    await page.mouse.move(...spot(.35, .2)); await page.mouse.down(); const held = await sway(); await page.mouse.move(...spot(.35, .8), { steps: 20 }); await page.waitForTimeout(300); expect(await sway()).toEqual(held); await page.mouse.up(); await expect(page.locator('#said')).toHaveText(/reads 1/);
});
test('the station: arrow keys turn the gate, Enter sends a train and its laps are read out', async ({ page }) => {
    await live(page, '/#station'); await inside(page); await page.waitForTimeout(1000); await page.keyboard.press('ArrowRight'); await expect(page.locator('#said')).toHaveText(/Gate opens at 0\.70/, { timeout: 15_000 });
    await page.keyboard.press('Enter'); await expect(page.locator('#said')).toHaveText(/Off after \d lap/, { timeout: 45_000 });
});
test('the job office: listings go up, the machine fills in a form and stops at Submit, and nothing is sent', async ({ page }) => {
    await live(page, '/#jobs'); await inside(page); const said = page.locator('#said'); await expect(said).toHaveText(/made-up applicant.*waits for a person/, { timeout: 60_000 });
    await page.keyboard.press('s'); await expect(said).toHaveText(/Nothing was sent/); await page.keyboard.press('ArrowRight'); await expect(said).toHaveText(/.+: .+/);
});
test('the night school: a number key answers, the working is read out, and Enter brings the next question', async ({ page }) => {
    await live(page, '/#school'); await inside(page); const said = page.locator('#said'); await expect(said).toHaveText(/1: .+4: .+seconds\./, { timeout: 45_000 }); const first = await said.textContent();
    const yellow = () => page.evaluate(() => { const c = window.room.shop.canvas.blackboard, d = c.getContext('2d').getImageData(c.width > 1100 ? 940 : 30, c.width > 1100 ? 100 : 650, c.width > 1100 ? 370 : 980, c.width > 1100 ? 660 : 330).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] > 120 && d[i + 2] < 110) n++; return n; }); const before = await yellow();
    await page.keyboard.press('2'); await expect(said).toHaveText(/^(Right|No)\. The answer is/); await page.waitForTimeout(4000); expect(await yellow(), 'a ring round the right answer').toBeGreaterThan(before + 150); await page.keyboard.press('Enter'); await expect(said).toHaveText(/seconds\./, { timeout: 45_000 }); expect(await said.textContent()).not.toBe(first);
});
test('the night school: its sign and shelf lead to working pages, never into a folder of code', async ({ page }) => {
    await live(page, '/#school'); await inside(page);
    const went = await page.evaluate(() => { const s = window.room.shop, urls = []; window.open = u => { urls.push(u); return null; }; for (let u = .004; u < 1; u += .008) { s.pointer('spines', 'down', u, .6); s.pointer('spines', 'up', u, .6); } return [...new Set(urls)]; });
    expect(went).toEqual(['https://math1554.amuhak.com/', 'https://github.com/amuhak/MATH1554', 'https://lockin.amuhak.com/', 'https://github.com/amuhak/LockIn']);
    for (const n of ['MATH 1554, notes', 'MATH 1554, source', 'LockIn, in progress', 'LockIn, source']) await expect(page.getByRole('button', { name: n })).toHaveCount(1);
});
test('the post office: a typed letter is sealed, held as bytes, and opened again', async ({ page }) => {
    await live(page, '/#post'); await inside(page); const said = page.locator('#said'), box = page.getByRole('textbox', { name: 'Your letter' }); await page.waitForTimeout(800);
    await page.keyboard.type('See you at nine', { delay: 30 }); await expect(box).toHaveValue('See you at nine'); await page.keyboard.press('Control+Enter'); expect(await page.evaluate(() => location.hash)).toBe('#post');
    await expect(said).toHaveText(/The office holds 4,831 bytes it cannot read, and a key for each of 2 devices/, { timeout: 45_000 }); await expect(said).toHaveText(/both signatures hold: See you at nine/, { timeout: 45_000 }); await expect(page.getByRole('button', { name: 'New letter' })).toHaveCount(1);
});
test('the letter: the caret is where the next key goes, a click moves it, and the paper takes as much as it holds', async ({ page }) => {
    await live(page, '/#post'); await inside(page); const box = page.getByRole('textbox', { name: 'Your letter' }), key = (...k) => k.reduce((p, x) => p.then(() => page.keyboard.press(x)), Promise.resolve()); await page.waitForTimeout(800);
    await page.keyboard.type('one three'); await key('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft'); await page.keyboard.type('two '); await expect(box).toHaveValue('one two three'); await key('Home'); await page.keyboard.type('a '); await key('End'); await page.keyboard.type('.'); await expect(box).toHaveValue('a one two three.');
    await key('Enter'); await page.keyboard.type('b'); await key('ArrowUp'); await page.keyboard.type('X'); await expect(box).toHaveValue(/^aX? ?X?one two three.\nb$/); await key('Control+a', 'Delete'); await page.keyboard.type('hello');
    const click = async (u, v) => { const [x, y] = await page.evaluate(([u, v]) => { const r = window.room; for (let y = 2; y < innerHeight; y += 3) for (let x = 2; x < innerWidth; x += 3) { const q = r.at(x / innerWidth, y / innerHeight); if (q?.[0] === 'letter' && Math.abs(q[1] - u) < .006 && Math.abs(q[2] - v) < .008) return [x, y]; } }, [u, v]); await page.mouse.click(x, y); };
    await click(.084, .27); await page.keyboard.type('>'); await expect(box).toHaveValue('>hello'); await click(.7, .27); await page.keyboard.type('<'); await expect(box).toHaveValue('>hello<');
    for (const c of ['a', 'i']) { await box.fill(c.repeat(3000)); const n = (await box.inputValue()).length; expect(n).toBe({ a: 193, i: 397 }[c]); await page.keyboard.type(c); expect((await box.inputValue()).length).toBe(n); }
    const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'; await box.fill(family.repeat(300)); expect((await box.inputValue()).replaceAll(family, '')).toBe('');      // never cut through the middle of one
});
test('on a phone every tap on the letter keeps the text box focused, so the keyboard stays up', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); const c = await page.context().browser().newContext({ viewport: { width: 360, height: 772 }, isMobile: true, hasTouch: true, baseURL: new URL(test.info().project.use.baseURL).href }), g = await c.newPage(); await live(g, '/#post'); await inside(g); await g.waitForTimeout(800);
    const [x, y] = await g.evaluate(() => { for (let y = 2; y < innerHeight; y += 3) for (let x = 2; x < innerWidth; x += 3) { const q = window.room.at(x / innerWidth, y / innerHeight); if (q?.[0] === 'letter' && Math.abs(q[1] - .4) < .01 && Math.abs(q[2] - .3) < .01) return [x, y]; } }), typing = () => g.evaluate(() => document.activeElement.matches('.post-text'));
    for (let i = 0; i < 3; i++) { await g.touchscreen.tap(x, y); await g.waitForTimeout(400); expect(await typing()).toBe(true); } await g.touchscreen.tap(x, y); await g.touchscreen.tap(x, y); await g.waitForTimeout(400); expect(await typing()).toBe(true);
    await g.touchscreen.tap(180, 6); await g.waitForTimeout(400); expect(await typing()).toBe(false); await g.touchscreen.tap(x, y); await g.waitForTimeout(400); expect(await typing()).toBe(true); await c.close();
});
test('the bamboo behind the paper window sways, unless motion is unwanted', async ({ page }) => {
    const shade = () => page.evaluate(() => window.room.shop.canvas.shoji.toDataURL()); await live(page, '/#post'); await inside(page); const a = await shade(); await expect.poll(async () => await shade() !== a, { timeout: 15_000 }).toBe(true);
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await inside(page); await page.waitForTimeout(1500); const b = await shade(); await page.waitForTimeout(1500); expect(await shade()).toBe(b);
});
test('turning the window gives each room its other board, and the letter keeps its words', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 800 }); await live(page, '/#school'); await inside(page); const size = k => page.evaluate(k => { const c = window.room.shop.canvas[k]; return [c.width, c.height, document.querySelector('#under').contains(c)]; }, k);
    expect(await size('blackboard')).toEqual([1024, 1152, true]); await page.setViewportSize({ width: 960, height: 540 }); await expect.poll(() => size('blackboard'), { timeout: 30_000 }).toEqual([1536, 768, true]);
    await enter(page, 'post'); await page.waitForTimeout(800); await page.keyboard.type('Bring tea', { delay: 30 }); await page.locator('#out').focus(); await page.setViewportSize({ width: 400, height: 800 }); await expect.poll(() => size('sorter'), { timeout: 30_000 }).toEqual([800, 600, true]); await expect(page.getByRole('textbox', { name: 'Your letter' })).toHaveValue('Bring tea');
});
test('the way out of a shop is a button on one line that fits beside the rest, on a narrow phone too', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 }); await live(page, '/#raytracing'); await inside(page); const b = page.locator('#out'); await expect(b).toHaveText('Back to the street'); await expect(page.locator('#further')).toBeVisible();
    const q = await page.evaluate(() => [...document.querySelectorAll('#bar > *')].filter(e => e.offsetWidth && getComputedStyle(e).display !== 'none').map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.height]; }).sort((a, b) => a[0] - b[0]));
    expect(q[0][2]).toBeLessThan(52); expect(q[0][2]).toBeGreaterThanOrEqual(40); expect(q.at(-1)[1]).toBeLessThanOrEqual(360); for (let i = 1; i < q.length; i++) expect(q[i][0]).toBeGreaterThanOrEqual(q[i - 1][1]);
});
for (const [w, h] of [[360, 648], [393, 659], [412, 785]]) test(`no button lies over the machine or the receipt of the counting house on a short phone (${w}x${h})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h }); await live(page, '/#onebrc'); await inside(page); await page.waitForTimeout(1500); expect(await faults(page)).toEqual([]);
    await expect.poll(() => page.evaluate(() => { const m = window.room.map, f = window.room.surf.find(f => f.k === 'receipt'), right = Math.max(...f.q.map(q => (q[0] - m[2]) / m[0] * innerWidth)), b = [...document.querySelectorAll('#bar a, #bar button')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect()); return b.length >= 2 && right > 100 && b.every(e => e.left > right && e.right <= innerWidth); })).toBe(true);
});
test('the way past a walk stands in the middle of the screen', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); await onFoot(page); await page.locator('#signs a[data-k=arcade]').click(); const skip = page.locator('#skip'); await expect(skip).toBeVisible(); const b = await skip.boundingBox(); expect(Math.abs(b.x + b.width / 2 - 640)).toBeLessThan(2); await skip.click(); await inside(page);
});
test('a sign under the mouse lights up and says nothing', async ({ page }) => {
    await live(page); await page.locator('#signs a[data-k=arcade]').hover(); await expect.poll(() => page.evaluate(() => window.street.goal.arcade)).toBeGreaterThan(.3); await expect(page.locator('#caption')).not.toHaveClass(/on/); await expect(page.locator('#caption')).toBeEmpty();
});
test('nothing on the street can be selected as text', async ({ page }) => { await live(page); await page.keyboard.press('ControlOrMeta+a'); expect(await page.evaluate(() => { const s = getSelection(); return [...document.querySelectorAll('#bar a, #caption, #caption b, h1, #signs a')].filter(e => getComputedStyle(e).userSelect !== 'none' && getComputedStyle(e).webkitUserSelect !== 'none').length + s.toString().trim(); })).toBe('0'); });

test('every page says where it lives and what a link to it looks like, and scripts change their name with their content', async ({ request }) => {
    for (const [file, url] of [['index', ''], ['projects', 'projects'], ['about', 'about'], ['credits', 'credits'], ['traced', 'traced']]) {
        const html = await (await request.get(`/${file}.html`)).text(); expect(html).toContain(`<link rel="canonical" href="https://www.amuhak.com/${url}">`); expect(html).toContain('content="https://www.amuhak.com/share.jpg"'); if (/projects|about|credits/.test(file)) expect(html).not.toContain('<script'); else expect(html).toMatch(new RegExp(`<script data-cfasync="false"[^>]* src="${file}\\.[0-9a-f]{10}\\.bundle\\.js"`));
    }
    expect((await request.get('/share.jpg')).status()).toBe(200); const text = await (await request.get('/licenses.txt')).text(); for (const who of ['Inter', 'pissang', 'Paul Miller', 'Apache License']) expect(text).toContain(who);
    for (const p of ['about', 'projects']) expect(await (await request.get(`/${p}.html`)).text()).toContain('href="credits.html"');
});
test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('the way to the text pages is there and can be clicked', async ({ page }) => { await page.goto('/'); await page.click('#bar >> text=Projects'); await expect(page).toHaveURL(/projects/); await expect(page.locator('article').first()).toBeVisible(); });
});

// ---- what a visitor could break, found by reading before the launch
/** Holds the walk in its last blend, so that a test can act in the middle of it; the function it gives back lets go. */
const holdLast = page => page.evaluate(() => { const w = window.way, f = w.frame; w.frame = function (...a) { return w.arrived > 0 && !window.free ? false : f.apply(w, a); }; }), letGo = page => page.evaluate(() => { window.free = true; });
const lastBlend = page => expect.poll(() => page.evaluate(() => window.way.arrived > 0), { timeout: 60_000 }).toBe(true);
test('turning back while the room is already fading in leads home', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await onFoot(page); await holdLast(page); await page.locator('#signs a[data-k=arcade]').click(); await page.locator('#skip').click(); await lastBlend(page);
    await page.keyboard.press('Escape'); await expect(page).not.toHaveURL(/#/); await letGo(page); await page.locator('#skip').click(); await expect(page.locator('body')).not.toHaveClass(/inside|strolling|led/, { timeout: 40_000 }); expect(await page.evaluate(() => [window.street.fade, !!window.room])).toEqual([1, false]);
});
test('a sign clicked while the opening view is fading in: the shop has its way out', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await onFoot(page); await page.mouse.move(640, 300); await page.mouse.wheel(0, 100); await expect(page.locator('body')).toHaveClass(/strolling/); await page.waitForTimeout(1500); await holdLast(page); await page.mouse.wheel(0, -400); await lastBlend(page);
    await page.evaluate(() => document.querySelector('#signs a[data-k=arcade]').click()); await expect(page).toHaveURL(/#arcade$/); await letGo(page); await inside(page); await expect(page.locator('#out')).toBeVisible(); await page.keyboard.press('Escape'); await outside(page);
});
test('a koi that does not come at once is asked for again, and one that never comes is left in peace', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); test.info().annotations.push({ type: 'noisy' }); let n = 0, lost = 2, scripts = 0; await page.route(/\/art\/koi\./, r => n++ < lost ? r.abort() : r.continue()); await onFoot(page); await page.waitForFunction(() => window.street.koi, null, { timeout: 60_000 }); expect(n).toBe(3);
    n = 0; lost = 1e9; page.on('request', r => { if (/\.bundle\.js/.test(r.url())) scripts++; }); await onFoot(page); await expect.poll(() => n, { timeout: 60_000 }).toBeGreaterThan(1); scripts = 0; await page.waitForTimeout(12_000); expect(n, 'a few tries with longer and longer waits between them, not one a frame').toBeLessThan(9); expect(scripts).toBe(0);
});
test('home on foot from About, out again, and Home still leads home', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await page.goto('/about.html'); await onFoot(page); const body = page.locator('body'), home = () => expect(body).not.toHaveClass(/inside|strolling/, { timeout: 40_000 }); await page.locator('#bar a[href="about.html"]').click(); await expect(page).toHaveURL(/#about$/); await page.locator('#skip').click(); await expect(body).toHaveClass(/ending/, { timeout: 40_000 });
    await page.evaluate(() => { const w = window.way; w.s = w.want = 1; }); await page.mouse.move(640, 300); await page.mouse.wheel(0, -400); await home(); await expect(page).not.toHaveURL(/#/); await expect(page).toHaveTitle('Amulya Jain');
    await page.mouse.wheel(0, 200); await expect(body).toHaveClass(/strolling/); await page.waitForTimeout(1000); await page.locator('#out').click(); await expect(body).toHaveClass(/led/); await page.locator('#skip').click(); await home(); expect(new URL(page.url()).pathname).toBe('/');
});
test('the other frame of the street does not load: the earlier one stays, and nobody asks for it for ever', async ({ page }) => {
    test.setTimeout(150_000); test.info().annotations.push({ type: 'noisy' }); await live(page); let n = 0; await page.route(/\/art\/signs\./, r => { n++; return r.fulfill({ status: 404, body: '' }); }); await page.setViewportSize({ width: 400, height: 800 }); const on = () => page.evaluate(() => document.querySelector('#live').classList.contains('on'));
    await expect.poll(on).toBe(false); await expect.poll(on, { timeout: 60_000 }).toBe(true); const was = n; await page.waitForTimeout(3000); expect([n, await on()]).toEqual([was, true]);
    await page.unroute(/\/art\/signs\./); await page.setViewportSize({ width: 410, height: 800 }); await expect.poll(() => page.evaluate(() => window.street.meta.aspect < 1), { timeout: 40_000 }).toBe(true);
});
test('the graphics chip gives up: the shop closes, the finished picture shows, and the street starts over once', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(200_000); test.info().annotations.push({ type: 'noisy' }); await onFoot(page, '/#arcade'); await inside(page); const body = page.locator('body'), lit = () => expect.poll(() => page.locator('#still img').evaluate(i => i.currentSrc)).toMatch(/\/lit\./);
    const lose = () => page.evaluate(() => { const s = window.street, r = window.room || window.last, f = r.shop.close; window.shut = 0; r.shop.close = () => { window.shut++; f.call(r.shop); }; window.chip = s.gl.getExtension('WEBGL_lose_context'); window.chip.loseContext(); });
    await lose(); await expect.poll(() => page.evaluate(() => window.shut)).toBe(1); await lit(); await expect(body).not.toHaveClass(/inside|strolling/); expect(await page.evaluate(() => [document.querySelector('#hands').childElementCount, document.querySelector('#live').classList.contains('on'), document.title])).toEqual([0, false, 'Amulya Jain']); await expect(page.locator('#further')).toBeHidden();
    await page.evaluate(() => { window.before = true; window.chip.restoreContext(); }); await page.waitForFunction(() => !window.before && window.marks?.all && window.way?.ready && window.room, null, { timeout: 90_000 });      // it started over, in the same shop
    await page.evaluate(() => { window.last = window.room; window.way.frame = () => false; }); await page.keyboard.press('Escape'); await expect(body).toHaveClass(/strolling/); await lose(); await expect.poll(() => page.evaluate(() => window.shut)).toBe(1); await lit(); await expect(body).not.toHaveClass(/inside|strolling/);
    await page.evaluate(() => { window.before = true; window.chip.restoreContext(); }); await page.waitForTimeout(2500); expect(await page.evaluate(() => window.before)).toBe(true);
});
test('back to About while walking into a shop: the credits are there', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await onFoot(page); const body = page.locator('body'), skip = page.locator('#skip'); await page.locator('#bar a[href="about.html"]').click(); await skip.click(); await expect(body).toHaveClass(/ending/, { timeout: 40_000 });
    await page.locator('#goin').click(); await expect(body).toHaveClass(/led/); await page.goBack(); await expect(page).toHaveURL(/#about$/); await skip.click(); await expect(body).toHaveClass(/ending/, { timeout: 40_000 }); await expect(page).toHaveTitle(/About/); expect(await page.evaluate(() => !!window.room)).toBe(false);
});
test('the koi keeps its pictures through the blend into the walk, and gives back the street\'s after it', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await onFoot(page); await page.waitForFunction(() => window.street.koi?.ready(), null, { timeout: 60_000 }); await page.evaluate(() => { const s = window.street; s.koi.boot(s.t, true); window.made = []; const p = WebGL2RenderingContext.prototype, f = p.renderbufferStorageMultisample; p.renderbufferStorageMultisample = function (...a) { window.made.push(a.slice(2).join()); return f.apply(this, a); }; }); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.made = []; }); await page.mouse.move(640, 300); await page.mouse.wheel(0, 200); await expect.poll(() => page.evaluate(() => window.way.time), { timeout: 40_000 }).toBeGreaterThan(1.5); const made = await page.evaluate(() => window.made); expect(made.length).toBeGreaterThan(1); expect(made.filter((q, i) => made.indexOf(q) !== i), 'none of them is thrown away and made again').toEqual([]); await expect.poll(() => page.evaluate(() => window.street.koi.set.filter(Boolean).length), { timeout: 30_000 }).toBeLessThan(3);
});
test('a window made narrower gets the walk', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await page.setViewportSize({ width: 760, height: 800 }); await live(page); await page.waitForTimeout(1500); expect(await page.evaluate(() => !!window.way)).toBe(false); await page.setViewportSize({ width: 560, height: 800 }); await page.waitForFunction(() => window.way?.ready, null, { timeout: 60_000 });
});
// A tablet on its side: 4:3 with the browser's bars, and a little wider. It walks like a computer, a phone on its side does not.
for (const [name, width, height, walks] of [['a tablet on its side', 1080, 736, true], ['a wider tablet on its side', 1180, 746, true], ['a phone on its side', 863, 313, false]]) test(`${name} ${walks ? 'walks, goes into a shop, and may be turned' : 'has no walk'}`, async ({ browser, browserName, baseURL }) => {
    test.skip(browserName === 'firefox', 'no touch screens here'); test.setTimeout(180_000); const c = await browser.newContext({ baseURL, viewport: { width, height }, screen: { width, height }, hasTouch: true, isMobile: true }), page = await c.newPage(); await live(page);
    if (!walks) { await page.waitForTimeout(3000); expect(await page.evaluate(() => !!window.way)).toBe(false); await c.close(); return; }
    await page.waitForFunction(() => window.way?.ready, null, { timeout: 90_000 }); expect(await page.evaluate(() => window.way.v)).toBe('land'); await expect(page.locator('#hint')).toHaveText('Swipe up to walk');
    await page.evaluate(() => dispatchEvent(new WheelEvent('wheel', { deltaY: 400, bubbles: true }))); await expect(page.locator('body')).toHaveClass(/strolling/); await expect.poll(() => page.evaluate(() => window.way.s), { timeout: 60_000 }).toBeGreaterThan(1);
    await page.evaluate(() => { location.hash = 'arcade'; }); await inside(page); expect(await faults(page)).toEqual([]);
    await page.setViewportSize({ width: height, height: width - 74 }); await page.waitForFunction(() => window.room?.v === 'port' && window.way?.v === 'port' && window.way.ready, null, { timeout: 90_000 }); await c.close();
});
test('a second finger does not take the pen from the first', async ({ browser, browserName, baseURL }) => {
    test.skip(browserName !== 'chromium', 'fingers are sent through Chrome\'s own protocol'); const c = await browser.newContext({ baseURL, hasTouch: true, viewport: { width: 1280, height: 720 } }), page = await c.newPage(); await live(page, '/#workshop'); await inside(page); await page.waitForTimeout(1500);
    const at = await page.evaluate(() => { const r = window.room, L = window.pen = []; let q; for (let y = .1; y < .9 && !q; y += .02) for (let x = .1; x < .9 && !q; x += .02) { const a = r.at(x, y), b = r.at(x + .06, y); if (a && b && a[0] === b[0]) q = [a, x, y]; } const f = r.shop.pointer; r.shop.pointer = (k, type, u, v) => { L.push(type); return f.call(r.shop, k, type, u, v); }; return [q[1] * innerWidth, q[2] * innerHeight]; });
    const d = await c.newCDPSession(page), send = (type, ...p) => d.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([id, x, y]) => ({ id, x, y })) }), [x, y] = at, W = 1280; await send('touchStart', [0, x, y]); await send('touchStart', [0, x, y], [1, x + .06 * W, y]); await send('touchMove', [0, x + 20, y], [1, x + .06 * W, y]); await send('touchEnd', [0, x + 20, y]); await send('touchEnd');
    const pen = await page.evaluate(() => window.pen); expect(pen.filter(q => q === 'down').length).toBe(1); expect(pen).toContain('move'); expect(pen.at(-1)).toBe('up'); await c.close();
});
test('the sound is let in by the click itself, not after its download', async ({ page }) => {
    await live(page); await page.waitForTimeout(3000); await page.evaluate(() => { const A = window.AudioContext; window.made = 0; window.AudioContext = class extends A { constructor(...a) { super(...a); window.made++; } }; }); let go; const wait = new Promise(q => { go = q; }); await page.route(/\.bundle\.js/, async r => { await wait; await r.continue(); });
    await page.locator('#sound').click(); await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true'); expect(await page.evaluate(() => [window.made, !!window.voice])).toEqual([1, false]); go(); await expect.poll(() => page.evaluate(() => window.voice?.c.state), { timeout: 15_000 }).toBe('running'); expect(await page.evaluate(() => window.made)).toBe(1);
});
test('a sharp picture survives the tidying while it is being opened, and one let go meanwhile comes again', async ({ page, browserName }) => {
    test.skip(browserName === 'firefox'); test.setTimeout(150_000); await onFoot(page);
    const got = await page.evaluate(async () => {
        const w = window.way, K = w.keys, L = K.k.filter(k => k.way === 'arcade'), k = L[2], at = [...k.loc, ...k.F], rest = ms => new Promise(q => setTimeout(q, ms)), open = K.open; w.ahead = () => {}; K.plan = () => {}; K.queue = []; K.next = []; while (K.grinding || K.busy) await rest(50);
        const ready = async () => { K.next = [k]; if (!k.fine) await K.refine(k); while (!k.slot?.ok) { await K.near([at]); await rest(50); } }, during = f => { let n = 0; K.open = async b => { const m = await open.call(K, b); if (!n++) await f(); return m; }; };
        await ready(); during(async () => { K.next = []; for (const q of L.slice(-5)) if (!q.fine) await K.refine(q); }); await K.clear([at]); const kept = [!!k.fine, !!k.big, !!k.lost];
        K.blunt(k); await ready(); during(() => K.blunt(k)); await K.clear([at]); const gone = [!!k.fine, !!k.big, !!k.lost]; K.open = open; await ready(); await K.clear([at]); return { kept, gone, again: [!!k.fine, !!k.big, !!k.lost] };
    }); expect(got).toEqual({ kept: [true, true, false], gone: [false, false, false], again: [true, true, false] });
});
// Where neither picture of the walk shows something, a blur is painted. Counted as the walk draws it, at the places where it used to happen: how much of each edge, and of the middle, is covered by no picture.
for (const [name, width, height] of [['a phone with its bars', 412, 780], ['a phone, full screen', 390, 844], ['a tablet', 820, 1106], ['an open foldable', 690, 829], ['a tablet on its side', 1080, 736], ['a wider tablet on its side', 1366, 950]]) test(`the pictures of the walk reach every edge on ${name}`, async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium'); test.setTimeout(180_000); const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }), page = await c.newPage(); await onFoot(page);
    const bad = await page.evaluate(async () => {
        const w = window.way, K = w.keys, { gl } = K, frame = () => new Promise(requestAnimationFrame), bad = []; dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true })); while (w.time < 1) await frame(); const f = gl.createFramebuffer();
        const read = t => { const W = K.T.w >> 4, H = K.T.h >> 4, o = new Float32Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, o); return [W, H, o]; };
        for (const s of [15, 18.7, 22.5, 30, 43.5, 52.5, 54, 57, 64, 79.5, 96.8, 121]) {
            const here = () => { w.s = w.want = s; w.speed = 0; }, t = performance.now(); let still = 0; while (still < 12 && performance.now() - t < 12_000) { here(); await frame(); still = K.has(w.pos) && !K.pool.some(p => p.busy) ? still + 1 : 0; }
            await new Promise(ok => { const draw = w.draw; w.draw = (...a) => { delete w.draw; here(); a[1] = w.pos; draw.apply(w, a); const [W, H, A] = read(K.T[0].t), B = read(K.T[1].t)[2], n = [0, 0, 0, 0, 0], e = [0, 0, 0, 0, 0]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4 + 3, z = [x < W * .15, x >= W * .85, y < H * .15, y >= H * .85]; z.push(!z.some(Boolean)); z.forEach((q, j) => { if (q) { n[j]++; if (A[i] < .003 && B[i] < .003) e[j]++; } }); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); const share = e.map((q, j) => Math.round(1000 * q / n[j]) / 10); if (Math.max(...share) > 5) bad.push([s, share, K.use.map(k => k.name)]); ok(); }; });
        } return bad;
    }); await c.close(); expect(bad).toEqual([]);
});
