// Pictures that carry their own geometry, each in two layers: a small one with coarse tiles, there early for the whole street, and a sharp one for where the walker is, laid over it as soon as it is ready. The walk never waits for a sharp one.
//  Each was rendered from a known spot on the street; its flat tiles say how far away everything in it is, so it can be looked at from a little further on. The two nearest to the walker are on the screen, whichever way that walker came, and a third below them where both end too early.
// Puddles are not in the pictures: the street is drawn a second time, upside down below the road, and the water shows that.
import { SCREEN, program, texture } from './gl.js';
import { WAVES } from './shaders.js';
export const SIGNS = ['name', 'post', 'arcade', 'station', 'workshop', 'school', 'jobs', 'raytracing', 'onebrc', 'ghostwriter', 'bridge'];      // the order of the share pictures' channels
const PICS = ['rest', 'own', 'share0', 'share1', 'share2', 'share3', 'water'], BIG = ['rest', 'own'], ALL = [...PICS, 'rest2', 'own2'], PLAIN = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, frame = () => new Promise(r => requestAnimationFrame(r));
/** A file of several: how many, how long each is, then one after the other. */
const cut = a => { const d = new DataView(a), n = d.getUint32(0, true); let o = 4 + 4 * n; return Array.from({ length: n }, (_, i) => { const l = d.getUint32(4 + 4 * i, true); o += l; return a.slice(o - l, o); }); }, blob = b => new Blob([b], { type: 'image/avif' });
const V = `#version 300 es
precision highp float; layout(location = 0) in uvec4 at; layout(location = 1) in vec3 q; uniform mat4 vp; uniform vec3 o, F, R, U; uniform vec2 tanv, size; uniform float flip, level; out vec3 uvz, w; flat out vec3 face;
void main() { float s = float(at.z); vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec2 d = (c - .5) * (s + .7), p = vec2(at.xy) + s * .5 + d; float i = max(q.x + q.y * d.x + q.z * d.y, 1e-4), z = 1. / i; vec2 n = vec2(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2.);
    w = o + z * (F + R * n.x * tanv.x + U * n.y * tanv.y); gl_Position = vp * vec4(w.xy, flip < 0. ? 2. * level - w.z : w.z, 1.); vec2 m = size * .5 - vec2(at.xy) - s * .5; face = -R * q.y * size.x * .5 / tanv.x + U * q.z * size.y * .5 / tanv.y - F * (q.x + dot(q.yz, m)); /* the tile's own plane */ uvz = vec3(p / size, 1.) * z; /* the picture is flat for its own camera, not in the world */ }`;
