// Pictures that carry their own geometry. Each was rendered from a known spot on the walk; its flat tiles say how far away everything in it is, so it can be looked at from a little further on.
// Puddles are not in the pictures: the street is drawn a second time, upside down below the road, and the water shows that.
import { program, texture } from './gl.js';
import { WAVES } from './shaders.js';
export const SWITCHES = ['city', 'name', 'workshop', 'station', 'jobs', 'school', 'post', 'arcade'], PICS = ['rest', 'arcade', 'share0', 'share1', 'water'];
const V = `#version 300 es
precision highp float; layout(location = 0) in uvec4 at; layout(location = 1) in vec3 q; uniform mat4 vp; uniform vec3 o, F, R, U; uniform vec2 tanv, size; uniform float flip, xray; out vec3 uvz, w; out vec2 cell; flat out vec2 kind;
void main() { float s = float(at.z); vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); cell = c; /* seen through: a wave runs down the street and the tiles come apart */ float on = xray > 0. ? smoothstep(0., .12, xray * 1.3 - 1. / max(q.x, 1e-3) / 90.) : 0.; kind = vec2(s, on); vec2 d = (c - .5) * mix(s + .7, s * .86, on), p = vec2(at.xy) + s * .5 + d; float i = max(q.x + q.y * d.x + q.z * d.y, 1e-4), z = 1. / i; vec2 n = vec2(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2.);
    w = o + z * (F + R * n.x * tanv.x + U * n.y * tanv.y); gl_Position = vp * vec4(w.xy, w.z * flip, 1.); uvz = vec3(p / size, 1.) * z; /* the picture is flat for its own camera, not in the world */ }`;
