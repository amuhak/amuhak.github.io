"""WordleSolver: a corner of an old game cafe on a wet night. The cabinet KOTODAMA in wood veneer, a booth at the window, two quieter machines at the back."""
from kit import *; from rooms.parts import *; from rooms import views; import life, itertools, numpy as np; from mathutils import noise as mn
S0, Sn, Su = Vector((0, .378, 1.362)), Vector((0, -math.cos(math.radians(12.2)), math.sin(math.radians(12.2)))), Vector((0, math.sin(math.radians(12.2)), math.cos(math.radians(12.2))))      # the tube: middle, facing, up
KO, Kd = Vector((0, .100, .958)), Vector((0, math.cos(math.radians(24)), math.sin(math.radians(24)))); Kn = Vector((0, -Kd.z, Kd.y))                                                              # the keys
def own():
    M = C.MT; timber('veneer', (.17, .070, .030), (.075, .028, .013), .34, 'z', coat=.45); timber('panelw', (.115, .047, .021), (.050, .019, .010), .46, 'z', coat=.15); timber('tablew', (.20, .085, .036), (.09, .034, .015), .30, coat=.6)
    plastic('bezel', (.012, .011, .012), .34, grain=.15); plastic('deckm', (.030, .026, .025), .40, grain=.35); plastic('velvet', (.17, .018, .020), .85); plastic('vinyl', (.115, .014, .016), .40, coat=.35, grain=.12); plastic('wallg', (.030, .062, .052), .80); plastic('curtain', (.24, .10, .055), .9); plastic('icecream', (.74, .66, .50), .42, coat=.25); plastic('piping', (.36, .27, .17), .4, coat=.3); clear('glassc', (.96, .99, .97), 1.47); clear('sodag', (.34, .93, .50), 1.34, (.02, .30, .09), .30); clear('icecube', (.86, .97, .88), 1.12); plastic('leafg', (.020, .070, .022), .5); plastic('skirt2', (.045, .020, .012), .5)
    m, g = C.material('capclear'); g.out(g.n('MixShader', {0: g.m('ADD', .10, g.m('MULTIPLY', g.n('LayerWeight', {'Blend': .35}).outputs['Fresnel'], .55)), 1: g.n('BsdfTransparent', {'Color': (.90, .92, .93, 1)}).outputs[0], 2: g.n('BsdfPrincipled', {'Base Color': (.55, .57, .58, 1), 'Roughness': .06, 'Coat Weight': 1.0}).outputs[0]}).outputs[0]); M['capclear'] = m
    glow('opal', (1, .60, .28), 1.5); glow('mq', (1, .68, .40), .42); glow('coin', (1, .25, .03), 1.6); picture('outside', views.path('arcade'), emit=1.0)
    for i in range(8): picture(f'game{i}', f'{ROOT}/scene/art/game{i}.png', emit=.42)
    m, g = C.material('carpet'); p = g.pos(); x, y, _ = g.xyz(p); s = .34; a = lambda v: g.m('ABSOLUTE', g.m('SUBTRACT', g.m('FRACT', g.m('DIVIDE', v, s)), .5)); d = g.m('ADD', a(x), a(y)); k = g.m('MAXIMUM', g.m('LESS_THAN', d, .13), g.m('MULTIPLY', g.m('GREATER_THAN', d, .46), g.m('LESS_THAN', d, .54))); n = g.noise(p, 260, 3, .7); g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', g.mix(k, (.105, .014, .018), (.20, .095, .035)), scale=g.rng(n, .3, .7, .6, 1.2)), 'Roughness': .95, 'Sheen Weight': .3, 'Normal': bump(g, n, .8, .003)}).outputs[0]); M['carpet'] = m
    from rooms import workshop; keep = dict(M); workshop.own(); M['rain'] = M['rainpane']; M.update({k: v for k, v in keep.items() if k != 'rainpane'})


