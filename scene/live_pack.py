"""PY scene/live_pack.py SRC [aomenc speed=0] : what scene/live.py left in SRC -> src/art/live, the lighter street that a browser traces (src/live)"""
import sys, os, json, gzip, math, shutil, subprocess; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import numpy as np, grade, pack, oidn, live_stand; from concurrent.futures import ThreadPoolExecutor
S = sys.argv[1]; speed = int(sys.argv[2]) if len(sys.argv) > 2 else 0; O = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art/live')); os.makedirs(O, exist_ok=True); V = json.load(open(f'{S}/view.json')); C = json.load(open(f'{S}/cams.json')); J = json.load(open(f'{S}/mesh.json')); Z = np.load(f'{S}/mesh.npz'); P, X = Z['P'].astype('f8'), Z['X']; FAR = V['far']; SOME = 8.
def frame(q): o, a = np.array(q['loc'], float), np.array(q['aim'], float); F = (a - o) / np.linalg.norm(a - o); R = np.cross(F, [0, 0, 1]); R /= np.linalg.norm(R); return o, F, R, np.cross(R, F), math.tan(math.radians(q['hfov'] / 2))
surf = lambda n: live_stand.surf(f'{S}/{n}.exr')
C[0].update(loc=V['eye'], aim=V['aim'], hfov=V['map']); C = [q for q in C if os.path.exists(f'{S}/{q["name"]}.exr')]
# ---- what every triangle is made of: looked up in the pictures that see it, near ones counting most
T = np.stack([(P * np.array(w)[None, :, None]).sum(1) for w in ((1/3,) * 3, (.7, .15, .15), (.15, .7, .15), (.15, .15, .7))], 1); got = np.zeros((len(P), 10)); W = np.zeros(len(P)); K = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); area = np.linalg.norm(K, axis=1) / 2; K /= np.maximum(2 * area, 1e-12)[:, None]
def see(q):
    s = surf(q['name']); o, F, R, U, tx = frame(q); H, w = s['z'].shape; d = T - o; z = d @ F; f = np.maximum(z, 1e-3); x = ((d @ R) / f / tx + 1) / 2 * w; y = (1 - (d @ U) / f / tx * w / H) / 2 * H; ok = (z > .1) & (x >= 0) & (x < w) & (y >= 0) & (y < H); i, j = np.where(ok, y, 0).astype(int), np.where(ok, x, 0).astype(int); near = s['z'][i, j]; ok &= np.abs(near - z) < .02 + .012 * z; ok &= np.abs((s['n'][i, j] * K[:, None]).sum(-1)) > .25; g = ok / np.maximum(z, 1.) ** 2
    A = np.concatenate([s['col'], s['gls'], s['em'], s['mat'][..., :1]], 2)[i, j]; return (A * g[..., None]).sum(1), g.sum(1)
with ThreadPoolExecutor(6) as ex:
    for a, g in ex.map(see, C): got += a; W += g
ok = W > 0; got[ok] /= W[ok, None]; seen = ok.mean()
for i in np.unique(X):      # never seen: what the rest of that material looks like
    k = X == i; m = J['mats'][str(i)]; a = k & ok
    if (k & ~ok).any(): got[k & ~ok] = np.average(got[a], 0, area[a] + 1e-9) if a.sum() > 2 else [*[c * (1 - m['metal']) for c in m['base'][:3]], *[.04 + c * m['metal'] for c in m['base'][:3]], 0, 0, 0, m['rough']]
