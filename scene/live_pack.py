"""PY scene/live_pack.py SRC [aomenc speed=0] : what scene/live.py left in SRC -> src/art/live, the lighter street that a browser traces (src/live)"""
import sys, os, json, gzip, math, shutil, subprocess; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import numpy as np, grade, pack, oidn; from concurrent.futures import ThreadPoolExecutor
S = sys.argv[1]; speed = int(sys.argv[2]) if len(sys.argv) > 2 else 0; O = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art/live')); os.makedirs(O, exist_ok=True); V = json.load(open(f'{S}/view.json')); C = json.load(open(f'{S}/cams.json')); J = json.load(open(f'{S}/mesh.json')); Z = np.load(f'{S}/mesh.npz'); P, X = Z['P'].astype('f8'), Z['X']; FAR = V['far']; SOME = 8.
def frame(q): o, a = np.array(q['loc'], float), np.array(q['aim'], float); F = (a - o) / np.linalg.norm(a - o); R = np.cross(F, [0, 0, 1]); R /= np.linalg.norm(R); return o, F, R, np.cross(R, F), math.tan(math.radians(q['hfov'] / 2))
def surf(n): d = grade.read(f'{S}/{n}.exr', ('Depth', 'Diffuse Color', 'Glossy Color', 'Emission', 'mat', 'thin', 'Normal')); return dict(thr=d['thin'][..., :1], z=d['Depth'][..., 0], col=d['Diffuse Color'][..., :3], gls=d['Glossy Color'][..., :3], em=np.minimum(d['Emission'][..., :3], 60), mat=np.clip(d['mat'][..., :3], 0, 1), n=d['Normal'][..., :3])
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
def stand(name, to):
    """One recording from the standpoint -> its distances in `to`, and its pictures for pack.write."""
    os.makedirs(to, exist_ok=True)
    m = surf(name); through = m['thr']; m['thr'] = m['col'] * through; m['col'] = m['col'] * (1 - through); H, w = m['z'].shape[0] // 2, m['z'].shape[1] // 2; four = lambda a: a.reshape(H, 2, w, 2, -1).transpose(0, 2, 1, 3, 4).reshape(H, w, 4, -1); z4 = four(np.minimum(m['z'], 1e6))[..., 0]; same = np.abs(z4[..., None] - z4[..., None, :]) < .04 * z4[..., None]; votes = same.sum(-1) - z4 * 1e-7; pick = votes.argmax(-1); k4 = np.take_along_axis(same, pick[..., None, None], 2)[:, :, 0].astype('f4')      # each pixel is one thing: the one most of its four points are on
    flat = lambda a: (four(a) * k4[..., None]).sum(2) / k4.sum(2)[..., None]; m = {k: np.take_along_axis(z4, pick[..., None], 2)[..., 0] if k == 'z' else flat(v) for k, v in m.items()}
    # relief finer than a pixel does not turn the mirror, it blurs it
    near = np.zeros((H, w, 3)); wsum = np.zeros((H, w)); pad = lambda a: np.pad(a, ((1, 1), (1, 1)) + ((0, 0),) * (a.ndim - 2), mode='edge'); zp, np_ = pad(m['z']), pad(m['n'])
    for y in range(3):
        for x in range(3): g = (np.abs(zp[y:y + H, x:x + w] - m['z']) < .03 * m['z']) * (1 if y == x == 1 else .6); near += np_[y:y + H, x:x + w] * g[..., None]; wsum += g
    near /= wsum[..., None]; ln = np.clip(np.linalg.norm(near, axis=2), .05, 1); spread = 2 * np.clip((1 - ln) / ln - .0004, 0, 1); m['n'] = near
    for c in (0, 2): m['mat'][..., c] = np.clip(m['mat'][..., c] ** 4 + spread, 0, 1) ** .25
    q = np.where(m['z'] < FAR * 1.2, .5 / np.maximum(m['z'], .5), 0); q = np.round(q * 65535).astype('i8'); p = np.pad(q, ((1, 0), (1, 0))); r = (q - p[1:, :-1] - p[:-1, 1:] + p[:-1, :-1]) & 65535; r = np.where(r > 32767, (65535 - r) * 2 + 1, r * 2); open(f'{to}/depth.bin', 'wb').write(gzip.compress((r & 255).astype('u1').tobytes() + (r >> 8).astype('u1').tobytes(), 9))
    N = m['n'] / np.maximum(np.linalg.norm(m['n'], axis=2, keepdims=True), 1e-6)
    return w, H, [(a.astype('f4'), f'{to}/{n}', crf) for a, n, crf in ((np.sqrt(np.clip(m['col'], 0, 1)), 'col', 26), (np.sqrt(np.clip(m['gls'], 0, 1)), 'gls', 28), (np.sign(N) * np.sqrt(np.abs(N)) * .5 + .5, 'nrm', 20), (m['mat'], 'mat', 28), (np.sqrt(np.clip(pack.size(m['thr'], w // 2, H // 2), 0, 1)), 'thr', 32), (pack.enc(m['em']), 'emit', 24))]
w, H, L = stand('main', O)
dn = oidn.Denoiser(); full = lambda n: np.maximum(sum(grade.groups(grade.read(f'{S}/{n}.exr')).values()), 0); env = full('env'); env = dn.run(env, env * 0 + .5, env * 0); env = env[:round(env.shape[0] * .53)]; probe = full('probe'); probe = dn.run(probe, probe * 0 + .5, probe * 0)
L += [(pack.enc(pack.size(env, 3072)).astype('f4'), f'{O}/env', 26), (pack.enc(probe).astype('f4'), f'{O}/probe', 28)]
if os.path.exists(f'{S}/sharp.exr'): L += stand('sharp', f'{O}/sharp')[2]      # twice as fine, for photo mode
with ThreadPoolExecutor(4) as ex: list(ex.map(lambda l: pack.write(*l, speed, ('avif',)), L))
o_, F, R, U, tx = frame(C[0]); lamps = [dict(k=l['type'][0], p=[round(c, 3) for c in l['loc']], x=[round(c, 4) for c in l['x']], y=[round(c, 4) for c in l['y']], n=[round(c, 4) for c in l['n']], e=[round(c * l['power'], 3) for c in l['color']], s=[round(c, 4) for c in l['size']], a=[round(c, 4) for c in l['spot']] if l['spot'] else round(l['spread'], 4), g=int(l['shine']), r=int(l['round'])) for l in J['lamps'] if l['power'] > 0]
json.dump(dict(eye=V['eye'], F=F.round(6).tolist(), R=R.round(6).tolist(), U=U.round(6).tolist(), tan=[round(tx, 6), round(tx * H / w, 6)], fov=V['fov'], size=[w, H], far=FAR, lo=lo.round(5).tolist(), step=step.tolist(), points=len(pts), tris=len(o), glass=int(glass[o].sum()), up=.53, fog={k: J['fog'][k] for k in ('color', 'density', 'g', 'glow')}, lamps=lamps), open(f'{O}/view.json', 'w'), separators=(',', ':'))
subprocess.run(['node', os.path.join(O, '../../../scripts/tree.mjs'), O], check=True)      # the search tree over the triangles, once and for all
subprocess.run([shutil.which('python'), os.path.join(O, '../../../scene/signs.py'), S], check=True)      # what belongs to signs; Blender's own Python has no OpenCV, and Windows would take that one for a bare name
print(f'{len(o)} triangles, {len(pts)} points, {seen:.0%} seen by a picture, {int((em[o].max(1) > .02).sum())} of them glow', *[{n: os.path.getsize(f'{d}/{n}') // 1000 for n in sorted(os.listdir(d)) if os.path.isfile(f'{d}/{n}')} for d in (O, f'{O}/sharp') if os.path.exists(d)], 'KB')