def clear(name, c, ior, glow=None, s=0):
    """Glass or a drink: it bends the view, and lets lamplight through instead of leaving a black shadow."""
    m, g = C.material(name); q = g.n('BsdfGlass', {'Color': (*c, 1), 'IOR': ior, 'Roughness': 0.0}).outputs[0]
    if glow: q = g.n('AddShader', {0: q, 1: g.n('Emission', {'Color': (*glow, 1), 'Strength': s}).outputs[0]}).outputs[0]
    g.out(g.n('MixShader', {0: g.n('LightPath').outputs['Is Shadow Ray'], 1: q, 2: g.n('BsdfTransparent', {'Color': (*c, 1)}).outputs[0]}).outputs[0]); C.MT[name] = m
def turned(P, n=7): return [(max(0, v.x), v.y) for v in curve([(r, z, 0) for r, z in P], n)]
PROF = [(.10, 0), (.10, .10), (.0, .12), (0, .80), (-.055, .865), (-.055, .925), (.215, 1.045), (.275, 1.10), (.415, 1.735), (.235, 1.785), (.205, 1.81), (.205, 2.02), (.25, 2.06), (.82, 2.06), (.82, 0)]
def sides(k, F, body='veneer', trim='skirt2', W=.37, t=.022):
    b = k.b; b.M = F
    for s in (-1, 1):
        x0, x1 = sorted((s * W, s * (W - t))); A, B = [[(x, y, z) for y, z in PROF] for x in (x0, x1)]; b.face(b.verts(A[::-1]), body); b.face(b.verts(B), body); n = len(PROF)
        for i in range(n): j = (i + 1) % n; b.quad(A[i], B[i], B[j], A[j], trim if 1 <= i <= 12 else body)
def hero(k, F):
    sides(k, F); k.done('sides', .0035, seg=3); b = k.b; b.M = F; w = .3475
    b.bx(-w, w, .012, .80, .12, .80, 'veneer'); b.bx(-w, w, .10, .80, 0, .12, 'black'); b.bx(-w, w, .215, .82, 1.80, 2.05, 'veneer'); k.done('box', .003); b = k.b; b.M = F
    Q = lambda O, u, x, z, o, n: O + Vector((x, 0, 0)) + u * z + n * o
    # the deck: one folded plate with the keys let into it
    kw, kh = .318, .11925; pl = lambda x0, x1, z0, z1, o=0, m='deckm': b.nquad(*[Q(KO, Kd, x, z, o, Kn) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))], m)
    for q in ((-w, -kw - .003, -.158, .150), (kw + .003, w, -.158, .150), (-kw - .003, kw + .003, -.158, -kh - .003), (-kw - .003, kw + .003, kh + .003, .150)): pl(*q)
    e = Q(KO, Kd, 0, -.158, 0, Kn); b.quad((-w, .005, .80), (w, .005, .80), (w, e.y, e.z), (-w, e.y, e.z), 'deckm'); e = Q(KO, Kd, 0, .150, 0, Kn); f = Q(S0, Su, 0, -.345, 0, Sn); b.quad((-w, e.y, e.z), (w, e.y, e.z), (w, f.y, f.z), (-w, f.y, f.z), 'bezel')
    # bezel and the tube's rubber surround
    a, c = .243, .324; bz = lambda x0, x1, z0, z1, o=0, m='bezel': b.nquad(*[Q(S0, Su, x, z, o, Sn) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))], m)
    for q in ((-w, -a - .02, -.345, .382), (a + .02, w, -.345, .382), (-a - .02, a + .02, -.345, -c - .02), (-a - .02, a + .02, c + .02, .382)): bz(*q)
    R = lambda e, o, r: [Q(S0, Su, sx * (a + e - r) + r * math.cos(t), sz * (c + e - r) + r * math.sin(t), o, Sn) for sx, sz, t0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)) for t in (math.radians(t0 + i * 15) for i in range(7))]
    b.loft([R(.0205, .0, .002), R(.021, .008, .022), R(.015, .011, .018), R(.004, .004, .010), R(-.001, -.012, .004)], 'blackp', True)
    e = Q(S0, Su, 0, .382, 0, Sn); b.quad((-w, e.y, e.z), (w, e.y, e.z), (w, .215, 1.80), (-w, .215, 1.80), 'bezel'); [b.box((.05 * i, .30, 1.763), (.030, .05, .003), 'black') for i in range(-4, 5)]
    # marquee
    b.nquad((-w, .214, 1.825), (w, .214, 1.825), (w, .214, 2.01), (-w, .214, 2.01), 'mq'); C.text(b, '言霊', (0, .211, 1.935), (1, 0, 0), (0, 0, 1), .098, 'ink', bold=.012, track=.24); C.text(b, 'KOTODAMA', (0, .211, 1.848), (1, 0, 0), (0, 0, 1), .021, 'inkr', bold=.01, track=.5)
    # coin door
    b.bx(-.15, .15, .0, .014, .26, .66, 'iron'); [b.bx(x - .055, x + .055, -.006, .001, .46, .60, 'steel') for x in (-.072, .072)]; [b.bx(x - .017, x + .017, -.010, -.005, .525, .565, 'coin') for x in (-.072, .072)]; [b.bx(x - .034, x + .034, -.008, .001, .32, .385, 'black') for x in (-.072, .072)]; [screw(b, F, x, z, .005, .0) for x in (-.135, .135) for z in (.28, .64)]; b.M = F
    [screw(b, F @ Matrix.Translation((0, .005, 0)), x, .835, .0045, -.030) for x in (-.33, .33)]; k.done('front')
    k.surface(F, 'screen', [Q(S0, Su, x, z, -.010, Sn) for x, z in ((-a, c), (a, c), (a, -c), (-a, -c))]); k.surface(F, 'keys', [Q(KO, Kd, x, z, .001, Kn) for x, z in ((-kw, kh), (kw, kh), (kw, -kh), (-kw, -kh))]); b = k.b; b.M = F; bz(-a, a, -c, c, -.004, 'smoke'); k.done('glass')
