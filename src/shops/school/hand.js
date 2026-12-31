// A single-stroke hand. Each glyph: width|strokes. "/" lifts the chalk, "," turns a sharp corner.
// Capitals run from 0 (top) to 20 (baseline); small letters start at 8.
const G = {
    a: '13|10 10 6 8 2 11 1 16 4 20 8 17 10 10,10 16 12 20', b: '12|2 0 2 10 2 20,2 13 6 8 10 11 10 17 6 20 2 18',
    c: '11|10 10 6 8 2 11 1 15 3 19 7 20 10 18', d: '13|10 10 6 8 2 11 1 16 4 20 8 17 10 10/10 0 10 10 11 20',
    e: '11|1 14 6 13 9 11 7 8 4 8 1 13 2 18 6 20 10 18', f: '9|9 2 6 0 4 3 4 10 4 20/1 9 8 8',
    g: '12|10 10 6 8 2 11 1 15 4 19 8 16 10 10,10 18 9 25 5 27 1 25', h: '12|2 0 2 10 2 20,2 13 6 8 9 11 9 20',
    i: '5|2 9 2 14 3 20/2 3 3 4', j: '7|5 9 5 18 4 25 0 27/5 3 5 4', k: '11|2 0 2 20/9 9 2 15,5 14 10 20', l: '5|2 0 2 14 3 20',
    m: '16|2 9 2 20,2 13 5 8 8 11 8 20,8 13 11 8 14 11 14 20', n: '11|2 9 2 20,2 13 6 8 9 11 9 20',
    o: '12|7 8 3 9 1 14 3 19 6 20 10 17 10 12 6 8', p: '12|2 9 2 27/2 12 6 8 10 11 10 17 6 20 2 17',
    q: '12|10 10 6 8 2 11 1 15 4 19 8 16 10 10,10 27', r: '9|2 9 2 20,2 14 5 9 8 9', s: '10|8 9 5 8 2 10 4 13 7 15 8 18 5 20 1 19',
    t: '9|4 2 4 16 6 20 8 19/1 8 8 8', u: '12|2 9 2 17 5 20 8 17 10 9,10 16 11 20', v: '11|1 9 5 20,10 8', w: '16|1 9 4 20,8 10,11 20,15 8',
    x: '11|1 9 10 20/10 8 1 20', y: '11|1 9 5 18/10 8 6 20 3 26 0 27', z: '11|1 9 9 9,1 20,10 20',
    0: '12|7 0 3 2 1 10 3 18 6 20 10 17 11 9 9 2 6 0', 1: '7|1 4 5 0,5 20', 2: '12|1 4 4 0 9 1 10 6 6 13 1 20,11 20',
    3: '11|1 2 5 0 9 2 8 7 4 9,8 10 10 15 7 20 3 20 0 18', 4: '12|7 0 1 13,12 13/9 7 9 20', 5: '12|3 0 2 9,6 7 10 10 10 16 6 20 1 19/3 0 10 0',
    6: '11|9 1 5 3 2 10 1 16 5 20 10 17 9 12 5 10 1 15', 7: '12|1 0 11 0,5 20', 8: '12|10 2 6 0 2 3 4 8 9 12 10 17 6 20 1 17 3 11 8 7 10 2', 9: '11|10 5 7 0 2 2 1 8 5 11 9 8 10 4,10 12 8 20',
    A: '14|1 20 7 0,13 20/3 13 11 13', B: '12|2 0 2 20/2 0 8 1 9 5 7 9 2 9,9 10 11 15 8 20 2 20', C: '13|12 3 8 0 3 3 1 10 3 17 8 20 12 17',
    D: '14|2 0 2 20/2 0 8 2 12 9 9 17 2 20', E: '11|2 0 2 20,10 20/2 0 10 0/2 10 8 10', F: '11|2 0 2 20/2 0 10 0/2 10 8 10', G: '14|12 3 8 0 3 3 1 10 3 17 8 20 12 17,12 12,7 12',
    H: '14|2 0 2 20/12 0 12 20/2 10 12 10', I: '8|4 0 4 20/1 0 7 0/1 20 7 20', J: '10|8 0 8 15 5 20 1 17', K: '12|2 0 2 20/11 0 2 12,5 9 11 20', L: '11|2 0 2 20,10 20',
    M: '17|2 20 3 0,8 14,14 0,15 20', N: '14|2 20 2 0,12 20,12 0', O: '15|8 0 3 3 1 10 3 17 8 20 13 17 14 10 12 3 7 0', P: '11|2 0 2 20/2 0 9 1 10 6 7 10 2 11',
    Q: '15|8 0 3 3 1 10 3 17 8 20 13 17 14 10 12 3 7 0/9 15 14 22', R: '12|2 0 2 20/2 0 9 1 10 5 7 10 2 11,6 11 11 20', S: '12|11 3 7 0 2 2 3 7 8 10 11 15 7 20 1 17',
    T: '14|7 0 7 20/1 0 13 0', U: '14|2 0 2 14 6 20 11 15 12 0', V: '14|1 0 7 20,13 0', W: '18|1 0 5 20,9 6,13 20,17 0', X: '13|1 0 12 20/12 0 1 20', Y: '13|1 0 6 10,12 0/6 10 6 20', Z: '13|1 0 12 0,1 20,12 20',
    '+': '16|8 6 8 17/2 11 14 11', '−': '14|2 11 12 11', '-': '8|1 13 7 13', '=': '16|2 8 14 8/2 14 14 14', '(': '7|6 -3 2 4 2 16 6 23', ')': '7|1 -3 5 4 5 16 1 23',
    ',': '6|3 19 3 21 1 24', '.': '5|2 19 3 20 2 20 3 19', '·': '9|4 10 6 12 4 12 6 10 4 11', ':': '6|3 11 3 12/3 19 3 20', '?': '11|1 4 5 0 9 3 8 8 5 11 5 15/5 20 5 21', '/': '10|1 23 9 -2', "'": '4|2 0 2 4',
    'λ': '12|1 1 4 1 6 6 11 20/6 8 1 20', '×': '12|2 7 10 16/10 7 2 16', '→': '22|1 11 20 11/14 6 20 11,14 16', '°': '7|4 0 1 2 4 5 6 2 3 0', '≠': '16|2 8 14 8/2 14 14 14/11 4 5 18', '|': '6|3 -3 3 23', '!': '5|2 0 2 14/2 20 2 21',
    '一': '20|2 10 18 9', '二': '20|4 5 16 5/1 17 19 17', '三': '20|3 3 17 3/4 10 16 10/1 18 19 18', '四': '20|3 4 3 18/3 4 17 4,17 18/8 4 7 10 5 13/12 4 12 11 15 11/3 17 17 17',
    '五': '20|3 3 17 3/9 3 6 17/4 10 14 10,14 17/1 18 19 18', '六': '20|10 1 11 5/1 7 19 7/7 10 2 19/12 10 18 19', '七': '20|1 10 18 6/9 1 9 16 12 18 18 17,18 13', '八': '20|7 4 5 12 1 18/11 3 13 11 19 18',
    '九': '20|8 1 7 11 1 19/2 7 13 6,13 16 16 19 19 17,19 14', '十': '20|1 9 19 9/10 1 10 20', '月': '20|5 2 5 12 2 19/5 2 16 2,16 17 15 19 13 18/5 7 16 7/5 12 16 12', '日': '20|4 2 4 19/4 2 16 2,16 19/4 10 16 10/4 18 16 18',
    '火': '20|4 7 5 12/16 6 13 11/10 1 9 10 2 19/10 9 13 15 19 19', '水': '20|10 1 10 17 9 19 7 18/2 7 8 7,6 13 1 17/16 4 11 8/11 8 14 14 19 18', '木': '20|1 7 19 7/10 1 10 20/9 8 6 13 1 17/11 8 14 13 19 17',
    '金': '20|10 0 6 5 1 9/10 0 14 5 19 9/6 8 14 8/4 12 16 12/10 8 10 19/5 14 7 17/15 14 13 17/1 19 19 19', '土': '20|4 8 16 8/10 2 10 18/1 18 19 18',
    '直': '20|3 4 17 4/10 1 9 7/6 7 6 16/6 7 15 7,15 16/6 10 15 10/6 13 15 13/6 16 15 16/2 8 2 19,19 19', '正': '20|2 2 18 2/10 2 10 18/10 10 16 10/5 9 5 18/1 18 19 18',
    '夜': '20|10 0 10 3/1 3 19 3/6 4 4 9 1 12/4 9 4 19/12 5 10 9 7 12/11 7 17 7,14 13 7 19/10 10 13 12/9 12 13 16 19 19', '学': '20|4 1 5 4/9 0 10 4/16 1 13 5/2 10 2 6,18 6,17 10/6 9 14 9,10 12/10 12 10 18 9 20 7 19/1 14 19 14',
};
const memo = {};
const glyph = c => memo[c] ||= (() => {
    const [w, s] = (G[c] || '10|1 0 9 0,9 20,1 20,1 0').split('|');
    return { w: +w, s: s.split('/').map(k => k.split(',').map(r => { const n = r.trim().split(' ').map(Number), p = []; for (let i = 0; i < n.length; i += 2) p.push([n[i], n[i + 1]]); return p; })) };
})();
export const known = c => c === ' ' || c in G;
export const rng = s => () => (s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), ((s ^ s >>> 14) >>> 0) / 4294967296);

