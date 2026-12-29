"""Average seeds, reject fireflies, denoise every light layer, one layer in memory at a time.  PY scene/clean.py out.npz in1.exr [in2.exr ...] [w=4032]   (positions: OUT_data.exr, see still.sh)
w: keep the layers this wide; what was rendered larger is cleaned at full size and then scaled down."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, OpenImageIO as oiio, oidn, time
class Layers:
    """The passes of one render, read when asked for."""
    def __init__(s, p):
        s.f = oiio.ImageInput.open(p); s.at = {}; i = 0
        while s.f.seek_subimage(i, 0): s.at[s.f.spec().getattribute('name').split('.', 1)[-1]] = i; i += 1
    def __getitem__(s, k): s.f.seek_subimage(s.at[k], 0); return s.f.read_image(s.at[k], 0, 0, min(3, s.f.spec().nchannels), 'float')
def clean(paths, w=0):
    t = time.time(); D = [Layers(p) for p in paths]; dn = oidn.Denoiser(); out = {}
    def mean(k):
        m = D[0][k]
        for d in D[1:]: m += d[k]
        m /= len(D); return m
    def less(a):
        if not w or w >= a.shape[1]: return a
        h = round(a.shape[0] * w / a.shape[1]); return np.maximum(oiio.ImageBufAlgo.resize(oiio.ImageBuf(np.ascontiguousarray(a)), 'lanczos3', 0, roi=oiio.ROI(0, w, 0, h, 0, 1, 0, 3)).get_pixels(oiio.FLOAT).reshape(h, w, 3), 0)
    alb, nor = dn.guide('albedo', mean('Denoising Albedo')), dn.guide('normal', mean('Denoising Normal'))
    for q in [q for q in D[0].at if q.startswith('Combined_')]:
        k = q[9:]
        if len(D) > 2:       # a dot far brighter in one seed than in all others is a firefly
            X = [d[q] for d in D]; Y = np.stack([x.max(-1) for x in X]); i = Y.argmax(0); o = np.partition(Y, -2, 0)[-2]; bad = Y.max(0) > o * 4 + .05; c = sum(X); n = np.full(bad.shape, len(X), 'f4')
            for j, x in enumerate(X): m = bad & (i == j); c[m] -= x[m]; n[m] -= 1
            c /= n[..., None]; print(k, 'fireflies', int(bad.sum()), flush=True); del X, Y
        else: c = mean(q)
        out[k] = less(dn.run(np.maximum(c, 0), alb, nor, clean=True)).astype('f2')
    print(f'[clean] {time.time() - t:.0f}s'); return out
if __name__ == '__main__': A = [a for a in sys.argv[2:] if a[:2] != 'w=']; np.savez(sys.argv[1], **clean(A, int(next((a[2:] for a in sys.argv if a[:2] == 'w='), 0))))
