// The film's koi, alive over the far end of the street once every open shop is lit: its own mesh, swimming and light (scene/koi.py), drawn here and not played back.
import { program, texture, QUAD, SCREEN } from './gl.js';
const LIB = `
const float TAU = 6.2831853; uniform float t, amp, bend, bendv, glitch, intensity, gain;
float h1(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`;
// A rest point -> where it swims: a wave that travels to the tail, fins that lag and ripple, a bent spine, and now and then a slab that slips.
const SWIM = `
vec3 swim(vec3 P, float flex, vec3 fdir, float fph, float T, out vec4 turn) {
    float w = T * .34 * TAU, fl = pow(max(flex, 0.), 1.4); P += fdir * fl * (sin(fph - w * 1.6) + .32 * sin(fph * 2.3 - w * 2.7));
    float s = 32. - P.y, k = TAU / 64., e = max(s / 50., 0.), A = (.42 + pow(e, 2.1) * 4.6) * amp, dA = pow(e, 1.1) * .1932 * amp, ph = s * k - w - flex * .75, X = A * sin(ph), dX = dA * sin(ph) + A * k * cos(ph), q = inversesqrt(1. + dX * dX);
    float x = X + P.x * q, y = P.y + P.x * dX * q, sl = floor(P.z * .8), ts = floor(T * 11.), on = step(.86, h1(vec3(sl, ts, 3.7))) * step(.62, h1(vec3(floor(T * 1.7), 1.3, 9.1))) * glitch, g = on * (h1(vec3(sl, ts, 8.1)) - .5) * 3.2; x += g * .5; y += g;
    float K = bend / 70. + 1e-5, a = K * y, h = sin(a * .5), kv = bendv / 70.; turn = vec4(q, dX * q, cos(a), sin(a));
    return vec3(2. * h * h / K + x * cos(a), sin(a) / K - x * sin(a) - kv * y * P.z, P.z + kv * .5 * y * y);
}`;
const BODY_V = `#version 300 es
precision highp float; layout(location = 0) in vec3 pos; layout(location = 1) in vec3 nor; layout(location = 2) in vec3 fdir; layout(location = 3) in vec2 fin; layout(location = 4) in vec3 puv; layout(location = 5) in vec3 mark; layout(location = 6) in float kind;
uniform mat4 vp; uniform mat3 turnM; uniform vec3 at; uniform float scale; out vec3 R, W, N, U; out vec4 H; flat out int K; ${LIB}${SWIM}
void main() {
    R = pos / 400.; U = puv / 1000.; H = vec4(mark / 32000., fin.x / 32000.); K = int(kind + .5); vec4 r; vec3 P = swim(R, K == 1 ? 0. : H.w, fdir / 8000., fin.y / 1000., t, r), n = nor / 32000.;
    n.xy = n.x * vec2(r.x, r.y) + n.y * vec2(-r.y, r.x); n.xy = n.x * vec2(r.z, -r.w) + n.y * vec2(r.w, r.z); N = turnM * n; W = at + turnM * P * scale; gl_Position = vp * vec4(W, 1.);
}`;
// how far away things are: 2 / g metres in the walk, a finer scale in the still street
const REACH = `uniform float fine; float reach(float g) { return fine > 0. ? exp2((g - .2) * 10.) : g > .004 ? 2. / g : 1e4; }`, VEIL = `uniform sampler2D veil; uniform vec2 size; ${REACH} bool behind(float z) { return z > reach(textureLod(veil, gl_FragCoord.xy / size, 0.).g) * 1.04 + .3; }`;
const BODY_F = `#version 300 es
precision highp float; in vec3 R, W, N, U; in vec4 H; flat in int K; out vec4 o; uniform vec3 eye; uniform float scale, only; ${LIB} ${VEIL}
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); vec2 e = vec2(0., 1.);
    return mix(mix(mix(h1(i), h1(i + e.yxx), f.x), mix(h1(i + e.xyx), h1(i + e.yyx), f.x), f.y), mix(mix(h1(i + e.xxy), h1(i + e.yxy), f.x), mix(h1(i + e.xyy), h1(i + e.yyy), f.x), f.y), f.z); }
float fb(vec3 p) { return vn(p) * .55 + vn(p * 2.1 + 7.) * .28 + vn(p * 4.3 + 3.) * .17; }
float L(float x, float a, float b, float c, float d) { return mix(c, d, clamp((x - a) / (b - a), 0., 1.)); }
float S(float x, float a, float b, float c, float d) { float k = clamp((x - a) / (b - a), 0., 1.); return mix(c, d, k * k * (3. - 2. * k)); }
const vec3 CYAN = vec3(.16, .66, 1.), VERM = vec3(1., .085, .012);
void main() {
    float dist = 1. / gl_FragCoord.w; if (behind(dist)) discard; bool fin = K == 2; vec3 n = fin ? cross(dFdx(W), dFdy(W)) : N, v = normalize(eye - W); float len = dot(n, n); n = len > 1e-20 ? n / sqrt(len) : v; /* a fin seen exactly from its edge faces nowhere */
    float nv = dot(n, v), back = !fin && (K == 1 ? nv > 0. : nv < 0.) ? 1. : 0. /* the scales' faces point inwards */; if (nv < 0.) n = -n; float face = 1. - pow(min(abs(nv), 1.), .7) /* above 1 by a hair, the powers of this below would be no number, and the glow spreads that over half the screen */, z = W.z / scale, key = pow(L(dot(n, normalize(vec3(.25, .3, .92) * .75 + v)) /* the film looks at it from its own height, we from below */, -.55, 1., 0., 1.), 1.6), s = 32. - R.y, hi = H.x, seed = H.y;
    float px = fwidth(z), scan = (.88 + .12 * sin(z * TAU / .42 + 5. * t) * smoothstep(.2, .1, px) + .35 * pow(.5 + .5 * sin(z * TAU / 19. - 1.9 * t), 10.)) * L(h1(vec3(floor(t * 24.), 5.5, 1.)), 0., 1., .94, 1.03), fade = K > 1 ? 1. : S(s - 2.2 * (1. - R.z * R.z / 8.) + (K == 1 ? (seed - .5) * 2.4 : 0.), 47., 52.2, 1., 0.); if (K == 1) fade *= H.w * mix(S(U.y, .15, .75, 0., 1.), 1., S(H.w, .75, 1., 0., 1.)); if (fade < .004 || back > .5 && s > 47.4) discard;      // the body thins out over the rays of the tail, scale by scale, and the first scales come out of the head's skin
    float shim = L(fb(R * vec3(.16, .07, .16) + vec3(t * .2, 0., t * .13)), .36, .66, .45, 1.45) + 1.1 * pow(.5 + .5 * sin(s * TAU / 41. - 2.3 * t), 12.), st; vec3 col, tr;
    if (K == 0) {      // skin: plates of light on the head, an ember under the scales
        float head = U.x, crease = U.y, ridge = U.z, d = 9., cid = 0.; vec3 q = R * 4.6, i = floor(q - .5); for (int a = 0; a < 8; a++) { vec3 c = i + vec3(a & 1, a >> 1 & 1, a >> 2), h = h3(c); float l = length(c + h - q); if (l < d) { d = l; cid = h.x; } }
        float iso = pow(.5 + .5 * sin(s * TAU / .62), 9.), mott = L(fb(R * .5), .3, .7, .74, 1.14), cell = S(d, .15, .62, 1.28, .62) * L(cid, 0., 1., .75, 1.2) + iso * .22;
        vec3 base = mix(mix(vec3(1., .50, .24), vec3(1., .80, .58), L(key * mott, .15, .85, 0., 1.)), mix(VERM, vec3(1., .13, .02), cid), hi); base = mix(base, vec3(.03, .22, .80), L(key, .04, .42, .65, 0.));
        float body = (.10 + pow(key, 2.6) * 1.15) * cell * mott * (1. - crease * .95) * (.08 + head * .56), rim = pow(face, 2.6) * (.55 + cell * .5) * .5, rdg = ridge * (.25 + key);
        col = mix(mix(base, CYAN, rim / (rim + body + .05)), vec3(1., .8, .55), rdg * .6); st = (body + rim + rdg * .8) * (1. - back * .72) * (2.9 - hi * 1.1); tr = mix(vec3(.24, .27, .34), vec3(.13, .15, .21), head);
    } else if (K == 1) {      // every scale is a small lamp with a bright free edge
        float u = U.x, w = U.y, dv = max((w - .5) * 2., 0.), r = length(vec2(u, dv)), edge = S(r, .72, .93, 0., 1.) * S(w, .35, .7, 0., 1.), ang = atan(u, w + .15), fill = L(w, .35, .95, .05, .62) * (.75 + .25 * sin(ang * 34.)) * (.85 + .15 * sin(r * 26.));
        float lum = fill + edge * 1.25 + U.z * S(length(vec2(u, (w - .72) * 1.6)), .1, .2, 1.6, 0.); lum *= L(seed, 0., 1., .55, 1.25) * shim * (.17 + key); lum *= (1. - .85 * step(.985, h1(vec3(floor(t * 8.), seed * 997., 0.)))) * (1. - .9 * H.z);
        lum += (step(.965, fract(seed * 37.7)) * .8 + S(sin(t * 1.9 + seed * 911.), .9, 1., 0., 1.) * .9) * (edge + .25) * (.25 + key);
        vec3 warm = mix(mix(vec3(1., .50, .17), vec3(1., .82, .58), edge), mix(vec3(1., .05, .006), vec3(1., .17, .03), edge), hi); warm = mix(warm, vec3(.05, .28, .82), L(key, .03, .42, .62, 0.));
        float rim = pow(face, 2.4) * (.25 + edge * 1.3); col = mix(warm, CYAN, rim / (rim + lum + .05)); st = (lum + rim) * (1. - back * .75) * 3.4; tr = mix(vec3(.28, .31, .38), vec3(.22, .25, .32), edge);
    } else if (fin) {      // branching rays, a thin skin between them, a frayed bright hem
        float p = U.x, r = H.w, l = U.z, d0 = abs(fract(p) - .5), d1 = abs(d0 - S(r, .22, .75, 0., .25)), d2 = abs(d1 - S(r, .55, 1., 0., .125)), wd = L(r, 0., 1., .17, .028), soft = fwidth(p) / wd, ray = S(d2 / wd, .35 - soft * .5, 1. + soft, 1., 0.) / (1. + soft * .6) * (.78 + .22 * sin(r * l * 9.));
        float hem = .86 + fb(vec3(p * 1.7, r * 2., l)) * .17 - d2 * .45, mem = L(r, hem - .012, hem, 1., 0.), lip = S(r, hem - .05, hem, 0., 1.) * mem, vein = L(fb(vec3(p * 2., r * l * .35, t * .15)), .35, .7, .35, 1.5), glow = (.35 + pow(face, 3.) * .8) * vein, pulse = pow(.5 + .5 * sin(r * 7. - t * 2.4), 6.);
        st = (ray * S(r, .86, 1., 1., 0.) * (L(r, 0., 1., .85, .55) + pulse * .7) + mem * glow * L(r, 0., 1., .30, .17) + lip * .55) * 2.6; float c = r + (vein - .8) * .12;
        col = c < .22 ? mix(vec3(1., .5, .16), vec3(1., .3, .08), max(c, 0.) / .22) : c < .5 ? mix(vec3(1., .3, .08), vec3(.74, .34, .42), (c - .22) / .28) : c < .74 ? mix(vec3(.74, .34, .42), vec3(.2, .5, .95), (c - .5) / .24) : mix(vec3(.2, .5, .95), vec3(.22, .85, 1.), min((c - .74) / .26, 1.));
        col = mix(col, VERM, hi * L(r, .15, .62, 1., 0.)); tr = mix(vec3(1.), mix(vec3(.74, .77, .84), vec3(.45, .48, .55), ray), mem);
    } else {      // dark pupil, gilded iris, wet highlight
        float a = U.x, iris = S(a, .47, .53, 0., 1.) * S(a, .70, .90, 1., .05), ring = S(abs(a - .53), 0., .035, 1.1, 0.), hl = S(dot(n, normalize(vec3(0., .35, .9))), .93, .97, 0., 2.2);
        st = (iris * L(vn(vec3(U.y * 9., a * 1.4, 0.) * 3.), .3, .7, .45, 1.25) * .42 + ring + hl) * 1.6; col = mix(vec3(1., .55, .16), vec3(.8, .95, 1.), min(hl, 1.)); tr = vec3(.03, .03, .05);
    }
    float haze = exp(-dist / 170.); o = vec4(col * st * fade * scan * intensity * gain * haze, mix(1., dot(tr, vec3(.3, .5, .2)), intensity * fade * haze)); if (any(isnan(o)) || any(isinf(o))) discard;
}`;
const DUST_V = `#version 300 es
precision highp float; layout(location = 0) in vec3 pos; layout(location = 1) in vec3 fdir; layout(location = 2) in vec2 fin; layout(location = 3) in vec3 puv; layout(location = 4) in float seed;
uniform mat4 vp; uniform mat3 turnM; uniform vec3 at; uniform float scale, focal, speed; out vec4 c; ${LIB}${SWIM}
void main() {
    vec3 u = puv / 1000.; float sd = seed / 32000., q = t / u.y + u.x, a = fract(q), age = a * u.y; vec4 r; vec3 P = swim(pos / 400., fin.x / 32000., fdir / 8000., fin.y / 1000., t - age, r), j = h3(vec3(sd * 991., floor(q), 2.2)) - vec3(.5, .5, .42);
    P += vec3(0., -age * speed, age * .25) + j * pow(age, .8) * .75 + sin(P.zxy * .4 + vec3(0., 2., 4.) + sd * 9. + t * .1) * age * 1.1; gl_Position = vp * vec4(at + turnM * P * scale, 1.); float d = u.z * pow(max(sin(a * 3.14159), 0.), .7) * 2.4 * scale * focal / gl_Position.w, m = max(d, 1.6); gl_PointSize = m;
    vec3 k = sd < .55 ? mix(vec3(.55, .85, 1.), vec3(.28, .7, 1.), sd / .55) : sd < .8 ? vec3(.5, .8, 1.) : vec3(1., .5, .2); c = vec4(k * mix(.25, 1.5, h1(vec3(floor(t * 12.), sd * 997., 7.))) * 4. * d * d / (m * m) * intensity * gain, gl_Position.w);
}`;
// The CubeSat of the credits: a speck that crosses the gap of sky between the towers and catches the sun once on its way.
const SAT_V = `#version 300 es
precision highp float; uniform mat4 vp; uniform vec3 eye; uniform float t, power, fat; out vec4 c;
void main() { float a = fract(t / 40.), x = a * 2. - 1.; gl_Position = vp * vec4(eye + vec3(-x * 95., -300., 128. - 26. * x * x), 1.); gl_PointSize = 5. * fat; float g = exp(-pow((a - .46) * 34., 2.)); c = vec4(vec3(1., .95, .86) * (1.1 + 14. * g) * smoothstep(0., .08, a) * smoothstep(1., .92, a) * power, 330.); }`;
const DUST_F = `#version 300 es
precision highp float; in vec4 c; out vec4 o; ${VEIL} void main() { if (behind(c.w)) discard; vec2 q = gl_PointCoord * 2. - 1.; o = vec4(c.rgb * smoothstep(1., .3, length(q)), 1.); }`;
// What it does to the street: walls and road near it catch its light, and the haze around it glows.
const LAMPS = `uniform vec4 lamp[5]; uniform vec3 cam, F, R, U; uniform vec2 tanv; uniform vec4 map; uniform float power;
vec3 way(vec2 v) { vec2 p = (v * map.xy + map.zw) * 2. - 1.; return F + R * p.x * tanv.x - U * p.y * tanv.y; }`;
const LIGHT = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D veil; ${LAMPS} ${REACH}
void main() { float g = reach(texture(veil, v).g); vec3 d = way(v), P = cam + d * (d.z < -.01 ? min(g, -cam.z / d.z) : g); vec3 E = vec3(0.); float near = 1e9; for (int i = 0; i < 5; i++) { vec3 l = lamp[i].xyz - P; float r = dot(l, l) + 9.; near = min(near, r); E += mix(vec3(.36, .60, 1.), vec3(1., .5, .22), lamp[i].w) / r; }
    E *= power * smoothstep(3., 9., sqrt(near)); o = vec4(E / (1. + dot(E, vec3(.33)) * .9), 0.); }      // wires and lanterns right beside it are too thin for the depth to be exact: little light there, and never more than about twice what was`;
