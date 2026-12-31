"""Kasumi Optics, a lens grinder's shop late in the evening. A large wooden view camera stands on the counter with its back to the visitor: the picture forms on its ground glass.
Beneath it a velvet tray with the three balls of the picture (clay, glass, chrome) and a brass lens bench; at its side one of its lenses; behind it shelves of lens blanks, spectacles and small drawers."""
from kit import *; from rooms.parts import *
def own():
    M = C.MT; timber('oak', (.20, .095, .040), (.10, .042, .017), .36, coat=.4); timber('oakz', (.17, .080, .034), (.085, .036, .015), .42, 'z', coat=.25); plastic('velvet', (.052, .010, .022), .95, grain=.6); plastic('clay', (.40, .20, .10), .85, grain=.2); plastic('sleeve', (.50, .43, .30), .82); plastic('ivory', (.60, .55, .42), .35, coat=.3); plastic('leather', (.022, .013, .010), .55, grain=.8); plastic('frameb', (.30, .16, .05), .25, coat=.6); plastic('framek', (.014, .013, .013), .22, coat=.7); plastic('plasterg', (.085, .115, .115), .8, grain=.2)
    glow('bulbw', (1, .68, .36), 13); m, g = C.material('lensg'); g.out(g.n('BsdfGlass', {'Color': (.93, .98, .96), 'IOR': 1.5, 'Roughness': 0.0}).outputs[0]); M['lensg'] = m
    metal('platew', (.74, .52, .24), .40, 'x'); plastic('ground', (.23, .28, .25), .6); m, g = C.material('cloth'); p = g.pos(); n = g.noise(p, 900, 2, .5); g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', (.085, .010, .018), scale=g.rng(g.noise(p, 5, 4, .6), .3, .7, 1.1, .7)), 'Roughness': .92, 'Sheen Weight': .7, 'Sheen Roughness': .35, 'Sheen Tint': (1, .5, .45, 1), 'Normal': bump(g, n, .3, .0005)}).outputs[0]); M['cloth'] = m
    # a coated lens: dark inside, a violet and a green reflection of the lamps
    m, g = C.material('coated'); f = g.n('LayerWeight', {'Blend': .5}).outputs['Facing']; g.out(g.n('BsdfPrincipled', {'Base Color': (.006, .005, .010, 1), 'Roughness': .03, 'Specular IOR Level': 1.0, 'Specular Tint': g.mix(g.rng(f, 0, .6), (.75, .55, 1.0), (.55, 1.0, .75)), 'Coat Weight': 1.0, 'Coat Roughness': .01}).outputs[0]); M['coated'] = m
def disc(b, M, r, t, mat='lensg', bulge=.35, n=36): lathe(b, M, [(0, -t * bulge - t / 2), *((r * q, -t / 2 - t * bulge * (1 - q * q)) for q in (.35, .7, 1)), *((r * q, t / 2 + t * bulge * (1 - q * q)) for q in (1, .7, .35)), (0, t * bulge + t / 2)], mat, n)
def ring(b, M, r, w, d, mat='brass2', n=44): lathe(b, M, [(r, -d / 2), (r + w, -d / 2), (r + w, d / 2), (r, d / 2), (r, -d / 2)], mat, n)
def specs(b, M, mat):
    """A folded pair of spectacles, standing on its lower rims."""
    K = b.M; X = Matrix.Rotation(math.pi / 2, 4, 'X')
    for s in (-1, 1): ring(b, M @ T(s * .034, 0, .021) @ X, .0195, .0028, .004, mat, 28); lathe(b, M @ T(s * .034, 0, .021, s * 4, 3) @ X, [(0, .0012), (.010, .0009), (.0195, 0)], 'smoke', 24); b.M = M; b.tube((s * .056, .001, .030), (s * .058, .006, .030), .0022, 8, mat); b.tube((s * .058, .006, .030), (-s * .048, .010 + .003 * (s > 0), .020), .0016, 8, mat)
    b.M = M; b.tube((-.0135, 0, .027), (.0135, 0, .027), .0016, 8, mat); b.M = K
