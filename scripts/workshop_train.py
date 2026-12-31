"""Pack the weights the project's own C++ trained (scripts/workshop_train.cpp) for the workshop bench.
python scripts/workshop_train.py            quantize to int8, score on the 10,000 test digits, write net.bin and net.js
python scripts/workshop_train.py seed ...   train the same network in numpy instead, only to see how much runs differ
Kept from the C++: weights and biases uniform in [-0.5, 0.5), alpha 0.10, a full batch of 60,000, `i <= STEPS` (so one
update more; the repo has 500, the site 2,500), and one shared bias step per layer (db is the sum over the whole matrix, not per row)."""
import os, sys, json, numpy as np
STEPS = 2500
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); D = f'{R}/.work/ref/BackPropagation/Data'; C = f'{R}/.work/mnist.npz'
def load():
    if not os.path.exists(C):
        a, b = (np.loadtxt(f'{D}/mnist_{n}.csv', delimiter=',', dtype=np.uint8) for n in ('train', 'test')); np.savez_compressed(C, a=a, b=b)
    z = np.load(C); return z['a'], z['b']
def forward(X, W1, b1, W2, b2):
    H = np.maximum(W1 @ X + b1, 0); Z = W2 @ H + b2; E = np.exp(Z); return H, E / E.sum(0)
def accuracy(X, y, *p): return float((forward(X, *p)[1].argmax(0) == y).mean())
def train(X, y, seed):
    r = np.random.default_rng(seed); W1, b1, W2, b2 = (r.uniform(-.5, .5, s) for s in ((10, 784), (10, 1), (10, 10), (10, 1))); n = y.size; Y = np.eye(10)[y].T
    for i in range(STEPS + 1):
        H, A = forward(X, W1, b1, W2, b2); d2 = A - Y; d1 = (W2.T @ d2) * (H > 0)
        W2 = W2 - .1 * (d2 @ H.T) / n; b2 = b2 - .1 * d2.sum() / n; W1 = W1 - .1 * (d1 @ X.T) / n; b1 = b1 - .1 * d1.sum() / n
    return W1, b1, W2, b2
def pack(p):
    """int8, one scale per row; biases stay float32 in the JSON."""
    W1, b1, W2, b2 = p; s1, s2 = (np.abs(w).max(1) / 127 for w in (W1, W2)); q1, q2 = (np.rint(w / s[:, None]).astype(np.int8) for w, s in ((W1, s1), (W2, s2)))
    f = lambda a: [float(f'{v:.7g}') for v in np.ravel(a)]; return q1, q2, dict(s1=f(s1), b1=f(b1), s2=f(s2), b2=f(b2))
def unpack(q1, q2, j): c = lambda k: np.array(j[k])[:, None]; return q1 * c('s1'), c('b1'), q2 * c('s2'), c('b2')
if __name__ == '__main__':
    a, b = load(); y, yt = a[:, 0].astype(int), b[:, 0].astype(int); X, Xt = a[:, 1:].T / 255., b[:, 1:].T / 255.
    for seed in map(int, sys.argv[1:]): p = train(X, y, seed); print(f'numpy, seed {seed}: train {accuracy(X, y, *p):.4%} test {accuracy(Xt, yt, *p):.4%}', flush=True)
    if len(sys.argv) == 1:
        p = [np.loadtxt(f'{R}/.work/net_{n}.csv', delimiter=',', ndmin=2) for n in ('W1', 'b1', 'W2', 'b2')]; q1, q2, j = pack(p); acc = accuracy(Xt, yt, *unpack(q1, q2, j)); O = f'{R}/src/shops/workshop'
        print(f'C++ weights: train {accuracy(X, y, *p):.4%} test {accuracy(Xt, yt, *p):.4%} | int8 test {acc:.4%}'); open(f'{O}/net.bin', 'wb').write(q1.tobytes() + q2.tobytes())
        open(f'{O}/net.js', 'w', newline='\n').write(f'// scripts/workshop_train.py, from the C++ run\nexport const accuracy = {round(acc * 100, 2)}, steps = {STEPS};\nexport const scale = {json.dumps(j)};\n')
