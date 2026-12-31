"""The way through the street: one main line and a branch to every door.  python scene/route.py land|port OUTDIR
-> cams_{n|np}key.json (what walk.py renders) and route_{land|port}.json (where the eye is, evenly spaced along each way, for the browser).
Yaw is counted from straight down the street, positive towards the side the shop is on; metres and degrees."""
import sys, os, json, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import numpy as np, layout
V, OUT = sys.argv[1:3]; PORT = V == 'port'
# side, facade |x|, the door along the street, the front's y in the room; then the room's own points between the door and its camera (x, y, z)
SHOP = {'post': (1, 17.7, -29.85, -2.9, [(0, -2.9, 1.42), (0, -1.7, 1.36)]), 'arcade': (-1, 16.4, -38.1, -5.5, [(0, -5.2, 1.42), (0, -3.2, 1.40)]), 'station': (1, 17.2, -48.1, -11.0, [(0, -10.6, 1.45), (0, -7.6, 1.45), (0, -4.6, 1.38)]),
        'workshop': (-1, 17.4, -51.95, -3.9, [(.15, -3.9, 1.40), (.20, -2.5, 1.34)]), 'school': (1, 16.2, -58.65, -10.6, [(0, -10.4, 1.46), (0, -8.0, 1.47), (0, -6.3, 1.46)]), 'jobs': (-1, 17.5, -74.1, -3.6, [(.02, -3.5, 1.40), (0, -2.3, 1.32)]),
        'raytracing': (1, 17.5, -38.35, -2.9, [(0, -2.8, 1.40), (0, -1.8, 1.32)]), 'onebrc': (1, 17.5, -42.85, -2.9, [(0, -2.8, 1.40), (0, -1.8, 1.32)]),
        'soon': (1, 15.43, -84.2, 0, [])}
def way(P, D):
    """Smooth through the points: chord-length cubic Hermite. P: [x, y, z], D: [yaw, pitch]. -> at(metres) -> position, direction; length"""
    Q = np.hstack([np.array(P, float), np.array(D, float)]); h = np.linalg.norm(np.diff(Q[:, :3], axis=0), axis=1); t = np.r_[0, np.cumsum(h)]; d = np.diff(Q, axis=0) / h[:, None]; m = np.vstack([d[0], (d[:-1] * h[1:, None] + d[1:] * h[:-1, None]) / (h[1:] + h[:-1])[:, None], d[-1]])
    def raw(u): i = int(np.clip(np.searchsorted(t, u, 'right') - 1, 0, len(h) - 1)); x = (u - t[i]) / h[i]; return Q[i] * (1 + 2 * x) * (1 - x) ** 2 + Q[i + 1] * x * x * (3 - 2 * x) + h[i] * (m[i] * x * (1 - x) ** 2 + m[i + 1] * x * x * (x - 1))
    U = np.linspace(0, t[-1], 4001); S = np.array([raw(u) for u in U]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(S[:, :3], axis=0), axis=1))]
    def at(s): q = np.array([np.interp(s, L, S[:, i]) for i in range(5)]); y, p = np.radians(q[3:]); return q[:3], np.array([math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p)])
    at.S, at.L = S, L; return at, L[-1]
