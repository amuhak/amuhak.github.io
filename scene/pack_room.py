"""Turn a cleaned room render into web files.  PY scene/pack_room.py ROOM VIEW in.npz [cpu-used=0] -> src/art/rooms/ROOM/VIEW-WIDTH/{base,live,depth}, src/art/rooms/ROOM.json
base = every light but the live surfaces; live = the light of plain white live surfaces. The scene's .json (from room.py, or street.py for the arcade) holds their corners."""
import sys, os, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import grade, layout, pack; from concurrent.futures import ThreadPoolExecutor
PAPER = {'raytracing.counter', 'onebrc.receipt', 'jobs.board', 'post.letter', 'school.blackboard', 'school.spines', 'workshop.plate', 'station.shade'}; LIGHT = {'school.tube', 'post.shoji', 'station.track', 'station.shade', 'station.wall'}; LOOK = {'school': dict(gain=1, spill=1)}      # LIGHT: a lamp whose brightness a canvas sets, not something to read
def mask(live, cam, at, out, w=1536):
    """How much of a clear live pane is to be seen, laid out on the pane itself: 0 where something in the room stands before it."""
    H, W = live.shape[:2]; n = lambda v: v / np.linalg.norm(v); loc = np.array(cam['loc'], float); F = n(np.array(cam['aim'], float) - loc); r = n(np.cross(F, [0, 0, 1])); U = np.cross(r, F); tx = np.tan(np.radians(cam['hfov'] / 2)); ty = tx * H / W; q = np.array(at, float); h = round(w * np.linalg.norm(q[3] - q[0]) / np.linalg.norm(q[1] - q[0]))
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); d = q[0] + (q[1] - q[0]) * u[..., None] + (q[3] - q[0]) * v[..., None] - loc; z = d @ F; x = (d @ r / z / tx * .5 + .5) * W - .5; y = (.5 - d @ U / z / ty * .5) * H - .5; ok = (z > 0) & (x > 0) & (y > 0) & (x < W - 2) & (y < H - 2); x, y = np.where(ok, x, 0), np.where(ok, y, 0); i, j = x.astype(int), y.astype(int); a, b = x - i, y - j; L = live.mean(-1); s = L[j, i] * (1 - a) * (1 - b) + L[j, i + 1] * a * (1 - b) + L[j + 1, i] * (1 - a) * b + L[j + 1, i + 1] * a * b
    m = np.clip((np.where(ok, s, 1) - .45) / .45, 0, 1); m = m * m * (3 - 2 * m); print('mask', w, h, pack.write(np.repeat(m[..., None], 3, -1), out, 24, 4, ('avif',)))
def main(room, view, src, speed=0):
    R = pack.R; d = np.load(src); g = {k: d[k].astype('f4') for k in d.files if k[0] != '_'}; Z = grade.read(src[:-4] + '_data.exr')['Depth'][..., 0]; H, W = Z.shape; live = g.pop('live'); base = sum(g.values()); cam = layout.CAMS[f'{room}_{view}']
    S = {k.split('.')[1]: dict(at=[[round(x, 4) for x in p] for p in v], **({'paper': 1} if k in PAPER else {}), **({'light': 1} if k in LIGHT else {})) for k, v in json.load(open(next(p for p in (f'{R}/.work/room_{room}_{view}.json', f'{R}/.work/street_land.json') if os.path.exists(p)))).items() if k.split('.')[0] == room}
    if 'wall' in S: S = {'wall': S.pop('wall'), **S}      # what hangs on it is drawn after it
    if 'track' in S: S['shade'] = dict(S['track'], paper=1); mask(live, cam, S['track']['at'], f'{R}/src/shops/station/track-mask')
    z = np.clip(np.log2(np.clip(Z, .25, 1024)) / 10 + .2, 0, 1); jobs = []; tiers = []; near = z.copy()
    for ax in (0, 1):      # edges reach two pixels out, as on the street
        for s in (-1, 1, -1, 1): near = np.minimum(near, np.roll(near, s, ax))
    for w in pack.TIERS[view]:
        w = 2 * round(w * (W / H) / (16 / 9) / 2) if view == 'land' else w      # wider rooms keep the height of the 16:9 sizes
        if w > W * 1.01: continue
        o = f'{R}/src/art/rooms/{room}/{view}-{w}'; os.makedirs(o, exist_ok=True); h = round(H * w / W); tiers.append([w, h]); a, c = h // 2, w // 2; q = near[((np.arange(a) + .5) * H / a).astype(int)][:, ((np.arange(c) + .5) * W / c).astype(int)][..., None]
        jobs += [(pack.enc(np.maximum(pack.size(base, w), 0)), f'{o}/base', 15, speed), (pack.enc(np.maximum(pack.size(live, w), 0)), f'{o}/live', 17, speed), (np.concatenate([q * 0, q, q * 0], -1), f'{o}/depth', 12, speed)]
    with ThreadPoolExecutor(5) as ex: res = list(ex.map(lambda a: pack.write(*a), jobs))
    f = f'{R}/src/art/rooms/{room}.json'; J = json.load(open(f)) if os.path.exists(f) else {}; J[view] = dict(cam=cam, over=pack.OVER, aspect=W / H, tiers=tiers, surf=S, **LOOK.get(room, {})); json.dump(J, open(f, 'w'), separators=(',', ':')); print(room, view, [(n, z['avif'] // 1000, z['webp'] // 1000) for n, z in res])
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], sys.argv[3], *map(int, sys.argv[4:5]))
