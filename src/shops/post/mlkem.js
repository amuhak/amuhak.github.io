// ML-KEM-768 (FIPS 203) and the SHA-3 it needs. Checked against Node's OpenSSL in both directions by scripts/post_verify.mjs.
// A demonstration: not constant time, not audited.
const Q = 3329, K = 3, N = 256;

// ---- Keccak-f[1600] on 25 lanes of two 32-bit halves
const RC = [], ROT = [], PI = [];
for (let r = 0, l = 1; r < 24; r++) { let lo = 0, hi = 0; for (let j = 0; j < 7; j++) { if (l & 1) { const b = (1 << j) - 1; if (b < 32) lo ^= 1 << b; else hi ^= 1 << (b - 32); } l = l & 128 ? (l << 1) ^ 0x171 : l << 1; } RC.push(lo, hi); }
for (let t = 0, x = 1, y = 0; t < 24; t++) { ROT[x + 5 * y] = ((t + 1) * (t + 2) / 2) % 64; [x, y] = [y, (2 * x + 3 * y) % 5]; } ROT[0] = 0;
for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) PI[x + 5 * y] = y + 5 * ((2 * x + 3 * y) % 5);
function keccak(s) {
    const c = new Int32Array(10), b = new Int32Array(50);
    for (let r = 0; r < 24; r++) {
        for (let x = 0; x < 10; x++) c[x] = s[x] ^ s[x + 10] ^ s[x + 20] ^ s[x + 30] ^ s[x + 40];
        for (let x = 0; x < 5; x++) {
            const p = 2 * ((x + 4) % 5), n = 2 * ((x + 1) % 5), lo = c[p] ^ (c[n] << 1 | c[n + 1] >>> 31), hi = c[p + 1] ^ (c[n + 1] << 1 | c[n] >>> 31);
            for (let y = 0; y < 50; y += 10) { s[y + 2 * x] ^= lo; s[y + 2 * x + 1] ^= hi; }
        }
        for (let i = 0; i < 25; i++) {
            let lo = s[2 * i], hi = s[2 * i + 1], n = ROT[i]; if (n > 31) { [lo, hi] = [hi, lo]; n -= 32; }
            const j = 2 * PI[i]; b[j] = n ? lo << n | hi >>> (32 - n) : lo; b[j + 1] = n ? hi << n | lo >>> (32 - n) : hi;
        }
        for (let y = 0; y < 50; y += 10) for (let x = 0; x < 10; x++) s[y + x] = b[y + x] ^ (~b[y + (x + 2) % 10] & b[y + (x + 4) % 10]);
        s[0] ^= RC[2 * r]; s[1] ^= RC[2 * r + 1];
    }
}
/** A sponge that has taken in `data`; returns read(n), which squeezes the next n bytes. */
function sponge(rate, pad, ...data) {
    const s = new Int32Array(50), b = new Uint8Array(s.buffer); let p = 0; // little-endian machines only, as every browser is
    for (const d of data) for (const v of d) { b[p++] ^= v; if (p === rate) { keccak(s); p = 0; } }
    b[p] ^= pad; b[rate - 1] ^= 128; keccak(s); p = 0;
    return n => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) { if (p === rate) { keccak(s); p = 0; } o[i] = b[p++]; } return o; };
}
export const sha3_256 = (...d) => sponge(136, 6, ...d)(32), sha3_512 = (...d) => sponge(72, 6, ...d)(64), shake256 = (n, ...d) => sponge(136, 31, ...d)(n);

