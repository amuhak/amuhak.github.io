// Photo mode through WebGL: line for line what photo-gpu.js does, in the older language.
import { QUAD, SCREEN, program, texture } from '../street/gl.js';
import { COMMON, FEW, LIGHT, MAIN, OLD, SHOW } from './tracer.js';
import { camera } from './cam.js';
const START = `uniform vec3 stand; uniform float lens, focus, dark; uniform vec2 part;
vec3 bytes(uint v) { return vec3(uvec3(v) >> uvec3(16u, 8u, 0u) & 255u) / 255.; }
struct Skin { vec3 kd, ks, N, M, e; };
/** Light that the haze along a ray sends to its start, from anywhere: the ray in stretches of four metres, each with the lamps of the cube it passes through. Four are looked at, one lamp is asked. */
vec3 mist(vec3 p, vec3 d, float len) {
    float n = max(1., ceil(len / 4.)), sum = 0., best = 0., D = 0.; vec3 f = vec3(0.), L = f, P = f;
    for (int j = 0; j < 4; j++) { float z = min(n - 1., floor((float(j) + rnd()) / 4. * n)), a0 = z * len / n, b0 = a0 + len / n, w; int i; draw(grid, cube_(p + d * (a0 + b0) * .5), i, w); vec4 A = at(lamps, i * 5); vec3 q = A.xyz; if (A.w == 3.) q += (at(lamps, i * 5 + 1).xyz + at(lamps, i * 5 + 2).xyz) / 3.; vec3 x = q - p; float k = dot(x, d), h = max(length(x - k * d), .15), a = atan(a0 - k, h), b = atan(b0 - k, h), t = h * tan(mix(a, b, rnd())), pdf = h / (max(b - a, 1e-6) * (h * h + t * t)) / n; t = clamp(t + k, a0, b0);
    x = p + d * t; vec3 l; float dd, sh; vec3 e = lamp(i, x, l, dd, sh); if (lum(e) <= 0.) continue; float c = dot(l, d); e *= sigma * (1. - hg * hg) / (4. * PI * pow(1. + hg * hg - 2. * hg * c, 1.5)) * exp(-sigma * (t + dd)); float u = lum(e), v = u / (pdf * w); sum += v; if (rnd() * sum < v) { best = u; f = e; L = l; D = dd; P = x; } }
    if (best <= 0. || ray(P, L, .02, D * .985 - .03, root, true)) return vec3(0.); return f * (sum / (4. * best));
}
uniform sampler2D mask;
float nigh(ivec2 t) { float z = texelFetch(dist, t, 0).r; return z > 0. ? 1. / z : 0.; }
vec3 shine(ivec2 t) { if (dark > 0. && texelFetch(mask, t / 2, 0).r > .5) return vec3(0.); return dec(texelFetch(emit, t, 0).rgb); }
uniform highp usampler2D tiles; ivec2 spot;
ivec2 under(ivec2 t) { int n = textureSize(tiles, 0).x; ivec2 q = t >> 5; if (q.x >= n) return ivec2(-1); int i = int(texelFetch(tiles, q, 0).r) - 1; return i < 0 ? ivec2(-1) : ivec2(i % n, i / n) * 32 + (t & 31) + ivec2(0, int(full_().y)); }
bool same(float m, float last, float px) { return abs(m - last) < .003 + .013 * m + px * 2.2 / full_().y; }
float nigh2(ivec2 t) { ivec2 u = under(t); return u.x < 0 ? 1e9 : nigh(u); }
ivec2 known(vec3 x) { vec3 y = x - eye; vec2 m = onmap(y); if (m.x <= 0. || m.y <= 0. || m.x >= 1. || m.y >= 1.) return ivec2(-1); ivec2 t = ivec2(m * full_()); float f = dot(y, F), r = .04 + .012 * f; if (abs(texelFetch(dist, t, 0).r - f) < r) return t; ivec2 u = under(t); return u.x >= 0 && abs(texelFetch(dist, u, 0).r - f) < r ? u : ivec2(-1); }
/** What a ray meets first: x, y a point of the standpoint's pictures and z = 0; z = 1: the mesh; z = 2: nothing. In words: photo-gpu.js. */
ivec3 find(vec3 o, vec3 d) {
    vec2 ms = full_(); bool lost = false; vec3 r = o - eye, A = vec3(dot(r, R) / tanv.x, dot(r, U) / tanv.y, dot(r, F)), B = vec3(dot(d, R) / tanv.x, dot(d, U) / tanv.y, dot(d, F)); float a = 0., b = 400., side = 0.;
    for (int i = 0; i < 5; i++) { float g = (i & 1) == 0 ? 1. : -1.; vec2 c = vec2(A.z + g * A.x, B.z + g * B.x); if (i > 1) c = vec2(A.z + g * A.y, B.z + g * B.y); if (i > 3) { side = a; c = vec2(A.z - .7, B.z); } if (c.y > 1e-7) a = max(a, -c.x / c.y); else if (c.y < -1e-7) b = min(b, -c.x / c.y); else if (c.x < 0.) b = -1.; }
    if (b <= a) return ivec3(0, 0, ray(o, d, .02, 400., root, false) ? 1 : 2); if (side > .3 && ray(o, d, .02, side, root, false)) return ivec3(0, 0, 1);
    float z0 = A.z + B.z * a, z1 = A.z + B.z * b; vec3 p = vec3((A.xy + B.xy * a) / z0, 1. / z0), q = vec3((A.xy + B.xy * b) / z1, 1. / z1), g; vec2 half_ = ms * vec2(.5, -.5); float L = max(abs(q.x - p.x) * half_.x, abs(p.y - q.y) * -half_.y), n = clamp(ceil(L / 3.), 1., 256.), hid = -1., was = 0., last = 0.; ivec2 top = ivec2(ms) - 1;
    for (float k = 0.; k <= n; k += 1.) {
        float s = k / n; g = mix(p, q, s); ivec2 t = clamp(ivec2((g.xy + vec2(1, -1)) * half_), ivec2(0), top); float m = nigh(t);
        if (g.z >= m) { if (hid >= 0.) { if (ray(o, d, max(.02, hid), abs(B.z) > 1e-5 ? (1. / g.z - A.z) / B.z : mix(a, b, s), root, false)) return ivec3(0, 0, 1); hid = -1.; lost = false; } was = s; last = m; continue; } ivec2 here = t; float lo = was, hi = s;
        if (hid < 0.) { for (int i = 0; i < 7 && (hi - lo) * L > 1.; i++) { float c = (lo + hi) * .5; g = mix(p, q, c); ivec2 u = clamp(ivec2((g.xy + vec2(1, -1)) * half_), ivec2(0), top); float w = nigh(u); if (g.z < w) { hi = c; t = u; m = w; } else { lo = c; last = w; } }
        if (k > 0. && same(m, last, 0.) || L < .5) { spot = t; return ivec3(t, 0); } g = mix(p, q, lo); hid = abs(B.z) > 1e-5 ? (1. / g.z - A.z) / B.z : mix(a, b, lo); was = lo; hi = s; g = mix(p, q, s); t = here; }
        if (lost) continue; bool one = same(m, last, (hi - lo) * L); if (!one) { m = nigh2(t); if (g.z >= m) { was = s; last = m; continue; } }
        for (int i = 0; i < 7 && (hi - lo) * L > 1.; i++) { float c = (lo + hi) * .5; g = mix(p, q, c); ivec2 u = clamp(ivec2((g.xy + vec2(1, -1)) * half_), ivec2(0), top); float w = nigh(u); bool o1 = true; if (g.z < w && !same(w, last, (c - lo) * L)) { w = nigh2(u); o1 = false; } if (g.z < w) { hi = c; t = u; m = w; one = o1; } else { lo = c; last = w; } }
        if (!same(m, last, 0.)) { lost = true; continue; } float z = 1. / m, e = abs(B.z) > 1e-5 ? (z - A.z) / B.z : mix(a, b, hi); if (ray(o, d, max(.02, hid + .01), e - .03 - .012 * z, root, false)) return ivec3(0, 0, 1); spot = t; return ivec3(one ? t : under(t), 0);
    }
    if (hid >= 0. && ray(o, d, max(.02, hid), 400., root, false)) return ivec3(0, 0, 1); if (hid < 0. && b < 399. && ray(o, d, b, 400., root, false)) return ivec3(0, 0, 1); return ivec3(0, 0, 2);
}
Skin skin(uvec4 Q, vec3 N, vec3 x) {
    ivec2 t = known(x); if (t.x < 0 && lum(dec(bytes(Q.z))) < .01) { vec3 f, h; frame(N, f, h); vec3 a = f * dot(F, f) + h * dot(F, h); float l = .15; for (int i = 0; i < 9; i++) { float u = 2. * PI * rnd(), r = l * (.6 + .8 * rnd()); l *= 1.6; ivec2 c = known(x + (f * cos(u) + h * sin(u) + a * 1.5) * r); if (c.x >= 0) { vec3 n = texelFetch(nrm, c, 0).rgb * 2. - 1.003922; if (dot(normalize(n * abs(n)), N) > .6 && lum(shine(c)) < .01) { t = c; break; } } } }
    if (t.x >= 0) { vec3 a = texelFetch(col, t, 0).rgb, b = texelFetch(gls, t, 0).rgb; return Skin(a * a, b * b, N, texelFetch(mat, t, 0).rgb, shine(t)); } vec3 a = bytes(Q.y); return Skin(a * a, vec3(0.), N, vec3(1, 0, 1), dec(bytes(Q.z)));
}
`;
const PATH = `void path() {
    uvec2 q = uvec2(gl_FragCoord.xy) + uvec2(part); s = q.x * 1973u + q.y * 9277u + uint(n) * 26699u | 1u; rnd(); s ^= q.y * 2654435769u + q.x * 3812015801u + uint(n) * 1597334677u; rnd(); rays = 0.; vec3 sum = vec3(0.), k = vec3(1.);
    vec2 ms = full_(), px = max(vec2(1.), size / vtan * tanv / ms); float j0 = rnd(), j1 = rnd(); vec2 v = (vec2(q) + .5 + (vec2(j0, j1) - .5) * px) / size * 2. - 1.; vec3 d = vF + vR * v.x * vtan.x + vU * v.y * vtan.y, o_ = stand;
    if (lens > 0.) { float r = lens * sqrt(rnd()), a = 2. * PI * rnd(); vec3 l = vR * r * cos(a) + vU * r * sin(a); o_ += l; d = d * focus - l; } d = normalize(d);      // a thin lens: whatever lies in the plane of focus stays where it is
    ivec3 w = find(o_, d); ivec2 t = w.xy; bool mesh = w.z == 1; vec3 N = vec3(0, 0, 1); int H = 0; float len = far; if (mesh) { N = normalize(cross(E1, E2)); H = hit; len = T; } else if (w.z == 0) { vec2 g = ((vec2(spot) + .5) / ms * 2. - 1.) * vec2(1, -1) * tanv; d = eye + (F + R * g.x + U * g.y) * texelFetch(dist, t, 0).r - o_; len = length(d); d /= len; } vec3 end = o_ + d * (w.z == 2 ? 300. : len) - eye; bool gone = w.z == 2 || distance(o_ + d * len, eye) > far; if (gone) len = far;
    // shop windows: a pane in front of what is behind it
    bool pane = false; vec3 p = o_;
    if (glass >= 0 && ray(o_, d, .05, len - .01, glass, false)) { vec3 g = normalize(cross(E1, E2)); float c = abs(dot(g, d)), f = .04 + .96 * pow(1. - c, 5.); f = min(1., 2. * f / (1. + f)); float pick = clamp(f * 3., .25, .9); if (rnd() < pick) { pane = true; k *= f / pick; len = T; p = o_ + d * T; d = reflect(d, g); p += d * .01; } else k *= (1. - f) / (1. - pick); }
    vec3 d0 = pane ? normalize(p - o_) : d; sum += k * few(mist(o_, d0, len), 6.); if (!pane) sum += k * glow / sigma * (1. - exp(-sigma * len)); k *= exp(-sigma * len); bool sharp = pane; float e = .01;
    if (!pane) {
        if (gone) { o = vec4(sum + k * sky(normalize(end)), rays); return; } vec3 kd, ks = vec3(0.), M = vec3(1, 0, 1);
        if (mesh) { if (dot(N, d) > 0.) N = -N; Skin q = skin(tri(H, 1), N, o_ + d * len); kd = q.kd; ks = q.ks; N = q.N; M = q.M; if (dot(N, d) > 0.) N = normalize(N - 1.02 * dot(N, d) * d); sum += k * q.e; }
        else { kd = texelFetch(col, t, 0).rgb; ks = texelFetch(gls, t, 0).rgb; N = texelFetch(nrm, t, 0).rgb * 2. - 1.003922; M = texelFetch(mat, t, 0).rgb; kd *= kd; ks *= ks; N = normalize(N * abs(N)); if (dot(N, d) > 0.) N = normalize(N - 1.02 * dot(N, d) * d); sum += k * shine(t); vec3 K = texture(thr, (vec2(t) + .5) / vec2(textureSize(col, 0))).rgb; K *= K; float thin = lum(K); if (thin > .004) { float a = thin / (thin + lum(kd) + lum(ks)); if (rnd() < a) { N = -N; kd = K / a; ks = vec3(0.); } else { kd /= 1. - a; ks /= 1. - a; } } }      // an umbrella lets light through
        p = o_ + d * len; e = .01 + .0022 * len; p += N * e; float r = clamp(M.r, .02, 1.), cr = clamp(M.b, .02, 1.), F1 = M.g * (.04 + .96 * pow(1. - max(-dot(N, d), 0.), 5.)); vec3 kc = min(vec3(F1), ks), kb = ks - kc;
        sum += k * few(direct(p, N, -d, kd, kb, r, 6, e), 30.);
        float a = lum(kd) + .01, b = lum(kb) * 1.5, c = lum(kc) * 1.5, u = rnd() * (a + b + c);
        if (u < a) { k *= kd * (a + b + c) / a; d = around(N); } else { bool top = u < a + c; vec3 h = facet(-d, N, top ? cr : r), l = reflect(d, h); k *= top ? kc * (a + b + c) / c : kb * (a + b + c) / b; if (dot(l, N) <= 0.) { o = vec4(sum, rays); return; } d = l; sharp = true; }
    }
    for (int i = 0; i < bounces; i++) {
        if (!ray(p, d, e, 400., root, false)) { sum += k * few(sky(d), 20.); break; }
        int h = hit; float l = T; vec3 N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) N = -N; vec3 x = p + d * l; uvec4 Q = tri(h, 1); vec3 kd = bytes(Q.y), g = dec(bytes(Q.z)); kd *= kd; bool listed = Q.x >> 31 == 1u;
        if (i == 0) { vec3 y = x - eye; vec2 m = onmap(y); if (m.x > 0. && m.y > 0. && m.x < 1. && m.y < 1.) { ivec2 c = ivec2(m * ms); float f = dot(y, F); if (abs(texelFetch(dist, c, 0).r - f) < .04 + .012 * f) { vec3 a = texelFetch(col, c, 0).rgb, b = texelFetch(gls, c, 0).rgb; kd = min(a * a + b * b * .8, vec3(.92)); g = shine(c); } } }      // the standpoint's own pictures know it better
        vec3 k0 = k; k *= exp(-sigma * l); sum += k0 * glow / sigma * (1. - exp(-sigma * l)); if (sharp && i == 0) sum += k0 * few(mist(p, d, l), 4.);
        if (sharp || !listed) sum += few(k * g, sharp ? 60. : 6.); p = x + N * (.004 + .0004 * l); e = .004; sum += few(k * direct(p, N, -d, kd, vec3(0.), 1., 3, e), 12.); k *= kd; sharp = false; float a = min(.95, max(k.r, max(k.g, k.b)) * 2.); if (i > 0) { if (rnd() > a) break; k /= a; } d = around(N);
    }
    o = vec4(sum, rays);
}
`;
// What the denoiser is told about each point, without grain: the colour of what is there (what == 0), or which way it faces.
const GUIDE = `uniform float what; void main() {
    uvec2 q = uvec2(gl_FragCoord.xy) + uvec2(part); vec3 sum = vec3(0.); vec2 ms = full_(), px = max(vec2(1.), size / vtan * tanv / ms);
    for (int i = 0; i < 8; i++) {
        s = q.x * 1973u + q.y * 9277u + uint(i) * 26699u | 1u; rnd(); float j0 = rnd(), j1 = rnd(); vec2 v = (vec2(q) + .5 + (vec2(j0, j1) - .5) * px) / size * 2. - 1.; vec3 d = vF + vR * v.x * vtan.x + vU * v.y * vtan.y, o_ = stand; if (lens > 0.) { float r = lens * sqrt((float(i) + rnd()) / 8.), a = 2. * PI * rnd(); vec3 l = vR * r * cos(a) + vU * r * sin(a); o_ += l; d = d * focus - l; } d = normalize(d);
        ivec3 w = find(o_, d); vec3 N, c, e; if (w.z == 2) { sum += what > 0. ? vec3(0.) : vec3(1.); continue; } if (w.z == 1) { N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) N = -N; Skin k = skin(tri(hit, 1), N, o_ + d * T); c = k.kd + k.ks; e = k.e; } else { vec3 a = texelFetch(col, w.xy, 0).rgb, b = texelFetch(gls, w.xy, 0).rgb; N = texelFetch(nrm, w.xy, 0).rgb * 2. - 1.003922; N = normalize(N * abs(N)); c = a * a + b * b; e = shine(w.xy); }
        sum += what > 0. ? N : min(c + e / (1. + e), 1.);
    } o = vec4(sum / 8., 1.);
}`;
// The three steps of a tile, as in photo-gpu.js; the four bytes of a point travel as a colour.
const TILES = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; out vec4 o; uniform sampler2D sum, tile, near, wide; uniform sampler3D tone; uniform vec2 full, part, small, own; uniform float had, more, gain;
float power(int e) { return uintBitsToFloat(uint(e + 103) << 23); } float dice(uvec2 q) { uint s = q.x * 1973u + q.y * 9277u + uint(had) * 26699u | 1u; s = s * 747796405u + 2891336453u; s = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return float(((s >> 22u) ^ s) >> 8u) / 16777216.; }
vec4 pack(vec3 c, float r) { float m = max(c.r, max(c.g, c.b)); int e = m > power(0) ? clamp(int(floatBitsToUint(m) >> 23) - 127 + 16, 0, 31) : 0; if (m / power(e) >= 511. && e < 31) e++; uvec3 v = uvec3(min(floor(max(c, 0.) / power(e) + r), 511.)); uint u = v.r | v.g << 9 | v.b << 18 | uint(e) << 27; return vec4(uvec4(u, u >> 8, u >> 16, u >> 24) & 255u) / 255.; }
vec3 unpack(ivec2 p) { uvec4 b = uvec4(texelFetch(tile, p, 0) * 255. + .5); uint u = b.r | b.g << 8 | b.b << 16 | b.a << 24; return vec3(uvec3(u, u >> 9, u >> 18) & 511u) * power(int(u >> 27)); }
`, FOLD = `${TILES}void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = texelFetch(sum, p, 0).rgb; if (had > 0.) c += unpack(p) * had; o = pack(c / (had + more), dice(uvec2(p) + uvec2(part))); }`,
PEEK = `${TILES}void main() { vec2 k = full / small, q = floor(gl_FragCoord.xy); ivec2 lo = ivec2(floor(q * k)) - ivec2(part), hi = max(lo + 1, ivec2(floor((q + 1.) * k)) - ivec2(part)), a = max(lo, 0), b = min(hi, ivec2(own)); if (b.x <= a.x || b.y <= a.y) discard; vec3 c = vec3(0.); for (int y = a.y; y < b.y; y++) for (int x = a.x; x < b.x; x++) c += unpack(ivec2(x, y)); o = vec4(c / float((b.x - a.x) * (b.y - a.y)), 0.); }`,
DEVELOP = `${TILES}void main() { ivec2 p = ivec2(gl_FragCoord.xy); p.y = int(own.y) - 1 - p.y; vec2 q = (vec2(p) + part + .5) / full; vec3 c = unpack(p) + texture(near, q).rgb * .045 + texture(wide, q).rgb * .010; vec2 e = q - .5; c *= gain * (1. - dot(e, e) * .8); vec3 x = clamp(log(1. + max(c, 0.) * 80.) / 6.867974, 0., 1.); x = texture(tone, x * (16. / 17.) + .5 / 17.).rgb; o = vec4(x + (dice(uvec2(p) + uvec2(part)) - .5) / 255., 1.); }`;
export async function photo(T, mask) {
    const { gl } = T, big = a => { const t = texture(gl, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2048, a.length / 8192, 0, gl.RGBA, gl.FLOAT, a); return t; }, drop = P => [...P.T ?? [], ...P.next ? [P.next] : []].forEach(q => { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); });
    const stack = (f, all, put) => { const t = texture(gl, gl.NEAREST); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage2D(gl.TEXTURE_2D, 1, f, all[0].size[0], all.reduce((h, a) => h + a.size[1], 0)); let y = 0; for (const a of all) { put(a, y); y += a.size[1]; } return t; }, flat = (f, kind, type, ...all) => stack(f, all, ({ size, px }, y) => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, ...size, kind, type, px));      // one or more tables or pictures, each below the one before
    const veiled = (...all) => flat(gl.R8, gl.RED, gl.UNSIGNED_BYTE, ...all), veil = veiled(mask), squares = a => flat(gl.R16UI, gl.RED_INTEGER, gl.UNSIGNED_SHORT, a), none = squares({ size: [1, 1], px: new Uint16Array(1) }), own = {}, fine = {}, table = a => { const t = texture(gl, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32UI, 2048, a.length / 8192, 0, gl.RGBA_INTEGER, gl.UNSIGNED_INT, a); return t; };
    const P = camera(T, {
        T: null, next: null, checked: false, p: { ...T.p, trace: program(gl, QUAD, `${COMMON}${OLD(T.twin)}\n${LIGHT}${FEW}${START}${PATH}${MAIN(T.twin)}`), show: program(gl, SCREEN, SHOW(true)) }, t: { ...T.t, mask: veil, tiles: none },
        /** Other lamps, and triangles that do or do not glow. */
        lights({ tris, lamps, grid, count, own: n }, dark) { this.dark = dark; this.lit = { count, own: n }; if (dark) { own.tris ??= table(tris); own.lamps ??= big(lamps); own.grid ??= big(grid); } this.t = { ...this.t, tris: T.t.tris, lamps: T.t.lamps, grid: T.t.grid, ...dark ? own : {} }; },
        /** As in photo-gpu.js. */
        async finer({ pics, dist, mask, tiles }) {
            const t = {}; while (gl.getError()); try {
                if (Math.max(dist[0].size[0], dist.reduce((h, a) => h + a.size[1], 0)) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error('too large for this chip'); const ok = () => { const e = gl.getError(); if (e || gl.isContextLost()) throw new Error(`no room: ${e}`); };
                for (const [k, ...open] of pics) { const all = await Promise.all(open.map(f => f())); t[k] = stack(gl.RGB8, all.map(p => ({ p, size: [p.width, p.height] })), ({ p }, y) => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGB, gl.UNSIGNED_BYTE, p)); all.forEach(p => p.close()); ok(); }
                t.dist = flat(gl.R32F, gl.RED, gl.FLOAT, ...dist); t.mask = veiled(...mask); t.tiles = squares(tiles); ok();
            } catch (e) { Object.values(t).forEach(x => gl.deleteTexture(x)); throw e; } Object.assign(fine, t); this.t = { ...this.t, ...t };
        },
        show(cut) { gl.useProgram(this.p.show.p); gl.uniform1f(this.p.show.u.gain, this.gain); T.show.call(this, cut); },
        /** The same camera for a picture of full[0] by full[1] points, made in tiles of no more than most[0] by most[1]. */
        async tiles(full, most) {
            const P = this, make = f => { const t = texture(gl, gl.NEAREST), b = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, 1, f, ...most); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f: b }; }, sum = make(gl.RGBA32F), next = T.twin ? make(gl.RGBA32F) : null, old = make(gl.RGBA8), out = make(gl.RGBA8), p = T.tiled ??= Object.fromEntries(Object.entries({ fold: FOLD, peek: PEEK, develop: DEVELOP }).map(([k, s]) => [k, program(gl, QUAD, s).check()])), clear = q => { gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
            const go = (k, O, to, u) => { gl.disable(gl.BLEND); P.use(p[k], { full, part: O.at, small: [P.w, P.h], own: [O.w, O.h], gain: P.gain, had: 0, more: 0, ...u }); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); }, all = (w, h) => { gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); }, put = (px, w, h) => { gl.bindTexture(gl.TEXTURE_2D, old.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); };
            const small = (O, from) => { go('peek', O, P.T[1], { tile: from.t }); const a = O.at.map((v, i) => Math.floor(v * P[i ? 'h' : 'w'] / full[i])), b = [O.w, O.h].map((v, i) => Math.ceil((O.at[i] + v) * P[i ? 'h' : 'w'] / full[i])); gl.enable(gl.SCISSOR_TEST); gl.scissor(...a, b[0] - a[0], b[1] - a[1]); all(P.w, P.h); gl.disable(gl.SCISSOR_TEST); };
            const fetch = async (from, w, h) => { const b = gl.createBuffer(), n = w * h * 4; gl.bindFramebuffer(gl.FRAMEBUFFER, from.f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, n, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); const s = T.mark(); while (!T.done(s)) { if (gl.isContextLost()) throw new Error('lost'); await new Promise(q => setTimeout(q, 4)); } const a = new Uint8Array(n); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(b); if (gl.isContextLost()) throw new Error('lost'); return a; };
            return Object.assign(Object.create(P), {
                full, T: [null, sum], next,
                open(t) { Object.assign(this, { w: t.w, h: t.h, at: [t.x, t.y], n: t.n, row: 0, had: t.n }); if (t.n) put(t.px, t.w, t.h); clear(this.T[1]); this.u = this.all(3); },
                close() { go('fold', this, out, { sum: this.T[1].t, tile: old.t, had: this.had, more: this.n - this.had }); all(this.w, this.h); small(this, out); return fetch(out, this.w, this.h); },
                recall(t) { put(t.px, t.w, t.h); small({ w: t.w, h: t.h, at: [t.x, t.y] }, old); },
                develop(t) { put(t.px, t.w, t.h); go('develop', { w: t.w, h: t.h, at: [t.x, t.y] }, out, { tile: old.t, near: P.T[4].t, wide: P.T[7].t, tone: T.tone }); all(t.w, t.h); return fetch(out, t.w, t.h); },
                shut() { [sum, next, old, out].forEach(q => { if (q) { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); } }); },
            });
        },
        /** For the denoiser: [colours, directions] of the points from x, y on in a picture of full[0] by full[1], four numbers each; some rows at a time, so that a slow chip still answers. */
        async guide(full, x, y, w, h) {
            const t = texture(gl, gl.NEAREST), f = gl.createFramebuffer(), p = this.p.guide ??= program(gl, QUAD, `${COMMON}${LIGHT}${FEW}${START}${GUIDE}`).check(), O = Object.assign(Object.create(this), { full, w, h, at: [x, y] }), u = O.all(0), a = []; gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
            try { for (const what of [0, 1]) {
                for (let r = 0; r < h; r += 128) { gl.disable(gl.BLEND); this.use(p, { ...u, what }); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, r, w, 128); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); const m = T.mark(); while (!T.done(m)) { if (gl.isContextLost()) throw new Error('lost'); await new Promise(q => setTimeout(q, 1)); } }
                const o = new Float32Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, o); a.push(o); if (gl.isContextLost()) throw new Error('lost');
            } return a; } finally { gl.deleteTexture(t); gl.deleteFramebuffer(f); }
        },
        leave() { drop(this); [veil, none, ...Object.values(own), ...Object.values(fine)].forEach(t => gl.deleteTexture(t)); T.w = 0; },
    });
    drop(T); T.T = T.next = null; while (!P.ready()) await new Promise(q => setTimeout(q, 40)); return P;
}
