"""Mix light layers and apply the film's tone curve, for looking at.  PY scene/grade.py in.exr out.png [city=.1 name=1 ...] [exp=0] [w=1200]     (PY = .work/blender/5.3/python/bin/python.exe)"""
import sys, os, numpy as np, OpenImageIO as oiio, PyOpenColorIO as ocio
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../.work/blender/5.3/datafiles/colormanagement/config.ocio')
def read(p, only=None):
    """-> dict pass name -> HxWxC float array. only: these passes"""
    f = oiio.ImageInput.open(p); d = {}; i = 0
    while f.seek_subimage(i, 0):
        k = f.spec().getattribute('name').split('.', 1)[-1]; i += 1
        if not only or k in only: d[k] = f.read_image(i - 1, 0, 0, f.spec().nchannels, 'float')
    f.close(); return d
def tone(x, exp=0.0, look='AgX - Medium High Contrast'):
    c = ocio.Config.CreateFromFile(B); g = ocio.GroupTransform(); t = ocio.DisplayViewTransform(src='Linear Rec.709', display='sRGB', view='AgX', looksBypass=True); p = ocio.LegacyViewingPipeline(); p.setDisplayViewTransform(t); p.setLooksOverrideEnabled(True); p.setLooksOverride(look)
    q = p.getProcessor(c, c.getCurrentContext()).getDefaultCPUProcessor(); y = np.ascontiguousarray(x[..., :3] * 2 ** exp, 'f4'); q.applyRGB(y); return np.clip(y, 0, 1)
def save(y, path, w=0):
    b = oiio.ImageBuf(np.ascontiguousarray(y, 'f4'))
    if w and w != y.shape[1]: b = oiio.ImageBufAlgo.resize(b, 'lanczos3', 0, roi=oiio.ROI(0, w, 0, round(y.shape[0] * w / y.shape[1]), 0, 1, 0, 3))
    b.set_write_format('uint8'); os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True); b.write(path)
def groups(d): return {k[9:]: v[..., :3] for k, v in d.items() if k.startswith('Combined_')}
if __name__ == '__main__':
    kv = dict(q.split('=') for q in sys.argv[3:]); d = read(sys.argv[1]); g = groups(d); w = {k: float(kv.get(k, 1 if 'all' not in kv else kv['all'])) for k in g}; y = tone(sum(g[k] * w[k] for k in g), float(kv.get('exp', 0)))
    save(y, sys.argv[2], int(kv.get('w', y.shape[1]))); print(sys.argv[2], y.shape, {k: round(float(v.mean()), 4) for k, v in g.items()})
