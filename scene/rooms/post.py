"""E2EE Chat: a small old post office at night, built of bamboo: poles tied with black cord, split poles on the walls, laminated strips for the counter and the sorting machine.
Wide: the letter on a writing slope at the front, the machine behind it, the round paper window at the right. Tall: one counter machine, the letter on its sloping top above its screen, clear of a phone's keyboard.
The letter is a paper surface: nothing may stand in front of it. The window (`shoji`) is live too: src/shops/post/bamboo.js draws the garden's shadow on it. The counter's top is at z = B; the viewer stands at y = -.62."""
from kit import *; from rooms.parts import *; from rooms.jobs import cup
B, WARM, X2 = 1.0, (1, .76, .50), math.radians(90)
def bam(name, a, b, along='z', rough=.30, coat=.45):
    """The skin of a bamboo pole: waxy, straight fibres, a colour of its own for every pole (seed)."""
    m, g = C.material(name); p = g.pos(); s = {'x': (.02, 1, 1), 'y': (1, .02, 1), 'z': (1, 1, .02)}[along]; q = g.vm('ADD', g.vm('MULTIPLY', p, s), g.comb(0, 0, g.m('MULTIPLY', g.attr('seed'), 9.0))); f = g.noise(q, 260, 3, .6); w = g.noise(q, 38, 4, .6); n = g.noise(p, 5, 5, .65); sp = g.noise(p, 90, 3, .7)
    c = g.mix(g.rng(w, .35, .68), a, b); c = g.mix(g.rng(f, .55, .75, 0, .45), c, tuple(v * .55 for v in b)); c = g.mix(g.rng(sp, .66, .74, 0, .55), c, tuple(v * .28 for v in b)); c = g.vm('SCALE', c, scale=g.m('MULTIPLY', g.rng(n, .3, .7, 1.12, .74), g.rng(g.m('FRACT', g.m('MULTIPLY', g.attr('seed'), 7.31)), 0, 1, .78, 1.18)))
    g.out(g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': g.rng(n, .3, .7, rough - .06, rough + .16), 'Coat Weight': coat, 'Coat Roughness': .12, 'Normal': bump(g, f, .10, .0005)}).outputs[0]); C.MT[name] = m
def lam(name, a, b, along='x', w=.017, rough=.32, coat=.5):
    """Laminated bamboo: narrow strips glued side by side, each with its own colour and its own knuckles."""
    m, g = C.material(name); p = g.pos(); x, y, z = g.xyz(p); u = x if along == 'x' else z; v = g.m('ADD', y, z) if along == 'x' else g.m('ADD', x, y); q = g.m('DIVIDE', v, w); i = g.m('FLOOR', q); fr = g.m('FRACT', q); r, col = g.white(g.comb(i, 3.0, 0))[:2]
    s = {'x': (.02, 1, 1), 'z': (1, 1, .02)}[along]; f = g.noise(g.vm('ADD', g.vm('MULTIPLY', p, s), g.comb(0, g.m('MULTIPLY', r, 5.0), 0)), 420, 3, .6); n = g.noise(p, 4, 5, .65); k = g.m('FRACT', g.m('ADD', g.m('DIVIDE', u, .245), g.m('MULTIPLY', r, 17.0))); arc = g.m('MULTIPLY', g.m('POWER', g.m('ABSOLUTE', g.m('SUBTRACT', fr, .5)), 2.0), .03); d = g.m('ABSOLUTE', g.m('SUBTRACT', g.m('ADD', k, arc), .5)); kn = g.rng(d, .016, .004); kw = g.rng(d, .06, .02)
    c = g.mix(r, a, b); c = g.mix(g.rng(f, .50, .72, 0, .42), c, tuple(t * .60 for t in b)); c = g.mix(g.m('MULTIPLY', kw, .22), c, tuple(t * .62 for t in b)); c = g.mix(g.m('MULTIPLY', kn, .62), c, tuple(t * .33 for t in b)); j = g.m('LESS_THAN', g.m('SUBTRACT', .5, g.m('ABSOLUTE', g.m('SUBTRACT', fr, .5))), .022); c = g.mix(g.m('MULTIPLY', j, .55), c, tuple(t * .3 for t in b)); c = g.vm('SCALE', c, scale=g.rng(n, .3, .7, 1.10, .78))
    g.out(g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': g.rng(n, .3, .7, rough - .08, rough + .14), 'Coat Weight': coat, 'Coat Roughness': .14, 'Normal': bump(g, g.m('SUBTRACT', f, g.m('ADD', j, g.m('MULTIPLY', kn, .5))), .10, .0006, soft(g))}).outputs[0]); C.MT[name] = m
def own():
    M = C.MT; A = f'{ROOT}/scene/art'; picture('stamps', f'{A}/stamps.png', .7, k=.86); M['letterw'] = pbr('letterw', (.96, .95, .93), .75, .2)
    for a in 'xz': bam('bam' + a, (.47, .300, .115), (.34, .195, .066), a)
    for a in 'xz': bam('sus' + a, (.20, .105, .042), (.115, .055, .022), a, .26, .6)      # smoked by a hundred years of hearths: the posts
    bam('green', (.105, .165, .040), (.070, .120, .026), 'z', .28, .5); plastic('node', (.17, .095, .036), .5); plastic('nodes', (.060, .030, .013), .5); plastic('bloom', (.47, .335, .155), .5); plastic('noden', (.16, .17, .07), .5); plastic('pith', (.50, .36, .17), .75)
    lam('lamx', (.50, .315, .125), (.39, .225, .080)); lam('lamz', (.46, .285, .110), (.35, .200, .070), 'z'); lam('lamd', (.22, .118, .046), (.150, .076, .028)); lam('lamdz', (.22, .118, .046), (.150, .076, .028), 'z')
    plastic('cord', (.018, .015, .014), .75, grain=.4); plastic('twine', (.42, .31, .17), .9, grain=.5); plastic('soil', (.035, .024, .016), .95, grain=.8); plastic('moss', (.05, .085, .018), .95, grain=.9); plastic('pot', (.045, .065, .085), .22, coat=.7); plastic('inkpad', (.40, .012, .012), .85, grain=.5); plastic('inkred', (.50, .02, .015), .5); plastic('lacq', (.34, .020, .012), .18, coat=.8); plastic('dialw', (.66, .63, .54), .5); plastic('envw', (.60, .57, .50), .8); plastic('envb', (.40, .46, .50), .8); plastic('envk', (.42, .29, .14), .82)
    plastic('tea', (.095, .110, .030), .05); plastic('glaze', (.075, .13, .115), .16, coat=.6); glow('pilotw', (1, .55, .20), 5)
    m, g = C.material('leaf'); p = g.pos(); n = g.noise(p, 30, 3, .6); c = g.mix(g.rng(n, .35, .65), (.075, .150, .026), (.115, .185, .040)); g.out(g.n('MixShader', {0: .35, 1: g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': .42, 'Coat Weight': .2}).outputs[0], 2: g.n('BsdfTranslucent', {'Color': (.16, .26, .04)}).outputs[0]}).outputs[0]); M['leaf'] = m
    # clay wall with chopped straw in it
    m, g = C.material('clay'); p = g.pos(); n = g.noise(p, 2.0, 6, .65); f = g.noise(p, 85, 4, .6); v = g.noise(g.vm('MULTIPLY', p, (60, 60, 300)), 1.0, 2, .5, dist=1.2); v2 = g.noise(g.vm('MULTIPLY', p, (300, 60, 60)), 1.0, 2, .5, dist=1.2); st = g.m('MAXIMUM', g.rng(v, .70, .76), g.rng(v2, .71, .77)); c = g.vm('SCALE', (.30, .205, .105), scale=g.rng(n, .3, .7, 1.10, .76)); c = g.mix(g.m('MULTIPLY', st, .5), c, (.46, .34, .17)); g.out(g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': .9, 'Normal': bump(g, g.m('ADD', f, g.m('MULTIPLY', st, .6)), .35, .0014)}).outputs[0]); M['clay'] = m
    # brass doors, worn bright where hands go
    m, g = C.material('door'); p = g.pos(); n = g.noise(p, 14, 5, .65); e = edges(g, .003); f = g.noise(g.vm('MULTIPLY', p, (.02, 1, 1)), 700, 3, .6); c = g.mix(g.rng(n, .40, .66), (.62, .40, .145), (.22, .135, .055)); c = g.mix(e, c, (.80, .57, .25)); g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', c, scale=g.rng(g.attr('seed'), 0, 1, .72, 1.1)), 'Metallic': 1.0, 'Roughness': g.rng(n, .35, .7, .26, .48), 'Normal': bump(g, f, .08, .0004, soft(g))}).outputs[0]); M['door'] = m
    # washi on the lantern: brightest at its middle, ribs show as shade
    m, g = C.material('washi'); p = g.pos(); uv = g.n('TexCoord').outputs['Generated']; z = g.xyz(uv)[2]; n = g.noise(p, 45, 4, .7); lw = g.n('LayerWeight', {'Blend': .5}).outputs['Facing']; h = g.m('SUBTRACT', 1.0, g.m('MULTIPLY', g.m('POWER', g.m('ABSOLUTE', g.m('SUBTRACT', z, .45)), 2.0), 2.2)); g.out(g.n('Emission', {'Color': g.mix(lw, (1, .66, .32), (1, .46, .15)), 'Strength': g.m('MULTIPLY', g.m('MULTIPLY', h, g.rng(lw, 0, 1, 1.30, .45)), g.rng(n, .35, .65, .86, 1.08))}).outputs[0]); M['washi'] = m


# ---------------------------------------------------------------- bamboo
def frame(a, c):
    a, c = Vector(a), Vector(c); return Matrix.Translation(a) @ (c - a).to_track_quat('Z', 'X').to_matrix().to_4x4(), (c - a).length
def pole(b, a, c, r, mat='bamz', seed=0, step=None, node='node', cap='pith', n=22, r1=None, bloom=True):
    """A bamboo pole from a to c with real knuckles: a sheath scar, a groove, a ridge, and pale bloom under each."""
    F, L = frame(a, c); rr = random.Random(seed); step = step or r * 9; r1 = r1 or r; P, m = [(0, 0), (r * .80, 0), (r, r * .06)], [cap, mat]; z = step * rr.uniform(.25, .8); R = lambda z: r + (r1 - r) * z / L; b.cur_seed = rr.random()
    while z < L - r * .7:
        q, e = R(z), r * .5; P += [(q * .995, z - e * 1.7), (q * 1.004, z - e * .62), (q * 1.045, z - e * .30), (q * 1.050, z - e * .16), (q * .985, z - e * .05), (q * .990, z + e * .06), (q * 1.030, z + e * .30), (q * 1.018, z + e * .60), (q, z + e * 1.3)]; m += [mat, 'bloom' if bloom else mat, node, node, node, node, mat, mat, mat]; z += step * rr.uniform(.86, 1.16)
    P += [(R(L), L - r * .06), (R(L) * .80, L), (0, L)]; m += [mat, mat, cap]; lathe(b, F, P, lambda i, j: m[min(i, len(m) - 1)], n)
def bind(b, c, r, r2=None, turns=5, w=.0021, cross=True, axis='x'):
    """Black cord round the place where a pole along `axis` lies in front of or behind an upright one."""
    r2 = r2 or r; c = Vector(c)
    for s in ((1, -1) if cross else (1,)):
        for i in range(turns):
            o = (i - (turns - 1) / 2) * w * 2.05; d = Vector((math.cos(math.radians(45)), 0, s * math.sin(math.radians(45)))); e = Vector((-d.z, 0, d.x)); lift = .0012 if s < 0 else 0; A, Q = (r + r2) * .74 + w, r + r2 * .55 + w + lift
            sweep(b, [c + e * o + d * (A * math.cos(t)) + Vector((0, 1, 0)) * (Q * math.copysign(abs(math.sin(t)) ** .72, math.sin(t))) for t in (j * math.tau / 20 for j in range(21))], w, 'cord', 7, 2, False)
def wrap(b, c, r, turns=8, w=.0019, up=(0, 0, 1)):
    """Cord wound round one pole."""
    F, _ = frame(c, Vector(c) + Vector(up)); sweep(b, [F @ Vector(((r + w * .8) * math.cos(t), (r + w * .8) * math.sin(t), (t / math.tau - turns / 2) * w * 2.05)) for t in (j * math.tau / 14 for j in range(14 * turns + 1))], w, 'cord', 7, 1)
def ringpole(b, c, R, r, mat='bamx', n=132, knots=15):
    """A pole steamed and bent into a circle facing the viewer."""
    c = Vector(c); rows = []; rr = random.Random(5); at = [(i + rr.uniform(-.12, .12)) / knots for i in range(knots)]; near = lambda t: min(abs((t - a + .5) % 1 - .5) for a in at) * n
    for i in range(n + 1): t = i / n; a = t * math.tau; q = r * (1 + .055 * math.exp(-(near(t) / .55) ** 2)); u = Vector((math.cos(a), 0, math.sin(a))); rows.append([c + u * (R + q * math.cos(s)) + Vector((0, -q * math.sin(s), 0)) for s in (j * math.tau / 14 for j in range(15))])
    for i in range(n): b.cur_seed = .42; b.loft(rows[i:i + 2], 'node' if near((i + .5) / n) < .6 else mat, False)


# ---------------------------------------------------------------- furniture
def slope(k, F, w=.32, h=.24):
    """The writing slope: F's origin is the letter's lower edge, z runs up the board, -y faces the reader."""
    b = k.b; b.M = F; e = .016; b.bx(-w / 2 - e, w / 2 + e, .0012, .016, -.022, h + .009, 'lamx'); k.done('slope', .0035, seg=3); b = k.b; b.M = F
    k.b = b; pole(b, F @ Vector((-w / 2 - .034, -.004, -.013)), F @ Vector((w / 2 + .034, -.004, -.013)), .0085, 'bamx', 3, .085); [pole(b, F @ Vector((s * (w / 2 + .021), .004, -.034)), F @ Vector((s * (w / 2 + .021), .004, h + .025)), .0085, 'bamz', 7 + s, .08) for s in (-1, 1)]; pole(b, F @ Vector((-w / 2 - .034, .006, h + .012)), F @ Vector((w / 2 + .034, .006, h + .012)), .0075, 'bamx', 11, .085); b.M = Matrix(); k.done('slope_poles', smooth=50)
    b = k.b; b.M = Matrix(); q = F.to_3x3().to_4x4()
    for s in (-1, 1):
        for z in (-.013, h + .012):
            for t in (1, -1):
                for i in range(4): o = (i - 1.5) * .0021; d = Vector((.7071, 0, .7071 * t)); u = Vector((-d.z, 0, d.x)); sweep(b, [F @ (Vector((s * (w / 2 + .021), .001, z)) + u * o + d * (.0148 * math.cos(a)) + Vector((0, 1, 0)) * (.0155 * math.sin(a))) for a in (j * math.tau / 14 for j in range(15))], .00105, 'cord', 6, 2, False)
    k.done('slope_cord', smooth=60); k.surface(F, 'letter', [(-w / 2, 0, h), (w / 2, 0, h), (w / 2, 0, 0), (-w / 2, 0, 0)], 'letterw'); e = .0007; SURF[f'{k.room}.letter'] = [list(F @ Vector(p)) for p in ((-w / 2 - e, 0, h + e), (w / 2 + e, 0, h + e), (w / 2 + e, 0, -e), (-w / 2 - e, 0, -e))]      # a hair wider than the sheet, or its bare white edge shows as dots
def rrect(w, h, y, cz, r, n=6): return [(sx * (w - r) + r * math.cos(t), y, cz + sz * (h - r) + r * math.sin(t)) for sx, sz, t0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)) for t in (math.radians(t0 + i * 90 / n) for i in range(n + 1))]
def machine(k, F, w, h, lo, up, depth=.30, side=.045, top=True):
    """The sorting machine: a bamboo case with a brass-rimmed screen. Foot at z = 0, face at y = 0; lo: case below the screen, up: above it. top=False leaves the lid to a writing slope."""
    a, c = w / 2, h / 2; W = a + side; Hh = lo + h + up; cz = lo + c; b = k.b; b.M = F
    for x0, x1, z0, z1, m in ((-W, W, 0, lo - .010, 'lamx'), (-W, W, cz + c + .010, Hh, 'lamx'), (-W, -a - .010, lo - .010, cz + c + .010, 'lamx'), (a + .010, W, lo - .010, cz + c + .010, 'lamx')): b.bx(x0, x1, 0, .02, z0, z1, m)
    b.bx(-W, W, .02, depth, 0, Hh, 'lamx'); k.done('case', .0015); b = k.b; b.M = F
    for s in (-1, 1): pole(b, F @ Vector((s * W, .002, -.004)), F @ Vector((s * W, .002, Hh + (.012 if top else .0))), .0105, 'susz', 20 + s, .10, 'nodes', bloom=False)
    if top: pole(b, F @ Vector((-W - .022, -.002, Hh)), F @ Vector((W + .022, -.002, Hh)), .0105, 'susx', 24, .12, 'nodes', bloom=False)
    b.M = Matrix(); k.done('case_poles', smooth=50); b = k.b; b.M = Matrix()
    if top: [bind(b, F @ Vector((s * W, .000, Hh)), .0105, .0105, 5, .0012) for s in (-1, 1)]; k.done('case_cord', smooth=60); b = k.b
    b.M = F; ring = [rrect(a + g, c + g, y, cz, r) for g, y, r in ((.0125, .001, .010), (.0120, -.0045, .010), (.0105, -.0060, .009), (.0070, -.0060, .007), (.0055, -.0035, .006), (.0030, .0020, .005))]; b.loft(ring, 'brass2', True); b.loft([rrect(a + g, c + g, y, cz, r) for g, y, r in ((.0032, .0015, .005), (.0010, .006, .003), (-.0004, .0095, .001))], 'blackp', True); k.done('bezel', smooth=40)
    k.surface(F, 'sorter', [(-a, .0095, cz + c), (a, .0095, cz + c), (a, .0095, cz - c), (-a, .0095, cz - c)]); b = k.b; b.M = F; b.nquad((-a - .002, .004, cz - c - .002), (a + .002, .004, cz - c - .002), (a + .002, .004, cz + c + .002), (-a - .002, .004, cz + c + .002), 'smoke')
    [screw(b, F, x, z, .0030, 0, 'brass2') for x in (-W + .022, W - .022) for z in (.018, Hh - .022)]; k.done('glass'); return W, Hh
def boxes(k, F, nx, nz, w=.150, h=.112, first=1, seed=3):
    """Private boxes: brass doors with a number, a little window and a lock. F: lower left corner, on the wall."""
    r = random.Random(seed); b = k.b; b.M = F; W, H, q = nx * w, nz * h, .012
    for i in range(nx + 1): b.bx(i * w - q / 2, i * w + q / 2, -.05, .02, -q / 2, H + q / 2, 'lamdz')
    for j in range(nz + 1): b.bx(-q / 2, W + q / 2, -.048, .02, j * h - q / 2, j * h + q / 2, 'lamd')
    b.bx(0, W, .0, .02, 0, H, 'black'); k.done('boxes_frame', .0015); num = first
    for j in reversed(range(nz)):
        for i in range(nx):
            b = k.b; b.cur_seed = r.random(); M = F @ T((i + .5) * w, -.034, (j + .5) * h); b.M = M; a, c = w / 2 - q / 2 - .0015, h / 2 - q / 2 - .0015
            b.bx(-a, a, 0, .008, -c, c, 'door'); b.bx(-a + .007, a - .007, -.003, 0, -c + .007, c - .007, 'door')      # raised panel
            b.bx(-.030, .030, -.0062, -.003, .004, .032, 'door'); b.bx(-.026, .026, -.0068, -.006, .007, .029, 'black'); label(b, M, str(num), 0, .018, .0200, -.0072, 'silk', bold=.01)
            lathe(b, M @ T(0, -.003, -.020) @ Matrix.Rotation(X2, 4, 'X'), [(0, 0), (.0125, 0), (.0125, .0035), (.0105, .006), (.0085, .0066), (0, .0066)], 'door', 24); b.M = M; b.bx(-.0011, .0011, -.0102, -.0090, -.0255, -.0155, 'black'); [b.tube((-a - .001, -.002, z), (-a - .001, -.002, z + .018), .0032, 8, 'door') for z in (-.034, .016)]; num += 1
            if (i, j) == (nx - 2, nz - 2):      # someone's key, left in the lock
                b.M = M @ T(0, -.0100, -.020); b.bx(-.0008, .0008, -.012, 0, -.0028, .0028, 'brass2'); lathe(b, M @ T(0, -.021, -.020) @ Matrix.Rotation(X2, 4, 'Y'), [(.0038, -.0012), (.0082, -.0012), (.0082, .0012), (.0038, .0012), (.0038, -.0012)], 'brass2', 22); sweep(b, [M @ Vector(p) for p in ((0, -.027, -.022), (.002, -.026, -.036), (.001, -.020, -.052))], .0009, 'lacq', 7, 6); b.M = M; b.bx(-.007, .009, -.0205, -.0195, -.078, -.052, 'lacq')
            k.done('door', .0010)
def lantern(k, M, R=.105, H=.27, ch='郵便', size=.078):
    b = k.b; n = 15; P = []
    for i in range(n * 5 + 1): t = i / (n * 5); z = -H / 2 + H * t; q = R * (1 - .34 * abs(2 * t - 1) ** 3.2); P.append((q - .0032 * abs(math.cos(math.pi * t * n)) ** 8, z))
    lathe(b, M, P, 'washi', 56); k.done('lantern', smooth=60); b = k.b
    for i in range(1, n): t = i / n; q = R * (1 - .34 * abs(2 * t - 1) ** 3.2) - .0030; z = -H / 2 + H * t; sweep(b, [M @ Vector((q * math.cos(a), q * math.sin(a), z)) for a in (j * math.tau / 40 for j in range(41))], .0009, 'bamx', 5, 1, False)
    q = R * .66 + .003; [lathe(b, M @ T(0, 0, s * H / 2), [(q - .012, -.010), (q, -.010), (q + .001, 0), (q, .010), (q - .012, .010), (q - .012, -.010)], 'lacq', 48) for s in (-1, 1)]; lathe(b, M @ T(0, 0, -H / 2 - .006), [(0, 0), (q - .011, 0), (q - .011, .003), (0, .003)], 'lamd', 40); sweep(b, [M @ Vector(p) for p in ((-q + .006, 0, H / 2), (-q * .8, 0, H / 2 + .040), (0, 0, H / 2 + .058), (q * .8, 0, H / 2 + .040), (q - .006, 0, H / 2))], .0016, 'cord', 8, 8); b.tube(M @ Vector((0, 0, H / 2 + .056)), M @ Vector((0, 0, H / 2 + 1.2)), .0020, 8, 'cord'); k.done('lantern_fit', smooth=50)
    for i, c in enumerate(ch): label(k.b, M, c, 0, (.5 - i - .5 + (len(ch) - 1) / 2) * .088 + .0, size, -R + (.0005 if size < .1 else -.003), 'inkred' if c == '〒' else 'silkk', bold=.014)
    k.done('lantern_text')
def potted(k, M, h=.62, seed=8, culms=5):
    """The one living bamboo, in a glazed pot."""
    r = random.Random(seed); b = k.b; lathe(b, M, [(0, 0), (.060, 0), (.066, .010), (.080, .060), (.086, .110), (.092, .116), (.092, .128), (.084, .129), (.079, .112), (0, .110)], lambda i, j: 'pot' if i < 8 else 'soil', 56); [lathe(b, M @ T(r.uniform(-.05, .05), r.uniform(-.05, .05), .108), [(.016, 0), (.013, .006), (.006, .010), (0, .011)], 'moss', 12) for _ in range(16)]; k.done('pot', smooth=45); b = k.b; b.M = Matrix()
    def leaf(p, d, L, w):
        d = d.normalized(); s = d.cross(Vector((0, 0, 1))); s = (s if s.length > .05 else Vector((1, 0, 0))).normalized(); s = (s + Vector((0, 0, r.uniform(-.5, .5)))).normalized(); u = s.cross(d); dn = Vector((0, 0, -1)); V = [[p + d * L * t + dn * L * .28 * t * t + s * (w * f * e) + u * (w * abs(e) * .30 * f) for e in (-1, 0, 1)] for t, f in ((.0, .10), (.14, .75), (.36, 1.0), (.62, .78), (.84, .40), (1.0, .02))]; b.loft(V, 'leaf', False)
    for c in range(culms):
        a = c * 2.4 + .4; f = Vector((math.cos(a) * r.uniform(.012, .045), math.sin(a) * r.uniform(.012, .045), .108)); H = h * r.uniform(.72, 1.06); tip = f + Vector((math.cos(a) * .07 + r.uniform(-.03, .03), math.sin(a) * .06, H)); p, q = M @ f, M @ tip; k.b = b; pole(b, p, q, .0068, 'green', seed + c, .060, 'noden', 'green', 12, .0030); b.M = Matrix()
        for i in range(7):
            t = .30 + .70 * (i + r.random() * .5) / 7; o = p.lerp(q, t); g = a + i * 2.6 + r.uniform(-.5, .5); D = Vector((math.cos(g), math.sin(g), r.uniform(.25, .75))).normalized(); L = r.uniform(.05, .12) * (1.25 - .5 * t); e = o + D * L + Vector((0, 0, -.12 * L)); sweep(b, [o, o.lerp(e, .5) + Vector((0, 0, .008)), e], .0011, 'green', 6, 4)
            for j in range(r.randint(4, 7)): s = r.uniform(.35, 1.0); x = o.lerp(e, s) + Vector((0, 0, .008 * math.sin(math.pi * s))); G = g + r.uniform(-1.2, 1.2); leaf(x, Vector((math.cos(G), math.sin(G), r.uniform(-.75, .15))), r.uniform(.050, .092), r.uniform(.0042, .0068))
    k.done('bamboo', smooth=60)
def scale(k, M):
    """A brass letter scale: a pan on a stem, a dial in front."""
    b = k.b; b.M = M; b.bx(-.055, .055, -.045, .045, 0, .012, 'lamd'); b.bx(-.050, .050, -.040, .040, .012, .017, 'lamd'); k.done('scale_base', .002, seg=3); b = k.b; lathe(b, M @ T(0, 0, .017), [(0, 0), (.014, 0), (.015, .003), (.008, .009), (.0055, .018), (.0055, .118), (.0085, .122), (.0085, .126), (0, .127)], 'brass2', 28)
    D = M @ T(0, -.012, .070) @ Matrix.Rotation(X2, 4, 'X'); lathe(b, D, [(0, 0), (.036, 0), (.039, .003), (.039, .010), (.036, .012), (.0345, .010), (.0345, .0065), (0, .0065)], lambda i, j: 'dialw' if i > 5 else 'brass2', 48); G = M @ T(0, -.0190, .070); b.M = G
    for i in range(41): a = math.radians(-135 + 270 * i / 40); l = .0060 if i % 10 == 0 else .0045 if i % 5 == 0 else .0028; u, v = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a))) * (.0004 if i % 10 == 0 else .00022); b.nquad(*[tuple(t) for t in (u * (.0325 - l) - v, u * (.0325 - l) + v, u * .0325 + v, u * .0325 - v)], 'silkk')
    for i in range(5): a = math.radians(-135 + 270 * i / 4); label(b, G, str(i * 25), .0215 * math.sin(a), .0215 * math.cos(a), .0056, 0, 'silkk', bold=.012)
    label(b, G, 'g', 0, -.0135, .0065, 0, 'silkk'); a = math.radians(-135 + 54); u, v = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a))) * .0006; b.M = G; o = Vector((0, -.0012, 0)); b.nquad(*[tuple(t + o) for t in (u * -.007 - v, u * -.007 + v, u * .028 + v * .3, u * .028 - v * .3)], 'inkred'); lathe(b, G @ Matrix.Rotation(X2, 4, 'X'), [(0, .0008), (.0022, .0008), (.0022, .0028), (0, .003)], 'brass2', 14)
    lathe(b, M @ T(0, 0, .143), [(0, 0), (.020, .000), (.050, .004), (.056, .010), (.0565, .0105), (.0555, .0115), (.049, .0062), (0, .0026)], 'brass2', 56); k.done('scale', smooth=40); b = k.b; b.M = M @ T(.003, .002, .1475, 17); b.bx(-.045, .045, -.030, .030, 0, .0018, 'envw'); k.done('weighed', .0004)