const P = `#version 300 es
precision highp float; in vec3 uvz, w; in vec2 cell; flat in vec2 kind; layout(location = 0) out vec4 c; layout(location = 1) out vec4 far; uniform sampler2D rest, arcade, share0, share1, water; uniform float gain[8], edge, flip;
vec3 dec(vec3 x) { vec3 l = (exp(x * 6.867974) - 1.) / 80.; /* the renders let neon burn brighter in water, and the great lantern at the end of the street half as bright */ return flip < 0. ? l * (w.y < -150. ? .42 : .95 + .95 * smoothstep(1., 3.5, max(l.r, max(l.g, l.b)))) : l; }
void main() {
    if (flip < 0. && w.z < .02) discard; vec2 uv = uvz.xy / uvz.z, e = smoothstep(vec2(0.), vec2(edge), min(uv, 1. - uv)); float a = max(e.x * e.y, .004);
    // each sign's part of the light goes with its switch, the rest with the city's
    vec3 A = texture(share0, uv).rgb, B = texture(share1, uv).rgb; float g = gain[0] + dot(A, vec3(gain[1], gain[2], gain[3]) - gain[0]) + dot(B, vec3(gain[4], gain[5], gain[6]) - gain[0]);
    c = vec4((g * dec(texture(rest, uv).rgb) + gain[7] * dec(texture(arcade, uv).rgb)) * a, a);
    if (kind.y > 0.) { vec2 e = min(cell, 1. - cell) / max(fwidth(cell), 1e-5); float line = 1. - smoothstep(.6, 1.6, min(e.x, e.y)), big = clamp(log2(kind.x) / 6., 0., 1.); c.rgb = mix(c.rgb, (c.rgb * .55 + mix(vec3(.02, .30, .34), vec3(.42, .13, .02), big) * mix(.06, line, step(2., kind.x)) * mix(.45, 1., big)) * a, kind.y); }
    float z = 1. / gl_FragCoord.w, wet = texture(water, uv).g; far = vec4(smoothstep(8., 60., z) * smoothstep(.1, .3 + z * .01, w.z) /* mist hangs far away and off the road, as in the still */, w.z > .12 ? min(1., 2. / z) : 0., w.z < .06 && abs(w.x) < 11. ? 1. : 0., wet);
}`;
const MIX = (wet) => `#version 300 es
precision highp float; in vec2 v; layout(location = 0) out vec4 o; layout(location = 1) out vec4 far; uniform sampler2D A, B, C, D, mir; uniform float w, t, rain, xray; uniform vec4 rip[10], map; uniform vec3 cam, F, R, U; uniform vec2 tanv;
${wet ? WAVES : ''}
vec4 fill(vec2 p) { vec4 s = vec4(0.); for (float l = 1.; l < 9.; l++) { s = textureLod(A, p, l) + textureLod(B, p, l); if (s.a > .25) break; } return s; }
void main() {
    // close to something a picture could not see behind, lean on the other one, so no edge shows
    vec4 a = texture(A, v), b = texture(B, v), fa = texture(C, v), fb = texture(D, v); float W = mix(w, step(.5, w), xray), x = a.a * (1. - W) * max(smoothstep(.45, 1., textureLod(A, v, 4.).a), .02), y = b.a * W * max(smoothstep(.45, 1., textureLod(B, v, 4.).a), .02);
    // one picture sees somebody whom the other one missed: the nearer thing is there
    if (a.a > 0. && b.a > 0.) { y *= mix(1., .001, smoothstep(.04, .10, fa.g - fb.g * 1.25)); x *= mix(1., .001, smoothstep(.04, .10, fb.g - fa.g * 1.25)); }
    far = (fa * x + fb * y) / max(x + y, 1e-4); vec4 s = (a.a > 0. ? a / a.a * x : vec4(0.)) + (b.a > 0. ? b / b.a * y : vec4(0.)); if (s.a < 1e-6) { s = a + b; if (s.a < .003) s = xray > .5 ? vec4(0., 0., 0., 1.) : fill(v); } o = vec4(s.rgb / max(s.a, 1e-5), 1.);
${wet ? `
    if (far.a > .004) {
        vec2 p = (v * map.xy + map.zw) * 2. - 1.; vec3 d = normalize(F + R * p.x * tanv.x - U * p.y * tanv.y); float k = cam.z / max(-d.z, 1e-4); vec2 s = slope(cam.xy + d.xy * k, k); s.y += (noise(vec2(v.x * 260., v.y * 900. - t * 1.6)) - .5) * .0025 * smoothstep(2., 14., k);
        vec3 n = normalize(vec3(-s, 1.)), r = reflect(d, n); r.z = -max(r.z, 2e-3); float z = max(dot(r, F), 1e-3); vec2 q = vec2(dot(r, R), -dot(r, U)) / z / tanv * .5 + .5; q = (q - map.zw) / map.xy;
        float c = max(dot(-d, n), .01), h = sqrt(.8496 + c * c), f = (c - h) / (c + h), l = (h - 1.8496 * c) / (h + 1.8496 * c); o.rgb += texture(mir, clamp(q, vec2(.002), vec2(.998))).rgb * .5 * (f * f + l * l) * far.a;
    }` : ''}
}`;
export class Keys {
    constructor(gl, quad, meta) { Object.assign(this, { gl, meta, k: meta.keys.map(q => ({ ...q })) }); this.p = [program(gl, V, P), program(gl, quad, MIX(false)), program(gl, quad, MIX(true))]; this.p.forEach(p => p.check()); this.half = meta.keys.some(q => q.wet); }
    /** tiles: what tiles.js unpacked. pics: compressed files by name (PICS); they are only decoded near the walker, since all of them at once would fill a phone's graphics memory. */
    load(i, pics, tiles) {
        const { gl } = this, k = this.k[i]; k.pics = pics; k.n = tiles.n;
        k.vao = gl.createVertexArray(); gl.bindVertexArray(k.vao); const buf = (d, l, int) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); int ? gl.vertexAttribIPointer(l, 4, gl.UNSIGNED_SHORT, 0, 0) : gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, 1); return b; }; k.bufs = [buf(tiles.at, 0, true), buf(tiles.q, 1)]; gl.bindVertexArray(this.plain ??= gl.createVertexArray()); k.loaded = true;
    }
    slot() {
        const { gl } = this, up = ([w, h], tiny) => { const t = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, tiny ? 1 : Math.floor(Math.log2(w)) + 1, gl.RGBA8, w, h); if (tiny) return t; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameteri(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
        return { ...Object.fromEntries(PICS.map((n, i) => [n, up(this.meta.px[i], i > 1)])), i: -1 };
    }
    /** Decode what is needed around s: the two pictures in use and the next one in each direction. */
    near(s) {
        const { gl, k } = this; this.pool ??= [0, 1, 2, 3].map(() => this.slot()); let i = 0; while (i < k.length - 2 && s > k[i + 1].s) i++; const want = [i, i + 1, i + 2, i - 1].filter(q => q >= 0 && q < k.length && k[q].loaded);
        const jobs = want.map(q => { if (k[q].slot) return k[q].slot.job; const free = this.pool.find(p => p.i < 0) || this.pool.find(p => !want.includes(p.i) && !p.busy); if (!free) return null; if (free.i >= 0) k[free.i].slot = null; free.i = q; free.ok = false; free.busy = true; k[q].slot = free;
            return free.job = Promise.all(PICS.map(n => createImageBitmap(k[q].pics[n], { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))).then(async m => { for (const [i, n] of PICS.entries()) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, free[n]); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, m[i]); if (i < 2) gl.generateMipmap(gl.TEXTURE_2D); m[i].close(); if (!i) await new Promise(r => setTimeout(r)); } free.ok = true; free.busy = false; }).catch(e => { free.busy = false; free.i = -1; k[q].slot = null; throw e; }); });
        return Promise.all(jobs);
    }
    /** Colour with every smaller size, and what is needed to know about each point beside it. */
    pair(w, h, z) {
        const { gl } = this, tex = (fmt, n) => { const t = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, n, fmt, w, h); if (n > 1) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; }, t = tex(gl.RGBA16F, z ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1), m = tex(gl.RGBA8, 1), f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, m, 0); if (z) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return { t, m, f };
    }
    size(w, h) {
        const { gl } = this; if (this.w === w && this.h === h) return; Object.assign(this, { w, h }); (this.all || []).forEach(q => { gl.deleteTexture(q.t); gl.deleteTexture(q.m); gl.deleteFramebuffer(q.f); }); (this.zs || []).forEach(z => gl.deleteRenderbuffer(z)); if (this.veil) gl.deleteTexture(this.veil); this.all = []; this.zs = [];
        const set = (w, h) => { const z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); this.zs.push(z); const T = [this.pair(w, h, z), this.pair(w, h, z)]; this.all.push(...T); return Object.assign(T, { w, h }); };
        this.T = set(w, h); this.M = set(w + 1 >> 1, h + 1 >> 1); this.mir = this.pair(this.M.w, this.M.h); this.all.push(this.mir); this.veil = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    }
    /** Both pictures, drawn from their tiles into the pair T: as they are, or mirrored in the road. */
    lay(T, use, flip) {
        const { gl } = this, A = this.p[0]; gl.useProgram(A.p); gl.uniform1f(A.u.flip, flip); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, T.w, T.h);
        use.forEach((c, n) => { gl.bindFramebuffer(gl.FRAMEBUFFER, T[n].f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); for (const v of ['F', 'R', 'U']) gl.uniform3fv(A.u[v], c[v]); gl.uniform3fv(A.u.o, c.loc); gl.uniform2fv(A.u.tanv, c.tan); gl.uniform2fv(A.u.size, this.meta.size); PICS.forEach((p, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, c.slot[p]); }); gl.bindVertexArray(c.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.n); });
        gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.plain); T.forEach((q, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, q.t); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE2 + n); gl.bindTexture(gl.TEXTURE_2D, q.m); });
    }
    /** Draw into framebuffer `to` (linear light) as seen by `cam` at distance s along the walk. gain: how far each of SWITCHES is turned up. water: { t, rain, rip }. */
    draw(to, w, h, cam, s, gain, water, xray = 0) {
        const { gl, k } = this, [A, M, N] = this.p; this.size(w, h); this.near(s).catch(() => {}); const ok = q => k[q]?.slot?.ok; let i = 0; while (i < k.length - 2 && s > k[i + 1].s) i++; while (i > 0 && !ok(i)) i--; let j = i + 1; while (j < k.length && !ok(j)) j++; if (!ok(i)) i = j; if (j >= k.length) j = i; if (!ok(i)) return; const t = j === i ? 0 : Math.min(1, Math.max(0, (s - k[i].s) / (k[j].s - k[i].s))), use = [k[i], k[j]], W = t * t * (3 - 2 * t);
        gl.useProgram(A.p); gl.uniformMatrix4fv(A.u.vp, false, cam.vp); gl.uniform1fv(A.u.gain, gain); gl.uniform1f(A.u.edge, .04); gl.uniform1f(A.u.xray, xray); PICS.forEach((n, i) => gl.uniform1i(A.u[n], i)); const mix = q => { gl.useProgram(q.p); ['A', 'B', 'C', 'D', 'mir'].forEach((n, i) => gl.uniform1i(q.u[n], i)); gl.uniform1f(q.u.w, W); gl.uniform1f(q.u.xray, xray); };
        const wet = water && use.some(q => q.wet); if (wet) { this.lay(this.M, use, -1); gl.bindFramebuffer(gl.FRAMEBUFFER, this.mir.f); mix(M); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        gl.useProgram(A.p); this.lay(this.T, use, 1); const q = wet ? N : M; mix(q); if (wet) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.mir.t); for (const v of ['F', 'R', 'U']) gl.uniform3fv(q.u[v], cam[v]); gl.uniform3fv(q.u.cam, cam.loc); gl.uniform2fv(q.u.tanv, cam.tan); gl.uniform4fv(q.u.map, cam.map); gl.uniform1f(q.u.t, water.t % 1000); gl.uniform1f(q.u.rain, water.rain); gl.uniform4fv(q.u.rip, water.rip); }
        gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.veil, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    }
    free() {
        const { gl } = this; this.k.forEach(k => { if (k.vao) { gl.deleteVertexArray(k.vao); k.bufs.forEach(b => gl.deleteBuffer(b)); } }); (this.pool || []).forEach(p => PICS.forEach(n => gl.deleteTexture(p[n]))); (this.all || []).forEach(q => { gl.deleteTexture(q.t); gl.deleteTexture(q.m); gl.deleteFramebuffer(q.f); }); (this.zs || []).forEach(z => gl.deleteRenderbuffer(z)); if (this.veil) gl.deleteTexture(this.veil); this.p.forEach(p => gl.deleteProgram(p.p));
    }
}
