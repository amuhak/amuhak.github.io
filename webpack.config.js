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
        filename: '[name].bundle.js',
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
                test: /\.(avif|webp|jpg|bin|woff2|webm|mp4|ogg|m4a)$/,
                type: 'asset/resource',
                generator: { filename: 'art/[name].[contenthash:10][ext]' },
            },
        ],
    },
    plugins: [
        new MiniCssExtractPlugin(),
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
        new InlineCss(),
        new CopyWebpackPlugin({
            patterns: [
                { from: 'robots.txt', to: '.' },
                { from: '_headers', to: '.' },
                { from: 'src/app', to: '.' },
                { from: 'src/404.html', to: '.' },      // without it Cloudflare answers every missing file with the home page
                { from: 'src/data', to: 'data' },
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
