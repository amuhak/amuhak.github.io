"""The workshop between its shutter and its bench: racks of instruments that count, sets waiting for repair, a trolley with one opened up, everything that ends up under a bench. Room coordinates (fronts.py brings them to the street)."""
from kit import *; import random, importlib, dress
from rooms import parts as Q
PI = math.pi; FACE = Matrix.Rotation(PI / 2, 4, 'X')      # a lathe's axis towards the viewer
def own():
    glow('w_g', (.12, 1, .42), 3.0); glow('w_a', (1, .42, .08), 3.4); glow('w_r', (1, .07, .03), 3.0); glow('valve', (1, .34, .08), 7.0); plastic('w_off', (.05, .035, .02), .3); plastic('dialw', (.66, .62, .50), .5, dirt=.5); plastic('sheet', (.016, .048, .14), .75, dirt=.4); plastic('sheetl', (.50, .60, .70), .8); plastic('tvcream', (.42, .38, .29), .38, dirt=.6); plastic('tvred', (.34, .045, .028), .32, coat=.4, dirt=.5); plastic('foam', (.03, .03, .032), .95); plastic('book0', (.20, .04, .03), .7); plastic('book1', (.04, .10, .14), .7); plastic('book2', (.34, .26, .10), .7)
    plastic('clockw', (.70, .69, .64), .5, dirt=.4); plastic('inkred', (.45, .03, .02), .5)
    C.MT['tvoff'] = pbr('tvoff', (.010, .014, .013), .07, 0.0, coat=1.0); paint('shade', (.035, .115, .095), .30, coat=.5); C.MT['shadein'] = pbr('shadein', (.72, .70, .64), .45); glow('bulbw', (1, .74, .46), 22); C.MT['valveg'] = pbr('valveg', (.10, .085, .07), .05, .35, coat=1.0); plastic('floorb', (.16, .10, .055), .6); C.MT.setdefault('tubeg', pbr('tubeg', (.5, .52, .5), .1, 0.0)); plastic('matr', (.022, .022, .024), .88, dirt=.7)
