// Off the main thread: pressed cork, a few thousand pinholes, and paler patches where old notices hung.
postMessage(0); onmessage = ({ data: { w, h, slots } }) => {
    let s = 5; const r = () => (s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), ((s ^ s >>> 14) >>> 0) / 4294967296);
    const c = 4.6, gw = Math.ceil(w / c) + 3, gh = Math.ceil(h / c) + 3, px = new Float32Array(gw * gh), py = new Float32Array(gw * gh), tone = new Float32Array(gw * gh); for (let i = 0; i < gw * gh; i++) { px[i] = r(); py[i] = r(); const t = r(); tone[i] = t < .045 ? -.8 + r() * .3 : t > .9 ? .3 + r() * .25 : (r() - .5) * .42; }
    const cloud = k => { const W = Math.ceil(w / k) + 2, v = Float32Array.from({ length: W * (Math.ceil(h / k) + 2) }, r), f = t => t * t * (3 - 2 * t); return (x, y) => { const X = x / k | 0, Y = y / k | 0, a = f(x / k - X), b = f(y / k - Y), i = Y * W + X; return (v[i] * (1 - a) + v[i + 1] * a) * (1 - b) + (v[i + W] * (1 - a) + v[i + W + 1] * a) * b - .5; }; }, big = cloud(330), mid = cloud(46), wob = cloud(4);
    const img = new ImageData(w, h), d = new Uint32Array(img.data.buffer);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const X = x + wob(x, y) * 4, Y = y + wob(y % h, x % h) * 4, cx = Math.floor(X / c) + 1, cy = Math.floor(Y / c) + 1; let a = 99, b = 99, t = 0;
        for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const q = Math.max(0, Math.min(gh - 1, cy + j)) * gw + Math.max(0, Math.min(gw - 1, cx + k)), e = (cx + k - 1 + px[q]) - X / c, f = (cy + j - 1 + py[q]) - Y / c, n = e * e + f * f; if (n < a) { b = a; a = n; t = tone[q]; } else if (n < b) b = n; }
        const edge = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 2.2), v = .58 + t * .42 * (.35 + .65 * edge) - (1 - edge) * .07 + big(x, y) * .16 + mid(x, y) * .12 + (r() - .5) * .13, warm = t < -.3 ? .84 : 1;
        d[i] = 0xff000000 | Math.max(0, Math.min(255, 82 * v * warm)) << 16 | Math.max(0, Math.min(255, 113 * v)) << 8 | Math.max(0, Math.min(255, 152 * v));
    }
    const cv = new OffscreenCanvas(w, h), g = cv.getContext('2d'); g.putImageData(img, 0, 0);
    for (const [x, y, sw, sh, a] of slots) { g.save(); g.translate(x + (r() - .5) * 50, y + (r() - .5) * 46); g.rotate(-a * .03); g.fillStyle = 'rgba(214,170,120,.13)'; g.fillRect(-sw / 2, -sh / 2, sw, sh); g.strokeStyle = 'rgba(40,24,12,.12)'; g.lineWidth = 2; g.strokeRect(-sw / 2, -sh / 2, sw, sh); g.restore(); }
    for (let i = 0; i < 900; i++) { const x = r() * w, y = r() * h; g.fillStyle = 'rgba(24,13,6,.75)'; g.beginPath(); g.arc(x, y, .9 + r() * .9, 0, 7); g.fill(); g.fillStyle = 'rgba(230,190,140,.25)'; g.fillRect(x - 1, y + 1.6, 2, 1); }
    for (let i = 0; i < 22; i++) { g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 2, 17, 2); g.fillStyle = '#8f8c86'; g.fillRect(0, 0, 17, 1.8); g.restore(); }
    const out = cv.transferToImageBitmap(); postMessage(out, [out]);
};
