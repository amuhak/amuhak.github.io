"""Kasumi Optics, a lens grinder's shop late in the evening. A large wooden view camera stands on the counter with its back to the visitor: the picture forms on its ground glass.
Beside it a velvet tray with the three balls of the picture (clay, glass, chrome) and a brass lens bench; behind it shelves of lens blanks, spectacles and small drawers."""
from kit import *; from rooms.parts import *
def own():
    M = C.MT; timber('oak', (.20, .095, .040), (.10, .042, .017), .36, coat=.4); timber('oakz', (.17, .080, .034), (.085, .036, .015), .42, 'z', coat=.25); plastic('velvet', (.052, .010, .022), .95, grain=.6); plastic('clay', (.40, .20, .10), .85, grain=.2); plastic('sleeve', (.50, .43, .30), .82); plastic('ivory', (.60, .55, .42), .35, coat=.3); plastic('leather', (.022, .013, .010), .55, grain=.8); plastic('frameb', (.30, .16, .05), .25, coat=.6); plastic('framek', (.014, .013, .013), .22, coat=.7); plastic('plasterg', (.085, .115, .115), .8, grain=.2)
    glow('bulbw', (1, .68, .36), 13); m, g = C.material('lensg'); g.out(g.n('BsdfGlass', {'Color': (.93, .98, .96), 'IOR': 1.5, 'Roughness': 0.0}).outputs[0]); M['lensg'] = m
def disc(b, M, r, t, mat='lensg', bulge=.35, n=36): lathe(b, M, [(0, -t * bulge - t / 2), *((r * q, -t / 2 - t * bulge * (1 - q * q)) for q in (.35, .7, 1)), *((r * q, t / 2 + t * bulge * (1 - q * q)) for q in (1, .7, .35)), (0, t * bulge + t / 2)], mat, n)
def ring(b, M, r, w, d, mat='brass2', n=44): lathe(b, M, [(r, -d / 2), (r + w, -d / 2), (r + w, d / 2), (r, d / 2), (r, -d / 2)], mat, n)
def specs(b, M, mat):
    """A folded pair of spectacles, standing on its lower rims."""
    K = b.M; X = Matrix.Rotation(math.pi / 2, 4, 'X')
    for s in (-1, 1): ring(b, M @ T(s * .034, 0, .021) @ X, .0195, .0028, .004, mat, 28); lathe(b, M @ T(s * .034, 0, .021) @ X, [(0, 0), (.0195, 0)], 'smoke', 24); b.M = M; b.tube((s * .056, .001, .030), (s * .058, .006, .030), .0022, 8, mat); b.tube((s * .058, .006, .030), (-s * .048, .010 + .003 * (s > 0), .020), .0016, 8, mat)
    b.M = M; b.tube((-.0135, 0, .027), (.0135, 0, .027), .0016, 8, mat); b.M = K
