"""Shapes the film's builder (city.py) does not have: tubes that bend without gaps, letters with a body, brushed and handwritten letters, paper that curls, drops hanging from an edge.
Importing this also gives every CB.wire() the gapless tube.
Fonts (SIL Open Font License, from github.com/google/fonts, kept in .work/fonts): Yuji Syuku for the brush, Yusei Magic for the pen."""
import os, math, random, bpy, numpy as np, city as C
from mathutils import Vector, Matrix
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.work', 'fonts')); FILE = {'brush': 'YujiSyuku-Regular.ttf', 'pen': 'YuseiMagic-Regular.ttf'}
BRUSH, PEN = ('brush', .004), ('pen', .006)      # give these to C.text as `bold`


# ---------------------------------------------------------------- tubes
WIRE0 = C.CB.wire
def wire(s, pts, r=.02, n=4, mat='rubber'):
    """One skin along all the points; every joint is a mitre."""
    P = [Vector(p) for p in pts]; P = [p for i, p in enumerate(P) if not i or (p - P[i - 1]).length > 1e-6]
    if len(P) < 3: return WIRE0(s, P, r, n, mat)
    d = [(b - a).normalized() for a, b in zip(P, P[1:])]; loop = (P[0] - P[-1]).length < 1e-5; u = d[0].orthogonal().normalized(); R = []
    for i, p in enumerate(P):
        a = d[i - 1] if i else (d[-1] if loop else d[0]); c = d[i] if i < len(d) else (d[0] if loop else d[-1]); m = a + c; m = m.normalized() if m.length > .2 else a; e = a if i else c; w = e.cross(u); q = max(.25, e.dot(m))
        R.append([p + o - e * (o.dot(m) / q) for o in ((u * math.cos(t) + w * math.sin(t)) * r for t in (math.tau * j / n for j in range(n)))])
        if 0 < i < len(d): u = d[i - 1].rotation_difference(d[i]) @ u
    if loop: R[-1] = R[0]
    s.loft(R, mat, True, False)
C.CB.wire = wire


# ---------------------------------------------------------------- letters
GLYPHS0 = C.glyphs
def one(b):
    """The builder's font writes 1 as a bare bar, so that 1BRC reads as IBRC: a stem with a flag and a foot."""
    L, R, x, l, r, T = .245 - b, .343 + b, .105 - b, .115 - b, .473 + b, .682 + b; V = np.array([(l, -b), (L, -b), (R, -b), (r, -b), (r, .088 + b), (R, .088 + b), (L, .088 + b), (l, .088 + b), (R, T), (L, T), (x, .568 + b), (x, .462 - b), (L, .552 - b)], 'f'); return V, [(0, 1, 6, 7), (1, 2, 5, 6), (2, 3, 4, 5), (6, 5, 8, 9, 12), (11, 12, 9, 10)], V.min(0), V.max(0)
def glyphs(chars, bold=0.0):
    if not isinstance(bold, tuple):
        for ch in set(chars) - {' '}:
            if (ch, bold) in C._GL: continue
            if ch == '1': C._GL[ch, bold] = one(bold); continue
            GLYPHS0(ch, 0.0)
            if bold and not ch.isascii():      # thickened, a character of twenty strokes closes up into a square: the fuller it is, the less it gets
                g = C._GL[ch, 0.0]; full = sum(abs(sum(g[0][a][0] * g[0][b][1] - g[0][b][0] * g[0][a][1] for a, b in zip(f, f[1:] + f[:1]))) / 2 for f in g[1]) / max(1e-6, float(np.prod(g[3] - g[2]))); b = round(bold * min(1, max(0, (.46 - full) / .08)), 4); GLYPHS0(ch, b); C._GL[ch, bold] = C._GL[ch, b]
            else: GLYPHS0(ch, bold)
        return
    for ch in set(chars) - {' '}:
        if (ch, bold) in C._GL: continue
        cu = bpy.data.curves.new('g', 'FONT'); cu.font = bpy.data.fonts.load(os.path.join(D, FILE[bold[0]]), check_existing=True); cu.body = ch; cu.size = 1; cu.resolution_u = 4; cu.offset = bold[1]
        o = bpy.data.objects.new('g', cu); me = bpy.data.meshes.new_from_object(o); V = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)[:, :2]
        C._GL[ch, bold] = (V, [tuple(p.vertices) for p in me.polygons], V.min(0) if len(V) else np.zeros(2), V.max(0) if len(V) else np.zeros(2)); bpy.data.objects.remove(o); bpy.data.curves.remove(cu); bpy.data.meshes.remove(me)
