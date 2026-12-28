"""Turn a cleaned street render into web files.  PY scene/pack.py VIEW in.npz [cpu-used=0] -> src/art/street/VIEW-WIDTH/ and VIEW.json
Light layers are stored as log(1 + 80 x) / log(1 + 80 * 12), linear Rec.709; the browser adds them up and applies the same tone curve (src/art/tone.bin)."""
import sys, os, json, subprocess, numpy as np, OpenImageIO as oiio; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import grade, layout; from concurrent.futures import ThreadPoolExecutor
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); K, M = 80.0, 12.0
enc = lambda x: np.log1p(np.clip(x, 0, M) * K) / np.log1p(M * K); dec = lambda e: np.expm1(e * np.log1p(M * K)) / K
TIERS = {'land': (2016, 2688, 4032), 'mid': (1512, 2268), 'port': (1134, 1512)}; OVER = 1.05; DARK = dict(city=.24, name=1.0, **{k: .24 for k in layout.LINKS})
def size(a, w, h=None):
    h = h or round(a.shape[0] * w / a.shape[1])
    if (h, w) == a.shape[:2]: return a.astype('f4')
    b = oiio.ImageBufAlgo.resize(oiio.ImageBuf(np.ascontiguousarray(a, 'f4')), 'lanczos3', 0, roi=oiio.ROI(0, w, 0, h, 0, 1, 0, a.shape[2])); return b.get_pixels(oiio.FLOAT).reshape(h, w, -1)
def write(a, path, crf, speed, kinds=('avif', 'webp')):
    h, w = a.shape[:2]; raw = (np.clip(a, 0, 1) * 65535 + .5).astype('<u2').tobytes(); src = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb48le', '-s', f'{w}x{h}', '-i', '-']; z = {}
    for k in kinds:
        if k == 'avif': o = ['-vf', 'scale=out_color_matrix=bt709:out_range=full:flags=accurate_rnd+full_chroma_int,format=yuv444p10le', '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', str(crf), '-b:v', '0', '-cpu-used', str(speed), '-aom-params', 'enable-chroma-deltaq=1:deltaq-mode=0', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-colorspace', 'bt709', '-color_range', 'pc']
        elif k == 'webp': o = ['-pix_fmt', 'yuv420p', '-c:v', 'libwebp', '-compression_level', '6', '-quality', '92']
        else: o = ['-pix_fmt', 'yuvj444p', '-q:v', '3']
        subprocess.run(src + o + [f'{path}.{k}'], input=raw, check=True); z[k] = os.path.getsize(f'{path}.{k}')
    return os.path.basename(path), z
def mirrored(Z, cam):
    """Distance map for parallax: puddles get the distance of what they reflect."""
    H, W = Z.shape; L, A = np.array(cam['loc']), np.array(cam['aim']); F = A - L; F = F / np.linalg.norm(F); r = np.cross(F, [0, 0, 1]); r /= np.linalg.norm(r); U = np.cross(r, F); a = W / H
    ty = np.tan(np.radians(cam['vfov'] / 2)) if 'vfov' in cam else np.tan(np.radians(cam['hfov'] / 2)) / a; tx = ty * a; x, y = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2); D = F + r * (x * tx)[..., None] + U * (y * ty)[..., None]
    D[..., 2] = np.abs(D[..., 2]); f = D @ F; i = np.clip(((1 - (D @ U) / f / ty) / 2 * H).astype(int), 0, H - 1); j = np.clip((((D @ r) / f / tx + 1) / 2 * W).astype(int), 0, W - 1); return Z[i, j]