// ---- Polynomials modulo x^256 + 1 and 3329
const Z = [], rev7 = i => { let r = 0; for (let j = 0; j < 7; j++) r |= (i >> j & 1) << (6 - j); return r; };
{ const pw = [1]; for (let i = 1; i < 256; i++) pw[i] = pw[i - 1] * 17 % Q; for (let i = 0; i < 128; i++) Z[i] = pw[rev7(i)]; }
function ntt(f) { for (let l = 128, i = 1; l > 1; l >>= 1) for (let s = 0; s < N; s += 2 * l) { const z = Z[i++]; for (let j = s; j < s + l; j++) { const t = z * f[j + l] % Q; f[j + l] = (f[j] + Q - t) % Q; f[j] = (f[j] + t) % Q; } } return f; }
function intt(f) { for (let l = 2, i = 127; l < 256; l <<= 1) for (let s = 0; s < N; s += 2 * l) { const z = Z[i--]; for (let j = s; j < s + l; j++) { const t = f[j]; f[j] = (t + f[j + l]) % Q; f[j + l] = z * (f[j + l] + Q - t) % Q; } } return f.map(x => x * 3303 % Q); }
/** r += a * b in the transformed domain. */
function mulAdd(r, a, b) {
    for (let i = 0; i < 64; i++) for (let s = 0; s < 2; s++) {
        const j = 4 * i + 2 * s, z = s ? Q - Z[64 + i] : Z[64 + i];
        r[j] = (r[j] + a[j] * b[j] + a[j + 1] * b[j + 1] % Q * z) % Q; r[j + 1] = (r[j + 1] + a[j] * b[j + 1] + a[j + 1] * b[j]) % Q;
    }
    return r;
}
const poly = () => new Uint32Array(N), add = (a, b) => a.map((x, i) => (x + b[i]) % Q), sub = (a, b) => a.map((x, i) => (x + Q - b[i]) % Q);
/** Uniform element of the matrix, by rejection. */
function sampleA(rho, j, i) { const read = sponge(168, 31, rho, [j, i]), f = poly(); for (let n = 0; n < N;) { const b = read(3), x = b[0] | (b[1] & 15) << 8, y = b[1] >> 4 | b[2] << 4; if (x < Q) f[n++] = x; if (y < Q && n < N) f[n++] = y; } return f; }
/** Small noise, centered binomial with eta = 2. */
function noise(seed, n) { const b = shake256(128, seed, [n]); return poly().map((_, i) => { const v = b[i >> 1] >> (i & 1) * 4; return ((v & 1) + (v >> 1 & 1) - (v >> 2 & 1) - (v >> 3 & 1) + Q) % Q; }); }
function pack(f, d) { const o = new Uint8Array(32 * d); for (let i = 0; i < N; i++) for (let k = 0; k < d; k++) { const p = i * d + k; o[p >> 3] |= (f[i] >> k & 1) << (p & 7); } return o; }
function unpack(b, d) { return poly().map((_, i) => { let v = 0; for (let k = 0; k < d; k++) { const p = i * d + k; v |= (b[p >> 3] >> (p & 7) & 1) << k; } return v; }); }
const squash = (f, d) => f.map(x => Math.floor((x * 2 ** (d + 1) + Q) / (2 * Q)) % 2 ** d), stretch = (f, d) => f.map(x => (x * Q * 2 + 2 ** d) >>> (d + 1));
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const vec = f => [0, 1, 2].map(f), dot = (a, b) => a.reduce((r, x, i) => mulAdd(r, x, b[i]), poly());

function encrypt(ek, m, coins) {
    const t = vec(i => unpack(ek.subarray(384 * i, 384 * i + 384), 12)), rho = ek.subarray(1152), y = vec(i => ntt(noise(coins, i)));
    const u = vec(i => add(intt(dot(vec(j => sampleA(rho, i, j)), y)), noise(coins, K + i)));
    const v = add(add(intt(dot(t, y)), noise(coins, 2 * K)), stretch(unpack(m, 1), 1));
    return join(...u.map(f => pack(squash(f, 10), 10)), pack(squash(v, 4), 4));
}

/** seed: 64 bytes (d, z). Public key 1,184 bytes, secret key 2,400. */
export function keygen(seed = crypto.getRandomValues(new Uint8Array(64))) {
    const g = sha3_512(seed.subarray(0, 32), [K]), rho = g.subarray(0, 32), sigma = g.subarray(32), s = vec(i => ntt(noise(sigma, i))), e = vec(i => ntt(noise(sigma, K + i)));
    const t = vec(i => add(dot(vec(j => sampleA(rho, j, i)), s), e[i]));
    const pub = join(...t.map(f => pack(f, 12)), rho);
    return { pub, sec: join(...s.map(f => pack(f, 12)), pub, sha3_256(pub), seed.subarray(32)) };
}
/** Returns a fresh 32-byte secret and the 1,088 bytes that carry it to the holder of the key. */
export function encapsulate(pub, m = crypto.getRandomValues(new Uint8Array(32))) {
    if (pub.length !== 1184 || vec(i => unpack(pub.subarray(384 * i, 384 * i + 384), 12)).some(f => f.some(x => x >= Q))) throw Error('bad public key');
    const g = sha3_512(m, sha3_256(pub)); return { secret: g.subarray(0, 32), ct: encrypt(pub, m, g.subarray(32)) };
}
/** A tampered ct yields an unrelated secret, never an error. */
export function decapsulate(sec, ct) {
    if (sec.length !== 2400 || ct.length !== 1088) throw Error('bad length');
    const s = vec(i => unpack(sec.subarray(384 * i, 384 * i + 384), 12)), pub = sec.subarray(1152, 2336), h = sec.subarray(2336, 2368), z = sec.subarray(2368);
    const u = vec(i => ntt(stretch(unpack(ct.subarray(320 * i, 320 * i + 320), 10), 10))), v = stretch(unpack(ct.subarray(960), 4), 4);
    const m = pack(squash(sub(v, intt(dot(s, u))), 1), 1), g = sha3_512(m, h), again = encrypt(pub, m, g.subarray(32));
    let d = 0; for (let i = 0; i < 1088; i++) d |= again[i] ^ ct[i];
    return d ? shake256(32, z, ct) : g.subarray(0, 32);
}
