// The street, traced ray by ray. Standpoint and surfaces come from pictures of what everything is made of (no light in them); all light is worked out here, on the visitor's graphics chip.
import { QUAD, SCREEN, program, texture } from '../street/gl.js';
import { DOWN, UP } from '../street/shaders.js';
import { AROUND, Eye, distances } from './eye.js';
export const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; out vec4 o;
uniform highp usampler2D nodes, tris; uniform sampler2D lamps, grid, haze, col, gls, nrm, mat, thr, emit, env, dist, probe; uniform vec3 eye, F, R, U, vF, vR, vU, sigma, glow, from, lo, grain, fine; uniform vec2 tanv, vtan, size, tile; uniform ivec3 cells; uniform float far, hg, cube; uniform int root, glass, n, bounces, own, many;
const float PI = 3.14159265; uint s; float rnd() { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return float((w >> 22u) ^ w) * 2.3283064e-10; }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); } vec3 dec(vec3 x) { return (exp(x * 6.867974) - 1.) / 80.; } vec4 at(sampler2D t, int i) { return texelFetch(t, ivec2(i & 2047, i >> 11), 0); }
void frame(vec3 n, out vec3 a, out vec3 b) { float g = n.z >= 0. ? 1. : -1., p = -1. / (g + n.z), q = n.x * n.y * p; a = vec3(1. + g * n.x * n.x * p, g * q, -g * n.x); b = vec3(q, g + n.y * n.y * p, -n.y); }
float T; int hit; vec3 E1, E2; float rays;
/** Single bytes, and the lower halves, of whole numbers; the lowest bit that is set. */
vec4 four(uint u) { return vec4((uvec4(u) >> uvec4(0u, 8u, 16u, 24u)) & 255u); } vec2 two(uint u) { return vec2((uvec2(u) >> uvec2(0u, 8u)) & 255u); } vec3 low(uvec3 u) { return vec3(u & 65535u); } int first(uint u) { return (floatBitsToInt(float(u & (~u + 1u))) >> 23) - 127; }
uvec3 sel(bvec3 b, uvec3 x, uvec3 y) { return uvec3(b.x ? x.x : y.x, b.y ? x.y : y.y, b.z ? x.z : y.z); } uvec4 node(ivec2 q, int i) { return texelFetch(nodes, q + ivec2(i, 0), 0); } uvec4 tri(int k, int i) { return texelFetch(tris, ivec2((k & 1023) << 1 | i, k >> 10), 0); }
/** The nearest triangle between a and b along a ray, or any at all. The ray is brought onto the street's grid, where everything is a whole number (worker.js says how it is laid out); how far along something lies is the same there. st: brothers still to be searched, the first of them and a bit for each; in 300,000 rays never more than 9. */
bool ray(vec3 p_, vec3 d_, float a, float b, int k, bool any) {
    rays++; vec3 p = (p_ - lo) * fine, d = d_ * fine; bvec3 up = greaterThanEqual(d, vec3(0.)); vec3 v = 1. / (mix(vec3(-1.), vec3(1.), up) * max(abs(d), 1e-6)); T = b; hit = -1; uint st[24], base = uint(k), left = 1u; int sp = 0, pick = 0;
    for (int g = 0; g < 700; g++) {
        left &= ~(1u << pick); if (left != 0u) st[sp++] = base << 8 | left;
        int i = int(base) + pick; ivec2 q = ivec2((i & 511) << 2, i >> 9); uvec4 A = node(q, 0), B = node(q, 1), C = node(q, 2); uvec3 X = node(q, 3).xyz; vec3 o = (low(uvec3(A.x, A.x >> 16, A.y)) - p) * v, w = low(uvec3(A.y >> 16, A.z, A.z >> 16)) * .0078125 * v; uvec3 L = uvec3(B.zw, C.x), H = C.yzw, l = sel(up, L, H), h = sel(up, H, L), l2 = sel(up, X, X >> 16), h2 = sel(up, X >> 16, X);
        vec4 near = max(max(o.x + w.x * four(l.x), o.y + w.y * four(l.y)), max(o.z + w.z * four(l.z), vec4(a))); bvec4 hits = lessThanEqual(near, min(min(o.x + w.x * four(h.x), o.y + w.y * four(h.y)), min(o.z + w.z * four(h.z), vec4(T))));
        vec2 near2 = max(max(o.x + w.x * two(l2.x), o.y + w.y * two(l2.y)), max(o.z + w.z * two(l2.z), vec2(a))); bvec2 hits2 = lessThanEqual(near2, min(min(o.x + w.x * two(h2.x), o.y + w.y * two(h2.y)), min(o.z + w.z * two(h2.z), vec2(T))));
        uint all = (hits.x ? 1u : 0u) | (hits.y ? 2u : 0u) | (hits.z ? 4u : 0u) | (hits.w ? 8u : 0u) | (hits2.x ? 16u : 0u) | (hits2.y ? 32u : 0u); int n = int(A.w >> 28); base = A.w & 0xfffffffu; left = all & ((1u << n) - 1u); uint leaves = all >> n << n;
        // on to the nearest child; a lamp's ray to the first, they stand in the order that stops such rays soonest
        if (any) pick = first(left); else { const uvec4 I = uvec4(1u, 2u, 4u, 8u); const uvec2 J = uvec2(16u, 32u); uvec4 t = floatBitsToUint(mix(vec4(1e30), near, equal(uvec4(left) & I, I))) & ~7u | uvec4(0u, 1u, 2u, 3u); uvec2 t2 = floatBitsToUint(mix(vec2(1e30), near2, equal(uvec2(left) & J, J))) & ~7u | uvec2(4u, 5u); pick = int(min(min(min(t.x, t.y), min(t.z, t.w)), min(t2.x, t2.y)) & 7u); }
        // the triangles of every leaf it meets, one after the other: a leaf's first is found by adding up the sizes before it
        int f = 1, e = 0; for (int z = 0; z < 48; z++) {
            if (f > e) { if (leaves == 0u) break; int j = first(leaves) * 4; leaves &= leaves - 1u; uint m = B.y & ((1u << j) - 1u); f = int(B.x + (((m & 0x0f0f0f0fu) + ((m >> 4) & 0x0f0f0f0fu)) * 0x01010101u >> 24)); e = f + int(B.y >> j & 15u) - 1; }
            uvec4 R = tri(f, 0); vec3 O = low(uvec3(R.x, R.x >> 16, R.y)), e1 = low(uvec3(R.y >> 16, R.z, R.z >> 16)) - O, e2 = low(uvec3(R.w, R.w >> 16, tri(f, 1).x)) - O, h = cross(d, e2); float c = dot(e1, h), q = 1. / c; vec3 w = p - O; float x = dot(w, h) * q; vec3 m = cross(w, e1); float y = dot(d, m) * q, t = dot(e2, m) * q;
            if (x >= 0. && y >= 0. && x + y <= 1. && t > a && t < T && abs(c) >= 5e-5) { T = t; hit = f; E1 = e1; E2 = e2; if (any) return true; } f++;
        }
        if (left == 0u) { if (sp == 0) break; uint e = st[--sp]; base = e >> 8; left = e & 255u; pick = first(left); }
    }
    if (hit >= 0) { E1 *= grain; E2 *= grain; } return hit >= 0;
}
vec3 sky(vec3 d) {
    vec2 p = vec2(.5 + atan(-d.x, -d.y) / (2. * PI), acos(clamp(d.z, -1., 1.)) / PI); vec3 c = dec(textureLod(env, vec2(p.x, min(p.y * ${AROUND.size[0] / 2 / AROUND.size[1]}, ${(AROUND.ring - .5) / AROUND.size[1]})), 0.).rgb); vec2 q = (p - vec2(${AROUND.ends[0]}, ${AROUND.ends[2]})) * vec2(${1 / (AROUND.ends[1] - AROUND.ends[0])}, ${1 / (AROUND.ends[3] - AROUND.ends[2])}); float e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)); if (e <= 0.) return c;
    return mix(c, dec(textureLod(env, (q * vec2(${AROUND.fine[0] - 1}., ${AROUND.fine[1] - 1}.) + vec2(.5, ${AROUND.ring}.5)) / vec2(${AROUND.size[0]}., ${AROUND.size[1]}.), 0.).rgb), min(e * 40., 1.));
}
/** How large the standpoint's picture is. Photo mode keeps more below it. */
vec2 full_() { float w = float(textureSize(col, 0).x); return vec2(w, round(w * tanv.y / tanv.x)); }
/** Where a direction from the standpoint falls in its pictures. */
vec2 onmap(vec3 d) { float f = dot(d, F); if (f < .05) return vec2(-1.); vec2 m = vec2(dot(d, R), -dot(d, U)) / f / tanv * .5 + .5; return m; }
/** A point on lamp i as seen from p: its direction, its distance, and how much light it would send. */
vec3 lamp(int i, vec3 p, out vec3 l, out float d, out float shine) {
    vec4 A = at(lamps, i * 5), B = at(lamps, i * 5 + 1), N = at(lamps, i * 5 + 3), E = at(lamps, i * 5 + 4); shine = N.w; vec3 q = A.xyz; float u = rnd(), v = rnd();
    if (A.w == 2.) { q -= p; float d2 = max(dot(q, q), .02); d = sqrt(d2); l = q / d; return E.rgb / d2 * (B.x < -1. ? 1. : smoothstep(0., 1., (-dot(N.xyz, l) - B.x) / B.y)); }
    vec4 C = at(lamps, i * 5 + 2); if (A.w == 3.) { u = sqrt(u); q += B.xyz * (1. - u) + C.xyz * u * v; } else if (A.w == 1.) { u = sqrt(u); v *= 2. * PI; q += B.xyz * u * cos(v) + C.xyz * u * sin(v); } else q += B.xyz * (2. * u - 1.) + C.xyz * (2. * v - 1.);
    q -= p; float d2 = max(dot(q, q), .01); d = sqrt(d2); l = q / d; float c = -dot(N.xyz, l); if (A.w == 3.) c = abs(c); if (c <= 0.) return vec3(0.); vec3 e = E.rgb * c / d2; if (A.w < 2. && B.w > 0.) e *= max(0., (B.w - sqrt(max(0., 1. - c * c)) / c) * C.w); return e;
}
void draw(sampler2D t, int row, out int i, out float p) {
    int a = row * 64; vec4 e = at(t, a + int(rnd() * 64.)); if (rnd() >= e.z) e = at(t, a + int(e.w)); i = int(e.x); p = e.y; if (i >= 0) return;
    int b = -1 - i, k = -1; i = min(int(rnd() * float(many)), many - 1); e = at(t, b + i); if (rnd() >= e.z) { i = int(e.w); p *= e.x; } else p *= e.y;      // one of all the others
    for (int s = 32; s > 0; s >>= 1) { e = at(t, a + k + s); int j = int(e.x); if (j == i) { p = e.y; return; } if (j < i) k += s; }      // unless it has a name here
}
int cube_(vec3 p) { ivec3 c = clamp(ivec3(floor((p - from) / cube)), ivec3(0), cells - 1); return (c.z * cells.y + c.y) * cells.x + c.x; }
`;
const TRACE = twin => `${COMMON}
${OLD(twin)}
${LIGHT}${FOG}${FEW}${PATH}${MAIN(twin)}`;
export const OLD = twin => twin ? 'uniform sampler2D old;' : '', LIGHT = `float D(float c, float a) { float k = c * c * (a - 1.) + 1.; return a / (PI * k * k); }
/** How likely a surface as rough as r sends light from l on to v (counts masking on the way in). */
float lobe(vec3 v, vec3 l, vec3 n, float r) { float a = r * r * r * r, nv = max(dot(n, v), .02); vec3 h = normalize(v + l); float g = 2. * nv / (nv + sqrt(a + (1. - a) * nv * nv)); return g * D(max(dot(n, h), 0.), a) / (4. * nv); }
vec3 facet(vec3 v, vec3 n, float r) {      // a tiny mirror that v can see
    float a = r * r; vec3 x, y; frame(n, x, y); vec3 V = normalize(vec3(a * dot(v, x), a * dot(v, y), max(dot(v, n), .02))); float p = 2. * PI * rnd(), z = (1. - rnd()) * (1. + V.z) - V.z, q = sqrt(clamp(1. - z * z, 0., 1.)); vec3 h = vec3(q * cos(p), q * sin(p), z) + V; h = normalize(vec3(a * h.x, a * h.y, max(h.z, 1e-4))); return h.x * x + h.y * y + h.z * n;
}
vec3 around(vec3 n) { float z = rnd() * 2. - 1., a = rnd() * 2. * PI, r = sqrt(max(0., 1. - z * z)); vec3 q = n + vec3(r * cos(a), r * sin(a), z); return dot(q, q) < 1e-6 ? n : normalize(q); }
/** Light straight from the lamps: a few are looked at, one is asked. kd: matt colour, ks: shine, r: roughness */
vec3 direct(vec3 p, vec3 n, vec3 v, vec3 kd, vec3 ks, float r, int m, float e) {
    int row = cube_(p); float sum = 0., best = 0., dd = 0.; vec3 L = vec3(0.), f = vec3(0.);
    for (int j = 0; j < m; j++) { int i; float w, d, sh; vec3 l; draw(grid, row, i, w); vec3 c = lamp(i, p, l, d, sh); float k = dot(n, l); if (k <= 0.) continue; c *= kd * k / PI + (sh > .5 && r > .12 ? ks * min(lobe(v, l, n, r), 40.) : vec3(0.)); float q = lum(c); if (q <= 0.) continue; q /= w; sum += q; if (rnd() * sum < q) { best = q * w; f = c; L = l; dd = d; } }
    if (best <= 0. || ray(p, L, e, dd * .985 - .03, root, true)) return vec3(0.); return f * (sum / (float(m) * best)) * exp(-sigma * dd);
}
`, FEW = `vec3 few(vec3 c, float m) { float l = lum(c); return l > m ? c * (m / l) : c; }      // one lucky ray must not leave a bright dot for minutes
`;
const FOG = `/** Light that the haze along a ray sends to its start: one lamp, one place along the way, picked where that lamp shines most. */
vec3 fog(vec3 p, vec3 d, float len, vec2 m) {
    ivec2 c = clamp(ivec2(m * tile), ivec2(0), ivec2(tile) - 1); int row = c.y * int(tile.x) + c.x; float sum = 0., best = 0., D = 0.; vec3 f = vec3(0.), L = f, P = f;
    for (int j = 0; j < 4; j++) { int i; float w; draw(haze, row, i, w); vec4 A = at(lamps, i * 5); vec3 q = A.xyz; if (A.w == 3.) q += (at(lamps, i * 5 + 1).xyz + at(lamps, i * 5 + 2).xyz) / 3.; vec3 x = q - p; float k = dot(x, d), h = max(length(x - k * d), .15), a = atan(-k, h), b = atan(len - k, h), t = h * tan(mix(a, b, rnd())), pdf = h / ((b - a) * (h * h + t * t)); t = clamp(t + k, 0., len);
    x = p + d * t; vec3 l; float dd, sh; vec3 e = lamp(i, x, l, dd, sh); if (lum(e) <= 0.) continue; float z = dot(l, d); e *= sigma * (1. - hg * hg) / (4. * PI * pow(1. + hg * hg - 2. * hg * z, 1.5)) * exp(-sigma * (t + dd)); float u = lum(e), v = u / (pdf * w); sum += v; if (rnd() * sum < v) { best = u; f = e; L = l; D = dd; P = x; } }
    if (best <= 0. || ray(P, L, .02, D * .985 - .03, root, true)) return vec3(0.); return f * (sum / (4. * best));
}
`, PATH = `void path() {
    uvec2 q = uvec2(gl_FragCoord.xy); s = q.x * 1973u + q.y * 9277u + uint(n) * 26699u | 1u; rnd(); s ^= q.y * 2654435769u + q.x * 3812015801u + uint(n) * 1597334677u; rnd(); rays = 0.; vec3 sum = vec3(0.), k = vec3(1.);
    vec2 ms = vec2(textureSize(col, 0)), px = max(vec2(1.), size / vtan * tanv / ms), v = (gl_FragCoord.xy + (vec2(rnd(), rnd()) - .5) * px) / size * 2. - 1.; vec2 m = onmap(vF + vR * v.x * vtan.x + vU * v.y * vtan.y); ivec2 t = clamp(ivec2(m * ms), ivec2(0), ivec2(ms) - 1);
    vec2 w = ((vec2(t) + .5) / ms * 2. - 1.) * vec2(1, -1) * tanv; vec3 d = F + R * w.x + U * w.y; float len = length(d); d /= len; float z = texelFetch(dist, t, 0).r, len_ = z > 0. ? z * len : far; bool gone = z <= 0. || len_ > far; len = min(len_, far);
    // shop windows: a pane in front of what is behind it
    bool pane = false; vec3 p = eye;
    if (glass >= 0 && ray(eye, d, .05, len - .01, glass, false)) { vec3 g = normalize(cross(E1, E2)); float c = abs(dot(g, d)), f = .04 + .96 * pow(1. - c, 5.); f = min(1., 2. * f / (1. + f)); float pick = clamp(f * 3., .25, .9); if (rnd() < pick) { pane = true; k *= f / pick; len = T; p = eye + d * T; d = reflect(d, g); p += d * .01; } else k *= (1. - f) / (1. - pick); }
    vec3 d0 = pane ? normalize(p - eye) : d; sum += k * few(fog(eye, d0, len, m), 6.) + (pane ? vec3(0.) : k * glow / sigma * (1. - exp(-sigma * len))); k *= exp(-sigma * len); bool sharp = pane; float e = .01;
    if (!pane) {
        if (gone) { o = vec4(sum + k * sky(d), rays); return; }
        vec3 kd = texelFetch(col, t, 0).rgb, ks = texelFetch(gls, t, 0).rgb, N = texelFetch(nrm, t, 0).rgb * 2. - 1.003922, M = texelFetch(mat, t, 0).rgb; kd *= kd; ks *= ks; N = normalize(N * abs(N)); if (dot(N, d) > 0.) N = normalize(N - 1.02 * dot(N, d) * d); sum += k * dec(texelFetch(emit, t, 0).rgb); vec3 K = texture(thr, (vec2(t) + .5) / ms).rgb; K *= K; float thin = lum(K); if (thin > .004) { float a = thin / (thin + lum(kd) + lum(ks)); if (rnd() < a) { N = -N; kd = K / a; ks = vec3(0.); } else { kd /= 1. - a; ks /= 1. - a; } }      // an umbrella lets light through
        p = eye + d * len; e = .01 + .0022 * len; p += N * e; float r = clamp(M.r, .02, 1.), cr = clamp(M.b, .02, 1.), F1 = M.g * (.04 + .96 * pow(1. - max(-dot(N, d), 0.), 5.)); vec3 kc = min(vec3(F1), ks), kb = ks - kc;
        sum += k * few(direct(p, N, -d, kd, kb, r, 6, e), 30.);
        float a = lum(kd) + .01, b = lum(kb) * 1.5, c = lum(kc) * 1.5, u = rnd() * (a + b + c);
        if (u < a) { k *= kd * (a + b + c) / a; d = around(N); } else { bool top = u < a + c; vec3 h = facet(-d, N, top ? cr : r), l = reflect(d, h); k *= top ? kc * (a + b + c) / c : kb * (a + b + c) / b; if (dot(l, N) <= 0.) { o = vec4(sum, rays); return; } d = l; sharp = true; }
    }
    for (int i = 0; i < bounces; i++) {
        if (!ray(p, d, e, 400., root, false)) { sum += k * few(sky(d), 20.); break; }
        int h = hit; float l = T; vec3 N = normalize(cross(E1, E2)); if (dot(N, d) > 0.) N = -N; vec3 x = p + d * l; uvec3 Q = tri(h, 1).xyz; vec3 kd = vec3(uvec3(Q.y) >> uvec3(16u, 8u, 0u) & 255u) / 255., g = dec(vec3(uvec3(Q.z) >> uvec3(16u, 8u, 0u) & 255u) / 255.); kd *= kd; bool listed = Q.x >> 31 == 1u;
        if (i == 0) { vec3 y = x - eye; vec2 m = onmap(y); if (m.x > 0. && m.y > 0. && m.x < 1. && m.y < 1.) { ivec2 c = ivec2(m * ms); float z = texelFetch(dist, c, 0).r, f = dot(y, F); if (abs(z - f) < .04 + .012 * f) { vec3 a = texelFetch(col, c, 0).rgb, b = texelFetch(gls, c, 0).rgb; kd = min(a * a + b * b * .8, vec3(.92)); g = dec(texelFetch(emit, c, 0).rgb); } } }      // the standpoint's own pictures know it better
        vec3 k0 = k; k *= exp(-sigma * l); sum += k0 * glow / sigma * (1. - exp(-sigma * l)); if (sharp && i == 0) { vec2 m = onmap(vec3(d.xy, abs(d.z))); if (m.x > 0. && m.x < 1.) sum += k0 * few(fog(p, d, l, clamp(m, 0., 1.)), 4.); }
        if (sharp || !listed) sum += few(k * g, sharp ? 60. : 6.); p = x + N * (.004 + .0004 * l); e = .004; sum += few(k * direct(p, N, -d, kd, vec3(0.), 1., 3, e), 12.); k *= kd; sharp = false; float a = min(.95, max(k.r, max(k.g, k.b)) * 2.); if (i > 0) { if (rnd() > a) break; k /= a; } d = around(N);
    }
    o = vec4(sum, rays);
}
`;
export const MAIN = twin => `// One path in many millions breaks. Left in, that point stays broken and the glow spreads it into a black hole. Looked at as bits, because compilers take a plain comparison away.
void main() { path(); if (any(equal(floatBitsToUint(o.rgb) & 0x7f800000u, uvec3(0x7f800000u))) || lum(o.rgb) > 1e4) o.rgb = vec3(0.); ${twin ? 'o += texelFetch(old, ivec2(gl_FragCoord.xy), 0);' : ''} }`;
// What a game without ray tracing does: every lamp counted, the eight strongest with hard shadows, a flat glow for all the light that bounces, one ready-made picture for whatever shines, and haze that glows around those eight as if nothing stood in the way.
const GAME = COMMON + `
uniform int best[8]; uniform vec3 flat_, air;
void main() {
    uvec2 q = uvec2(gl_FragCoord.xy); s = q.x * 1973u + q.y * 9277u + uint(n) * 26699u | 1u; rnd(); rays = 0.; vec2 ms = vec2(textureSize(col, 0)), px = max(vec2(1.), size / vtan * tanv / ms), v = (gl_FragCoord.xy + (vec2(rnd(), rnd()) - .5) * px) / size * 2. - 1.; vec2 m = onmap(vF + vR * v.x * vtan.x + vU * v.y * vtan.y); ivec2 t = clamp(ivec2(m * ms), ivec2(0), ivec2(ms) - 1);
    vec2 w = ((vec2(t) + .5) / ms * 2. - 1.) * vec2(1, -1) * tanv; vec3 d = F + R * w.x + U * w.y; float l = length(d); d /= l; float z = texelFetch(dist, t, 0).r; bool gone = z <= 0. || z * l > far; l = gone ? far : z * l; vec3 c;
    if (gone) c = sky(d); else {
        vec3 kd = texelFetch(col, t, 0).rgb, ks = texelFetch(gls, t, 0).rgb, N = texelFetch(nrm, t, 0).rgb * 2. - 1.003922, M = texelFetch(mat, t, 0).rgb; kd *= kd; ks *= ks; N = normalize(N * abs(N)); if (dot(N, d) > 0.) N = -N; vec3 p = eye + d * l + N * (.02 + .003 * l); c = dec(texelFetch(emit, t, 0).rgb) + kd * flat_;
        for (int i = 0; i < own; i++) {
            vec4 A = at(lamps, i * 5), B = at(lamps, i * 5 + 1), K = at(lamps, i * 5 + 3), E = at(lamps, i * 5 + 4); vec3 y = A.xyz - p; float d2 = max(dot(y, y), .2), dd = sqrt(d2); y /= dd; float f = max(dot(N, y), 0.) / d2; if (f <= 0.) continue; float a = -dot(K.xyz, y); if (A.w == 2.) f *= B.x < -1. ? 1. : smoothstep(0., 1., (a - B.x) / B.y); else { if (a <= 0.) continue; f *= a; if (B.w > 0.) f *= max(0., (B.w - sqrt(max(0., 1. - a * a)) / a) * at(lamps, i * 5 + 2).w); } if (f * lum(E.rgb) < 1e-5) continue;
            for (int j = 0; j < 8; j++) if (best[j] == i && ray(p, y, .02, dd - .3, root, true)) f = 0.; c += E.rgb * kd * f / PI;
        }
        vec3 r = reflect(d, N); r.z = max(r.z, .01); float rough = min(M.r, M.g > .5 ? M.b : 1.); c += ks * dec(textureLod(probe, vec2(.5 + atan(-r.x, -r.y) / (2. * PI), acos(clamp(r.z, -1., 1.)) / PI), rough * 7.).rgb);
    }
    vec3 h = vec3(0.); for (int j = 0; j < 8; j++) { int i = best[j]; vec4 B = at(lamps, i * 5 + 1), E = at(lamps, i * 5 + 4); vec3 q = at(lamps, i * 5).xyz - eye; float k = dot(q, d), a = max(length(q - k * d), .8); h += E.rgb * (atan((l - k) / a) - atan(-k / a)) / a * .5; }
    c = mix(air, c, exp(-l * .0045)) + h * sigma / (4. * PI); o = vec4(c, 1.);
}`;
export const MIX = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D a, b, next; uniform float cut, na, nb, row; void main() { ivec2 p = ivec2(gl_FragCoord.xy); if (v.x < cut) { o = vec4(texelFetch(a, p, 0).rgb / max(na, 1.), 1.); return; } bool more = float(p.y) < row; float n = nb + (more ? 1. : 0.); o = vec4(n > 0. ? (more ? texelFetch(next, p, 0).rgb : texelFetch(b, p, 0).rgb) / n : texelFetch(a, p, 0).rgb / max(na, 1.) * .0, 1.); }`;
export const SHOW = photo => `#version 300 es
precision highp float; precision highp sampler3D; in vec2 v; out vec4 o; uniform sampler2D pic, near, wide; uniform sampler3D tone; ${photo ? 'uniform float gain; ' : ''}void main() { vec2 q = vec2(v.x, 1. - v.y); vec3 c = texture(pic, q).rgb + texture(near, q).rgb * .045 + texture(wide, q).rgb * .010; vec2 e = v - .5; c *= ${photo ? 'gain * (1. - dot(e, e) * .8)' : '1. - dot(e, e) * .8'}; vec3 x = clamp(log(1. + max(c, 0.) * 80.) / 6.867974, 0., 1.); x = texture(tone, x * (16. / 17.) + .5 / 17.).rgb; float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; o = vec4(x + g / 255., 1.); }`;
const COUNT = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o; uniform sampler2D b, next; uniform vec2 size; uniform float row; void main() { float s = 0.; vec2 c = floor(gl_FragCoord.xy); for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) { ivec2 p = ivec2((c * 8. + vec2(x, y) + .5) / 256. * size); s += float(p.y) < row ? texelFetch(next, p, 0).a : texelFetch(b, p, 0).a; } o = vec4(s / 64., 0., 0., 1.); }`;

export class Tracer extends Eye {
    constructor(canvas) {
        super(); const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }); this.canvas = canvas; if (!gl) throw new Error('no WebGL2'); this.twin = !gl.getExtension('EXT_float_blend'); /* iPhones */ if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This graphics chip cannot add up light.'); if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) throw new Error('This graphics chip is too small.');
        gl.bindVertexArray(gl.createVertexArray()); this.kind = 'webgl'; this.step = 1;
    }
    /** data: from worker.js; pics: decoded pictures by name; depth: the packed distances; tone: the film curve */
    fill(view, data, pics, depth, tone) {
        const { gl } = this; this.see(view, data); this.t = {}; const big = (a, ...f) => { const t = texture(gl, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, f[0], 2048, a.length / 8192, 0, ...f.slice(1), a); return t; };
        for (const k of ['nodes', 'tris']) this.t[k] = big(data[k], gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT); for (const k of ['lamps', 'grid', 'haze']) this.t[k] = big(data[k], gl.RGBA32F, gl.RGBA, gl.FLOAT); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        for (const k in pics) { const soft = k === 'env' || k === 'probe', t = this.t[k] = texture(gl, soft ? gl.LINEAR : gl.NEAREST); if (soft) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, pics[k]); if (k === 'probe') { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } }
        const t = this.t.dist = texture(gl, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, ...view.size, 0, gl.RED, gl.FLOAT, distances(depth, view.size));
        this.tone = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, this.tone); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, 17, 17, 17, 0, gl.RGB, gl.UNSIGNED_BYTE, tone);
        this.p = { trace: program(gl, QUAD, TRACE(this.twin)), game: program(gl, QUAD, GAME), mix: program(gl, QUAD, MIX), down: program(gl, QUAD, DOWN), up: program(gl, QUAD, UP), show: program(gl, SCREEN, SHOW()), count: program(gl, QUAD, COUNT) };
        this.best = this.strongest();
    }
    /** Compiling goes on in the driver; true when it is done, so that the page never stands still for it. */
    ready() { const { gl } = this, x = gl.getExtension('KHR_parallel_shader_compile'); if (x && Object.values(this.p).some(p => !gl.getProgramParameter(p.p, x.COMPLETION_STATUS_KHR))) return false; if (!this.checked) { Object.values(this.p).forEach(p => p.check()); this.checked = true; } return true; }
    size(w, h) {
        const { gl } = this; if (w === this.w && h === this.h) return; Object.assign(this, { w, h }); [...this.T ?? [], ...this.next ? [this.next] : []].forEach(q => { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); }); const make = (f, w, h, linear) => { const t = texture(gl, linear ? gl.LINEAR : gl.NEAREST), b = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f: b, w, h }; };
        this.next = this.twin ? make(gl.RGBA32F, w, h) : null; this.T = [make(this.twin ? gl.RGBA16F : gl.RGBA32F, w, h), make(gl.RGBA32F, w, h), make(gl.R11F_G11F_B10F, w, h, true), ...Array.from({ length: 6 }, (_, i) => make(gl.R11F_G11F_B10F, Math.max(4, w >> i + 1), Math.max(4, h >> i + 1), true)), make(gl.RGBA32F, 32, 32)]; this.reset();
    }
    reset() { const { gl } = this; this.n = this.g = 0; this.row = 0; if (!this.T) return; gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); for (const q of this.T.slice(0, 2)) { gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.clear(gl.COLOR_BUFFER_BIT); } this.fresh = true; }
    use(p, u) { const { gl } = this; let unit = 0; gl.useProgram(p.p); for (const [k, v] of Object.entries(u)) { const l = p.u[k]; if (l === undefined) continue; if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v === this.tone ? gl.TEXTURE_3D : gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); } else if (v instanceof Int32Array) v.length === 3 ? gl.uniform3iv(l, v) : v.length === 1 ? gl.uniform1i(l, v[0]) : gl.uniform1iv(l, v); else if (typeof v === 'number') gl.uniform1f(l, v); else gl[`uniform${v.length}fv`](l, v); } }
    all(bounces) { return { ...this.t, ...super.all(bounces) }; }
    /** Trace this many rows more (a picture's worth of them is one sample for every pixel). */
    add(rows, bounces = 3) {
        const { gl } = this; let left = rows; if (this.n === 0 && this.row === 0) this.u = this.all(bounces); if (!this.twin) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } gl.enable(gl.SCISSOR_TEST); gl.viewport(0, 0, this.w, this.h);
        while (left > 0) { const k = Math.min(left, this.h - this.row); gl.bindFramebuffer(gl.FRAMEBUFFER, (this.next ?? this.T[1]).f); this.use(this.p.trace, { ...this.u, n: new Int32Array([this.n]), ...(this.twin ? { old: this.T[1].t } : {}) }); gl.scissor(0, this.row, this.w, k); gl.drawArrays(gl.TRIANGLES, 0, 3); this.row += k; left -= k; if (this.row >= this.h) { this.row = 0; this.n++; if (this.twin) [this.T[1], this.next] = [this.next, this.T[1]]; } }
        gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    }
    /** One more smoothing pass of the ordinary picture. */
    game() { const { gl } = this; if (this.g >= 16) return; const u = this.all(0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, this.T[0].f); gl.viewport(0, 0, this.w, this.h); this.use(this.p.game, { ...u, n: new Int32Array([this.g]), best: this.best, flat_: [.018, .015, .021], air: [.34, .175, .162] }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); this.g++; }
    show(cut) {
        const { gl, p, T } = this, to = q => { gl.bindFramebuffer(gl.FRAMEBUFFER, q ? q.f : null); gl.viewport(0, 0, q ? q.w : this.canvas.width, q ? q.h : this.canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); }, C = T.slice(3, 9);
        this.use(p.mix, { a: T[0].t, b: T[1].t, next: (this.next ?? T[1]).t, cut, na: this.g, nb: this.n, row: this.row }); to(T[2]); let s = T[2]; C.forEach((c, i) => { this.use(p.down, { tex: s.t, px: [1 / s.w, 1 / s.h], first: i ? 0 : 1 }); to(c); s = c; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 4; i >= 1; i--) { const a = C[i + 1]; this.use(p.up, { tex: a.t, px: [1 / a.w, 1 / a.h], gain: .9 }); to(C[i]); } gl.disable(gl.BLEND);
        this.use(p.show, { pic: T[2].t, near: C[1].t, wide: C[4].t, tone: this.tone }); to(null);
    }
    /** Rays so far, a pixel on average. Asks now, answers when the card has got there. */
    count() {
        const { gl } = this; if (gl.isContextLost()) { this.ask = null; return { rays: 0 }; } if (this.ask) { const s = gl.clientWaitSync(this.ask.s, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return null; const a = new Float32Array(32 * 32 * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.ask.b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(this.ask.b); gl.deleteSync(this.ask.s); const at = this.ask.at, id = this.ask.id; this.ask = null; let r = 0; for (let i = 0; i < a.length; i += 4) r += a[i]; return { rays: r / 1024 * this.w * this.h, at, id }; }
        this.use(this.p.count, { b: this.T[1].t, next: (this.next ?? this.T[1]).t, row: this.row, size: [this.w, this.h] }); gl.bindFramebuffer(gl.FRAMEBUFFER, this.T[9].f); gl.viewport(0, 0, 32, 32); gl.drawArrays(gl.TRIANGLES, 0, 3); const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, 32 * 32 * 16, gl.STREAM_READ); gl.readPixels(0, 0, 32, 32, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.ask = { b, s: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), at: performance.now(), id: this.id }; gl.flush(); return null;
    }
    /** A mark behind all the work sent so far, and whether the chip has come past it. late: do not wait for it any longer. */
    mark() { const { gl } = this, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return f; }
    done(f, late) { const { gl } = this; if (!f) return true; /* the chip is gone */ if (!late && gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED) return false; gl.deleteSync(f); return true; }
    lost() { return this.gl.isContextLost() && 'The graphics chip gave up.'; }
    free() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
