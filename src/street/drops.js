// Rain that runs off the awnings: it hangs, lets go, falls and breaks on the pavement. Every drip has its own spot and its own beat.
import { program } from './gl.js';
const N = 130, VS = `#version 300 es
precision highp float; uniform mat4 vp; uniform vec3 seg[10]; uniform float cum[6], t; uniform vec2 px; uniform int n; out vec2 q; out float z, k; flat out int ring;
vec3 h3(float p) { vec3 a = fract(vec3(p) * vec3(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xxy + a.yzz) * a.zyx); }
void main() {
    int i = gl_InstanceID % ${N}; ring = gl_InstanceID / ${N}; vec3 h = h3(float(i) * 7.31 + 2.); float l = (float(i) + h.x) / float(${N}) * cum[n]; int e = 0; for (int j = 0; j < n; j++) if (l >= cum[j]) e = j;
    vec3 a = seg[e * 2], b = seg[e * 2 + 1], P = mix(a, b, clamp((l - cum[e]) / (cum[e + 1] - cum[e]), 0., 1.)); float H = P.z - .15, F = sqrt(H / 4.905), T = F + .5 + 2.6 * h.y * h.y, s = t + h.z * T, c = mod(s, T) - (T - F - .3);      // c: seconds since it let go
    vec2 u = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = u * 2. - 1.; k = 0.; gl_Position = vec4(2., 2., 2., 1.); z = 1.;
    if (ring == 0) {
        if (c > F) return; float f = max(c, 0.), g = max(f - .013, 0.); P.z -= 4.905 * mix(f * f, g * g, u.y) - (c < 0. ? .008 * u.y : .006 * u.y); vec4 C = vp * vec4(P, 1.); if (C.w < .3) return;
        float w = .0021, m = max(w, .55 * px.x * C.w); C.x += q.x * m; k = w / m * (c < 0. ? smoothstep(-.9, 0., c) : 1.); z = C.w; gl_Position = C;
    } else { c -= F; if (c < 0. || c > .28) return; float r = .012 + .22 * c; P.z = .156; P.xy += q * r; vec4 C = vp * vec4(P, 1.); if (C.w < .3) return; k = (1. - c / .28) * min(1., .5 / (C.w * .12)); z = C.w; gl_Position = C; }
}`, FS = `#version 300 es
precision highp float; in vec2 q; in float z, k; flat in int ring; uniform sampler2D veil, wide; uniform vec2 size; uniform float power; out vec4 o;
void main() {
    vec2 p = gl_FragCoord.xy / size; float g = texture(veil, p).g; if (ring == 0 && g > .004 && z > 2. / g * 1.03 + .12) discard; if (ring == 1 && g > .004 && z > 2. / g * 1.05 + .3) discard;
    float a = ring == 0 ? 1. - q.x * q.x : smoothstep(.22, .0, abs(length(q) - .75)) * .6; o = vec4((texture(wide, p).rgb * 1.5 + .006) * a * k * power, 1.);
}`;
/** edges: [[a, b], ...], the lower edges water runs off, in metres. */
export class Drops {
    constructor(gl, edges) { this.gl = gl; this.p = program(gl, VS, FS).check(); this.vao = gl.createVertexArray(); this.seg = new Float32Array(30); this.seg.set(edges.flat(2)); const c = [0]; edges.forEach(([a, b]) => c.push(c[c.length - 1] + Math.hypot(...a.map((v, i) => v - b[i])))); this.n = edges.length; while (c.length < 6) c.push(1e9); this.cum = new Float32Array(c); }
    /** Over the picture that is being drawn. veil: how near everything is; wide: the light around, from the frame before. */
    draw(cam, w, h, veil, wide, t, power = 1) {
        const { gl, p: { p, u } } = this; gl.useProgram(p); gl.bindVertexArray(this.vao); gl.uniformMatrix4fv(u.vp, false, cam.vp); gl.uniform3fv(u.seg, this.seg); gl.uniform1fv(u.cum, this.cum); gl.uniform1i(u.n, this.n); gl.uniform1f(u.t, t % 1000); gl.uniform2f(u.px, 2 / w, 2 / h); gl.uniform2f(u.size, w, h); gl.uniform1f(u.power, power);
        [veil, wide].forEach((q, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, q); }); gl.uniform1i(u.veil, 0); gl.uniform1i(u.wide, 1); gl.viewport(0, 0, w, h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 2 * N); gl.disable(gl.BLEND);
    }
    free() { this.gl.deleteProgram(this.p.p); this.gl.deleteVertexArray(this.vao); }
}