def machine(k, F, body, game, title):
    """A quieter neighbour."""
    b = k.b; sides(k, F, body, 'skirt2'); w = .3475; b.bx(-w, w, .012, .80, .12, .80, body); b.bx(-w, w, .10, .80, 0, .12, 'black'); b.bx(-w, w, .215, .82, 1.80, 2.05, body); k.done('m_box', .003); b = k.b; b.M = F
    b.quad((-w, .005, .80), (w, .005, .80), (w, -.045, .90), (-w, -.045, .90), 'deckm'); b.quad((-w, -.045, .90), (w, -.045, .90), (w, .23, 1.03), (-w, .23, 1.03), 'deckm'); b.quad((-w, .23, 1.03), (w, .23, 1.03), (w, .45, 1.735), (-w, .45, 1.735), 'bezel'); b.quad((-w, .45, 1.735), (w, .45, 1.735), (w, .215, 1.80), (-w, .215, 1.80), 'bezel')
    p = lambda x, t: (x, .23 + .22 * t - .004, 1.03 + .705 * t); b.nquad(p(-.243, .06), p(.243, .06), p(.243, .97), p(-.243, .97), f'game{game}'); b.nquad((-w, .214, 1.825), (w, .214, 1.825), (w, .214, 2.01), (-w, .214, 2.01), 'mq'); C.text(b, title, (0, .211, 1.918), (1, 0, 0), (0, 0, 1), .10, 'inkr', bold=.012, track=.2)
    b.tube((-.17, .08, .955), (-.175, .06, 1.03), .006, 8, 'chrome2'); lathe(b, F @ Matrix.Translation((-.175, .06, 1.04)), [(0, -.017), (.012, -.012), (.017, 0), (.012, .012), (0, .017)], 'redp', 16); [lathe(b, F @ Matrix.Translation((.02 + .055 * (i % 3), .07 + .05 * (i // 3), .955 + .023 * (i // 3))) @ Matrix.Rotation(math.radians(24), 4, 'X'), [(0, 0), (.015, 0), (.014, .008), (0, .010)], ('redp', 'yellowp', 'bluep')[i % 3], 18) for i in range(6)]; b.M = F; b.bx(-.12, .12, .0, .014, .30, .62, 'iron'); [b.bx(x - .015, x + .015, -.004, .001, .50, .54, 'coin') for x in (-.06, .06)]; k.done('m_front')
def stool(k, M):
    b = k.b; lathe(b, M, [(0, .56), (.165, .56), (.175, .58), (.17, .625), (.13, .640), (0, .642)], 'velvet', 36); lathe(b, M, [(.172, .567), (.179, .570), (.179, .580), (.172, .583)], 'brass2', 36); lathe(b, M, [(0, 0), (.17, 0), (.165, .015), (.03, .035), (.022, .06), (.022, .56), (0, .56)], 'steel', 30)
def soda(k, M):
    """Melon cream soda: a footed tulip glass, ice under a scoop that has begun to melt, a cherry, a straw."""
    b = k.b; O = turned([(.0285, .0), (.0305, .0022), (.022, .0052), (.0085, .0095), (.0068, .020), (.0076, .032), (.0165, .0415), (.0262, .060), (.0312, .088), (.0342, .120), (.0358, .1500)]); I = turned([(.0345, .1500), (.0327, .120), (.0296, .088), (.0246, .061), (.0150, .0440), (.004, .0405)]); lathe(b, M, [(0, .0008), (.024, .0008), *O, (.0352, .1512), *I, (0, .0403)], 'glassc', 72)
    W = [(r - .0004, z) for r, z in reversed(I) if z < .1290]; lathe(b, M, [(0, .0407), *W, (W[-1][0] + .0004, .1300), (W[-1][0] - .0012, .1290), (0, .1288)], 'sodag', 72); k.done('soda_glass', smooth=80); b = k.b; r = random.Random(5)
    for x, y, z, a in ((-.012, .008, .112, 20), (.012, .010, .107, 50), (.002, -.014, .114, 75), (-.004, .004, .088, 10)): b.M = M @ T(x, y, z, a, a * .7) @ Matrix.Rotation(a * .02, 4, 'Y'); b.bx(-.0088, .0088, -.0088, .0088, -.0088, .0088, 'icecube')
    k.done('soda_ice', .0022, seg=3); b = k.b
    for i in range(70): q, a = .030 * math.sqrt(r.random()), r.uniform(0, 7); z = r.uniform(.06, .128); q *= .55 + .45 * min(1, (z - .05) / .06); lathe(b, M @ T(q * math.cos(a), q * math.sin(a), z), [(0, -.0007), (.0007, 0), (0, .0007)], 'glassc', 6)
    # the scoop: a ragged skirt where the spoon left it, ridges across the top
    n, m = 96, 60; R = []
    for j in range(m + 1):
        t = math.pi * j / m; o = []
        for i in range(n):
            a = math.tau * i / n; v = Vector((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), -math.cos(t))); f = 1 + .045 * mn.noise(v * 2.2 + Vector((3, 1, 7))) + .030 * mn.noise(v * 7.5) * (1 - abs(v.z)) + .012 * mn.noise(Vector((v.x * 9, v.y * 26, v.z * 9))); s = math.exp(-((v.z + .52) / .16) ** 2); f += s * (.13 + .10 * mn.noise(Vector((math.cos(a) * 3.1, math.sin(a) * 3.1, 2)))); o.append(M @ (Vector((.002, .001, .1455)) + v * .0262 * f))
        R.append(o)
    b.M = Matrix(); b.loft(R, 'icecream', True, False); k.done('scoop', smooth=80); b = k.b
    C_ = M @ T(-.010, -.011, .1765); lathe(b, C_, [(.0092 * math.sin(math.pi * i / 22) * (1 + .05 * math.cos(math.pi * i / 22)), -.0088 * math.cos(math.pi * i / 22) - (.0022 * math.exp(-((22 - i) / 2.2) ** 2))) for i in range(23)], 'redp', 40); b.M = Matrix(); sweep(b, [C_ @ Vector(p) for p in ((0, 0, .006), (-.003, .001, .018), (-.001, .003, .030), (.007, .005, .041))], lambda t: .0007 + .0005 * t ** 4, 'leafg', 8, 8)
    b.M = M; b.tube((.012, .008, .070), (.036, .014, .232), .0030, 18, 'whitep'); [b.tube((.012 + .024 * t, .008 + .006 * t, .070 + .162 * t), (.012 + .024 * (t + .03), .008 + .006 * (t + .03), .070 + .162 * (t + .03)), .00306, 18, 'redp') for t in (.62, .72, .82, .92)]; k.done('soda_top', smooth=60); b = k.b
    lathe(b, M, [(0, -.004), (.045, -.004), (.0465, -.0035), (.0470, -.002), (.0465, -.0005), (.045, 0), (0, 0)], 'paperw', 72)
def rolled(b, x0, x1, y0, y1, z0, z1, r, mat, n=8):
    """An upholstered block: every edge a full round, the faces a little proud."""
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); h = Vector(((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)); R = []; e = .012
    for j in range(2 * n + 2):
        t = -math.pi / 2 + math.pi * (j if j <= n else j - 1) / (2 * n); cz = (h.z - r) * (-1 if j <= n else 1); q = []; ring = []
        for k_, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(n + 1): a = math.pi / 2 * (k_ + i / n); ring.append(c + Vector((sx * (h.x - r) + r * math.cos(t) * math.cos(a), sy * (h.y - r) + r * math.cos(t) * math.sin(a), cz + r * math.sin(t))))
        R.append(ring)
    K = b.M; top = [[c + (v - c) * Vector((s, s, 1)) + Vector((0, 0, u * e * (1 - s * s))) if False else Vector((c.x + (v.x - c.x) * s, c.y + (v.y - c.y) * s, v.z + u * e * (1 - s * s))) for v in R[i]] for i, u in ((-1, 1), (0, 0)) for s in (1, .8, .55, .3, .02)]; R = [[K @ v for v in q] for q in R]; b.M = Matrix(); b.loft(R, mat, True, False); b.loft([[K @ v for v in q] for q in top[:5]], mat, True, True); b.loft([[K @ v for v in q] for q in top[5:]][::-1], mat, True, True); b.M = K
def around(b, x0, x1, y0, y1, z, r, mat, rad=.0065):
    """Piping: a cord round the edge of a cushion."""
    P = [Vector((sx * 0 + (x1 - r if sx > 0 else x0 + r) + r * math.cos(a), (y1 - r if sy > 0 else y0 + r) + r * math.sin(a), z)) for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))) for a in (math.pi / 2 * (q + i / 6) for i in range(7))]; sweep(b, P + [P[0]], rad, mat, 10, 1, False)
def booth(k, F):
    """One bench of the booth; its back is at +x, the table at -x. Vinyl over foam: channels down the back, piping along the seams, a kick board."""
    W = .42; b = k.b; b.M = F; b.bx(-.215, .25, -W + .02, W - .02, .0, .13, 'skirt2'); b.bx(-.235, .265, -W + .005, W - .005, .13, .30, 'panelw'); b.bx(.215, .275, -W + .004, W - .004, .30, 1.04, 'panelw'); k.done('booth_frame', .006, seg=3)
    b = k.b; b.M = F; rolled(b, -.262, .235, -W, W, .300, .455, .042, 'vinyl'); n = 6; w = 2 * W / n
    for i in range(n): y = -W + w * i; rolled(b, .120, .222, y + .001, y + w - .001, .440, 1.010, .036, 'vinyl')
    rolled(b, .118, .285, -W - .004, W + .004, .985, 1.062, .034, 'vinyl'); k.done('booth', smooth=70); b = k.b; b.M = F; [around(b, -.2655, .238, -W - .0035, W + .0035, z, .046, 'piping') for z in (.342, .415)]; sweep(b, [(.112, -W - .006, .999), (.112, 0, .999), (.112, W + .006, .999)], .0062, 'piping', 10, 6); k.done('booth_piping', smooth=60)
def tablelamp(k, M):
    b = k.b; lathe(b, M, [(0, 0), (.060, 0), (.058, .010), (.018, .018), (.012, .05), (.012, .20), (0, .20)], 'brass2', 32); lathe(b, M, [(0, .288)] + [(.108 * math.sin(t), .190 + .098 * math.cos(t)) for t in (i * math.pi / 24 for i in range(1, 13))] + [(.100, .186), (0, .20)], 'opal', 44); p = M @ Vector((0, 0, .15)); k.lamp(p + Vector((0, 0, .02)), p - Vector((0, 0, 1)), 11, (1, .60, .30), .06, kind='POINT', glossy=False)
def pendant(k, x, y, z, power=9):
    b = k.b; M = T(x, y, z); lathe(b, M, [(0, .172), (.009, .170), (.014, .16), (.03, .15), (.10, .09), (.165, .0), (.160, .0), (.095, .085), (.02, .14)], 'teal', 44); lathe(b, M, [(0, .02), (.028, .035), (.032, .06), (.018, .10), (0, .105)], 'opal', 24); b.M = Matrix(); b.tube((x, y, z + .15), (x, y, 3.0), .004, 8, 'rubber2'); k.lamp((x, y, z - .01), (x, y, 0), power, (1, .64, .34), .16, kind='SPOT', spot=125)


def build(k, view):
    tall = view == 'port'; own(); life.people(); Z = Matrix(); hero(k, Z); y1 = 3.1; b = k.b; b.M = Z
    # shell: carpet, wood to the rail, dark green paper above it
    b.quad((-5, -3, 0), (5, -3, 0), (5, y1, 0), (-5, y1, 0), 'carpet'); b.quad((-5, y1, 2.75), (5, y1, 2.75), (5, -3, 2.75), (-5, -3, 2.75), 'skirt2'); wx0, wx1, wz0, wz1 = -3.5, -.75, .84, 2.35
    b.quad((wx1, y1, 0), (5, y1, 0), (5, y1, 2.75), (wx1, y1, 2.75), 'wallg'); b.quad((-5, y1, 0), (wx0, y1, 0), (wx0, y1, 2.75), (-5, y1, 2.75), 'wallg'); b.quad((wx0, y1, 0), (wx1, y1, 0), (wx1, y1, wz0), (wx0, y1, wz0), 'wallg'); b.quad((wx0, y1, wz1), (wx1, y1, wz1), (wx1, y1, 2.75), (wx0, y1, 2.75), 'wallg'); b.quad((-5, -3, 0), (-5, y1, 0), (-5, y1, 2.75), (-5, -3, 2.75), 'wallg'); b.quad((5, y1, 0), (5, -3, 0), (5, -3, 2.75), (5, y1, 2.75), 'wallg'); b.quad((5, -3, 0), (-5, -3, 0), (-5, -3, 2.75), (5, -3, 2.75), 'skirt2')
    for x in np.arange(-4.9, 5, .20): b.cur_seed = (x * 7.3) % 1; b.bx(x + .006, x + .194, y1 - .022, y1, 0, .80, 'panelw')
    b.cur_seed = .3; b.bx(-5, 5, y1 - .05, y1, .80, .845, 'panelw'); b.bx(-5, 5, y1 - .035, y1, 0, .12, 'skirt2'); k.done('shell', .003); b = k.b; b.M = Z
    # the window on the street, with short curtains
    n = 4; [b.bx(x - .022, x + .022, y1 - .03, y1 + .05, wz0, wz1, 'skirt2') for x in np.linspace(wx0, wx1, n + 1)]; [b.bx(wx0, wx1, y1 - .03, y1 + .05, z - .022, z + .022, 'skirt2') for z in (wz0, 1.86, wz1)]; b.bx(wx0 - .06, wx1 + .06, y1 - .13, y1, wz0 - .03, wz0, 'panelw'); k.done('frames', .003); b = k.b; b.M = Z
    b.nquad((wx0, y1 + .01, wz0), (wx1, y1 + .01, wz0), (wx1, y1 + .01, wz1), (wx0, y1 + .01, wz1), 'rain'); views.card(b, 'arcade'); b.tube((wx0 - .05, y1 - .07, wz1 + .02), (wx1 + .05, y1 - .07, wz1 + .02), .010, 12, 'brass2')
    for a, c in ((wx1 - .34, wx1 + .02), (wx0 - .02, wx0 + .34)): P = [(a + (c - a) * i / 60, y1 - .075 - .020 * math.sin(i * .95) - .008 * math.sin(i * .37)) for i in range(61)]; [b.quad((*p, wz0 - .02), (*q, wz0 - .02), (*q, wz1 + .01), (*p, wz1 + .01), 'curtain') for p, q in zip(P, P[1:])]
    k.done('window', smooth=60)
    # the booth
    tx, ty = -1.60, 2.35; b = k.b; b.M = Z; b.bx(tx - .42, tx + .42, ty - .30, ty + .30, .700, .728, 'tablew'); k.done('table', .006, seg=3); b = k.b; lathe(b, T(tx, ty, 0), [(0, 0), (.20, 0), (.19, .018), (.035, .04), (.028, .70), (0, .70)], 'iron', 30); b.M = Z
    k.done('foot_rail', smooth=40)
    for s in (-1, 1): booth(k, T(tx + s * .80, ty, 0, 0 if s > 0 else 180))
    tablelamp(k, T(tx + .10, ty + .12, .728)); mug(k, T(tx - .16, ty - .10, .728, 200), 'cream', .040, .062); mug(k, T(tx + .24, ty - .14, .728, 20), 'cream', .040, .062); b = k.b; b.M = T(tx - .02, ty - .16, .7285, 12); b.bx(-.10, .10, -.07, .07, 0, .012, 'kraft'); b.bx(-.095, .095, -.066, .066, .002, .0135, 'paperw'); k.done('on_table', smooth=40)
    # the back of the room, right: two machines, one of them taken
    machine(k, T(1.42, 2.22, 0, -7), 'veneer', 3, '鯉伝'); machine(k, T(2.26, 2.16, 0, -12), 'teal', 7, '夜霧'); stool(k, T(1.36, 1.66, 0)); k.done('stool', smooth=40); life.place(k.col, 'in_a', 2.13, 1.72, 176, 0).lightgroup = k.room
    # beside the player
    if not tall:
        lathe(k.b, T(-.70, .22, 0), [(0, 0), (.15, 0), (.145, .012), (.02, .03), (.016, .06), (.016, .80), (0, .80)], 'iron', 30); lathe(k.b, T(-.70, .22, .80), [(0, 0), (.165, 0), (.170, .008), (.168, .020), (0, .022)], 'tablew', 48); soda(k, T(-.685, .17, .826)); [lathe(k.b, T(-.62 + .024 * (i % 3) - .01 * (i // 3), .115 + .02 * (i // 3), .822 + .002 * (i % 2)), [(0, 0), (.0118, 0), (.0118, .0017), (0, .0017)], 'brass2' if i % 2 else 'steel', 24) for i in range(5)]; k.done('side_table', smooth=40)
        capsule(k, T(.86, .95, 0, -14))
    pendant(k, -1.60, 2.20, 1.95, 48); pendant(k, 1.75, 1.75, 2.08, 46); k.done('pendants', smooth=40); plant(k, T(-.72, 2.80, 0))
    # soft light: the room, the window, the marquee on the deck
    k.lamp((-2.2, 3.3, 1.7), (-.9, .4, .6), 60, (.42, .72, 1), 2.4, 1.3); k.lamp((.2, -1.6, 2.6), (0, .6, .9), 95, (1, .70, .44), 1.6, .8, glossy=False); k.lamp((0, .20, 1.79), (0, .02, .9), 2.2, (1, .72, .45), .5, .04, glossy=False); k.lamp((0, 1.4, 2.7), (0, 1.9, 0), 95, (1, .62, .36), 3.6, 1.4, glossy=False)
def heap(n, R, hx, y0, y1, z0):
    """Balls poured into a box, computed: they fall, push each other apart and come to rest. -> their centres"""
    r = np.random.default_rng(8); lo = np.array([-hx + R, y0 + R, z0 + R]); hi = np.array([hx - R, y1 - R, 9.0]); P = np.stack([r.uniform(lo[0], hi[0], n), r.uniform(lo[1], hi[1], n), z0 + R + np.arange(n) * .013 + r.uniform(0, .02, n)], 1); V = np.zeros_like(P); dt = .004
    for step in range(2600):
        V[:, 2] -= 9.8 * dt; V *= .995 if step < 2000 else .97; Q = P + V * dt
        for _ in range(6):
            d = Q[:, None] - Q[None]; L = np.sqrt((d ** 2).sum(-1)) + np.eye(n); o = np.where(L < 2 * R, (2 * R - L) / L * .5, 0) * (1 - np.eye(n)); Q += (d * o[..., None]).sum(1) * .62; Q = np.clip(Q, lo, hi)
        V = (Q - P) / dt; V *= np.minimum(1, 1.5 / (np.linalg.norm(V, axis=1, keepdims=True) + 1e-9)); P = Q
    return [Vector(p) for p in P]
def capsule(k, M):
    """A capsule-toy machine."""
    b = k.b; b.M = M; b.bx(-.16, .16, 0, .30, .52, .80, 'oxide'); b.bx(-.16, .16, 0, .30, 1.16, 1.20, 'oxide'); b.bx(-.13, .13, .03, .27, 0, .52, 'iron'); k.done('cap_box', .008, seg=3); b = k.b; b.M = M; [b.bx(x - .008, x + .008, y - .008, y + .008, .80, 1.16, 'steel') for x in (-.15, .15) for y in (.01, .29)]; [b.quad(*q, 'smoke') for q in (((-.15, .006, .80), (.15, .006, .80), (.15, .006, 1.16), (-.15, .006, 1.16)), ((-.154, .30, .80), (-.154, 0, .80), (-.154, 0, 1.16), (-.154, .30, 1.16)))]
    for p, c, q in zip(heap(92, .0305, .143, .008, .292, .805), itertools.cycle(('redp', 'yellowp', 'bluep', 'greenp', 'orangep', 'whitep', 'redp', 'bluep', 'yellowp')), range(99)):
        r = random.Random(q); R = .0305; X = M @ Matrix.Translation(p) @ Matrix.Rotation(r.uniform(0, 6.3), 4, 'Z') @ Matrix.Rotation(math.acos(r.uniform(-1, 1)), 4, 'X'); P = [(R * math.sin(t * math.pi / 28), -R * math.cos(t * math.pi / 28)) for t in range(29)]; lathe(b, X, P[:15] + [(R * .97, .0), (R * .93, -R * .2), (R * .6, -R * .74), (0, -R * .93)], c, 40); lathe(b, X, P[14:], 'capclear', 40); lathe(b, X, [(R * 1.012, -.0022), (R * 1.022, 0), (R * 1.012, .0022)], 'capclear', 40); b.M = X @ T(0, 0, .004, 30 * q, 25); b.bx(-.010, .010, -.008, .008, -.012, .010, ('paperw', 'redp', 'greenp', 'bluep', 'yellowp')[(q * 7) % 5])
    knob(b, M, 0, .67, .034, .022, 90, 0, 'chrome2', 'steel'); b.M = M; b.bx(-.045, .045, -.004, .001, .545, .600, 'black'); b.bx(-.11, .11, -.003, .001, .735, .785, 'cream'); C.text(b, 'ガチャ 200円', (0, -.0036, .760), (1, 0, 0), (0, 0, 1), .026, 'inkr', bold=.01); k.done('capsules', smooth=40)
def plant(k, M):
    b = k.b; lathe(b, M, [(0, 0), (.12, 0), (.16, .28), (.15, .28), (0, .24)], 'cream', 32); r = random.Random(4); b.M = M
    for i in range(22):
        a, t, L = r.uniform(0, 6.3), r.uniform(.25, .95), r.uniform(.5, .95); d = Vector((math.cos(a), math.sin(a), 0)); P = [Vector((0, 0, .24)) + d * (L * t * u ** 1.3 * .7) + Vector((0, 0, L * (u - .35 * t * u * u))) for u in (i / 9 for i in range(10))]; s = Vector((-d.y, d.x, 0))
        w = [.034 * math.sin(math.pi * min(1, .12 + .9 * i / 9)) for i in range(10)]; [b.quad(P[i] - s * w[i], P[i] + s * w[i], P[i + 1] + s * w[i + 1], P[i + 1] - s * w[i + 1], 'leafg') for i in range(9)]
    k.done('plant', smooth=60)
