"""The film's koi for the browser: its mesh, thinned, with everything the swimming and the light need.
blender -b --factory-startup -P scene/koi.py -> src/art/koi/koi.bin (gzip): uint32 vertices, triangles, sparks; int16 vertices x 18; uint32 triangles x 3; int16 sparks x 12."""
import sys, os, gzip; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [f'{ROOT}/.work/roller', f'{ROOT}/scene']
import bpy, numpy as np, props
K = {}
class Keep(props.NM):
    def build(s, name, col, mats, smooth=True, parent=None): K[name] = (np.concatenate(s.v), np.concatenate(s.f), np.concatenate(s.m), {k: np.concatenate(v) for k, v in s.a.items()}, [len(v) for v in s.v]); return bpy.data.objects.new(name, None)
props.NM = Keep; props._gn_modifier = lambda *a: None; col = bpy.data.collections.new('Koi'); bpy.context.scene.collection.children.link(col); props.build_koi(col)
V, T, n0 = [], [], 0
def normals(P, F):
    N = np.zeros_like(P); c = np.cross(P[F[:, 2]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 1]]); [np.add.at(N, F[:, i], c) for i in range(4)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
def put(P, N, A, ix, F, kind):
    """ix: which vertices stay; F: quads among those."""
    global n0; g = lambda k: A[k][ix]; q = lambda x, s: np.clip(np.round(np.asarray(x, float) * s), -32767, 32767)
    V.append(np.concatenate([q(P[ix], 400), q(N[ix], 32000), q(g('fdir'), 8000), q(g('flex'), 32000), q(g('fph'), 1000), q(g('puv'), 1000), q(g('hi'), 32000), q(g('vseed'), 32000), q(g('fb'), 32000), np.full((len(ix), 1), kind)], 1).astype('<i2')); T.append(np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) + n0); n0 += len(ix)
def grid(P, N, A, at, nu, nv, us, vs, kind, wrap=False): i = (np.array(us)[:, None] * nv + np.array(vs)[None]).ravel() + at; put(P, N, A, i, props.grid_faces(len(us), len(vs), wrap), kind)
P, F, M, A, L = K['KoiSkin']; N = normals(P, F); at = 0; ns = L[0] // 168; us = sorted({*range(0, 34, 2), *range(34, 138), *range(138, ns, 2), ns - 1}); grid(P, N, A, 0, ns, 168, us, range(0, 168, 2), 0, True); at = L[0]
for i in (1, 2): grid(P, N, A, at, 18, 40, range(18), range(0, 40, 2), 3, True); at += L[i]
for n in L[3:]: grid(P, N, A, at, 20, 8, range(20), range(0, 8, 2), 0, True); at += n
P, F, M, A, L = K['KoiScales']; N = normals(P, F); n = len(P) // 56; at = np.arange(n)[:, None] * 56; ix = (at + (np.array([0, 2, 4, 6])[:, None] * 8 + np.array([0, 3, 5, 7])[None]).ravel()[None]).ravel(); f = props.grid_faces(4, 4); put(P, N, A, ix, (f[None] + np.arange(n)[:, None, None] * 16).reshape(-1, 4), 1)
P, F, M, A, L = K['KoiFins']; N = normals(P, F); at = 0
for size, (nu, nv) in zip(L, ((157, 64), (125, 38), (97, 40), (61, 28), (97, 40), (61, 28), (67, 28))): assert size == nu * nv; grid(P, N, A, at, nu, nv, range(0, nu, 2), sorted({*range(0, nv, 2), nv - 1}), 2); at += size
P, F, M, A, L = K['KoiSparks']; q = lambda x, s: np.clip(np.round(np.asarray(x, float) * s), -32767, 32767); S = np.concatenate([q(A['rest'][::6], 400), q(A['fdir'][::6], 8000), q(A['flex'][::6], 32000), q(A['fph'][::6], 1000), q(A['puv'][::6], 1000) , q(A['vseed'][::6], 32000)], 1).astype('<i2')
V, T = np.concatenate(V), np.concatenate(T).astype('<u4'); print('[koi]', len(V), 'points', len(T), 'triangles', len(S), 'sparks', V.shape, S.shape); os.makedirs(f'{ROOT}/src/art/koi', exist_ok=True)
b = gzip.compress(np.array([len(V), len(T), len(S), 0], '<u4').tobytes() + V.T.tobytes() + S.T.tobytes() + (b'\0' * (-(V.nbytes + S.nbytes) % 4)) + T.tobytes(), 9); open(f'{ROOT}/src/art/koi/koi.bin', 'wb').write(b); print('[koi]', len(b) // 1000, 'KB')
