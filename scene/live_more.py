"""PY scene/live_more.py SRC BEHIND FAR [aomenc speed=0] [env|behind]: what photo mode of the traced street needs beyond live_pack.py, whose files must be there. SRC: scene/live.py's folder with env.exr; BEHIND and FAR: those with behind.exr and far.exr
env.avif: all round, and under it the end of the street eight times as fine (AROUND in src/live/eye.js). sharp/behind: what stands behind the first thing, in squares of 32 points, only those the camera can ever see; tiles.bin says which one is where, counted from 1."""
import sys, os, json, gzip, itertools, shutil, subprocess, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import numpy as np, grade, pack, oidn, live_stand; from concurrent.futures import ThreadPoolExecutor
S, B, X = sys.argv[1:4]; speed = int(next((a for a in sys.argv[4:] if a.isdigit()), 0)); only = [a for a in sys.argv[4:] if not a.isdigit()]; O = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/art/live')); V = json.load(open(f'{O}/view.json')); FAR = V['far']; T = 32
ROOM = np.array([[-15.1, -33.3, .4], [-11.1, -26.3, 3.4]])      # as far as the camera goes: src/photo.js
L = []
if not only or 'env' in only:
    dn = oidn.Denoiser(); full = lambda f: np.maximum(sum(grade.groups(grade.read(f)).values()), 0); clean = lambda a: dn.run(a, a * 0 + .5, a * 0); env, far = clean(full(f'{S}/env.exr')), clean(full(f'{X}/far.exr')); assert far.shape[:2] == (1872, 2016), far.shape
    env = pack.size(env[:round(env.shape[0] * .53)], 3072); a = np.zeros((814 + 1872, 3072, 3), 'f4'); a[:814] = env[:814]; a[814:, :2016] = far; same = [v.mean((0, 1)).round(4).tolist() for v in (far, env[552:786, 1392:1644])]; print('the end of the street, fine and coarse:', *same); L.append((pack.enc(a).astype('f4'), f'{O}/env', 26))
