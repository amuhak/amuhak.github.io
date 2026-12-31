// The same street traced through WebGPU: paths are followed in a compute shader and added up in plain memory. tracer.js is the older way and stays the measure: same scene, same light, same dice, so both must come to the same picture.
import { AROUND, Eye, distances } from './eye.js';
export const WIDE = 8, HIGH = 4, SLOT = 256, JOBS = 32, GRID = 32, LIST = 24;      // a group of points as large as most chips take at once; LIST: the longest list of nodes still to be searched, in 300,000 rays it never held more than 9
// The first picture on a new chip, 64 by 64 points, two passes: how bright its four quarters come out, and rays per point and pass. Measured with both tracers; tests/traced.spec.js says so when the street has changed.
const SEEN = { light: [80.7, 95.9, 76.4, 67.6], rays: 5.522 };
export const f3 = a => `vec3f(${a.map(v => Math.fround(v).toExponential()).join(', ')})`, SCENE = ({ grid, lo, step, street }) => `
struct View { eye: vec3f, far: f32, F: vec3f, hg: f32, R: vec3f, cube: f32, U: vec3f, vF: vec3f, root: i32, vR: vec3f, glass: i32, vU: vec3f, own: i32, sigma: vec3f, bounces: i32, glow: vec3f, corner: vec3f, tanv: vec2f, vtan: vec2f, size: vec2f, tile: vec2f, cells: vec3i, many: i32, best: array<vec4i, 2> }
struct Lamp { p: vec3f, kind: f32, x: vec3f, th: f32, y: vec3f, k: f32, n: vec3f, shine: f32, e: vec3f, dry: f32 } struct Job { row: u32, rows: u32, n: u32 }
@group(0) @binding(0) var<uniform> V: View; @group(0) @binding(1) var nodes: texture_2d<u32>; @group(0) @binding(2) var tris: texture_2d<u32>; @group(0) @binding(3) var<storage, read> lamps: array<Lamp>; @group(0) @binding(4) var<storage, read> draws: array<vec4f>;
${street ? street.pictures : '@group(0) @binding(5) var col: texture_2d<f32>; @group(0) @binding(6) var gls: texture_2d<f32>; @group(0) @binding(7) var nrm: texture_2d<f32>; @group(0) @binding(10) var emit: texture_2d<f32>;'} @group(0) @binding(8) var mat: texture_2d<f32>; @group(0) @binding(9) var thr: texture_2d<f32>; @group(0) @binding(11) var env: texture_2d<f32>; @group(0) @binding(12) var probe: texture_2d<f32>; @group(0) @binding(13) var dist: texture_2d<f32>; @group(0) @binding(14) var wrap: sampler;
@group(1) @binding(0) var<uniform> job: Job; @group(1) @binding(1) var<storage, read_write> sum: array<vec4f>;
const PI = 3.14159265; const HAZE = ${grid}; const LO = ${f3(lo)}; const STEP = ${f3(step)}; const FINE = ${f3(step.map(v => 1 / v))}; var<private> s: u32; var<private> T: f32; var<private> hit: i32; var<private> E1: vec3f; var<private> E2: vec3f; var<private> rays: f32; var<private> me: u32; var<workgroup> list: array<u32, ${LIST * WIDE * HIGH}>;
/** A lamp's ray stops a little short of it. */
fn short(d: f32) -> f32 { return ${street ? 'd * .9995 - .002' : 'd * .985 - .03'}; }
fn rnd() -> f32 { s = s * 747796405u + 2891336453u; let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return f32((w >> 22u) ^ w) * 2.3283064e-10; }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(.2126, .7152, .0722)); } fn dec(x: vec3f) -> vec3f { return (exp(x * 6.867974) - 1.) / 80.; } fn dec4(t: vec4f) -> vec3f { return dec(t.rgb); }
fn frame(n: vec3f) -> mat2x3f { let g = select(-1., 1., n.z >= 0.); let p = -1. / (g + n.z); let q = n.x * n.y * p; return mat2x3f(vec3f(1. + g * n.x * n.x * p, g * q, -g * n.x), vec3f(q, g + n.y * n.y * p, -n.y)); }
/** Single bytes, and the lower halves, of whole numbers; the lowest bit that is set. */
fn four(u: u32) -> vec4f { return vec4f((vec4u(u) >> vec4u(0u, 8u, 16u, 24u)) & vec4u(255u)); } fn two(u: u32) -> vec2f { return vec2f((vec2u(u) >> vec2u(0u, 8u)) & vec2u(255u)); } fn low(u: vec3u) -> vec3f { return vec3f(u & vec3u(65535u)); } fn first(u: u32) -> u32 { return (bitcast<u32>(f32(u & (~u + 1u))) >> 23u) - 127u; }
fn node(q: vec2u, i: u32) -> vec4u { return textureLoad(nodes, q + vec2u(i, 0u), 0); } fn tri(k: u32, i: u32) -> vec4u { return textureLoad(tris, vec2u(((k & ${street ? 2047 : 1023}u) << 1u) + i, k >> ${street ? 11 : 10}u), 0); }
/** The nearest triangle between a and b along a ray, or any at all. The ray is brought onto the street's grid, where everything is a whole number (worker.js says how it is laid out); how far along something lies is the same there. list: brothers still to be searched, the first of them and a bit for each; in the group's own memory, which is on the chip. */
fn ray(p_: vec3f, d_: vec3f, a: f32, b: f32, root: i32, just: bool) -> bool {
    rays += 1.; T = b; hit = -1; ${street ? street.first : 'let p = (p_ - LO) * FINE; let d = d_ * FINE;'} let up = d >= vec3f(0.); let v = 1. / (select(vec3f(-1.), vec3f(1.), up) * max(abs(d), vec3f(1e-6))); var sp = 0u; var base = u32(${street ? street.root : 'root'}); var left = 1u; var pick = 0u;
    for (var g = 0; g < 700; g++) {
        left &= ~(1u << pick); if (left != 0u) { list[sp * ${WIDE * HIGH}u + me] = (base << 8u) | left; sp++; }
        let q = vec2u(((base + pick) & 511u) << 2u, (base + pick) >> 9u); let A = node(q, 0u); let B = node(q, 1u); let C = node(q, 2u); let X = node(q, 3u).xyz; let o = (low(vec3u(A.x, A.x >> 16u, A.y)) - p) * v; let w = low(vec3u(A.y >> 16u, A.z, A.z >> 16u)) * .0078125 * v;
        let L = vec3u(B.zw, C.x); let H = C.yzw; let l = select(H, L, up); let h = select(L, H, up); let l2 = select(X >> vec3u(16u), X, up); let h2 = select(X, X >> vec3u(16u), up);
        let near = max(max(o.x + w.x * four(l.x), o.y + w.y * four(l.y)), max(o.z + w.z * four(l.z), vec4f(a))); let hits = near <= min(min(o.x + w.x * four(h.x), o.y + w.y * four(h.y)), min(o.z + w.z * four(h.z), vec4f(T)));
        let near2 = max(max(o.x + w.x * two(l2.x), o.y + w.y * two(l2.y)), max(o.z + w.z * two(l2.z), vec2f(a))); let hits2 = near2 <= min(min(o.x + w.x * two(h2.x), o.y + w.y * two(h2.y)), min(o.z + w.z * two(h2.z), vec2f(T)));
        let all = select(0u, 1u, hits.x) | select(0u, 2u, hits.y) | select(0u, 4u, hits.z) | select(0u, 8u, hits.w) | select(0u, 16u, hits2.x) | select(0u, 32u, hits2.y); let n = A.w >> 28u; base = A.w & 0xfffffffu; left = all & ((1u << n) - 1u); var leaves = (all >> n) << n;
        // on to the nearest child; a lamp's ray to the first, they stand in the order that stops such rays soonest
        if (just) { pick = first(left); } else { let t = select(vec4u(0xffffffffu), (bitcast<vec4u>(near) & vec4u(0xfffffff8u)) | vec4u(0u, 1u, 2u, 3u), hits & (vec4u(0u, 1u, 2u, 3u) < vec4u(n))); let t2 = select(vec2u(0xffffffffu), (bitcast<vec2u>(near2) & vec2u(0xfffffff8u)) | vec2u(4u, 5u), hits2 & (vec2u(4u, 5u) < vec2u(n))); pick = min(min(min(t.x, t.y), min(t.z, t.w)), min(t2.x, t2.y)) & 7u; }
        // the triangles of every leaf it meets, one after the other: a leaf's first is found by adding up the sizes before it
        var i = 1u; var e = 0u; for (var z = 0; z < 48; z++) {
            if (i > e) { if (leaves == 0u) { break; } let j = first(leaves) * 4u; leaves &= leaves - 1u; let m = B.y & ((1u << j) - 1u); i = B.x + ((((m & 0x0f0f0f0fu) + ((m >> 4u) & 0x0f0f0f0fu)) * 0x01010101u) >> 24u); e = i + ((B.y >> j) & 15u) - 1u; }
            let R = tri(i, 0u); let O = low(vec3u(R.x, R.x >> 16u, R.y)); let e1 = low(vec3u(R.y >> 16u, R.z, R.z >> 16u)) - O; let e2 = low(vec3u(R.w, R.w >> 16u, tri(i, 1u).x)) - O; let h = cross(d, e2); let c = dot(e1, h); let q = 1. / c; let w = p - O; let x = dot(w, h) * q; let m = cross(w, e1); let y = dot(d, m) * q; let t = dot(e2, m) * q;
            if ((x >= 0.) & (y >= 0.) & (x + y <= 1.) & (t > a) & (t < T) & (abs(c) >= 5e-5)) { T = t; hit = i32(i); E1 = e1; E2 = e2;${street ? street.met : ''} if (just) { return true; } } i++;
        }
        if (left == 0u) { if (sp == 0u) { break; } sp--; let k = list[sp * ${WIDE * HIGH}u + me]; base = k >> 8u; left = k & 255u; pick = first(left); }
    }
    ${street ? street.last : 'if (hit >= 0) { E1 *= STEP; E2 *= STEP; }'} return hit >= 0;
}
fn sky(d: vec3f) -> vec3f {
    let p = vec2f(.5 + atan2(-d.x, -d.y) / (2. * PI), acos(clamp(d.z, -1., 1.)) / PI); let c = dec4(textureSampleLevel(env, wrap, vec2f(p.x, min(p.y * ${AROUND.size[0] / 2 / AROUND.size[1]}, ${(AROUND.ring - .5) / AROUND.size[1]})), 0.)); let q = (p - vec2f(${AROUND.ends[0]}, ${AROUND.ends[2]})) * vec2f(${1 / (AROUND.ends[1] - AROUND.ends[0])}, ${1 / (AROUND.ends[3] - AROUND.ends[2])}); let e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)); if (e <= 0.) { return c; }
    return mix(c, dec4(textureSampleLevel(env, wrap, (q * vec2f(${AROUND.fine[0] - 1}., ${AROUND.fine[1] - 1}.) + vec2f(.5, ${AROUND.ring}.5)) / vec2f(${AROUND.size[0]}., ${AROUND.size[1]}.), 0.)), min(e * 40., 1.));
}
/** Where a direction from the standpoint falls in its pictures. */
fn onmap(d: vec3f) -> vec2f { let f = dot(d, V.F); if (f < .05) { return vec2f(-1.); } return vec2f(dot(d, V.R), -dot(d, V.U)) / f / V.tanv * .5 + .5; }
struct Light { e: vec3f, d: f32, l: vec3f, shine: f32 }
/** A point on lamp i as seen from p: its direction, its distance, and how much light it would send. */
fn lamp(i: i32, p: vec3f) -> Light {
    let A = lamps[i]; let u = rnd(); let v = rnd();
    if (A.kind == 2.) { var q = A.p - p;${street ? ' let F = frame(normalize(q)); q += (F[0] * cos(v * 2. * PI) + F[1] * sin(v * 2. * PI)) * A.x.z * sqrt(u);' : ''} let d2 = max(dot(q, q), .02); let d = sqrt(d2); let l = q / d; return Light(A.e / d2 * select(smoothstep(0., 1., (-dot(A.n, l) - A.x.x) / A.x.y), 1., A.x.x < -1.), d, l, A.shine); }
    var q = A.p; if (A.kind == 3.) { let r = sqrt(u); q += A.x * (1. - r) + A.y * r * v; } else if (A.kind == 1.) { let r = sqrt(u); let a = v * 2. * PI; q += A.x * r * cos(a) + A.y * r * sin(a); } else { q += A.x * (2. * u - 1.) + A.y * (2. * v - 1.); }
    q -= p; let d2 = max(dot(q, q), .01); let d = sqrt(d2); let l = q / d; var c = -dot(A.n, l); if (A.kind == 3.) { c = abs(c); } if (c <= 0.) { return Light(vec3f(0.), d, l, A.shine); } var e = A.e * c / d2; if (A.kind < 2. && A.th > 0.) { e *= max(0., (A.th - sqrt(max(0., 1. - c * c)) / c) * A.k); } return Light(e, d, l, A.shine);
}
/** One of a row's lamps, and how likely it was. */
fn draw(row: i32) -> vec2f {
    let a = row * 64; var e = draws[a + i32(rnd() * 64.)]; if (rnd() >= e.z) { e = draws[a + i32(e.w)]; } if (e.x >= 0.) { return e.xy; }
    let b = select(0, HAZE * 64, row >= HAZE) - 1 - i32(e.x); let p = e.y; var k = a - 1; let i = min(i32(rnd() * f32(V.many)), V.many - 1); e = draws[b + i]; let o = select(vec2f(f32(i), p * e.y), vec2f(e.w, p * e.x), rnd() >= e.z);      // one of all the others
    for (var s = 32; s > 0; s >>= 1u) { e = draws[k + s]; if (e.x == o.x) { return e.xy; } if (e.x < o.x) { k += s; } } return o;      // unless it has a name here
}
${street ? '' : `fn start(q: vec2u) -> vec2i { let ms = vec2f(textureDimensions(col)); let px = max(vec2f(1.), V.size / V.vtan * V.tanv / ms); let v = (vec2f(q) + .5 + (vec2f(rnd(), rnd()) - .5) * px) / V.size * 2. - 1.; at = onmap(V.vF + V.vR * v.x * V.vtan.x + V.vU * v.y * V.vtan.y); return clamp(vec2i(at * ms), vec2i(0), vec2i(ms) - 1); }
var<private> at: vec2f;      // where in the standpoint's pictures this point looks
/** How large the standpoint's picture is. Photo mode keeps more below it. */
fn full() -> vec2f { let w = f32(textureDimensions(col).x); return vec2f(w, round(w * V.tanv.y / V.tanv.x)); }
fn toward(t: vec2i) -> vec3f { let w = ((vec2f(t) + .5) / full() * 2. - 1.) * vec2f(1., -1.) * V.tanv; return V.F + V.R * w.x + V.U * w.y; }
fn bent(t: vec2i) -> vec3f { let N = textureLoad(nrm, t, 0).rgb * 2. - 1.003922; return normalize(N * abs(N)); }
`}`;
const light = street => `
fn D(c: f32, a: f32) -> f32 { let k = c * c * (a - 1.) + 1.; return a / (PI * k * k); }
/** How likely a surface as rough as r sends light from l on to v (counts masking on the way in). */
fn lobe(v: vec3f, l: vec3f, n: vec3f, r: f32) -> f32 { let a = r * r * r * r; let nv = max(dot(n, v), .02); let h = normalize(v + l); let g = 2. * nv / (nv + sqrt(a + (1. - a) * nv * nv)); return g * D(max(dot(n, h), 0.), a) / (4. * nv); }
fn facet(v: vec3f, n: vec3f, r: f32) -> vec3f {      // a tiny mirror that v can see
    let a = r * r; let f = frame(n); let W = normalize(vec3f(a * dot(v, f[0]), a * dot(v, f[1]), max(dot(v, n), .02))); let p = 2. * PI * rnd(); let z = (1. - rnd()) * (1. + W.z) - W.z; let q = sqrt(clamp(1. - z * z, 0., 1.)); var h = vec3f(q * cos(p), q * sin(p), z) + W; h = normalize(vec3f(a * h.x, a * h.y, max(h.z, 1e-4))); return h.x * f[0] + h.y * f[1] + h.z * n;
}
fn around(n: vec3f) -> vec3f { let z = rnd() * 2. - 1.; let a = rnd() * 2. * PI; let r = sqrt(max(0., 1. - z * z)); let q = n + vec3f(r * cos(a), r * sin(a), z); if (dot(q, q) < 1e-6) { return n; } return normalize(q); }
/** Light straight from the lamps: a few are looked at, one is asked. kd: matt colour, ks: shine, r: roughness */
fn direct(p: vec3f, n: vec3f, v: vec3f, kd: vec3f, ks: vec3f, r: f32, m: i32, e: f32) -> vec3f {
    let g = clamp(vec3i(floor((p - V.corner) / V.cube)), vec3i(0), V.cells - 1); let row = (g.z * V.cells.y + g.y) * V.cells.x + g.x; var whole = 0.; var best = 0.; var dd = 0.; var L = vec3f(0.); var f = vec3f(0.);
    for (var j = 0; j < m; j++) { let w = draw(row); let o = lamp(i32(w.x), p); let k = dot(n, o.l); if (k <= 0.) { continue; } var c = ${street ? street.matt : 'kd'} * k / PI; if (o.shine > .5 && r > .12) { c += ks * min(lobe(v, o.l, n, r), 40.); } c *= o.e; var q = lum(c); if (q <= 0.) { continue; } q /= w.y; whole += q; if (rnd() * whole < q) { best = q * w.y; f = c; L = o.l; dd = o.d; } }
    if (best <= 0. || ray(p, L, e, short(dd), V.root, true)) { return vec3f(0.); }${street ? street.through : ''} return f * (whole / (f32(m) * best)) * exp(-V.sigma * dd);
}
`;
const FOG = `/** Light that the haze along a ray sends to its start: one lamp, one place along the way, picked where that lamp shines most. */
fn fog(p: vec3f, d: vec3f, len: f32, m: vec2f) -> vec3f {
    let c = clamp(vec2i(m * V.tile), vec2i(0), vec2i(V.tile) - 1); let row = HAZE + c.y * i32(V.tile.x) + c.x; let hg = V.hg; var whole = 0.; var best = 0.; var far = 0.; var f = vec3f(0.); var L = f; var P = f;
    for (var j = 0; j < 4; j++) { let w = draw(row); let i = i32(w.x); let A = lamps[i]; var q = A.p; if (A.kind == 3.) { q += (A.x + A.y) / 3.; } let y = q - p; let k = dot(y, d); let h = max(length(y - k * d), .15); let a = atan2(-k, h); let b = atan2(len - k, h); var t = h * tan(mix(a, b, rnd())); let pdf = h / ((b - a) * (h * h + t * t)); t = clamp(t + k, 0., len);
    let x = p + d * t; let o = lamp(i, x); if (lum(o.e) <= 0.) { continue; } let z = dot(o.l, d); let e = o.e * V.sigma * (1. - hg * hg) / (4. * PI * pow(1. + hg * hg - 2. * hg * z, 1.5)) * exp(-V.sigma * (t + o.d)); let u = lum(e); let v = u / (pdf * w.y); whole += v; if (rnd() * whole < v) { best = u; f = e; L = o.l; far = o.d; P = x; } }
    if (best <= 0. || ray(P, L, .02, far * .985 - .03, V.root, true)) { return vec3f(0.); } return f * (whole / (4. * best));
}
`;
export const LIGHT = light(), light2 = light;
export const FEW = `fn few(c: vec3f, m: f32) -> vec3f { let l = lum(c); if (l > m) { return c * (m / l); } return c; }      // one lucky ray must not leave a bright dot for minutes
`;
const PATH = `fn path(q: vec2u) -> vec3f {
    s = (q.x * 1973u + q.y * 9277u + job.n * 26699u) | 1u; rnd(); s ^= q.y * 2654435769u + q.x * 3812015801u + job.n * 1597334677u; rnd(); var sum = vec3f(0.); var k = vec3f(1.); let sigma = V.sigma;
    let t = start(q); let m = at; let ms = vec2f(textureDimensions(col)); var d = toward(t); var len = length(d); d /= len; let z = textureLoad(dist, t, 0).r; let whole = select(V.far, z * len, z > 0.); let gone = z <= 0. || whole > V.far; len = min(whole, V.far);
    // shop windows: a pane in front of what is behind it
    var pane = false; var p = V.eye;
    if (V.glass >= 0 && ray(V.eye, d, .05, len - .01, V.glass, false)) { let g = normalize(cross(E1, E2)); let c = abs(dot(g, d)); var f = .04 + .96 * pow(1. - c, 5.); f = min(1., 2. * f / (1. + f)); let pick = clamp(f * 3., .25, .9); if (rnd() < pick) { pane = true; k *= f / pick; len = T; p = V.eye + d * T; d = reflect(d, g); p += d * .01; } else { k *= (1. - f) / (1. - pick); } }
    var d0 = d; if (pane) { d0 = normalize(p - V.eye); } sum += k * few(fog(V.eye, d0, len, m), 6.); if (!pane) { sum += k * V.glow / sigma * (1. - exp(-sigma * len)); } k *= exp(-sigma * len); var sharp = pane; var e = .01;
    if (!pane) {
        if (gone) { return sum + k * sky(d); }
        var kd = textureLoad(col, t, 0).rgb; var ks = textureLoad(gls, t, 0).rgb; var N = bent(t); let M = textureLoad(mat, t, 0).rgb; kd *= kd; ks *= ks; if (dot(N, d) > 0.) { N = normalize(N - 1.02 * dot(N, d) * d); } sum += k * dec4(textureLoad(emit, t, 0)); var K = textureLoad(thr, vec2i((vec2f(t) + .5) / ms * vec2f(textureDimensions(thr))), 0).rgb; K *= K; let thin = lum(K); if (thin > .004) { let a = thin / (thin + lum(kd) + lum(ks)); if (rnd() < a) { N = -N; kd = K / a; ks = vec3f(0.); } else { kd /= 1. - a; ks /= 1. - a; } }      // an umbrella lets light through
        p = V.eye + d * len; e = .01 + .0022 * len; p += N * e; let r = clamp(M.r, .02, 1.); let cr = clamp(M.b, .02, 1.); let F1 = M.g * (.04 + .96 * pow(1. - max(-dot(N, d), 0.), 5.)); let kc = min(vec3f(F1), ks); let kb = ks - kc;
        sum += k * few(direct(p, N, -d, kd, kb, r, 6, e), 30.);
        let a = lum(kd) + .01; let b = lum(kb) * 1.5; let c = lum(kc) * 1.5; let u = rnd() * (a + b + c);
        if (u < a) { k *= kd * (a + b + c) / a; d = around(N); } else { let top = u < a + c; let h = facet(-d, N, select(r, cr, top)); let l = reflect(d, h); if (top) { k *= kc * (a + b + c) / c; } else { k *= kb * (a + b + c) / b; } if (dot(l, N) <= 0.) { return sum; } d = l; sharp = true; }
    }
    for (var i = 0; i < V.bounces; i++) {
        if (!ray(p, d, e, 400., V.root, false)) { sum += k * few(sky(d), 20.); break; }
        let l = T; var N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) { N = -N; } let x = p + d * l; let R = tri(u32(hit), 1u); let c = R.yz; var kd = vec3f((c.xxx >> vec3u(16u, 8u, 0u)) & vec3u(255u)) / 255.; var g = dec(vec3f((c.yyy >> vec3u(16u, 8u, 0u)) & vec3u(255u)) / 255.); kd *= kd; let listed = (R.x >> 31u) == 1u;
        if (i == 0) { let y = x - V.eye; let m = onmap(y); if (m.x > 0. && m.y > 0. && m.x < 1. && m.y < 1.) { let c = vec2i(m * ms); let f = dot(y, V.F); if (abs(textureLoad(dist, c, 0).r - f) < .04 + .012 * f) { let a = textureLoad(col, c, 0).rgb; let b = textureLoad(gls, c, 0).rgb; kd = min(a * a + b * b * .8, vec3f(.92)); g = dec4(textureLoad(emit, c, 0)); } } }      // the standpoint's own pictures know it better
        let k0 = k; k *= exp(-sigma * l); sum += k0 * V.glow / sigma * (1. - exp(-sigma * l)); if (sharp && i == 0) { let m = onmap(vec3f(d.xy, abs(d.z))); if (m.x > 0. && m.x < 1.) { sum += k0 * few(fog(p, d, l, clamp(m, vec2f(0.), vec2f(1.))), 4.); } }
        if (sharp || !listed) { sum += few(k * g, select(6., 60., sharp)); } p = x + N * (.004 + .0004 * l); e = .004; sum += few(k * direct(p, N, -d, kd, vec3f(0.), 1., 3, e), 12.); k *= kd; sharp = false; let a = min(.95, max(k.r, max(k.g, k.b)) * 2.); if (i > 0) { if (rnd() > a) { break; } k /= a; } d = around(N);
    }
    return sum;
}
// One path in many millions breaks. Left in, that point stays broken and the glow spreads it into a black hole. Looked at as bits, because the language lets a compiler believe that broken numbers never happen.
@compute @workgroup_size(${WIDE}, ${HIGH}) fn trace(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) at_: u32) {
    me = at_; let w = u32(V.size.x); if (g.x >= w || g.y >= job.rows) { return; } let q = vec2u(g.x, g.y + job.row); rays = 0.; var o = path(q); if (any((bitcast<vec3u>(o) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)) || lum(o) > 1e4) { o = vec3f(0.); } let i = q.y * w + q.x; sum[i] = sum[i] + vec4f(o, rays);
}`;
// What a game without ray tracing does; the words for it stand in tracer.js.
const GAME = `
@compute @workgroup_size(${WIDE}, ${HIGH}) fn game(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) at_: u32) {
    me = at_; let wide = u32(V.size.x); if (g.x >= wide || g.y >= job.rows) { return; } let q = vec2u(g.x, g.y + job.row); s = (q.x * 1973u + q.y * 9277u + job.n * 26699u) | 1u; rnd(); let t = start(q);
    var d = toward(t); var l = length(d); d /= l; let z = textureLoad(dist, t, 0).r; let gone = z <= 0. || z * l > V.far; l = select(z * l, V.far, gone); var c: vec3f;
    if (gone) { c = sky(d); } else {
        var kd = textureLoad(col, t, 0).rgb; var ks = textureLoad(gls, t, 0).rgb; var N = bent(t); let M = textureLoad(mat, t, 0).rgb; kd *= kd; ks *= ks; if (dot(N, d) > 0.) { N = -N; } let p = V.eye + d * l + N * (.02 + .003 * l); c = dec4(textureLoad(emit, t, 0)) + kd * vec3f(.018, .015, .021);
        for (var i = 0; i < V.own; i++) {
            let A = lamps[i]; var y = A.p - p; let d2 = max(dot(y, y), .2); let dd = sqrt(d2); y /= dd; var f = max(dot(N, y), 0.) / d2; if (f <= 0.) { continue; } let a = -dot(A.n, y); if (A.kind == 2.) { if (A.x.x >= -1.) { f *= smoothstep(0., 1., (a - A.x.x) / A.x.y); } } else { if (a <= 0.) { continue; } f *= a; if (A.th > 0.) { f *= max(0., (A.th - sqrt(max(0., 1. - a * a)) / a) * A.k); } } if (f * lum(A.e) < 1e-5) { continue; }
            for (var j = 0; j < 8; j++) { if (V.best[j >> 2u][j & 3] == i && ray(p, y, .02, dd - .3, V.root, true)) { f = 0.; } } c += A.e * kd * f / PI;
        }
        var r = reflect(d, N); r.z = max(r.z, .01); let rough = min(M.r, select(1., M.b, M.g > .5)); c += ks * dec4(textureSampleLevel(probe, wrap, vec2f(.5 + atan2(-r.x, -r.y) / (2. * PI), acos(clamp(r.z, -1., 1.)) / PI), rough * 7.));
    }
    var h = vec3f(0.); for (var j = 0; j < 8; j++) { let A = lamps[V.best[j >> 2u][j & 3]]; let q = A.p - V.eye; let k = dot(q, d); let a = max(length(q - k * d), .8); h += A.e * (atan((l - k) / a) - atan(-k / a)) / a * .5; }
    let i = q.y * wide + q.x; sum[i] = sum[i] + vec4f(mix(vec3f(.34, .175, .162), c, exp(-l * .0045)) + h * V.sigma / (4. * PI), 1.);
}`;
const COUNT = `
struct Now { size: vec2f } @group(0) @binding(0) var<uniform> now: Now; @group(0) @binding(1) var<storage, read> sum: array<vec4f>; @group(0) @binding(2) var<storage, read_write> o: array<f32>;
@compute @workgroup_size(8, 8) fn count(@builtin(global_invocation_id) g: vec3u) { var s = 0.; for (var y = 0u; y < 8u; y++) { for (var x = 0u; x < 8u; x++) { let p = vec2u((vec2f(g.xy * 8u + vec2u(x, y)) + .5) / 256. * now.size); s += sum[p.y * u32(now.size.x) + p.x].a; } } o[g.y * ${GRID}u + g.x] = s / 64.; }`;
// Pictures that are only passed on keep the older tracer's order of rows, the lowest first; the canvas alone is the right way up.
export const QUAD = 'struct Q { @builtin(position) p: vec4f, @location(0) v: vec2f } @vertex fn quad(@builtin(vertex_index) i: u32) -> Q { let v = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Q(vec4f(v.x * 2. - 1., 1. - v.y * 2., 0., 1.), v); }\n';
const NOW = photo => `struct Now { cut: f32, na: f32, nb: f32, row: f32, w: f32, tall: f32${photo ? ', gain: f32' : ''} } @group(0) @binding(0) var<uniform> now: Now;\n`;
export const MIX = photo => `${QUAD}${NOW(photo)}@group(0) @binding(1) var<storage, read> a: array<vec4f>; @group(0) @binding(2) var<storage, read> b: array<vec4f>;
@fragment fn mixed(q: Q) -> @location(0) vec4f { let i = u32(q.p.y) * u32(now.w) + u32(q.p.x); if (q.v.x < now.cut) { return vec4f(a[i].rgb / max(now.na, 1.), 1.); } let n = now.nb + select(0., 1., floor(q.p.y) < now.row); if (n > 0.) { return vec4f(b[i].rgb / n, 1.); } return vec4f(0., 0., 0., 1.); }`;
const TEX = `${QUAD}@group(0) @binding(0) var tex: texture_2d<f32>; @group(0) @binding(1) var soft: sampler; fn at(v: vec2f) -> vec3f { return textureSampleLevel(tex, soft, v, 0.).rgb; }\n`;
export const GLOW = `${TEX}override first = false; override over = 0.; fn s(v: vec2f, x: f32, y: f32) -> vec3f { let c = at(v + vec2f(x, y) / vec2f(textureDimensions(tex))); if (first) { let m = max(c.r, max(c.g, c.b)); return c * (max(0., m - over) / max(m, 1e-4)) / (1. + .25 * m); } return c; }
@fragment fn down(q: Q) -> @location(0) vec4f { let v = q.v; return vec4f(s(v, 0., 0.) * .25 + (s(v, -1., -1.) + s(v, 1., -1.) + s(v, -1., 1.) + s(v, 1., 1.)) * .125 + (s(v, -2., 0.) + s(v, 2., 0.) + s(v, 0., -2.) + s(v, 0., 2.)) * .0625, 1.); }
@fragment fn up(q: Q) -> @location(0) vec4f { let px = 1. / vec2f(textureDimensions(tex)); var c = at(q.v) * 4.; for (var i = 0; i < 4; i++) { let d = vec2f(f32(i & 1), f32(i >> 1u)) * 2. - 1.; c += at(q.v + px * d) * 1.5 + at(q.v + px * 1.7 * select(vec2f(0., d.x), vec2f(d.x, 0.), i < 2)) * 1.5; } return vec4f(c / 16. * .9, 1.); }
@fragment fn half(q: Q) -> @location(0) vec4f { return textureSampleLevel(tex, soft, q.v, 0.); }`;
export const bound = list => list.map((r, binding) => ({ binding, resource: r instanceof GPUBuffer ? { buffer: r } : r }));
export const SHOW = photo => `${QUAD}${NOW(photo)}@group(0) @binding(1) var pic: texture_2d<f32>; @group(0) @binding(2) var near: texture_2d<f32>; @group(0) @binding(3) var wide: texture_2d<f32>; @group(0) @binding(4) var tone: texture_3d<f32>; @group(0) @binding(5) var soft: sampler;
@fragment fn show(i: Q) -> @location(0) vec4f { let q = vec2f(i.v.x, 1. - i.v.y); var c = textureSampleLevel(pic, soft, q, 0.).rgb + textureSampleLevel(near, soft, q, 0.).rgb * .045 + textureSampleLevel(wide, soft, q, 0.).rgb * .010; let e = i.v - .5; c *= ${photo ? 'now.gain * (1. - dot(e, e) * .8)' : '1. - dot(e, e) * .8'}; var x = clamp(log(1. + max(c, vec3f(0.)) * 80.) / 6.867974, vec3f(0.), vec3f(1.)); x = textureSampleLevel(tone, soft, x * (16. / 17.) + .5 / 17., 0.).rgb; let g = fract(sin(dot(vec2f(i.p.x, now.tall - i.p.y), vec2f(12.9898, 78.233))) * 43758.5453) - .5; return vec4f(x + g / 255., 1.); }`;

