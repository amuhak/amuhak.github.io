"""Average seeds, reject fireflies, denoise every light layer.  PY scene/clean.py out.npz in1.exr [in2.exr ...]   (positions: OUT_data.exr, see still.sh)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, grade, oidn, time
def clean(paths):
    t = time.time(); D = [grade.read(p) for p in paths]; dn = oidn.Denoiser(); mean = lambda k: sum(d[k][..., :3] for d in D) / len(D)
    alb, nor = dn.run(mean('Denoising Albedo'), hdr=False), dn.run(mean('Denoising Normal') * .5 + .5, hdr=False) * 2 - 1; out = {}
    for k in grade.groups(D[0]):
        X = np.stack([d['Combined_' + k][..., :3] for d in D])
        if len(D) > 2:       # a dot far brighter in one seed than in all others is a firefly
            Y = X.max(-1); i = Y.argmax(0); o = np.sort(Y, 0)[-2]; bad = Y.max(0) > o * 4 + .05; m = np.ones(Y.shape, 'f4'); np.put_along_axis(m, i[None], np.where(bad, 0, 1)[None].astype('f4'), 0); c = (X * m[..., None]).sum(0) / m.sum(0)[..., None]; print(k, 'fireflies', int(bad.sum()))
        else: c = X.mean(0)
        out[k] = dn.run(np.maximum(c, 0), alb, nor, clean=True)
    print(f'[clean] {time.time() - t:.0f}s'); return out
if __name__ == '__main__': np.savez(sys.argv[1], **{k: v.astype('f2') if k[0] != '_' else v for k, v in clean(sys.argv[2:]).items()})