glass = np.isin(X, [int(i) for i, m in J['mats'].items() if m['glass']]); alb = np.clip(got[:, :3] + got[:, 3:6] * .8, 0, .92); em = got[:, 6:9]; em[glass] = 0
# ---- points on a fine grid, triangles along a space-filling curve
lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); lo[2] = max(lo[2], -3); step = (hi - lo) / 65535; Q = np.clip(np.round((P - lo) / step), 0, 65535).astype('i8'); G = (Q.sum(1) // 3) >> 6; code = np.zeros(len(P), 'i8')
for b in range(10):
    for a in range(3): code |= ((G[:, a] >> b) & 1) << (3 * b + a)
key = Q @ np.array([1 << 32, 1 << 16, 1]); bad = (key[:, 0] == key[:, 1]) | (key[:, 1] == key[:, 2]) | (key[:, 0] == key[:, 2]); o = np.lexsort((code, glass)); o = o[~bad[o]]; key = key[o]; u, first, inv = np.unique(key.reshape(-1), return_index=True, return_inverse=True); rank = np.empty(len(u), 'i8'); rank[np.argsort(first)] = np.arange(len(u)); idx = rank[inv.reshape(-1)]; pts = Q[o].reshape(-1, 3)[np.sort(first)]
top = np.maximum.accumulate(np.concatenate([[-1], idx[:-1]])) + 1; back = top - idx; assert back.min() >= 0; dp = np.diff(pts, axis=0, prepend=0) & 65535; e8 = lambda x: np.clip(np.round(x * 255), 0, 255).astype('u1')
b = b''.join([(dp[:, a] >> s & 255).astype('u1').tobytes() for a in range(3) for s in (0, 8)] + [(back >> s & 255).astype('u1').tobytes() for s in (0, 8, 16)] + [e8(np.sqrt(alb[o, c])).tobytes() for c in range(3)] + [e8(pack.enc(em[o, c])).tobytes() for c in range(3)] + [e8(got[o, 9]).tobytes()]); open(f'{O}/mesh.bin', 'wb').write(gzip.compress(b, 9))
# ---- the picture from the standpoint: what each point is made of, and how far it is (1 / distance, which is a slope on anything flat)
def stand(name, to): os.makedirs(to, exist_ok=True); w, H, q, G = live_stand.points(f'{S}/{name}.exr', FAR); open(f'{to}/depth.bin', 'wb').write(live_stand.steps(q)); return w, H, [(a, f'{to}/{n}', crf) for n, (a, crf) in G.items()]
w, H, L = stand('main', O)
dn = oidn.Denoiser(); probe = np.maximum(sum(grade.groups(grade.read(f'{S}/probe.exr')).values()), 0); probe = dn.run(probe, probe * 0 + .5, probe * 0)
L += [(pack.enc(probe).astype('f4'), f'{O}/probe', 28)]      # env, and what stands behind the first things: live_more.py
if os.path.exists(f'{S}/sharp.exr'): L += stand('sharp', f'{O}/sharp')[2]      # twice as fine, for photo mode
with ThreadPoolExecutor(4) as ex: list(ex.map(lambda l: pack.write(*l, speed, ('avif',)), L))
o_, F, R, U, tx = frame(C[0]); lamps = [dict(k=l['type'][0], p=[round(c, 3) for c in l['loc']], x=[round(c, 4) for c in l['x']], y=[round(c, 4) for c in l['y']], n=[round(c, 4) for c in l['n']], e=[round(c * l['power'], 3) for c in l['color']], s=[round(c, 4) for c in l['size']], a=[round(c, 4) for c in l['spot']] if l['spot'] else round(l['spread'], 4), g=int(l['shine']), r=int(l['round'])) for l in J['lamps'] if l['power'] > 0]
json.dump(dict(eye=V['eye'], F=F.round(6).tolist(), R=R.round(6).tolist(), U=U.round(6).tolist(), tan=[round(tx, 6), round(tx * H / w, 6)], fov=V['fov'], size=[w, H], far=FAR, lo=lo.round(5).tolist(), step=step.tolist(), points=len(pts), tris=len(o), glass=int(glass[o].sum()), fog={k: J['fog'][k] for k in ('color', 'density', 'g', 'glow')}, lamps=lamps), open(f'{O}/view.json', 'w'), separators=(',', ':'))
subprocess.run(['node', os.path.join(O, '../../../scripts/tree.mjs'), O], check=True)      # the search tree over the triangles, once and for all
subprocess.run([shutil.which('python'), os.path.join(O, '../../../scene/signs.py'), S], check=True)      # what belongs to signs; Blender's own Python has no OpenCV, and Windows would take that one for a bare name
print(f'{len(o)} triangles, {len(pts)} points, {seen:.0%} seen by a picture, {int((em[o].max(1) > .02).sum())} of them glow', *[{n: os.path.getsize(f'{d}/{n}') // 1000 for n in sorted(os.listdir(d)) if os.path.isfile(f'{d}/{n}')} for d in (O, f'{O}/sharp') if os.path.exists(d)], 'KB')
