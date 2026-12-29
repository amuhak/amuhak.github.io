"""PY scene/blocks.py SRC OUT [cm=4] [levels=2] : a piece of the street cut into blocks with textures of their own, as photo mode will load the whole of it (src/live/blocks.js).
A stand-in: mesh and pictures are those that scene/live.py left in SRC for today's one standpoint. Everything from charts() on is what the real recording needs too, with better pictures.
A block's file (gzip), whole numbers in planes of bytes, low bytes first: points x y z (differences, 2 bytes), corners (steps back from the newest point, 3 bytes), then a row for each of: chart (difference, 2 bytes), glow r g b, roughness, marks (1: its glow is among the lamps, 2: a sign); then nine 32 bit floats a chart: u = dot(U, x) + U.w, v likewise, and the page. Panes of glass come last."""
import sys, os, json, gzip, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import numpy as np, OpenEXR; from numba import njit; from PIL import Image; from concurrent.futures import ThreadPoolExecutor
S, OUT = sys.argv[1:3]; CM = float(sys.argv[3]) if len(sys.argv) > 3 else 4.; LEVELS = int(sys.argv[4]) if len(sys.argv) > 4 else 2; A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art/live'); V = json.load(open(f'{A}/view.json')); J = json.load(open(f'{S}/mesh.json')); Z = np.load(f'{S}/mesh.npz'); PAGE, LONG = 1024, 16; SIDE = 1000; os.makedirs(OUT, exist_ok=True)
K = np.log1p(960.); enc = lambda x: np.log1p(np.clip(x, 0, 12) * 80) / K; dec = lambda e: np.expm1(e * K) / 80; lum = lambda c: c @ np.array([.2126, .7152, .0722]); SIGN = lambda n: n[:2] in ('b_', 'g_', 'n_', 't_') or n.startswith('name_fill')
Y = [-45, -29, -13]; BOX = np.array([[-19.5, Y[0], -.5], [19.5, Y[-1], 15.]]); mats = [J['mats'][str(i)] for i in range(len(J['mats']))]; IS = {k: np.array([bool(f(m)) for m in mats]) for k, f in dict(glass=lambda m: m['glass'], sign=lambda m: SIGN(m['name'])).items()}; METAL = np.array([m['metal'] for m in mats])

