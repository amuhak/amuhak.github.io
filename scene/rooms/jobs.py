"""jobs.amuhak.com and Apply Agent: a small job office after closing. The cork board hangs on the far wall under a brass lamp; the amber terminal stands on the counter.
Wide: terminal to the right of the board. Tall: terminal under it. Nothing may stand in front of the board: its paper is multiplied by the page's own picture."""
from kit import *; from rooms.parts import *
def own():
    M = C.MT; A = f'{ROOT}/scene/art'; picture('form', f'{A}/form.png', .75, k=.86); picture('outside', f'{ROOT}/.work/outside.png', emit=.36)
    timber('oak', (.27, .135, .058), (.135, .058, .023), .34, coat=.45); timber('oakz', (.22, .108, .046), (.115, .050, .020), .42, 'z', coat=.25); plastic('beige', (.40, .345, .235), .42, grain=.25, dirt=.42); plastic('beiged', (.21, .175, .115), .45, grain=.25); plastic('keyl', (.52, .47, .36), .40); plastic('keyd', (.20, .175, .13), .42)
    plastic('tea', (.17, .20, .035), .05); plastic('glaze', (.075, .13, .115), .16, coat=.6); plastic('inkpad', (.40, .012, .012), .85, grain=.5); plastic('manila', (.50, .345, .165), .80); plastic('manilb', (.36, .40, .33), .80); plastic('manilr', (.44, .16, .10), .80); plastic('tatami', (.03, .10, .075), .6, grain=.3)
    plastic('pencilr', (.45, .03, .02), .3, coat=.4); plastic('pencilg', (.03, .16, .09), .3, coat=.4); plastic('blind', (.44, .40, .31), .5); glow('bulbw', (1, .68, .36), 14); glow('amber', (1, .42, .06), 5)
    # plaster, a little uneven, darker towards the wainscot
    m, g = C.material('plaster'); p = g.pos(); n = g.noise(p, 2.2, 6, .65); f = g.noise(p, 70, 4, .6); z = g.xyz(p)[2]; c = g.vm('SCALE', (.255, .275, .205), scale=g.rng(n, .3, .7, 1.08, .80)); g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', c, scale=g.rng(z, .8, 1.3, .8, 1)), 'Roughness': .8, 'Normal': bump(g, g.m('ADD', f, g.m('MULTIPLY', n, 2.0)), .25, .0015)}).outputs[0]); M['plaster'] = m
    # rain running down the window
    m, g = C.material('pane'); p = g.pos(); v = g.n('TexVoronoi', {'Vector': g.vm('MULTIPLY', p, (1, 1, .8)), 'Scale': 62, 'Randomness': 1.0}); d = g.m('GREATER_THAN', g.xyz(v.outputs['Color'])[0], .45); q = g.m('MULTIPLY', d, g.rng(v.outputs['Distance'], .34, .05)); w = g.noise(g.vm('MULTIPLY', p, (24, 24, 1.6)), 1.0, 3, .6); q = g.m('ADD', q, g.rng(w, .60, .72, 0, .6)); no = bump(g, q, .8, .004)
    g.out(g.n('MixShader', {0: .07, 1: g.n('MixShader', {0: g.rng(q, .02, .08), 1: g.n('BsdfTransparent', {'Color': (.86, .90, .92)}).outputs[0], 2: g.n('BsdfRefraction', {'IOR': 1.33, 'Roughness': .02, 'Normal': no}).outputs[0]}).outputs[0], 2: g.n('BsdfGlossy', {'Roughness': .04, 'Normal': no}).outputs[0]}).outputs[0]); M['pane'] = m


def rect(w, h, y, z, r=.0, n=5):
    """A rounded rectangle facing the viewer, from bottom right, counter-clockwise."""
    r = max(r, 1e-4); return [(sx * (w - r) + r * math.cos(t), y, z + sz * (h - r) + r * math.sin(t)) for sx, sz, t0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)) for t in (math.radians(t0 + i * 90 / n) for i in range(n + 1))]
