// The whole street in photo mode: every ray asks the real mesh, and what it meets is read from pictures of its own, which are kept in one large pool on the graphics chip, each block of the street as sharp as its distance asks for. street.js says what lies where; photo-gpu.js has the camera.
import { FEW, SCENE, f3, light2 } from './gpu.js';
import { SHOOT, SHOT } from './photo-gpu.js';
export const SIDE = 8192, ROW = 512, TILE = 64, LEVELS = 4; const SPOTS = 4096, GLOWS = 4096;      // the pool's pictures are SIDE wide; what glows is kept apart, in tiles, GLOWS of them on a layer SPOTS wide
const PICTURES = `@group(0) @binding(5) var col: texture_2d_array<f32>; @group(0) @binding(6) var gls: texture_2d_array<f32>; @group(0) @binding(7) var nrm: texture_2d_array<f32>; @group(0) @binding(10) var emit: texture_2d_array<f32>; @group(0) @binding(17) var tiles: texture_2d_array<u32>; var<private> sheen: f32; var<private> wet: bool;`;
/** Two meshes, each on a grid of its own: the near street, and all that is around it. A ray that starts in the near one and meets something there is done. */
const both = ({ far, near, box: [lo, hi] }) => ({
    pictures: PICTURES, root: `select(root, ${far.root}, beyond)`, met: ' there = beyond;', matt: '(kd * (1. - sheen) + sheen * (.7 * pow(1. - min(k, 1.), 2.35) + .02) / .116)', through: ' if (wet && V.glass >= 0) { f *= panes(p, L, e, short(dd)); }',
    first: `let within = all(p_ > ${f3(lo)}) && all(p_ < ${f3(hi)}); let to = p_ + d_ * b; let alone = root != V.root || (within && just && all(to > ${f3(lo)}) && all(to < ${f3(hi)})); var beyond = false; var there = false; for (var w_ = 0; w_ < 2; w_++) { let fine = select(FINE, ${f3(far.step.map(v => 1 / v))}, beyond); let p = (p_ - select(LO, ${f3(far.lo)}, beyond)) * fine; let d = d_ * fine;`,
    last: `if (alone || beyond || (hit >= 0 && within)) { break; } beyond = true; } if (hit >= 0) { let step = select(STEP, ${f3(far.step)}, there); E1 *= step; E2 *= step; }`,
});
const GLASS = `
/** How much clear stuff mirrors at an angle; what is left of a lamp's light behind the panes in between. */
fn mirror(c: f32, n: f32) -> f32 { let g = sqrt(max(0., n * n - 1. + c * c)); let a = (g - c) / (g + c); let b = (c * (g + c) - 1.) / (c * (g - c) + 1.); return .5 * a * a * (1. + b * b); }
/** What of the light a clear sheet keeps: glass mirrors it, the film of an umbrella (the one with a third number of 1) is milky with drops. */
fn kept(q: vec3f, c: f32) -> f32 { if (q.z > .99) { let a = 1. - sqrt(c); return .14 + .5 * a * a; } return min(1., q.x * .25 + q.y * mirror(c, 1. + q.z)); }
fn three(v: u32) -> vec3f { return vec3f((vec3u(v) >> vec3u(16u, 8u, 0u)) & vec3u(255u)) / 255.; }
fn panes(p: vec3f, l: vec3f, a: f32, b: f32) -> vec3f { var w = vec3f(1.); var near = a; for (var j = 0; j < 4; j++) { if (!ray(p, l, near, b, V.glass, false)) { break; } let G = tri(u32(hit), 1u); let q = three(G.z); let t = three(G.y); w *= t * t * (1. - kept(q, abs(dot(normalize(cross(E1, E2)), l)))); near = T + .0015; } return w; }
`;
const SKIN = bc => `
const RELIEF = .1;
fn fuzz(c: f32) -> f32 { return .7 * pow(1. - clamp(c, 0., 1.), 2.35) + .02; }      // cloth at an angle: Blender's microfibres, measured on a ball in even light
/** What a triangle is made of there: from the pictures of its block, or its one colour. */
fn skin(R: vec4u, N: vec3f, x: vec3f) -> Skin {
    if (R.w == 0u) { let a = bytes(R.y); return Skin(a * a, vec3f(0.), N, vec3f(1., 0., 1.), dec(bytes(R.z))); }
    let A_ = tri(R.w, 0u); if ((A_.x | A_.y | A_.z) == 0u) { let a = bytes(R.y); return Skin(a * a, vec3f(0.), N, vec3f(1., 0., 1.), dec(bytes(R.z))); } let A = bitcast<vec4f>(A_); let B = bitcast<vec4f>(tri(R.w, 1u)); var t = vec2i(floor(vec2f(dot(A.xyz, x) + A.w, dot(B.xyz, x) + B.w) + vec2f(rnd(), rnd()) - .5)); let l_ = t.x >> 13u; t.x &= 8191;      // one of the four texels around it, by chance: the mean of many paths is a smooth picture
    let a = textureLoad(col, t, l_, 0).rgb; let b = textureLoad(gls, t, l_, 0); let c = textureLoad(nrm, t, l_, 0); var l = (c.rg * 255. - 128.) / 127.; l *= abs(l); var n = normalize(normalize(A.xyz) * l.x + normalize(B.xyz) * l.y + normalize(cross(A.xyz, B.xyz)) * sqrt(max(0., 1. - dot(l, l)))); if (dot(n, N) < 0.) { n = -n; }
    var g = vec3f(0.); let z = textureLoad(tiles, t >> vec2u(6u), l_, 0).r; if (z > 0u) { let q = vec2i(i32((z - 1u) % 64u), i32(((z - 1u) & 4095u) / 64u)) * 64 + (t & vec2i(63)); g = dec4(textureLoad(emit, q, i32((z - 1u) >> 12u), 0)); }
    let v = ${bc ? 'b.a' : 'c.b'}; let metal = v > .5; let own = (R.x >> 24u) & 63u; var varnish = select(v / .9, f32(own) / 63., metal);
    if (own == 63u && !metal) { let w = smoothstep(.015, .06, varnish) * RELIEF * mix(1., .3, smoothstep(8., 25., distance(x, S.stand))); varnish = pow(pow(varnish, 4.) + w * w, .25); }      // the road: stones stand out of the film of rain and scatter what it mirrors, puddles lie still
    return Skin(select(a * a, vec3f(0.), metal), select(vec3f(b.r * b.r), a * a, metal), n, vec3f(b.g, b.b, varnish), g);
}
`;
const PATH = `fn path(q: vec2u) -> vec3f {
    s = (q.x * 1973u + q.y * 9277u + job.n * 26699u) | 1u; rnd(); s ^= q.y * 2654435769u + q.x * 3812015801u + job.n * 1597334677u; rnd(); var sum = vec3f(0.); var k = vec3f(1.); let sigma = V.sigma;
    let v = (vec2f(q) + vec2f(rnd(), rnd())) / V.size * 2. - 1.; var d = V.vF + V.vR * v.x * V.vtan.x + V.vU * v.y * V.vtan.y; var o = S.stand;
    if (S.lens > 0.) { let r = S.lens * sqrt(rnd()); let a = 2. * PI * rnd(); let l = V.vR * r * cos(a) + V.vU * r * sin(a); o += l; d = d * S.focus - l; } d = normalize(d);      // a thin lens: whatever lies in the plane of focus stays where it is
    let met = ray(o, d, .02, 400., V.root, false); var N = vec3f(0., 0., 1.); var R = vec4u(0u); var len = V.far; if (met) { N = normalize(cross(E1, E2)); R = tri(u32(hit), 1u); len = T; } let end = o + d * select(300., len, met) - V.eye; let gone = !met || (R.w == 0u && distance(o + d * len, V.eye) > V.far); if (gone) { len = V.far; }
    // shop windows: a pane in front of what is behind it
    var pane = false; var film = false; var p = o;
    if (V.glass >= 0) { var near = .02; for (var j = 0; j < 5; j++) {
        if (!ray(o, d, near, len - .003, V.glass, false)) { break; } var g = normalize(cross(E1, E2)); if (dot(g, d) > 0.) { g = -g; } let G = tri(u32(hit), 1u); let q = bytes(G.z); let tint = bytes(G.y); let f = kept(q, abs(dot(g, d))); let pick = clamp(f * 3., select(.04, .2, j == 0), .9);
        if (rnd() < pick) { pane = true; k *= f / pick; len = T; p = o + d * T; film = q.z > .99; if (film) { p += g * .004; sum += k * few(direct(p, g, -d, vec3f(.78), vec3f(0.), 1., 3, .004), 12.); k *= .78; d = around(g); } else { let l = reflect(d, facet(-d, g, .07)); d = select(reflect(d, g), l, dot(l, g) > 0.); p += d * .01; } break; } k *= (1. - f) / (1. - pick) * tint * tint; near = T + .0015;
    } }
    var d0 = d; if (pane) { d0 = normalize(p - o); } sum += k * few(mist(o, d0, len), 6.); if (!pane) { sum += k * V.glow / sigma * (1. - exp(-sigma * len)); } k *= exp(-sigma * len); var sharp = pane && !film; var e = .01;
    if (!pane) {
        if (gone) { return sum + k * sky(normalize(end)); } var kd: vec3f; var ks = vec3f(0.); var M = vec3f(1., 0., 1.);
        if (dot(N, d) > 0.) { N = -N; } let q = skin(R, N, o + d * len); kd = q.kd; ks = q.ks; N = q.N; M = q.M; sheen = f32(R.y >> 24u) / 255.; if (R.w == 0u) { sheen = 0.; } if (dot(N, d) > 0.) { N = normalize(N - 1.02 * dot(N, d) * d); } let thin = (R.x >> 24u) & 63u; if (R.w > 0u && (thin == 61u || thin == 62u) && rnd() < select(.22, .35, thin == 62u)) { N = -N; ks = vec3f(0.); M = vec3f(1., 0., 1.); sheen = 0.; }      /* umbrellas, leaves, curtains: part of the light comes through from behind */ sum += k * q.e;
        p = o + d * len; e = .004 + .0015 * len; p += N * e; sheen *= fuzz(abs(dot(N, d))); let r = clamp(M.r, .02, 1.); let cr = clamp(M.b, .01, 1.); let graze = pow(1. - max(-dot(N, d), 0.), 5.); let kc = vec3f(M.g * (.04 + .96 * graze)); let k0_ = max(ks - M.g * .04, vec3f(0.)); let kb = (k0_ + (max(vec3f(1. - r), k0_) - k0_) * graze) * (1. - kc); kd *= (1. - kc) * (1. - max(kb - k0_, vec3f(0.))); wet = true;
        sum += k * few(direct(p, N, -d, kd, kb, r, 6, e), 30.); wet = false;
        let a = lum(kd) + sheen + .01; let b = lum(kb) * 1.5; let c = lum(kc) * 1.5; let u = rnd() * (a + b + c);
        if (u < a) { d = around(N); k *= (kd * (1. - sheen) + sheen * fuzz(dot(d, N)) / .116) * (a + b + c) / a; } else { let top = u < a + c; let h = facet(-d, N, select(r, cr, top)); let l = reflect(d, h); if (top) { k *= kc * (a + b + c) / c; } else { k *= kb * (a + b + c) / b; } if (dot(l, N) <= 0.) { return sum; } d = l; sharp = true; } sheen = 0.;
    }
    for (var i = 0; i < V.bounces; i++) {
        if (!ray(p, d, e, 400., V.root, false)) { sum += k * few(sky(d), 20.); break; }
        let l = T; var N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) { N = -N; } let x = p + d * l; let R = tri(u32(hit), 1u); let a_ = bytes(R.y); var kd = a_ * a_; var g = dec(bytes(R.z)); let listed = (R.x >> 31u) == 1u;
        if (R.w > 0u && (i == 0 || sharp)) { let q = skin(R, N, x); kd = min(q.kd + q.ks * .8, vec3f(.92)); g = q.e; }
        if (sharp && i == 0 && ((R.x >> 30u) & 1u) == 1u) { g *= 2.2; }      // the film lets its neon count for more in a mirror
        let k0 = k; k *= exp(-sigma * l); sum += k0 * V.glow / sigma * (1. - exp(-sigma * l)); if (sharp && i == 0) { sum += k0 * few(mist(p, d, l), 4.); }
        if (sharp || !listed) { sum += few(k * g, select(6., 60., sharp)); } p = x + N * (.004 + .0004 * l); e = .004; sum += few(k * direct(p, N, -d, kd, vec3f(0.), 1., 3, e), 12.); k *= kd; sharp = false; let a = min(.95, max(k.r, max(k.g, k.b)) * 2.); if (i > 0) { if (rnd() > a) { break; } k /= a; } d = around(N);
    }
    return sum;
}
`;
const GUIDE = `@compute @workgroup_size(8, 4) fn guide(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) at_: u32) {
    me = at_; if (g.x >= S.wide || g.y >= job.rows) { return; } let here = vec2u(g.x, g.y + job.row); let q = here + S.part; var whole = vec3f(0.);
    for (var i = 0u; i < 8u; i++) {
        s = (q.x * 1973u + q.y * 9277u + i * 26699u) | 1u; rnd(); let v = (vec2f(q) + vec2f(rnd(), rnd())) / V.size * 2. - 1.; var d = V.vF + V.vR * v.x * V.vtan.x + V.vU * v.y * V.vtan.y; var o = S.stand; if (S.lens > 0.) { let r = S.lens * sqrt((f32(i) + rnd()) / 8.); let a = 2. * PI * rnd(); let l = V.vR * r * cos(a) + V.vU * r * sin(a); o += l; d = d * S.focus - l; } d = normalize(d);
        if (!ray(o, d, .02, 400., V.root, false)) { whole += select(vec3f(0.), vec3f(1.), S.what == 0u); continue; } var N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) { N = -N; } let k = skin(tri(u32(hit), 1u), N, o + d * T); whole += select(k.N, min(k.kd + k.ks + k.e / (1. + k.e), vec3f(1.)), S.what == 0u);
    } sum[here.y * S.wide + here.x] = vec4f(whole / 8., 1.);
}`;
// The pictures arrive as AVIF and are packed on the chip itself, four by four points at a time: BC7 for colour, gloss and glow, BC5 for normals. A quarter of the room, and nobody sees the difference (43 to 51 dB).
const PACK = `
@group(0) @binding(0) var A: texture_2d<f32>; @group(0) @binding(1) var B: texture_2d<f32>; @group(0) @binding(2) var N: texture_2d<f32>; @group(0) @binding(3) var E: texture_2d<f32>; @group(0) @binding(4) var<storage, read_write> o: array<vec4u>; @group(0) @binding(5) var<uniform> what: vec4u; @group(0) @binding(6) var<storage, read> list: array<vec2u>;
var<private> px: array<vec4f, 16>; var<private> bits: array<u32, 4>; var<private> at: u32; var<private> idx: array<u32, 16>;
const WEIGHT = array<f32, 16>(0., 4., 9., 13., 17., 21., 26., 30., 34., 38., 43., 47., 51., 55., 60., 64.);
fn put(v: u32, n: u32) { let w = at >> 5u; let s = at & 31u; bits[w] |= v << s; if (s + n > 32u) { bits[w + 1u] |= v >> (32u - s); } at += n; }
struct Ends { a: vec4u, b: vec4u, p: vec2u, err: f32 }
/** An end of the line as the block can hold it: seven bits each and one that they share. */
fn seven(v: vec4f) -> vec4u { let c = clamp(v, vec4f(0.), vec4f(255.)); let q0 = clamp(round(c * .5), vec4f(0.), vec4f(127.)); let q1 = clamp(round((c - 1.) * .5), vec4f(0.), vec4f(127.)); let e0 = c - q0 * 2.; let e1 = c - q1 * 2. - 1.; if (dot(e0, e0) <= dot(e1, e1)) { return vec4u(q0) * 2u; } return vec4u(q1) * 2u + 1u; }
fn fit(a: vec4f, b: vec4f) -> f32 {
    let d = b - a; let l = dot(d, d); var err = 0.; for (var i = 0; i < 16; i++) { var t = 0.; if (l > 0.) { t = clamp(dot(px[i] - a, d) / l, 0., 1.) * 64.; } var k = u32(clamp(round(t * 15. / 64.), 0., 15.)); if (k < 15u && abs(WEIGHT[k + 1u] - t) < abs(WEIGHT[k] - t)) { k++; } if (k > 0u && abs(WEIGHT[k - 1u] - t) < abs(WEIGHT[k] - t)) { k--; } idx[i] = k; let e = floor((a * (64. - WEIGHT[k]) + b * WEIGHT[k] + 32.) / 64.) - px[i]; err += dot(e, e); } return err;
}
/** BC7, its sixth way: one line through the sixteen colours, sixteen places on it. */
fn bc7() -> vec4u {
    var m = vec4f(0.); for (var i = 0; i < 16; i++) { m += px[i]; } m /= 16.; var C = mat4x4f(); for (var i = 0; i < 16; i++) { let d = px[i] - m; C[0] += d * d.x; C[1] += d * d.y; C[2] += d * d.z; C[3] += d * d.w; }
    var v = C[0]; for (var i = 1; i < 4; i++) { if (dot(C[i], C[i]) > dot(v, v)) { v = C[i]; } } for (var i = 0; i < 6; i++) { let l = max(max(abs(v.x), abs(v.y)), max(abs(v.z), abs(v.w))); if (l < 1e-6) { break; } v = C * (v / l); } let l = length(v); if (l > 1e-6) { v /= l; } else { v = vec4f(0.); }
    var lo = 0.; var hi = 0.; for (var i = 0; i < 16; i++) { let t = dot(px[i] - m, v); lo = min(lo, t); hi = max(hi, t); } var a = seven(m + v * lo); var b = seven(m + v * hi); var err = fit(vec4f(a), vec4f(b)); var best = idx;
    for (var r = 0; r < 2 && err > 0.; r++) {      // the ends that suit these places best, by least squares
        var aa = 0.; var ab = 0.; var bb = 0.; var x = vec4f(0.); var y = vec4f(0.); for (var i = 0; i < 16; i++) { let t = WEIGHT[best[i]] / 64.; let s = 1. - t; aa += s * s; ab += s * t; bb += t * t; x += px[i] * s; y += px[i] * t; } let D = aa * bb - ab * ab; if (abs(D) < 1e-5) { break; }
        let a2 = seven((x * bb - y * ab) / D); let b2 = seven((y * aa - x * ab) / D); let e2 = fit(vec4f(a2), vec4f(b2)); if (e2 >= err) { break; } err = e2; a = a2; b = b2; best = idx;
    }
    if (best[0] > 7u) { let t = a; a = b; b = t; for (var i = 0; i < 16; i++) { best[i] = 15u - best[i]; } }      // the first place is written with three bits
    bits = array<u32, 4>(); at = 0u; put(64u, 7u); for (var c = 0; c < 4; c++) { put(a[c] >> 1u, 7u); put(b[c] >> 1u, 7u); } put(a.x & 1u, 1u); put(b.x & 1u, 1u); put(best[0], 3u); for (var i = 1; i < 16; i++) { put(best[i], 4u); } return vec4u(bits[0], bits[1], bits[2], bits[3]);
}
/** BC4, twice in BC5: two ends and six steps between them. */
fn bc4(c: i32) -> vec2u {
    var lo = 255.; var hi = 0.; for (var i = 0; i < 16; i++) { lo = min(lo, px[i][c]); hi = max(hi, px[i][c]); } var r = vec2u(u32(hi) | (u32(lo) << 8u), 0u); if (hi <= lo) { return r; } var s = 16u;
    for (var i = 0; i < 16; i++) { let k = u32(round((hi - px[i][c]) / (hi - lo) * 7.)); let v = select(select(k + 1u, 1u, k == 7u), 0u, k == 0u); let w = s >> 5u; let q = s & 31u; r[w] |= v << q; if (q > 29u && w == 0u) { r.y |= v >> (32u - q); } s += 3u; } return r;
}
@compute @workgroup_size(8, 8) fn pack(@builtin(global_invocation_id) g: vec3u) {
    let wide = what.w; if (what.x == 3u) { let t = g.z; let n = what.y; if (t >= what.z) { return; } let src = list[t]; for (var i = 0u; i < 16u; i++) { px[i] = vec4f(round(textureLoad(E, src.xy + (g.xy & vec2u(15u)) * 4u + vec2u(i & 3u, i >> 2u), 0).rgb * 255.), 255.); } if (any(g.xy > vec2u(15u))) { return; } o[((t / n) * 16u + g.y) * n * 16u + (t % n) * 16u + g.x] = bc7(); return; }
    for (var i = 0u; i < 16u; i++) { let q = g.xy * 4u + vec2u(i & 3u, i >> 2u); if (what.x == 0u) { px[i] = vec4f(round(textureLoad(A, q, 0).rgb * 255.), 255.); } else if (what.x == 1u) { px[i] = round(vec4f(textureLoad(B, q, 0).rgb, textureLoad(N, q, 0).b) * 255.); } else { px[i] = round(textureLoad(N, q, 0) * 255.); } }
    let k = g.y * wide + g.x; if (what.x == 2u) { o[k] = vec4u(bc4(0), bc4(1)); } else { o[k] = bc7(); }
}`;
/** Room in the pool, in cells of 1024 by 64 points. */
class Room {
    constructor(layers) { this.layers = layers; this.full = new Uint8Array(layers * 1024); }
    take(w, h) { const a = w / 1024, b = h / 64; for (let l = 0; l < this.layers; l++) for (let x = 0; x < 8; x += a) for (let y = 0, free = 0; y < 128; y++) { let ok = true; for (let i = 0; i < a && ok; i++) ok = !this.full[l * 1024 + y * 8 + x + i]; free = ok ? free + 1 : 0; if (free === b) { const at = { l, x: x * 1024, y: (y - b + 1) * 64, w, h }; this.mark(at, 1); return at; } } return null; }
    mark({ l, x, y, w, h }, v) { for (let j = y / 64; j < (y + h) / 64; j++) this.full.fill(v, l * 1024 + j * 8 + x / 1024, l * 1024 + j * 8 + (x + w) / 1024); }
}
export async function pool(T, W, layers) {
    const { d, q } = T, X = GPUTextureUsage, B = GPUBufferUsage, C = GPUShaderStage.COMPUTE, bc = d.features.has('texture-compression-bc'), D = W.data, mine = [], tex = (format, size, more = 0) => { const t = d.createTexture({ format, size, usage: X.TEXTURE_BINDING | X.COPY_DST | more }); mine.push(t); return t; }, buf = (s, u) => { const b = T.buf(s, u); mine.push(b); return b; }, put = (...a) => { const b = buf(a.reduce((n, x) => n + x.byteLength, 0), B.STORAGE | B.COPY_DST); let o = 0; for (const x of a) { q.writeBuffer(b, o, x); o += x.byteLength; } return b; }, F = bc ? 'bc7-rgba-unorm' : 'rgba8unorm', wide = d => ({ texture: { viewDimension: '2d-array', ...d } });
    const spots = 8, S = {}, first = Math.ceil(D.tris.length / 16384) * 2048 /* triangles on a row: twice as many as on the page's own, or the street would be too tall */, n = W.charts, rows = first / 2048 + Math.ceil(n / 2048), charts = new Uint32Array(Math.ceil(n / 2048) * 16384), floats = new Float32Array(charts.buffer), free = Array.from({ length: spots * GLOWS }, (_, i) => spots * GLOWS - i); if (rows > d.limits.maxTextureDimension2D || SIDE > d.limits.maxTextureDimension2D) throw new Error('The street does not fit.');
    let P, uni, list, bufs, at, group; const layout = d.createBindGroupLayout({ entries: [[0, { buffer: { hasDynamicOffset: true } }], [1, { texture: { sampleType: 'uint' } }], [2, { texture: { sampleType: 'uint' } }], [3, { buffer: { type: 'read-only-storage' } }], [4, { buffer: { type: 'read-only-storage' } }], [5, wide()], [6, wide()], [7, wide()], [10, wide()], [11, { texture: {} }], [14, { sampler: {} }], [15, { buffer: {} }], [17, wide({ sampleType: 'uint' })]].map(([binding, e]) => ({ binding, visibility: C, ...e })) });
    try {
        await T.safe(async () => {
            for (const [k, f] of [['base', F], ['mat', F], ['nrm', bc ? 'bc5-rg-unorm' : F]]) S[k] = tex(f, [SIDE, SIDE, layers]); S.emit = tex(F, [SPOTS, SPOTS, spots]); S.tiles = tex('r16uint', [SIDE / TILE, SIDE / TILE, layers]);
            const big = (a, wide, rows) => { const t = tex('rgba32uint', [wide, rows]), k = Math.floor(a.length / wide / 4), left = a.length / 4 - k * wide; q.writeTexture({ texture: t }, a, { bytesPerRow: wide * 16 }, [wide, k]); if (left) q.writeTexture({ texture: t, origin: [0, k] }, a, { offset: k * wide * 16, bytesPerRow: wide * 16 }, [left, 1]); return t; }; S.nodes = big(D.nodes, 2048, D.nodes.length / 8192); S.tris = big(D.tris, 4096, rows); S.lamps = put(D.lamps); S.grid = put(D.grid, D.haze);
            at = Object.fromEntries(['base', 'mat', 'nrm', 'emit'].map(k => [k, tex('rgba8unorm', [SIDE, ROW], X.COPY_SRC | X.RENDER_ATTACHMENT)]));
            if (bc) {
                const l = d.createBindGroupLayout({ entries: [0, 1, 2, 3].map(binding => ({ binding, visibility: C, texture: {} })).concat([{ binding: 4, visibility: C, buffer: { type: 'storage' } }, { binding: 5, visibility: C, buffer: {} }, { binding: 6, visibility: C, buffer: { type: 'read-only-storage' } }]) }); uni = [0, 1, 2, 3].map(() => buf(16, B.UNIFORM | B.COPY_DST)); list = buf(SIDE / TILE * ROW, B.STORAGE | B.COPY_DST); bufs = [SIDE * ROW, SIDE * ROW, SIDE * ROW, TILE * TILE * TILE * 32].map(s => buf(s, B.STORAGE | B.COPY_SRC));
                group = bufs.map((buffer, i) => d.createBindGroup({ layout: l, entries: ['base', 'mat', 'nrm', 'emit'].map((k, binding) => ({ binding, resource: at[k].createView() })).concat([{ binding: 4, resource: { buffer } }, { binding: 5, resource: { buffer: uni[i] } }, { binding: 6, resource: { buffer: list } }]) })); P = await d.createComputePipelineAsync({ layout: d.createPipelineLayout({ bindGroupLayouts: [l] }), compute: { module: d.createShaderModule({ code: PACK }), entryPoint: 'pack' } });
            }
        });
    } catch (e) { mine.forEach(x => x.destroy()); throw e; }
    const room = new Room(layers), head = SCENE({ grid: D.grid.length / 256, lo: W.near.lo, step: W.near.step, street: both(W) }) + GLASS + light2(both(W)) + FEW + SHOT + SKIN(bc), arr = t => t.createView({ dimension: '2d-array' }), rest = () => new Promise(q => setTimeout(q));
    for (const code of [head + PATH + SHOOT, head + GUIDE]) for (const m of (await d.createShaderModule({ code }).getCompilationInfo()).messages) if (m.type === 'error') { mine.forEach(x => x.destroy()); throw new Error(`WebGPU, line ${m.lineNum}: ${m.message} | ${code.split('\n')[m.lineNum - 1].slice(Math.max(0, m.linePos - 60), m.linePos + 60)}`); }
    return {
        layout, first, bc, layers, room, path: head + PATH + SHOOT, guide: head + GUIDE, MB: () => Math.round((layers * SIDE * SIDE * 3 + spots * SPOTS * SPOTS) * (bc ? 1 : 4) / 1e6 + (S.nodes.height + S.tris.height * 2) * .032768),
        group: shot => d.createBindGroup({ layout, entries: [[0, T.parts[0]], [1, S.nodes.createView()], [2, S.tris.createView()], [3, { buffer: S.lamps }], [4, { buffer: S.grid }], [5, arr(S.base)], [6, arr(S.mat)], [7, arr(S.nrm)], [10, arr(S.emit)], [11, T.parts[11]], [14, T.parts[14]], [15, { buffer: shot }], [17, arr(S.tiles)]].map(([binding, resource]) => ({ binding, resource })) }),
        /** Pictures of one block into the pool. -> where they are, or null if there is no room */
        async take(pics) {
            const { width: w, height: h } = pics.base, spot = room.take(w, h); if (!spot) return null; const nx = w / TILE, ny = h / TILE, c = new OffscreenCanvas(w, ROW), g = c.getContext('2d', { willReadFrequently: true }), where = new Uint16Array(nx * ny), names = ['base', 'mat', 'nrm']; spot.glows = [];
            for (let y = 0; y < h; y += ROW) {
                const r = Math.min(ROW, h - y), hot = []; g.clearRect(0, 0, w, ROW); g.drawImage(pics.emit, 0, y, w, r, 0, 0, w, r); const D = new Uint32Array(g.getImageData(0, 0, w, r).data.buffer);      // which tiles glow
                for (let j = 0; j < r / TILE; j++) for (let i = 0; i < nx; i++) { let any = false; for (let b = 0; b < TILE && !any; b++) { const o = (j * TILE + b) * w + i * TILE; for (let a = 0; a < TILE; a++) if (D[o + a] & 0xf8f8f8) { any = true; break; } } if (any) { const k = free.pop(); if (!k) { this.give(spot); return null; } hot.push([i * TILE, j * TILE, k - 1]); spot.glows.push(k); where[(y / TILE + j) * nx + i] = k; } }
                for (const k in pics) q.copyExternalImageToTexture({ source: pics[k], origin: [0, y] }, { texture: at[k] }, [w, r]); const e = d.createCommandEncoder(), place = k => ({ texture: S.emit, origin: [(k & 63) * TILE, (k >> 6 & 63) * TILE, k >> 12] });
                if (bc) {
                    uni.slice(0, 3).forEach((u, i) => q.writeBuffer(u, 0, new Uint32Array([i, 0, 0, w / 4]))); q.writeBuffer(uni[3], 0, new Uint32Array([3, TILE, hot.length, 0])); if (hot.length) q.writeBuffer(list, 0, new Uint32Array(hot.flatMap(v => v.slice(0, 2)))); const p = e.beginComputePass(); p.setPipeline(P); for (let i = 0; i < 3; i++) { p.setBindGroup(0, group[i]); p.dispatchWorkgroups(w / 32, r / 32); } if (hot.length) { p.setBindGroup(0, group[3]); p.dispatchWorkgroups(2, 2, hot.length); } p.end();
                    names.forEach((k, i) => e.copyBufferToTexture({ buffer: bufs[i], bytesPerRow: w * 4, rowsPerImage: r / 4 }, { texture: S[k], origin: [spot.x, spot.y + y, spot.l] }, [w, r])); hot.forEach(([, , k], i) => e.copyBufferToTexture({ buffer: bufs[3], offset: ((i >> 6) * 16 * TILE * 16 + (i & 63) * 16) * 16, bytesPerRow: TILE * 256, rowsPerImage: 16 }, place(k), [TILE, TILE]));
                } else { names.forEach(k => e.copyTextureToTexture({ texture: at[k] }, { texture: S[k], origin: [spot.x, spot.y + y, spot.l] }, [w, r])); hot.forEach(([x, y, k]) => e.copyTextureToTexture({ texture: at.emit, origin: [x, y] }, place(k), [TILE, TILE])); }
                q.submit([e.finish()]); await rest();
            }
            q.writeTexture({ texture: S.tiles, origin: [spot.x / TILE, spot.y / TILE, spot.l] }, where, { bytesPerRow: nx * 2 }, [nx, ny]); return spot;
        },
        give(spot) { room.mark(spot, 0); free.push(...spot.glows); },
        /** The flat pieces a, a + 1, .. of the street: for each two times four numbers, from a place in the street to a point of the pool. */
        frames(a, f) { floats.set(f, a * 8); const r = a >> 11, e = Math.ceil((a + f.length / 8) / 2048); q.writeTexture({ texture: S.tris, origin: [0, first / 2048 + r] }, charts, { offset: r * 65536, bytesPerRow: 65536 }, [4096, e - r]); },
        free() { mine.forEach(x => x.destroy()); },
    };
}
