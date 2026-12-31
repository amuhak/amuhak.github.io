"""The film's koi for the browser: its mesh, thinned, with everything the swimming and the light need.
blender -b --factory-startup -P scene/koi.py -> src/art/koi/koi.bin (gzip): uint32 vertices, triangles, sparks; int16 vertices x 18; uint32 triangles x 3; int16 sparks x 12."""
import sys, os, gzip; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [f'{ROOT}/.work/roller', f'{ROOT}/scene']
import bpy, numpy as np, props
K = {}
class Keep(props.NM):
    def build(s, name, col, mats, smooth=True, parent=None): K[name] = (np.concatenate(s.v), np.concatenate(s.f), np.concatenate(s.m), {k: np.concatenate(v) for k, v in s.a.items()}, [len(v) for v in s.v]); return bpy.data.objects.new(name, None)
props.NM = Keep; props._gn_modifier = lambda *a: None; col = bpy.data.collections.new('Koi'); bpy.context.scene.collection.children.link(col); 
# The film sees this fish from far away; close by, its head sat on it like a cap and its tail grew out of a stump. So here the gill cover lies flat and the scales start small, right behind it and out of the forehead.
ss, relief, G = props.np_ss, props._koi_relief, lambda d, w: np.exp(-(d / w) ** 2)
def flat(s, P):
    d, cr, ri = relief(s, P); z = P[..., 2]; r = s - props._gill_s(z); g = ss(3.9, 2.4, z); step = lambda h, a, w: h * ss(a, -.3, r) * np.where(r < 0, 1, np.exp(-np.maximum(r, 0) / w))
    return d - g * (step(.5, -4.5, .16) - .35 * G(r - .4, .3)) + g * (step(.22, -7, .8) - .05 * G(r - .4, .3)), cr * (1 - .75 * g * G(r - .32, .35)), ri * (1 - .55 * g * G(r + .12, .3))
def start(z): k = ss(1.4, 4.2, z); return (props._gill_s(z) + .05) * (1 - k) + 12.4 * k
props._koi_relief, props._scale_start = flat, start; props.build_koi(col); nose = props.KOI_NOSE
P, F, M, A, L = K['KoiSkin']; n = L[0]; A['puv'][:n, 0] = ss(4.2, .4, nose - P[:n, 1] - start(P[:n, 2]))      # the bare skin runs on under the first scales
P, F, M, A, L = K['KoiScales']; C = A['rest']; g = ss(-.2, 2.6, nose - C[:, 1] - start(C[:, 2])); P[:] = C + (P - C) * (.55 + .45 * g)[:, None]; A['flex'] = g.astype('f4')[:, None]      # flex: how far this scale has come out of the skin (scales have no use for it otherwise)
# the rays of the tail start under the last scales, stay as close together as the body is high there, and lie on the film's fan from half their length on
P, F, M, A, L = K['KoiFins']; T = P[:L[0]].reshape(157, 64, 3); q, r = np.linspace(-1, 1, 157)[:, None], np.linspace(0, 1, 64)[None]; T[..., 1] += (nose - (46 + 1.2 * (1 - q * q)) - T[:, :1, 1]) * (1 - ss(0, .36, r)); s = nose - T[..., 1]; high = np.interp(s, [46, 47, 50, 54, 62], [2.5, 2.45, 2.7, 3.8, 6.4]); k = ss(.03, .5, r); T[..., 2] = T[..., 2] * k + (.08 + .93 * q * high) * (1 - k)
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