def terminal(k, F, w, h):
    """An office terminal: foot at z = 0, its face at y = 0. w, h: the live screen."""
    a, c = w / 2, h / 2; W, lo, up = a + .034, .058, .026; H = lo + h + up; cz = .012 + lo + c; mz = .012 + H / 2; b = k.b; b.M = F
    # the case narrows towards the back, as a picture tube does
    b.loft([rect(W, H / 2, y, mz + q, r) for y, W, H, q, r in ((.012, W - .004, H - .008, 0, .012), (.016, W, H, 0, .015), (.115, W, H, 0, .015), (.122, W - .010, H - .020, 0, .015), (.19, W - .018, H - .036, -.004, .018), (.37, W * .62, H * .60, -.030, .03), (.40, W * .58, H * .54, -.032, .03))], 'beige', True, True)
    for x0, x1, z0, z1 in ((-W, -a - .012, .012, .012 + H), (a + .012, W, .012, .012 + H), (-a - .012, a + .012, .012, cz - c - .012), (-a - .012, a + .012, cz + c + .012, .012 + H)): b.bx(x0 + (.004 if x0 == -W else 0), x1 - (.004 if x1 == W else 0), 0, .014, z0 + (.004 if z0 == .012 else 0), z1 - (.004 if z1 == .012 + H else 0), 'beige')
    k.done('term_case', smooth=40); b = k.b; b.M = F
    b.loft([rect(a + .0125, c + .0125, -.0005, cz, .012), rect(a + .010, c + .010, -.004, cz, .012), rect(a + .003, c + .003, .000, cz, .008), rect(a - .0005, c - .0005, .012, cz, .002)], 'blackp', True); k.done('term_bezel', smooth=50)
    k.surface(F, 'machine', [(-a, .0115, cz + c), (a, .0115, cz + c), (a, .0115, cz - c), (-a, .0115, cz - c)]); b = k.b; b.M = F; b.nquad((-a, .006, cz - c), (a, .006, cz - c), (a, .006, cz + c), (-a, .006, cz + c), 'smoke')
    # under the screen: name, slot, knobs, lamp
    z = .012 + lo * .44; label(b, F, '朧電機', -a + .030, z + .005, .0150, -.0006, 'silkk'); label(b, F, 'FORM READER 2', -a + .030, z - .009, .0062, -.0006, 'silkk'); b.M = F; b.bx(-.052, .060, -.0025, .001, z - .010, z + .010, 'beiged'); b.bx(-.047, .055, -.0030, -.002, z - .0022, z + .0022, 'black'); [knob(b, F, a - .062 + .030 * i, z, .0085, .010, -30 + 80 * i, 0, 'bake', 'alu') for i in range(2)]; lathe(b, F @ T(a - .002, 0, z) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.004, 0), (.0035, .003), (0, .004)], 'amber', 16)
    b.M = F; [b.bx(-W + .05 + .016 * i, -W + .058 + .016 * i, .03, .105, .012 + H - .0002, .012 + H + .0006, 'black') for i in range(int((2 * W - .1) / .016))]; b.bx(-W * .7, W * .7, .03, .30, 0, .014, 'beiged'); k.done('term_front', .0006); return W
