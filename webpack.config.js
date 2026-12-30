const path = require('path');
const webpack = require('webpack');
const CssMin = require('css-minimizer-webpack-plugin');
const TerserPlugin = require("terser-webpack-plugin");
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const HtmlMinimizerPlugin = require('html-minimizer-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const InlineCss = require('html-inline-css-webpack-plugin').default;

let build = process.env.CF_PAGES_COMMIT_SHA || '';      // the speed test says which version it measured
try { build ||= require('child_process').execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { /* not a git folder */ }

// What every page needs in its head: its one address, how a link to it looks elsewhere, and a word to Cloudflare to leave the scripts alone
const HOME = 'https://www.amuhak.com/';
class Head {
    apply(compiler) {
        compiler.hooks.compilation.tap('Head', c => HtmlWebpackPlugin.getHooks(c).afterTemplateExecution.tap('Head', d => {
            for (const t of [...d.headTags, ...d.bodyTags]) if (t.tagName === 'script') t.attributes = { 'data-cfasync': 'false', ...t.attributes };      // Cloudflare only heeds it in front of src
            if (/name="robots" content="noindex/.test(d.html)) return d;
            const url = HOME + d.outputName.replace(/(index)?\.html$/, ''), title = d.html.match(/<title>([^<]+)/)[1], text = d.html.match(/name="description" content="([^"]+)/)[1], tag = (tagName, attributes) => ({ tagName, voidTag: true, attributes, meta: {} });
            const card = { 'og:type': 'website', 'og:url': url, 'og:title': title, 'og:description': text, 'og:image': `${HOME}share.jpg`, 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': 'A rainy neon street at night. A sign over it reads Amulya Jain.' };
            d.headTags.push(tag('link', { rel: 'canonical', href: url }), ...Object.entries(card).map(([property, content]) => tag('meta', { property, content })), tag('meta', { name: 'twitter:card', content: 'summary_large_image' })); return d;
        }));
    }
}

module.exports = {
    mode: 'production', // or 'development' or 'none'
    performance: { hints: false },
    entry: {
        index: './src/index.js',
        projects: './src/projects.js',
        about: './src/about.js',
        traced: './src/traced.js',
        speed: './src/speed.js',
    },
    output: {
        path: path.resolve(__dirname, 'dist'),
        filename: '[name].[contenthash:10].bundle.js',      // the live domain lets browsers keep scripts for hours, so a new one needs a new name
        chunkFilename: '[name].[contenthash:10].bundle.js',
    clean: true,
    },
    module: {
        rules: [
            {
                test: /\.css$/i,
                use: [MiniCssExtractPlugin.loader, 'css-loader'],
            },
            {
                // art never changes under the same name, so it can be cached for a year (see _headers)
                test: /\.(avif|webp|jpg|bin|tza|woff2|webm|mp4|ogg|m4a)$/,
                type: 'asset/resource',
                generator: { filename: 'art/[name].[contenthash:10][ext]' },
            },
        ],
    },
    plugins: [
        new MiniCssExtractPlugin({ filename: '[name].[contenthash:10].css' }),
        new HtmlWebpackPlugin({
            filename: 'index.html',
            template: './src/index.html',
            chunks: ['index'],
            minify: true,
        }),
        new HtmlWebpackPlugin({
            filename: 'projects.html',
            template: './src/projects.html',
            chunks: ['projects'],
            minify: true,
        }),
        new HtmlWebpackPlugin({
            filename: 'about.html',
            template: './src/about.html',
            chunks: ['about'],
            minify: true,
        }),
        new HtmlWebpackPlugin({
            filename: 'traced.html',
            template: './src/traced.html',
            chunks: ['traced'],
            minify: true,
        }),
        new HtmlWebpackPlugin({
            filename: 'speed.html',
            template: './src/speed.html',
            chunks: ['speed'],
            minify: true,
        }),
        new webpack.DefinePlugin({ __BUILD__: JSON.stringify(build.trim().slice(0, 7)) }),
        new Head(),
        new InlineCss({ filter: f => !/^photo\./.test(f) }),      // photo mode's arrives with photo mode
        new CopyWebpackPlugin({
            patterns: [
                { from: 'robots.txt', to: '.' },
                { from: '_headers', to: '.' },
                { from: 'src/app', to: '.' },
                { from: 'src/404.html', to: '.' },      // without it Cloudflare answers every missing file with the home page
                { from: 'src/fonts/licenses.txt', to: '.' },
            ],
        }),
    ],
    optimization: {
        minimize: true,
        minimizer: [
            new TerserPlugin(),
            new CssMin(),
            new HtmlMinimizerPlugin(),
        ],
    },
};
