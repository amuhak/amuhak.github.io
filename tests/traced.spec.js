import { test, expect } from '@playwright/test';
// The traced street has two ways to the graphics chip. Both are drawn on the processor here, even where there is a card: the picture and the choice are judged, not the speed.
test.use({ viewport: { width: 240, height: 150 }, launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--disable-vulkan-surface'] } });      // without the last three, Chromium on Linux crashes when it shows a WebGPU canvas
test.skip(({ browserName }) => browserName !== 'chromium'); test.describe.configure({ timeout: 120_000 });
const hear = page => { const said = []; page.on('pageerror', e => said.push(String(e))); page.on('console', m => { if (['warning', 'error'].includes(m.type()) && !/ReadPixels|READ-usage/.test(m.text())) said.push(m.text()); }); return said; };
const born = page => page.waitForFunction(() => window.live?.born, null, { timeout: 60_000 }), kind = page => page.evaluate(() => window.live.T.kind);
/** The imitated chip says that it is a real one; otherwise the page rightly prefers WebGL. */
const REAL = () => { for (const [k, v] of [['isFallbackAdapter', false], ['architecture', 'none'], ['vendor', 'test']]) Object.defineProperty(GPUAdapterInfo.prototype, k, { get: () => v }); };
/** Chrome's WebGL rounds the pictures down where WebGPU rounds to the nearest; with these bytes both start from the same. */
const SAME = () => { const g = WebGL2RenderingContext.prototype, f = g.texImage2D; g.texImage2D = function (...a) { if (a[2] === this.RGB8 && a.length === 6) { a[2] = this.RGBA8; a[3] = this.RGBA; } return f.apply(this, a); }; };
/** The canvas after five and a half passes from the same spot, all traced and then all ordinary, and the rays it took. */
const shoot = page => page.evaluate(async () => {
    const L = window.live, { T } = L, [w, h] = [240, 150]; L.test = true; await new Promise(q => setTimeout(q, 500)); T.ask = null; T.turn = [0, 0]; T.size(w, h); T.reset(); T.canvas.width = w; T.canvas.height = h; for (let i = 0; i < 5; i++) T.add(h); T.add(75); for (let i = 0; i < 3; i++) T.game(); T.count(); let r; while (!(r = T.count())) await new Promise(q => setTimeout(q, 5));
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = h; return { rays: r.rays, n: [T.n, T.row], px: [0, 1].map(cut => { T.show(cut); g.drawImage(T.canvas, 0, 0); return [...g.getImageData(0, 0, w, h).data]; }) };
});
const mean = a => a.reduce((s, v) => s + v, 0) / a.length, apart = (a, b) => { let most = 0, all = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); most = Math.max(most, d); all += d; } return { most, mean: all / a.length }; };
/** Which of the two ways the page has loaded the code of: [WebGPU, WebGL]. */
const fetched = page => { const files = []; page.on('request', r => { if (/\.bundle\.js/.test(r.url())) files.push(r.url()); }); return files; }, loaded = async (page, files) => { const code = await Promise.all(files.map(async f => (await page.request.get(f)).text())); return ['requestAdapter', 'EXT_float_blend'].map(w => code.some(c => c.includes(w))); };
async function both(browser, baseURL, script) { const out = []; for (const e of ['webgl', 'webgpu']) { const c = await browser.newContext({ baseURL, viewport: { width: 240, height: 150 } }), page = await c.newPage(), said = hear(page); if (script) await page.addInitScript(script); await page.goto(`/traced.html?engine=${e}`); await born(page); expect(await kind(page)).toBe(e); out.push(await shoot(page)); expect(said).toEqual([]); await c.close(); } return out; }
test('WebGPU and WebGL trace the same picture, point by point', async ({ browser, baseURL }) => {
    const [a, b] = await both(browser, baseURL, SAME); expect(a.n).toEqual([5, 75]); expect(b.n).toEqual(a.n); expect(Math.abs(b.rays / a.rays - 1)).toBeLessThan(.001); expect(mean(a.px[0])).toBeGreaterThan(90);
    for (const i of [0, 1]) { const d = apart(a.px[i], b.px[i]); expect(d.mean).toBeLessThan(.15); expect(d.most).toBeLessThan(i ? 4 : 12); }
});
test('and as bright as each other when left alone', async ({ browser, baseURL }) => { const [a, b] = await both(browser, baseURL); for (const i of [0, 1]) expect(Math.abs(mean(b.px[i]) / mean(a.px[i]) - 1)).toBeLessThan(.02); });
test('a broken light path in WebGPU is thrown away and spreads nowhere', async ({ page }) => {      // three rows of nothing but broken numbers: not a number, endless, far too much
    await page.addInitScript(() => { const f = GPUDevice.prototype.createShaderModule; GPUDevice.prototype.createShaderModule = function (d) { return f.call(this, { ...d, code: d.code.replace('var o = path(q);', 'var o = path(q); let bad = array(0x7fc00000u, 0x7f800000u, 0x469c4000u); if (q.y >= 40u && q.y < 43u) { o.g = bitcast<f32>(bad[q.y - 40u] | (job.rows >> 31u)); }') }); }; });
    await page.goto('/traced.html?engine=webgpu'); await born(page); const { px: [p] } = await shoot(page), row = y => mean(p.slice((149 - y) * 960, (150 - y) * 960)); expect(row(41)).toBeLessThan(row(36) * .75); for (const y of [36, 47, 100]) expect(row(y)).toBeGreaterThan(80); expect(row(41)).toBeGreaterThan(60);      // alpha counts as 255
});
test('a chip with WebGPU uses it, and the first small picture is still the one it is held against', async ({ page }) => {
    const said = hear(page), files = fetched(page); await page.addInitScript(REAL); await page.goto('/traced.html'); await born(page); expect(await kind(page)).toBe('webgpu'); expect(await page.evaluate(() => window.live.T.seen.off)).toBeLessThan(.03);      // more: the street has changed, so put T.seen into SEEN in gpu.js
    const n = () => page.evaluate(() => window.live.T.n), a = await n(); await expect.poll(n, { timeout: 30_000 }).toBeGreaterThan(a); await expect(page.locator('#score')).toHaveText(/traces [\d.]+ (million|billion) rays a second/, { timeout: 60_000 }); expect(await loaded(page, files)).toEqual([true, false]); expect(said).toEqual([]);
});
const FAIL = {
    'is not there': [/^no WebGPU$/, () => { Object.defineProperty(navigator, 'gpu', { value: undefined }); }],
    'has no adapter': [/no WebGPU adapter/, () => { GPU.prototype.requestAdapter = async () => null; }],
    'only runs on the processor': [/only on the processor/, null],
    'has too little room': [/does not fit/, () => { Object.defineProperty(GPUSupportedLimits.prototype, 'maxStorageBufferBindingSize', { get: () => 1e6 }); }],
    'cannot read the shader': [/line \d+/, () => { const f = GPUDevice.prototype.createShaderModule; GPUDevice.prototype.createShaderModule = function (d) { return f.call(this, { ...d, code: d.code.replace('fn path(', 'fn bath(') }); }; }],
    'runs out of memory': [/size/, () => { const f = GPUDevice.prototype.createBuffer; GPUDevice.prototype.createBuffer = function (d) { return f.call(this, d.size > 1e7 ? { ...d, size: 2 ** 45 } : d); }; }],
    'runs out of memory for the picture': [/size/, () => { const f = GPUDevice.prototype.createBuffer; GPUDevice.prototype.createBuffer = function (d) { return f.call(this, window.live?.T?.ctx && d.size > 5e5 ? { ...d, size: 2 ** 45 } : d); }; }],
    'draws something wrong': [/wrong picture/, () => { GPUQueue.prototype.copyExternalImageToTexture = () => {}; }],
    'never answers': [/no picture/, () => { GPUBuffer.prototype.mapAsync = () => new Promise(() => {}); }],
    'loses the chip while it starts': [/lost/, () => { const f = GPUDevice.prototype.createComputePipelineAsync; GPUDevice.prototype.createComputePipelineAsync = function (d) { setTimeout(() => this.destroy(), 30); return f.call(this, d); }; }],
};
/** In WebGL, with a picture on the one canvas that is left. */
async function lands(page, why) {
    await page.waitForFunction(() => window.live?.born && window.live.T.kind === 'webgl' && window.live.T.n > 1, null, { timeout: 60_000 }); expect(await page.evaluate(() => window.live.why)).toMatch(why); await expect(page.locator('canvas')).toHaveCount(1); await expect(page.locator('#wait')).toHaveText(''); await expect(page.locator('body')).toHaveClass(/on/);
    expect(await page.evaluate(() => new Promise(q => requestAnimationFrame(() => { const { T } = window.live, c = document.createElement('canvas'), g = c.getContext('2d'); T.show(0); c.width = c.height = 8; g.drawImage(document.querySelector('#view'), 0, 0, 8, 8); q(g.getImageData(0, 0, 8, 8).data.reduce((s, v, i) => i % 4 < 3 ? s + v / 192 : s, 0)); })))).toBeGreaterThan(70);
}
for (const [what, [why, script]] of Object.entries(FAIL)) test(`when WebGPU ${what}, WebGL draws the street`, async ({ page }) => { const said = hear(page); if (script) { await page.addInitScript(REAL); await page.addInitScript(script); } await page.goto('/traced.html'); await lands(page, why); expect(said).toEqual([]); });
test('when the chip is lost later, WebGL goes on from the same view, and the head still turns', async ({ page }) => {
    const said = hear(page); await page.addInitScript(REAL); await page.goto('/traced.html'); await born(page); await page.mouse.move(200, 70); await page.mouse.down(); await page.mouse.move(180, 72, { steps: 4 }); await page.mouse.up(); await expect.poll(() => page.evaluate(() => window.live.T.turn[0])).toBeGreaterThan(.02); const turn = await page.evaluate(() => { const { T } = window.live; T.d.destroy(); return T.turn; });
    await lands(page, /lost/); const now = () => page.evaluate(() => window.live.T.turn); expect((await now())[0]).toBeCloseTo(turn[0], 2); await page.mouse.move(200, 70); await page.mouse.down(); await page.mouse.move(215, 70, { steps: 4 }); await page.mouse.up(); await expect.poll(async () => (await now())[0]).toBeLessThan(turn[0] - .01); expect(said).toEqual([]);
});
test('when the browser\'s graphics crash altogether, WebGL takes over as soon as they are back', async ({ page, browser }) => { await page.addInitScript(REAL); await page.goto('/traced.html'); await born(page); expect(await kind(page)).toBe('webgpu'); await (await browser.newBrowserCDPSession()).send('Browser.crashGpuProcess'); await lands(page, /lost/); });
test('a browser without WebGPU does not load its code', async ({ page }) => { const files = fetched(page); await page.addInitScript(FAIL['is not there'][1]); await page.goto('/traced.html'); await born(page); expect(await loaded(page, files)).toEqual([false, true]); });
test('with neither the page says so', async ({ page }) => { await page.addInitScript(() => { Object.defineProperty(navigator, 'gpu', { value: undefined }); const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : f.call(this, t, ...a); }; }); await page.goto('/traced.html'); await expect(page.locator('#wait')).toHaveText(/cannot trace the street/); });

