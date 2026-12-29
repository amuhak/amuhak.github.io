"""PY scene/signs.py SRC : which triangles, points of the picture and lamps of the lighter street belong to signs -> src/art/live/signs.bin, for the switch in photo mode. SRC is what scene/live.py left; run it after live_pack.py"""
import sys, os, json, gzip, numpy as np, cv2; from PIL import Image; S = sys.argv[1]; O = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art/live')); V = json.load(open(f'{O}/view.json')); J = json.load(open(f'{S}/mesh.json')); Z = np.load(f'{S}/mesh.npz'); P, X = Z['P'].astype('f8'), Z['X']
SIGN = lambda n: n[:2] in ('b_', 'g_', 'n_', 't_') or n.startswith('name_fill'); LAMPS = 'post arcade station workshop school jobs name raytracing onebrc ghostwriter bridge'.split()      # materials as in asphalt.glow(); lamps that hang in front of a sign, by hand
# ---- the triangles in the order live_pack.py wrote them
lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); lo[2] = max(lo[2], -3); step = (hi - lo) / 65535; Q = np.clip(np.round((P - lo) / step), 0, 65535).astype('i8'); G = (Q.sum(1) // 3) >> 6; code = np.zeros(len(P), 'i8')
for b in range(10):
    for a in range(3): code |= ((G[:, a] >> b) & 1) << (3 * b + a)
key = Q @ np.array([1 << 32, 1 << 16, 1]); bad = (key[:, 0] == key[:, 1]) | (key[:, 1] == key[:, 2]) | (key[:, 0] == key[:, 2]); glass = np.isin(X, [int(i) for i, m in J['mats'].items() if m['glass']]); o = np.lexsort((code, glass)); o = o[~bad[o]]; assert len(o) == V['tris'], (len(o), V['tris']); sign = np.isin(X, [int(i) for i, m in J['mats'].items() if SIGN(m['name'])])
# ---- the points of the standpoint's picture where a sign's triangle is as far away as what the picture shows
w, h = V['size']; raw = np.frombuffer(gzip.open(f'{O}/depth.bin').read(), 'u1').astype('i8'); r = raw[:w * h] + raw[w * h:] * 256; r = np.where(r & 1, -(r + 1 >> 1), r >> 1).reshape(h, w); inv = (r.cumsum(0).cumsum(1) & 65535) / 65535 * 2      # 1 / distance
on = np.zeros((h, w), bool); f = P[sign] - V['eye']; z = f @ V['F']; x = (f @ V['R'] / np.maximum(z, 1e-3) / V['tan'][0] + 1) / 2 * w - .5; y = (1 - f @ V['U'] / np.maximum(z, 1e-3) / V['tan'][1]) / 2 * h - .5
for a, b, c in zip(x, y, z):
    i0, i1, j0, j1 = max(0, int(np.floor(a.min())) - 1), min(w, int(np.ceil(a.max())) + 2), max(0, int(np.floor(b.min())) - 1), min(h, int(np.ceil(b.max())) + 2)
    if c.min() < .2 or i0 >= i1 or j0 >= j1: continue
    m = np.zeros((j1 - j0, i1 - i0), 'u1'); cv2.fillConvexPoly(m, np.round((np.stack([a, b], 1) - [i0, j0]) * 16).astype('i4'), 1, lineType=cv2.LINE_8, shift=4); d = inv[j0:j1, i0:i1]; near, far = 1 / c.min(), 1 / c.max(); on[j0:j1, i0:i1] |= (m > 0) & (d < near * 1.015 + .0005) & (d > far * .985 - .0005)
glow = np.asarray(Image.open(f'{O}/emit.avif').convert('RGB')).max(2) > 8; on = cv2.dilate((on & glow).astype('u1'), np.ones((3, 3), 'u1')) > 0; small = on.reshape(h // 2, 2, w // 2, 2).any((1, 3)); names = [l['name'] for l in J['lamps'] if l['power'] > 0]; assert len(names) == len(V['lamps']); lamp = np.array([any(n.lower().startswith(f'lamp_{q}') for q in LAMPS) for n in names])
bits = lambda a: np.packbits(a.reshape(-1), bitorder='little').tobytes(); open(f'{O}/signs.bin', 'wb').write(gzip.compress(bits(sign[o]) + bits(small) + lamp.astype('u1').tobytes(), 9, mtime=0))
print(f'{sign[o].sum()} triangles, {small.mean():.2%} of the picture ({(on & glow).sum() / glow.sum():.0%} of what glows in it), {lamp.sum()} lamps:', *[n for n, l in zip(names, lamp) if l], os.path.getsize(f'{O}/signs.bin') // 1000, 'KB')
if len(sys.argv) > 2: cv2.imwrite(sys.argv[2], np.stack([small * 255, small * 0, glow[::2, ::2] * 255], 2).astype('u1'))