def box(b, m, *L): [b.bx(*q, m) for q in L]
def tvset(k, F, w, h, d, case, lit=None, t=0, i=0, whip=False, tag=None):
    """A set with a bulging tube, a slotted speaker, its tuner and its feet. lit: which tube color; t, i: which handwritten digit."""
    b = k.b; b.M = F; b.bx(-w / 2, w / 2, .014, d * .72, .015, h, case); k.done('set_case', .014, seg=3); b = k.b; b.M = F; b.bx(-w / 2 + .03, w / 2 - .03, d * .70, d, .05, h - .05, 'bake'); [b.bx(-w / 2 + .05, w / 2 - .05, d - .001, d + .002, z, z + .006, 'black') for z in np.arange(.08, h - .08, .022)]; b.bx(-w / 2 + .012, w / 2 - .012, .002, .016, .027, h - .012, 'bake'); k.done('set_back', .005); b = k.b; b.M = F
    pw = w * .25; x0, x1, z0, z1 = -w / 2 + .030, w / 2 - pw - .012, .045, h - .030; cx, cz, a, c = (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2; n = 14
    ring = lambda e, y, p=.28: [(cx + (a + e) * math.copysign(abs(math.cos(u)) ** p, math.cos(u)), y, cz + (c + e) * math.copysign(abs(math.sin(u)) ** p, math.sin(u))) for u in (math.tau * j / 56 for j in range(56))]
    b.loft([ring(.012, .003), ring(.012, -.006), ring(.004, -.008), ring(-.004, .002)], 'foam', True, False)
    m = 'tvoff' if lit is None else f'crt{lit}'; px, py = 105 + 124 * (i * 3 % 7), 123 + 126 * t; P = lambda s, v: (cx + a * s * (1 - .05 * v * v), .004 - .020 * (1 - s * s) * (1 - v * v), cz + c * v * (1 - .05 * s * s)); G = [[b.verts([P(-1 + 2 * p / n, -1 + 2 * q / n)])[0] for q in range(n + 1)] for p in range(n + 1)]; U = lambda p, q: ((px - 72 + 144 * p / n) / 956, 1 - (py + 61 - 122 * q / n) / 1360)
    for p in range(n):
        for q in range(n): b.face((G[p][q], G[p + 1][q], G[p + 1][q + 1], G[p][q + 1]), m, [U(p, q), U(p + 1, q), U(p + 1, q + 1), U(p, q + 1)])
    xk = w / 2 - pw / 2 - .008; b.bx(xk - pw / 2 + .008, xk + pw / 2 - .006, -.001, .004, .045, h - .030, 'alu'); [knob(b, F, xk, z, pw * .24, .020, u, -.001) for z, u in ((h * .80, 40), (h * .58, -70))]; b.M = F; [b.bx(xk - pw * .30, xk + pw * .30, -.0022, -.0008, z, z + .004, 'black') for z in np.arange(.065, h * .40, .0095)]; lathe(b, F @ Matrix.Translation((xk, -.001, h * .455)) @ FACE, [(0, 0), (.004, 0), (.003, .004), (0, .005)], 'w_r' if lit is not None else 'w_off', 14); b.M = F; [b.bx(x - .02, x + .02, y - .015, y + .015, 0, .016, 'rubber2') for x in (-w / 2 + .05, w / 2 - .05) for y in (.05, d * .6)]
    if whip: [b.tube((x * .02, d * .4, h), (x * .28, d * .5, h + .42), .0022, 8, 'chrome2') for x in (-1, 1)]; lathe(b, F @ T(0, d * .4, h), [(0, .022), (.018, .018), (.026, .006), (.028, 0)], 'bake', 24)
    k.done('set_face', smooth=50)
    if tag: ticket(k, F @ T(-w * .37, 0, h), *tag)
def ticket(k, F, no, word, a=0):
    """The repair ticket every set gets at the counter, on a string over its edge: a number, and what is wrong in somebody's handwriting."""
    b = k.b; G = F @ Matrix.Translation((0, -.016, -.030)) @ Matrix.Rotation(math.radians(a), 4, 'Y'); b.M = F; sweep(b, [(.004, .05, .0015), (.002, -.002, .002), (0, -.012, -.012), (0, -.016, -.034)], .0009, 'silk', 6, 6); b.M = G; i0 = len(b.v); w, h = .047, .092
    b.loft([[(x * (1 - .35 * max(0, (z - h + .012) / .012)), 0, z - h) for x in np.linspace(-w / 2, w / 2, 5)] for z in np.linspace(0, h, 9)], 'kraft', False); C.text(b, f'No.{no}', (0, -.0008, -.026), (1, 0, 0), (0, 0, 1), .0115, 'inkred', bold=.01); b.bx(-w * .40, w * .40, -.0008, -.0006, -.0365, -.0360, 'silkk')
    n = len(word); C.text(b, word, (0, -.0008, -.064), (1, 0, 0), (0, 0, 1), min(.0125, w * .86 / C.text_w(word, PEN)), 'silkk', bold=PEN); lathe(b, G @ Matrix.Translation((0, -.0006, -.007)) @ FACE, [(.0042, 0), (.0042, .0008), (.0018, .0010)], 'redp', 14); k.done('ticket', smooth=60)
def socket(k, F, n=2, plugs=()):
    """A wall plate with n outlets, two upright slots each. -> where a lead leaves each plug, in F's own frame."""
    b = k.b; b.M = F; h = .024 + .036 * n; b.bx(-.035, .035, -.007, 0, -h / 2, h / 2, 'cream'); k.done('plate', .002); b = k.b; b.M = F; o = []
    for i in range(n):
        z = h / 2 - .030 - .036 * i; [b.bx(x - .0011, x + .0011, -.0074, -.0068, z - .0045, z + .0045, 'black') for x in (-.0063, .0063)]
        if i in plugs: b.cham(-.013, .013, -.030, -.007, z - .009, z + .009, 'rubber2', .003); o.append(Vector((0, -.030, z)))
    b.tube((0, -.0082, 0), (0, -.0068, 0), .003, 10, 'steel') if n > 1 else None; k.done('outlet', smooth=45); return o
def lead(k, F, a, P, m='rubber2', r=.0032): k.b.M = Matrix(); a = Vector(a); sweep(k.b, [F @ a, F @ (a + Vector((0, -.020, -.004))), F @ (a + Vector((.004, -.030, -.05)))] + [Vector(p) for p in P], r, m, 8, 9)
def valve(b, M, s=1.0, on=True):
    lathe(b, M, [(0, 0), (.015 * s, 0), (.015 * s, .010 * s), (.012 * s, .013 * s)], 'bake', 20); lathe(b, M, [(.012 * s, .013 * s), (.0145 * s, .022 * s), (.0145 * s, .060 * s), (.011 * s, .070 * s), (.004 * s, .076 * s), (.002 * s, .083 * s), (0, .084 * s)], 'valveg', 24)
    if on: lathe(b, M, [(.0149 * s, .026 * s), (.0149 * s, .036 * s)], 'valve', 20)
def chassis(k, F, seed=0, w=.42, d=.26, on=True):
    """An amplifier with its cover off: valves, two transformers, cans, and the wiring that was meant to be temporary."""
    r = random.Random(seed); b = k.b; b.M = F; b.bx(-w / 2, w / 2, 0, d, .008, .062, 'alu'); k.done('chassis', .003); b = k.b; b.M = F
    for x, s in ((-w * .36, 1.0), (-w * .14, .8)): b.bx(x - .036 * s, x + .036 * s, d * .60, d * .60 + .066 * s, .062, .062 + .070 * s, 'iron'); b.bx(x - .024 * s, x + .024 * s, d * .60 - .012, d * .60 + .078 * s, .070, .062 + .058 * s, 'kraft')
    for i in range(4): lathe(b, F @ T(w * (.07 + .115 * i), d * .76, .062), [(0, .056 + .012 * (i % 2)), (.013, .056 + .012 * (i % 2)), (.0145, .052), (.0145, 0)], 'bluep' if i % 2 else 'alu', 22)
    [valve(b, F @ T(w * (-.38 + .155 * i), d * .25 + .014 * (i % 2), .062), r.uniform(.85, 1.2), on and i != 3) for i in range(6)]; b.M = F
    for i in range(9): a_, c_ = (r.uniform(-.45, .45) * w, r.uniform(.1, .9) * d), (r.uniform(-.45, .45) * w, r.uniform(.1, .9) * d); sweep(b, [(a_[0], a_[1], .063), (a_[0], a_[1], .085), ((a_[0] + c_[0]) / 2, (a_[1] + c_[1]) / 2, r.uniform(.09, .115)), (c_[0], c_[1], .085), (c_[0], c_[1], .063)], .0013, r.choice(('redp', 'yellowp', 'blackp', 'greenp', 'whitep')), 6, 7)
    [knob(b, F, w * (-.36 + .18 * i), .034, .011, .014, 40 * i) for i in range(5)]; k.done('chassis_parts', smooth=45)
def meter(b, F, x, z, r, a):
    M = F @ Matrix.Translation((x, 0, z)); lathe(b, M @ FACE, [(r, 0), (r, .010), (r * .90, .012), (r * .88, .004)], 'bake', 40); lathe(b, M @ FACE, [(r * .89, .0035), (0, .0035)], 'dialw', 40); b.M = M; [b.box((r * .70 * math.sin(u), -.0039, r * .70 * math.cos(u) - r * .15), (.0011, .0006, r * (.14 if i % 5 else .24)), 'silkk', 0) for i, u in enumerate(np.linspace(-.9, .9, 21))]; p = Vector((0, -.0050, -r * .45)); b.tube(p, p + Vector((r * 1.05 * math.sin(a), 0, r * 1.05 * math.cos(a))), .0008, 6, 'redp'); lathe(b, M @ Matrix.Translation(p) @ FACE, [(0, .002), (r * .12, .001), (r * .12, -.001)], 'bake', 16); label(b, F, 'mV', x, z - r * .30, r * .22, -.0040, 'silkk'); b.M = F
def cabinet(k, F, seed, H=1.98, W=.56, D=.52):
    """A 19-inch rack of home-made counting units."""
    r = random.Random(seed); b = k.b; b.M = F; box(b, 'enamel2', (-W / 2, -W / 2 + .035, 0, D, .07, H), (W / 2 - .035, W / 2, 0, D, .07, H), (-W / 2, W / 2, 0, D, H - .04, H), (-W / 2, W / 2, 0, D, .03, .10), (-W / 2 + .03, W / 2 - .03, D - .02, D, .1, H - .04)); k.done('rack_frame', .004); b = k.b; b.M = F; [lathe(b, F @ T(x, y, 0), [(0, 0), (.024, 0), (.024, .030), (0, .030)], 'rubber2', 18) for x in (-W / 2 + .05, W / 2 - .05) for y in (.06, D - .06)]
    z = .115; w = W / 2 - .037; kinds = ['drawer', 'vent', 'patch', 'lights', 'meters', 'switch', 'lights', 'knobs', 'cards', 'vent']; r.shuffle(kinds); kinds = ['drawer'] + [q for q in kinds if q != 'drawer']; HT = dict(drawer=.26, vent=.13, patch=.20, lights=.20, meters=.20, switch=.12, knobs=.15, cards=.23)
    for u, q in enumerate(kinds):
        h = HT[q]
        if z + h > H - .05: break
        b.M = F; col = ('greyc', 'enamel', 'cream', 'enamel2')[(u + seed) % 4]; ink = 'silkk' if col in ('greyc', 'cream') else 'silk'; b.bx(-w, w, -.004, .012, z + .002, z + h - .002, col); [screw(b, F, x, zz, .0045, -.004) for x in (-w + .012, w - .012) for zz in (z + .018, z + h - .018)]; Y = -.0045; b.M = F
        if q == 'drawer': b.bx(-w + .03, w - .03, -.012, -.004, z + .02, z + h - .02, col); sweep(b, [(-.07, -.012, z + h * .62), (-.068, -.036, z + h * .62), (.068, -.036, z + h * .62), (.07, -.012, z + h * .62)], .005, 'steel', 10, 6); b.M = F; b.bx(-.05, .05, -.0135, -.012, z + .05, z + .085, 'dialw'); label(b, F, r.choice(('予備', '真空管', '記録')), 0, z + .067, .022, -.0139, 'silkk')
        if q == 'vent': [b.bx(-w + .05, w - .05, -.0050, -.0035, z + .022 + .014 * i, z + .029 + .014 * i, 'black') for i in range(int((h - .045) / .014))]
        if q == 'patch':
            J = [(-w + .045 + .034 * i, z + h * (.72 - .22 * j)) for j in range(3) for i in range(13)]; [jack(b, F, x, zz, 'steel', -.004, .0055) for x, zz in J]
            for i in range(9): (xa, za), (xb, zb) = r.sample(J, 2); m = r.choice(('redp', 'yellowp', 'bluep', 'greenp', 'blackp', 'orangep')); b.M = F; b.tube((xa, -.004, za), (xa, -.030, za), .0045, 10, m); b.tube((xb, -.004, zb), (xb, -.030, zb), .0045, 10, m); s_ = r.uniform(.05, .13); sweep(b, [(xa, -.028, za), (xa, -.050, za - .012), ((xa + xb) / 2, -.066, min(za, zb) - s_), (xb, -.050, zb - .012), (xb, -.028, zb)], .0026, m, 8, 9)
        if q == 'lights':
            b.M = F; b.bx(-w + .04, w - .04, -.0055, -.004, z + .035, z + h - .025, 'black'); c = r.choice(('w_a', 'w_g', 'w_a'))
            for j in range(7):
                for i in range(22): b.box((-w + .058 + .0174 * i, -.0062, z + .050 + .0195 * j), (.0085, .002, .0085), c if r.random() < .42 else 'w_off', 0)
            label(b, F, f'HIDDEN {u}', 0, z + .017, .0125, Y, ink)
        if q == 'meters': [meter(b, F, -w * .62 + w * .62 * i, z + h * .54, .062, r.uniform(-.7, .7)) for i in range(3)]
        if q == 'switch': [toggle(b, F, -w + .055 + .042 * i, z + h * .45, r.random() < .5, -.004) for i in range(10)]; [label(b, F, str(i), -w + .055 + .042 * i, z + h * .78, .011, Y, ink) for i in range(10)]
        if q == 'knobs': [knob(b, F, -w * .74 + w * .37 * i, z + h * .56, .021, .024, r.uniform(-130, 130), -.004) for i in range(5)]; [label(b, F, s, -w * .74 + w * .37 * i, z + h * .18, .011, Y, ink) for i, s in enumerate(('GAIN', 'BIAS', 'RATE', 'STEP', 'LOSS'))]
        if q == 'cards':
            for i in range(16): b.M = F; x = -w + .040 + .0275 * i; b.bx(x - .0125, x + .0125, -.010, -.004, z + .016, z + h - .016, ('greyc', 'cream')[i % 2]); b.bx(x - .004, x + .004, -.012, -.010, z + h - .055, z + h - .035, 'redp' if i % 5 else 'yellowp'); b.box((x, -.011, z + h * .55), (.006, .003, .006), 'w_g' if r.random() < .6 else 'w_off', 0)
        z += h
    k.done('rack_units', smooth=45)
def stool(k, M):
    b = k.b; lathe(b, M, [(0, .700), (.150, .700), (.168, .690), (.170, .672), (.160, .655), (.0, .655)], 'tvred', 48); L = [(math.cos(a), math.sin(a)) for a in (PI / 4 + PI / 2 * i for i in range(4))]; b.M = M; [b.tube((.115 * x, .115 * y, .66), (.185 * x, .185 * y, .008), .0115, 14, 'chrome2') for x, y in L]; [lathe(b, M @ T(.185 * x, .185 * y, 0), [(0, 0), (.016, 0), (.016, .028), (.011, .030)], 'rubber2', 16) for x, y in L]
    b.M = M; n = 40; sweep(b, [(.158 * math.cos(math.tau * i / n), .158 * math.sin(math.tau * i / n), .26) for i in range(n + 1)], .007, 'chrome2', 10, 1); k.done('stool', smooth=50)
def trolley(k, M, w=.72, d=.46):
    b = k.b; b.M = M; [b.tube((x, y, .10), (x, y, .92 if y > 0 else .80), .0125, 14, 'enamel') for x in (-w / 2, w / 2) for y in (-d / 2, d / 2)]; b.tube((-w / 2, d / 2, .92), (w / 2, d / 2, .92), .0125, 14, 'chrome2')
    for z in (.16, .46, .76): box(b, 'enamel', (-w / 2, w / 2, -d / 2, d / 2, z, z + .006), (-w / 2, w / 2, -d / 2 - .004, -d / 2, z, z + .035), (-w / 2, w / 2, d / 2, d / 2 + .004, z, z + .035), (-w / 2 - .004, -w / 2, -d / 2, d / 2, z, z + .035), (w / 2, w / 2 + .004, -d / 2, d / 2, z, z + .035))
    for x in (-w / 2, w / 2):
        for y in (-d / 2, d / 2): b.M = M; b.bx(x - .012, x + .012, y - .016, y + .016, .055, .10, 'steel'); lathe(b, M @ Matrix.Translation((x, y, .035)) @ Matrix.Rotation(PI / 2, 4, 'Y'), [(0, -.011), (.030, -.011), (.035, -.007), (.035, .007), (.030, .011), (0, .011)], 'rubber2', 28)
    k.done('trolley', smooth=45)
def pendant(k, x, y, z, top, power):
    M = T(x, y, z); b = k.b; lathe(b, M, [(.012, .175), (.030, .170), (.034, .110), (.060, .100), (.130, .060), (.190, .010), (.196, 0), (.193, 0)], 'shade', 56); lathe(b, M, [(.193, 0), (.186, .010), (.126, .058), (.055, .094), (0, .094)], 'shadein', 56); lathe(b, M, [(0, -.012), (.018, -.006), (.030, .014), (.030, .032), (.016, .060), (.014, .092)], 'bulbw', 28); b.M = Matrix(); b.tube((x, y, z + .17), (x, y, top), .0035, 10, 'rubber2'); lathe(b, T(x, y, top), [(0, -.035), (.020, -.034), (.042, -.010), (.045, 0)], 'bake', 24); k.done('pendant', smooth=50).visible_glossy = True; k.lamp((x, y, z - .03), (x, y, 0), power, (1, .72, .44), .10, kind='SPOT', spot=142, glossy=False)
def network(k, F, w=1.30, h=.52):
    """The drawing on the wall is the machine on the bench: 784 inputs (twelve drawn), ten hidden, ten out."""
    b = k.b; b.M = F; b.nquad((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2), 'sheet'); e = .012; box(b, 'sheetl', *[(x0, x1, -.0008, 0, z0, z1) for x0, x1, z0, z1 in ((-w / 2 + e, w / 2 - e, h / 2 - e, h / 2 - e + .002), (-w / 2 + e, w / 2 - e, -h / 2 + e, -h / 2 + e + .002), (-w / 2 + e, -w / 2 + e + .002, -h / 2 + e, h / 2 - e), (w / 2 - e - .002, w / 2 - e, -h / 2 + e, h / 2 - e))])
    L = [[(x, -.001, (i - (n - 1) / 2) * (h * .74 / (n - 1)) + .018) for i in range(n)] for x, n in ((-w * .38, 12), (0, 10), (w * .33, 10))]; [b.tube(p, q, .00055, 4, 'sheetl') for A, B in zip(L, L[1:]) for p in A for q in B]
    for j, A in enumerate(L):
        for i, p in enumerate(A): lathe(b, F @ Matrix.Translation(p) @ FACE, [(.0105, .0008), (.0105, .0016), (0, .0016)], 'sheet' if (i * 7 + j) % 3 else 'sheetl', 20); lathe(b, F @ Matrix.Translation(p) @ FACE, [(.0120, .0004), (.0120, .0014), (.0100, .0018)], 'sheetl', 20)
    [label(b, F, str(i), w * .33 + .035, L[2][i][2], .020, -.001, 'sheetl') for i in range(10)]; [label(b, F, s, x, -h / 2 + .028, .024, -.001, 'sheetl') for s, x in (('784', -w * .38), ('10', 0), ('10', w * .33))]; label(b, F, '配線図', -w / 2 + .075, h / 2 - .035, .030, -.001, 'sheetl')
    b.M = F; [b.bx(x - .022, x + .022, -.0014, 0, z - .012, z + .012, 'tape') for x in (-w / 2, w / 2) for z in (-h / 2, h / 2)]; k.done('network', smooth=40)
def tools(k, M):
    """A red tool chest, one drawer left open."""
    b = k.b; b.M = M; b.bx(-.27, .27, .01, .32, .0, .36, 'tvred'); k.done('chest', .006); b = k.b; b.M = M
    for i, (z, h) in enumerate(((.02, .12), (.145, .09), (.24, .055), (.30, .05))): y = -.12 if i == 2 else 0; b.bx(-.255, .255, y - .004, y + .012, z, z + h - .006, 'tvred'); b.bx(-.20, .20, y - .014, y - .004, z + h - .022, z + h - .012, 'alu'); y and (b.bx(-.25, .25, y, .02, z, z + .004, 'enamel2'), [b.tube((-.2 + .055 * j, y + .02, z + .014), (-.2 + .055 * j, .01, z + .014), .006, 8, 'chrome2') for j in range(8)])
    sweep(b, [(-.10, .16, .36), (-.095, .16, .395), (.095, .16, .395), (.10, .16, .36)], .008, 'chrome2', 10, 7); k.done('chest_front', .0015)
def fan(k, M):
    b = k.b; lathe(b, M, [(0, .035), (.03, .034), (.085, .014), (.09, 0), (0, 0)], 'tvcream', 40); b.M = M; b.tube((0, 0, .03), (0, .02, .21), .012, 14, 'tvcream'); S = M @ Matrix.Translation((0, .0, .27)) @ FACE; lathe(b, S, [(0, -.10), (.035, -.095), (.042, -.02), (.042, 0), (0, 0)], 'tvcream', 32); R = .135
    b.M = S; [b.loft([[((.02 + .105 * u) * math.cos(a + .55 * u + v * .5), (.02 + .105 * u) * math.sin(a + .55 * u + v * .5), .028 + .022 * v) for v in np.linspace(-1, 1, 5)] for u in np.linspace(0, 1, 8)], 'bluep', False) for a in (0, PI / 2, PI, 3 * PI / 2)]; lathe(b, S, [(.024, .01), (.024, .046), (0, .050)], 'chrome2', 24); b.M = S
    for i in range(36): a = math.tau * i / 36; sweep(b, [(q * math.cos(a), q * math.sin(a), z) for q, z in ((.022, .072), (.09, .072), (R - .008, .058), (R, .030), (R - .008, .002), (.09, -.010), (.05, -.012))], .0011, 'chrome2', 5, 3)
    for q, z in ((.022, .072), (R, .030)): sweep(b, [(q * math.cos(math.tau * i / 40), q * math.sin(math.tau * i / 40), z) for i in range(41)], .0022, 'chrome2', 7, 1)
    k.done('fan', smooth=45)
def workshop(k, f, view='land'):
    own(); r = random.Random(41); put = lambda n, M, *p: dress.put(dress.model(n, *p), M, k.col, 'workshop'); S = lambda s: Matrix.Scale(s, 4); b = k.b
    # right wall: two racks of counting units; left wall: sets waiting for repair, two of them awake
    cabinet(k, T(2.47, -.44, 0, -90), 2); cabinet(k, T(2.47, -1.03, 0, -90), 5); b = k.b; b.M = Matrix()
    for i in range(5): y = -1.2 + .22 * i; sweep(b, [(2.76, y, 1.98), (2.74, y, 2.18), (2.80, y + .10, 2.50), (2.84, .3 + .05 * i, 2.60), (2.84, .84, 2.60 - .02 * i)], .009, ('rubber2', 'greyp', 'rubber2', 'orangep', 'rubber2')[i], 10, 8)
    k.done('rack_cables', smooth=50); b = k.b; b.M = T(-2.99, -.55, 0, 90); box(b, 'enamel2', (-.72, .72, -.50, -.02, .36, .39), *[(x - .02, x + .02, y - .02, y + .02, 0, .36) for x in (-.69, .69) for y in (-.47, -.05)], (-.72, .72, -.50, -.02, .08, .10)); k.done('set_table', .003)
    L = T(-2.99, -.55, 0, 90); D = lambda x, z, a=0, y=-.46: L @ T(x, y, z, a); tvset(k, D(-.40, .39, 3), .58, .46, .42, 'walnut', 0, 5, 4); tvset(k, D(.28, .39, -4), .62, .50, .42, 'tvcream', None, tag=(41, '音が出ない', 3)); tvset(k, D(-.42, .855, -5), .46, .37, .36, 'tvred', None, whip=True, tag=(38, '部品待ち', -4)); tvset(k, D(.16, .895, 6), .42, .34, .34, 'enamel', 1, 2, 1); tvset(k, D(.56, .895, -8), .30, .26, .28, 'tv', None, tag=(44, '映らない', 2)); tvset(k, D(.14, 1.24, 2), .34, .28, .30, 'tvs', None, whip=True, tag=(29, '修理済', 5))
    G = T(-2.996, .52, .95, 90); O = socket(k, G, 3, (0, 1)); lead(k, G, O[0], [(-2.94, .46, .70), (-2.95, .30, .52), (-2.93, .10, .47), (-2.88, -.62, .46)]); lead(k, G, O[1], [(-2.93, .47, .80), (-2.93, .32, .72), (-2.92, .12, .80), (-2.90, -.20, .93)], 'greyp', .0028); k.done('set_leads', smooth=50)
    put('television_02', L @ T(-.45, -.25, .10, 8) @ S(.62)); [Q.carton(k, L @ T(x, -.44, .10, a), w, .34, h, 'kraft', t) for x, a, w, h, t in ((.02, 3, .34, .22, '部品'), (.42, -4, .38, .20, 'No. 5'))]; k.done('set_cartons', .002); k.lamp(L @ Vector((-.40, -.62, .62)), L @ Vector((-.3, -2, .3)), 1.2, (.55, .85, 1), .35, glossy=False); k.lamp(L @ Vector((.16, -.62, 1.06)), L @ Vector((.2, -2, .8)), .8, (.45, 1, .55), .28, glossy=False)
    # coils and a drawing on the left wall, above the sets
    b = k.b; W = T(-2.99, 0, 0, 90); b.M = W; b.bx(-1.35, .55, -.022, -.002, 1.94, 1.99, 'beech')
    for i in range(8): x = -1.22 + .235 * i; b.M = W; b.tube((x, -.02, 1.965), (x, -.085, 1.975), .0045, 8, 'steel'); Q.coil(k, W @ T(x, -.05, 1.955), ('blackp', 'redp', 'greyp', 'yellowp', 'blackp', 'bluep', 'orangep', 'blackp')[i], .085 + .012 * (i % 3), .0042, 9, i)
    k.done('wall_coils', smooth=50)
    # the trolley with a set opened up, its lead across the floor
    M = T(1.62, -1.92, 0, -24); trolley(k, M); chassis(k, M @ T(-.10, -.16, .766, 4), 3); k.b.M = M; b = k.b; b.bx(.17, .33, -.14, .06, .766, .86, 'bake'); meter(b, M @ T(.25, -.141, .766), 0, .048, .036, .35); k.done('tester', .003); tvset(k, M @ T(-.08, -.20, .466), .46, .27, .36, 'tvs', None, tag=(46, '見積り', -3)); Q.board(k, M @ T(.24, -.12, .467, 20), .14, .10, 4); k.done('spare_board'); put('plastic_crate_02', M @ T(-.02, 0, .167, 0) @ S(.92)); b = k.b; b.M = Matrix(); sweep(b, [M @ Vector((-.30, .12, .80)), M @ Vector((-.42, .16, .50)), M @ Vector((-.46, .30, .02)), (1.35, -1.20, .008), (1.72, -.92, .008), (2.10, -1.15, .008), (2.44, -1.02, .012)], .0042, 'orangep', 8, 12); k.done('lead', smooth=50)
    b = k.b; b.M = Matrix(); b.bx(-3.0, 3.05, f + .36, .84, -.02, .0058, 'floorb'); k.done('floor_boards')
    # before the bench: a rubber mat, the stool, a chest of tools; under it, what never gets thrown away
    b = k.b; b.M = Matrix(); b.bx(-.95, 1.25, -.86, -.06, .0, .010, 'matr'); [b.bx(-.93, 1.23, -.84 + .026 * i, -.832 + .026 * i, .010, .0125, 'matr') for i in range(30)]; k.done('floor_mat', .002); stool(k, T(1.02, -.52, .010, 12)); tools(k, T(1.50, .02, 0, 4)); fan(k, T(-1.28, .52, .762, 18) @ S(1.05))
    put('cardboard_box_01', T(-1.86, .44, 0, 94) @ S(.95)); put('cardboard_box_01', T(-1.88, .46, .325, 80) @ S(.80)); tvset(k, T(-1.22, .22, 0, 6), .52, .42, .40, 'walnut', None, tag=(12, '連絡待ち', 4)); tvset(k, T(-.76, .26, 0, -5), .34, .29, .32, 'tvcream', None, tag=(17, '部品取り', -3)); put('plastic_crate_02', T(.86, .42, 0, 3)); put('plastic_crate_02', T(.86, .42, .20, -2)); put('cardboard_box_01', T(2.26, .44, 0, 88) @ S(1.05)); [Q.coil(k, T(1.86, .10, .16) @ Matrix.Rotation(math.radians(-14), 4, 'X'), 'orangep', .13, .0050, 10, 3)]; k.done('floor_coil', smooth=50)
    b = k.b; b.M = Matrix(); [b.tube((.70 + .055 * i, .36 + .03 * (i % 3), .24), (.68 + .07 * i, .40, .56 + .03 * (i % 4)), .016, 14, 'cream' if i % 2 else 'kraft') for i in range(6)]; k.done('rolls', smooth=50)
    # the bench's two ends
    chassis(k, T(2.05, .26, .762, -6), 9); chassis(k, T(-1.66, .16, .762, 9), 5, .36, .24, False); b = k.b; F = T(2.46, .46, .762, -12); b.M = F; b.bx(-.13, .13, 0, .20, 0, .22, 'bake'); k.done('volt_case', .006); b = k.b; meter(b, F @ T(0, -.001, 0), 0, .135, .068, -.3); [knob(b, F, x, .040, .015, .016, 30) for x in (-.06, .06)]; k.done('volt_face', smooth=45)
    b = k.b; G = T(1.83, .884, .885); b.M = G; b.bx(-.17, .17, -.030, .0, -.020, .020, 'cream'); k.done('strip_plugs', .004); b = k.b; b.M = G      # one strip feeds the whole bench
    for i in range(5): x = -.128 + .064 * i; [b.bx(x + q - .0011, x + q + .0011, -.0305, -.0298, -.005, .005, 'black') for q in (-.0063, .0063)]; i in (0, 1, 3, 4) and b.cham(x - .012, x + .012, -.056, -.030, -.010, .010, ('rubber2', 'orangep', 'rubber2', 'greyp', 'rubber2')[i], .003)
    [lead(k, G, (-.128 + .064 * i, -.056, 0), P_, m, .0030) for i, m, P_ in ((0, 'rubber2', [(1.60, .80, .768), (1.30, .78, .766), (.98, .66, .766)]), (1, 'orangep', [(1.72, .72, .768), (1.82, .55, .767), (1.96, .52, .775)]), (3, 'greyp', [(1.98, .78, .768), (2.18, .70, .767), (2.40, .68, .80)]), (4, 'rubber2', [(2.08, .80, .768), (2.45, .82, .766), (2.70, .86, .70)]))]; k.done('bench_leads', smooth=50)
    b = k.b; z = .762
    for i in range(5): h = .022 + .009 * (i * 2 % 3); b.M = T(-2.02, .52, z, r.uniform(-9, 9)); b.bx(-.11, .11, -.15, .15, z * 0, h, f'book{i % 3}'); b.bx(-.107, .1105, -.147, .147, .003, h - .003, 'cream'); z += h + .0005
    k.done('manuals', .0015)
    # back wall: the drawing above the shelves, clock left of the window; more stock on the top board
    network(k, T(1.62, .880, 2.36)); S_ = importlib.import_module('rooms.school'); S_.clock(k, T(-2.12, .895, 1.86) @ S(.8)); b = k.b; b.M = T(-2.12, .894, 1.32); b.nquad((-.15, 0, -.22), (.15, 0, -.22), (.15, 0, .22), (-.15, 0, .22), 'cream'); box(b, 'redp', (-.15, .15, -.001, 0, .13, .22)); label(b, T(-2.12, .894, 1.32), '十二月', 0, .175, .050, -.0014, 'silk')
    for i in range(31): label(b, T(-2.12, .894, 1.32), str(i + 1), -.12 + .04 * ((i + 2) % 7), .095 - .052 * ((i + 2) // 7), .020, -.0008, 'redp' if (i + 2) % 7 == 0 else 'silkk')
    k.done('calendar'); tvset(k, T(1.02, .70, 1.922, 5), .30, .23, .17, 'tvcream', None); [Q.carton(k, T(x, .70, 1.922, a), w, .18, h, 'kraft', t) for x, a, w, h, t in ((1.42, 4, .26, .15, 'VALVES'), (1.75, -3, .30, .12, '電線'), (2.12, 6, .24, .17, '部品'), (2.42, -2, .22, .12, 'No. 7'))]; k.done('top_stock', .002)
    # overhead: two enamel lamps, the conduit that feeds them, a tray of cable
    [pendant(k, x, y, z_, 2.70, p) for x, y, z_, p in ((-1.35, -1.55, 2.10, 30), (1.45, -1.45, 2.10, 30))]; b = k.b; b.M = Matrix(); b.wire([(-1.35, -1.55, 2.685), (1.45, -1.45, 2.685)], .010, 12, 'pipew'); b.wire([(1.45, -1.45, 2.685), (2.90, -1.45, 2.685), (2.985, -1.45, 2.62), (2.985, -1.45, 1.2)], .010, 12, 'pipew'); [b.box((x, -1.5, 2.684), (.03, .05, .024), 'steel') for x in np.arange(-1.0, 1.4, .6)]
    for y in (-2.62, -2.42): b.bx(-2.45, 2.45, y - .003, y + .003, 2.44, 2.49, 'steel')
    [b.bx(x - .008, x + .008, -2.62, -2.42, 2.44, 2.446, 'steel') for x in np.arange(-2.4, 2.45, .20)]; [b.tube((x, y, 2.44), (x, y, 2.70), .004, 8, 'steel') for x in (-2.2, 0, 2.2) for y in (-2.62, -2.42)]
    for i in range(9): sweep(b, [(-2.45 + .7 * j, -2.60 + .019 * i + r.uniform(-.012, .012), 2.455 + .006 * (i % 3)) for j in range(8)], .0065, r.choice(('rubber2', 'rubber2', 'greyp', 'orangep', 'bluep')), 8, 5)
    k.done('overhead', smooth=50)
