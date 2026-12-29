// Photo mode through WebGPU: the page's paths, started from a lens that can stand anywhere near the standpoint. photo-gl.js says the same in WebGL.
import { FEW, HIGH, LIGHT, MIX, QUAD, SCENE, SHOW, SLOT, WIDE, bound } from './gpu.js';
import { camera } from './cam.js';
// street: the street in blocks (blocks.js), whose triangles know their own textures; else today's pictures from one standpoint.
const START = street => `
struct Shot { stand: vec3f, lens: f32, focus: f32, dark: f32, wide: u32, spare: u32, part: vec2u }
@group(0) @binding(15) var<uniform> S: Shot;
fn bytes(v: f32) -> vec3f { return vec3f((vec3u(u32(v)) >> vec3u(16u, 8u, 0u)) & vec3u(255u)) / 255.; }
struct Skin { kd: vec3f, ks: vec3f, N: vec3f, M: vec3f, e: vec3f }      // colour, gloss, normal, (roughness, varnish, its roughness), glow
fn cubed(p: vec3f) -> i32 { let g = clamp(vec3i(floor((p - V.corner) / V.cube)), vec3i(0), V.cells - 1); return (g.z * V.cells.y + g.y) * V.cells.x + g.x; }
/** Light that the haze along a ray sends to its start, from anywhere: the ray in stretches of four metres, each with the lamps of the cube it passes through. Four are looked at, one lamp is asked. */
fn mist(p: vec3f, d: vec3f, len: f32) -> vec3f {
    let n = max(1., ceil(len / 4.)); let hg = V.hg; var whole = 0.; var best = 0.; var far = 0.; var f = vec3f(0.); var L = f; var P = f;
    for (var j = 0; j < 4; j++) { let z = min(n - 1., floor((f32(j) + rnd()) / 4. * n)); let a0 = z * len / n; let b0 = a0 + len / n; let w = draw(cubed(p + d * (a0 + b0) * .5)); let i = i32(w.x); let A = lamps[i]; var q = A.p; if (A.kind == 3.) { q += (A.x + A.y) / 3.; } let y = q - p; let k = dot(y, d); let h = max(length(y - k * d), .15); let a = atan2(a0 - k, h); let b = atan2(b0 - k, h); var t = h * tan(mix(a, b, rnd())); let pdf = h / (max(b - a, 1e-6) * (h * h + t * t)) / n; t = clamp(t + k, a0, b0);
    let x = p + d * t; let o = lamp(i, x); if (lum(o.e) <= 0.) { continue; } let c = dot(o.l, d); let e = o.e * V.sigma * (1. - hg * hg) / (4. * PI * pow(1. + hg * hg - 2. * hg * c, 1.5)) * exp(-V.sigma * (t + o.d)); let u = lum(e); let v = u / (pdf * w.y); whole += v; if (rnd() * whole < v) { best = u; f = e; L = o.l; far = o.d; P = x; } }
    if (best <= 0. || ray(P, L, .02, far * .985 - .03, V.root, true)) { return vec3f(0.); } return f * (whole / (4. * best));
}
${street ? `@group(0) @binding(16) var pa: texture_2d_array<f32>; @group(0) @binding(17) var pb: texture_2d_array<f32>; @group(0) @binding(18) var pc: texture_2d_array<f32>; @group(0) @binding(19) var pd: texture_2d_array<f32>;
fn find(o: vec3f, d: vec3f) -> vec3i { return vec3i(0, 0, select(2, 1, ray(o, d, .02, 400., V.root, false))); }
/** What a triangle is made of at p: its chart lies flat behind the triangles and says where in the pages that is. A texel around it by chance, over many paths that is a smooth picture. */
fn skin(R: Tri, p: vec3f, N: vec3f) -> Skin {
    let C = tris[i32(-R.v.w) - 1]; let q = vec2f(dot(C.v.xyz, p) + C.v.w, dot(C.e1.xyz, p) + C.e1.w) + vec2f(rnd(), rnd()) - .5; let t = clamp(vec2i(floor(q)), vec2i(0), vec2i(textureDimensions(pa)) - 1); let k = i32(C.e2.x); var a = textureLoad(pa, t, k, 0).rgb; a *= a; let b = textureLoad(pb, t, k, 0).rgb; let c = textureLoad(pc, t / 2, k, 0).rgb;
    let f = b.xy * 2. - 1.; var n = vec3f(f, 1. - abs(f.x) - abs(f.y)); if (n.z < 0.) { n = vec3f((1. - abs(f.yx)) * select(vec2f(-1.), vec2f(1.), f >= vec2f(0.)), n.z); } n = normalize(n); if (dot(n, N) < 0.) { n = -n; }
    var e = vec3f(0.); if (C.e2.y >= 0. && !(S.dark > 0. && ((u32(R.e2.w) >> 9u) & 1u) == 1u)) { e = dec(textureLoad(pd, t, i32(C.e2.y), 0).rgb); } return Skin(a * (1. - c.r), mix(vec3f(.04), a, c.r), n, vec3f(b.b, c.g, c.b), e);
}` : `@group(0) @binding(16) var mask: texture_2d<f32>;
fn nigh(t: vec2i) -> f32 { let z = textureLoad(dist, t, 0).r; return select(0., 1. / z, z > 0.); }
/** What a ray meets first: x, y a point of the standpoint's picture and z = 0; z = 1: the mesh (then hit, T, E1 and E2 say where); z = 2: nothing. It walks along the ray through that picture, which knows the street far better than the mesh, and asks the mesh only where the picture cannot see. */
fn find(o: vec3f, d: vec3f) -> vec3i {
    let ms = vec2f(textureDimensions(col)); let r = o - V.eye; let A = vec3f(dot(r, V.R) / V.tanv.x, dot(r, V.U) / V.tanv.y, dot(r, V.F)); let B = vec3f(dot(d, V.R) / V.tanv.x, dot(d, V.U) / V.tanv.y, dot(d, V.F)); var a = 0.; var b = 400.; var side = 0.;
    for (var i = 0; i < 5; i++) { let g = select(-1., 1., (i & 1) == 0); var c = vec2f(A.z + g * A.x, B.z + g * B.x); if (i > 1) { c = vec2f(A.z + g * A.y, B.z + g * B.y); } if (i > 3) { side = a; c = vec2f(A.z - .7, B.z); } if (c.y > 1e-7) { a = max(a, -c.x / c.y); } else if (c.y < -1e-7) { b = min(b, -c.x / c.y); } else if (c.x < 0.) { b = -1.; } }      // the part of the ray that the picture covers; nothing in it is nearer than .7
    if (b <= a) { return vec3i(0, 0, select(2, 1, ray(o, d, .02, 400., V.root, false))); } if (side > .3 && ray(o, d, .02, side, V.root, false)) { return vec3i(0, 0, 1); }
    let z0 = A.z + B.z * a; let z1 = A.z + B.z * b; let p = vec3f((A.xy + B.xy * a) / z0, 1. / z0); let q = vec3f((A.xy + B.xy * b) / z1, 1. / z1); let half = ms * vec2f(.5, -.5); let L = max(abs(q.x - p.x) * half.x, abs(p.y - q.y) * -half.y); let n = clamp(ceil(L / 3.), 1., 256.); let top = vec2i(ms) - 1; var hid = -1.; var was = 0.; var last = 0.;
    for (var k = 0.; k <= n; k += 1.) {
        let s = k / n; var g = mix(p, q, s); var t = clamp(vec2i((g.xy + vec2f(1., -1.)) * half), vec2i(0), top); var m = nigh(t);
        if (g.z >= m) { if (hid >= 0.) { let e = select(mix(a, b, s), (1. / g.z - A.z) / B.z, abs(B.z) > 1e-5); if (ray(o, d, max(.02, hid), e, V.root, false)) { return vec3i(0, 0, 1); } hid = -1.; } was = s; last = m; continue; } if (hid >= 0.) { continue; }
        var lo = was; var hi = s; for (var i = 0; i < 7 && (hi - lo) * L > 1.; i++) { let c = (lo + hi) * .5; g = mix(p, q, c); let u = clamp(vec2i((g.xy + vec2f(1., -1.)) * half), vec2i(0), top); let w = nigh(u); if (g.z < w) { hi = c; t = u; m = w; } else { lo = c; last = w; } }
        if ((k > 0. && abs(m - last) < .003 + .013 * m) || L < .5) { return vec3i(t, 0); } g = mix(p, q, lo); hid = select(mix(a, b, lo), (1. / g.z - A.z) / B.z, abs(B.z) > 1e-5);
    }
    if (hid >= 0. && ray(o, d, max(.02, hid), 400., V.root, false)) { return vec3i(0, 0, 1); } if (hid < 0. && b < 399. && ray(o, d, b, 400., V.root, false)) { return vec3i(0, 0, 1); } return vec3i(0, 0, 2);
}
/** What a point of the standpoint's picture sends out by itself, unless it is a sign and they are off. */
fn shine(t: vec2i) -> vec3f { if (S.dark > 0. && textureLoad(mask, t / 2, 0).r > .5) { return vec3f(0.); } return dec4(textureLoad(emit, t, 0)); }
/** What a triangle is made of. */
fn skin(R: Tri, p: vec3f, N: vec3f) -> Skin { let a = bytes(R.v.w); return Skin(a * a, vec3f(0.), N, vec3f(1., 0., 1.), dec(bytes(R.e1.w))); }`}
`;
const PATH = street => `fn path(q: vec2u) -> vec3f {
    s = (q.x * 1973u + q.y * 9277u + job.n * 26699u) | 1u; rnd(); s ^= q.y * 2654435769u + q.x * 3812015801u + job.n * 1597334677u; rnd(); var sum = vec3f(0.); var k = vec3f(1.); let sigma = V.sigma;
    ${street ? 'let px = 1.;' : 'let ms = vec2f(textureDimensions(col)); let px = max(vec2f(1.), V.size / V.vtan * V.tanv / ms);'} let v = (vec2f(q) + .5 + (vec2f(rnd(), rnd()) - .5) * px) / V.size * 2. - 1.; var d = V.vF + V.vR * v.x * V.vtan.x + V.vU * v.y * V.vtan.y; var o = S.stand;
    if (S.lens > 0.) { let r = S.lens * sqrt(rnd()); let a = 2. * PI * rnd(); let l = V.vR * r * cos(a) + V.vU * r * sin(a); o += l; d = d * S.focus - l; } d = normalize(d);      // a thin lens: whatever lies in the plane of focus stays where it is
    let w = find(o, d); let t = w.xy; let mesh = w.z == 1; var N = vec3f(0., 0., 1.); var R = tris[0]; var len = V.far; if (mesh) { N = normalize(cross(E1, E2)); R = tris[hit]; len = T; } ${street ? '' : 'else if (w.z == 0) { d = V.eye + toward(t) * textureLoad(dist, t, 0).r - o; len = length(d); d /= len; }'} let gone = w.z == 2${street ? '' : ' || distance(o + d * len, V.eye) > V.far'}; if (gone) { len = V.far; }
    // shop windows: a pane in front of what is behind it
    var pane = false; var p = o;
    if (V.glass >= 0 && ray(o, d, .05, len - .01, V.glass, false)) { let g = normalize(cross(E1, E2)); let c = abs(dot(g, d)); var f = .04 + .96 * pow(1. - c, 5.); f = min(1., 2. * f / (1. + f)); let pick = clamp(f * 3., .25, .9); if (rnd() < pick) { pane = true; k *= f / pick; len = T; p = o + d * T; d = reflect(d, g); p += d * .01; } else { k *= (1. - f) / (1. - pick); } }
    var d0 = d; if (pane) { d0 = normalize(p - o); } sum += k * few(mist(o, d0, len), 6.); if (!pane) { sum += k * V.glow / sigma * (1. - exp(-sigma * len)); } k *= exp(-sigma * len); var sharp = pane; var e = .01;
    if (!pane) {
        if (gone) { return sum + k * sky(d); } var kd: vec3f; var ks = vec3f(0.); var M = vec3f(1., 0., 1.);
        if (dot(N, d) > 0. && mesh) { N = -N; } if (mesh) { let q = skin(R, o + d * len, N); kd = q.kd; ks = q.ks; N = q.N; M = q.M; if (dot(N, d) > 0.) { N = normalize(N - 1.02 * dot(N, d) * d); } sum += k * q.e; }
        ${street ? '' : `else { kd = textureLoad(col, t, 0).rgb; ks = textureLoad(gls, t, 0).rgb; N = bent(t); M = textureLoad(mat, t, 0).rgb; kd *= kd; ks *= ks; if (dot(N, d) > 0.) { N = normalize(N - 1.02 * dot(N, d) * d); } sum += k * shine(t); var K = textureLoad(thr, vec2i((vec2f(t) + .5) / ms * vec2f(textureDimensions(thr))), 0).rgb; K *= K; let thin = lum(K); if (thin > .004) { let a = thin / (thin + lum(kd) + lum(ks)); if (rnd() < a) { N = -N; kd = K / a; ks = vec3f(0.); } else { kd /= 1. - a; ks /= 1. - a; } } }`}      // an umbrella lets light through
        p = o + d * len; e = .01 + .0022 * len; p += N * e; let r = clamp(M.r, .02, 1.); let cr = clamp(M.b, .02, 1.); let F1 = M.g * (.04 + .96 * pow(1. - max(-dot(N, d), 0.), 5.)); let kc = min(vec3f(F1), ks); let kb = ks - kc;
        sum += k * few(direct(p, N, -d, kd, kb, r, 6, e), 30.);
        let a = lum(kd) + .01; let b = lum(kb) * 1.5; let c = lum(kc) * 1.5; let u = rnd() * (a + b + c);
        if (u < a) { k *= kd * (a + b + c) / a; d = around(N); } else { let top = u < a + c; let h = facet(-d, N, select(r, cr, top)); let l = reflect(d, h); if (top) { k *= kc * (a + b + c) / c; } else { k *= kb * (a + b + c) / b; } if (dot(l, N) <= 0.) { return sum; } d = l; sharp = true; }
    }
    for (var i = 0; i < V.bounces; i++) {
        if (!ray(p, d, e, 400., V.root, false)) { sum += k * few(sky(d), 20.); break; }
        let l = T; var N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) { N = -N; } let x = p + d * l; let R = tris[hit]; let q = skin(R, x, N); var kd = q.kd + q.ks * .8; var g = q.e; let listed = ((u32(R.e2.w) >> 8u) & 1u) == 1u;
        ${street ? '' : `if (i == 0) { let y = x - V.eye; let m = onmap(y); if (m.x > 0. && m.y > 0. && m.x < 1. && m.y < 1.) { let c = vec2i(m * ms); let f = dot(y, V.F); if (abs(textureLoad(dist, c, 0).r - f) < .04 + .012 * f) { let a = textureLoad(col, c, 0).rgb; let b = textureLoad(gls, c, 0).rgb; kd = min(a * a + b * b * .8, vec3f(.92)); g = shine(c); } } }`}      // the standpoint's own pictures know it better
        let k0 = k; k *= exp(-sigma * l); sum += k0 * V.glow / sigma * (1. - exp(-sigma * l)); if (sharp && i == 0) { sum += k0 * few(mist(p, d, l), 4.); }
        if (sharp || !listed) { sum += few(k * g, select(6., 60., sharp)); } p = x + N * (.004 + .0004 * l); e = .004; sum += few(k * direct(p, N, -d, kd, vec3f(0.), 1., 3, e), 12.); k *= kd; sharp = false; let a = min(.95, max(k.r, max(k.g, k.b)) * 2.); if (i > 0) { if (rnd() > a) { break; } k /= a; } d = around(N);
    }
    return sum;
}
@compute @workgroup_size(${WIDE}, ${HIGH}) fn shoot(@builtin(global_invocation_id) g: vec3u) {
    if (g.x >= S.wide || g.y >= job.rows) { return; } let q = vec2u(g.x, g.y + job.row); rays = 0.; var o = path(q + S.part); if (any((bitcast<vec3u>(o) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)) || lum(o) > 1e4) { o = vec3f(0.); } let i = q.y * S.wide + q.x; sum[i] = sum[i] + vec4f(o, rays);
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
export async function photo(T, mask) {
    const { d, q, data } = T, B = GPUBufferUsage, S = GPUShaderStage, shot = T.buf(48, B.UNIFORM | B.COPY_DST), put = a => { const b = T.buf(a.byteLength, B.STORAGE | B.COPY_DST); q.writeBuffer(b, 0, a); return b; }, C = S.COMPUTE, read = { visibility: C, buffer: { type: 'read-only-storage' } }, tex = { visibility: C, texture: {} };
    const veil = d.createTexture({ size: mask.size, format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); q.writeTexture({ texture: veil }, mask.px, { bytesPerRow: mask.size[0] }, mask.size);
    const layout = d.createBindGroupLayout({ entries: [{ visibility: C, buffer: { hasDynamicOffset: true } }, read, read, read, read, ...Array(8).fill(tex), { visibility: C, texture: { sampleType: 'unfilterable-float' } }, { visibility: C, sampler: {} }, { visibility: C, buffer: {} }, tex].map((e, binding) => ({ binding, ...e })) }), group = parts => d.createBindGroup({ layout, entries: bound([...parts, shot, veil.createView()]) });
    const code = (deep, street) => SCENE({ deep, grid: 0 }) + LIGHT + FEW + START(street) + PATH(street), make = code => d.createShaderModule({ code }), draw = (code, entryPoint, format) => { const module = make(code); return d.createRenderPipelineAsync({ layout: 'auto', vertex: { module, entryPoint: 'quad' }, fragment: { module, entryPoint, targets: [{ format }] } }); };
    const P = camera(T, {
        plain: null, sum: null, T: null, strong: T.strongest(), scene: group(T.parts),
        tell(slot, bounces) { T.tell.call(this, slot, bounces); const b = new ArrayBuffer(48), f = new Float32Array(b), u = new Uint32Array(b); f.set([...this.stand, this.lens, this.focus, this.dark ? 1 : 0]); u.set([this.w, 0, ...this.at], 6); q.writeBuffer(shot, 0, b); },
        show(...a) { q.writeBuffer(this.now, 24, new Float32Array([this.gain])); T.show.apply(this, a); },
        /** The street in blocks instead of the page's; what comes back takes its pieces. */
        async street(W, { lamps, grid }) {
            const pic = (n, s) => d.createTexture({ size: [s, s, Math.max(1, n)], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT }), s = W.list.page, room = a => T.buf(a.byteLength, B.STORAGE | B.COPY_DST), own = await T.safe(() => [room(W.nodes), room(W.tris), put(lamps), put(grid), pic(W.pages, s), pic(W.pages, s), pic(W.pages, s / 2), pic(W.glows, s)]), [nodes, tris] = own, maps = { a: own[4], b: own[5], c: own[6], d: own[7] };
            const kinds = { 0: { buffer: { hasDynamicOffset: true } }, 1: read, 2: read, 3: read, 4: read, 11: tex, 14: { sampler: {} }, 15: { buffer: {} }, ...Object.fromEntries([16, 17, 18, 19].map(i => [i, { texture: { viewDimension: '2d-array' } }])) }, layout = d.createBindGroupLayout({ entries: Object.entries(kinds).map(([i, k]) => ({ ...k, binding: +i, visibility: C })) }), group = () => d.createBindGroup({ layout, entries: Object.entries({ 0: T.parts[0], 1: own[0], 2: own[1], 3: own[2], 4: own[3], 11: T.parts[11], 14: T.parts[14], 15: shot, ...Object.fromEntries([4, 5, 6, 7].map(i => [i + 12, own[i].createView({ dimension: '2d-array' })])) }).map(([i, r]) => ({ binding: +i, resource: r instanceof GPUBuffer ? { buffer: r } : r })) });
            const trace = await T.safe(() => d.createComputePipelineAsync({ layout: d.createPipelineLayout({ bindGroupLayouts: [layout, T.sums] }), compute: { module: make(code(48, true)), entryPoint: 'shoot' } })); this.p = { ...this.p, trace }; this.scene = group(); this.into(W);
            return { nodes: (at, a) => q.writeBuffer(nodes, at * 64, a), tris: (at, a) => q.writeBuffer(tris, at * 48, a), page: (k, at, b) => q.copyExternalImageToTexture({ source: b }, { texture: maps[k], origin: [0, 0, at] }, [b.width, b.height]), lights: ({ lamps, grid }, dark) => { [own[2], own[3]].forEach(b => b.destroy()); own[2] = put(lamps); own[3] = put(grid); this.scene = group(); this.dark = dark; }, free: () => own.forEach(b => b.destroy()) };
        },
        /** Other lamps, and triangles that do or do not glow. */
        lights({ tris, lamps, grid }, dark) { q.writeBuffer(T.parts[2], 0, tris); this.dark = dark; const p = [...T.parts]; if (dark) { p[3] = this.own3 ??= put(lamps); p[4] = this.own4 ??= put(grid); } this.scene = group(p); },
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
        /** Everything of its own goes; the page's tracer makes its pictures anew. */
        leave() { if (this.dark) q.writeBuffer(T.parts[2], 0, data.tris); [this.plain, this.sum, ...this.T ?? [], veil, shot, this.own3, this.own4].forEach(x => x?.destroy()); T.w = 0; },
    });
    q.writeBuffer(T.parts[2], T.view.tris * 48, data.tris, T.view.tris * 12, 48); q.writeBuffer(T.parts[1], data.boxes * 64, data.nodes, data.boxes * 16, 16); [T.plain, T.sum, ...T.T ?? []].forEach(x => x?.destroy());
    P.p = { ...T.p, ...await T.safe(async () => { const [trace, mix, show] = await Promise.all([d.createComputePipelineAsync({ layout: d.createPipelineLayout({ bindGroupLayouts: [layout, T.sums] }), compute: { module: make(code(data.deep + 1)), entryPoint: 'shoot' } }), draw(MIX(true), 'mixed', T.light), draw(SHOW(true), 'show', T.face)]); return { trace, mix, show }; }) }; return P;
}
