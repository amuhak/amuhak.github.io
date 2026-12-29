// Small WebGL2 helpers.
// Offscreen pictures are kept top row first, like the files; only SCREEN turns the right way up.
export const QUAD = `#version 300 es
precision highp float; out vec2 v; void main() { v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0., 1.); }`;
export const SCREEN = QUAD.replace('1.); }', '1.); v.y = 1. - v.y; }');
export function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    const u = {};
    return {
        p, u, check() {
            if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n'));
            for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
            return this;
        },
    };
}
export function texture(gl, filter = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
}
export function upload(gl, image) {
    const t = texture(gl); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image); image.close?.(); return t;
}
/** A canvas that changes, with every smaller size ready (the smallest ones colour the room). Not an sRGB texture: Chrome copies a canvas into one 12 times slower, so ROOM does the conversion. */
export function mirror(gl, canvas) {
    const t = texture(gl), n = Math.floor(Math.log2(Math.max(canvas.width, canvas.height))) + 1; gl.texStorage2D(gl.TEXTURE_2D, n, gl.RGBA8, canvas.width, canvas.height); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameteri(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return { t, refresh() { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas); gl.generateMipmap(gl.TEXTURE_2D); }, free() { gl.deleteTexture(t); } };
}
export function target(gl, w, h, kind = gl.R11F_G11F_B10F) {       // linear light, 4 bytes a pixel
    const t = texture(gl); gl.texStorage2D(gl.TEXTURE_2D, 1, kind, w, h);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h, free() { gl.deleteTexture(t); gl.deleteFramebuffer(f); } };
}
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A camera: tan of the half angles, and the part of that picture the screen shows [w, h, x, y]. */
export function lens({ loc, F }, tan, map, w, h) {
    const R = norm(cross(F, [0, 0, 1])), U = cross(R, F), D = U.map(v => -v), t = [-dot(R, loc), -dot(D, loc), -dot(F, loc)], vp = new Float32Array(16);      // row 0 of every picture is its top, so clip y also points down; z reaches infinity
    const a = 1 / (tan[0] * map[0]), b = (1 - 2 * map[2]) / map[0] - 1, c = 1 / (tan[1] * map[1]), d = (1 - 2 * map[3]) / map[1] - 1, n = .1;
    for (let i = 0; i < 4; i++) { const [x, y, z] = i < 3 ? [R[i], D[i], F[i]] : t; vp.set([a * x + b * z, c * y + d * z, z - (i === 3 ? 2 * n : 0), z], i * 4); }
    return { vp, F, R, U, loc, tan: tan.slice(0, 2), map };
}