def datestamp(k, M):
    b = k.b; lathe(b, M, [(0, 0), (.0165, 0), (.0165, .006), (.0185, .007), (.0190, .024), (.0165, .028), (.0085, .031), (.0070, .034)], lambda i, j: 'rubber2' if i < 2 else 'brass2', 36); lathe(b, M @ T(0, 0, .034), [(.0075, 0), (.0080, .004), (.0092, .020), (.0128, .044), (.0135, .056), (.0100, .066), (0, .070)], 'lacq', 36); [b.tube(M @ Vector((.0185, y, .015)), M @ Vector((.0225, y, .015)), .0045, 12, 'steel') for y in (-.006, .006)]; k.done('datestamp', smooth=40)
def pad(k, M): b = k.b; b.M = M; b.bx(-.050, .050, -.036, .036, 0, .010, 'lamd'); b.bx(-.043, .043, -.029, .029, .009, .0125, 'inkpad'); k.done('inkpad', .002, seg=3)
def penpot(k, M, r=.030, h=.105):
    """A length of bamboo cut just under its knuckle, for the brushes."""
    b = k.b; b.cur_seed = .66; lathe(b, M, [(0, 0), (r * .96, 0), (r, .004), (r, .012), (r * 1.05, .0155), (r * .985, .0175), (r * 1.03, .020), (r, .026), (r * .985, h * .6), (r * .99, h - .001), (r * .97, h), (r * .82, h), (r * .80, h - .002), (r * .80, .02), (0, .02)], lambda i, j: 'node' if 3 < i < 7 else 'pith' if i > 9 else 'bamz', 40); rr = random.Random(9)
    for i, (m, L) in enumerate((('bamz', .19), ('susz', .205), ('lacq', .175), ('bamz', .20), ('silkk', .165))):
        a = i * 1.3 + .5; p, q = Vector((math.cos(a) * -.012, math.sin(a) * -.012, .022)), Vector((math.cos(a) * .021, math.sin(a) * .021, .022 + L)); b.cur_seed = rr.random(); b.tube(M @ p, M @ q, .0036 if i != 4 else .0045, 12, m)
        if i in (0, 1, 3): F, l = frame(M @ q, M @ (q + (q - p) * .2)); lathe(b, F, [(.0036, -.004), (.0044, 0), (.0048, .008), (.0036, .020), (.0008, .032), (0, .033)], 'silkk' if i != 3 else 'dialw', 14)
    k.done('penpot', smooth=40)