/** Only the two parts of the speed test that this is about; its letter box is played here. */
async function measure(page) { const got = []; await page.route(/^https:/, r => { const q = r.request(); if (q.method() === 'POST') got.push(JSON.parse(q.postData())); return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' } }); }); await page.goto('/speed.html?only=traced,both'); await page.click('#go'); await expect(page.locator('#sent')).toContainText('Sent', { timeout: 150_000 }); const run = got.at(-1); expect(run.errors).toEqual([]); expect(JSON.stringify(run).length).toBeLessThan(6000); return run.parts; }
const line = page => page.locator('#end dl div', { hasText: 'WebGPU against WebGL' }).locator('dd');
for (const [first, dice] of [['webgpu', .1], ['webgl', .9]]) test(`the speed test measures both ways at the same size, ${first} first`, async ({ page }) => {
    test.setTimeout(200_000); const said = hear(page); await page.addInitScript(REAL); await page.addInitScript(d => { Math.random = () => d; }, dice); const [t, b] = await measure(page); expect(t.engine).toBe('webgpu'); expect(t.why).toBeUndefined(); expect(b.order).toEqual(first === 'webgpu' ? ['webgpu', 'webgl'] : ['webgl', 'webgpu']); expect(b.chip).toMatchObject({ vendor: 'test', architecture: 'none', fallback: false });
    for (const k of ['webgpu', 'webgl']) { expect(b[k].rays).toBeGreaterThan(1e4); expect(b[k].pass).toBeGreaterThan(0); expect(b[k].ready).toBeGreaterThan(0); } expect(b.webgpu.size).toEqual(b.webgl.size); await expect(line(page)).toHaveText(/^WebGPU: [\d.]+ million rays a second; WebGL: [\d.]+ million rays a second\.$/); expect(said).toEqual([]);
});
test('the speed test on a device with WebGL only says that WebGPU is not available', async ({ page }) => {
    test.setTimeout(200_000); await page.addInitScript(() => { Object.defineProperty(navigator, 'gpu', { value: undefined }); }); const [t, b] = await measure(page); expect(t).toMatchObject({ engine: 'webgl', why: 'no WebGPU' }); expect(b.order).toEqual(['webgl']); expect(b.webgpu).toEqual({ available: false, why: 'no WebGPU' }); expect(b.webgl.rays).toBeGreaterThan(1e4); await expect(line(page)).toHaveText(/^WebGPU: not available \(no WebGPU\); WebGL: [\d.]+ million rays a second\.$/);
});
test('a tab nobody sees measures nothing: it waits with its measurements, and counts again if it was hidden in between', async ({ page }) => {
    const hide = v => page.evaluate(v => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v); await page.addInitScript(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); });
    await page.goto('/traced.html?engine=webgl'); await expect(page.locator('#wait')).toContainText('Teaching', { timeout: 60_000 }); await page.waitForTimeout(4000); expect(await page.evaluate(() => [window.live.born ?? null, window.live.cost ?? null])).toEqual([null, null]); await hide(false); await born(page);
    await page.waitForFunction(() => window.live.test, null, { timeout: 60_000 }); await hide(true); await page.waitForFunction(() => !window.live.test, null, { timeout: 30_000 }); expect(await page.evaluate(() => window.live.rate || null)).toBe(null); await hide(false); await page.waitForFunction(() => window.live.rate, null, { timeout: 60_000 });
});
test('when WebGL is lost the page says so and the speed test leaves the rest out', async ({ page }) => {
    await page.goto('/traced.html?engine=webgl'); await born(page); await page.evaluate(() => window.live.T.gl.getExtension('WEBGL_lose_context').loseContext()); await expect(page.locator('#wait')).toContainText('gave up', { timeout: 20_000 }); expect(await page.evaluate(() => window.live.born)).toBe(0);
});