def camera(k, F, w, h):
    """The back of a view camera around a ground glass of w x h whose lower left corner is at (-w/2, 0)."""
    b = k.b; b.M = F; a, q, d = w / 2, .052, .075
    for i, (x0, x1, z0, z1) in enumerate(((-a - q, a + q, h, h + q), (-a - q, a + q, -q, 0), (-a - q, -a, 0, h), (a, a + q, 0, h))): b.cur_seed = .2 * i; b.bx(x0, x1, -.018, d, z0, z1, 'walnut' if i < 2 else 'oakz')
    k.done('cam_back', .005, seg=3); b = k.b; b.M = F; [b.bx(*x, -.0215, -.004, *z, 'brass2') for x, z in (((-a - .012, a + .012), (h, h + .012)), ((-a - .012, a + .012), (-.012, 0)), ((-a - .012, -a), (0, h)), ((a, a + .012), (0, h)))]
    for sx in (-1, 1):
        for z, s in ((h + q, -1), (-q, 1)): x = sx * (a + q); b.bx(*sorted((x, x - sx * .085)), -.0205, -.017, *sorted((z, z + s * .030)), 'brass2'); b.bx(*sorted((x, x - sx * .030)), -.0205, -.017, *sorted((z + s * .030, z + s * .085)), 'brass2'); [screw(b, F, x - sx * u, z + s * v, .0036, -.0206, 'brass2') for u, v in ((.015, .015), (.068, .015), (.015, .068))]
    k.done('cam_brass', .0012); b = k.b; [lathe(b, F @ T(s * (a + q - .026), -.018, h * .5) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.017, 0), (.017, .006), (.009, .009), (.009, .016), (.019, .018), (.019, .030), (0, .032)], 'brass2', 30) for s in (-1, 1)]; k.done('cam_knobs', smooth=35)
    b = k.b; b.M = F; n = 26
    for i in range(n): e0, e1 = .010 * (i % 2), .010 * ((i + 1) % 2); y0, y1 = d + .013 * i, d + .013 * (i + 1); s0, s1 = 1 - .30 * i / n, 1 - .30 * (i + 1) / n; P = [[(sx * (a * s + .02 - e), y, h / 2 + sz * (h / 2 * s + .02 - e)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for s, e, y in ((s0, e0, y0), (s1, e1, y1))]; [b.quad(P[0][j], P[0][(j + 1) % 4], P[1][(j + 1) % 4], P[1][j], 'leather') for j in range(4)]
    k.done('bellows'); y = d + .013 * n; b = k.b; b.M = F; b.bx(-a * .70 - .05, a * .70 + .05, y, y + .035, h * .15 - .05, h * .85 + .05, 'walnut'); k.done('cam_front', .004); k.surface(F, 'glass', [(-a, 0, h), (a, 0, h), (a, 0, 0), (-a, 0, 0)])
def bench(k, F, L):
    """A brass rail with a lamp house, two lenses in their holders and a screen."""
    b = k.b; b.M = F; [b.tube((-L / 2, y, .050), (L / 2, y, .050), .008, 18, 'brass2') for y in (-.028, .028)]; [b.bx(x - .012, x + .012, -.055, .055, 0, .044, 'iron') for x in (-L / 2 + .02, L / 2 - .02)]; [b.bx(-L / 2 + .02 + i * .01, -L / 2 + .0206 + i * .01, -.0375, -.036, .046, .052 if i % 5 else .056, 'silkk') for i in range(int((L - .04) / .01))]; k.done('bench', .001, smooth=40)
    for x, r in ((-L * .12, .044), (L * .26, .036)):
        b = k.b; b.M = F; b.bx(x - .020, x + .020, -.045, .045, .040, .068, 'brass2'); b.tube((x, 0, .066), (x, 0, .150 - r), .0065, 14, 'brass2'); X = F @ T(x, 0, .150, 62) @ Matrix.Rotation(math.pi / 2, 4, 'X'); ring(b, X, r, .006, .012); k.done('holder', .001, smooth=40); disc(k.b, X, r, .006, bulge=.9); k.done('bench_lens', smooth=60)
    b = k.b; x = -L * .40; lathe(b, F @ T(x, 0, .056), [(0, 0), (.040, 0), (.040, .13), (.030, .15), (.018, .152), (.018, .175), (.026, .177), (0, .178)], 'framek', 36); lathe(b, F @ T(x + .040, 0, .094) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), [(.0, .001), (.013, .001), (.015, .012), (.020, .012), (.020, -.004)], 'brass2', 24); lathe(b, F @ T(x + .042, 0, .094) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), [(0, .002), (.012, .002)], 'bulbw', 20); k.done('lamphouse', smooth=40)
def tray(k, F, r):
    """The picture's three balls, on velvet."""
    b = k.b; b.M = F; w, d = r * 3.55, r * 1.35; b.bx(-w, w, -d, d, 0, .010, 'walnut'); [b.bx(*q, 0, .026, 'walnut') for q in ((-w, w, -d, -d + .012), (-w, w, d - .012, d), (-w, -w + .012, -d, d), (w - .012, w, -d, d))]; k.done('tray', .003); b = k.b; b.M = F; b.bx(-w + .012, w - .012, -d + .012, d - .012, .010, .015, 'velvet'); k.done('tray_velvet', .002)
    P = [(r * math.sin(math.pi * i / 40), -r * math.cos(math.pi * i / 40)) for i in range(41)]; P[0], P[-1] = (0, -r), (0, r)
    for i, m in enumerate(('clay', 'lensg', 'chrome2')): lathe(k.b, F @ T((i - 1) * r * 2.25, 0, .0151 + r), P, m, 64); k.done(f'ball_{m}', smooth=180)
