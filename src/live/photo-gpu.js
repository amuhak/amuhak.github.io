// Photo mode through WebGPU: the page's paths, started from a lens that can stand anywhere near the standpoint. photo-gl.js says the same in WebGL.
import { FEW, GLOW, HIGH, LIGHT, MIX, QUAD, SHOW, WIDE, bound } from './gpu.js';
import { camera } from './cam.js';
export const SHOT = `
struct Shot { stand: vec3f, lens: f32, focus: f32, dark: f32, wide: u32, what: u32, part: vec2u }
@group(0) @binding(15) var<uniform> S: Shot;
fn bytes(v: u32) -> vec3f { return vec3f((vec3u(v) >> vec3u(16u, 8u, 0u)) & vec3u(255u)) / 255.; }
struct Skin { kd: vec3f, ks: vec3f, N: vec3f, M: vec3f, e: vec3f }      // colour, gloss, normal, (roughness, varnish, its roughness), glow
fn cubed(p: vec3f) -> i32 { let g = clamp(vec3i(floor((p - V.corner) / V.cube)), vec3i(0), V.cells - 1); return (g.z * V.cells.y + g.y) * V.cells.x + g.x; }
/** Light that the haze along a ray sends to its start, from anywhere: the ray in stretches of four metres, each with the lamps of the cube it passes through. Four are looked at, one lamp is asked. */
fn mist(p: vec3f, d: vec3f, len: f32) -> vec3f {
    let n = max(1., ceil(len / 4.)); let hg = V.hg; var whole = 0.; var best = 0.; var far = 0.; var f = vec3f(0.); var L = f; var P = f;
    for (var j = 0; j < 4; j++) { let z = min(n - 1., floor((f32(j) + rnd()) / 4. * n)); let a0 = z * len / n; let b0 = a0 + len / n; let w = draw(cubed(p + d * (a0 + b0) * .5)); let i = i32(w.x); let A = lamps[i]; var q = A.p; if (A.kind == 3.) { q += (A.x + A.y) / 3.; } let y = q - p; let k = dot(y, d); let h = max(length(y - k * d), .15); let a = atan2(a0 - k, h); let b = atan2(b0 - k, h); var t = h * tan(mix(a, b, rnd())); let pdf = h / (max(b - a, 1e-6) * (h * h + t * t)) / n; t = clamp(t + k, a0, b0);
    let x = p + d * t; let o = lamp(i, x); if (A.dry > 0. || lum(o.e) <= 0.) { continue; } let c = dot(o.l, d); let e = o.e * V.sigma * (1. - hg * hg) / (4. * PI * pow(1. + hg * hg - 2. * hg * c, 1.5)) * exp(-V.sigma * (t + o.d)); let u = lum(e); let v = u / (pdf * w.y); whole += v; if (rnd() * whole < v) { best = u; f = e; L = o.l; far = o.d; P = x; } }
    if (best <= 0. || ray(P, L, .02, short(far), V.root, true)) { return vec3f(0.); } return f * (whole / (4. * best));
}
`;
const START = `${SHOT}@group(0) @binding(16) var mask: texture_2d<f32>;
fn nigh(t: vec2i) -> f32 { let z = textureLoad(dist, t, 0).r; return select(0., 1. / z, z > 0.); }
/** The second recording, of what stands behind the first thing: kept below the first one in squares of 32 points, as far as the camera can ever see it. tiles: which square is where, counted from 1. x < 0: not recorded. */
@group(0) @binding(17) var tiles: texture_2d<u32>; var<private> spot: vec2i;      // the point of the picture that find() came upon, wherever it is kept
fn under(t: vec2i) -> vec2i { let n = i32(textureDimensions(tiles).x); let q = t >> vec2u(5u); if (q.x >= n) { return vec2i(-1); } let i = i32(textureLoad(tiles, q, 0).r) - 1; if (i < 0) { return vec2i(-1); } return vec2i(i % n, i / n) * 32 + (t & vec2i(31)) + vec2i(0, i32(full().y)); }
fn same(m: f32, last: f32, px: f32) -> bool { return abs(m - last) < .003 + .013 * m + px * 2.2 / full().y; }      // is it one surface; px: so many points apart, in which the ground gets that much nearer
fn nigh2(t: vec2i) -> f32 { let u = under(t); if (u.x < 0) { return 1e9; } return nigh(u); }
/** Where one of the two recordings shows this very point, x < 0: neither does. */
fn known(x: vec3f) -> vec2i { let y = x - V.eye; let m = onmap(y); if (any(m <= vec2f(0.)) || any(m >= vec2f(1.))) { return vec2i(-1); } let t = vec2i(m * full()); let f = dot(y, V.F); let r = .04 + .012 * f; if (abs(textureLoad(dist, t, 0).r - f) < r) { return t; } let u = under(t); if (u.x >= 0 && abs(textureLoad(dist, u, 0).r - f) < r) { return u; } return vec2i(-1); }
/** What a ray meets first: x, y a point of the standpoint's pictures and z = 0; z = 1: the mesh (then hit, T, E1 and E2 say where); z = 2: nothing. It walks along the ray through that picture, which knows the street far better than the mesh, and asks the mesh only where the picture cannot see. */
fn find(o: vec3f, d: vec3f) -> vec3i {
    let ms = full(); let r = o - V.eye; let A = vec3f(dot(r, V.R) / V.tanv.x, dot(r, V.U) / V.tanv.y, dot(r, V.F)); let B = vec3f(dot(d, V.R) / V.tanv.x, dot(d, V.U) / V.tanv.y, dot(d, V.F)); var a = 0.; var b = 400.; var side = 0.;
    for (var i = 0; i < 5; i++) { let g = select(-1., 1., (i & 1) == 0); var c = vec2f(A.z + g * A.x, B.z + g * B.x); if (i > 1) { c = vec2f(A.z + g * A.y, B.z + g * B.y); } if (i > 3) { side = a; c = vec2f(A.z - .7, B.z); } if (c.y > 1e-7) { a = max(a, -c.x / c.y); } else if (c.y < -1e-7) { b = min(b, -c.x / c.y); } else if (c.x < 0.) { b = -1.; } }      // the part of the ray that the picture covers; nothing in it is nearer than .7
    if (b <= a) { return vec3i(0, 0, select(2, 1, ray(o, d, .02, 400., V.root, false))); } if (side > .3 && ray(o, d, .02, side, V.root, false)) { return vec3i(0, 0, 1); }
    let z0 = A.z + B.z * a; let z1 = A.z + B.z * b; let p = vec3f((A.xy + B.xy * a) / z0, 1. / z0); let q = vec3f((A.xy + B.xy * b) / z1, 1. / z1); let half = ms * vec2f(.5, -.5); let L = max(abs(q.x - p.x) * half.x, abs(p.y - q.y) * -half.y); let n = clamp(ceil(L / 3.), 1., 256.); let top = vec2i(ms) - 1; var hid = -1.; var was = 0.; var last = 0.; var lost = false;
    for (var k = 0.; k <= n; k += 1.) {
        let s = k / n; var g = mix(p, q, s); var t = clamp(vec2i((g.xy + vec2f(1., -1.)) * half), vec2i(0), top); var m = nigh(t);
        if (g.z >= m) { if (hid >= 0.) { let e = select(mix(a, b, s), (1. / g.z - A.z) / B.z, abs(B.z) > 1e-5); if (ray(o, d, max(.02, hid), e, V.root, false)) { return vec3i(0, 0, 1); } hid = -1.; lost = false; } was = s; last = m; continue; } let here = t; var lo = was; var hi = s;
        if (hid < 0.) { for (var i = 0; i < 7 && (hi - lo) * L > 1.; i++) { let c = (lo + hi) * .5; g = mix(p, q, c); let u = clamp(vec2i((g.xy + vec2f(1., -1.)) * half), vec2i(0), top); let w = nigh(u); if (g.z < w) { hi = c; t = u; m = w; } else { lo = c; last = w; } }
        if ((k > 0. && same(m, last, 0.)) || L < .5) { spot = t; return vec3i(t, 0); } g = mix(p, q, lo); hid = select(mix(a, b, lo), (1. / g.z - A.z) / B.z, abs(B.z) > 1e-5); was = lo; hi = s; g = mix(p, q, s); t = here; }
        // between the first thing and the second, until it meets that one
        if (lost) { continue; } var one = same(m, last, (hi - lo) * L); if (!one) { m = nigh2(t); if (g.z >= m) { was = s; last = m; continue; } }      // one: what it saw behind the first thing goes on beside it, in the first recording
        for (var i = 0; i < 7 && (hi - lo) * L > 1.; i++) { let c = (lo + hi) * .5; g = mix(p, q, c); let u = clamp(vec2i((g.xy + vec2f(1., -1.)) * half), vec2i(0), top); var w = nigh(u); var o1 = true; if (g.z < w && !same(w, last, (c - lo) * L)) { w = nigh2(u); o1 = false; } if (g.z < w) { hi = c; t = u; m = w; one = o1; } else { lo = c; last = w; } }
        if (!same(m, last, 0.)) { lost = true; continue; } let z = 1. / m; let e = select(mix(a, b, hi), (z - A.z) / B.z, abs(B.z) > 1e-5); if (ray(o, d, max(.02, hid + .01), e - .03 - .012 * z, V.root, false)) { return vec3i(0, 0, 1); } spot = t; if (!one) { t = under(t); } return vec3i(t, 0);
    }
    if (hid >= 0. && ray(o, d, max(.02, hid), 400., V.root, false)) { return vec3i(0, 0, 1); } if (hid < 0. && b < 399. && ray(o, d, b, 400., V.root, false)) { return vec3i(0, 0, 1); } return vec3i(0, 0, 2);
}
/** What a point of the standpoint's picture sends out by itself, unless it is a sign and they are off. */
fn shine(t: vec2i) -> vec3f { if (S.dark > 0. && textureLoad(mask, t / 2, 0).r > .5) { return vec3f(0.); } return dec4(textureLoad(emit, t, 0)); }
/** What a triangle is made of: what the recordings show there; else what they show of the same surface somewhere near, another place each time, which comes out as its average; else its one colour. */
fn skin(R: vec4u, N: vec3f, x: vec3f) -> Skin {
    var t = known(x); if (t.x < 0 && lum(dec(bytes(R.z))) < .01) { let f = frame(N); let a = f[0] * dot(V.F, f[0]) + f[1] * dot(V.F, f[1]); var l = .15; for (var i = 0; i < 9; i++) { let u = 2. * PI * rnd(); let r = l * (.6 + .8 * rnd()); l *= 1.6; let c = known(x + (f[0] * cos(u) + f[1] * sin(u) + a * 1.5) * r); if (c.x >= 0 && dot(bent(c), N) > .6 && lum(shine(c)) < .01) { t = c; break; } } }
    if (t.x >= 0) { let a = textureLoad(col, t, 0).rgb; let b = textureLoad(gls, t, 0).rgb; return Skin(a * a, b * b, N, textureLoad(mat, t, 0).rgb, shine(t)); } let a = bytes(R.y); return Skin(a * a, vec3f(0.), N, vec3f(1., 0., 1.), dec(bytes(R.z)));
}
`;
const PATH = `fn path(q: vec2u) -> vec3f {
    s = (q.x * 1973u + q.y * 9277u + job.n * 26699u) | 1u; rnd(); s ^= q.y * 2654435769u + q.x * 3812015801u + job.n * 1597334677u; rnd(); var sum = vec3f(0.); var k = vec3f(1.); let sigma = V.sigma;
    let ms = full(); let px = max(vec2f(1.), V.size / V.vtan * V.tanv / ms); let v = (vec2f(q) + .5 + (vec2f(rnd(), rnd()) - .5) * px) / V.size * 2. - 1.; var d = V.vF + V.vR * v.x * V.vtan.x + V.vU * v.y * V.vtan.y; var o = S.stand;
    if (S.lens > 0.) { let r = S.lens * sqrt(rnd()); let a = 2. * PI * rnd(); let l = V.vR * r * cos(a) + V.vU * r * sin(a); o += l; d = d * S.focus - l; } d = normalize(d);      // a thin lens: whatever lies in the plane of focus stays where it is
    let w = find(o, d); let t = w.xy; let mesh = w.z == 1; var N = vec3f(0., 0., 1.); var R = vec4u(0u); var len = V.far; if (mesh) { N = normalize(cross(E1, E2)); R = tri(u32(hit), 1u); len = T; } else if (w.z == 0) { d = V.eye + toward(spot) * textureLoad(dist, t, 0).r - o; len = length(d); d /= len; } let end = o + d * select(len, 300., w.z == 2) - V.eye; let gone = w.z == 2 || distance(o + d * len, V.eye) > V.far; if (gone) { len = V.far; }
    // shop windows: a pane in front of what is behind it
    var pane = false; var p = o;
    if (V.glass >= 0 && ray(o, d, .05, len - .01, V.glass, false)) { let g = normalize(cross(E1, E2)); let c = abs(dot(g, d)); var f = .04 + .96 * pow(1. - c, 5.); f = min(1., 2. * f / (1. + f)); let pick = clamp(f * 3., .25, .9); if (rnd() < pick) { pane = true; k *= f / pick; len = T; p = o + d * T; d = reflect(d, g); p += d * .01; } else { k *= (1. - f) / (1. - pick); } }
    var d0 = d; if (pane) { d0 = normalize(p - o); } sum += k * few(mist(o, d0, len), 6.); if (!pane) { sum += k * V.glow / sigma * (1. - exp(-sigma * len)); } k *= exp(-sigma * len); var sharp = pane; var e = .01;
    if (!pane) {
        if (gone) { return sum + k * sky(normalize(end)); } var kd: vec3f; var ks = vec3f(0.); var M = vec3f(1., 0., 1.);
        if (dot(N, d) > 0. && mesh) { N = -N; } if (mesh) { let q = skin(R, N, o + d * len); kd = q.kd; ks = q.ks; N = q.N; M = q.M; if (dot(N, d) > 0.) { N = normalize(N - 1.02 * dot(N, d) * d); } sum += k * q.e; }
        else { kd = textureLoad(col, t, 0).rgb; ks = textureLoad(gls, t, 0).rgb; N = bent(t); M = textureLoad(mat, t, 0).rgb; kd *= kd; ks *= ks; if (dot(N, d) > 0.) { N = normalize(N - 1.02 * dot(N, d) * d); } sum += k * shine(t); var K = textureLoad(thr, vec2i((vec2f(t) + .5) / vec2f(textureDimensions(col)) * vec2f(textureDimensions(thr))), 0).rgb; K *= K; let thin = lum(K); if (thin > .004) { let a = thin / (thin + lum(kd) + lum(ks)); if (rnd() < a) { N = -N; kd = K / a; ks = vec3f(0.); } else { kd /= 1. - a; ks /= 1. - a; } } }      // an umbrella lets light through
        p = o + d * len; e = .01 + .0022 * len; p += N * e; let r = clamp(M.r, .02, 1.); let cr = clamp(M.b, .02, 1.); let F1 = M.g * (.04 + .96 * pow(1. - max(-dot(N, d), 0.), 5.)); let kc = min(vec3f(F1), ks); let kb = ks - kc;
        sum += k * few(direct(p, N, -d, kd, kb, r, 6, e), 30.);
        let a = lum(kd) + .01; let b = lum(kb) * 1.5; let c = lum(kc) * 1.5; let u = rnd() * (a + b + c);
        if (u < a) { k *= kd * (a + b + c) / a; d = around(N); } else { let top = u < a + c; let h = facet(-d, N, select(r, cr, top)); let l = reflect(d, h); if (top) { k *= kc * (a + b + c) / c; } else { k *= kb * (a + b + c) / b; } if (dot(l, N) <= 0.) { return sum; } d = l; sharp = true; }
    }
    for (var i = 0; i < V.bounces; i++) {
        if (!ray(p, d, e, 400., V.root, false)) { sum += k * few(sky(d), 20.); break; }
        let l = T; var N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) { N = -N; } let x = p + d * l; let R = tri(u32(hit), 1u); let a_ = bytes(R.y); var kd = a_ * a_; var g = dec(bytes(R.z)); let listed = (R.x >> 31u) == 1u;
        if (i == 0) { let y = x - V.eye; let m = onmap(y); if (m.x > 0. && m.y > 0. && m.x < 1. && m.y < 1.) { let c = vec2i(m * ms); let f = dot(y, V.F); if (abs(textureLoad(dist, c, 0).r - f) < .04 + .012 * f) { let a = textureLoad(col, c, 0).rgb; let b = textureLoad(gls, c, 0).rgb; kd = min(a * a + b * b * .8, vec3f(.92)); g = shine(c); } } }      // the standpoint's own pictures know it better
        let k0 = k; k *= exp(-sigma * l); sum += k0 * V.glow / sigma * (1. - exp(-sigma * l)); if (sharp && i == 0) { sum += k0 * few(mist(p, d, l), 4.); }
        if (sharp || !listed) { sum += few(k * g, select(6., 60., sharp)); } p = x + N * (.004 + .0004 * l); e = .004; sum += few(k * direct(p, N, -d, kd, vec3f(0.), 1., 3, e), 12.); k *= kd; sharp = false; let a = min(.95, max(k.r, max(k.g, k.b)) * 2.); if (i > 0) { if (rnd() > a) { break; } k /= a; } d = around(N);
    }
    return sum;
}
`;
/** One more path for every point. */
export const SHOOT = `@compute @workgroup_size(${WIDE}, ${HIGH}) fn shoot(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) at_: u32) {
    me = at_; if (g.x >= S.wide || g.y >= job.rows) { return; } let q = vec2u(g.x, g.y + job.row); rays = 0.; var o = path(q + S.part); if (any((bitcast<vec3u>(o) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)) || lum(o) > 1e4) { o = vec3f(0.); } let i = q.y * S.wide + q.x; sum[i] = sum[i] + vec4f(o, rays);
}`;
// What the denoiser is told about each point, without grain: the colour of what is there (what == 0), or which way it faces.
const GUIDE = `@compute @workgroup_size(${WIDE}, ${HIGH}) fn guide(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) at_: u32) {
    me = at_; if (g.x >= S.wide || g.y >= job.rows) { return; } let here = vec2u(g.x, g.y + job.row); let q = here + S.part; var whole = vec3f(0.); let ms = full(); let px = max(vec2f(1.), V.size / V.vtan * V.tanv / ms);
    for (var i = 0u; i < 8u; i++) {
        s = (q.x * 1973u + q.y * 9277u + i * 26699u) | 1u; rnd(); let v = (vec2f(q) + .5 + (vec2f(rnd(), rnd()) - .5) * px) / V.size * 2. - 1.; var d = V.vF + V.vR * v.x * V.vtan.x + V.vU * v.y * V.vtan.y; var o = S.stand; if (S.lens > 0.) { let r = S.lens * sqrt((f32(i) + rnd()) / 8.); let a = 2. * PI * rnd(); let l = V.vR * r * cos(a) + V.vU * r * sin(a); o += l; d = d * S.focus - l; } d = normalize(d);
        let w = find(o, d); var N: vec3f; var c: vec3f; var e: vec3f; if (w.z == 2) { whole += select(vec3f(0.), vec3f(1.), S.what == 0u); continue; } if (w.z == 1) { N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) { N = -N; } let k = skin(tri(u32(hit), 1u), N, o + d * T); c = k.kd + k.ks; e = k.e; } else { let a = textureLoad(col, w.xy, 0).rgb; let b = textureLoad(gls, w.xy, 0).rgb; N = bent(w.xy); c = a * a + b * b; e = shine(w.xy); }
        whole += select(N, min(c + e / (1. + e), vec3f(1.)), S.what == 0u);
    } sum[here.y * S.wide + here.x] = vec4f(whole / 8., 1.);
}`;
// A large picture is made in tiles. What is known of a tile rests in the page's memory, four bytes a point: three numbers of nine bits and the power of two they share. fold: the paths just traced go into it; peek: the tile, made smaller, into the picture on the screen; develop: glow, brightness and film curve, as they reach the file. Rows count from the bottom, only the file's from the top.
const TONE = 'x = clamp(log(1. + max(c, vec3f(0.)) * 80.) / 6.867974, vec3f(0.), vec3f(1.)); x = textureSampleLevel(tone, soft, x * (16. / 17.) + .5 / 17., 0.).rgb;';
const TILES = `
struct Part { full: vec2f, at: vec2f, size: vec2u, small: vec2u, had: f32, more: f32, gain: f32 } @group(0) @binding(0) var<uniform> P: Part;
fn power(e: i32) -> f32 { return bitcast<f32>(u32(e + 103) << 23u); } fn dice(q: vec2u) -> f32 { var s = (q.x * 1973u + q.y * 9277u + u32(P.had) * 26699u) | 1u; s = s * 747796405u + 2891336453u; s = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return f32(((s >> 22u) ^ s) >> 8u) / 16777216.; }
fn pack(c: vec3f, r: f32) -> u32 { let m = max(c.r, max(c.g, c.b)); var e = 0; if (m > power(0)) { e = clamp(i32((bitcast<u32>(m) >> 23u)) - 127 + 16, 0, 31); } if (m / power(e) >= 511. && e < 31) { e++; } let v = vec3u(min(floor(max(c, vec3f(0.)) / power(e) + r), vec3f(511.))); return v.r | (v.g << 9u) | (v.b << 18u) | (u32(e) << 27u); }
fn unpack(u: u32) -> vec3f { return vec3f(vec3u(u, u >> 9u, u >> 18u) & vec3u(511u)) * power(i32(u >> 27u)); }
@group(0) @binding(1) var<storage, read> sum: array<vec4f>; @group(0) @binding(2) var<storage, read_write> tile: array<u32>;
@compute @workgroup_size(8, 8) fn fold(@builtin(global_invocation_id) g: vec3u) { if (any(g.xy >= P.size)) { return; } let i = g.y * P.size.x + g.x; var c = sum[i].rgb; if (P.had > 0.) { c += unpack(tile[i]) * P.had; } tile[i] = pack(c / (P.had + P.more), dice(g.xy + vec2u(P.at))); }
@group(0) @binding(3) var<storage, read_write> screen: array<vec4f>;
@compute @workgroup_size(8, 8) fn peek(@builtin(global_invocation_id) g: vec3u) {
    let k = P.full / vec2f(P.small); let q = g.xy + vec2u(floor(P.at / k)); if (any(q >= P.small)) { return; } let lo = vec2i(floor(vec2f(q) * k)) - vec2i(P.at); let hi = max(lo + 1, vec2i(floor(vec2f(q + 1u) * k)) - vec2i(P.at)); let a = max(lo, vec2i(0)); let b = min(hi, vec2i(P.size)); if (any(b <= a)) { return; }
    var c = vec3f(0.); for (var y = a.y; y < b.y; y++) { for (var x = a.x; x < b.x; x++) { c += unpack(tile[u32(y) * P.size.x + u32(x)]); } } screen[q.y * P.small.x + q.x] = vec4f(c / f32((b.x - a.x) * (b.y - a.y)), 0.);
}
@group(0) @binding(4) var near: texture_2d<f32>; @group(0) @binding(5) var wide: texture_2d<f32>; @group(0) @binding(6) var tone: texture_3d<f32>; @group(0) @binding(7) var soft: sampler; @group(0) @binding(8) var<storage, read_write> file: array<u32>;
@compute @workgroup_size(8, 8) fn develop(@builtin(global_invocation_id) g: vec3u) {
    if (any(g.xy >= P.size)) { return; } let q = (vec2f(g.xy) + P.at + .5) / P.full; var c = unpack(tile[g.y * P.size.x + g.x]) + textureSampleLevel(near, soft, q, 0.).rgb * .045 + textureSampleLevel(wide, soft, q, 0.).rgb * .010; let e = q - .5; c *= P.gain * (1. - dot(e, e) * .8); var x: vec3f; ${TONE} file[(P.size.y - 1u - g.y) * P.size.x + g.x] = pack4x8unorm(vec4f(x + (dice(g.xy + vec2u(P.at)) - .5) / 255., 1.));
}`;
/** W: a street of its own instead of the page's pictures and mesh (street-gpu.js). */
export async function photo(T, mask, W) {
    const { d, q } = T, B = GPUBufferUsage, S = GPUShaderStage, shot = T.buf(48, B.UNIFORM | B.COPY_DST), put = a => { const b = T.buf(a.byteLength, B.STORAGE | B.COPY_DST); q.writeBuffer(b, 0, a); return b; }, C = S.COMPUTE, read = { visibility: C, buffer: { type: 'read-only-storage' } }, tex = { visibility: C, texture: {} }, whole = { visibility: C, texture: { sampleType: 'uint' } };
    const X = GPUTextureUsage, flat = (format, ...all) => { const size = [all[0].size[0], all.reduce((h, a) => h + a.size[1], 0)], t = d.createTexture({ size, format, usage: X.TEXTURE_BINDING | X.COPY_DST }); let y = 0; for (const { size: s, px } of all) { q.writeTexture({ texture: t, origin: [0, y] }, px, { bytesPerRow: s[0] * px.BYTES_PER_ELEMENT }, s); y += s[1]; } return t; };      // one or more tables, each below the one before
    let veil = W ? null : flat('r8unorm', mask), where = W ? null : flat('r16uint', { size: [1, 1], px: new Uint16Array(1) }), base = T.parts, fine = [];
    const layout = W ? W.layout : d.createBindGroupLayout({ entries: [{ visibility: C, buffer: { hasDynamicOffset: true } }, whole, whole, read, read, ...Array(8).fill(tex), { visibility: C, texture: { sampleType: 'unfilterable-float' } }, { visibility: C, sampler: {} }, { visibility: C, buffer: {} }, tex, whole].map((e, binding) => ({ binding, ...e })) }), group = parts => W ? W.group(shot) : d.createBindGroup({ layout, entries: bound([...parts, shot, veil.createView(), where.createView()]) });
    const make = code => d.createShaderModule({ code }), draw = (code, entryPoint, format, constants) => { const module = make(code); return d.createRenderPipelineAsync({ layout: 'auto', vertex: { module, entryPoint: 'quad' }, fragment: { module, entryPoint, constants, targets: [{ format }] } }); };
    const P = camera(T, {
        plain: null, sum: null, T: null, strong: T.strongest(), scene: group(T.parts),
        tell(slot, bounces) { T.tell.call(this, slot, bounces); const b = new ArrayBuffer(48), f = new Float32Array(b), u = new Uint32Array(b); f.set([...this.stand, this.lens, this.focus, this.dark ? 1 : 0]); u.set([this.w, this.what ?? 0, ...this.at], 6); q.writeBuffer(shot, 0, b); },
        /** The standpoint's pictures once more, finer, and below them those of what stands behind the first things: pics: [name, how to get either], one after the other in memory; dist and mask: tables for both; tiles: where what is. Throws and changes nothing if they do not fit. */
        async finer({ pics, dist, mask, tiles }) {
            const made = [], parts = [...T.parts], at = ['col', 'gls', 'nrm', 'mat', 'thr', 'emit', 'env', 'probe', 'dist'], keep = (k, t) => { parts[5 + at.indexOf(k)] = t.createView(); }; try {
                for (const [k, ...open] of pics) { const all = await Promise.all(open.map(f => f())); await T.safe(() => { const t = d.createTexture({ size: [all[0].width, all.reduce((h, p) => h + p.height, 0)], format: 'rgba8unorm', usage: X.TEXTURE_BINDING | X.COPY_DST | X.RENDER_ATTACHMENT }); made.push(t); let y = 0; for (const p of all) { q.copyExternalImageToTexture({ source: p }, { texture: t, origin: [0, y] }, [p.width, p.height]); y += p.height; } keep(k, t); }); all.forEach(p => p.close()); }
                await T.safe(() => { const t = flat('r32float', ...dist); made.push(t); keep('dist', t); made.push(flat('r8unorm', ...mask), flat('r16uint', tiles)); }); if (T.lost()) throw new Error(T.lost());
            } catch (e) { made.forEach(t => t.destroy()); throw e; } veil.destroy(); where.destroy(); where = made.pop(); veil = made.pop(); fine = made; base = parts; this.regroup();
        },
        regroup() { const p = [...base]; if (this.dark) { p[2] = this.own2; p[3] = this.own3; p[4] = this.own4; } this.scene = group(p); },
        show(...a) { q.writeBuffer(this.now, 24, new Float32Array([this.gain])); T.show.apply(this, a); },
        /** Other lamps, and triangles that do or do not glow. */
        lights({ tris, lamps, grid, count, own }, dark) { this.dark = dark; this.lit = { count, own }; if (dark) { this.own2 ??= T.table(tris); this.own3 ??= put(lamps); this.own4 ??= put(grid); } this.regroup(); },
        /** The same camera for a picture of full[0] by full[1] points, made in tiles of no more than most[0] by most[1]. */
        async tiles(full, most) {
            const P = this, n = most[0] * most[1], [sum, tile, file] = await T.safe(() => [16, 4, 4].map(k => T.buf(n * k, B.STORAGE | B.COPY_DST | B.COPY_SRC))), part = T.buf(48, B.UNIFORM | B.COPY_DST), own = d.createBindGroup({ layout: T.sums, entries: [{ binding: 0, resource: { buffer: T.jobs, size: 16 } }, { binding: 1, resource: { buffer: sum } }] });
            if (!T.tiled) { const module = make(TILES); T.tiled = await T.safe(async () => Object.fromEntries(await Promise.all(['fold', 'peek', 'develop'].map(async k => [k, await d.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: k } })])))); }
            const bind = (p, what) => d.createBindGroup({ layout: p.getBindGroupLayout(0), entries: Object.entries(what).map(([k, r]) => ({ binding: +k, resource: r instanceof GPUBuffer ? { buffer: r } : r })) }), tell = (O, had, more) => { const b = new ArrayBuffer(48), f = new Float32Array(b), u = new Uint32Array(b); f.set([...full, ...O.at]); u.set([O.w, O.h, P.w, P.h], 4); f.set([had, more, P.gain], 8); q.writeBuffer(part, 0, b); };
            const go = (e, k, what, w, h) => { const p = e.beginComputePass(), l = T.tiled[k]; p.setPipeline(l); p.setBindGroup(0, bind(l, what)); p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); p.end(); }, small = (e, O) => go(e, 'peek', { 0: part, 2: tile, 3: P.sum }, O.w * P.w / full[0] + 2, O.h * P.h / full[1] + 2);
            const fetch = async (e, from, n) => { const b = T.buf(n, B.COPY_DST | B.MAP_READ); e.copyBufferToBuffer(from, 0, b, 0, n); q.submit([e.finish()]); try { await b.mapAsync(GPUMapMode.READ); return new Uint8Array(b.getMappedRange().slice(0)); } finally { b.destroy(); } };
            return Object.assign(Object.create(P), {
                full, sum, to: { sum: own },
                /** Go on with a tile: { x, y, w, h, n: passes so far, px: what is known }. */
                open(t) { Object.assign(this, { w: t.w, h: t.h, at: [t.x, t.y], n: t.n, row: 0, had: t.n }); if (t.n) q.writeBuffer(tile, 0, t.px); const e = d.createCommandEncoder(); e.clearBuffer(sum); q.submit([e.finish()]); this.tell(0, 3); },
                /** Its new state, on the screen at once and here as soon as the chip has done it. */
                close() { tell(this, this.had, this.n - this.had); const e = d.createCommandEncoder(); go(e, 'fold', { 0: part, 1: sum, 2: tile }, this.w, this.h); small(e, this); return fetch(e, tile, this.w * this.h * 4); },
                recall(t) { const O = { w: t.w, h: t.h, at: [t.x, t.y] }; tell(O, 0, 0); q.writeBuffer(tile, 0, t.px); const e = d.createCommandEncoder(); small(e, O); q.submit([e.finish()]); },
                develop(t) { const O = { w: t.w, h: t.h, at: [t.x, t.y] }, v = P.T.map(x => x.createView()); tell(O, 0, 0); q.writeBuffer(tile, 0, t.px); const e = d.createCommandEncoder(); go(e, 'develop', { 0: part, 2: tile, 4: v[2], 5: v[5], 6: T.tone.createView(), 7: T.soft, 8: file }, t.w, t.h); return fetch(e, file, t.w * t.h * 4); },
                shut() { [sum, tile, file, part].forEach(b => b.destroy()); },
            });
        },
        /** For the denoiser: [colours, directions] of the points from x, y on in a picture of full[0] by full[1], four numbers each; some rows at a time, so that a slow chip still answers. */
        async guide(full, x, y, w, h) {
            const n = w * h * 16, a = []; this.p.guide ??= await T.safe(() => d.createComputePipelineAsync({ layout: d.createPipelineLayout({ bindGroupLayouts: [layout, T.sums] }), compute: { module: make(W ? W.guide : T.head + LIGHT + FEW + START + GUIDE), entryPoint: 'guide' } }));
            const [sum, back] = await T.safe(() => [T.buf(n, B.STORAGE | B.COPY_SRC), T.buf(n, B.COPY_DST | B.MAP_READ)]), to = d.createBindGroup({ layout: T.sums, entries: [{ binding: 0, resource: { buffer: T.jobs, size: 16 } }, { binding: 1, resource: { buffer: sum } }] }), O = Object.assign(Object.create(this), { full, w, h, at: [x, y] });
            try { for (const what of [0, 1]) { O.what = what; O.tell(0, 0); for (let r = 0; r < h; r += 128) { O.run(this.p.guide, 0, to, [[r, Math.min(128, h - r), 0]]); await q.onSubmittedWorkDone(); } const e = d.createCommandEncoder(); e.copyBufferToBuffer(sum, 0, back, 0, n); q.submit([e.finish()]); await back.mapAsync(GPUMapMode.READ); a.push(new Float32Array(back.getMappedRange().slice(0))); back.unmap(); } return a; } finally { sum.destroy(); back.destroy(); }
        },
        /** Everything of its own goes; the page's tracer makes its pictures anew. */
        leave() { W?.free(); [this.plain, this.sum, ...this.T ?? [], veil, where, ...fine, shot, this.own3, this.own4].forEach(x => x?.destroy()); T.w = 0; }, ...W?.own,
    });
    [T.plain, T.sum, ...T.T ?? []].forEach(x => x?.destroy());
    P.p = { ...T.p, ...await T.safe(async () => { const [trace, mix, show, first] = await Promise.all([d.createComputePipelineAsync({ layout: d.createPipelineLayout({ bindGroupLayouts: [layout, T.sums] }), compute: { module: make(W ? W.path : T.head + LIGHT + FEW + START + PATH + SHOOT), entryPoint: 'shoot' } }), draw(MIX(true), 'mixed', T.light), draw(SHOW(true), 'show', T.face), W ? draw(GLOW, 'down', T.light, { first: 1, over: 1 }) : T.p.first /* in the film only what is brighter than this glows */]); return { trace, mix, show, first }; }) }; return P;
}