def keyboard(k, F, w=.36):
    b = k.b; b.M = F; d = .135; b.loft([[(x, y, z) for x, y, z in q] for q in ([(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)], [(-w / 2, -d / 2, .012), (w / 2, -d / 2, .012), (w / 2, d / 2, .030), (-w / 2, d / 2, .030)], [(-w / 2 + .006, -d / 2 + .006, .016), (w / 2 - .006, -d / 2 + .006, .016), (w / 2 - .006, d / 2 - .006, .034), (-w / 2 + .006, d / 2 - .006, .034)])], 'beige', True, True); k.done('kb_case', .003, seg=3)
    b = k.b; S = F @ T(0, 0, .0245, 0, math.degrees(math.atan2(.018, d))); u = (w - .034) / 15; b.M = S; b.bx(-w / 2 + .012, w / 2 - .012, -d / 2 + .013, d / 2 - .013, -.001, .0012, 'black')
    def key(x, y, n, m): X, q = n * u / 2 - .0009, u / 2 - .0009; b.loft([[(x + sx * (X - e), y + sy * (q - e) + s, z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for e, z, s in ((0, .001, 0), (.0004, .004, 0), (.0028, .0095, .0006))], m, True, True)
    for r, (off, L) in enumerate(((0, [1] * 13 + [2]), (0, [1.5] + [1] * 12 + [1.5]), (0, [1.8] + [1] * 11 + [2.2]), (0, [2.3] + [1] * 10 + [2.7]), (1.5, [1.5, 1.5, 6, 1.5, 1.5]))):
        x = -7.5 * u + off * u; y = (1.9 - r) * u * .98
        for i, n in enumerate(L): key(x + n * u / 2, y, n, 'keyd' if n > 1 and n < 5 else 'pencilr' if (r, i) == (0, 0) else 'keyl'); x += n * u
    k.done('kb_keys', .0007, seg=2)
def cup(k, M):
    """A handleless tea cup on a small saucer."""
    b = k.b; lathe(b, M, [(0, 0), (.030, 0), (.050, .008), (.052, .010), (.030, .006), (0, .005)], 'walnut', 40); lathe(b, M @ T(0, 0, .0062), [(0, 0), (.021, 0), (.022, .006), (.031, .016), (.0345, .035), (.0350, .074), (.0335, .0755), (.0318, .074), (.0312, .05), (0, .05)], 'glaze', 44); lathe(b, M @ T(0, 0, .0062), [(0, .062), (.0318, .062)], 'tea', 40); k.done('cup', smooth=40)
def stamp(k, M, s=1.0, c='walnut'): lathe(k.b, M @ Matrix.Scale(s, 4), [(0, 0), (.017, 0), (.017, .007), (.019, .008), (.019, .018), (.010, .026), (.0075, .040), (.012, .056), (.0135, .066), (.010, .076), (0, .079)], lambda i, j: 'rubber2' if i < 2 else c, 30)
def bell(k, M): b = k.b; lathe(b, M, [(0, 0), (.040, 0), (.042, .004), (.040, .010), (0, .010)], 'blackp', 40); lathe(b, M, [(.038, .013), (.0385, .015), (.034, .030), (.022, .041), (.006, .0455), (.004, .046), (.004, .053), (.0065, .054), (.0065, .057), (0, .058)], 'chrome2', 44); k.done('bell', smooth=40)
def sheet(b, M, w, h, z, m='form'): b.M = M; b.bx(-w / 2, w / 2, 0, h, z, z + .0003, 'paperw'); b.nquad((-w / 2, 0, z + .0004), (w / 2, 0, z + .0004), (w / 2, h, z + .0004), (-w / 2, h, z + .0004), m)
def pencil(b, M, c, L=.16): K = b.M; b.M = M; b.tube((0, 0, .0036), (L, 0, .0036), .0036, 6, c); b.tube((L, 0, .0036), (L + .016, 0, .0036), .0036, 10, 'beech', r1=.0009); b.tube((L + .012, 0, .0036), (L + .018, 0, .0036), .0012, 8, 'silkk', r1=.0002); b.tube((-.006, 0, .0036), (0, 0, .0036), .0038, 12, 'brass2'); b.tube((-.014, 0, .0036), (-.006, 0, .0036), .0034, 12, 'manilr'); b.M = K


def build(k, view):
    tall = view == 'port'; own(); C.MT['cork'] = pbr('cork', (.96, .95, .93), .80, .2); Z = Matrix(); B = .88; Y = 1.5; r = random.Random(6)
    if tall: x0, x1, z1, z0 = -.5985, .5985, 2.283, 1.278
    else: x0, x1, z1, z0 = -1.2025, .2535, 1.810, .8393
    # wall, wainscot, floor
    b = k.b; b.M = Z; wx0, wx1, wz0, wz1 = .44, 1.62, 1.02, 2.3; [b.quad((a, Y + .045, e), (c, Y + .045, e), (c, Y + .045, f), (a, Y + .045, f), 'plaster') for a, c, e, f in (((-4, 4, 0, 3.2),) if tall else ((-4, wx0, 0, 3.2), (wx1, 4, 0, 3.2), (wx0, wx1, 0, wz0), (wx0, wx1, wz1, 3.2)))]; b.quad((-4, -3, 0), (4, -3, 0), (4, Y + .1, 0), (-4, Y + .1, 0), 'ply'); b.quad((-2.3, -3, 0), (-2.3, Y + .05, 0), (-2.3, Y + .05, 3.2), (-2.3, -3, 3.2), 'plaster'); b.quad((-4, Y, 3.0), (4, Y, 3.0), (4, -3, 3.0), (-4, -3, 3.0), 'concd'); k.done('walls')
    b = k.b; b.M = Z; wz = .74 if not tall else 1.10
    for i in range(44): b.cur_seed = r.random(); b.bx(-2.3 + .105 * i, -2.3 + .105 * i + .1035, Y + .022, Y + .046, 0, wz, 'oakz')
    b.bx(-2.3, 2.4, Y + .006, Y + .046, wz, wz + .045, 'oak'); k.done('wainscot', .003)
    # the board in its frame
    b = k.b; b.M = Z; q = .042
    for i, (a, c, e, f) in enumerate(((x0 - q, x1 + q, z1, z1 + q), (x0 - q, x1 + q, z0 - q, z0), (x0 - q, x0, z0, z1), (x1, x1 + q, z0, z1))): b.cur_seed = i * .23; b.bx(a, c, Y - .022, Y + .045, e, f, 'oak' if i < 2 else 'oakz')
    k.done('board_frame', .006, seg=3); k.surface(Z, 'board', [(x0, Y, z1), (x1, Y, z1), (x1, Y, z0), (x0, Y, z0)], 'cork')
    # brass lamp over it
    cx, zl = (x0 + x1) / 2, z1 + .085; b = k.b; b.M = Z; [sweep(b, [(cx + s, Y + .04, zl - .02), (cx + s, Y - .05, zl + .035), (cx + s, Y - .15, zl + .02)], .0065, 'brass2', 12, 8) for s in (-.24, .24)]; [lathe(b, T(cx + s, Y + .044, zl - .02) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.024, 0), (.022, .006), (0, .008)], 'brass2', 28) for s in (-.24, .24)]
    n = 14; b.loft([[(x, Y - .15 + .034 * math.cos(t), zl + .006 + .034 * math.sin(t)) for t in (math.pi * j / n for j in range(n + 1))] for x in (cx - .42, cx + .42)], 'brass2', False); b.tube((cx - .40, Y - .15, zl + .004), (cx + .40, Y - .15, zl + .004), .011, 14, 'bulbw'); [b.bx(cx + s - .003, cx + s + .003, Y - .185, Y - .115, zl + .004, zl + .040, 'brass2') for s in (-.42, .42)]; k.done('board_lamp', smooth=40)
    k.lamp((cx, Y - .30, z1 + .22), (cx, Y + .02, (z0 + z1) / 2 - .12), 10, (1, .74, .46), 1.3, .10, glossy=False); k.lamp((cx, -.9, 2.5), (cx, Y, (z0 + z1) / 2), 16, (1, .78, .54), 1.2, .8, glossy=False)
    # counter
    b = k.b; b.M = Z; b.bx(-2.0, 2.0, -.62, .56, B - .045, B, 'oak'); k.done('counter', .008, seg=3); b = k.b; b.M = Z; b.bx(-2.0, 2.0, -.56, .50, 0, B - .045, 'oakz'); k.done('counter_body')
    if tall:
        w = .4235; F = T(0, 0, 1.29 - .327 * 1.1 - .070); W = terminal(k, F, w, w * .75); b = k.b; b.M = Z; b.bx(-.17, .17, .03, .30, B, F.translation.z + .001, 'beiged'); k.done('foot', .004); keyboard(k, T(-.035, -.17, B, 2), .33); cup(k, T(.205, -.16, B))
        F = T(0, Y + .03, z1 + .30); b = k.b; b.M = F; b.bx(-.40, .40, -.02, .012, -.085, .085, 'oak'); k.done('sign', .006, seg=3); label(k.b, F, '求人情報', 0, .0, .105, -.0206, 'silk', bold=.014, track=.35); k.done('sign_text')
    else:
        w = .352; F = T(.333, 0, 1.15 - .066 - w * .375 - .070, -12); W = terminal(k, F, w, w * .75); b = k.b; b.M = Z @ T(.333, 0, 0, -12); b.bx(-.14, .14, .03, .30, B, F.translation.z + .001, 'beiged'); k.done('foot', .004); keyboard(k, T(.300, -.155, B, -8), .34)
        # on the counter, all of it lower than the board
        b = k.b; M = T(-.300, -.065, B, 7); [sheet(b, T(-.300 + r.uniform(-.004, .004), -.065 + r.uniform(-.004, .004), B, 7 + r.uniform(-2.2, 2.2)), .21, .297, .0005 * i) for i in range(9)]; k.done('forms'); b = k.b; pencil(b, T(-.345, .055, B + .0052, 24), 'pencilr'); pencil(b, T(-.115, .195, B, 68), 'pencilg', .13); k.done('pencils')
        cup(k, T(-.055, .045, B)); bell(k, T(.055, .215, B)); b = k.b; b.M = T(-.130, -.110, B, -10); b.bx(-.052, .052, -.036, .036, 0, .010, 'blackp'); b.bx(-.045, .045, -.029, .029, .010, .0125, 'inkpad'); b.bx(-.052, .052, .036, .108, 0, .004, 'blackp'); k.done('inkpad', .002); stamp(k, T(-.130, .000, B + .004) @ T(0, 0, 0)); stamp(k, T(-.505, .03, B), .95, 'oak'); stamp(k, T(-.555, .075, B), 1.0, 'walnut'); k.done('stamps', smooth=40)
        for i, (c, a) in enumerate((('manila', 3), ('manilb', -2), ('manila', 5), ('manilr', 1), ('manila', -4), ('manilb', 2))): b = k.b; b.M = T(-.52, .20, B + .0105 * i, a); b.bx(-.15, .15, 0, .22, 0, .0098, c); b.bx(-.12 + .035 * i, -.04 + .035 * i, -.012, 0, .004, .0055, c); [b.bx(-.146, .146, -.0012, .218, .002 + .0022 * j, .0032 + .0022 * j, 'paperw') for j in range(3)]
        k.done('folders', .0008); sheet(k.b, T(-.515, .215, B + .0635, -11), .20, .20, 0); k.done('loose')
        F = T(-.285, .335, B, 6); b = k.b; b.M = F; b.loft([[(x, y, z) for x, y, z in q] for q in ([(-.075, -.022, 0), (.075, -.022, 0), (.075, .022, 0), (-.075, .022, 0)], [(-.075, -.004, .066), (.075, -.004, .066), (.075, .004, .066), (-.075, .004, .066)])], 'oak', True, True); k.done('plate', .003); label(k.b, F @ T(0, -.0215, .001, 0, -15.3), '受付', 0, .034, .042, -.0006, 'silk', bold=.012, track=.4); k.done('plate_text')
        # window onto the street, its blind half up
        b = k.b; b.M = Z
        for a, c, e, f in ((wx0 - .06, wx1 + .06, wz0 - .05, wz0), (wx0 - .06, wx0, wz0, wz1), (wx1, wx1 + .06, wz0, wz1), (wx0, wx1, 1.62, 1.65), (1.015, 1.045, wz0, wz1)): b.bx(a, c, Y - .012, Y + .05, e, f, 'oak' if c - a > .2 else 'oakz')
        b.bx(wx0 - .09, wx1 + .09, Y - .07, Y + .03, wz0 - .075, wz0 - .048, 'oak'); k.done('window', .005, seg=3); b = k.b; b.M = Z; b.nquad((.2, 7, .2), (8.2, 7, .2), (8.2, 7, 7.0), (.2, 7, 7.0), 'outside'); b.nquad((wx0, Y + .030, wz0), (wx1, Y + .030, wz0), (wx1, Y + .030, wz1), (wx0, Y + .030, wz1), 'pane')
        [b.quad((wx0 + .01, Y - .034, 1.80 + .024 * i), (wx1 - .01, Y - .034, 1.80 + .024 * i), (wx1 - .01, Y - .012, 1.812 + .024 * i), (wx0 + .01, Y - .012, 1.812 + .024 * i), 'blind') for i in range(20)]; b.bx(wx0 + .01, wx1 - .01, Y - .034, Y - .012, 1.785, 1.797, 'blind'); [b.tube((x, Y - .036, 1.79), (x, Y - .036, 2.3), .0009, 5, 'silk') for x in (.60, 1.46)]; k.done('glass')
        k.lamp((1.03, Y - .06, 1.55), (.6, -.5, 1.0), 3.2, (.50, .68, 1), 1.0, 1.0, glossy=False)
    # desk lamp out of view, and its light on the counter
    k.lamp((-.75, .02, 1.62), (-.22, .05, B), 11, (1, .66, .36), .16, kind='SPOT', spot=100); k.lamp((.55, -.75, 1.95), (.25, .0, 1.0), 5.5, (1, .74, .48), .5, glossy=False)
    k.lamp((0, -2.0, 2.3), (0, .5, 1.0), 9, (1, .80, .58), 1.6, .8, glossy=False)