def main(view, src, speed=0):
    d = np.load(src); g = {k: d[k].astype('f4') for k in d.files if k[0] != '_'}; q = grade.read(src[:-4] + '_data.exr'); P, Z = q['Position'], q['Depth'][..., 0]; H, W = Z.shape; hit = Z < 1e9; S = {'land': layout.LAND, 'mid': layout.LAND, 'port': layout.PORT}[view]; keys = ['name', *S, *layout.LINKS]; cam = layout.CAMS[view]
    def box(m):
        ys, xs = np.where(m); return None if len(xs) < 30 else [float(xs.min() / W), float(ys.min() / H), float((xs.max() + 1) / W), float((ys.max() + 1) / H)]
    X, Y, V = P[..., 0], P[..., 1], np.where(hit, P[..., 2], 1e6); hot = {}
    for k, s in S.items(): hot[k] = box((np.abs(Y - s[1]) < .45) & (X * s[0] > s[2] - s[4] - .1) & (X * s[0] < s[2] - s[3] + .1) & (V > s[5] - .1) & (V < s[6] + .1))
    for k, s in layout.LINKS.items():
        if view == 'port': hot[k] = box((np.abs(Y - layout.NAME[view]['y']) < .6) & (-X > layout.HANG[k][0] - .1) & (-X < layout.HANG[k][1] + .1) & (V > layout.HANG_Z[0] - .05) & (V < layout.HANG_Z[1] + .05)); continue
        hot[k] = box((Y > s[1] - .1) & (Y < s[2] + .1) & (np.abs(X * s[0] - 14.4) < .35) & (V > s[4] - .1) & (V < s[5] + .1))
    n = layout.NAME[view]; hot['name'] = box((np.abs(Y - n['y']) < .3) & (np.abs(V - n['z']) < n['size'] * .42) & (np.abs(X) < 12.2) & (g['name'].max(-1) > .3))
    road = ((np.abs(V) < .06) & (np.abs(X) < 11.05)).astype('f4'); water = road * np.clip(q['Water'][..., 0], 0, 1); z = np.clip(np.log2(np.clip(np.where(water > .5, mirrored(Z, cam), Z), .25, 1024)) / 10 + .2, 0, 1)
    near = z.copy()      # people and cars reach two pixels past their edge, so the edge moves along with them
    for ax in (0, 1):
        for s in (-1, 1, -1, 1): near = np.minimum(near, np.roll(near, s, ax))
    jobs = []; meta = dict(cam=cam, over=OVER, hot=hot, keys=keys, aspect=W / H, tiers=[])
    for w in TIERS[view]:
        if w > W * 1.01: continue
        o = f'{R}/src/art/street/{view}-{w}'; os.makedirs(o, exist_ok=True); h = round(H * w / W); G = {k: size(v, w) for k, v in g.items()}; meta['tiers'].append([w, h]); Q = lambda *a, **k: jobs.append((a, k))
        Q(enc(G['city']), f'{o}/city', 15, speed)
        for k in keys: Q(enc(size(np.maximum(g[k], 0), w // 2, h // 2)), f'{o}/{k}', 17, speed)
        # sign faces stay sharp: crops of each sign's own layer, shelf-packed
        rows, x, y, rh, at = [], 0, 0, 0, {}; AW = w if view == 'port' else w // 2
        for k in sorted(keys, key=lambda k: hot[k][1] - hot[k][3]):
            b = hot[k]; m = 6 / w; x0, y0, x1, y1 = [int(v) for v in ((b[0] - m) * w, (b[1] - m) * h, (b[2] + m) * w + 1, (b[3] + m) * h + 1)]; x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w), min(y1, h); cw, ch = x1 - x0, y1 - y0
            if x + cw > AW: x = 0; y += rh; rh = 0
            at[k] = (x, y, x0, y0, cw, ch); x += cw; rh = max(rh, ch)
        A = np.zeros((y + rh + (y + rh) % 2, AW, 3), 'f4')
        for k, (ax, ay, x0, y0, cw, ch) in at.items(): A[ay:ay + ch, ax:ax + cw] = G[k][y0:y0 + ch, x0:x0 + cw]
        meta.setdefault('atlas', {})[w] = dict(size=[AW, A.shape[0]], at=at); Q(enc(A), f'{o}/signs', 15, speed)
        q = lambda a: size(a[..., None], w // 2, h // 2); pick = near[((np.arange(h // 2) + .5) * H / (h // 2)).astype(int)][:, ((np.arange(w // 2) + .5) * W / (w // 2)).astype(int)][..., None].astype('f4'); Q(np.concatenate([q(water), pick, q(road)], -1), f'{o}/depth', 12, speed)      # distances are picked, not blended: halfway between a person and the shop there is nothing
        # what a visitor sees before (dark) and without (lit) the script: finished pictures, cropped to the visible frame
        c = lambda a: (lambda p, q: a[p:a.shape[0] - p, q:a.shape[1] - q])(round(h * (1 - 1 / OVER) / 2), round(w * (1 - 1 / OVER) / 2)); dark = grade.tone(c(sum(G[k] * DARK.get(k, 0) for k in G))); lit = grade.tone(c(sum(G.values())))
        Q(dark, f'{o}/dark', 20, speed); Q(lit, f'{o}/lit', 15, speed, kinds=('avif', 'webp', 'jpg') if w == TIERS[view][0] else ('avif', 'webp'))
        if w == TIERS[view][0]: t = size(dark, 24, round(24 * dark.shape[0] / dark.shape[1])); meta['blur'] = ['#%02x%02x%02x' % tuple(int(v * 255 + .5) for v in p) for p in np.clip(t[:: max(1, t.shape[0] // 8), ::3].reshape(-1, 3), 0, 1)]
    if os.environ.get('ONLY'): jobs = [j for j in jobs if os.path.basename(j[0][1]) in os.environ['ONLY'].split(',')]      # ONLY=depth,dark packs just those again
    with ThreadPoolExecutor(5) as ex: res = list(ex.map(lambda q: (q[0][1].split('/')[-2],) + write(*q[0], **q[1]), jobs))
    json.dump(meta, open(f'{R}/src/art/street/{view}.json', 'w'), separators=(',', ':'))
    for t in dict.fromkeys(r[0] for r in res): L = [r for r in res if r[0] == t]; print(t, ' '.join(f'{n}:{z["avif"] // 1000}/{z.get("webp", 0) // 1000}' for _, n, z in L), '| layers KB', sum(z['avif'] for _, n, z in L if n not in ('dark', 'lit')) // 1000)
    print({k: v and [round(q, 3) for q in v] for k, v in hot.items()})
def tone_table(n=17):
    q = np.linspace(0, 1, n); G = np.stack(np.meshgrid(q, q, q, indexing='ij'), -1).reshape(-1, 3); L = np.round(grade.tone(dec(G).astype('f4')[None])[0] * 255).astype('u1').reshape(n, n, n, 3).transpose(2, 1, 0, 3); os.makedirs(f'{R}/src/art', exist_ok=True); L.tofile(f'{R}/src/art/tone.bin')      # red varies fastest, as WebGL wants
if __name__ == '__main__': tone_table(); main(sys.argv[1], sys.argv[2], *map(int, sys.argv[3:4]))