def camera(k, F, w, h, cloth=1):
    """The back of a view camera around a ground glass of w x h whose lower left corner is at (-w/2, 0): the spring back with its two bowed springs, clipped corners on the glass, the maker's plate, and the dark cloth thrown over it."""
    b = k.b; b.M = F; a, q, d = w / 2, .052, .075
    for i, (x0, x1, z0, z1) in enumerate(((-a - q, a + q, h, h + q), (-a - q, a + q, -q, 0), (-a - q, -a, 0, h), (a, a + q, 0, h))): b.cur_seed = .2 * i; b.bx(x0, x1, -.018, d, z0, z1, 'walnut' if i < 2 else 'oakz')
    k.done('cam_back', .005, seg=3); b = k.b; b.M = F; [b.bx(*x, -.0215, -.004, *z, 'brass2') for x, z in (((-a - .010, a + .010), (h, h + .010)), ((-a - .010, a + .010), (-.010, 0)), ((-a - .010, -a), (0, h)), ((a, a + .010), (0, h)))]
    for sx in (-1, 1):
        for z, s in ((h + q, -1), (-q, 1)): x = sx * (a + q); b.bx(*sorted((x, x - sx * .085)), -.0205, -.017, *sorted((z, z + s * .026)), 'platew'); b.bx(*sorted((x, x - sx * .026)), -.0205, -.017, *sorted((z + s * .026, z + s * .085)), 'platew'); [screw(b, F, x - sx * u, z + s * v, .0036, -.0206, 'brass2') for u, v in ((.013, .013), (.068, .013), (.013, .068))]
        for z, s in ((h, -1), (0, 1)): b.M = F; A = [(sx * a, z), (sx * (a - .026), z), (sx * a, z + s * .026)]; A = A if (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[1][1] - A[0][1]) * (A[2][0] - A[0][0]) > 0 else A[::-1]; b.loft([[(x, y, v) for x, v in A] for y in (-.0018, -.0055)], 'platew', True, True)      # the glass's corners are cut away, so that the bellows can breathe
    k.done('cam_brass', .0010); b = k.b; b.M = F
    for s in (-1, 1):      # the springs that press the glass home
        x = s * (a + q * .56); n = 24; P = [(-.0215 - .020 * math.sin(math.pi * i / n) ** 1.5, h * (.20 + .60 * i / n)) for i in range(n + 1)]; b.loft([[(x - .0075, y, z), (x + .0075, y, z), (x + .0075, y - .0016, z), (x - .0075, y - .0016, z)] for y, z in P], 'platew', True, True); [screw(b, F, x, h * t, .0050, -.0225, 'brass2') for t in (.205, .795)]; b.M = F; lathe(b, F @ T(x, -.0425, h * .5) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.010, 0), (.010, .002), (.0065, .004), (0, .004)], 'brass2', 26)
    k.done('cam_springs', smooth=40); b = k.b; b.M = F; z = h + .031; b.bx(-.150, .150, -.0215, -.017, z - .0165, z + .0165, 'platew'); [screw(b, F, x, z, .0026, -.0215, 'brass2') for x in (-.143, .143)]; k.done('plate', .0012); label(k.b, F, '霞光学', -.080, z, .0225, -.0219, 'silkk', bold=.014, track=.22); label(k.b, F, 'KASUMI OPTICS', .050, z, .0118, -.0219, 'silkk', bold=.012, track=.22); k.done('plate_text')
    b = k.b; b.M = F; n = 26
    for i in range(n): e0, e1 = .010 * (i % 2), .010 * ((i + 1) % 2); y0, y1 = d + .013 * i, d + .013 * (i + 1); s0, s1 = 1 - .30 * i / n, 1 - .30 * (i + 1) / n; P = [[(sx * (a * s + .02 - e), y, h / 2 + sz * (h / 2 * s + .02 - e)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for s, e, y in ((s0, e0, y0), (s1, e1, y1))]; [b.quad(P[0][j], P[0][(j + 1) % 4], P[1][(j + 1) % 4], P[1][j], 'leather') for j in range(4)]
    k.done('bellows'); y = d + .013 * n; b = k.b; b.M = F; b.bx(-a * .70 - .05, a * .70 + .05, y, y + .035, h * .15 - .05, h * .85 + .05, 'walnut'); k.done('cam_front', .004); k.surface(F, 'glass', [(-a, 0, h), (a, 0, h), (a, 0, 0), (-a, 0, 0)])
    if cloth: darkcloth(k, F, a + q, h + q, d, h * .62)
def darkcloth(k, F, X, Z, d, L):
    """The photographer's cloth, thrown over the left corner: it lies on the top and hangs down the side."""
    b = k.b; b.M = F; n = 110; r = random.Random(3); ph = [r.uniform(0, 6) for _ in range(4)]; w = X * .62
    def row(t):      # t: 0 at the back of the top .. 1 at the front hem
        o = []
        for i in range(n + 1): u = i / n; x = -X + .006 + w * u; f = .5 + .5 * math.sin(u * 17 + ph[0]) + .35 * math.sin(u * 41 + ph[1]); hem = (.012 + .010 * f) * (1 - .55 * u); q = max(0, (t - .72) / .28); e = max(0, 1 - t / .2); o.append((x, d + .05 - (d + .078) * min(t / .72, 1) - .004 * f * q, Z + .006 + .005 * f - hem * q ** 1.3 - .06 * e * e))
        return o
    b.loft([row(j / 20) for j in range(21)], 'cloth', False); m = 60; R = []
    for j in range(m + 1):      # down the side, gathered at the corner and opening towards the hem
        t = j / m; g = .046 + .022 * t ** .7; z = Z + .010 - .022 * (1 - min(1, t * 9)) * 0 - (L + .02 * math.sin(ph[2])) * t; R.append([(-X - .004 - g * u - .004 * math.sin(3 * t + ph[3]) * u, .006 + .040 * t ** .5 * math.sin(u * 15 + ph[0] + .8 * t) + .012 * math.sin(u * 33 + ph[1]) + .02, z - .006 * t * math.sin(u * 9 + 1.2) - .018 * (1 - t) * u) for u in (i / 70 for i in range(71))])
    b.loft(R, 'cloth', False); b.loft([[(-X + .030 * (1 - v) - (.004 + .044 * u) * v, .024 + .020 * math.sin(u * 15 + ph[0]) * v + .012 * math.sin(u * 33 + ph[1]) * v + (u - .5) * .05 * (1 - v), Z + .012 - (.004 + .018 * u) * v + .006 * math.sin(v * 3.1)) for u in (i / 70 for i in range(71))] for v in (j / 10 for j in range(11))], 'cloth', False); o = k.done('darkcloth', smooth=75); s = o.modifiers.new('Thick', 'SOLIDIFY'); s.thickness = .0022; s.offset = 0
def lens(k, F, s=.165):
    """A portrait lens on its board, leaning back."""
    b = k.b; b.M = F; b.bx(-s / 2, s / 2, 0, .012, 0, s, 'walnut'); k.done('lens_board', .003, seg=3); G = F @ T(0, 0, s * .52) @ Matrix.Rotation(math.pi / 2, 4, 'X'); b = k.b; lathe(b, G, [(0, 0), (.066, 0), (.067, .003), (.064, .006), (.054, .007), (.053, .030), (.055, .032), (.055, .040), (.053, .042), (.053, .070), (.060, .074), (.062, .080), (.062, .092), (.058, .095), (.054, .093), (.051, .084), (.049, .070)], 'brass2', 72); lathe(b, G, [(0, .083), (.018, .0822), (.034, .0795), (.0495, .074)], 'coated', 60); [screw(b, F, .060 * math.cos(t), s * .52 + .060 * math.sin(t), .0028, -.006, 'brass2') for t in (i * math.tau / 6 + .3 for i in range(6))]
    for i in range(48): t = i * math.tau / 48; c, q = math.cos(t), math.sin(t); b.M = G; b.box((.0555 * c, .0555 * q, .036), (.0014, .0030, .009), 'brass2', t)      # the milled focusing ring
    k.done('lens', smooth=35)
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
            t = r.choice(('blank', 'blank', 'specs', 'specs', 'sleeve') if j else ('sleeve', 'blank', 'jar'))
            if t == 'blank':
                for i in range(r.randint(5, 9)):
                    if x > x1 - .07: break
                    q = r.uniform(.034, .042); X = T(x, y - .13, z + q + .001, r.uniform(-46, -38) * (1 if x < 0 else -1)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); disc(k.b, X, q, .005, 'smoke', bulge=.8, n=32); ring(k.b, X, q, .0008, .0055, 'ground', 32); x += .024
                x += .03
            elif t == 'specs': x += .066; specs(k.b, T(x, y - .15, z + .001, r.uniform(-9, 9)), r.choice(('frameb', 'brass2', 'brass2', 'chrome2', 'frameb', 'redp', 'framek'))); x += .075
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
    w, h, z = (.872, .545, B + .166) if not tall else (.60, .70, B + .205); y = .35; F = T(0, y, z); camera(k, F, w, h); b = k.b; b.M = T(0, y, B)
    for s in (-1, 1): x = s * (w / 2 + .018); b.bx(x - .024, x + .024, .040, .56, 0, .040, 'walnut'); b.bx(x - .020, x + .020, .046, .072, .040, z - B - .050, 'walnut'); b.bx(x - .010, x + .010, .075, .55, .040, .0425, 'brass2'); b.bx(x - .0215, x + .0215, .036, .040, .004, .036, 'brass2')
    k.done('cam_feet', .003); b = k.b; [lathe(b, T(s * (w / 2 + .044), y + .075, B + .026) @ Matrix.Rotation(s * math.pi / 2, 4, 'Y'), [(0, 0), (.006, 0), (.006, .010), (.019, .012), (.020, .014), (.020, .024), (.018, .026), (0, .027)], 'brass2', 34) for s in (-1, 1)]; k.done('cam_knobs', smooth=35)
    cw, ch = (.42, .084) if not tall else (.44, .088); G = T(0, y - .02, B + .012); b = k.b; b.M = G; b.bx(-cw / 2 - .016, cw / 2 + .016, .004, .10, -.012, ch + .014, 'brass2'); [b.bx(*q, -.004, .006, *t, 'brass2') for q, t in (((-cw / 2 - .016, cw / 2 + .016), (ch, ch + .014)), ((-cw / 2 - .016, cw / 2 + .016), (-.012, 0)), ((-cw / 2 - .016, -cw / 2), (0, ch)), ((cw / 2, cw / 2 + .016), (0, ch)))]; k.done('counter_case', .0016); k.surface(G, 'counter', [(-cw / 2, .0035, ch), (cw / 2, .0035, ch), (cw / 2, .0035, 0), (-cw / 2, .0035, 0)], 'paperw')
    if tall: tray(k, T(.02, .10, B, 0), .040)
    else:
        tray(k, T(.384, .335, B, -2), .041); bench(k, T(-.418, .315, B, 5) @ Matrix.Scale(.68, 4), .46); lens(k, T(.715, .50, B + .002, -16, -13)); b = k.b; b.M = T(-.735, .50, B, 14); b.bx(-.09, .09, -.06, .06, 0, .020, 'sleeve'); b.bx(-.084, .084, -.056, .056, .020, .040, 'framek'); k.done('book', .002); specs(k.b, T(-.725, .485, B + .041, 20), 'brass2'); k.done('specs_out', smooth=60)
    # light: a shaded lamp over the counter, small ones along the shelves
    for x in ((-.78, .82) if not tall else (0,)): b = k.b; b.M = Z; zl = 1.86 if not tall else 2.30; b.tube((x, .30, zl + .15), (x, .30, 3.0), .004, 6, 'blackp'); lathe(b, T(x, .30, zl), [(.03, .16), (.045, .13), (.15, .02), (.155, 0), (.15, .002), (.04, .115), (0, .12)], 'enamel', 44); lathe(b, T(x, .30, zl), [(0, 0), (.028, .008), (.032, .034), (0, .075)], 'bulbw', 20); k.done('pendant', smooth=45); k.lamp((x, .30, zl - .03), (x, .25, 0), 26 if not tall else 24, (1, .72, .43), .16, kind='SPOT', spot=125)
    [k.lamp((0, Y - .235, z - .024), (0, Y - .02, z - .15), 2.0, (1, .72, .42), 3.8, .012) for z in (1.40, 1.64, 1.88, 2.12, 2.36)]; k.lamp((0, .85, 2.75), (0, Y, 1.6), 16, (1, .74, .46), 2.6, .12, glossy=False); k.lamp((0, -1.9, 2.4), (0, .3, 1.0), 11, (.80, .84, 1), 2.0, .8, glossy=False); k.lamp((0, -.35, 1.75), (0, y, B + .05), 1.6 if not tall else 2.2, (1, .80, .56), .30, glossy=False); k.lamp((.05, -1.25, 2.15), (0, .4, 1.1), 5.5, (1, .78, .52), .42); k.lamp((-1.5, -.9, 1.7), (0, .5, 1.1), 3, (.62, .80, 1), .3, .7)
