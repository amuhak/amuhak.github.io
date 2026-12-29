"""LockIn: a classroom after hours. Every tube is on, the windows are black, the chairs are up. The board and the shelf are paper surfaces, so nothing may stand in front of them;
the left tube over the board is the `live` light: src/shops/school/tube.js makes it flicker. The board hangs on the wall y = 0; the viewer stands at y = -D."""
from kit import *; from rooms.parts import *
WHITE = (.90, 1, .95)
def own():
    M = C.MT; picture('timetable', f'{ROOT}/scene/art/timetable.png', .7, k=.9); picture('outside', f'{ROOT}/.work/outside.png', emit=.13); M['chalk'] = pbr('chalk', (.96, .95, .93), .72, .25); plastic('chalkw', (.78, .78, .75), .9); plastic('chalky', (.72, .55, .12), .9); plastic('chalkp', (.68, .28, .30), .9)
    timber('deskw', (.40, .255, .125), (.27, .155, .068), .30, coat=.5); timber('plyw', (.36, .22, .105), (.25, .14, .06), .38, coat=.35); timber('stage', (.25, .145, .070), (.15, .080, .036), .34, coat=.4); paint('tubeg', (.21, .23, .23), .32, grain=.05, dirt=.2); paint('cabinet', (.29, .315, .30), .40, grain=.08, dirt=.16); metal('sash', (.52, .53, .54), .38, 'z')
    plastic('ceil', (.50, .51, .48), .9); plastic('terra', (.33, .115, .050), .75, dirt=.6); plastic('soil', (.035, .024, .016), .95, grain=.8); plastic('dry', (.24, .155, .050), .75); plastic('leaf', (.085, .15, .035), .55); plastic('felt', (.05, .06, .14), .95, grain=.6); plastic('clockw', (.62, .62, .58), .4); glow('tube', WHITE, 9); m, g = C.material('tubel'); g.out(g.n('BsdfPrincipled', {'Base Color': (.62, .64, .62), 'Roughness': .3, 'Emission Color': (*WHITE, 1), 'Emission Strength': 9}).outputs[0]); M['tubel'] = m      # pale glass when it is out
    # wall: gloss green below, off-white above, a dark line between
    m, g = C.material('wallp'); p = g.pos(); z = g.xyz(p)[2]; n = g.noise(p, 1.6, 6, .65); f = g.noise(p, 90, 4, .6); lo = g.m('LESS_THAN', z, .86); ln = g.m('MULTIPLY', g.m('GREATER_THAN', z, .86), g.m('LESS_THAN', z, .885)); c = g.mix(lo, (.50, .50, .445), (.165, .245, .205)); c = g.mix(ln, c, (.06, .10, .085)); sc = g.m('MULTIPLY', lo, g.rng(g.noise(g.vm('MULTIPLY', p, (5, 5, 40)), 1.0, 4, .7), .60, .72, 0, .5)); c = g.mix(sc, c, (.10, .12, .11))
    g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', c, scale=g.rng(n, .3, .7, 1.05, .82)), 'Roughness': g.mix(lo, (.65,) * 3, (.30,) * 3), 'Normal': bump(g, f, .22, .0012)}).outputs[0]); M['wallp'] = m
    # linoleum tiles, waxed, scuffed by chair legs
    m, g = C.material('lino'); p = g.pos(); x, y, _ = g.xyz(p); s = .303; q = g.comb(g.m('FLOOR', g.m('DIVIDE', x, s)), g.m('FLOOR', g.m('DIVIDE', y, s)), 1); r = g.white(q)[0]; j = g.m('MAXIMUM', g.m('LESS_THAN', g.m('FRACT', g.m('DIVIDE', x, s)), .006), g.m('LESS_THAN', g.m('FRACT', g.m('DIVIDE', y, s)), .006)); sp = g.rng(g.noise(p, 130, 3, .7), .56, .64); n = g.noise(p, 1.4, 6, .65); k = g.rng(g.noise(g.vm('MULTIPLY', p, (30, 3, 1)), 1.0, 5, .7), .63, .68)
    c = g.mix(r, (.215, .235, .215), (.255, .270, .245)); c = g.mix(g.m('MULTIPLY', sp, .5), c, (.12, .14, .125)); c = g.mix(g.m('MULTIPLY', k, .6), c, (.05, .05, .05)); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(j, c, (.05, .055, .05)), 'Roughness': g.m('ADD', g.rng(n, .3, .7, .10, .30), g.m('MULTIPLY', k, .2)), 'Coat Weight': .3, 'Normal': bump(g, g.noise(p, 9, 3, .5), .05, .002)}).outputs[0]); M['lino'] = m
    # black glass with rain on it: seen from the side it mirrors the room
    m, g = C.material('nightpane'); p = g.pos(); v = g.n('TexVoronoi', {'Vector': g.vm('MULTIPLY', p, (1, 1, .8)), 'Scale': 52, 'Randomness': 1.0}); d = g.m('GREATER_THAN', g.xyz(v.outputs['Color'])[0], .42); q = g.m('MULTIPLY', d, g.rng(v.outputs['Distance'], .34, .05)); w = g.noise(g.vm('MULTIPLY', p, (24, 24, 1.6)), 1.0, 3, .6); q = g.m('ADD', q, g.rng(w, .58, .70, 0, .7)); no = bump(g, q, .7, .004); fr = g.n('LayerWeight', {'Blend': .30}).outputs['Fresnel']
    g.out(g.n('MixShader', {0: g.m('ADD', .05, g.m('MULTIPLY', fr, .55)), 1: g.n('MixShader', {0: g.rng(q, .02, .08), 1: g.n('BsdfTransparent', {'Color': (.80, .86, .88)}).outputs[0], 2: g.n('BsdfRefraction', {'IOR': 1.33, 'Roughness': .02, 'Normal': no}).outputs[0]}).outputs[0], 2: g.n('BsdfGlossy', {'Color': (.8, .84, .86), 'Roughness': .015}).outputs[0]}).outputs[0]); M['nightpane'] = m
    # cream curtain cloth, lit through a little
    m, g = C.material('curtain'); p = g.pos(); n = g.noise(p, 3, 5, .6); f = g.noise(p, 700, 2, .5); c = g.vm('SCALE', (.52, .47, .35), scale=g.rng(n, .3, .7, 1.05, .82)); g.out(g.n('MixShader', {0: .22, 1: g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': .9, 'Normal': bump(g, f, .3, .0006)}).outputs[0], 2: g.n('BsdfTranslucent', {'Color': c}).outputs[0]}).outputs[0]); M['curtain'] = m


def desk(k, M, seed=0):
    """A pupil's desk: foot at z = 0, .70 high, its open side towards the viewer."""
    b = k.b; b.M = M; b.cur_seed = seed * .37 % 1; b.bx(-.325, .325, -.225, .225, .680, .700, 'deskw'); k.done('desk_top', .005, seg=3); b = k.b; b.M = M; b.bx(-.28, .28, -.20, .19, .560, .566, 'tubeg'); b.bx(-.28, -.274, -.20, .19, .566, .68, 'tubeg'); b.bx(.274, .28, -.20, .19, .566, .68, 'tubeg'); b.bx(-.28, .28, .184, .19, .566, .68, 'tubeg'); b.M = Matrix()
    P = lambda *q: M @ Vector(q)
    for x in (-.30, .30): sweep(b, [P(x, -.19, .678), P(x, -.19, .40), P(x, -.19, .012)], .0125, 'tubeg', 14, 1); sweep(b, [P(x, .19, .678), P(x, .19, .40), P(x, .19, .012)], .0125, 'tubeg', 14, 1); b.tube(P(x, -.19, .10), P(x, .19, .10), .010, 12, 'tubeg'); [lathe(b, M @ T(x, y, 0), [(0, 0), (.016, 0), (.017, .022), (.013, .026)], 'rubber2', 16) for y in (-.19, .19)]
    b.tube(P(-.30, .19, .10), P(.30, .19, .10), .010, 12, 'tubeg'); sweep(b, [P(.332, -.05, .63), P(.345, -.05, .60), P(.350, -.05, .575), P(.362, -.05, .590)], .003, 'steel', 8, 6); k.done('desk_frame', smooth=40)
def chair(k, M, seed=0):
    """Its back towards the viewer (-y). Seat top at z = .435."""
    b = k.b; b.cur_seed = seed * .53 % 1
    def shell(w, h, F, bend):
        n = 10; f = lambda u: bend * (2 * u - 1) ** 2; o = [[], []]
        for s, t in ((0, 0.0), (1, .010)): o[s] = [[F @ Vector(((u / n - .5) * w, (v / 3 - .5) * h, f(u / n) + t)) for u in range(n + 1)] for v in range(4)]
        K = b.M; b.M = Matrix(); b.loft(o[1], 'plyw', False); b.loft([r[::-1] for r in o[0]], 'plyw', False); b.loft([o[0][0], o[1][0]], 'plyw', False); b.loft([o[1][3], o[0][3]], 'plyw', False); b.loft([[r[0] for r in o[1]], [r[0] for r in o[0]]], 'plyw', False); b.loft([[r[-1] for r in o[0]], [r[-1] for r in o[1]]], 'plyw', False); b.M = K
    shell(.38, .36, M @ T(0, .01, .425), .008); shell(.38, .17, M @ T(0, -.195, .70) @ Matrix.Rotation(math.radians(97), 4, 'X'), -.022); b.M = Matrix(); P = lambda *q: M @ Vector(q)
    for x in (-.165, .165): sweep(b, [P(x, -.215, .77), P(x, -.190, .60), P(x, -.160, .418), P(x, .0, .414), P(x, .150, .412), P(x, .168, .36), P(x, .180, .012)], .0105, 'tubeg', 12, 6); sweep(b, [P(x, -.130, .412), P(x, -.165, .2), P(x, -.195, .012)], .0105, 'tubeg', 12, 1); [lathe(b, M @ T(x, y, 0), [(0, 0), (.014, 0), (.015, .02), (.011, .024)], 'rubber2', 14) for y in (.180, -.195)]
    b.tube(P(-.165, -.180, .12), P(.165, -.180, .12), .008, 10, 'tubeg'); k.done('chair', smooth=40)
def curtain(k, x, y, z0, z1, w=.30, seed=0):
    """A curtain gathered to one side and tied, hanging along the wall x (folds run in y)."""
    r = random.Random(seed); n, R, b = 90, [], k.b; ph = [r.uniform(0, 6) for _ in range(3)]
    for j in range(97):
        t = j / 96; z = z0 + (z1 - z0) * t; pinch = 1 - .52 * math.exp(-((t - .40) / .10) ** 2); R.append([(x + .035 + (.030 * math.sin(i * .62 + ph[0]) + .012 * math.sin(i * 1.37 + ph[1] + t * 1.5)) * (.6 + .4 * pinch), y + (i / n - .5) * w * pinch + .006 * math.sin(i * .3 + t * 4 + ph[2]), z) for i in range(n + 1)])
    b.M = Matrix(); b.loft(R, 'curtain', False); k.done('curtain', smooth=70); b = k.b; b.M = Matrix(); z = z0 + (z1 - z0) * .40; n = 40; b.loft([[(x + .035 + (.046 + e) * math.cos(t) * (1 + .05 * math.sin(7 * t)), y + (w * .245 + e) * math.sin(t), z + dz - .012 * math.cos(t)) for t in (i * math.tau / n for i in range(n))] for dz, e in ((-.016, -.004), (-.012, .001), (0, .0025), (.012, .001), (.016, -.004))], 'curtain', True); k.done('tie', smooth=70)
def plant(k, M):
    """Nobody has watered it since the summer."""
    b = k.b; lathe(b, M, [(0, 0), (.078, 0), (.088, .012), (.084, .013), (.074, .005), (0, .005)], 'terra', 40); lathe(b, M @ T(0, 0, .006), [(0, 0), (.046, 0), (.062, .092), (.069, .092), (.070, .116), (.063, .117), (.058, .098), (0, .096)], lambda i, j: 'soil' if i > 5 else 'terra', 44); r = random.Random(11); b.M = Matrix()
    for i in range(9):
        a = i * 2.4 + r.uniform(-.3, .3); L = r.uniform(.10, .21); o = r.uniform(.05, .13); q = lambda s, h: M @ Vector((math.cos(a) * s, math.sin(a) * s, .10 + h)); P = [q(.010, 0), q(.022, L * .6), q(o * .7, L), q(o * 1.15, L * .72), q(o * 1.32, L * .30)]; dead = i % 3 != 0; sweep(b, P, lambda t: .0026 - .0014 * t, 'dry' if dead else 'leaf', 7, 6); C_ = curve(P, 8)
        for t in (.45, .62, .78, .92, 1.0):
            c = C_[int(t * (len(C_) - 1))]; s = r.uniform(.026, .046) * (.75 if dead else 1); d = Vector((math.cos(a + r.uniform(-1.3, 1.3)), math.sin(a + r.uniform(-1.3, 1.3)), r.uniform(-1.5, -.5))).normalized(); w = d.cross(Vector((0, 0, 1))).normalized() * s * .30; up = w.cross(d).normalized() * s * (.22 if dead else .08); m = 'dry' if dead or r.random() < .3 else 'leaf'
            A = [c, c + d * s * .5 + w + up, c + d * s * 1.15, c + d * s * .5 - w + up, c + d * s * .55]; [b.face(b.verts([A[x] for x in f]), m) for f in ((0, 1, 4), (1, 2, 4), (4, 2, 3), (0, 4, 3))]
    for i in range(4): a, s = r.uniform(0, 6), r.uniform(.09, .16); c = M @ Vector((math.cos(a) * s * .6, math.sin(a) * s, .002)); d = Vector((math.cos(a * 3), math.sin(a * 3), 0)) * .017; w = Vector((-d.y, d.x, 0)) * .35; h = Vector((0, 0, .006)); b.face(b.verts([c - d, c + w + h, c + d + h * .5, c - w + h]), 'dry')
    k.done('plant', smooth=50)
def fixture(k, x, y, z, L=1.24, live=False, tilt=0, D=4.6):
    """A bare twin-tube batten under the ceiling, running along x. live: the front tube is the one that flickers."""
    F = T(x, y, z, 0, tilt); b = k.b; b.M = F; b.bx(-L / 2 - .03, L / 2 + .03, -.055, .055, -.005, .035, 'cabinet'); b.loft([[(s * (L / 2 + .03), q, h) for q, h in ((-.055, -.005), (-.020, -.030), (.020, -.030), (.055, -.005))] for s in (-1, 1)], 'whitep', False); [b.bx(s * (L / 2 + .012) - .014, s * (L / 2 + .012) + .014, q - .012, q + .012, -.066, -.015, 'whitep') for s in (-1, 1) for q in (-.048, .048)]; k.done('batten', .002)
    b = k.b; b.M = F; [b.tube((-L / 2, q, -.050), (L / 2, q, -.050), .0135, 16, 'tube') for q in ((.048,) if live else (-.048, .048))]; k.done('tubes', smooth=60)
    if live:
        b = k.b; b.M = F; b.tube((-L / 2, -.048, -.050), (L / 2, -.048, -.050), .0135, 16, 'tubel'); k.done('Live_tube', smooth=60, group='live'); t = (z - .05 - 1.45) / (D + y - .048); c, h = -.050 - .015 * t, .0142 * math.hypot(1, t); SURF[f'{k.room}.tube'] = [list(F @ Vector(p)) for p in ((-L / 2, -.063, c + h), (L / 2, -.063, c + h), (L / 2, -.063, c - h), (-L / 2, -.063, c - h))]
def lectern(k, M):
    b = k.b; b.M = M; b.bx(-.42, .42, -.25, .25, .06, .90, 'cabinet'); b.bx(-.40, .40, -.23, .23, 0, .06, 'black'); k.done('lectern', .006, seg=3); b = k.b; b.M = M; b.bx(-.46, .46, -.29, .29, .90, .93, 'deskw'); k.done('lectern_top', .006, seg=3); b = k.b; b.M = M; [b.bx(x0, x1, -.254, -.249, .10, .86, 'tubeg') for x0, x1 in ((-.40, -.005), (.005, .40))]; [b.bx(x - .008, x + .008, -.264, -.254, .46, .56, 'alu') for x in (-.035, .035)]; b.M = M @ T(-.18, -.05, .93, 8); b.bx(-.11, .11, -.15, .15, 0, .014, 'navy'); b.bx(-.105, .108, -.146, .146, .003, .011, 'paperw'); b.bx(-.05, .05, .03, .09, .0141, .0146, 'paperw'); k.done('register', .001)
def clock(k, F, h=9, m=47):
    b = k.b; Q = F @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, Q, [(0, 0), (.150, 0), (.156, .006), (.156, .034), (.148, .040), (.142, .036), (.142, .012), (0, .012)], lambda i, j: 'clockw' if i > 5 else 'tubeg', 60); b.M = F
    for i in range(60): a = i * math.tau / 60; r0 = .118 if i % 5 == 0 else .128; w = .0022 if i % 5 == 0 else .0008; u = Vector((math.sin(a), 0, math.cos(a))); v = Vector((math.cos(a), 0, -math.sin(a))) * w; y = Vector((0, -.0125, 0)); p, q = u * r0, u * .135; b.nquad(*[tuple(t + y) for t in (p - v, p + v, q + v, q - v)], 'silkk')
    for n in range(1, 13): a = n * math.tau / 12; label(b, F, str(n), .100 * math.sin(a), .100 * math.cos(a), .024, -.0126, 'silkk', bold=.012)
    b.M = F
    for a, L, w, y in (((h + m / 60) * math.tau / 12, .072, .0042, -.016), (m * math.tau / 60, .112, .0028, -.018), (22 * math.tau / 60, .118, .0009, -.020)): u = Vector((math.sin(a), 0, math.cos(a))); v = Vector((math.cos(a), 0, -math.sin(a))) * w; o = Vector((0, y, 0)); b.nquad(*[tuple(t + o) for t in (u * -.022 - v, u * -.022 + v, u * L + v * .6, u * L - v * .6)], 'silkk' if w > .001 else 'inkred')
    lathe(b, Q, [(0, .015), (.006, .015), (.006, .022), (0, .022)], 'silkk', 20); k.done('clock', smooth=40)


def build(k, view):
    tall = view == 'port'; own(); plastic('inkred', (.50, .02, .015), .5); Z = Matrix(); D = 3.2 if tall else 4.6; X = -1.29 if not tall else -1.75; CZ = 2.85; r = random.Random(4)
    if tall: x0, x1, z1, z0 = -.753, .753, 2.634, .940
    else: x0, x1, z1, z0 = -1.012, 2.208, 2.522, .912
    # shell
    b = k.b; b.M = Z; b.quad((X, -9, 0), (6, -9, 0), (6, 0, 0), (X, 0, 0), 'lino'); b.quad((X, 0, 0), (6, 0, 0), (6, 0, CZ), (X, 0, CZ), 'wallp'); b.quad((X, 0, CZ), (6, 0, CZ), (6, -9, CZ), (X, -9, CZ), 'ceil'); b.quad((6, 0, 0), (6, -9, 0), (6, -9, CZ), (6, 0, CZ), 'wallp'); b.quad((6, -9, 0), (X, -9, 0), (X, -9, CZ), (6, -9, CZ), 'wallp')
    [b.bx(X, 6, y - .003, y + .003, CZ - .004, CZ, 'tubeg') for y in np.arange(-8.7, 0, .606)]; [b.bx(x - .003, x + .003, -9, 0, CZ - .004, CZ, 'tubeg') for x in np.arange(X + .3, 6, .606)]; b.bx(X, 6, -.014, 0, 0, .09, 'bake'); k.done('shell')
    P = .5 if tall else 1.0; b = k.b; b.M = Z
    for i in range(int(P / .125 + .5)): b.cur_seed = i * .31; b.bx(X + .25, 3.4, -.125 * (i + 1) + .001, -.125 * i, .150, .180, 'stage')
    b.bx(X + .27, 3.38, -P + .012, 0, 0, .150, 'stage'); b.bx(X + .245, 3.405, -P - .006, -P + .012, .146, .184, 'alu'); k.done('stage', .002)
    # the board, its frame and tray
    b = k.b; b.M = Z; q = .040
    for a, c, e, f in ((x0 - q, x1 + q, z1, z1 + q), (x0 - q, x1 + q, z0 - q, z0), (x0 - q, x0, z0, z1), (x1, x1 + q, z0, z1)): b.bx(a, c, -.050, 0, e, f, 'sash')
    k.done('board_frame', .004, seg=3); k.surface(Z, 'blackboard', [(x0, -.030, z1), (x1, -.030, z1), (x1, -.030, z0), (x0, -.030, z0)], 'chalk'); b = k.b; b.M = Z; tz = z0 - q - .012; b.bx(x0 - q, x1 + q, -.125, -.040, tz - .008, tz, 'sash'); b.bx(x0 - q, x1 + q, -.130, -.124, tz - .008, tz + .010, 'sash'); k.done('tray', .002)
    b = k.b; b.M = Z
    for i in range(9): x = r.uniform(x0 + .3, x1 - .3); a = r.uniform(-.5, .5); L = r.uniform(.025, .075); b.tube((x, -.09, tz + .0055), (x + L * math.cos(a), -.09 + L * math.sin(a) * .5, tz + .0055), .0055, 14, ('chalkw', 'chalkw', 'chalky', 'chalkp')[i % 4])
    k.done('chalks', smooth=50); b = k.b
    for x in ((x0 + .16, x1 - .30) if tall else (x0 + .22, x1 - .55, x1 - .22)): b.M = T(x, -.083, tz, r.uniform(-8, 8)); b.bx(-.07, .07, -.026, .026, 0, .018, 'felt'); b.bx(-.072, .072, -.028, .028, .018, .034, 'plyw')
    k.done('erasers', .004)
    # over it: a loudspeaker and the class motto
    sx = (x0 + x1) / 2 + (.0 if tall else .25)
    if not tall:
        b = k.b; b.M = Z; b.bx(sx - .17, sx + .17, -.12, 0, 2.590, 2.780, 'plyw'); k.done('speaker', .006, seg=3); b = k.b; b.M = Z; b.bx(sx - .145, sx + .145, -.122, -.118, 2.612, 2.758, 'felt'); [b.bx(sx - .145, sx + .145, -.126, -.121, 2.618 + .0135 * i, 2.622 + .0135 * i, 'plyw') for i in range(11)]; k.done('grille')
        F = T(sx - 1.05, -.012, 2.685); b = k.b; b.M = F; b.bx(-.56, .56, -.006, .012, -.092, .092, 'plyw'); b.bx(-.535, .535, -.008, -.005, -.075, .075, 'paperw'); k.done('motto', .003); label(k.b, F, '継続は力なり', 0, 0, .105, -.0086, 'silkk', bold=.016, track=.45); k.done('motto_text')
        clock(k, T(2.58, 0, 2.28)); F = T(2.56, -.004, 1.62, 0); b = k.b; b.M = F; b.nquad((-.19, 0, -.26), (.19, 0, -.26), (.19, 0, .26), (-.19, 0, .26), 'timetable'); [b.bx(x - .02, x + .02, -.001, -.0004, z - .012, z + .012, 'yellowp') for x in (-.18, .18) for z in (-.25, .25)]; k.done('timetable')
        F = T(3.02, -.004, 1.75, 0); b = k.b; b.M = F; b.bx(-.10, .10, 0, .002, -.38, .38, 'paperw'); label(b, F, '校内禁煙', 0, .0, .120, -.0008, 'inkred', bold=.014, vertical=True); k.done('notice'); lectern(k, T(2.52, -.62, .18, -6))
    # the shelf of notebooks: a steel case standing before the platform
    if tall: d, w, cx = 2.6, 1.196, 0; zt = .917
    else: d, w, cx = 3.1, 1.21, .295; zt = .9385
    h = w / 4; y = d - D; zb = zt - h; b = k.b; b.M = T(cx, y, 0); W = w / 2
    for a, c, e, f in ((-W - .022, -W, 0, zt + .030), (W, W + .022, 0, zt + .030), (-W, W, zt + .006, zt + .030), (-W, W, zb - .024, zb), (-W, W, .05, .075)): b.bx(a, c, -.012, .28, e, f, 'cabinet')
    b.bx(-W, W, .27, .28, .05, zt, 'enamel2'); k.done('case', .003, seg=2); k.surface(T(cx, y, 0), 'spines', [(-W, .006, zt), (W, .006, zt), (W, .006, zb), (-W, .006, zb)], 'chalk')
    b = k.b; b.M = T(cx, y, 0); x = -W + .01      # binders and lost property on the shelf below
    while x < W * .52: t, hh = r.choice((.028, .036, .05)), r.uniform(.24, .31); b.bx(x, x + t - .002, .02 + r.uniform(0, .02), .24, .0755, .0755 + hh, r.choice(('navy', 'cabinet', 'oxide', 'teal', 'cream', 'enamel2'))); b.bx(x + t * .18, x + t * .80, .0185, .0205, .20, .29, 'paperw') if t > .03 else None; x += t
    k.done('binders', .002); carton(k, T(cx + W * .77, y + .03, .0755), .24, .2, .17, 'kraft', '落とし物'); k.done('lost', .002)
    b = k.b; b.M = T(cx - W * .55, y + .13, zt + .030, 6); [b.bx(-.105 + r.uniform(-.004, .004), .105 + r.uniform(-.004, .004), -.074, .074, .004 * i, .0036 + .004 * i, 'paperw') for i in range(5)]; b.M = T(cx + W * .42, y + .12, zt + .030, -12); b.bx(-.062, .062, -.036, .036, 0, .024, 'bluep'); b.bx(-.054, .054, -.029, .029, .024, .0245, 'paperw'); k.done('on_case', .001)
    # tubes
    if tall: L = [(-.70, -.55, 1), (.70, -.55, 0), (-.70, -1.9, 0), (.70, -1.9, 0)]
    else: L = [(-.30, -.48, 1), (1.42, -.48, 0), (3.1, -.48, 0)] + [(x, y, 0) for y in (-1.75, -3.05, -4.35, -5.6) for x in (-.30, 1.42, 3.1)]
    for x, y, l in L:
        fixture(k, x, y, CZ - .036, live=bool(l), D=D); k.lamp((x, y - .02, CZ - .12), (x, y - .02, 0), 11 if l else 9.5, WHITE, 1.2, .10, glossy=False)
        if l: k.lamp((x, y - .06, CZ - .12), (x, y - .10, 0), 15, WHITE, 1.2, .10, glossy=False, group='live')
    k.lamp(((x0 + x1) / 2, -1.2, CZ - .10), ((x0 + x1) / 2, 0, (z0 + z1) / 2 - (.7 if tall else .3)), 18 if tall else 11, WHITE, x1 - x0, .15, glossy=False)
    # the window side
    if not tall:
        s0, s1 = .90, 2.42; b = k.b; b.M = Z; b.quad((X, -9, 0), (X, 0, 0), (X, 0, s0), (X, -9, s0), 'wallp'); b.quad((X, -9, s1), (X, 0, s1), (X, 0, CZ), (X, -9, CZ), 'wallp'); PI = [(-.34, 0), (-2.62, -2.36), (-4.90, -4.64)]; [b.bx(X - .12, X + .02, a, c, s0, s1, 'wallp') for a, c in PI]; b.bx(X - .12, X + .17, -9, 0, s0 - .035, s0, 'whitep'); k.done('window_wall', .003)
        b = k.b; b.M = Z
        for a, c in ((-2.36, -.34), (-4.64, -2.62), (-6.9, -4.90)):
            m = (a + c) / 2; [b.bx(X - .075, X - .035, y_ - .018, y_ + .018, s0, s1, 'sash') for y_ in (a + .018, m - .018, m + .018, c - .018)]; [b.bx(X - .080, X - .030, a, c, z - .02, z + .02, 'sash') for z in (s0 + .02, s1 - .02)]; b.bx(X - .075, X - .035, a, c, 1.985, 2.015, 'sash'); b.bx(X - .034, X - .022, m - .01, m + .014, 1.44, 1.52, 'chrome2')
        k.done('sashes', .002); b = k.b; b.M = Z; b.nquad((X - .055, -6.9, s0), (X - .055, -.34, s0), (X - .055, -.34, s1), (X - .055, -6.9, s1), 'nightpane'); b.nquad((-6.2, 1, -4), (-6.2, 18, -4), (-6.2, 18, 10.4), (-6.2, 1, 10.4), 'outside'); b.face(b.verts(((-6.2, -16, -4), (-6.2, 1, -4), (-6.2, 1, 10.4), (-6.2, -16, 10.4))), 'outside', [(1, 0), (0, 0), (0, 1), (1, 1)]);  b.tube((X + .06, -9, 2.52), (X + .06, 0, 2.52), .011, 12, 'alu'); k.done('glass', smooth=60)
        for i, y_ in enumerate((-.40, -2.30, -2.72)): curtain(k, X + .02, y_, .80, 2.51, .30, i)
        plant(k, T(X + .085, -1.50, s0, 40)); b = k.b; b.M = Z
        for i in range(15): b.bx(X + .02, X + .10, -2.2 + .10 * i, -2.13 + .10 * i, .14, .74, 'cream')      # radiator
        b.tube((X + .06, -2.3, .18), (X + .06, -.6, .18), .012, 10, 'cream'); b.tube((X + .06, -2.3, .70), (X + .06, -.6, .70), .012, 10, 'cream'); k.done('radiator', .008, seg=3)
        # desks: d is how far from the viewer; the near ones have their chairs up
        for i, (x, d, up) in enumerate(((-.86, 1.80, 1), (-.84, 2.62, 0), (-.86, 3.42, 0), (1.14, 1.80, 1), (1.53, 2.55, 1), (2.02, 1.80, 1), (2.40, 2.55, 1), (-1.0, .9, 1))):
            M = T(x + r.uniform(-.015, .015), d - D, 0, r.uniform(-2.5, 2.5)); desk(k, M, i)
            if up: chair(k, M @ T(r.uniform(-.03, .03), .02, 1.135) @ Matrix.Rotation(math.pi, 4, 'X'), i)
            else: chair(k, M @ T(.0, -.24 if d < 3 else -.30, 0, 0 if d < 3 else 16), i)
    else:
        b = k.b; b.M = Z; b.quad((X, -9, 0), (X, 0, 0), (X, 0, CZ), (X, -9, CZ), 'wallp'); k.done('side')