def seen(q1, q2):
    """Which points of the second recording (1 / distance both) some place in ROOM sees: from the point to the camera through the first recording, as find() in src/live/photo-gpu.js goes the other way. A way that comes out from behind an edge is free, one that comes out through a surface is not."""
    E, F, R, U = [np.array(V[k], 'f4') for k in ('eye', 'F', 'R', 'U')]; tan = np.array([*V['tan'], 1], 'f4'); M = q1.astype('f4') / 32767.5; H, W = M.shape; k = 4; h, w = q2.shape; y, x = np.mgrid[k // 2:h:k, k // 2:w:k]; z = q2[y, x]; ok = z > 0; y, x, z = y[ok], x[ok], 32767.5 / z[ok].astype('f4'); P = np.stack([((x + .5) / w * 2 - 1) * z, (1 - (y + .5) / h * 2) * z, z], 1).astype('f4'); every = np.arange(len(P)); n = np.zeros(len(P), 'i4')
    def one(c):
        c = np.array([(c - E) @ R, (c - E) @ U, (c - E) @ F], 'f4') / tan; s = np.zeros(len(P), bool); D = c - P; e = np.ones(len(P), 'f4')
        for a, b in [(P[:, 2] - g * P[:, i], D[:, 2] - g * D[:, i]) for i in (0, 1) for g in (1, -1)] + [(P[:, 2] - .7, D[:, 2])]: j = b < -1e-7; e[j] = np.minimum(e[j], -a[j] / b[j])
        e = np.maximum(e, 0); Q = P + D * e[:, None]; p, q = [np.stack([a[:, 0] / a[:, 2], a[:, 1] / a[:, 2], 1 / a[:, 2]], 1) for a in (P, Q)]; m = np.clip(np.ceil(np.maximum(abs(q[:, 0] - p[:, 0]) * W, abs(q[:, 1] - p[:, 1]) * H) / 4), 1, 160); go, old = every, np.zeros(len(P), 'f4')
        for i in range(161):
            go = go[i <= m[go]]
            if not len(go): break
            g = p[go] + (q[go] - p[go]) * (i / m[go]).astype('f4')[:, None]; v = M[np.clip(((1 - g[:, 1]) / 2 * H).astype('i4'), 0, H - 1), np.clip(((g[:, 0] + 1) / 2 * W).astype('i4'), 0, W - 1)]; out = g[:, 2] >= v
            if i: s[go[out]] = abs(v[out] - old[go[out]]) > .004 + .02 * v[out]
            old[go] = v; go = go[~out]
        s[go] |= e[go] < .999; return s      # it left the picture at a side: nobody knows
    with ThreadPoolExecutor(10) as ex:
        for s in ex.map(one, [ROOM[0] + (ROOM[1] - ROOM[0]) * np.array(t) for t in itertools.product((0, .33, .67, 1), (0, .25, .5, .75, 1), (0, .5, 1))]): n += s
    c = np.zeros((h // T, w // T), 'i4'); on = n > 1; np.add.at(c, (y[on] // T, x[on] // T), 1); c = np.pad(c > 0, 1); some = (q2.reshape(h // T, T, w // T, T) > 0).sum((1, 3)); near = c[:-2, 1:-1] | c[2:, 1:-1] | c[1:-1, :-2] | c[1:-1, 2:]; return c[1:-1, 1:-1] | near & (some > 0) & (some < T * T // 4)      # and the slivers beside them, which every fourth point misses
if not only or 'behind' in only:
    to = f'{O}/sharp/behind'; os.makedirs(to, exist_ok=True); w, h, q, G = live_stand.points(f'{B}/behind.exr', FAR); W, H = V['size']; b = np.frombuffer(gzip.open(f'{O}/depth.bin').read(), 'u1').astype('i8'); r = b[:W * H] + b[W * H:] * 256; r = np.where(r & 1, -(r + 1 >> 1), r >> 1).reshape(H, W); first = r.cumsum(0).cumsum(1) & 65535
    on = seen(first, q); at = np.argwhere(on); rows = -(-len(at) // (w // T)); table = np.zeros(on.shape, 'u2'); table[on] = np.arange(len(at)) + 1; print(f'{on.mean():.0%} of what is behind can be seen: {rows * T} rows'); open(f'{to}/tiles.bin', 'wb').write(gzip.compress(table.tobytes(), 9, mtime=0))
    def lay(a, t):
        o = np.zeros((rows * t, w // T * t, *a.shape[2:]), a.dtype)
        for i, (y, x) in enumerate(at): v, u = i // (w // T) * t, i % (w // T) * t; o[v:v + t, u:u + t] = a[y * t:(y + 1) * t, x * t:(x + 1) * t]
        return o
    open(f'{to}/depth.bin', 'wb').write(live_stand.steps(lay(q, T))); L += [(lay(a, T // 2 if n == 'thr' else T), f'{to}/{n}', crf) for n, (a, crf) in G.items()]
    D = tempfile.mkdtemp(dir=B); open(f'{D}/depth.bin', 'wb').write(live_stand.steps(q)); np.save(f'{D}/emit.npy', np.round(np.clip(G['emit'][0], 0, 1) * 255).astype('u1')); subprocess.run([shutil.which('python'), os.path.join(O, '../../../scene/signs.py'), S, f'behind={D}'], check=True); shutil.rmtree(D)
with ThreadPoolExecutor(4) as ex: list(ex.map(lambda l: pack.write(*l, speed, ('avif',)), L))
print(*[{n: os.path.getsize(f'{d}/{n}') // 1000 for n in sorted(os.listdir(d)) if os.path.isfile(f'{d}/{n}')} for d in (O, f'{O}/sharp', f'{O}/sharp/behind')], 'KB')
