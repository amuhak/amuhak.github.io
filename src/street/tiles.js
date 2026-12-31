// Worker: unpacks one picture's tiles. Where they lie is one bit per node of a tree (a leaf or not), row by row, largest tiles first; what they hold is counted in steps, distance as the difference from the tile before.
onmessage = async ({ data: { id, zip } }) => {
    try {
        const head = new DataView(zip), W = head.getUint16(0, true), H = head.getUint16(2, true), big = head.getUint8(4), small = head.getUint8(5), step = head.getFloat32(8, true), b = new Uint8Array(await new Response(new Blob([new Uint8Array(zip, 12)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
        let bit = 0, todo = []; for (let y = 0; y < H; y += big) for (let x = 0; x < W; x += big) todo.push(x, y); const at = [], sizes = [];
        for (let s = big; ; s >>= 1) {
            const next = []; let n = 0; for (let i = 0; i < todo.length; i += 2) { if (s <= small || b[bit >> 3] >> 7 - (bit & 7) & 1) { at.push(todo[i], todo[i + 1], s, 0); n++; } else next.push(todo[i], todo[i + 1]); if (s > small) bit++; } sizes.push([s, n]); if (s <= small) break;
            // the next size, row by row over the whole picture: both halves of a row of tiles share their rows
            const h = s >> 1; todo = []; for (let i = 0; i < next.length;) { let e = i; while (e < next.length && next[e + 1] === next[i + 1]) e += 2; for (const d of [0, h]) for (let j = i; j < e; j += 2) todo.push(next[j], next[j + 1] + d, next[j] + h, next[j + 1] + d); i = e; }
        }
        const N = at.length / 4, flat = small === 1 ? sizes.at(-1)[1] : 0, o = bit + 7 >> 3, A = o, A2 = o + N, B = A2 + N, C = B + N - flat, un = v => v & 1 ? -(v + 1 >> 1) : v >> 1, q = new Float32Array(N * 3); let i = 0;
        for (const [s, n] of sizes) { let a = 0; const f = s > 1 || small > 1; for (const e = i + n; i < e; i++) { a += un(b[A + i] | b[A2 + i] << 8); q[i * 3] = a * step; if (f) { q[i * 3 + 1] = un(b[B + i]) * step / s; q[i * 3 + 2] = un(b[C + i]) * step / s; } } }
        const out = new Uint16Array(at); postMessage({ id, n: N, at: out, q }, [out.buffer, q.buffer]);
    } catch (e) { postMessage({ id, error: String(e) }); }
};
