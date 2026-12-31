"""PY scene/signs.py SRC : which triangles, points of the picture and lamps of the lighter street belong to signs -> src/art/live/signs.bin, for the switch in photo mode. SRC is what scene/live.py left; live_pack.py runs it at its end. behind=DIR: only what stands behind the first things, for live_more.py"""
import sys, os, json, gzip, numpy as np, cv2; from PIL import Image; S = sys.argv[1]; O = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art/live')); V = json.load(open(f'{O}/view.json')); J = json.load(open(f'{S}/mesh.json')); Z = np.load(f'{S}/mesh.npz'); P, X = Z['P'].astype('f8'), Z['X']
SIGN = lambda n: n[:2] in ('b_', 'g_', 'n_', 't_') or n.startswith('name_fill'); LAMPS = 'post arcade station workshop school jobs name raytracing onebrc ghostwriter bridge'.split()      # materials as in asphalt.glow(); lamps that hang in front of a sign, by hand
# ---- the triangles in the order scripts/tree.mjs left them: found again by their corners
sign = np.isin(X, [int(i) for i, m in J['mats'].items() if SIGN(m['name'])]); Q = np.clip(np.round((P - V['lo']) / V['step']), 0, 65535).astype('i8'); name = lambda q: np.sort(q @ np.array([1 << 32, 1 << 16, 1]), 1)
b = np.frombuffer(gzip.open(f'{O}/mesh.bin').read(), 'u1').astype('i8'); n, m = V['points'], V['tris']; p = np.stack([np.cumsum(b[2 * a * n:(2 * a + 1) * n] + b[(2 * a + 1) * n:(2 * a + 2) * n] * 256) & 65535 for a in range(3)], 1); c = b[6 * n:6 * n + 9 * m].reshape(3, -1); back = c[0] + c[1] * 256 + c[2] * 65536
idx, top = [], 0
for v in back.tolist():
    idx.append(top - v); top += v == 0
theirs = {tuple(k) for k in name(Q[sign]).tolist()}; mine = np.array([tuple(k) in theirs for k in name(p[np.array(idx)].reshape(-1, 3, 3)).tolist()]); assert mine.sum() > .98 * sign.sum() - 50, (mine.sum(), sign.sum())
# ---- the points of the standpoint's picture where a sign's triangle is as far away as what the picture shows
def shown(D, k):
    w, h = V['size'][0] * k, V['size'][1] * k; raw = np.frombuffer(gzip.open(f'{D}/depth.bin').read(), 'u1').astype('i8'); r = raw[:w * h] + raw[w * h:] * 256; r = np.where(r & 1, -(r + 1 >> 1), r >> 1).reshape(h, w); inv = (r.cumsum(0).cumsum(1) & 65535) / 65535 * 2      # 1 / distance
    on = np.zeros((h, w), bool); f = P[sign] - V['eye']; z = f @ V['F']; x = (f @ V['R'] / np.maximum(z, 1e-3) / V['tan'][0] + 1) / 2 * w - .5; y = (1 - f @ V['U'] / np.maximum(z, 1e-3) / V['tan'][1]) / 2 * h - .5
    for a, b, c in zip(x, y, z):
        i0, i1, j0, j1 = max(0, int(np.floor(a.min())) - 1), min(w, int(np.ceil(a.max())) + 2), max(0, int(np.floor(b.min())) - 1), min(h, int(np.ceil(b.max())) + 2)
        if c.min() < .2 or i0 >= i1 or j0 >= j1: continue
        m = np.zeros((j1 - j0, i1 - i0), 'u1'); cv2.fillConvexPoly(m, np.round((np.stack([a, b], 1) - [i0, j0]) * 16).astype('i4'), 1, lineType=cv2.LINE_8, shift=4); d = inv[j0:j1, i0:i1]; near, far = 1 / c.min(), 1 / c.max(); on[j0:j1, i0:i1] |= (m > 0) & (d < near * 1.015 + .0005) & (d > far * .985 - .0005)
    glow = (np.load(f'{D}/emit.npy') if os.path.exists(f'{D}/emit.npy') else np.asarray(Image.open(f'{D}/emit.avif').convert('RGB'))).max(2) > 8; on = cv2.dilate((on & glow).astype('u1'), np.ones((2 * k + 1,) * 2, 'u1')) > 0; return on.reshape(h // 2, 2, w // 2, 2).any((1, 3)), on & glow, glow
bits = lambda a: np.packbits(a.reshape(-1), bitorder='little').tobytes(); more = next((a[7:] for a in sys.argv[2:] if a.startswith('behind=')), None)
if more:
    m = shown(more, 2)[0]; t = np.frombuffer(gzip.open(f'{O}/sharp/behind/tiles.bin').read(), 'u2').reshape(m.shape[0] // 16, -1); n = t.shape[1]; a = np.zeros((-(-int(t.max()) // n) * 16, m.shape[1]), bool)
    for y, x in np.argwhere(t): i = int(t[y, x]) - 1; a[i // n * 16:i // n * 16 + 16, i % n * 16:i % n * 16 + 16] = m[y * 16:y * 16 + 16, x * 16:x * 16 + 16]
    open(f'{O}/sharp/behind/signs.bin', 'wb').write(gzip.compress(bits(a), 9, mtime=0)); print(f'{a.mean():.2%} of what is behind belongs to signs'); sys.exit()
small, lit, glow = shown(O, 1); names = [l['name'] for l in J['lamps'] if l['power'] > 0]; assert len(names) == len(V['lamps']); lamp = np.array([any(n.lower().startswith(f'lamp_{q}') for q in LAMPS) for n in names])
open(f'{O}/signs.bin', 'wb').write(gzip.compress(bits(mine) + bits(small) + lamp.astype('u1').tobytes(), 9, mtime=0))
if os.path.exists(f'{O}/sharp/depth.bin'): open(f'{O}/sharp/signs.bin', 'wb').write(gzip.compress(bits(shown(f'{O}/sharp', 2)[0]), 9, mtime=0))      # the finer pictures photo mode fetches
print(f'{mine.sum()} of {sign.sum()} triangles, {small.mean():.2%} of the picture ({lit.sum() / glow.sum():.0%} of what glows in it), {lamp.sum()} lamps:', *[n for n, l in zip(names, lamp) if l], os.path.getsize(f'{O}/signs.bin') // 1000, 'KB')
if len(sys.argv) > 2: cv2.imwrite(sys.argv[2], np.stack([small * 255, small * 0, glow[::2, ::2] * 255], 2).astype('u1'))
