"""Turn a cleaned room render into web files.  PY scene/pack_room.py ROOM VIEW in.npz [cpu-used=0] -> src/art/rooms/ROOM/VIEW-WIDTH/{base,live,depth}, src/art/rooms/ROOM.json
base = every light but the live surfaces; live = the light of plain white live surfaces. BLEND.json (from street.py) holds their corners."""
import sys, os, json, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import grade, layout, pack; from concurrent.futures import ThreadPoolExecutor
PAPER = {'jobs.board', 'post.letter', 'school.spines', 'workshop.plate'}
def main(room, view, src, speed=0):
    R = pack.R; d = np.load(src); g = {k: d[k].astype('f4') for k in d.files if k[0] != '_'}; Z = grade.read(src[:-4] + '_data.exr')['Depth'][..., 0]; H, W = Z.shape; live = g.pop('live'); base = sum(g.values()); cam = layout.CAMS[f'{room}_{view}']
    S = {k.split('.')[1]: dict(at=[[round(x, 4) for x in p] for p in v], **({'paper': 1} if k in PAPER else {})) for k, v in json.load(open(f'{R}/.work/street_land.json')).items() if k.split('.')[0] == room}
    z = np.clip(np.log2(np.clip(Z, .25, 1024)) / 10 + .2, 0, 1); jobs = []; tiers = []
    for w in pack.TIERS[view]:
        w = 2 * round(w * (W / H) / (16 / 9) / 2) if view == 'land' else w      # wider rooms keep the height of the 16:9 sizes
        if w > W * 1.01: continue
        o = f'{R}/src/art/rooms/{room}/{view}-{w}'; os.makedirs(o, exist_ok=True); h = round(H * w / W); tiers.append([w, h]); q = pack.size(z[..., None], w // 4, h // 4)
        jobs += [(pack.enc(np.maximum(pack.size(base, w), 0)), f'{o}/base', 15, speed), (pack.enc(np.maximum(pack.size(live, w), 0)), f'{o}/live', 17, speed), (np.concatenate([q * 0, q, q * 0], -1), f'{o}/depth', 20, speed)]
    with ThreadPoolExecutor(5) as ex: res = list(ex.map(lambda a: pack.write(*a), jobs))
    f = f'{R}/src/art/rooms/{room}.json'; J = json.load(open(f)) if os.path.exists(f) else {}; J[view] = dict(cam=cam, over=pack.OVER, aspect=W / H, tiers=tiers, surf=S); json.dump(J, open(f, 'w'), separators=(',', ':')); print(room, view, [(n, z['avif'] // 1000, z['webp'] // 1000) for n, z in res])
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], sys.argv[3], *map(int, sys.argv[4:5]))
