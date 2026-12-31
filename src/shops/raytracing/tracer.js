// The Ray Tracing project's own scene and rules (amuhak/RayTracing, after "Ray Tracing in One Weekend") on the graphics card: a new sample for every pixel each frame, averaged with those before.
import { SCREEN, program, texture } from '../../street/gl.js';
const HALF = 20, N = 2 * HALF + 2;      // one small ball per square of ground, 40 x 40 of them; a ball may reach into the squares around it
const QUAD = `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const RAYS = depth => `#version 300 es
precision highp float; precision highp int; precision highp usampler2D; uniform sampler2D ball, look, old; uniform usampler2D cell; uniform vec3 eye, F, R, U, lens, axis; uniform vec2 size, tanv; uniform float blur, focus; uniform int n, spp; out vec4 o;
uint s; float rnd() { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return float((w >> 22u) ^ w) * 2.3283064e-10; }
vec3 dir() { float z = rnd() * 2. - 1., a = rnd() * 6.2831853, r = sqrt(max(0., 1. - z * z)); return vec3(r * cos(a), r * sin(a), z); }
const float NEAR = 1e-3, FAR = 1e9; const float LR = 7., LD = 6.9725;      // the lens: what two balls of radius LR have in common, their centres 2 LD apart
float best; int id; vec3 nn;      // the nearest thing so far: 0 and up a ball, -1 nothing, -2 the ground, -3 the lens
void one(int i, vec3 p, vec3 d) { vec4 b = texelFetch(ball, ivec2(i & 63, i >> 6), 0); vec3 q = b.xyz - p; float h = dot(d, q), e = h * h - dot(q, q) + b.w * b.w; if (e <= 0.) return; e = sqrt(e); float t = h - e; if (t < NEAR) t = h + e; if (t > NEAR && t < best) { best = t; id = i; nn = (p + d * t - b.xyz) / b.w; } }
void hit(vec3 p, vec3 d) {
    best = FAR; id = -1; { float c = dot(p, p) + 2000. * p.y, h = dot(d, p) + 1000. * d.y, e = h * h - c; if (h < 0. && e > 0.) { float t = c / (sqrt(e) - h); if (t > NEAR) { best = t; id = -2; vec3 x = p + d * t; nn = normalize(x + vec3(0., 1000., 0.)); } } }      // a ball of radius 1000, written so that its size does not eat the digits
    one(0, p, d); one(1, p, d); one(2, p, d);
    { vec3 a = lens + axis * LD - p, b = lens - axis * LD - p; float ha = dot(d, a), hb = dot(d, b), ea = ha * ha - dot(a, a) + LR * LR, eb = hb * hb - dot(b, b) + LR * LR; if (ea > 0. && eb > 0.) { ea = sqrt(ea); eb = sqrt(eb); float a0 = ha - ea, b0 = hb - eb, a1 = ha + ea, b1 = hb + eb, t0 = max(a0, b0), t1 = min(a1, b1); if (t0 < t1) { bool in0 = t0 > NEAR; float t = in0 ? t0 : t1; if (t > NEAR && t < best) { best = t; id = -3; bool A = in0 ? a0 > b0 : a1 < b1; nn = (d * t - (A ? a : b)) / LR; } } } }
    // the small balls: from square to square, while the ray is lower than they are tall
    vec3 v = 1. / (abs(d) + 1e-9) * (step(0., d) * 2. - 1.); vec3 a = (vec3(-${HALF + 1}., -.21, -${HALF + 1}.) - p) * v, b = (vec3(${HALF + 1}., .405, ${HALF + 1}.) - p) * v, lo = min(a, b), hi = max(a, b); float t = max(max(lo.x, lo.y), max(lo.z, 0.)), e = min(min(hi.x, hi.y), min(hi.z, best)); if (t >= e) return;
    vec2 g = p.xz + d.xz * (t + 1e-4) + ${HALF + 1}., st = sign(v.xz); ivec2 c = clamp(ivec2(floor(g)), ivec2(0), ivec2(${N - 1})); vec2 next = (vec2(c) + max(st, 0.) - ${HALF + 1}. - p.xz) * v.xz, w = abs(v.xz);
    for (int k = 0; k < ${2 * N}; k++) {
        uvec4 q = texelFetch(cell, ivec2(c.x * 2, c.y), 0); if (q.x > 0u) { one(int(q.x), p, d); if (q.y > 0u) { one(int(q.y), p, d); if (q.z > 0u) { one(int(q.z), p, d); if (q.w > 0u) { one(int(q.w), p, d); q = texelFetch(cell, ivec2(c.x * 2 + 1, c.y), 0); for (int j = 0; j < 4; j++) { if (q[j] == 0u) break; one(int(q[j]), p, d); } } } } }
        if (min(next.x, next.y) > min(e, best)) break; if (next.x < next.y) { next.x += w.x; c.x += int(st.x); } else { next.y += w.y; c.y += int(st.y); } if (c.x < 0 || c.y < 0 || c.x >= ${N} || c.y >= ${N}) break;
    }
}
vec3 light(vec3 p, vec3 d) {
    vec3 k = vec3(1.);
    for (int b = 0; b < ${depth}; b++) {
        hit(p, d); if (id == -1) return k * mix(vec3(1.15, .60, .30), vec3(.07, .15, .42), smoothstep(-.06, .42, d.y)) /* dusk, where the project has noon */; vec3 x = p + d * best, m; float kind;
        if (id == -2) { m = vec3(.5); kind = 2.; } else if (id == -3) { m = vec3(1.); kind = 3.; } else { vec4 l = texelFetch(look, ivec2(id & 63, id >> 6), 0); m = l.rgb; kind = l.a; }      // 0 to 1: metal, that rough. 2: matt. 3: glass
        bool front = dot(d, nn) < 0.; vec3 n = front ? nn : -nn;
        if (kind < 1.5) { d = normalize(reflect(d, n) + kind * dir()); if (dot(d, n) <= 0.) return vec3(0.); }
        else if (kind < 2.5) { vec3 q = n + dir(); d = dot(q, q) < 1e-8 ? n : normalize(q); }
        else { float r = front ? 1. / 1.5 : 1.5, c = min(-dot(d, n), 1.); vec3 f = r * (d + c * n); float z = 1. - dot(f, f); d = z < 0. || .04 + .96 * pow(1. - c, 5.) > rnd() ? reflect(d, n) : normalize(f - sqrt(max(z, 0.)) * n); }
        k *= m; p = x; if (b > 4) { float q = clamp(max(k.r, max(k.g, k.b)), .05, 1.); if (rnd() > q) return vec3(0.); k /= q; }
    }
    return vec3(0.);
}
void main() {
    uvec2 q = uvec2(gl_FragCoord.xy); s = (q.x * 1973u + q.y * 9277u + uint(n) * 26699u) | 1u; rnd(); s ^= q.y * 2654435769u + q.x; rnd(); vec3 c = vec3(0.);
    for (int i = 0; i < spp; i++) { vec2 v = (gl_FragCoord.xy + vec2(rnd(), rnd()) - .5) / size * 2. - 1.; float a = rnd() * 6.2831853, r = sqrt(rnd()) * blur; vec3 e = R * r * cos(a) + U * r * sin(a); c += light(eye + e, normalize((F + R * v.x * tanv.x + U * v.y * tanv.y) * focus - e)); }
    c /= float(spp); o = vec4(n == 0 ? c : mix(texelFetch(old, ivec2(q), 0).rgb, c, float(spp) / float(n + spp)), 1.);
}`;
const SHOW = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D pic; out vec4 o; void main() { vec2 e = v - .5; vec3 c = texture(pic, vec2(v.x, 1. - v.y)).rgb * (1. - dot(e, e) * .7) * 1.25; float g = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) - .5; o = vec4(sqrt(clamp(c * (1. + g * .05), 0., 1.)), 1.); }`;      // ground glass: a little darker towards the rim, and never quite smooth
/** The project's world: the ground is in the shader; balls 0, 1 and 2 are the big ones. The numbers are drawn with a fixed seed, so everybody sees the same balls. */
export function world(seed = 7) {
    const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, balls = [[0, 1, 0, 1], [-4, 1, 0, 1], [4, 1, 0, 1]], looks = [[1, 1, 1, 3], [.4, .2, .1, 2], [.7, .6, .5, 0]];
    for (let a = -HALF; a < HALF; a++) for (let b = -HALF; b < HALF; b++) { const m = rnd(), c = [a + .9 * rnd(), .2, b + .9 * rnd(), .2]; if (Math.hypot(c[0] - 4, c[2]) <= .9) continue; balls.push(c); looks.push(m < .8 ? [rnd() * rnd(), rnd() * rnd(), rnd() * rnd(), 2] : m < .95 ? [.5 + .5 * rnd(), .5 + .5 * rnd(), .5 + .5 * rnd(), .5 * rnd()] : [1, 1, 1, 3]); }
    const cells = new Uint16Array(N * N * 8), fill = new Uint8Array(N * N); let most = 0;
    balls.forEach(([x, , z, r], i) => { if (i < 3) return; for (let u = Math.floor(x - r); u <= Math.floor(x + r); u++) for (let v = Math.floor(z - r); v <= Math.floor(z + r); v++) { const dx = Math.max(u - x, 0, x - u - 1), dz = Math.max(v - z, 0, z - v - 1); if (dx * dx + dz * dz > r * r) continue; const c = (v + HALF + 1) * N + u + HALF + 1; if (fill[c] < 8) cells[c * 8 + fill[c]++] = i; else throw new Error('A square of ground is too full.'); most = Math.max(most, fill[c]); } });
    return { balls, looks, cells, most };
}
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export class Tracer {
    constructor(gl, { depth = 16, seed } = {}) {
        this.gl = gl; this.full = !!gl.getExtension('EXT_color_buffer_float'); if (!this.full && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This graphics chip cannot add up light.');
        this.rays = program(gl, QUAD, RAYS(depth)); this.show = program(gl, SCREEN, SHOW); this.rays.check(); this.show.check(); this.vao = gl.createVertexArray();
        const w = this.world = world(seed), H = Math.ceil(w.balls.length / 64), data = (rows, h, fmt, f, type, wide, A) => { const t = texture(gl, gl.NEAREST), a = new A(wide * h * 4); a.set(rows.flat ? rows.flat() : rows); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, wide, h, 0, f, type, a); return t; };
        this.data = [data(w.balls, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, 64, Float32Array), data(w.looks, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, 64, Float32Array), data(w.cells, N, gl.RGBA16UI, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, N * 2, Uint16Array)];
        this.lens = [0, 0]; this.again();
    }
    size(w, h) {
        const { gl } = this; if (this.w === w && this.h === h) return; Object.assign(this, { w, h }); this.again(); this.T?.forEach(q => { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); });
        this.T = [0, 1].map(() => { const t = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, 1, this.full ? gl.RGBA32F : gl.RGBA16F, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, this.full && !gl.getExtension('OES_texture_float_linear') ? gl.NEAREST : gl.LINEAR); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; });
    }
    /** The project's camera; a tall screen looks wider, or only one ball would fit. */
    view() {
        const a = this.w / this.h, eye = [13, 2, 3], F = norm(eye.map(v => -v)), R = norm(cross(F, [0, 1, 0])), U = cross(R, F), ty = Math.tan((a < 1 ? 19 : 10) * Math.PI / 180), far = 5.6, L = eye.map((v, i) => v + far * (F[i] + R[i] * this.lens[0] * ty * a + U[i] * this.lens[1] * ty)); L[1] = Math.max(L[1], 1.1);
        return { eye, F, R, U, tan: [ty * a, ty], L, axis: norm(sub(eye, L)) };
    }
    /** Start the picture afresh. */
    again() { this.n = this.row = 0; }
    /** Add samples; the first ones after a change start the picture again. With `rows`, only that much of the picture; it shows once the last row is in. Returns the passes done. */
    add(spp = 1, rows = this.h) {
        const { gl, rays: q, row: y } = this, h = Math.min(rows, this.h - y), v = this.view(), [to, from] = this.T; gl.useProgram(q.p); gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, this.w, this.h);
        [...this.data, from.t].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); ['ball', 'look', 'cell', 'old'].forEach((k, i) => gl.uniform1i(q.u[k], i)); for (const [k, x] of [['eye', v.eye], ['F', v.F], ['R', v.R], ['U', v.U], ['lens', v.L], ['axis', v.axis]]) gl.uniform3fv(q.u[k], x);
        gl.uniform2f(q.u.size, this.w, this.h); gl.uniform2fv(q.u.tanv, v.tan); gl.uniform1f(q.u.blur, 10 * Math.tan(.3 * Math.PI / 180)); gl.uniform1f(q.u.focus, 10); gl.uniform1i(q.u.n, this.n); gl.uniform1i(q.u.spp, spp); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, this.w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); this.row += h; if (this.row >= this.h) { this.row = 0; this.T.reverse(); this.n += spp; } return spp * h / this.h;
    }
    draw(w, h) { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.useProgram(this.show.p); gl.bindVertexArray(this.vao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.T[1].t); gl.uniform1i(this.show.u.pic, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    /** What a ray through (u, v), 0 to 1 from the top left, meets first: 'lens', one of the three big balls (0 to 2), or null. */
    at(u, v) {
        const c = this.view(), d = norm(c.F.map((f, i) => f + c.R[i] * (u * 2 - 1) * c.tan[0] + c.U[i] * (1 - v * 2) * c.tan[1])), on = (p, r) => { const q = sub(p, c.eye), h = dot(q, d), e = h * h - dot(q, q) + r * r; return e > 0 && h > 0 ? h - Math.sqrt(e) : 0; };
        if (on(c.L, .62)) return 'lens'; let n = null; this.world.balls.slice(0, 3).forEach(([x, y, z, r], i) => { const t = on([x, y, z], r); if (t && (!n || t < n[0])) n = [t, i]; }); return n && n[1];
    }
    /** What ball i is made of. */
    look(i, l) { const { gl } = this; this.world.looks[i] = l; gl.bindTexture(gl.TEXTURE_2D, this.data[1]); gl.texSubImage2D(gl.TEXTURE_2D, 0, i, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(l)); this.again(); }
    free() { const { gl } = this; gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    /** Wait until the card is done. */
    wait() { const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.T[1].f); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, this.px ??= new Float32Array(4)); }
}
