"""Thin MNIST's handwriting back to pen lines, to test the scope with real people's strokes. Writes .work/strokes_*.bin for workshop_check.mjs."""
import os, sys, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from workshop_train import load, R
U = 4
def thin(b):
    """Zhang-Suen, a batch at a time."""
    while True:
        n = b.sum()
        for step in (0, 1):
            q = np.pad(b, ((0, 0), (1, 1), (1, 1))); g = lambda y, x: q[:, 1 + y:q.shape[1] - 1 + y, 1 + x:q.shape[2] - 1 + x]
            p = [g(-1, 0), g(-1, 1), g(0, 1), g(1, 1), g(1, 0), g(1, -1), g(0, -1), g(-1, -1)]; s = sum(v.astype(np.int8) for v in p); t = sum((~p[i] & p[(i + 1) % 8]).astype(np.int8) for i in range(8))
            c = ~(p[0] & p[2] & p[4]) & ~(p[2] & p[4] & p[6]) if step == 0 else ~(p[0] & p[2] & p[6]) & ~(p[0] & p[4] & p[6]); b = b & ~((s >= 2) & (s <= 6) & (t == 1) & c)
        if b.sum() == n: return b
def lines(im):
    ys, xs = np.nonzero(im); on = set(zip(xs.tolist(), ys.tolist())); out = [(x, y, x + a, y + b) for x, y in on for a, b in ((1, 0), (0, 1), (1, 1), (1, -1)) if (x + a, y + b) in on and not (a and b and ((x + a, y) in on or (x, y + b) in on))]
    return out or [(x, y, x, y) for x, y in on]
a, b = load()
for name, d in (('train', a[:10000]), ('test', b)):
    big = np.stack([np.asarray(Image.fromarray(r.reshape(28, 28)).resize((28 * U, 28 * U), Image.BICUBIC)) > 110 for r in d[:, 1:]]); s = np.concatenate([thin(big[i:i + 1000]) for i in range(0, len(big), 1000)]); f = open(f'{R}/.work/strokes_{name}.bin', 'wb')
    for y, im in zip(d[:, 0], s): l = lines(im); f.write(np.array([y, len(l)], '<u2').tobytes() + np.array(l, 'u1').tobytes())
    print(name, len(d))