def ball(k, M, R=.032):
    b = k.b; rr = random.Random(2); c = M @ Vector((0, 0, R))
    for i in range(26): ax = Vector((rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1))).normalized(); u = ax.orthogonal().normalized(); v = ax.cross(u); o = rr.uniform(-.55, .55) * R; q = math.sqrt(R * R - o * o); sweep(b, [c + ax * o + u * (q * math.cos(t)) + v * (q * math.sin(t)) for t in (j * math.tau / 26 for j in range(27))], .0017, 'twine', 6, 1, False)
    lathe(b, M, [(0, .004), (R * .93, R * .6), (R * .97, R), (R * .93, R * 1.4), (0, R * 1.94)], 'twine', 24); sweep(b, [M @ Vector(p) for p in ((R * .7, -R * .7, .004), (.05, -.05, .0017), (.085, -.035, .0017), (.10, -.065, .0017), (.13, -.06, .0017))], .0016, 'twine', 6, 8); k.done('ball', smooth=60)
def bundle(k, M, n=9, w=.165, d=.105):
    b = k.b; rr = random.Random(7); z = 0
    for i in range(n): t = rr.uniform(.0016, .0042); b.M = M @ T(rr.uniform(-.004, .004), rr.uniform(-.004, .004), z, rr.uniform(-2.5, 2.5)); b.bx(-w / 2, w / 2, -d / 2, d / 2, 0, t, rr.choice(('envw', 'envk', 'envw', 'envb', 'envk'))); z += t + .0003
    b.M = M; b.bx(-w / 2 + .012, -w / 2 + .034, d / 2 - .040, d / 2 - .012, z + .0002, z + .0006, 'inkred'); k.done('bundle', .0006); b = k.b
    for a, c in (((-w / 2 - .003, 0), (w / 2 + .003, 0)), ((0, -d / 2 - .003), (0, d / 2 + .003))): sweep(b, [M @ Vector(p) for p in ((*a, .0), (*a, z), (a[0] * .5, a[1] * .5, z + .0022), (0, 0, z + .003), (c[0] * .5, c[1] * .5, z + .0022), (*c, z), (*c, 0))], .0014, 'twine', 7, 3)
    for s in (-1, 1): sweep(b, [M @ Vector(p) for p in ((0, 0, z + .003), (s * .014, .006, z + .010), (s * .024, .000, z + .007), (s * .012, -.006, z + .005), (0, 0, z + .004))], .0013, 'twine', 7, 6); sweep(b, [M @ Vector(p) for p in ((0, 0, z + .003), (s * .012, -.012, z + .004), (s * .022, -.026, z + .001))], .0013, 'twine', 7, 5)
    k.done('bundle_string', smooth=60)