C.glyphs = glyphs
def raised(b, s, O, R, U, size, mat, depth=.008, vertical=False, bold=0.0, track=.10):
    """C.text with a body: O lies on the wall, the faces stand `depth` in front of it."""
    N = Vector(R).cross(Vector(U)).normalized(); f0 = len(b.f); C.text(b, s, Vector(O) + N * depth, R, U, size, mat, vertical, bold, track); F = b.f[f0:]; E = {(p, q) for f in F for p, q in zip(f, f[1:] + f[:1])}; back = {}
    def under(i):
        if i not in back: back[i] = b.verts([Vector(b.v[i]) - N * depth])[0]
        return back[i]
    for p, q in E:
        if (q, p) not in E: b.face((q, p, under(p), under(q)), mat)


# ---------------------------------------------------------------- paper and water
def curl(b, i0, h, a, r):
    """Everything drawn since vertex i0 is on one sheet, h high, hanging from its top edge and facing -y: the lower corners come away from the wall by about a metres, never both the same."""
    l, c, q = a * r.uniform(.25, 1.0), a * r.uniform(.25, 1.0), r.uniform(1.7, 2.6); wave = a * r.uniform(-.12, .12); w = max((abs(p[0]) for p in b.v[i0:]), default=1) or 1
    for i in range(i0, len(b.v)): x, y, z = b.v[i]; t = min(1, max(0, (h / 2 - z) / h)); u = x / w; b.v[i] = (x, y - t ** q * (l * (1 - u) / 2 + c * (1 + u) / 2 + .35 * a * u * u) - wave * t * math.sin(3 * x / w), z)
def sheet(b, w, h, mat, nx=10, nz=14):
    X, Z = np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-h / 2, h / 2, nz + 1); b.loft([[(x, 0, z) for x in X] for z in Z], mat, False)
def drops(b, a, c, mat='dropw', step=.045, seed=0, size=.0034):
    """Rain gathering under an edge from a to c: beads of every size, the fullest ones about to fall."""
    r = random.Random(seed); a, c = Vector(a), Vector(c); L = (c - a).length; t = r.uniform(0, step); K = b.M.copy()
    while t < L:
        s = size * r.uniform(.45, 1.25); k = max(0, (s / size - .7) * 1.6); b.M = K @ Matrix.Translation(a.lerp(c, t / L)); b.revolve([(0, .0004), (s * .72, 0), (s, -s * .55), (s * .96, -s * (1.0 + k * .4)), (s * .62, -s * (1.6 + k)), (0, -s * (1.9 + k * 1.2))], 10, mat, 'Z'); t += step * r.expovariate(1.0) + s * 2.2
    b.M = K
def drape(b, s, O, size, mat, fn, step=.016, **k):
    """C.text laid onto a surface that is not flat: fn(x, z) -> y. Cut into upright strips first, so that it can follow the folds."""
    import bmesh
    t = C.CB(); C.text(t, s, O, (1, 0, 0), (0, 0, 1), size, mat, **k); m = bmesh.new(); V = [m.verts.new(p) for p in t.v]; X = [p[0] for p in t.v]
    for f in t.f:
        try: m.faces.new([V[i] for i in f])
        except ValueError: pass
    for x in np.arange(min(X) + step, max(X), step): bmesh.ops.bisect_plane(m, geom=[*m.verts, *m.edges, *m.faces], plane_co=(x, 0, 0), plane_no=(1, 0, 0))
    m.verts.index_update(); i = b.verts([(v.co.x, fn(v.co.x, v.co.z), v.co.z) for v in m.verts])[0]
    for f in m.faces: b.face([i + v.index for v in f.verts], mat)
    m.free()
