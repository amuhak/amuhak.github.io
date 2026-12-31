"""PY scene/view.py in.npz out.png "all=1" "all=0 name=1 city=.06" ... : one graded picture per weight set, side by side (portrait) or stacked."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, grade
d = np.load(sys.argv[1]); g = {k: d[k].astype('f4') for k in d.files if k[0] != '_'}; Y = []
for s in sys.argv[3:]: kv = {k: float(v) for k, v in (q.split('=') for q in s.split())}; Y.append(grade.tone(sum(g[k] * kv.get(k, kv.get('all', 1)) for k in g), kv.get('exp', 0)))
grade.save(np.concatenate(Y, 0 if Y[0].shape[1] > Y[0].shape[0] else 1), sys.argv[2])