def blind(k, x0, x1, y, z, R=.036):
    """Split-bamboo blind, rolled up and tied."""
    b = k.b; rr = random.Random(12)
    for i in range(150): a = i * .285; q = R * (1 - i / 210); b.cur_seed = rr.random(); b.tube((x0, y + q * math.cos(a), z + q * math.sin(a)), (x1, y + q * math.cos(a), z + q * math.sin(a)), .0022, 6, 'bamx')
    for x in np.linspace(x0 + .10, x1 - .10, 3): sweep(b, [(x, y + (R + .004) * math.cos(t), z + (R + .004) * math.sin(t)) for t in (j * math.tau / 24 for j in range(25))], .003, 'lacq', 8, 1, False); sweep(b, [(x, y - R - .003, z), (x + .003, y - R - .004, z - .05), (x + .002, y - R - .002, z - .085)], .0014, 'lacq', 7, 6); lathe(b, T(x + .002, y - R - .002, z - .135), [(.0065, 0), (.0060, .03), (.0040, .046), (.0046, .050), (.002, .055), (0, .055)], 'lacq', 14)
    k.done('blind', smooth=50)
def window(k, x, y, z, R, wall):
    """The round paper window in its bamboo hoop. wall: (x0, x1, z0, z1) of clay around it."""
    b = k.b; b.M = Matrix(); n = 96; x0, x1, z0, z1 = wall
    def edge(a): c, s = math.cos(a), math.sin(a); t = min(((x1 - x) / c if c > 0 else (x0 - x) / c) if abs(c) > 1e-9 else 1e9, ((z1 - z) / s if s > 0 else (z0 - z) / s) if abs(s) > 1e-9 else 1e9); return x + c * t, z + s * t
    A = sorted({i * math.tau / n for i in range(n)} | {math.atan2(q - z, p - x) % math.tau for p in (x0, x1) for q in (z0, z1)}); A.append(A[0] + math.tau); ring = [(x + R * math.cos(a), y, z + R * math.sin(a)) for a in A]; b.loft([ring, [(edge(a)[0], y, edge(a)[1]) for a in A]], 'clay', False); b.loft([[(p[0], y + .09, p[2]) for p in ring], ring], 'clay', False); k.done('wall_round', smooth=30)
    b = k.b; ringpole(b, (x, y - .008, z), R - .004, .021); k.done('hoop', smooth=60); b = k.b; b.M = Matrix(); q = R - .012
    for i, u in enumerate(np.linspace(-.70, .70, 6)): h = math.sqrt(max(0, 1 - u * u)) * q; b.cur_seed = i * .17; b.bx(x + u * q - .0036, x + u * q + .0036, y + .022, y + .034, z - h, z + h, 'lamz')
    for i, u in enumerate((-.66, -.22, .22, .66)): h = math.sqrt(max(0, 1 - u * u)) * q; b.cur_seed = i * .21; b.bx(x - h, x + h, y + .026, y + .036, z + u * q - .0036, z + u * q + .0036, 'lamx')
    k.done('lattice', .0008); k.surface(Matrix(), 'shoji', [(x - R - .01, y + .040, z + R + .01), (x + R + .01, y + .040, z + R + .01), (x + R + .01, y + .040, z - R - .01), (x - R - .01, y + .040, z - R - .01)])