# ---- the mesh of that piece, and what each triangle is on average (as live_pack.py found it)
P, X = Z['P'].astype('f8'), Z['X']; lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); lo[2] = max(lo[2], -3); q = np.clip(np.round((P - lo) / ((hi - lo) / 65535)), 0, 65535).astype('i8'); G = (q.sum(1) // 3) >> 6
def curve(G, n=10): c = np.zeros(len(G), 'i8'); [np.bitwise_or(c, ((G[:, a] >> b) & 1) << (3 * b + a), out=c) for b in range(n) for a in range(3)]; return c
key = q @ np.array([1 << 32, 1 << 16, 1]); bad = (key[:, 0] == key[:, 1]) | (key[:, 1] == key[:, 2]) | (key[:, 0] == key[:, 2]); o = np.lexsort((curve(G), IS['glass'][X])); o = o[~bad[o]]; m = V['tris']; assert len(o) == m; own = np.frombuffer(gzip.open(f'{A}/mesh.bin').read(), 'u1')[6 * V['points'] + 9 * m:].reshape(7, m) / 255; P, X = P[o], X[o]; ALB, GLOW, ROUGH = own[:3].T ** 2, dec(own[3:6].T), own[6]
c = P.mean(1); k = ((c > BOX[0]) & (c < BOX[1])).all(1); P, X, ALB, GLOW, ROUGH = P[k], X[k], ALB[k], GLOW[k], ROUGH[k]
kerb = [i for i, m in enumerate(mats) if m['name'] == 'kerb'][0]; slab = np.array([[[[s * a, y0, .15], [s * b, y0, .15], [s * a, y1, .15]], [[s * b, y1, .15], [s * a, y1, .15], [s * b, y0, .15]]] for s in (-1, 1) for a, b in ((11.15, 14.4), (14.4, 17.6)) for y0, y1 in zip(Y, Y[1:])]).reshape(-1, 3, 3)      # the pavement that today's mesh lacks
n = len(slab); P = np.concatenate([P, slab]); X = np.concatenate([X, np.full(n, kerb)]); ALB = np.concatenate([ALB, np.full((n, 3), .14)]); GLOW = np.concatenate([GLOW, np.zeros((n, 3))]); ROUGH = np.concatenate([ROUGH, np.full(n, .5)])

# ---- the recorded pictures
def shot(q):
    f = OpenEXR.File(f'{S}/{q["name"]}.exr'); g = lambda n: next(p for p in f.parts if p.name() == f'ViewLayer.{n}').channels; one = lambda n: next(iter(g(n).values())).pixels; nn = g('Normal'); d = dict(z=one('Depth'), col=one('Diffuse Color')[..., :3], gls=one('Glossy Color')[..., :3], em=np.minimum(one('Emission')[..., :3], 60), mat=np.clip(one('mat')[..., :3], 0, 1), n=np.stack([next(v for k, v in nn.items() if k.endswith(f'.{a}')).pixels for a in 'XYZ'], -1)); d = {k: v.astype('f4') for k, v in d.items()}
    o_, a = np.array(q['loc'], float), np.array(q['aim'], float); F = (a - o_) / np.linalg.norm(a - o_); R = np.cross(F, [0, 0, 1]); R /= np.linalg.norm(R); return dict(d, o=o_, F=F, R=R, U=np.cross(R, F), tx=math.tan(math.radians(q['hfov'] / 2)))
cams = [q for q in json.load(open(f'{S}/cams.json')) if Y[0] - 14 < q['loc'][1] < Y[-1] + 14]; cams[0].update(loc=V['eye'], aim=(np.array(V['eye']) + V['F']).tolist(), hfov=math.degrees(2 * math.atan(V['tan'][0])))
with ThreadPoolExecutor(4) as ex: SHOTS = list(ex.map(shot, cams))
def look(p, n):
    """What the pictures show at these points (facing n): colour, gloss colour, glow, material, normal; and which points any of them sees. The sharpest and squarest view of a point wins."""
    best = np.zeros(len(p), 'f4'); got = np.zeros((len(p), 15), 'f4')
    for s in SHOTS:
        H, W = s['z'].shape; d = p - s['o']; z = d @ s['F']; f = np.maximum(z, 1e-3); x = ((d @ s['R']) / f / s['tx'] + 1) / 2 * W; y = (1 - (d @ s['U']) / f / s['tx'] * W / H) / 2 * H; k = np.flatnonzero((z > .1) & (x >= 0) & (x < W) & (y >= 0) & (y < H)); i, j = y[k].astype(int), x[k].astype(int); near = s['z'][i, j]; l = np.linalg.norm(d[k], axis=1); c = np.abs((d[k] * n[k]).sum(1)) / l; w = np.where((np.abs(near - z[k]) < .02 + .012 * z[k]) & (np.abs((s['n'][i, j] * n[k]).sum(1)) > .3), c * (W / s['tx'] / l) ** 2, 0); b = w > best[k]; k, i, j = k[b], i[b], j[b]; best[k] = w[b]; got[k] = np.concatenate([s['col'][i, j], s['gls'][i, j], s['em'][i, j], s['mat'][i, j], s['n'][i, j]], 1)
    return got, best > 0

@njit
def grow(T, N, area, kind, start, links, order, cos, room):
    """Charts: from the largest triangle left, over shared corners, as long as it goes on facing the same way and fits a page."""
    ch = np.full(len(T), -1); n = 0; st = np.empty(len(T) + 1, np.int64)
    for s in order:
        if ch[s] >= 0: continue
        up = N[s]; a = np.array([0., 0., 1.]) if abs(up[2]) < .7 else np.array([0., 1., 0.]); U = np.cross(a, up); U /= math.sqrt((U * U).sum()); W = np.cross(up, U); b = np.array([1e9, 1e9, -1e9, -1e9]); ch[s] = n; sp = 1; st[0] = s; first = True
        while sp:
            sp -= 1; t = st[sp]; c = b.copy()
            for k in range(3): u = (T[t, k] * U).sum(); v = (T[t, k] * W).sum(); c[0] = min(c[0], u); c[1] = min(c[1], v); c[2] = max(c[2], u); c[3] = max(c[3], v)
            if not first and max(c[2] - c[0], c[3] - c[1]) > room[t]: ch[t] = -1; continue
            first = False; b = c
            for e in range(3):
                for q in range(start[t * 3 + e], start[t * 3 + e + 1]):
                    r = links[q]
                    if ch[r] < 0 and kind[r] == kind[t] and room[r] == room[s] and (N[r] * up).sum() > cos: ch[r] = n; st[sp] = r; sp += 1
        n += 1
    return ch, n
@njit
def paint(uv, T, pos, tri, e):
    """Which triangle each texel of a page shows, and where that is in the street; e: how far over the edge, in texels."""
    for t in range(len(uv)):
        a, b, c = uv[t]; D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        for y in range(max(0, int(min(a[1], b[1], c[1]) - e)), min(pos.shape[0], int(max(a[1], b[1], c[1]) + e) + 1)):
            for x in range(max(0, int(min(a[0], b[0], c[0]) - e)), min(pos.shape[1], int(max(a[0], b[0], c[0]) + e) + 1)):
                p, q = x + .5, y + .5
                if abs(D) < 1e-9: u = v = 0.; o = True
                else: u = ((p - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (q - a[1])) / D; v = ((b[0] - a[0]) * (q - a[1]) - (p - a[0]) * (b[1] - a[1])) / D; o = u >= 0 and v >= 0 and u + v <= 1
                if tri[y, x] >= 0 and not (o and tri[y, x] >= len(uv)): continue
                if not o:      # the nearest point of the triangle, if it is within e
                    u, v = max(u, 0.), max(v, 0.); s = u + v
                    if s > 1: u /= s; v /= s
                    if abs(a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v - p) > e or abs(a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v - q) > e: continue
                tri[y, x] = t if o else t + len(uv); pos[y, x] = T[t, 0] + (T[t, 1] - T[t, 0]) * u + (T[t, 2] - T[t, 0]) * v
def thin(T, cell):
    """Points that share a cell become one; what has no area left goes. -> corners, their points, which triangles are left"""
    p = T.reshape(-1, 3); g = np.floor(p / cell).astype('i8'); _, i = np.unique((g + 40000) @ np.array([1 << 40, 1 << 20, 1]), return_inverse=True); n = np.bincount(i); C = np.stack([np.bincount(i, p[:, a]) / n for a in range(3)], 1); t = i.reshape(-1, 3); N = np.cross(C[t[:, 1]] - C[t[:, 0]], C[t[:, 2]] - C[t[:, 0]]); k = np.linalg.norm(N, axis=1) > 2e-5; s = np.sort(t, 1) @ np.array([1 << 42, 1 << 21, 1]); f = np.zeros(len(t), bool); f[np.unique(s, return_index=True)[1]] = True; k &= f; return t[k], C, np.flatnonzero(k)
def charts(T, t, kind, size):
    """T: corners of the triangles, t: their points, size: metres a texel for each. -> chart of each, frames (U, V with their offsets, page), pages"""
    N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); area = np.linalg.norm(N, axis=1); N /= area[:, None]; f = t.reshape(-1); o = np.argsort(f, kind='stable'); first = np.searchsorted(f[o], np.arange(f.max() + 2)); start = np.concatenate([[0], np.cumsum((first[1:] - first[:-1])[f])]); links = np.concatenate([o[first[v]:first[v + 1]] // 3 for v in f]); ch, n = grow(T, N, area, kind, start, links, np.argsort(-area), math.cos(math.radians(25)), size * SIDE)
    up = np.stack([np.bincount(ch, N[:, a] * area, n) for a in range(3)], 1); up /= np.linalg.norm(up, axis=1, keepdims=True); a = np.where(np.abs(up[:, 2:]) < .7, [[0, 0, 1.]], [[0, 1., 0]]); U = np.cross(a, up); U /= np.linalg.norm(U, axis=1, keepdims=True); W = np.cross(up, U); s = np.zeros(n); s[ch] = size; U /= s[:, None]; W /= s[:, None]; u, v = (np.einsum('ijk,ik->ij', T, Q[ch]) for Q in (U, W)); ends = lambda f, x, i: (f.at(r := np.full(n, i), ch, x), r)[1]; u0, v0 = (ends(np.minimum, x.min(1), 1e9) for x in (u, v)); w, h = (np.ceil(ends(np.maximum, x.max(1), -1e9) - y).astype(int) + 5 for x, y in ((u, u0), (v, v0))); f = h > w; U[f], W[f], u0[f], v0[f], w[f], h[f] = W[f], U[f], v0[f], u0[f], h[f], w[f]      # lying down, they fill the shelves better
    at = np.zeros((n, 3), int); rows = []; used = 0      # shelves: tall charts first, each on the first shelf with room
    for c in np.argsort(-h, kind='stable'):
        for r in rows:
            if r[3] + w[c] <= PAGE and h[c] <= r[2]: break
        else:
            p = next((p for p in range(used) if sum(r[2] for r in rows if r[0] == p) + h[c] <= PAGE), used); used = max(used, p + 1); r = [p, sum(r[2] for r in rows if r[0] == p), h[c], 0]; rows.append(r)
        at[c] = r[0], r[3], r[1]; r[3] += w[c]
    return ch, np.concatenate([U, (at[:, 1] + 2 - u0)[:, None], W, (at[:, 2] + 2 - v0)[:, None], at[:, :1]], 1), used, up
def oct8(n): n = n / np.abs(n).sum(1, keepdims=True); s = np.where(n[:, :2] >= 0, 1., -1.); return np.where(n[:, 2:] >= 0, n[:, :2], (1 - np.abs(n[:, 1::-1])) * s) * .5 + .5
planes = lambda x, n: [((x >> 8 * s) & 255).astype('u1').tobytes() for s in range(n)]; report = []
def block(name, k, cell, size):
    """One block at one sharpness: its files, and what the list says about them."""
    t, C, left = thin(P[k], cell); i = k[left]; T = C[t]; z = T[..., 2].mean(1); size = size * np.where(z < 6, 1, np.where(z < 14, 2, 4)); kind = IS['glass'][X[i]] * 2 + IS['sign'][X[i]]; o = np.lexsort((curve((np.clip((T.mean(1) - BOX[0]) / 40, 0, 1) * 1023).astype('i8')), kind > 1)); t, i, T, size, kind = t[o], i[o], T[o], size[o], kind[o]; ch, Q, pages, up = charts(T, t, kind, size); files = 0; seen = all_ = 0; glows = []
    for p in range(pages):
        n = np.flatnonzero(Q[ch, 8] == p); uv = np.stack([np.einsum('ijk,ik->ij', T[n], Q[ch[n], a:a + 3]) + Q[ch[n], a + 3, None] for a in (0, 4)], -1); pos = np.zeros((PAGE, PAGE, 3)); tri = np.full((PAGE, PAGE), -1); paint(uv, T[n], pos, tri, 2.); y, x = np.nonzero(tri >= 0); f = n[tri[y, x] % len(n)]; g, ok = look(pos[y, x], up[ch[f]]); seen += ok.sum(); all_ += len(ok); j = i[f]
        col, gls, em, mat, nn = np.split(g, 5, 1); met = np.clip((lum(gls) - .04) / np.maximum(lum(gls) + lum(col) - .04, .02), 0, 1); met = np.where(METAL[X[j]] > 0, met, 0) if True else met; base = col + np.maximum(gls - .04 * (1 - met[:, None]), 0) * (met[:, None] > 0); b = ~ok; share = np.bincount(ch[f], ok, len(Q)); fill = [np.bincount(ch[f], base[:, a] * ok, len(Q)) / np.maximum(share, 1) for a in range(3)]; most = share[ch[f]] > .15 * np.bincount(ch[f], minlength=len(Q))[ch[f]]; base = np.where(ok[:, None], base, np.where(most[:, None], np.stack(fill, 1)[ch[f]], ALB[j])); em = np.where(ok[:, None], em, GLOW[j]); mat = np.where(ok[:, None], mat, np.stack([ROUGH[j], 0 * ROUGH[j], 0 * ROUGH[j] + .1], 1)); met = np.where(ok, met, METAL[X[j]]); nn = np.where(ok[:, None], nn, up[ch[f]]); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-6); em[kind[f] > 1] = 0
        def put(tag, v, half=False, q=70):
            a = np.zeros((PAGE, PAGE, 3)); a[...] = v.mean(0); a[y, x] = v
            if half: a = a.reshape(PAGE // 2, 2, PAGE // 2, 2, 3).mean((1, 3))
            f = f'{OUT}/{name}.{p}.{tag}.avif'; Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(f, quality=q, subsampling='4:4:4', speed=4); return os.path.getsize(f)
        files += put('a', np.sqrt(base)) + put('b', np.concatenate([oct8(nn), mat[:, :1]], 1), q=80) + put('c', np.stack([met, mat[:, 1], mat[:, 2]], 1), True)
        if (em.max(1) > .02).any(): files += put('d', enc(em)); glows.append(p)
    f = t.reshape(-1); u, first, inv = np.unique(f, return_index=True, return_inverse=True); rank = np.empty(len(u), 'i8'); rank[np.argsort(first)] = np.arange(len(u)); idx = rank[inv]; lo_ = C[u].min(0); step = np.maximum((C[u].max(0) - lo_) / 65535, 1e-9); pt = np.round((C[f][np.sort(first)] - lo_) / step).astype('i8'); back = np.maximum.accumulate(np.concatenate([[-1], idx[:-1]])) + 1 - idx; e = enc(GLOW[i]) * (kind < 2)[:, None]; bright = lum(dec(np.round(e * 255) / 255)) >= .04
    raw = b''.join([b for a in range(3) for b in planes(np.diff(pt[:, a], prepend=0) & 65535, 2)] + planes(back, 3) + planes(np.diff(ch, prepend=0) & 65535, 2) + [np.round(e[:, a] * 255).astype('u1').tobytes() for a in range(3)] + [np.round(ROUGH[i] * 255).astype('u1').tobytes(), (bright + 2 * (kind == 1)).astype('u1').tobytes(), Q.astype('<f4').tobytes()]); open(f'{OUT}/{name}.bin', 'wb').write(gzip.compress(raw, 9, mtime=0)); files += os.path.getsize(f'{OUT}/{name}.bin'); report.append(f'{name}: {len(k)} -> {len(i)} triangles, {len(Q)} charts, {pages} pages ({all_ / pages / PAGE ** 2:.0%} full, {seen / all_:.0%} seen), {len(glows)} glow, {files / 1e6:.2f} MB'); print(report[-1], flush=True)
    return dict(file=name, tris=len(i), points=len(u), charts=len(Q), glass=int((kind > 1).sum()), pages=pages, glow=glows, lo=lo_.round(5).tolist(), step=step.tolist(), texel=float(size.min()), bytes=files), (T, GLOW[i], bright, kind == 1)
# ---- blocks: 16 m along the street, left and right of its middle
c = P.mean(1); blocks = []; far = []
for j, (y0, y1) in enumerate(zip(Y, Y[1:])):
    for s in (0, 1):
        k = np.flatnonzero((c[:, 1] >= y0) & (c[:, 1] < y1) & ((c[:, 0] >= 0) == s)); levels = [block(f'{j}{"lr"[s]}{l}', k, CM / 160 * 3 ** l, CM / 100 * 3 ** l) for l in range(LEVELS)]; far.append(levels[-1][1]); blocks.append(dict(lo=P[k].min((0, 1)).round(3).tolist(), hi=P[k].max((0, 1)).round(3).tolist(), levels=[l[0] for l in levels]))
# ---- lamps: Blender's own near here, and the triangles of the plainest level that glow most
T, e, b, sg = (np.concatenate(x) for x in zip(*far)); w = lum(e) * np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); k = np.flatnonzero(b); k = k[np.argsort(-w[k])][:12000]; glow = np.concatenate([T[k].reshape(-1, 9), e[k], sg[k, None]], 1).astype('<f4'); open(f'{OUT}/lamps.bin', 'wb').write(gzip.compress(glow.tobytes(), 9, mtime=0)); names = [l['name'] for l in J['lamps'] if l['power'] > 0]; lamps = [dict(l, sign=int(any(q.lower().startswith('lamp_' + w) for w in 'post arcade station workshop school jobs name raytracing onebrc ghostwriter bridge'.split()))) for l, q in zip(V['lamps'], names) if (np.array(l['p']) > BOX[0] - 3).all() and (np.array(l['p']) < BOX[1] + 3).all()]
# ---- air: half-metre cells the camera may be in: nothing within a quarter of a metre, and reached from the standpoint
n = ((BOX[1] - BOX[0]) * 2).astype(int); full = np.zeros(n, bool); q = T[:, None] * 1.; k = np.maximum(np.ceil(np.linalg.norm(T - T[:, [1, 2, 0]], axis=2).max(1) / .2).astype(int), 1)
for i in range(len(T)):
    a, b = np.meshgrid(*[np.arange(k[i] + 1) / k[i]] * 2); a, b = a[a + b <= 1.0001], b[a + b <= 1.0001]; p = T[i, 0] + np.outer(a, T[i, 1] - T[i, 0]) + np.outer(b, T[i, 2] - T[i, 0]); g = np.floor((p - BOX[0]) * 2).astype(int); g = g[((g >= 0) & (g < n)).all(1)]; full[g[:, 0], g[:, 1], g[:, 2]] = True
free = np.zeros_like(full); st = [tuple(np.floor((np.array(V['eye']) - BOX[0]) * 2).astype(int))]; full[st[0]] = False
while st:
    p = st.pop()
    if free[p]: continue
    free[p] = True
    for a in range(3):
        for s in (-1, 1): r = list(p); r[a] += s; r = tuple(r); st += [r] if 0 <= r[a] < n[a] and not full[r] and not free[r] and abs(r[0] / 2 + BOX[0][0] + .25) < 17.5 else []
open(f'{OUT}/air.bin', 'wb').write(gzip.compress(np.packbits(free.transpose(2, 1, 0).reshape(-1), bitorder='little').tobytes(), 9, mtime=0))
json.dump(dict(page=PAGE, blocks=blocks, lamps=lamps, glowing=len(glow), air=dict(lo=BOX[0].tolist(), cells=n.tolist(), cell=.5), start=V['eye']), open(f'{OUT}/street.json', 'w'), separators=(',', ':')); print(f'{len(glow)} glowing triangles, {len(lamps)} lamps, air {free.mean():.0%} free, all {sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT)) / 1e6:.2f} MB')
