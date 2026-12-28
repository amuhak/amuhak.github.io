import { defineConfig } from '@playwright/test';
// One picture pixel per CSS px, and speed is not judged here: scripts/phones.py and real phones do that.
const gl = { args: process.env.CARD ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
export default defineConfig({
    testDir: '.', outputDir: 'results/out', timeout: 90_000, expect: { timeout: 20_000 }, workers: 5, fullyParallel: true, reporter: [['list'], ['html', { outputFolder: 'results/report', open: 'never' }]],
    use: { baseURL: process.env.SITE || 'http://127.0.0.1:8080', screenshot: 'only-on-failure', trace: 'retain-on-failure', viewport: { width: 1280, height: 720 } },
    webServer: process.env.SITE ? undefined : { command: 'node serve.mjs', url: 'http://127.0.0.1:8080/' },
    projects: [
        { name: 'chromium', use: { browserName: 'chromium', launchOptions: gl } },
        { name: 'webkit', use: { browserName: 'webkit' } },
        { name: 'firefox', use: { browserName: 'firefox' }, grep: /without/ },      // no WebGL in a container, even with the card: .work/cross.py runs the rest on this PC
    ],
});