def shelves(k, x0, x1, y, zs, r):
    """Lens blanks on edge, spectacles, sleeves with the grinder's figures."""
    b = k.b; b.M = Matrix(); [b.bx(x0, x1, y - .20, y, z - .018, z, 'oak') for z in zs]; [b.bx(x, x + .02, y - .20, y, zs[0], zs[-1], 'oakz') for x in np.linspace(x0, x1 - .02, max(3, round((x1 - x0) / .9) + 1))]; k.done('shelves', .002)
    for j, z in enumerate(zs[:-1]):
        x = x0 + .05
        while x < x1 - .09:
            t = r.choice(('blank', 'specs', 'specs', 'sleeve') if j else ('sleeve', 'blank', 'jar'))
            if t == 'blank':
                for i in range(r.randint(5, 9)):
                    if x > x1 - .07: break
                    q = r.uniform(.030, .040); disc(k.b, T(x, y - .10, z + q + .001, r.uniform(-8, 8)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'), q, .006, bulge=.4, n=24); x += .017
                x += .03
            elif t == 'specs': x += .066; specs(k.b, T(x, y - .15, z + .001, r.uniform(-9, 9)), r.choice(('framek', 'frameb', 'brass2', 'steel', 'redp'))); x += .075
            elif t == 'sleeve':
                for i in range(r.randint(8, 16)):
                    if x > x1 - .04: break
                    h = r.uniform(.088, .096); k.b.M = T(x, y - .10, z, 0) @ Matrix.Rotation(math.radians(r.uniform(-3, 5)), 4, 'Y'); k.b.bx(0, .0045, -.045, .045, 0, h, 'sleeve' if r.random() < .85 else 'ivory'); x += .0062
                x += .03
            else: jar(k, T(x + .035, y - .10, z), r.choice(('brass2', 'ivory', 'redp')), .032, .08, r.randint(0, 9)); x += .10
        k.done(f'stock{j}', smooth=50)


def build(k, view):
    tall = view == 'port'; own(); Z = Matrix(); r = random.Random(14); Y = 1.55; B = .86 if not tall else .84
    b = k.b; b.M = Z; b.quad((-4, Y, 0), (4, Y, 0), (4, Y, 3.2), (-4, Y, 3.2), 'plasterg'); b.quad((-4, -3, 0), (4, -3, 0), (4, Y, 0), (-4, Y, 0), 'ply'); b.quad((-2.05, -3, 0), (-2.05, Y, 0), (-2.05, Y, 3.2), (-2.05, -3, 3.2), 'plasterg'); b.quad((2.05, Y, 0), (2.05, -3, 0), (2.05, -3, 3.2), (2.05, Y, 3.2), 'plasterg'); b.quad((-4, Y, 3.0), (4, Y, 3.0), (4, -3, 3.0), (-4, -3, 3.0), 'concd'); k.done('walls')
    # drawers up to the counter's height, shelves above
    x0, x1 = -2.0, 2.0; b = k.b; b.M = Z; b.bx(x0, x1, Y - .34, Y, 0, .98, 'oakz'); b.bx(x0, x1, Y - .36, Y, .98, 1.01, 'oak'); k.done('chest', .003); n = 22; w = (x1 - x0) / n
    for i in range(n):
        for j in range(4): b = k.b; b.cur_seed = r.random(); b.M = Z; x, z = x0 + w * i, .98 - .135 * (j + 1); b.bx(x + .006, x + w - .006, Y - .352, Y - .33, z + .006, z + .129, 'oak'); b.bx(x + w / 2 - .024, x + w / 2 + .024, Y - .3545, Y - .352, z + .070, z + .098, 'brass2'); b.bx(x + w / 2 - .020, x + w / 2 + .020, Y - .3550, Y - .3544, z + .074, z + .094, 'ivory'); label(b, Z, f'{"+" if (i + j) % 2 else "−"}{(i * 4 + j) * .25:.2f}', x + w / 2, z + .084, .0115, Y - .3553, 'silkk'); lathe(b, T(x + w / 2, Y - .352, z + .036) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.005, 0), (.005, .008), (.010, .012), (.010, .017), (0, .019)], 'brass2', 16)
    k.done('chest_drawers', .0012); shelves(k, x0, x1, Y, [1.16, 1.40, 1.64, 1.88, 2.12, 2.36] + ([2.60] if tall else []), r)
    # the counter
    b = k.b; b.M = Z; b.bx(-2.0, 2.0, -.52, .72, B - .04, B, 'oak'); k.done('counter', .007, seg=3); b = k.b; b.M = Z; b.bx(-1.98, 1.98, -.46, .66, 0, B - .04, 'oakz'); k.done('counter_body')
    w, h, z = (.992, .62, B + .165) if not tall else (.60, .70, B + .205); y = .35; F = T(0, y, z); camera(k, F, w, h); b = k.b; b.M = T(0, y, B); [b.bx(s * (w / 2 - .04) - .03, s * (w / 2 - .04) + .03, -.012, .45, 0, z - B - .052, 'walnut') for s in (-1, 1)]; k.done('cam_feet', .004)
    cw, ch = (.42, .084) if not tall else (.44, .088); G = T(0, y - .02, B + .012); b = k.b; b.M = G; b.bx(-cw / 2 - .016, cw / 2 + .016, .004, .10, -.012, ch + .014, 'brass2'); [b.bx(*q, -.004, .006, *t, 'brass2') for q, t in (((-cw / 2 - .016, cw / 2 + .016), (ch, ch + .014)), ((-cw / 2 - .016, cw / 2 + .016), (-.012, 0)), ((-cw / 2 - .016, -cw / 2), (0, ch)), ((cw / 2, cw / 2 + .016), (0, ch)))]; k.done('counter_case', .0016); k.surface(G, 'counter', [(-cw / 2, .0035, ch), (cw / 2, .0035, ch), (cw / 2, .0035, 0), (-cw / 2, .0035, 0)], 'paperw')
    if tall: tray(k, T(.02, .10, B, 0), .040)
    else:
        tray(k, T(.755, .20, B, -10), .049); bench(k, T(-.835, .25, B, 12), .50); b = k.b; b.M = T(-.62, .52, B, 20); b.bx(-.07, .07, -.05, .05, 0, .018, 'sleeve'); b.bx(-.066, .066, -.047, .047, .018, .034, 'framek'); k.done('book', .002); specs(k.b, T(-.60, .06, B + .001, -24), 'frameb'); k.done('specs_out', smooth=60); b = k.b; b.M = T(1.10, .42, B, -20); b.bx(-.055, .055, -.004, .004, 0, .07, 'brass2'); k.done('plate', .001); label(k.b, T(1.10, .42, B, -20), '霞光学', 0, .035, .030, -.0045, 'silkk', bold=.012); k.done('plate_text')
    # light: a shaded lamp over the counter, small ones along the shelves
    for x in ((-.78, .82) if not tall else (0,)): b = k.b; b.M = Z; zl = 1.86 if not tall else 2.30; b.tube((x, .30, zl + .15), (x, .30, 3.0), .004, 6, 'blackp'); lathe(b, T(x, .30, zl), [(.03, .16), (.045, .13), (.15, .02), (.155, 0), (.15, .002), (.04, .115), (0, .12)], 'enamel', 44); lathe(b, T(x, .30, zl), [(0, 0), (.028, .008), (.032, .034), (0, .075)], 'bulbw', 20); k.done('pendant', smooth=45); k.lamp((x, .30, zl - .03), (x, .25, 0), 26 if not tall else 24, (1, .72, .43), .16, kind='SPOT', spot=125)
    [k.lamp((0, Y - .235, z - .024), (0, Y - .02, z - .15), 1.5, (1, .72, .42), 3.8, .015, glossy=False) for z in (1.40, 1.64, 1.88, 2.12, 2.36)]; k.lamp((0, .85, 2.75), (0, Y, 1.6), 16, (1, .74, .46), 2.6, .12, glossy=False); k.lamp((0, -1.9, 2.4), (0, .3, 1.0), 11, (.80, .84, 1), 2.0, .8, glossy=False); k.lamp((0, -.35, 1.75), (0, y, B + .05), 1.6 if not tall else 2.2, (1, .80, .56), .30, glossy=False)