const P = `#version 300 es
precision highp float; in vec3 uvz, w; layout(location = 0) out vec4 c; layout(location = 1) out vec4 far; uniform sampler2D rest, own, share0, share1, share2, share3, water, rest2, own2; uniform float sharp, gain[12], mine, edge, flip, level, fine, low; uniform vec2 size;
vec3 two(sampler2D a, sampler2D b, vec2 uv) { return sharp <= 0. ? texture(a, uv).rgb : sharp >= 1. ? texture(b, uv).rgb : mix(texture(a, uv).rgb, texture(b, uv).rgb, sharp); }
vec3 dec(vec3 x) { vec3 l = (exp(x * 6.867974) - 1.) / 80.; /* the renders let neon burn brighter in water, and the great lantern at the end of the street half as bright */ return flip < 0. ? l * (w.y < -150. ? .42 : .95 + .95 * smoothstep(1., 3.5, max(l.r, max(l.g, l.b)))) : l; }
void main() {
    if (flip < 0. && w.z < level + .02) discard; vec2 uv = uvz.xy / uvz.z, e = smoothstep(vec2(0.), vec2(edge), min(uv, 1. - uv)); float a = max(e.x * e.y, .004);
    // a tile that spans a letter and the wall far behind it is pulled out like rubber from anywhere but its own camera: gone, and what lies behind it or in the other picture shows
    vec2 gx = dFdx(uv) * size, gy = dFdy(uv) * size; float r = abs(gx.x * gy.y - gx.y * gy.x) / max(length(gx) + length(gy), 1e-6) * fine; if (!(uvz.z > 0.) || isnan(r) || r < (low < 1. ? .06 : .28)) discard; /* seen from its very edge it has no place in the picture at all */ a = low < 1. ? low : a * mix(.004, 1., smoothstep(.28, .5, r));
    // each sign's part of the light goes with its switch, the rest with the city's
    float c0 = gain[0], g = c0 + dot(texture(share0, uv).rgb, vec3(gain[1], gain[2], gain[3]) - c0) + dot(texture(share1, uv).rgb, vec3(gain[4], gain[5], gain[6]) - c0) + dot(texture(share2, uv).rgb, vec3(gain[7], gain[8], gain[9]) - c0) + dot(texture(share3, uv).rg, vec2(gain[10], gain[11]) - c0);
    c = vec4((g * dec(two(rest, rest2, uv)) + mine * dec(two(own, own2, uv))) * a, a);
    float z = 1. / gl_FragCoord.w, wet = texture(water, uv).g; far = vec4(smoothstep(8., 60., z) * smoothstep(.1, .3 + z * .01, w.z) /* mist hangs far away and off the road, as in the still */, w.z > .12 ? min(1., 2. / z) : 0., abs(w.x) < 11.04 ? (w.z < .06 ? 1. : 0.) : w.z > .1 && w.z < .2 && abs(w.x) < 18. ? .75 : 0. /* splashes: on the road, and a step higher on the pavement */, wet);
}`;
// Seen through: the bare model, coloured by which way it faces. A wave of it runs down the street.
const N = `#version 300 es
precision highp float; in vec3 uvz, w; flat in vec3 face; layout(location = 0) out vec4 c; layout(location = 1) out vec4 far; uniform float edge, xray, low;
void main() { vec2 uv = uvz.xy / uvz.z, e = smoothstep(vec2(0.), vec2(edge), min(uv, 1. - uv)); float a = low < 1. ? low : max(e.x * e.y, .004), z = 1. / gl_FragCoord.w; c = vec4((z > 900. ? vec3(.035, .035, .06) : normalize(face * face * face / pow(max(dot(face, face), 1e-12), 1.5) + 1e-9 /* a wall's tiles agree better this way: small tilts shrink */).xzy * .5 + .5) * a, a); far = vec4(0., min(1., 2. / z), 0., smoothstep(0., .1, xray * 1.12 - 1. + exp(-z / 45.))); }`;
const SHOW = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D C, W; uniform float all; void main() { float k = max(texture(W, v).a, all); o = vec4(texture(C, v).rgb * .85 + vec3(.35, .75, .9) * k * (1. - k) * 2.5, k); }`;
const MIX = (wet) => `#version 300 es
precision highp float; in vec2 v; layout(location = 0) out vec4 o; layout(location = 1) out vec4 far; uniform sampler2D A, B, C, D, mir; uniform float w, t, rain, level; uniform vec4 rip[10], map; uniform vec3 cam, F, R, U; uniform vec2 tanv;
${wet ? WAVES : ''}
// what neither picture saw lies behind something: from what is round about, the far things, not the bright letters in front
vec4 fill(vec2 p) {
    vec4 s = vec4(0.); vec2 u = 1. / vec2(textureSize(A, 0)); for (float l = 3.; l < 50.; l *= 1.7) for (float i = 0.; i < 8.; i++) { vec2 q = p + vec2(cos(i * .785 + l), sin(i * .785 + l)) * l * u; vec4 a = textureLod(A, q, 0.), b = textureLod(B, q, 0.); if (a.a > .3) s += vec4(a.rgb / a.a, 1.) * exp(-50. * textureLod(C, q, 0.).g) / l; if (b.a > .3) s += vec4(b.rgb / b.a, 1.) * exp(-50. * textureLod(D, q, 0.).g) / l; }
    if (s.a > 1e-12) return s / s.a; for (float l = 1.; l < 9.; l++) { s = textureLod(A, p, l) + textureLod(B, p, l); if (s.a > .25) break; } return s;
}
void main() {
    // close to something a picture could not see behind, lean on the other one, so no edge shows
    vec4 a = texture(A, v), b = texture(B, v), fa = texture(C, v), fb = texture(D, v); float W = w, x = a.a * (1. - W) * max(smoothstep(.45, 1., textureLod(A, v, 4.).a), .02), y = b.a * W * max(smoothstep(.45, 1., textureLod(B, v, 4.).a), .02);
    // one picture sees somebody whom the other one missed: the nearer thing is there
    if (a.a > 0. && b.a > 0.) { y *= mix(1., .001, smoothstep(.04, .10, fa.g - fb.g * 1.25) * smoothstep(.05, .3, a.a)); x *= mix(1., .001, smoothstep(.04, .10, fb.g - fa.g * 1.25) * smoothstep(.05, .3, b.a)); /* not where it is only stretched */ }
    far = (fa * x + fb * y) / max(x + y, 1e-6); vec4 s = (a.a > 0. ? a / a.a * x : vec4(0.)) + (b.a > 0. ? b / b.a * y : vec4(0.)); if (s.a < 1e-6) { s = a + b; if (s.a < .003) s = fill(v); } o = vec4(s.rgb / max(s.a, 1e-5), 1.);
${wet ? `
    if (far.a > .004) {
        vec2 p = (v * map.xy + map.zw) * 2. - 1.; vec3 d = normalize(F + R * p.x * tanv.x - U * p.y * tanv.y); float k = (cam.z - level) / max(-d.z, 1e-4); vec2 s = slope(cam.xy + d.xy * k, k); s.y += (noise(vec2(v.x * 260., v.y * 900. - t * 1.6)) - .5) * .0025 * smoothstep(2., 14., k);
        vec3 n = normalize(vec3(-s, 1.)), r = reflect(d, n); r.z = -max(r.z, 2e-3); float z = max(dot(r, F), 1e-3); vec2 q = vec2(dot(r, R), -dot(r, U)) / z / tanv * .5 + .5; q = (q - map.zw) / map.xy;
        float c = max(dot(-d, n), .01), h = sqrt(.8496 + c * c), f = (c - h) / (c + h), l = (h - 1.8496 * c) / (h + 1.8496 * c); o.rgb += texture(mir, clamp(q, vec2(.002), vec2(.998))).rgb * .5 * (f * f + l * l) * far.a;
    }` : ''}
}`;
/** Rows y to `to` of a picture into the texture that is bound. */
const strip = (gl, m, w, y, to) => {
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (m.px) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, to - y, gl.RGBA, gl.UNSIGNED_BYTE, m.px, y * w * 4); return; }
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, to - y, gl.RGBA, gl.UNSIGNED_BYTE, m); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
};
const far = (k, p, slack) => { const a = Math.acos(Math.min(1, k.F[0] * p[3] + k.F[1] * p[4] + k.F[2] * p[5])); return Math.hypot(k.loc[0] - p[0], k.loc[1] - p[1], k.loc[2] - p[2]) + 3.5 * a + 14 * Math.max(0, a - slack); };      // metres, how far one would have to turn, and how much of the view this picture would miss
// Points round the edge of the screen, closest together low down, where the road is near; of each, how far outside a picture it lies.
const RIM = [...[-1, -.8, -.55, -.3, 0, .4, .8, 1].flatMap(v => [[-1, v], [1, v]]), [0, -1], [0, 1], [-.5, -1], [.5, -1]];
const rim = (p, tan, map = [1, 1, 0, 0]) => {
    const l = Math.hypot(p[3], p[4]) || 1, n = Math.hypot(p[3], p[4], p[5]) || 1, F = [p[3] / n, p[4] / n, p[5] / n], R = [p[4] / l, -p[3] / l, 0], U = [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
    return RIM.map(([x, y]) => { const u = (x + 1) * map[0] + 2 * map[2] - 1, v = 1 - (1 - y) * map[1] - 2 * map[3], d = F.map((f, i) => f + R[i] * u * tan[0] + U[i] * v * tan[1]); let t = 60; if (d[2] < 0) t = Math.min(t, -p[2] / d[2]); if (d[0]) t = Math.min(t, ((d[0] > 0 ? 17 : -17) - p[0]) / d[0]); /* the road, or a front */ t = Math.max(t, .1); return [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t]; });
};
const out = (k, pts) => pts.map(q => { const x = q[0] - k.loc[0], y = q[1] - k.loc[1], z = q[2] - k.loc[2], on = a => x * a[0] + y * a[1] + z * a[2], w = on(k.F); return w < .05 ? 1 : Math.min(1, Math.max(0, Math.abs(on(k.R)) / w / k.tan[0] - .97, Math.abs(on(k.U)) / w / k.tan[1] - .97)); });
export class Keys {
    /** meta: keys.json. fetched(name) -> the file as an ArrayBuffer. room, big: how many small and how many sharp pictures fit in graphics memory. */
    constructor(gl, quad, meta, fetched, room = 8, big = 3) {
        Object.assign(this, { gl, meta, fetched, slack: .23, k: meta.keys.map(q => ({ ...q })), queue: [], busy: 0, pool: Array.from({ length: room }, () => ({ i: -1 })), bigs: Array.from({ length: big }, () => ({ i: null })) }); this.p = [program(gl, V, P), program(gl, quad, MIX(false)), program(gl, quad, MIX(true)), program(gl, V, N), program(gl, SCREEN, SHOW)]; this.p.forEach(p => p.check());
        this.none = texture(gl, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const wait = this.wait = new Map(); this.unzip = new Worker(new URL('./tiles.js', import.meta.url)); this.unzip.onmessage = ({ data: d }) => { const [ok, no] = wait.get(d.id); wait.delete(d.id); d.error ? no(new Error(d.error)) : ok(d); };
    }
    /** A picture, ready for the graphics card: in Firefox its bare points, made by a worker. */
    open(blob) {
        if (!('mozInnerScreenX' in window) || this.plainly) return createImageBitmap(blob, PLAIN); const w = this.opener ??= Object.assign(new Worker(new URL('./pixels.js', import.meta.url)), { jobs: new Map(), n: 0, onmessage({ data: d }) { const [ok, no] = this.jobs.get(d.id); this.jobs.delete(d.id); d.error ? no(new Error(d.error)) : ok({ px: new Uint8Array(d.buffer), close() { this.px = null; } }); } });
        return new Promise((ok, no) => { if (this.dead) return no(new Error('gone')); w.jobs.set(++w.n, [ok, no]); w.postMessage({ id: w.n, blob }); }).catch(e => { if (this.dead) throw e; this.plainly = true; return createImageBitmap(blob, PLAIN); });
    }
    /** The pictures nearest to a place [x, y, z, looking x, y, z], nearest first. */
    nearest(p, n = 3, of = this.k) { return of.map(k => [far(k, p, this.slack), k]).sort((a, b) => a[0] - b[0]).slice(0, n); }
    /** The two pictures for a place, and the one that shows what both of them miss of it, if anything. L: pictures with their measure, nearest first. */
    under(p, L, cam = this.cam) {
        if (L.length < 3 || !cam) return null; const P = rim(p, cam.tan, cam.map), a = out(L[0][1], P), b = out(L[1][1], P), h = a.map((v, i) => Math.min(v, b[i])), all = h.reduce((x, y) => x + y); if (all < .02) return null; let best = all - .01, got = null;
        for (const [d, k] of L.slice(2, 14)) { if (d > 14) break; const o = out(k, P), m = h.reduce((x, v, i) => x + Math.min(v, o[i]), d * .01); if (m < best) { best = m; got = k; } } return got;
    }
    /** Places the walker will come to, soonest first. The two nearest pictures come first, then every third on the way, so there is something for everywhere soon; then the rest, and the whole street the same way. Of the ways into the shops those far behind are let go; what the next plan would ask for again stays. */
    plan(places) {
        const spread = L => [...L.filter((_, i) => !(i % 3)), ...L.filter((_, i) => i % 3)], L = [...new Set(places.flatMap((p, i) => this.nearest(p, i ? 1 : 2).map(q => q[1])))]; this.queue = [...new Set([...L.slice(0, 2), ...spread(L.slice(2)), ...spread(this.k.filter(k => k.way === 'main'))])].filter(k => !k.loaded && !k.coming);
        const held = this.k.filter(k => k.loaded && !k.slot && k.way !== 'main' && !L.includes(k)); if (held.length > 40) for (const [, k] of this.nearest(places[0], 99, held).slice(40)) this.drop(k); this.next = L.filter(k => k.sharp).slice(0, 5); this.pump();
    }
    pump() {
        const run = job => { this.busy++; job.catch(e => { if (!this.dead) console.warn('A picture of the walk is missing.', e); }).finally(() => { this.busy--; this.pump(); }); }; while (this.busy < 4 && this.queue.length && !this.dead) run(this.fetch(this.queue.shift()));
        if (!this.busy && !this.dead) { const k = this.next?.find(k => !k.fine && !k.lost); if (k) run(this.refine(k)); }      // the sharp ones come when nothing small is missing any more
    }
    /** A picture's tiles, as the graphics card wants them. */
    async mesh(id, zip) {
        const q = await new Promise((ok, no) => { if (this.dead) return no(new Error('gone')); this.wait.set(id, [ok, no]); this.unzip.postMessage({ id, zip }, [zip]); }); if (this.dead) return null; const { gl } = this, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        const buf = (d, l, int) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); int ? gl.vertexAttribIPointer(l, 4, gl.UNSIGNED_SHORT, 0, 0) : gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, 1); return b; }, bufs = [buf(q.at, 0, true), buf(q.q, 1)]; gl.bindVertexArray(this.plain ??= gl.createVertexArray()); return { vao, bufs, n: q.n };
    }
    unmesh(m) { if (m) { this.gl.deleteVertexArray(m.vao); m.bufs.forEach(b => this.gl.deleteBuffer(b)); } }
    fetch(k) {
        return k.loaded ? Promise.resolve() : k.coming ??= (async () => { const [zip, ...f] = cut(await this.fetched(k.name)), m = await this.mesh(k.name, zip); if (!m) return; k.pics = Object.fromEntries(k.has.map((t, i) => [t, blob(f[i])])); k.mesh = m; k.loaded = true; })().finally(() => { k.coming = null; });
    }
    async refine(k) {
        try { const [zip, ...f] = cut(await this.fetched(`${k.name}-sharp`)), m = await this.mesh(`${k.name}-sharp`, zip); if (m) k.fine = { ...m, pics: Object.fromEntries(k.sharp.map((t, i) => [t, blob(f[i])])) }; } catch (e) { k.lost = true; throw e; }
        const held = this.k.filter(q => q.fine && !q.big && !this.next.includes(q)); if (held.length > 3) for (const [, q] of this.nearest([...k.loc, ...k.F], 99, held).slice(3)) this.blunt(q);
    }
    blunt(k) { this.unmesh(k.fine); k.fine = null; if (k.big) { k.big.i = null; k.big = null; } }
    drop(k) { this.blunt(k); this.unmesh(k.mesh); k.mesh = k.pics = null; k.loaded = false; }
    /** The sharp layer for these places, one picture after the other and a strip a frame, so no frame is late for it. */
    async clear(places) {
        if (this.grinding || this.dead) return; const want = []; places.forEach((p, i) => this.nearest(p, i ? 1 : 2).forEach(([, k]) => want.includes(k) || want.push(k))); const k = want.slice(0, this.bigs.length).find(k => k.fine && !k.big && k.slot?.ok), free = k && (this.bigs.find(b => !b.i) || this.bigs.find(b => !want.includes(b.i))); if (!free) return; this.grinding = true;
        try {
            if (free.i) free.i.big = null; Object.assign(free, { i: k, ok: false }); const { gl } = this;
            for (const t of k.sharp) {
                const [w, h] = this.meta.big[t], m = await this.open(k.fine.pics[t]), n = Math.max(1, Math.round(w * h / 1e6));
                for (let i = 0; i < n; i++) {
                    const y = Math.round(h * i / n); await frame(); if (this.dead || free.i !== k) { m.close(); return; } gl.activeTexture(gl.TEXTURE0);
                    if (!free[t]) { free[t] = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); this.crisp(); } else gl.bindTexture(gl.TEXTURE_2D, free[t]); strip(gl, m, w, y, Math.round(h * (i + 1) / n));
                } m.close(); await frame(); if (this.dead) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, free[t]); gl.generateMipmap(gl.TEXTURE_2D);
            }
            if (k.fine && free.i === k) { k.big = free; free.ok = true; free.since = performance.now(); } else free.i = null;
        } catch (e) { free.i = null; k.lost = true; this.blunt(k); console.warn('A sharp picture of the walk would not open.', e); } finally { this.grinding = false; }
    }
    crisp() { const { gl } = this; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameteri(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    /** Is this picture on the screen? */
    held(k) { return this.use?.includes(k) || this.below === k; }
    /** Decode what these places need, the first place first. */
    near(places) {
        const { gl, pool } = this, want = []; let going = pool.filter(p => p.busy).length; for (const p of places) { const L = this.nearest(p, 14); for (const k of [L[0]?.[1], L[1]?.[1], this.under(p, L)]) if (k && want.length < pool.length && !want.includes(k)) want.push(k); } this.wanted = want;
        return Promise.all(want.map((k, at) => {
            if (k.slot) return k.slot.job; if (k.loaded && going > 2) return null; /* three at a time, so that a phone never opens what is already behind it before what comes next; the walk asks again all the time */ if (!k.loaded) return this.fetch(k).then(() => { if (!this.dead && this.wanted.includes(k)) return this.near(places); }); const free = pool.find(p => p.i < 0) || pool.find(p => !p.busy && !want.includes(p.i) && !this.held(p.i)) || want.slice(at + 1).reverse().map(q => q.slot).find(p => p && !p.busy && !this.held(p.i)); if (!free) return null;      // no place left: the picture needed last makes room, or the walk would wait for ever
            if (free.i !== -1) free.i.slot = null; going++; Object.assign(free, { i: k, ok: false, busy: true }); k.slot = free;
            return free.job = Promise.all(k.has.map(n => this.open(k.pics[n]))).then(async m => {
                for (const [i, n] of k.has.entries()) {
                    if (this.dead) return; const [w, h] = this.meta.px[n], big = BIG.includes(n); gl.activeTexture(gl.TEXTURE0);
                    if (!free[n]) { free[n] = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, big ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h); if (big) this.crisp(); } else gl.bindTexture(gl.TEXTURE_2D, free[n]);
                    for (let y = 0, n = Math.max(1, Math.round(w * h / 1.1e6)), j = 1; j <= n; j++) { const to = Math.round(h * j / n); if (j > 1) { await frame(); if (this.dead) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, free[k.has[i]]); } strip(gl, m[i], w, y, to); y = to; } /* a strip a frame */ if (big) gl.generateMipmap(gl.TEXTURE_2D); m[i].close(); await new Promise(r => setTimeout(r, n === 'rest' ? 12 : 0));
                } free.ok = true; free.busy = false; free.since = performance.now();
            }).catch(e => { Object.assign(free, { i: -1, busy: false }); k.slot = null; throw e; });
        }));
    }
    /** Is everything here that this place needs? */
    has(p) { return this.nearest(p, 2).every(([, k]) => k.slot?.ok); }
    /** How much worse the best picture that is here is than the best there is, in metres. */
    lag(p) { const got = this.nearest(p, 1, this.pool.filter(q => q.ok).map(q => q.i))[0]; return got ? got[0] - this.nearest(p, 1)[0][0] : 9; }
    /** How much more of the view from here is empty than it would be with every picture there: 0 is nothing, 8 a whole side. */
    empty(p) {
        const cam = this.cam; if (!cam) return 0; const P = rim(p, cam.tan, cam.map), gap = L => { const u = this.under(p, L), O = [L[0], L[1], u && [0, u]].filter(Boolean).map(q => out(q[1], P)); return P.reduce((s, _, i) => s + Math.min(...O.map(o => o[i])), 0); }, got = this.nearest(p, 14, this.pool.filter(q => q.ok).map(q => q.i)); return got.length ? Math.max(0, gap(got) - gap(this.nearest(p, 14))) : 0;
    }
    /** Colour with every smaller size, and what is needed to know about each point beside it. */
    pair(w, h, z) {
        const { gl } = this, tex = (fmt, n) => { const t = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, n, fmt, w, h); if (n > 1) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; }, t = tex(gl.RGBA16F, z ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1), m = tex(gl.RGBA8, 1), f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, m, 0); if (z) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return { t, m, f };
    }
    size(w, h) {
        const { gl } = this; if (this.w === w && this.h === h) return; Object.assign(this, { w, h }); (this.all || []).forEach(q => { gl.deleteTexture(q.t); gl.deleteTexture(q.m); gl.deleteFramebuffer(q.f); if (q.g) gl.deleteFramebuffer(q.g); }); (this.zs || []).forEach(z => gl.deleteRenderbuffer(z)); if (this.veil) gl.deleteTexture(this.veil); this.all = []; this.zs = [];
        const set = (w, h) => { const z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); this.zs.push(z); const T = [this.pair(w, h, z), this.pair(w, h, z)]; this.all.push(...T); return Object.assign(T, { w, h }); };
        this.T = set(w, h); this.M = set(w + 1 >> 1, h + 1 >> 1); this.mir = this.pair(this.M.w, this.M.h); this.all.push(this.mir); this.mir.g = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.mir.g); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.mir.t, 0); this.xr = this.pair(w, h); this.all.push(this.xr); this.veil = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    }
    /** Both pictures, drawn from their tiles into the pair T: as they are, or mirrored in the road. */
    lay(T, use, flip, A = this.p[0], level = 0) {
        const { gl } = this; gl.useProgram(A.p); gl.uniform1f(A.u.flip, flip); gl.uniform1f(A.u.level, level); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, T.w, T.h);
        const put = (c, low) => { gl.uniform1f(A.u.low, low); for (const v of ['F', 'R', 'U']) gl.uniform3fv(A.u[v], c[v]); gl.uniform3fv(A.u.o, c.loc); gl.uniform2fv(A.u.tanv, c.tan); gl.uniform2fv(A.u.size, this.meta.size); if (A.u.fine) gl.uniform1f(A.u.fine, 2 * T.w / this.cam.tan[0] / (this.cam.map?.[0] ?? 1) / this.meta.size[0] * c.tan[0]); if (A.u.mine) gl.uniform1f(A.u.mine, this.gain[SIGNS.indexOf(c.way) + 1] || 0); const b = c.big?.ok ? c.big : null, m = b ? c.fine : c.mesh; if (A.u.sharp) gl.uniform1f(A.u.sharp, b && c.sharp.length ? Math.min(1, (performance.now() - b.since) / 350) : 0);
            ALL.forEach((p, i) => { if (!(p in A.u)) return; gl.activeTexture(gl.TEXTURE0 + i); const t = p.slice(0, -1); gl.bindTexture(gl.TEXTURE_2D, i < PICS.length ? c.has.includes(p) ? c.slot[p] : this.none : b && c.sharp.includes(t) ? b[t] : this.none); }); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m.n); };
        use.forEach((c, n) => { gl.bindFramebuffer(gl.FRAMEBUFFER, T[n].f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (!n && this.below?.slot?.ok) { put(this.below, .004); gl.clear(gl.DEPTH_BUFFER_BIT); } put(c, 1); });      // the third counts for next to nothing: it shows where the others are empty
        gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.plain); T.forEach((q, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, q.t); gl.generateMipmap(gl.TEXTURE_2D); gl.activeTexture(gl.TEXTURE2 + n); gl.bindTexture(gl.TEXTURE_2D, q.m); });
    }
    /** Draw into framebuffer `to` (linear light) as seen by `cam`. gain: the city's light, then each of SIGNS. water: { t, rain, rip, guest }; guest(framebuffer, w, h, nearness, level) adds to what the puddles show. */
    draw(to, w, h, cam, gain, water, xray = 0) {
        const { gl } = this, [A, M, N, X] = this.p, here = [...cam.loc, ...cam.F]; this.size(w, h); this.gain = gain; this.cam = cam; const now = performance.now(), L = this.pool.filter(p => p.ok).map(p => [far(p.i, here, this.slack) + 5 * Math.max(0, 1 - (now - p.since) / 450), p.i]).sort((a, b) => a[0] - b[0]), [a, b, c] = L;      // a picture that has only just come in fades in
        if (!a) return; this.level = Math.abs(cam.loc[0]) > 11.04 ? .15 : 0;
        // the second picture fades out before a third takes its place
        const e = 1e-4, D = c ? c[0] : (b || a)[0] * 1.6 + e, x = (1 - a[0] / (D + e)) / (a[0] + e), y = b ? Math.max(0, 1 - b[0] / (D + e)) / (b[0] + e) : 0, W = y / (x + y + 1e-9), use = [a[1], (b || a)[1]], level = this.level; this.use = use; this.below = this.under(here, L, cam) || (c && c[0] < 4 && this.deep && here[1] < this.deep[0] && here[1] > this.deep[1] ? c[1] : null);
        gl.useProgram(A.p); gl.uniformMatrix4fv(A.u.vp, false, cam.vp); gl.uniform1fv(A.u.gain, gain); gl.uniform1f(A.u.edge, .04); gl.uniform1f(A.u.level, level); ALL.forEach((n, i) => { if (n in A.u) gl.uniform1i(A.u[n], i); }); const mix = q => { gl.useProgram(q.p); ['A', 'B', 'C', 'D', 'mir'].forEach((n, i) => gl.uniform1i(q.u[n], i)); gl.uniform1f(q.u.w, W); };
        this.seen = xray; if (xray > 0) { gl.useProgram(X.p); gl.uniformMatrix4fv(X.u.vp, false, cam.vp); gl.uniform1f(X.u.edge, .04); gl.uniform1f(X.u.xray, xray); this.lay(this.T, use, 1, X); gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, this.xr.f); mix(M); gl.drawArrays(gl.TRIANGLES, 0, 3); if (xray > .985) return; gl.useProgram(A.p); }      // nothing of the lit street is left to see
        const wet = water && use.some(q => q.wet); if (wet) { this.lay(this.M, use, -1, A, level); gl.bindFramebuffer(gl.FRAMEBUFFER, this.mir.f); mix(M); gl.drawArrays(gl.TRIANGLES, 0, 3); if (water.guest) { water.guest(this.mir.g, this.M.w, this.M.h, this.mir.m, level); gl.bindVertexArray(this.plain); } }
        gl.useProgram(A.p); this.lay(this.T, use, 1); const q = wet ? N : M; mix(q); if (wet) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.mir.t); for (const v of ['F', 'R', 'U']) gl.uniform3fv(q.u[v], cam[v]); gl.uniform3fv(q.u.cam, cam.loc); gl.uniform2fv(q.u.tanv, cam.tan); gl.uniform4fv(q.u.map, cam.map); gl.uniform1f(q.u.t, water.t % 1000); gl.uniform1f(q.u.rain, water.rain); gl.uniform1f(q.u.level, level); gl.uniform4fv(q.u.rip, water.rip); }
        gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.veil, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    }
    /** Lay the bare model over the finished picture. */
    show() { const { gl } = this, q = this.p[4]; if (!this.seen) return; gl.useProgram(q.p); gl.uniform1f(q.u.all, this.seen > .985 ? 1 : 0); [[this.xr.t, 'C'], [this.xr.m, 'W']].forEach(([t, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(q.u[n], i); }); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); }
    free() {
        this.dead = true; this.unzip.terminate(); this.opener?.terminate(); const { gl } = this; this.k.forEach(k => { if (k.mesh) this.drop(k); }); gl.deleteTexture(this.none); [...this.pool, ...this.bigs].forEach(p => PICS.forEach(n => p[n] && gl.deleteTexture(p[n]))); (this.all || []).forEach(q => { gl.deleteTexture(q.t); gl.deleteTexture(q.m); gl.deleteFramebuffer(q.f); }); (this.zs || []).forEach(z => gl.deleteRenderbuffer(z)); if (this.veil) gl.deleteTexture(this.veil); this.p.forEach(p => gl.deleteProgram(p.p));
    }
}
