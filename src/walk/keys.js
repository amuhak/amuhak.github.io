// Pictures that carry their own geometry. Each was rendered from a known spot on the walk; its flat tiles say how far away everything in it is, so it can be looked at from a little further on.
import { program, texture } from '../street/gl.js';
const V = `#version 300 es
precision highp float; layout(location = 0) in uvec4 at; layout(location = 1) in vec3 q; uniform mat4 vp; uniform vec3 o, F, R, U; uniform vec2 tanv, size; uniform float push; out vec2 uv; out float far;
void main() { float s = float(at.z); vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1), d = (c - .5) * (s + .7), p = vec2(at.xy) + s * .5 + d; float i = max(q.x + q.y * d.x + q.z * d.y, 1e-4), z = 1. / i; vec2 n = vec2(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2.);
    gl_Position = vp * vec4(o + z * (F + R * n.x * tanv.x + U * n.y * tanv.y), 1.); uv = p / size; far = i; if (push > 0.) gl_Position.z = gl_Position.w * (1. - 1e-6); }`;
const P = `#version 300 es
precision highp float; in vec2 uv; in float far; out vec4 c; uniform sampler2D rest, arcade; uniform vec2 gain; uniform float edge;
vec3 dec(vec3 x) { return (exp(x * 6.867974) - 1.) / 80.; }
void main() { vec2 e = smoothstep(vec2(0.), vec2(edge), min(uv, 1. - uv)); float a = max(e.x * e.y, .004); c = vec4((gain.x * dec(texture(rest, uv).rgb) + gain.y * dec(texture(arcade, uv).rgb)) * a, a); }`;
const MIX = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D A, B; uniform float w;
vec4 fill(vec2 p) { vec4 s = vec4(0.); for (float l = 1.; l < 9.; l++) { s = textureLod(A, p, l) + textureLod(B, p, l); if (s.a > .25) break; } return s; }
void main() { vec4 a = texture(A, v), b = texture(B, v); float x = a.a * (1. - w), y = b.a * w; vec4 s = (a.a > 0. ? a / a.a * x : vec4(0.)) + (b.a > 0. ? b / b.a * y : vec4(0.)); if (s.a < .003) { s = a + b; if (s.a < .003) s = fill(v); } o = vec4(s.rgb / max(s.a, 1e-5), 1.); }`;
export class Keys {
    /** list: [{ s, loc, F, R, U, tan }]; get(name) -> image or tile buffer */
    constructor(gl, quad, meta) { Object.assign(this, { gl, meta, k: meta.keys.map(q => ({ ...q })) }); this.p = [program(gl, V, P), program(gl, quad, MIX)]; this.p.forEach(p => p.check()); }
    async load(i, get) {
        const { gl } = this, k = this.k[i], [rest, arcade, tiles] = await Promise.all([get(`k${i}-rest`), get(`k${i}-arcade`), get(`k${i}-tiles`)]), up = m => { const t = texture(gl); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, m); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameteri(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); m.close?.(); return t; };
        k.rest = up(rest); k.arcade = up(arcade);
        // tiles: per size a count, then columns x, y, a, b, c, low bytes before high bytes
        const n = new Uint32Array(tiles, 0, 7), N = n.reduce((a, b) => a + b), b = new Uint8Array(tiles, 28), col = j => { const o = new Uint16Array(N); for (let i = 0; i < N; i++) o[i] = b[j * 2 * N + i] | b[j * 2 * N + N + i] << 8; return o; }, X = col(0), Y = col(1), a = [2, 3, 4].map(col), P4 = new Uint16Array(N * 4), Q = new Float32Array(N * 3); let i0 = 0;
        for (let l = 0; l < 7; l++) { const s = 64 >> l; for (let e = i0 + n[l], y = 0, x = 0; i0 < e; i0++) { y = y + Y[i0] & 65535; x = Y[i0] ? X[i0] : x + X[i0]; P4.set([x * s, y * s, s, 0], i0 * 4); const f = v => (v > 32767 ? v - 65536 : v) / 32768 * 1.0; Q.set([a[0][i0] / 65535 * 2, f(a[1][i0]) / s, f(a[2][i0]) / s], i0 * 3); } }
        k.vao = gl.createVertexArray(); gl.bindVertexArray(k.vao); const buf = (d, l, int) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); int ? gl.vertexAttribIPointer(l, 4, gl.UNSIGNED_SHORT, 0, 0) : gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, 1); }; buf(P4, 0, true); buf(Q, 1); k.n = N; gl.bindVertexArray(this.plain ??= gl.createVertexArray()); k.ready = true;
    }
    size(w, h) {
        const { gl } = this; if (this.w === w && this.h === h) return; Object.assign(this, { w, h }); (this.T || []).forEach(t => { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); }); if (this.z) gl.deleteRenderbuffer(this.z); this.z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        this.T = [0, 1].map(() => { const t = texture(gl, gl.LINEAR), n = Math.floor(Math.log2(Math.max(w, h))) + 1; gl.texStorage2D(gl.TEXTURE_2D, n, gl.RGBA16F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.z); return { t, f }; });
    }
    /** Draw into framebuffer `to` (linear light) as seen from distance s along the walk. */
    draw(to, w, h, vp, s, gain = [1, 1]) {
        const { gl, k } = this, [A, M] = this.p; this.size(w, h); let i = 0; while (i < k.length - 2 && s > k[i + 1].s) i++; while (i > 0 && !k[i].ready) i--; let j = i + 1; while (j < k.length && !k[j].ready) j++; if (j >= k.length) j = i; const t = j === i ? 0 : Math.min(1, Math.max(0, (s - k[i].s) / (k[j].s - k[i].s)));
        gl.useProgram(A.p); gl.uniformMatrix4fv(A.u.vp, false, vp); gl.uniform2fv(A.u.gain, gain); gl.uniform1f(A.u.edge, .04); gl.uniform1i(A.u.rest, 0); gl.uniform1i(A.u.arcade, 1); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, w, h);
        [i, j].forEach((q, n) => { const c = k[q]; gl.bindFramebuffer(gl.FRAMEBUFFER, this.T[n].f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); for (const v of ['F', 'R', 'U']) gl.uniform3fv(A.u[v], c[v]); gl.uniform3fv(A.u.o, c.loc); gl.uniform2fv(A.u.tanv, c.tan); gl.uniform2fv(A.u.size, this.meta.size); gl.uniform1f(A.u.push, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.rest); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.arcade); gl.bindVertexArray(c.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.n); });
        gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.plain); this.T.forEach((q, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, q.t); gl.generateMipmap(gl.TEXTURE_2D); });
        gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.useProgram(M.p); gl.uniform1i(M.u.A, 0); gl.uniform1i(M.u.B, 1); gl.uniform1f(M.u.w, t * t * (3 - 2 * t)); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
}