// Catmull-Rom through the points, about 1.5 px apart; the hand shakes a little.
export function path(runs, x, y, k, rand, shake = .35) {
    const out = []; let last = null;
    for (const run of runs) {
        const p = (last ? [last, ...run] : run).map((q, i) => last && !i ? q : [q[0] + (rand() - .5) * shake * 2, q[1] + (rand() - .5) * shake * 2]); last = p[p.length - 1];
        for (let i = 0; i < p.length - 1; i++) {
            const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c, n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * k / 1.5));
            for (let j = out.length ? 1 : 0; j <= n; j++) {
                const t = j / n, u = t * t, v = u * t, f = m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * u + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * v);
                out.push(x + f(0) * k, y + f(1) * k);
            }
        }
    }
    return out;
}

// Lays out a line. Markup: [a b;c d] matrix, [a b|c] augmented, {a/b} fraction, √{a} root, ^ and _ scripts, ` ` gap.
// Returns { w, up, down, strokes(x, y) } with y the baseline, up and down the reach above and below it.
export function line(str, cap, rand) {
    const items = []; let x = 0, up = cap, down = cap * .3; const u = cap / 20;
    const put = (box, dx, dy) => { items.push([box, dx, dy]); up = Math.max(up, box.up - dy); down = Math.max(down, box.down + dy); };
    const take = (i, o, c) => { let d = 0, j = i; do { if (str[j] === o) d++; if (str[j] === c) d--; j++; } while (d && j < str.length); return j; };
    for (let i = 0; i < str.length;) {
        const c = str[i];
        if (c === ' ') { x += cap * .42; i++; }
        else if (c === '[') {
            const j = take(i, '[', ']'), rows = str.slice(i + 1, j - 1).split(';').map(r => r.trim().split(/\s*(\|)\s*|\s+/).filter(Boolean)), m = matrix(rows, cap, rand); put(m, x, 0); x += m.w + cap * .22; i = j;
        } else if (c === '{') {
            const j = take(i, '{', '}'), [a, b] = str.slice(i + 1, j - 1).split('/').map(s => line(s, cap * .8, rand)), w = Math.max(a.w, b.w) + cap * .3, h = cap * .5;
            put(a, x + (w - a.w) / 2, -h - cap * .22); put(b, x + (w - b.w) / 2, -h + b.up + cap * .22); put(raw([[[[0, 0], [w / u, 0]]]], u, w), x, -h); x += w + cap * .2; i = j;
        } else if (c === '√') {
            const j = take(i + 1, '{', '}'), a = line(str.slice(i + 2, j - 1), cap, rand), t = -a.up / u - 5; put(raw([[[[0, -8], [3, -10]], [[7, 0]], [[12, t]], [[14 + a.w / u, t]]]], u, a.w + 14 * u), x, 0); put(a, x + 13 * u, 0); x += a.w + 16 * u; i = j;
        } else if (c === '^' || c === '_') {
            const br = str[i + 1] === '{', j = br ? take(i + 1, '{', '}') : i + 2, a = line(br ? str.slice(i + 2, j - 1) : str[i + 1], cap * .58, rand); put(a, x - cap * .04, c === '^' ? -cap * .62 : cap * .26); x += a.w + cap * .05; i = j;
        } else { const g = glyph(c); put(raw(g.s.map(s => s.map(r => r.map(p => [p[0], p[1] - 20]))), u, g.w * u, .45), x, (rand() - .5) * cap * .05); x += (g.w + 1.6) * u; i++; }
    }
    return { w: x, up, down, strokes: (ox, oy) => items.flatMap(([b, dx, dy]) => b.strokes(ox + dx, oy + dy)) };
    function raw(s, k, w, shake = .3) { return { w, up: 0, down: 0, strokes: (ox, oy) => s.map(r => path(r, ox, oy, k * (.97 + rand() * .06), rand, shake)) }; }
}
function matrix(rows, cap, rand) {
    const cells = rows.map(r => r.map(c => c === '|' ? '|' : line(c, cap * .92, rand))), n = Math.max(...cells.map(r => r.length)), w = Array.from({ length: n }, (_, j) => Math.max(...cells.map(r => r[j] && r[j] !== '|' ? r[j].w : cap * .1)));
    const pitch = cap * 1.55, gap = cap * .62, pad = cap * .42, h = pitch * (rows.length - 1) + cap * 1.42, top = -cap * .5 - h / 2, W = w.reduce((a, b) => a + b + gap, -gap) + pad * 2, u = cap / 20, items = []; const edge = (x, d) => [[[x + d * 6, 0], [x, 0]], [[x, h / u]], [[x + d * 6, h / u]]];
    const bars = [edge(0, 1), edge(W / u, -1)]; let x = pad;
    for (let j = 0; j < n; j++) { if (cells[0][j] === '|') bars.splice(1, 0, [[[(x + w[j] / 2) / u, 1], [(x + w[j] / 2) / u, h / u - 1]]]); else cells.forEach((r, i) => items.push([r[j], x + (w[j] - r[j].w) / 2, top + cap * 1.17 + pitch * i])); x += w[j] + gap; }
    return { w: W, up: -top, down: h + top, strokes: (ox, oy) => [path(bars[0], ox, oy + top, u, rand, .3), ...items.sort((a, b) => a[2] - b[2] || a[1] - b[1]).flatMap(([b, dx, dy]) => b.strokes(ox + dx, oy + dy)), ...bars.slice(1).map(b => path(b, ox, oy + top, u, rand, .3))] };
}