def angles(a, b): d = np.array(b, float) - a; return math.degrees(math.atan2(d[0], -d[1])), math.degrees(math.asin(d[2] / np.linalg.norm(d)))
c = layout.CAMS['port' if PORT else 'land']; y0, p0 = angles(np.array(c['loc'], float), c['aim']); lo = 5.5 if PORT else 2.2
MP = [c['loc'], (-1.8, -9.5, 1.42), (-1.2, -21, 1.54), (-.6, -34, 1.60), (-.35, -47, 1.60), (-.3, -60, 1.60), (-.3, -73, 1.60), (-.3, -84, 1.60)]; MD = [(y0, p0), (y0 * .7, p0 * .9 + lo * .1), (0, (p0 + lo) / 2), (0, lo)] + [(0, lo)] * 4
main, ML = way(MP, MD); WAYS = {'main': (main, ML, 0, None)}
for k, (s, X, yd, f, inside) in SHOP.items():
    o = np.interp(yd + 15.5, main.S[::-1, 1], main.L[::-1]); g, G = main.S[np.searchsorted(main.L, o - 3)], main.S[np.searchsorted(main.L, o)]; room = lambda x, y, z: np.array([s * (X - f + y), yd - s * x, z + .15]); cam = layout.CAMS[f'{k}_{V}']; a, b = room(*cam['loc']), room(*cam['aim']); ya, pa = angles(a, b); dx = inside[0][0] if inside else 0
    P = [g[:3], G[:3], (G[0] + s * (1.9 if k != 'arcade' else .3), yd + (7.9 if k != 'arcade' else 6.6), 1.60), (s * 6.9, yd + (1.9 if k != 'arcade' else 1.0), 1.62), (s * (X - 6.2), yd + .25 - s * dx, 1.64), room(dx, f - 3.3, 1.47), *(room(*q) for q in inside), a]; w = 1 if PORT else .6
    D = [g[3:], G[3:], (s * 25, lo), (s * 63, 3.2 * w), (s * 83, 2.4 * w), (s * 90, .9 * w), *((s * 90, 0) for _ in inside), (ya, pa)]; D[-2] = (s * 90 * .6 + ya * .4, pa * .4); at, L = way(P, D)
    if np.linalg.norm(at.S[0, :3] - g[:3]) > 1e-6: raise SystemExit(k)
    back = np.linalg.norm(G[:3] - g[:3]); st = float(np.interp(1, [0, 1], [0, back])); WAYS[k] = (at, L, o, st)
HF = lambda v: 2 * math.degrees(math.atan(math.tan(math.radians(v / 2)) * 1472 / 2560)) if PORT else v
cams, R = [], {'ways': {}}
for k, (at, L, o, st) in WAYS.items():
    if k == 'main':
        near = 1.65 if PORT else 2.2; M = [0]
        while M[-1] < L - .5: M.append(min(L, M[-1] + (near if M[-1] < 13 else 3.1)))
        F = [80 if m < 1 else 86 if m < 5 else 92 for m in M]; door = None; a0 = 0
    else:
        s, X, yd, f, inside = SHOP[k]; stop = next(l for l, q in zip(at.L, at.S) if s * q[0] > X - 3.3); door = stop - st; n = max(1, round((stop - st) / 2.65)); M = [st + (stop - st) * (i + 1) / n for i in range(n)]; rest = L - stop; m = round((rest - 1.0) / 1.5); M += [stop + (rest - 1.0) * (i + 1) / m for i in range(m)] + [L]
        end = layout.CAMS[f'{k}_{V}']; F = [94 if x <= stop + 4 else 92 for x in M]; F[-2] = 88 if inside else F[-2]; F[-1] = end['vfov'] + 11 if PORT else max(84, end['hfov']); a0 = st
        if PORT: F = [min(x, 90) for x in F]
    for i, (m, v) in enumerate(zip(M, F)): p, d = at(m); cams.append(dict(name=f'{k}{i:02d}', way=k, s=float(m - a0), loc=[round(float(x), 4) for x in p], aim=[round(float(x), 4) for x in p + d * 10], hfov=round(HF(v), 3)))
    N = max(2, round((L - a0) / .35)); R['ways'][k] = dict(len=round(float(L - a0), 3), at=round(float(o), 3), **({'door': round(float(door), 3)} if door else {}), path=[[round(float(x), 4) for x in (*p, *d)] for p, d in (at(a0 + (L - a0) * i / N) for i in range(N + 1))]); print(k, 'length', round(L - a0, 1), 'leaves the main line at', round(o, 1), 'pavement', door and round(door, 1), 'pictures', len(M))
os.makedirs(OUT, exist_ok=True); json.dump(cams, open(f'{OUT}/cams_{"npkey" if PORT else "nkey"}.json', 'w')); T = [i for k in WAYS for i in [[j for j, c in enumerate(cams[:-1]) if c['way'] == k and cams[j + 1]['way'] == k]] for i in i[::4]]; te = []
for n, j in enumerate(T): a, b = cams[j], cams[j + 1]; k = a['way']; at, L, o, st = WAYS[k]; m = a['s'] + (b['s'] - a['s']) * .5; p, d = at(m + (0 if k == 'main' else st)); te.append(dict(name=f'e{n:02d}', way=k, s=m, loc=[round(float(x), 4) for x in p], aim=[round(float(x), 4) for x in p + d * 10], hfov=40 if PORT else 62))
json.dump(te, open(f'{OUT}/cams_{"nptest" if PORT else "ntest"}.json', 'w')); json.dump(R, open(f'{OUT}/route_{V}.json', 'w')); print(V, len(cams), 'pictures')
