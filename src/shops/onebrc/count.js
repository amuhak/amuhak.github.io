// Worker: the counting loop of the project's Main.java in JavaScript. Every core has a bundle of made-up rows of its own and goes through it again and again, as if it were the next part of the file.
import CITIES from './cities.js';
let rows, len, count, clock, seed;
/** Rows of text, "Oslo;-3.4\n": a random city, and its usual temperature give or take. */
function make(size, s) {
    const names = CITIES.map(([n, t]) => [new TextEncoder().encode(n), Math.round(t * 10)]), b = new Uint8Array(size); let j = 0; seed = s >>> 0 || 1; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; return seed = (seed ^ seed << 5) >>> 0; }; count = 0;
    while (j < size - 32) {
        const [n, mean] = names[rnd() % names.length]; b.set(n, j); j += n.length; b[j++] = 59; const a = rnd(), c = rnd(); let t = mean + Math.round(((a & 255) + (a >>> 8 & 255) + (a >>> 16 & 255) + (a >>> 24) + (c & 255) + (c >>> 8 & 255)) / 3) - 255; t = Math.max(-999, Math.min(999, t));
        if (t < 0) { b[j++] = 45; t = -t; } if (t > 99) b[j++] = 48 + (t / 100 | 0); b[j++] = 48 + (t / 10 | 0) % 10; b[j++] = 46; b[j++] = 48 + t % 10; b[j++] = 10; count++;
    }
    return b.subarray(0, j);
}
// the HashMap: names as bytes, hashed as Arrays.hashCode does
const SIZE = 2048, at = new Int32Array(SIZE).fill(-1), long = new Int32Array(SIZE), sum = new Float64Array(SIZE), min = new Int32Array(SIZE), max = new Int32Array(SIZE), n = new Int32Array(SIZE);
function same(buffer, start, l, k) { if (long[k] !== l) return false; for (let i = 0, a = at[k]; i < l; i++) if (buffer[a + i] !== buffer[start + i]) return false; return true; }
function merge(buffer, start, l, hash, no) {
    let k = (hash ^ hash >>> 16) & SIZE - 1; while (at[k] >= 0 && !same(buffer, start, l, k)) k = k + 1 & SIZE - 1;
    if (at[k] < 0) { at[k] = start; long[k] = l; sum[k] = no; min[k] = max[k] = no; n[k] = 1; } else { sum[k] += no; if (no < min[k]) min[k] = no; if (no > max[k]) max[k] = no; n[k]++; }
}
function run(buffer, len) {
    for (let j = 0; j < len; j++) {
        if (buffer[j] === 10) continue; const start = j; let hash = 1; while (buffer[j] !== 59) hash = Math.imul(hash, 31) + buffer[j++] | 0; const l = j - start; j++; let no;
        // Magic numbers come from subtracting various '0' values
        if (buffer[j] === 45) { if (buffer[j + 2] === 46) { no = -(buffer[j + 1] * 10 + buffer[j + 3] - 0x210); j += 3; } else { no = -(buffer[j + 1] * 100 + buffer[j + 2] * 10 + buffer[j + 4] - 0x14d0); j += 4; } } else if (buffer[j + 1] === 46) { no = buffer[j] * 10 + buffer[j + 2] - 0x210; j += 2; } else { no = buffer[j] * 100 + buffer[j + 1] * 10 + buffer[j + 3] - 0x14d0; j += 3; }
        merge(buffer, start, l, hash, no);
    }
}
const table = () => { const o = []; for (let k = 0; k < SIZE; k++) if (at[k] >= 0) o.push([String.fromCharCode(...rows.subarray(at[k], at[k] + long[k])), n[k], min[k], max[k], sum[k]]); return o; };
/** { make: bytes, seed } -> { ready }.  { run: seconds } -> { rows, ms } about ten times a second.  { stop } -> { stopped, table }. */
function work({ data: d }) {
    if (d.make) { rows = make(d.make, d.seed); len = rows.length; run(rows, len >> 3); postMessage({ ready: true, rows: count, bytes: len }); return; }
    if (d.stop) { clearTimeout(clock); postMessage({ stopped: true, table: table() }); return; } at.fill(-1); const t0 = performance.now(); let all = 0;
    const step = () => { const t1 = performance.now(); do { run(rows, len); all += count; } while (performance.now() - t1 < 60); const ms = performance.now() - t0, over = ms > d.run * 1000; postMessage({ rows: all, ms, done: over, table: over || !step.shown || ms - step.shown > 400 ? (step.shown = ms, table()) : null }); if (!over) clock = setTimeout(step, 0); }; step();
}
if (typeof WorkerGlobalScope !== 'undefined') { onmessage = work; postMessage({}); }
export { make, run, table, at };