const within = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(what)), ms); })]).finally(() => clearTimeout(t)); };
export const chip = {};      // what the browser says about it, used or not
/** A tracer, or an error that says why not. any: a chip that is only imitated will do too. */
export async function open(canvas, any) {
    const gpu = navigator.gpu; if (!gpu) throw new Error('no WebGPU'); const a = await within(gpu.requestAdapter(/Windows/.test(navigator.userAgent) ? {} /* there it only earns a warning */ : { powerPreference: 'high-performance' }), 5000, 'WebGPU does not answer'); if (!a) throw new Error('no WebGPU adapter');
    const i = a.info ?? {}; Object.assign(chip, { vendor: i.vendor, architecture: i.architecture, name: [i.device, i.description].filter(Boolean).join(' ') || undefined, fallback: !!(i.isFallbackAdapter ?? a.isFallbackAdapter) }); if (!any && (chip.fallback || /swiftshader|llvmpipe|lavapipe|basic render/i.test(Object.values(chip).join(' ')))) throw new Error('WebGPU only on the processor');
    return new Tracer(canvas, await within(a.requestDevice({ requiredFeatures: ['rg11b10ufloat-renderable', 'texture-compression-bc' /* the whole street in photo mode */, 'timestamp-query', 'shader-f16', 'subgroups' /* these two for the denoiser */].filter(f => a.features.has(f)), requiredLimits: Object.fromEntries(['maxTextureDimension2D', 'maxStorageBufferBindingSize', 'maxBufferSize'].map(k => [k, a.limits[k]])) }), 5000, 'WebGPU does not answer'));
}
export class Tracer extends Eye {
    constructor(canvas, d) { super(); Object.assign(this, { canvas, d, q: d.queue, kind: 'webgpu', step: HIGH }); d.lost.then(i => { this.gone ||= `lost: ${i.message || i.reason}`; }); d.onuncapturederror = e => { e.preventDefault(); this.gone ||= e.error.message; }; }
    /** Run f; whatever the chip has to say against it comes out as an error. */
    async safe(f) { const { d } = this; d.pushErrorScope('validation'); d.pushErrorScope('out-of-memory'); d.pushErrorScope('internal'); let r, e; try { r = f(); } catch (x) { e = x; } const all = [d.popErrorScope(), d.popErrorScope(), d.popErrorScope()]; try { r = await r; } catch (x) { e ??= x; } for (const p of all) { const x = await p; if (x) e ??= new Error(x.message || 'out of memory'); } if (e) throw e; return r; }
    fill(view, data, pics, depth, tone) { this.see(view, data); this.ok = false; this.safe(() => this.load(pics, depth, tone)).then(() => this.prove()).then(() => { this.ok = true; }, async e => { for (const m of this.code ?? []) for (const x of (await m.getCompilationInfo()).messages) if (x.type === 'error') e = new Error(`WebGPU, line ${x.lineNum}: ${x.message}`); this.bad = e; }); }
    ready() { if (this.bad) throw this.bad; if (this.gone) throw new Error(this.gone); return this.ok; }
    load(pics, depth, tone) {
        const { d, q, view, data } = this, B = GPUBufferUsage, X = GPUTextureUsage, S = GPUShaderStage, buf = (size, usage) => d.createBuffer({ size, usage }), put = (...a) => { const b = buf(a.reduce((n, x) => n + x.byteLength, 0), B.STORAGE | B.COPY_DST); let o = 0; for (const x of a) { q.writeBuffer(b, o, x); o += x.byteLength; } return b; }, most = Math.max(...['lamps', 'grid'].map(k => data[k].byteLength)); if (most > d.limits.maxStorageBufferBindingSize) throw new Error('The street does not fit.');
        const pic = (size, format, usage = 0, mipLevelCount = 1) => d.createTexture({ size, format, mipLevelCount, dimension: size.length > 2 ? '3d' : '2d', usage: X.TEXTURE_BINDING | X.COPY_DST | usage }), big = a => { const size = [2048, a.length / 8192], t = pic(size, 'rgba32uint'); q.writeTexture({ texture: t }, a, { bytesPerRow: 32768 }, size); return t.createView(); }, t = {}; this.buf = buf;
        for (const k in pics) { const p = pics[k], size = [p.width, p.height]; t[k] = pic(size, 'rgba8unorm', X.RENDER_ATTACHMENT, k === 'probe' ? Math.floor(Math.log2(Math.max(...size))) + 1 : 1); q.copyExternalImageToTexture({ source: p }, { texture: t[k] }, size); }
        t.dist = pic(view.size, 'r32float'); q.writeTexture({ texture: t.dist }, distances(depth, view.size), { bytesPerRow: view.size[0] * 4 }, view.size); const four = new Uint8Array(17 ** 3 * 4).fill(255); for (let i = 0; i < 17 ** 3; i++) four.set(tone.subarray(i * 3, i * 3 + 3), i * 4); this.tone = pic([17, 17, 17], 'rgba8unorm'); q.writeTexture({ texture: this.tone }, four, { bytesPerRow: 68, rowsPerImage: 17 }, [17, 17, 17]);
        this.round = d.createSampler({ addressModeU: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }); this.soft = d.createSampler({ magFilter: 'linear', minFilter: 'linear' });
        this.eyes = buf(SLOT * 4, B.UNIFORM | B.COPY_DST); this.jobs = buf(SLOT * JOBS, B.UNIFORM | B.COPY_DST); this.now = buf(32, B.UNIFORM | B.COPY_DST); this.size2 = buf(16, B.UNIFORM | B.COPY_DST); this.counts = buf(GRID * GRID * 4, B.STORAGE | B.COPY_SRC);
        if (d.features.has('timestamp-query')) { this.clock = d.createQuerySet({ type: 'timestamp', count: 2 }); this.ticks = buf(16, B.QUERY_RESOLVE | B.COPY_SRC); this.told = buf(16, B.COPY_DST | B.MAP_READ); }
        const layout = entries => d.createBindGroupLayout({ entries: entries.map((e, binding) => ({ binding, visibility: S.COMPUTE, ...e })) }), read = { buffer: { type: 'read-only-storage' } }, tex = { texture: {} }, whole = { texture: { sampleType: 'uint' } }, scene = layout([{ buffer: { hasDynamicOffset: true } }, whole, whole, read, read, ...Array(8).fill(tex), { texture: { sampleType: 'unfilterable-float' } }, { sampler: {} }]); this.sums = layout([{ buffer: { hasDynamicOffset: true } }, { buffer: { type: 'storage' } }]);
        this.table = big; this.parts = [{ buffer: this.eyes, size: SLOT * 2 }, big(data.nodes), big(data.tris), put(data.lamps), put(data.grid, data.haze), ...['col', 'gls', 'nrm', 'mat', 'thr', 'emit', 'env', 'probe', 'dist'].map(k => t[k].createView()), this.round]; this.scene = d.createBindGroup({ layout: scene, entries: bound(this.parts) });
        this.light = d.features.has('rg11b10ufloat-renderable') ? 'rg11b10ufloat' : 'rgba16float'; this.face = navigator.gpu.getPreferredCanvasFormat(); this.code = []; const make = code => { const m = d.createShaderModule({ code }); this.code.push(m); return m; }, head = this.head = SCENE({ grid: data.grid.length / 256, lo: view.lo, step: view.step }), both = d.createPipelineLayout({ bindGroupLayouts: [scene, this.sums] }), sum = (code, entryPoint, layout) => d.createComputePipelineAsync({ layout, compute: { module: make(code), entryPoint } });
        const glow = make(GLOW), draw = (module, entryPoint, format, blend, constants) => d.createRenderPipelineAsync({ layout: 'auto', vertex: { module, entryPoint: 'quad' }, fragment: { module, entryPoint, constants, targets: [{ format, blend }] } }), one = { srcFactor: 'one', dstFactor: 'one' };
        const all = { trace: sum(head + LIGHT + FOG + FEW + PATH, 'trace', both), game: sum(head + GAME, 'game', both), count: sum(COUNT, 'count', 'auto'), mix: draw(make(MIX()), 'mixed', this.light), first: draw(glow, 'down', this.light, undefined, { first: 1 }), down: draw(glow, 'down', this.light), up: draw(glow, 'up', this.light, { color: one, alpha: one }), half: draw(glow, 'half', 'rgba8unorm'), show: draw(make(SHOW()), 'show', this.face) };
        return Promise.all(Object.entries(all).map(async ([k, p]) => [k, await p])).then(p => { this.p = Object.fromEntries(p); const e = d.createCommandEncoder(), view = l => t.probe.createView({ baseMipLevel: l, mipLevelCount: 1 }); for (let l = 1; l < t.probe.mipLevelCount; l++) this.paint(e, this.p.half, view(l), this.group(this.p.half, view(l - 1), this.soft)); q.submit([e.finish()]); });
    }
    group(pipe, ...what) { return this.d.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: bound(what) }); }
    paint(e, pipe, view, group, more) { const p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: more ? 'load' : 'clear', storeOp: 'store' }] }); p.setPipeline(pipe); p.setBindGroup(0, group); p.draw(3); p.end(); }
    /** A small picture nobody sees, held against what it must look like, and only then the canvas. */
    async prove() {
        const { d, q } = this, n = 64, shot = d.createTexture({ size: [n, n], format: this.face, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }), b = this.buf(n * n * 4, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
        await this.safe(() => { this.size(n, n); this.add(2 * n); this.show(0, shot.createView(), n); const e = d.createCommandEncoder(); e.copyTextureToBuffer({ texture: shot }, { buffer: b, bytesPerRow: n * 4 }, [n, n]); q.submit([e.finish()]); this.count(); }); await within(b.mapAsync(GPUMapMode.READ), 8000, 'WebGPU gives no picture');
        const px = new Uint8Array(b.getMappedRange()), light = [0, 0, 0, 0]; for (let i = 0; i < n * n; i++) light[(i % n < n / 2 ? 0 : 1) + (i < n * n / 2 ? 0 : 2)] += (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3 / (n * n / 4); b.destroy(); shot.destroy(); let c; const t0 = performance.now(); while (!(c = this.count())) { if (this.gone || performance.now() - t0 > 8000) throw new Error('WebGPU gives no picture'); await new Promise(q => setTimeout(q, 5)); }
        const seen = this.seen = { light: light.map(v => Math.round(v * 10) / 10), rays: Math.round(c.rays / n / n / 2 * 1000) / 1000 }; seen.off = Math.max(...[...seen.light, seen.rays].map((v, i) => Math.abs(v / [...SEEN.light, SEEN.rays][i] - 1))); if (!(seen.off < .12)) throw new Error(`WebGPU gives a wrong picture: ${JSON.stringify(seen)}`);
        await this.safe(() => { this.ctx = this.canvas.getContext('webgpu'); if (!this.ctx) throw new Error('no canvas for WebGPU'); this.ctx.configure({ device: d, format: this.face, alphaMode: 'opaque' }); });
    }
    size(w, h) {
        if (w === this.w && h === this.h) return; const { d, p, buf, light } = this, B = GPUBufferUsage; Object.assign(this, { w, h }); [this.plain, this.sum, ...this.T ?? []].forEach(x => x?.destroy());
        this.safe(() => {
            const make = (w, h) => d.createTexture({ size: [w, h], format: light, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }), part = b => d.createBindGroup({ layout: this.sums, entries: [{ binding: 0, resource: { buffer: this.jobs, size: 16 } }, { binding: 1, resource: { buffer: b } }] }); [this.plain, this.sum] = [0, 1].map(() => buf(w * h * 16, B.STORAGE | B.COPY_DST | B.COPY_SRC)); this.T = [make(w, h), ...Array.from({ length: 6 }, (_, i) => make(Math.max(4, w >> i + 1), Math.max(4, h >> i + 1)))]; this.to = { plain: part(this.plain), sum: part(this.sum) };
            const v = this.T.map(t => t.createView()), [pic, ...C] = v; this.post = [[p.mix, pic, this.group(p.mix, this.now, this.plain, this.sum)], ...C.map((c, i) => [i ? p.down : p.first, c, this.group(i ? p.down : p.first, v[i], this.soft)]), ...[4, 3, 2, 1].map(i => [p.up, C[i], this.group(p.up, C[i + 1], this.soft), true])]; this.last = this.group(p.show, this.now, pic, C[1], C[4], this.tone.createView(), this.soft);
            this.q.writeBuffer(this.size2, 0, new Float32Array([w, h])); this.counting = this.group(p.count, this.size2, this.sum, this.counts);
        }).catch(e => { this.gone ||= e.message; }); this.reset();
    }
    reset() { this.n = this.g = this.row = this.salt = 0; if (!this.sum) return; const e = this.d.createCommandEncoder(); e.clearBuffer(this.plain); e.clearBuffer(this.sum); this.q.submit([e.finish()]); }
    /** What is there has become sharper: what was traced before counts for no more than `most` passes from now on, so the picture turns into the new one without starting again. */
    renew(most) {
        const { n, row, w, h, d } = this, m = Math.min(n, most); if (m === n || !this.sum) return; this.fade ??= d.createComputePipeline({ layout: 'auto', compute: { entryPoint: 'fade', module: d.createShaderModule({ code: `struct Z { a: f32, b: f32, w: u32, row: u32 } @group(0) @binding(0) var<uniform> z: Z; @group(0) @binding(1) var<storage, read_write> sum: array<vec4f>;
@compute @workgroup_size(8, 8) fn fade(@builtin(global_invocation_id) g: vec3u) { let i = g.y * z.w + g.x; if (g.x < z.w && i < arrayLength(&sum)) { sum[i] *= select(z.b, z.a, g.y < z.row); } }` }) } });
        const u = this.buf(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST), a = new ArrayBuffer(16), e = d.createCommandEncoder(), p = e.beginComputePass(); new Float32Array(a, 0, 2).set([(m + 1) / (n + 1), m / n]); new Uint32Array(a, 8).set([w, row]); this.q.writeBuffer(u, 0, a);
        p.setPipeline(this.fade); p.setBindGroup(0, this.group(this.fade, u, this.sum)); p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); p.end(); this.q.submit([e.finish()]); u.destroy(); this.salt += n - m; this.n = m;
    }
    /** Where the eye looks, for the shader; slot 0 for the paths, 1 for the ordinary picture. */
    tell(slot, bounces) { const u = this.all(bounces), b = new ArrayBuffer(SLOT * 2), f = new Float32Array(b), n = new Int32Array(b); ['eye', 'F', 'R', 'U', 'vF', 'vR', 'vU', 'sigma', 'glow', 'from'].forEach((k, i) => f.set(u[k], i * 4)); [u.far, u.hg, u.cube].forEach((v, i) => { f[i * 4 + 3] = v; }); [u.root, u.glass, u.own, u.bounces].forEach((v, i) => { n[i * 4 + 19] = v[0]; }); ['tanv', 'vtan', 'size', 'tile'].forEach((k, i) => f.set(u[k], 40 + i * 2)); n.set(u.cells, 48); n[51] = u.many[0]; n.set(this.strong ??= this.strongest(), 52); this.q.writeBuffer(this.eyes, slot * SLOT * 2, b); }
    /** jobs: [first row, how many, which pass] */
    run(pipe, slot, to, jobs, timestampWrites) { const { q } = this, u = new Uint32Array(SLOT / 4 * jobs.length), e = this.d.createCommandEncoder(), p = e.beginComputePass({ timestampWrites }); p.setPipeline(pipe); p.setBindGroup(0, this.scene, [slot * SLOT * 2]); jobs.forEach((j, i) => { u.set(j, i * SLOT / 4); p.setBindGroup(1, to, [i * SLOT]); p.dispatchWorkgroups(Math.ceil(this.w / WIDE), Math.ceil(j[1] / HIGH)); }); p.end(); q.writeBuffer(this.jobs, 0, u); q.submit([e.finish()]); }
    /** Trace this many rows more (a picture's worth of them is one sample for every pixel). */
    add(rows, bounces = 3) {
        if (!this.n && !this.row) this.tell(0, bounces); for (let left = rows; left > 0;) { const jobs = []; while (left > 0 && jobs.length < JOBS) { const k = Math.min(left, this.h - this.row); jobs.push([this.row, k, this.n + this.salt]); this.row += k; left -= k; if (this.row >= this.h) { this.row = 0; this.n++; } } this.run(this.p.trace, 0, this.to.sum, jobs, this.timing && this.clock ? { querySet: this.clock, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } : undefined); }
    }
    /** One more smoothing pass of the ordinary picture. */
    game() { if (this.g >= 16) return; this.tell(1, 0); this.run(this.p.game, 1, this.to.plain, [[0, this.h, this.g]]); this.g++; }
    show(cut, to = this.ctx.getCurrentTexture().createView(), tall = this.canvas.height) { const { q } = this, e = this.d.createCommandEncoder(); q.writeBuffer(this.now, 0, new Float32Array([cut, this.g, this.n, this.row, this.w, tall])); for (const [p, v, g, more] of this.post) this.paint(e, p, v, g, more); this.paint(e, this.p.show, to, this.last); q.submit([e.finish()]); }
    /** Rays so far, a pixel on average. Asks now, answers when the card has got there. */
    count() {
        const { d, q } = this; if (this.ask) { const { r, at, id } = this.ask; if (r === undefined) return this.gone ? { rays: 0, at, id } : null; this.ask = null; return { rays: r / GRID ** 2 * this.w * this.h, at, id }; }
        const b = this.buf(GRID * GRID * 4, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ), e = d.createCommandEncoder(), p = e.beginComputePass(), ask = this.ask = { at: performance.now(), id: this.id }; p.setPipeline(this.p.count); p.setBindGroup(0, this.counting); p.dispatchWorkgroups(GRID / 8, GRID / 8); p.end(); e.copyBufferToBuffer(this.counts, 0, b, 0, GRID * GRID * 4); q.submit([e.finish()]); b.mapAsync(GPUMapMode.READ).then(() => { ask.r = new Float32Array(b.getMappedRange()).reduce((s, v) => s + v, 0); b.destroy(); }, () => { ask.r = 0; }); return null;
    }
    /** A mark behind all the work sent so far; while timing is on it also brings the chip's own time for the last piece. */
    mark() {
        const m = {}, ok = () => { m.ok = true; }; if (!this.timing || !this.clock) { this.q.onSubmittedWorkDone().then(ok, ok); return m; }
        const e = this.d.createCommandEncoder(), { ticks, told } = this; e.resolveQuerySet(this.clock, 0, 2, ticks, 0); e.copyBufferToBuffer(ticks, 0, told, 0, 16); this.q.submit([e.finish()]); told.mapAsync(GPUMapMode.READ).then(() => { const [a, b] = new BigUint64Array(told.getMappedRange()); m.ms = Number(b - a) / 1e6; told.unmap(); }).then(ok, ok); return m;
    }
    done(m) { return !!(m.ok || this.gone); }
    lost() { return this.gone; }
    free() { this.d.destroy(); }
}
