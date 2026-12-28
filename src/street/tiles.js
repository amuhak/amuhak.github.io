// Worker: unpacks one picture's tiles. Per size a count, then columns x, y, a, b, c, low bytes before high bytes. x and y are steps from the tile before.
onmessage = async ({ data: { id, zip } }) => {
    try {
        const raw = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new Uint32Array(raw, 0, 7), N = n.reduce((a, b) => a + b), b = new Uint8Array(raw, 28), col = j => { const o = new Uint16Array(N); for (let i = 0; i < N; i++) o[i] = b[j * 2 * N + i] | b[j * 2 * N + N + i] << 8; return o; };
        const [X, Y, A, B, C] = [0, 1, 2, 3, 4].map(col), at = new Uint16Array(N * 4), q = new Float32Array(N * 3), f = v => (v > 32767 ? v - 65536 : v) / 32768; let i = 0;
        for (let l = 0; l < 7; l++) { const s = 64 >> l; for (let e = i + n[l], y = 0, x = 0; i < e; i++) { y = y + Y[i] & 65535; x = Y[i] ? X[i] : x + X[i]; at.set([x * s, y * s, s, 0], i * 4); q.set([A[i] / 65535 * 2, f(B[i]) / s, f(C[i]) / s], i * 3); } }
        postMessage({ id, n: N, at, q }, [at.buffer, q.buffer]);
    } catch (e) { postMessage({ id, error: String(e) }); }
};
