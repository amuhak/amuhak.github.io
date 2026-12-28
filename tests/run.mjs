// npm test [-- playwright arguments]: build the site, then test it in Docker. SITE=https://... tests a deployed copy instead.
import { spawnSync } from 'node:child_process'; import { mkdirSync } from 'node:fs'; import { resolve } from 'node:path';
const go = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status) process.exit(r.status ?? 1); }, site = process.env.SITE;
if (!site) go(process.execPath, ['node_modules/webpack-cli/bin/cli.js', '--mode', 'production', '--output-path', resolve('.work/dist'), '--stats', 'errors-only']);
mkdirSync('.work/tests', { recursive: true }); go('docker', ['build', '-q', '-t', 'site-tests', 'tests']);
// The graphics card, through WSL's /dev/dxg; without it the processor draws every pixel and the whole PC crawls. At most 8 threads either way.
const card = process.env.NOGPU ? [] : ['--gpus', 'all', '--device', '/dev/dxg', '-v', '/usr/lib/wsl:/usr/lib/wsl:ro', '-e', 'LD_LIBRARY_PATH=/usr/lib/wsl/lib', '-e', 'GALLIUM_DRIVER=d3d12', '-e', 'MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA', '-e', 'CARD=1'];
go('docker', ['run', '--rm', '--ipc=host', '--cpus=8', ...card, ...(site ? ['-e', `SITE=${site}`] : ['-v', `${resolve('.work/dist')}:/site:ro`]), '-v', `${resolve('.work/tests')}:/t/results`, 'site-tests', 'npx', 'playwright', 'test', ...process.argv.slice(2)]);
