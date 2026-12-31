// A light layer, stored as log(1 + 80x) / log(1 + 960), added to the frame. `box` is where it lands in the picture, `src` where it sits in its file.
export const LAYER_V = `#version 300 es
precision highp float; uniform vec4 box, src; out vec2 v, q;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = mix(box.xy, box.zw, c); v = mix(src.xy, src.zw, c); gl_Position = vec4(q * 2. - 1., 0., 1.); }`;
export const LAYER_F = `#version 300 es
precision highp float; in vec2 v, q; out vec4 o; uniform sampler2D tex; uniform float gain; uniform vec4 hole;
void main() {
    if (q.x > hole.x && q.x < hole.z && q.y > hole.y && q.y < hole.w) discard;      // the sharp crop goes here
    o = vec4((exp(texture(tex, v).rgb * 6.867974) - 1.) / 80. * gain, 1.);
}`;
export const DOWN = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D tex; uniform vec2 px; uniform float first;
vec3 s(float x, float y) { vec3 c = texture(tex, v + px * vec2(x, y)).rgb; if (first > 0.) { if (any(isnan(c)) || any(isinf(c))) return vec3(0.); /* one broken point, and the glow would black out half the screen */ return c / (1. + .25 * max(c.r, max(c.g, c.b))); } return c; }
void main() { o = vec4(s(0., 0.) * .25 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125 + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * .0625, 1.); }`;
export const UP = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D tex; uniform vec2 px; uniform float gain;
void main() { vec3 c = texture(tex, v).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(tex, v + px * d).rgb * 1.5 + texture(tex, v + px * 1.7 * (i < 2 ? vec2(d.x, 0.) : vec2(0., d.x))).rgb * 1.5; } o = vec4(c / 16. * gain, 1.); }`;
// Rain on water: needs the uniforms t, rain and rip.
export const WAVES = `float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
// rings from falling drops: one drop per cell and period, always inside its cell
vec2 drops(vec2 p, float cell, float rate, float seed) {
    vec2 i = floor(p / cell); vec3 h = h3(i + seed); float T = t * rate + h.z, k = floor(T), a = T - k; h = h3(i + seed + k * 17.); vec2 d = p - (i + .5 + (h.xy - .5) * .3) * cell; float r = length(d) + 1e-4, c = a * cell * .36;
    float x = (r - c) / (.012 + .02 * a); return d / r * sin(x * 2.6) * exp(-x * x * .5) * (1. - a) * (1. - a) * smoothstep(0., .04, a) * step(h.z, rain);
}
vec2 slope(vec2 p, float d) {       // slope of the water at a road point, d metres away
    float near = exp(-d * .30); vec2 s = vec2(0.);
    if (near > .02) { s += (drops(p, .34, 1.1, 1.) + drops(p + .17, .47, .9, 7.) + drops(p + .31, .27, 1.4, 13.)) * .030 * near; }
    s += (vec2(noise(p * 3.1 + t * .35), noise(p * 3.1 + 9. - t * .3)) - .5) * .005 + (vec2(noise(p * 11. + t * .9), noise(p * 11. + 5. - t)) - .5) * .004 * exp(-d * .12);
    for (int i = 0; i < 10; i++) {
        float a = t - rip[i].z; if (a < 0. || a > 4. || rip[i].w <= 0.) continue;
        vec2 q = p - rip[i].xy; float r = length(q) + 1e-3, x = (r - .42 * a) / (.05 + .10 * a); s += q / r * sin(x * 3.4) * exp(-x * x * .6) * rip[i].w * exp(-a * 1.1) / (1. + r * 2.2) * .13;
    }
    return s;
}
`;
// Everything that moves. `v` is the screen, `map` takes it to the picture (which is a little wider than the screen).
export const FRAME = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 v; out vec4 o;
uniform sampler2D scene, glow, wide, aux; uniform sampler3D tone;
uniform vec4 map; uniform vec2 size; uniform float t, near, wet, rain, grain, fade, veil; uniform vec3 cam, F, R, U; uniform vec2 tanv, sway; uniform vec4 rip[10];
${WAVES}vec3 ray(vec2 p) { return normalize(F + R * (p.x * 2. - 1.) * tanv.x + U * (1. - p.y * 2.) * tanv.y); }
vec2 unray(vec3 d) { float z = max(dot(d, F), 1e-3); return vec2(dot(d, R) / z / tanv.x * .5 + .5, .5 - dot(d, U) / z / tanv.y * .5); }
// where drops hit the asphalt: a short bright fleck, squeezed flat by the low view
float splash(vec2 p, float water, float up) {      // up: how high the ground is there
    vec3 d = ray(p); float k = (cam.z - up) / max(-d.z, 1e-4); if (k > 16.) return 0.; vec2 w = cam.xy + d.xy * k; float s = 0.;
    for (int j = 0; j < 2; j++) { float c = j == 0 ? .23 : .31, S = float(j) * 19. + 3.; vec2 i = floor(w / c); vec3 h = h3(i + S); float T = t * 1.7 + h.z * 7., n = floor(T), a = T - n; h = h3(i + S + n * 13.); vec2 q = w - (i + .2 + h.xy * .6) * c; float r = length(q), R = .006 + a * .05; s += step(h.z, rain * .7) * exp(-a * 16.) * smoothstep(.007 + .004 * k * .3, 0., abs(r - R)); }
    return s * (1. - water) * smoothstep(16., 5., k);
}
float streaks(vec2 p, float D, float seed) {      // rain at D metres; p in picture heights
    float f = .5 / tanv.y, len = .20 * f / D, w = .030 * f / D * 6.; p.x += p.y * .045; float c = floor(p.x / w), h = h1(vec2(c, seed)); float y = p.y / (len * 7.) - t * 8.5 / D * f / (len * 7.) - h * 31., k = floor(y); vec3 q = h3(vec2(c, k + seed));
    if (q.z > rain) return 0.; float x = abs(p.x / w - c - .2 - .6 * q.x) * w, a = max(.0011 * f / D, .55 / size.y); float s = (fract(y) - q.y * .8) * 7.;
    return smoothstep(a, a * .2, x) * smoothstep(0., .5, s) * smoothstep(1.1, .7, s) * min(1., .0011 * f / D / a * 1.6);
}
// Nearness with clean outlines: where four neighbours disagree it is one side or the other, never something in between.
float at(vec2 p) {
    ivec2 S = textureSize(aux, 0); vec2 q = clamp(p, 0., 1.) * vec2(S) - .5, f = fract(q); ivec2 i = ivec2(floor(q)), m = S - 1;
#define T(X, Y) texelFetch(aux, clamp(i + ivec2(X, Y), ivec2(0), m), 0).g
    vec4 c = vec4(T(0, 0), T(1, 0), T(0, 1), T(1, 1)); float a = min(min(c.x, c.y), min(c.z, c.w)), b = max(max(c.x, c.y), max(c.z, c.w)), z = mix(mix(c.x, c.y, f.x), mix(c.z, c.w, f.x), f.y);
    if (b - a > .02) z = z < (a + b) * .5 ? a : b; return 1. / max(exp2((z - .2) * 10.), near);
}
// The picture seen from a step aside: go from near to far and take the first thing that lands on this pixel. What was hidden behind someone is filled from right beside their outline.
vec2 aside(vec2 p) {
    vec2 s = sway / tanv * .5; float n = min(ceil(length(s / map.xy * size) / near / 4.), 10.); if (n < 1.) return p; float e = 1. / near / n, g = -1.;
    for (float i = n; i >= 0.; i--) { float d = e * i, z = at(p + s * d); if (z >= d - e * .5 && z <= d + e * 1.5) { float y = at(p + s * z); return p + s * (abs(y - z) < e * .5 ? y : z); } if (z < d) g = d; }
    if (g < 0.) return p; float a = g, b = max(g - e, 0.); for (int i = 0; i < 4; i++) { float m = (a + b) * .5; if (at(p + s * m) < m) a = m; else b = m; } return p + s * a;
}
void main() {
    vec2 p0 = v * map.xy + map.zw, p = aside(p0); vec4 A = texture(aux, p); float dry = A.b, road = veil > 0. ? 0. : max(A.r, .10 * dry), Z = exp2((A.g - .2) * 10.);
    vec2 g = p;
#ifndef SOFT
    if (road > .01) {
        vec3 d = ray(p); float k = cam.z / max(-d.z, 1e-4); vec2 w = cam.xy + d.xy * k; vec2 s = slope(w, k) * wet;
        // beyond a few metres single waves are smaller than a pixel: what is left is a restless vertical smear
        float far = smoothstep(2., 14., k); s.y += (noise(vec2(p.x * 260., p.y * 900. - t * 1.6)) - .5) * .0025 * far * wet;
        vec3 n = normalize(vec3(-s, 1.)), r = reflect(d, n); r.z = max(r.z, 2e-3); g = mix(p, unray(vec3(r.xy, -r.z)), road); g = clamp(g, vec2(.002), vec2(.998));
    }
#endif
    vec3 c = texture(scene, g).rgb;
#ifndef SOFT
    if (texture(aux, g).b < .5 * dry) c = texture(scene, p).rgb;
    if (dry > .5 && rain > 0.) c += splash(p, veil > 0. ? A.a : A.r, veil > 0. && dry < .9 ? .15 : 0.) * (texture(wide, p).rgb * .9 + .004);
#endif
    vec3 b = texture(glow, p).rgb, W = texture(wide, p).rgb;
    c += b * .045 + W * .010;
    float mist = noise(vec2(p.x * 3. - t * .05, p.y * 6. + t * .02)) * noise(vec2(p.x * 7. + t * .07, p.y * 11.)); c += W * mist * (veil > 0. ? A.r : smoothstep(8., 60., Z) * (1. - dry)) * .11;
#ifndef SOFT
    if (rain > 0.) { vec2 q = vec2(p0.x * tanv.x / tanv.y, p0.y); vec3 L = W * .55 + b * .35 + .0015; c += L * (streaks(q, 1.6, 3.) * .5 + streaks(q, 3.2, 5.) * .8 + streaks(q, 6., 9.) + (streaks(q, 11., 11.) + streaks(q, 11., 23.)) * .8); }
#endif
    vec2 e = v - .5; c *= 1. - dot(e, e) * .8;
    vec3 x = clamp(log(1. + max(c, 0.) * 80.) / 6.867974, 0., 1.); x = texture(tone, x * (16. / 17.) + .5 / 17.).rgb;
    if (map.y + map.w > 1.) x *= smoothstep(1., .93, p0.y);
#ifdef SOFT
    o = vec4(x, 1.);
#else
    float n = h1(gl_FragCoord.xy + fract(t * 7.13) * 911.) + h1(gl_FragCoord.xy + fract(t * 5.31) * 577. + 31.) - 1.;
    o = vec4((x + n * (.0035 + grain * sqrt(x) * (1. - x * .5))) * fade, 1.);
#endif
}`;

const DECODE = `vec3 dec(vec3 x) { return (exp(x * 6.867974) - 1.) / 80.; }
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
`;
// A room: its own light, plus the light of a plain white screen (rendered apart) times whatever the screen shows now. Paper is lit by the room instead.
export const ROOM = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D base, live, s0, s1, s2, s3; uniform mat3 h0, h1, h2, h3; uniform vec4 kind; uniform float gain, spill, part;
${DECODE}void main() {
    vec3 b = dec(texture(base, v).rgb), l = dec(texture(live, v).rgb) * gain, tint = vec3(0.); float sum = 1e-5, hit = 0.; vec3 on = vec3(0.), ink = vec3(1.);
#define SURFACE(S, M, K) if (K > 0.) { vec3 q = M * vec3(v, 1.); vec2 u = q.xy / q.z, c = clamp(u, 0., 1.), dx = dFdx(u) * part, dy = dFdy(u) * part; float d = distance(u, c); \\
        if (d == 0.) { vec3 x = lin(textureGrad(S, u, dx, dy).rgb); if (K > 1.5) { b *= x; ink = x; } else { hit = 1.; on = l * x; } } \\
        else if (K < 1.5) { float w = 1. / (.03 + d * d); tint += lin(textureLod(S, mix(c, vec2(.5), .25), 6.5).rgb) * w; sum += w; } }
    SURFACE(s0, h0, kind.x) SURFACE(s1, h1, kind.y) SURFACE(s2, h2, kind.z) SURFACE(s3, h3, kind.w)
    o = vec4(b + (hit > 0. ? on : l * tint / sum * spill * ink), 1.);
}`;
// A room on a device that cannot keep up. SOFT is the last pass of any other room, without rain, road and grain, drawn small. WORDS draws what is there to be read into it, at the screen's own size, straight from its canvas and only where it lies, so that it loses nothing (1.1: at full size it goes through one more picture on its way, which is a little softer). GRAIN brings that to the screen; most frames are nothing else.
export const SOFT = FRAME.replace('precision', '#define SOFT\nprecision');
export const GRAIN = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D page; uniform float t, grain, fade;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() { vec3 x = texture(page, v).rgb; float n = h1(gl_FragCoord.xy + fract(t * 7.13) * 911.) + h1(gl_FragCoord.xy + fract(t * 5.31) * 577. + 31.) - 1.; o = vec4((x + n * (.0035 + grain * sqrt(x) * (1. - x * .5))) * fade, 1.); }`;
export const WORDS_V = `#version 300 es
precision highp float; out vec2 v; out vec4 q, q0, q1, q2, q3; uniform vec4 box[2]; uniform mat3 h, h0, h1, h2, h3; uniform vec3 z;
void main() { int i = gl_VertexID ^ (gl_VertexID >> 1); v = (i & 1) == 0 ? box[i >> 1].xy : box[i >> 1].zw; gl_Position = vec4(v * 2. - 1., 0., 1.); vec3 p = vec3(v, 1.); q = vec4(h * p, dot(z, p)); q0.xyz = h0 * p; q1.xyz = h1 * p; q2.xyz = h2 * p; q3.xyz = h3 * p; }`;
export const WORDS = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 v; in vec4 q, q0, q1, q2, q3; out vec4 o; uniform sampler2D soft, own, base, live, glow, wide, s0, s1, s2, s3; uniform sampler3D tone; uniform vec4 map, kind; uniform vec2 aside; uniform float gain, spill, paper, k;
${DECODE}void main() {
    vec2 u = q.xy / q.z, dx = dFdx(u), dy = dFdy(u), m = min(u, 1. - u) / (abs(dx) + abs(dy)), p0 = v * map.xy + map.zw, p = p0 + aside * q.w, e = v - .5;
    vec3 i = lin(textureGrad(own, u, dx * 1.1, dy * 1.1).rgb), l = dec(texture(live, p).rgb) * gain, c = dec(texture(base, p).rgb);
    if (paper > 0.) {      // lit by the screens around it, as in ROOM
        vec3 tint = vec3(0.); float sum = 1e-5;
#define SCREEN(Q, S, K) if (K > 0. && K < 1.5) { vec2 u = Q.xy / Q.z, c = clamp(u, 0., 1.); float d = distance(u, c), w = 1. / (.03 + d * d); tint += lin(textureLod(S, mix(c, vec2(.5), .25), 6.5).rgb) * w; sum += w; }
        SCREEN(q0, s0, kind.x) SCREEN(q1, s1, kind.y) SCREEN(q2, s2, kind.z) SCREEN(q3, s3, kind.w) c = (c + l * tint / sum * spill) * i;
    } else c += l * i;
    c = (c + texture(glow, p).rgb * .045 + texture(wide, p).rgb * .010) * (1. - dot(e, e) * .8); c = texture(tone, clamp(log(1. + max(c, 0.) * 80.) / 6.867974, 0., 1.) * (16. / 17.) + .5 / 17.).rgb;
    if (map.y + map.w > 1.) c *= smoothstep(1., .93, p0.y); o = vec4(mix(texture(soft, v).rgb, c, clamp(min(m.x, m.y) * k, 0., 1.)), 1.);      // its edge goes over into the surroundings
}`;
