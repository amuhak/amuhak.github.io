// One star a word: first letters are sectors from the top, a to z; second letters run from the center outward.
const TAU = Math.PI * 2, N = 480, C = N / 2;
export function moon(words, cut, R, cx, cy, reduced) {
    const n = words.length, az = words.map((_, i) => i).sort((a, b) => words[a] < words[b] ? -1 : 1), X = new Float32Array(n), Y = new Float32Array(n), A = new Float32Array(n), base = new Float32Array(n), lum = new Float32Array(n), hold = new Float32Array(n), alive = new Uint8Array(n).fill(1), rim = [];
    const seeds = Array.from({ length: n }, (_, i) => [(i * 2.399963229728653) % TAU, R * Math.sqrt((i + .5) / n)]).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < n;) {
        const letter = words[az[i]][0]; let j = i; while (j < n && words[az[j]][0] === letter) j++; const a0 = i / n * TAU, a1 = j / n * TAU, mid = (a0 + a1) / 2;
        seeds.slice(i, j).sort((a, b) => a[1] - b[1]).forEach(([a, r], k) => { const w = az[i + k], b = mid + (a - mid) * .95; X[w] = C + Math.sin(b) * r; Y[w] = C - Math.cos(b) * r; });
        for (let k = i; k < j; k++) A[az[k]] = k / n * TAU; rim.push({ letter: letter.toUpperCase(), a: mid, left: j - i }); i = j;
    }
    for (let pass = 0; pass < 40; pass++) for (let i = 1; i < rim.length; i++) { const d = .062 - (rim[i].a - rim[i - 1].a); if (d > 0) { rim[i].a += d / 2; rim[i - 1].a -= d / 2; } }
    for (let i = 0; i < n; i++) base[i] = i >= cut ? 1 : .34 + .2 * ((i * 7919 % 97) / 97);             // common words shine brighter
    const canvas = Object.assign(document.createElement('canvas'), { width: N, height: N }), g = canvas.getContext('2d'), img = g.createImageData(N, N), px = new Uint32Array(img.data.buffer); let moving = true, few = [], size = 0;
    const count = list => { for (const r of rim) r.left = 0; for (const w of list) rim.find(r => r.letter === words[w][0].toUpperCase()).left++; };
    return {
        canvas, rim, angle: w => A[w], few: () => few,
        reset() { alive.fill(1); hold.fill(0); few = []; count(az); moving = true; },
        keep(list) { const on = new Set(list); for (let i = 0; i < n; i++) if (alive[i] && !on.has(i)) { alive[i] = 0; hold[i] = reduced ? 0 : .05 + .55 * (A[i] / TAU) + .1 * (i * 31 % 17) / 17; } few = list.length <= 12 ? [...list].map(w => ({ word: w, x: X[w] + cx - C, y: Y[w] + cy - C })) : []; count(list); moving = true; },
        /** Fades the dead, lights the living; true if it redrew. */
        tick(dt, left) {
            const s = left > 2500 ? 2 : left > 400 ? 3 : left > 60 ? 4 : left > 12 ? 6 : 9; if (!moving && s === size) return false; size = s; moving = false; px.fill(0);
            const up = reduced ? 1 : 1 - Math.exp(-dt * 5), down = reduced ? 0 : Math.exp(-dt * 6), gain = s === 2 ? .8 : s === 3 ? 1.1 : 1.6, o = s >> 1;
            for (let i = 0; i < n; i++) {
                let l = lum[i], z = s, hot = false;
                if (alive[i]) { const to = Math.min(1, base[i] * gain); if (Math.abs(to - l) > .004) { l += (to - l) * up; moving = true; } else l = to; }
                else if (hold[i] > 0) { hold[i] -= dt; moving = true; z = 2; } else { l *= down; if (l > .05) moving = true; else l = i % 3 ? 0 : .15; z = l === .15 ? 1 : 2; hot = l !== .15; }
                lum[i] = l === .15 ? .05 : l; if (!l) continue;
                const color = (255 << 24 | (hot ? 60 : 160 * l + 50) * l << 16 | (hot ? 90 : 205 + 30 * l) * l << 8 | 255 * l) >>> 0, x = X[i] - o | 0, y = Y[i] - o | 0, r2 = s * s / 4 + .3;
                for (let b = 0; b < z; b++) for (let a = 0; a < z; a++) if (z < 4 || (a + .5 - z / 2) ** 2 + (b + .5 - z / 2) ** 2 <= r2) px[(y + b) * N + x + a] = color;
            }
            g.putImageData(img, 0, 0); return true;
        }
    };
}
