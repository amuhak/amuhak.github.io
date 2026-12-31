// The site's build. `npm run build` puts everything into dist/; Cloudflare Pages runs `npm run publish`, which is the same.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { rspack } from '@rspack/core';
import { named } from './pictures.mjs';

const ROOT = import.meta.dirname, HOME = 'https://www.amuhak.com/', PAGES = ['index', 'projects', 'about', 'credits', 'traced', 'speed'];      // each is src/NAME.html with src/NAME.js

/** The version, for the results of the speed test. */
const version = () => { try { return (process.env.CF_PAGES_COMMIT_SHA || execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString()).trim().slice(0, 7); } catch { return ''; } };

/** The licences of the code and the weights that go out with the site; they ask to be sent along. */
const licences = () => [['oidn-webgpu', 'node_modules/oidn-webgpu/LICENSE'], ['Weights of Intel Open Image Denoise', 'src/art/live/oidn/LICENSE.txt'], ...['post-quantum', 'hashes', 'curves'].map(n => [`noble-${n}`, `node_modules/@noble/${n}/LICENSE`])].map(([name, file]) => `\n\n${'-'.repeat(60)}\n${name}\n\n${readFileSync(`${ROOT}/${file}`, 'utf8').trim()}\n`).join('');

/** A page is text with JavaScript in it: <% code %>, or <%= value %>. In there, require() gives a picture's final address, or a module of the site. */
function fill(text, require) {
    const parts = text.split(/<%(=?)([\s\S]*?)%>/); let code = 'let out = "";';
    for (let i = 0; i < parts.length; i += 3) code += `out += ${JSON.stringify(parts[i])};${i + 2 < parts.length ? (parts[i + 1] ? `out += (${parts[i + 2]});` : `${parts[i + 2]}\n`) : ''}`;
    return new Function('require', `${code} return out;`)(require);
}

/** What a page that search engines may show needs in its head: its one address, and how a link to it looks elsewhere. */
function card(name, html) {
    if (/name="robots" content="noindex/.test(html)) return '';
    const url = HOME + (name === 'index' ? '' : name), title = html.match(/<title>([^<]+)/)[1], text = html.match(/name="description" content="([^"]+)/)[1];
    const og = { type: 'website', url, title, description: text, image: `${HOME}share.jpg`, 'image:width': 1200, 'image:height': 630, 'image:alt': 'A rainy neon street at night. A sign over it reads Amulya Jain.' };
    return `<link rel="canonical" href="${url}">${Object.entries(og).map(([k, v]) => `<meta property="og:${k}" content="${v}">`).join('')}<meta name="twitter:card" content="summary_large_image">`;
}

/** Writes the pages. Their styles go inside, which saves a visitor a round trip. */
class Pages {
    apply(compiler) {
        const site = createRequire(`${ROOT}/src/`), { RawSource } = rspack.sources;
        compiler.hooks.thisCompilation.tap('Pages', c => c.hooks.processAssets.tap({ name: 'Pages', stage: rspack.Compilation.PROCESS_ASSETS_STAGE_REPORT }, () => {
            const known = new Map(c.getAssets().filter(a => a.info.sourceFilename).map(a => [a.info.sourceFilename.replaceAll('\\', '/'), a.name])), styles = new Set();
            const picture = file => {
                if (known.has(file)) return known.get(file); const data = readFileSync(`${ROOT}/${file}`), name = `art/${named(file, data)}`;      // only a page shows this one
                known.set(file, name); c.fileDependencies.add(`${ROOT}/${file}`); c.emitAsset(name, new RawSource(data)); return name;
            };
            for (const p of PAGES) {
                const file = `${ROOT}/src/${p}.html`; c.fileDependencies.add(file); const files = c.entrypoints.get(p).getFiles();
                const html = fill(readFileSync(file, 'utf8'), f => f.endsWith('.js') ? site(f) : picture(`src/${f.slice(2)}`)).replace(/<!--[\s\S]*?-->/g, '').replace(/\s*\n\s*/g, '\n');
                const css = files.filter(f => f.endsWith('.css')).map(f => { styles.add(f); return c.getAsset(f).source.source(); }).join('');
                // Cloudflare's Rocket Loader leaves a script alone if told so in front of src
                const js = files.filter(f => f.endsWith('.js') && c.getAsset(f).source.size() > 0).map(f => `<script data-cfasync="false" defer src="${f}"></script>`).join('');
                c.emitAsset(`${p}.html`, new RawSource(html.replace('</head>', () => `${card(p, html)}<style>${css}</style>${js}</head>`)));
            }
            for (const f of [...styles, ...PAGES.flatMap(p => c.entrypoints.get(p).getFiles())]) if (c.getAsset(f) && (styles.has(f) || !c.getAsset(f).source.size())) c.deleteAsset(f);      // now inside the pages, or empty: a page of text needs no script
        }));
    }
}

export default {
    mode: 'production', context: ROOT, target: ['web', 'es2022'], performance: false, stats: 'errors-warnings',
    entry: Object.fromEntries(PAGES.map(p => [p, `./src/${p}.js`])),
    output: { path: `${ROOT}/dist`, filename: '[name].[contenthash:10].bundle.js', cssFilename: '[name].[contenthash:10].bundle.css', assetModuleFilename: 'art/[name].[contenthash:10][ext]', clean: true },      // browsers keep these for a year (_headers), so whatever changes needs a new name
    module: {
        rules: [
            { test: /[\\/]src[\\/].*\.js$/, use: `${ROOT}/pictures.mjs` },
            { test: /\.css$/, type: 'css/auto' },
            { test: /\.(avif|webp|jpg|bin|tza|woff2|ogg|m4a)$/, type: 'asset/resource' },
        ],
    },
    plugins: [
        new rspack.DefinePlugin({ __BUILD__: JSON.stringify(version()), __STREET__: JSON.stringify(process.env.STREET || '') /* another place for the street's files, to try them from this computer */ }),
        new rspack.CopyRspackPlugin({ patterns: ['robots.txt', '_headers', 'src/app', 'src/404.html'].map(from => ({ from, to: '.' })).concat({ from: 'src/fonts/licenses.txt', to: '.', transform: fonts => `${fonts}${licences()}` }) }),      // without 404.html Cloudflare answers every missing file with the home page
        new Pages(),
        new rspack.NormalModuleReplacementPlugin(/[/]webnnUNet[.]js$/, `${ROOT}/src/live/no-webnn.js`),      // the noise remover's other engine, a third of its code
    ],
    optimization: {
        minimizer: [
            new rspack.SwcJsMinimizerRspackPlugin({ minimizerOptions: { ecma: 2022, compress: { passes: 3 }, format: { comments: false } } }),
            new rspack.LightningCssMinimizerRspackPlugin({ minimizerOptions: { targets: ['chrome >= 110', 'firefox >= 115', 'safari >= 16.4'] } }),
        ],
    },
};
