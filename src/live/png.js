// A PNG file written row by row with the browser's own compressor, away from the page. A canvas would need the whole picture at once, and phones refuse large ones.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n >>> 0; }), crc = (a, c = -1) => { for (let i = 0; i < a.length; i++) c = TABLE[(c ^ a[i]) & 255] ^ c >>> 8; return c; };
const chunk = (name, data) => { const b = new Uint8Array(data.length + 12), v = new DataView(b.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) b[4 + i] = name.charCodeAt(i); b.set(data, 8); v.setUint32(8 + data.length, ~crc(b.subarray(4, 8 + data.length)) >>> 0); return b; };
let wide, last, row, zip, parts, done;
/** One row of RGBA as differences to its neighbours: of the four ways the one that leaves the smallest numbers. */
function filter(a, at, out, to) {
    const n = wide * 3; for (let i = 0, j = at; i < n; i += 3, j += 4) { row[3 + i] = a[j]; row[4 + i] = a[j + 1]; row[5 + i] = a[j + 2]; } let best = Infinity, way = 1; const cost = v => v & 128 ? 256 - v : v, step = Math.max(3, (n / 768 | 0) * 3);
    for (let w = 1; w < 5; w++) { let s = 0; for (let i = 0; i < n; i += step) s += cost(one(w, i)); if (s < best) { best = s; way = w; } } out[to] = way; for (let i = 0; i < n; i++) out[to + 1 + i] = one(way, i); [row, last] = [last, row];
}
function one(w, i) { const x = row[i + 3], a = row[i], b = last[i + 3]; if (w === 1) return x - a & 255; if (w === 2) return x - b & 255; if (w === 3) return x - (a + b >> 1) & 255; const c = last[i], p = b - c, q = a - c, r = Math.abs(p + q), P = Math.abs(p), Q = Math.abs(q); return x - (P <= Q && P <= r ? a : Q <= r ? b : c) & 255; }
onmessage = async ({ data }) => {
    try {
        if (data.size) { const [w, h] = data.size, b = new Uint8Array(13), v = new DataView(b.buffer); wide = w; row = new Uint8Array(w * 3 + 3); last = new Uint8Array(w * 3 + 3); v.setUint32(0, w); v.setUint32(4, h); b.set([8, 2, 0, 0, 0], 8); parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', b), chunk('sRGB', new Uint8Array([0]))]; const c = new CompressionStream('deflate'); zip = c.writable.getWriter(); done = (async () => { const r = c.readable.getReader(); for (;;) { const { done, value } = await r.read(); if (done) return; parts.push(chunk('IDAT', value)); } })(); return; }
        if (data.rows) { const a = data.rows, h = a.length / wide / 4, out = new Uint8Array((wide * 3 + 1) * h); for (let y = 0; y < h; y++) filter(a, y * wide * 4, out, y * (wide * 3 + 1)); await zip.write(out); postMessage({ rows: h }); return; }
        await zip.close(); await done; parts.push(chunk('IEND', new Uint8Array(0))); postMessage({ parts }, parts.map(p => p.buffer));      // not a Blob: its bytes would go with this worker
    } catch (e) { postMessage({ error: String(e.message || e) }); }
};
