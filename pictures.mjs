// A loader for rspack.config.mjs: require.context() over a folder of pictures becomes one plain list of names. Rspack itself would wrap every picture in a module of its own, 3 KB more on the first page.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';

/** Where a file goes: its name changes with its content, so browsers can keep it for a year. */
export const named = (file, data) => { const type = extname(file); return `${basename(file, type)}.${createHash('sha256').update(data).digest('hex').slice(0, 10)}${type}`; };

export default function (source) {
    return source.replace(/require\.context\('([^']+)', (true|false), \/(.+?\$)\/\)/g, (_, folder, deep, ends) => {
        const from = join(this.context, folder), list = {}; this.addContextDependency(from);
        for (const f of readdirSync(from, { recursive: deep === 'true' }).map(f => f.replaceAll('\\', '/')).filter(f => new RegExp(ends).test(f)).sort()) {
            const file = join(from, f), data = readFileSync(file), name = named(f, data); this.addDependency(file);
            this.emitFile(`art/${name}`, data, undefined, { immutable: true, sourceFilename: relative(this.rootContext, file).replaceAll('\\', '/') }); list[`./${f}`] = name;
        }
        return `(list => Object.assign(k => { if (!list[k]) throw new Error('No picture ' + k); return __webpack_public_path__ + 'art/' + list[k]; }, { keys: () => Object.keys(list) }))(${JSON.stringify(list)})`;
    });
}