const LAY = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D fish, veil; uniform float haze; ${LAMPS} ${REACH}
void main() {
    vec4 f = texture(fish, v); vec3 d = way(v), c = vec3(0.); float n = length(d), g = min(reach(texture(veil, v).g), 400.), far = (d.z < -.01 ? min(g, -cam.z / d.z) : g) * n; d /= n;
    for (int i = 0; i < 5; i++) { vec3 l = lamp[i].xyz - cam; float s = dot(l, d), r = sqrt(max(dot(l, l) - s * s, 0.) + 4.); c += mix(vec3(.36, .62, 1.), vec3(1., .5, .22), lamp[i].w) * (atan((far - s) / r) + atan(s / r)) / r; }
    o = vec4(f.rgb + c * haze * power, f.a);
}`;
const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += a[k * 4 + j] * b[i * 4 + k]; return o; };
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, pulse = (t, a, up, down) => t < a ? Math.exp(-(((t - a) / up) ** 2)) : Math.exp(-(((t - a) / down) ** 2));
export class Koi {
    /** data: koi.bin, unpacked. pose: { at, yaw, pitch, bank, scale, bend, round }. round: its way, a figure of eight along the street: { a: metres to each end, k: how wide, near: how much of a towards the visitor, low, high: metres down at the near end and up at the far one, secs }. */
    constructor(gl, data, pose) {
        const [nv, nt, ns] = new Uint32Array(data, 0, 3), V = new Int16Array(data, 16, nv * 18), S = new Int16Array(data, 16 + nv * 36, ns * 12), T = new Uint32Array(data, 16 + (nv * 36 + ns * 24 + 3 & ~3), nt * 3), weave = (a, n, k) => { const o = new Int16Array(n * k); for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) o[i * k + c] = a[c * n + i]; return o; };
        Object.assign(this, { gl, nt, ns, pose, born: null, level: 0, p: [], set: [], took: [], gap: 0, left: [[-1, 2, 0, 1, 4, 3], [-1, 0, 1, 3]] });
        const vao = (d, k, at) => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); at.forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.SHORT, false, k * 2, o * 2); }); return v; }, x = gl.getExtension('KHR_parallel_shader_compile');
        this.todo = [
            ['sort', () => { this.fins = this.split(weave(V, nv, 18), T); }],
            ['body', () => { this.body = vao(this.fins.V, 18, [[3, 0], [3, 3], [3, 6], [2, 9], [3, 11], [3, 14], [1, 17]]); gl.bindVertexArray(null); delete this.fins.V; }],
            ['faces', () => { gl.bindVertexArray(this.body); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.fins.T, gl.STATIC_DRAW); gl.bindVertexArray(null); delete this.fins.T; }],
            ['way', () => { if (pose.round) this.way = this.round(); }],
            ['scales', () => { this.dust = vao(weave(S, ns, 12), 12, [[3, 0], [3, 3], [2, 6], [3, 8], [1, 11]]); gl.bindVertexArray(null); this.plain = gl.createVertexArray(); }],
            ...[[BODY_V, BODY_F], [DUST_V, DUST_F], [QUAD, LIGHT], [QUAD, LAY], [SAT_V, DUST_F]].map((q, i) => [`shader ${i}`, () => { this.p[i] = program(gl, ...q); }, () => { if (x && !gl.getProgramParameter(this.p[i].p, x.COMPLETION_STATUS_KHR)) return false; this.p[i].check(); return true; }]),
        ];
    }
    /** Once a frame, from the moment it is here: one small piece of getting ready, then two frames of nothing. All at once it stood still for a second on iPhones. took: what each piece cost, as the longest frame after it, in ms. wait: somebody is walking, so not now; Firefox stands still for half a second over the first shader. */
    step(now, wait) {
        if (wait) { this.then = now; return; } const ms = (now - (this.then ?? now)) * 1000; this.then = now; this.gap = Math.max(this.gap, ms); if (this.did) { if (++this.idle < 3) return; this.took.push([this.did, Math.round(this.gap)]); this.did = null; } this.gap = 0; const j = this.todo[0]; if (!j || this.dead) return;
        try { if (!this.begun) { this.begun = true; j[1](); this.note(j[0]); if (j[2]) return; } else if (!j[2]()) return; else this.note(`${j[0]} in use`); this.todo.shift(); this.begun = false; } catch (e) { console.warn('No koi this time.', e); this.dead = true; }
    }
    note(s) { this.did = s; this.idle = 0; }
    /** What hides things comes first, then the scales still half in the skin, the see-through fins, and the end of the body that thins out over the tail. */
    split(V, T) {
        const n = T.length / 3, to = new Uint8Array(n), size = [0, 0, 0, 0], o = new Uint32Array(T.length); for (let i = 0; i < n; i++) { let y = 1e9, f = 1e9; for (let j = 0; j < 3; j++) { const v = T[i * 3 + j] * 18; if (V[v + 1] < y) y = V[v + 1]; if (V[v + 9] < f) f = V[v + 9]; } const k = V[T[i * 3] * 18 + 17]; size[to[i] = k === 2 ? 2 : y < -15.5 * 400 ? 3 : k === 1 && f < 31900 ? 1 : 0] += 3; }
        const from = size.map((_, i) => size.slice(0, i).reduce((x, y) => x + y, 0)), at = [...from]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) o[at[to[i]]++] = T[i * 3 + j]; return { V, T: o, part: size.map((l, i) => [l, from[i] * 4]) };
    }
    ready() { return !this.todo.length && !this.dead; }
    /** Ready, but never drawn: the first time costs a chip as much as the shaders do. */
    get cold() { return this.ready() && !!this.left[0].length; }
    /** Start it up at time t (seconds); early: it was already there. */
    boot(t, early) { if (this.born !== null) return; this.born = early ? t - 60 : t; this.calm = !!early; this.next = t + 6; }
    /** The figure of eight as points an equal time apart: [x, y, z, heading, turn per metre, climb], from where it rests and back there. A body this long turns as a whole: its heading is that of the stretch of the way it fills, and it slows down where the way bends. */
    round() {
        const { pose } = this, { a, k, low, high, near = .74 } = pose.round, N = 2880, P = Array.from({ length: N + 1 }, (_, i) => { const v = Math.PI / 2 + i / N * 2 * Math.PI, c = Math.cos(v), s = Math.sin(v), q = 1 + s * s, l = a * c / q; return [k * l * s, l * (1 - (1 - near) * ss(-.6 * a, .6 * a, l)), l > 0 ? -low * ss(0, a, l) : high * ss(0, a, -l)]; });      // the near half is shorter, without a kink in the middle
        const even = (P, m, M) => { const len = m[m.length - 1], E = []; let j = 0; for (let i = 0; i <= M; i++) { const s = i / M * len; while (j < m.length - 2 && m[j + 1] < s) j++; const f = (s - m[j]) / (m[j + 1] - m[j]); E.push(P[j].map((v, n) => v + (P[j + 1][n] - v) * f)); } return E; }, sum = (n, f) => { const m = [0]; for (let i = 1; i <= n; i++) m.push(m[i - 1] + f(i)); return m; };
        const M = 720, far = sum(N, i => Math.hypot(...P[i].map((v, j) => v - P[i - 1][j]))), step = far[N] / M, E = even(P, far, M), at = i => E[(i % M + M) % M], h = E.map((_, i) => { const p = at(i - 1), q = at(i + 1); return [Math.atan2(p[0] - q[0], q[1] - p[1]), Math.atan2(q[2] - p[2], Math.hypot(q[0] - p[0], q[1] - p[1]))]; }); for (let i = 1; i <= M; i++) h[i][0] -= 2 * Math.PI * Math.round((h[i][0] - h[i - 1][0]) / 2 / Math.PI);
        const all = h[M][0] - h[0][0], wide = Math.round(4.2 / step), hat = Array.from({ length: 6 * wide + 1 }, (_, i) => Math.exp(-(((i / wide - 3) ** 2) / 2))), w = hat.reduce((x, y) => x + y), calm = c => h.map((_, i) => hat.reduce((x, g, j) => { const n = i + j - 3 * wide, r = Math.floor(n / M); return x + g * (h[n - r * M][c] + (c ? 0 : r * all)); }, 0) / w), yaw = calm(0), up = calm(1), turn = yaw.map((_, i) => { const b = Math.min(M, i + 1), c = Math.max(0, i - 1); return (yaw[b] - yaw[c]) / (b - c) / step; });
        return even(E.map((p, i) => [...p, yaw[i], turn[i], up[i]]), sum(M, i => Math.hypot(1, turn[i] * 9)), M);
    }
    /** How it lies in the air now: at rest under the wires, and every so often once round. */
    lie(time) {
        const { pose } = this, r = pose.round, rest = { at: pose.at, yaw: pose.yaw, pitch: pose.pitch, bank: pose.bank, bend: pose.bend, amp: pose.amp ?? 1 }; if (!r || this.calm || !(time > this.next)) return rest;
        const x = (time - this.next) / r.secs; if (x >= 1) { this.next = time + 7 + Math.random() * 13; return rest; } const E = this.way ??= this.round(), g = .14, e = (x < g ? x * x / 2 / g : x > 1 - g ? 1 - g - (1 - x) ** 2 / 2 / g : x - g / 2) / (1 - g), u = e * (E.length - 1), i = Math.min(E.length - 2, Math.floor(u)), p = E[i].map((v, j) => v + (E[i + 1][j] - v) * (u - i));
        const w = ss(0, .10, x) * (1 - ss(.88, 1, x)), mix = (a, b) => a + (b - a) * w, turn = p[4], full = -70 * pose.scale * turn; return { at: pose.at.map((v, j) => v + p[j]), yaw: mix(pose.yaw, p[3]), pitch: mix(pose.pitch, p[5]), bank: mix(pose.bank, .62 * Math.tanh(-turn * 9)), bend: mix(pose.bend, 2.1 * Math.tanh(full / 2.1)), amp: mix(pose.amp ?? 1, 1.2) };
    }
    /** How the city's lights take it: a dip, two clicks of a relay, and back. */
    city(t) { const x = t - (this.born ?? 1e9); if (x < 0 || x > 2) return 1; const hold = ss(.0, .04, x) * (1 - ss(.7, 1.3, x)); return 1 - .8 * hold * (1 - .45 * pulse(x, .32, .02, .06) - .3 * pulse(x, .48, .02, .05)); }
    glow(t) { const x = t - (this.born ?? 1e9); return ss(.25, 1.5, x) * (1 - .75 * pulse(x, .62, .04, .05)) * (1 - .55 * pulse(x, .96, .04, .05)) * (1 - .3 * pulse(x, 1.4, .04, .05)); }
    size(i, w, h) {      // its own picture, four samples to a pixel: [the walk, its puddles, the still street]
        const { gl } = this, q = this.set[i]; if (q?.w === w && q?.h === h) return q; if (q) this.drop(q); const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = f => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); return r; };
        const c = rb(gl.RGBA16F), z = rb(gl.DEPTH_COMPONENT24), f = gl.createFramebuffer(), r = gl.createFramebuffer(), t = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, r); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); return this.set[i] = { w, h, c, z, f, r, t };
    }
    drop(q) { const { gl } = this; gl.deleteRenderbuffer(q.c); gl.deleteRenderbuffer(q.z); gl.deleteFramebuffer(q.f); gl.deleteFramebuffer(q.r); gl.deleteTexture(q.t); }
    /** Over a finished picture: to (framebuffer), seen by cam, behind whatever `veil` says is nearer. level: set for the picture in the puddles, the height of the water. fine: 1 for the still street's nearness. */
    draw(to, w, h, cam, veil, time, { level = null, fine = 0 } = {}) {
        const { gl, p, pose } = this, I = this.glow(time); if (!this.ready()) { if (this.born !== null && !this.calm) this.born = time; return; } const flip = level !== null, left = this.left[+flip], slot = flip ? 1 : fine ? 2 : 0, o = !flip && this.set[2 - slot]; let only = null; if (o && time - o.used > .5 && ++o.idle > 20) { this.drop(o); this.set[2 - slot] = null; } /* street and walk are both drawn while one fades into the other; after that one picture is enough. Counted in frames too: one long frame does not mean that it is over */ if (this.soon && slot < 2 && !this.set[slot] && !left.length) left.push(...flip ? [-1, 0, 1, 3] : [-1, 2, 0, 1, 4, 3]); /* the walk has pictures of its own: they are made before it lights up, not in that moment */ if (I > .002) left.length = 0; else { if (!left.length || this.did) return; only = left.shift(); this.note(`first ${flip ? 'puddle ' : ''}${only}`); }
        const on = i => only === null || only === i;      // asleep, it is drawn once without any light, a piece at a time, which nobody sees
        const lie = this.lie(time), t = time % 3600, q = this.size(slot, w, h), vp = flip ? mul(cam.vp, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 2 * level, 1])) : cam.vp, eye = flip ? [cam.loc[0], cam.loc[1], 2 * level - cam.loc[2]] : cam.loc;
        const cy = Math.cos(lie.yaw), sy = Math.sin(lie.yaw), cp = Math.cos(lie.pitch), sp = Math.sin(lie.pitch), b = lie.bank + .12 * Math.sin(t * .9), cb = Math.cos(b), sb = Math.sin(b), at = lie.at.map((v, i) => v + [Math.sin(t * .31) * .5, Math.sin(t * .23) * .6, Math.sin(t * .9) * .45][i]);
        const Y = [-sy * cp, cy * cp, sp], X0 = [cy, sy, 0], Z0 = [sy * sp, -cy * sp, cp], X = X0.map((v, i) => v * cb - Z0[i] * sb), Z = X0.map((v, i) => v * sb + Z0[i] * cb), M = new Float32Array([...X, ...Y, ...Z]), k = pose.scale;
        const use = (g, u) => { gl.useProgram(g.p); let n = 0; for (const [a, v] of Object.entries({ t, amp: lie.amp, bend: lie.bend + .22 * Math.sin(t * .8), bendv: pose.bendv ?? 0, glitch: .6, intensity: I, gain: pose.gain ?? 1.7, vp, turnM: M, at, scale: k, eye, veil, fine, size: [w, h], ...u })) { const l = g.u[a]; if (l == null) continue; if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, n++); } else if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 16) gl.uniformMatrix4fv(l, false, v); else if (v.length === 9) gl.uniformMatrix3fv(l, false, v); else if (v.length === 20) gl.uniform4fv(l, v); else gl[`uniform${v.length}f`](l, ...v); } };
        q.used = time; q.idle = 0;
        // its light on what is there, before it hides anything
        const lamps = new Float32Array([22, 10, -4, -18, -34].flatMap((y, i) => [...at.map((v, j) => v + Y[j] * y * k), [.5, .75, .6, .35, 0][i]])), see = { cam: eye, F: cam.F, R: cam.R, U: cam.U, tanv: cam.tan, map: cam.map, lamp: lamps, power: I * (pose.gain ?? 1.7) };
        if (flip) { see.F = [cam.F[0], cam.F[1], -cam.F[2]]; see.R = [cam.R[0], cam.R[1], -cam.R[2]]; see.U = [cam.U[0], cam.U[1], -cam.U[2]]; }
        gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindVertexArray(this.plain); gl.viewport(0, 0, w, h); if (!flip && on(2)) { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.blendFunc(gl.DST_COLOR, gl.ONE); use(p[2], { ...see, power: see.power * (pose.light ?? 60) }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, q.f); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); if (on(0)) { gl.bindVertexArray(this.body); use(p[0], {});
        gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA); this.fins.part.forEach(([n, from], i) => { i ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); gl.depthMask(i !== 2); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, from); }); } gl.depthMask(false); gl.enable(gl.BLEND);
        if (on(1)) { gl.bindVertexArray(this.dust); use(p[1], { focal: h / 2 / (cam.tan[1] * cam.map[1]), speed: 7 }); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); gl.drawArrays(gl.POINTS, 0, this.ns); } if (!flip && on(4)) { gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); gl.bindVertexArray(this.plain); use(p[4], { power: I, fat: h / 1080 }); gl.drawArrays(gl.POINTS, 0, 1); } gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, q.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, q.r); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.bindVertexArray(this.plain); gl.viewport(0, 0, w, h); if (on(3)) { use(p[3], { ...see, fish: q.t, haze: pose.haze ?? .012 }); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.BLEND);
    }
    free() { this.set.forEach(q => q && this.drop(q)); this.p.forEach(p => this.gl.deleteProgram(p.p)); [this.body, this.dust, this.plain].forEach(v => v && this.gl.deleteVertexArray(v)); }
}
/** The file, unpacked. */
export const unpack = async r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