def build(k, view):
    tall = view == 'port'; own(); Z = Matrix(); r = random.Random(21); Y = 1.98 if not tall else 1.80; TOP = 3.0
    # the counter: thick laminated top, a pole for its nosing, split poles below
    b = k.b; b.M = Z; b.bx(-2.4, 2.4, -.34 if not tall else -.30, .52, B - .045, B, 'lamx'); k.done('counter', .006, seg=3); b = k.b; pole(b, (-2.4, -.345 if not tall else -.305, B - .022), (2.4, -.345 if not tall else -.305, B - .022), .022, 'bamx', 2, .24); k.done('nosing', smooth=50); b = k.b; b.M = Z; b.quad((-3, -2, 0), (3, -2, 0), (3, Y, 0), (-3, Y, 0), 'lamd'); b.quad((-3, Y, TOP), (3, Y, TOP), (3, -2, TOP), (-3, -2, TOP), 'lamd'); b.quad((-2.6, -2, 0), (-2.6, Y, 0), (-2.6, Y, TOP), (-2.6, -2, TOP), 'clay'); b.quad((2.6, Y, 0), (2.6, -2, 0), (2.6, -2, TOP), (2.6, Y, TOP), 'clay'); k.done('shell')
    if not tall:
        wx, wz, R, rail = .840, 1.375, .470, .855; post0 = .155
        window(k, wx, Y, wz, R, (.0, 2.6, .0, TOP)); b = k.b; b.M = Z; b.quad((-2.6, Y, 0), (.0, Y, 0), (.0, Y, TOP), (-2.6, Y, TOP), 'clay'); k.done('wall')
        b = k.b
        for i in range(62): pole(b, (-1.45 + .062 * i, Y - .004, .0), (-1.45 + .062 * i, Y - .004, rail), .031, 'bamz', 100 + i, .26, n=16)
        k.done('split', smooth=50); b = k.b; pole(b, (-2.6, Y - .050, rail), (2.6, Y - .050, rail), .024, 'susx', 31, .30, 'nodes', bloom=False); pole(b, (-2.6, Y - .045, 1.985), (2.6, Y - .045, 1.985), .024, 'susx', 32, .31, 'nodes', bloom=False)
        for i, x in enumerate((post0, 1.52)): pole(b, (x, Y - .060, 0), (x, Y - .060, TOP), .040, 'susz', 40 + i, .33, 'nodes', bloom=False, n=30)
        k.done('posts', smooth=50); b = k.b; [bind(b, (x, Y - .070, z), .040, .024, 6, .0032) for x in (post0, 1.52) for z in (rail, 1.985)]; k.done('post_cord', smooth=60); blind(k, wx - .46, wx + .46, Y - .10, 1.925)
        # private boxes, with parcels on top of them
        boxes(k, T(-2.30, Y - .012, .90), 15, 5); b = k.b; b.M = Z; b.bx(-2.33, -.02, Y - .20, Y, 1.468, 1.490, 'lamd'); k.done('shelf', .003, seg=3)
        F = T(-1.235, Y - .205, 1.479); [carton(k, T(x, Y - .10, 1.490, a), w, .15, h, 'kraft') for x, a, w, h in ((-1.86, 4, .26, .16), (-1.50, -3, .20, .11), (-.98, 2, .30, .13), (-.52, -4, .22, .17))]; b = k.b
        for x, w, h, a in ((-1.86, .26, .16, 4), (-.98, .30, .13, 2)): M = T(x, Y - .10, 1.490, a); sweep(b, [M @ Vector(p) for p in ((0, -.077, 0), (0, -.077, h + .001), (0, .077, h + .001))], .0018, 'twine', 6, 1); sweep(b, [M @ Vector(p) for p in ((-w / 2 - .002, -.077, h * .5), (w / 2 + .002, -.077, h * .5))], .0018, 'twine', 6, 1)
        k.done('parcel_string'); F = T(-1.185, Y - .225, 1.480); b = k.b; b.M = F; b.bx(-.125, .125, -.006, .008, -.036, .036, 'lamx'); k.done('sign', .002, seg=3); label(k.b, F, '私書箱', 0, .0, .046, -.0068, 'silkk', bold=.014, track=.32); k.done('sign_text')
        M = T(-.805, 1.10, 1.588, 25); lantern(k, M, .095, .235); k.lamp(tuple(M.translation), (0, 0, 0), 6.65, WARM, .10, kind='POINT', glossy=False)
        # letter and machine
        slope(k, T(-.104, -.014, 1.0386, 0, -33), .30, .225); b = k.b; [pole(b, (-.104 + s * .12, -.030, B + .0088), (-.104 + s * .12, .175, B + .0088), .0088, 'bamx', 60 + s, .07) for s in (-1, 1)]; [pole(b, (-.104 + s * .12, .170, B + .010), (-.104 + s * .12, .096, 1.190), .006, 'bamz', 63 + s, .05) for s in (-1, 1)]; k.done('slope_legs', smooth=50)
        w = .490; F = T(-.206, .585, 1.314 - .175); W, Hh = machine(k, F, w, w * .4, .175, .030, .28); b = k.b; b.M = Z; b.bx(-.53, .12, .565, .92, .80, F.translation.z - .004, 'lamx'); k.done('desk', .004)
        [bundle(k, F @ T(-.12, .15, Hh, 6), 6, .15, .10)]
        # the counter's things: x at a distance d from the viewer, by share of the picture
        at = lambda s, d, a=0, z=0: T(s * .645 * d, d - .62, B + z, a); b = k.b; b.M = at(.300, .690, -9); b.bx(-.050, .050, -.066, .066, 0, .0006, 'paperw'); b.nquad((-.050, -.066, .0008), (.050, -.066, .0008), (.050, .066, .0008), (-.050, .066, .0008), 'stamps'); k.done('stamps')
        pad(k, at(.475, .72, 8)); datestamp(k, at(.44, .80, 20)); penpot(k, at(.215, .92)); scale(k, at(.62, .90, -10)); ball(k, at(.335, 1.0)); bundle(k, at(.80, .74, 24)); cup(k, at(-.775, .90)); bundle(k, at(-1.0, 1.0, -14), 7); potted(k, at(1.0, 1.13), .62)
        # light: a warm pool over the counter, a little fill, the lantern; the window brings its own
        k.lamp((-1.30, 1.15, 1.30), (-1.25, Y, 1.15), 2.6, (1, .80, .54), .5, .5, glossy=True); k.lamp((-.12, -.12, 2.05), (-.12, .06, 1.10), 6.92, (1, .84, .64), .50, .34, glossy=False); k.lamp((.55, .05, 1.95), (.42, .22, B), 4.52, (1, .78, .54), .30, glossy=True); k.lamp((-.2, .25, 1.98), (-.2, .62, 1.35), 1.99, (1, .79, .56), .5, .10, glossy=False); k.lamp((.9, .7, 2.5), (.8, Y, 1.4), 5.99, (1, .76, .51), .5, glossy=False); k.lamp((-1.4, .9, 2.3), (-1.3, Y, 1.2), 7.31, (1, .77, .52), .4, glossy=True); k.lamp((0, -1.5, 1.9), (0, .5, 1.1), 3.99, (1, .86, .68), 1.2, .8, glossy=False)
    else:
        wx, wz, R = .115, 2.265, .335
        window(k, wx, Y, wz, R, (-2.6, 2.6, .0, TOP)); b = k.b; pole(b, (-2.6, Y - .050, 1.885), (2.6, Y - .050, 1.885), .024, 'susx', 31, .30, 'nodes', bloom=False); pole(b, (-2.6, Y - .045, 2.655), (2.6, Y - .045, 2.655), .022, 'susx', 32, .31, 'nodes', bloom=False)
        for i, x in enumerate((-.375, .560)): pole(b, (x, Y - .060, 0), (x, Y - .060, TOP), .034, 'susz', 40 + i, .30, 'nodes', bloom=False, n=30)
        k.done('posts', smooth=50); b = k.b; [bind(b, (x, Y - .070, z), .034, .024, 6, .0030) for x in (-.375, .560) for z in (1.885, 2.655)]; k.done('post_cord', smooth=60); boxes(k, T(-1.2, Y - .012, 1.29), 16, 5)
        M = T(-.205, .78, 1.845); lantern(k, M, .078, .205); k.lamp(tuple(M.translation), (0, 0, 0), 4.22, WARM, .08, kind='POINT', glossy=False)
        w = .2835; F = T(0, 0, B + .002); W, Hh = machine(k, F, w, w * .75, .0735, .0205, .24, .028, top=False); slope(k, T(0, .012, B + Hh + .024, 0, -28), .295, .2213); b = k.b; b.M = F; b.bx(-W, W, .012, .24, Hh - .004, Hh + .004, 'lamx'); b.loft([[(x, y, z) for x in (-W + .004, W - .004)] for y, z in ((.030, Hh + .003), (.135, Hh + .205), (.20, Hh + .205), (.236, Hh + .003))], 'lamx', False); k.done('wedge', .001)
        b = k.b; b.M = F; b.bx(-.085, .085, -.004, .001, .024, .052, 'brass2'); b.bx(-.075, .075, -.0045, -.003, .033, .043, 'black'); k.done('slot', .001); knob(k.b, F, .125, .038, .010, .012, 30, 0, 'lacq', 'brass2'); knob(k.b, F, -.125, .038, .010, .012, -50, 0, 'lacq', 'brass2'); k.done('knobs')
        pad(k, T(.085, -.075, B, -7)); cup(k, T(-.098, -.085, B))
        k.lamp((0, -.15, 2.15), (0, .05, 1.35), 7.31, (1, .84, .64), .40, .34, glossy=False); k.lamp((.1, .9, 2.75), (.1, Y, 2.2), 5.62, (1, .76, .51), .5, glossy=False); k.lamp((0, -1.4, 1.7), (0, 0, 1.15), 4.50, (1, .86, .68), 1.0, .8, glossy=False); k.lamp((0, -1.0, 1.02), (0, 0, 1.12), 2.6, (1, .84, .62), .7, .30, glossy=False)
