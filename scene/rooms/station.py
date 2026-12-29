"""Looped Qwen3: a small platform of the loop line, late, in the rain. The lit route map is the model; the split-flap board has the results.
Wide: the map hangs on a tiled pillar with the platform to its right; across the tracks stand the dark backs of houses. Tall: board over map, on the tiles.
The rain past the roof and the train that comes through are live (src/shops/station/track.js): they are drawn on a clear pane along the platform's edge, `Live_track`; tall, the train's windows light the tiles, `Live_wall`."""
from kit import *; import numpy as np; from rooms.parts import *; from rooms.vending import vending; import rooms.vending as V, life
RED = (.62, .02, .015)
PANE = (2.4, 11.4, -1.9, 2.80)      # the clear pane at the platform's edge: from y, to y, from z, to z. Below 0 it lies behind the wet platform, where the browser draws what the platform mirrors
def tiles(g):
    """-> color, 1 on the tile and 0 in the joint, the tile's own random number, distance from its edge"""
    x, y, z = g.xyz(g.pos()); w, h = .148, .074; row = g.m('FLOOR', g.m('DIVIDE', z, h)); u = g.m('ADD', g.m('DIVIDE', g.m('ADD', x, y), w), g.m('MULTIPLY', .5, g.m('FLOORED_MODULO', row, 2.0))); a, b = g.m('FRACT', u), g.m('FRACT', g.m('DIVIDE', z, h)); e = g.m('MINIMUM', g.m('MULTIPLY', g.m('MINIMUM', a, g.m('SUBTRACT', 1.0, a)), w), g.m('MULTIPLY', g.m('MINIMUM', b, g.m('SUBTRACT', 1.0, b)), h)); k = g.rng(e, .0014, .0030, smooth=True); r = g.white(g.comb(g.m('FLOOR', u), row, 3))[0]
    c = g.mix(r, (.024, .095, .088), (.050, .150, .134)); return g.vm('SCALE', c, scale=g.rng(g.noise(g.pos(), 3, 5, .65), .3, .7, 1.1, .72)), k, r, e
def own():
    M = C.MT; plastic('yel', (.60, .36, .02), .55, grain=.3); plastic('coffee', (.02, .009, .004), .08); plastic('duct', (.24, .27, .26), .45); plastic('vend', (.60, .60, .57), .30, coat=.4); plastic('tealw', (.03, .13, .125), .40); timber('slat', (.23, .10, .042), (.12, .046, .019), .38, coat=.4); m, g = C.material('outside'); g.out(g.n('BsdfTransparent', {'Color': (1, 1, 1, 1)}).outputs[0]); M['outside'] = m      # the walk still hangs a card of this beside the platform; the houses are real now
    glow('tubec', (.80, 1, .93), 6.0); glow('shelf', (1, .84, .62), 1.25); glow('signw', (1, .93, .80), .8); glow('sigr', (1, .05, .02), 14); glow('lampy', (1, .62, .28), 9); glow('rainl', (.60, .72, .85), .16)
    paint('houseA', (.115, .105, .095), .85, None, grain=.4, dirt=.6); paint('houseB', (.075, .062, .050), .85, None, grain=.4, dirt=.6); paint('houseC', (.090, .105, .105), .8, None, grain=.3, dirt=.6); paint('houseD', (.135, .115, .095), .85, None, grain=.4, dirt=.65); paint('tinroof', (.050, .060, .062), .42, None, dirt=.6); timber('fencew', (.090, .066, .046), (.038, .028, .020), .75, 'z', coat=0); plastic('alud', (.10, .10, .10), .45); plastic('washA', (.42, .42, .40), .9); plastic('washB', (.08, .13, .22), .9); plastic('washC', (.30, .08, .07), .9); plastic('chimw', (.62, .60, .54), .8); plastic('paneD', (.010, .013, .016), .12, coat=.6)
    glow('paneW', (1, .70, .40), .85); glow('paneC', (.70, .88, 1), .55); glow('paneA', (1, .55, .22), 1.4)
    timber('sleeper', (.060, .046, .034), (.030, .023, .018), .80, 'x', coat=0); metal('railh', (.42, .42, .42), .22); paint('rust', (.060, .034, .022), .8, None, grain=.4, dirt=.6)
    m, g = C.material('ballast'); f = g.noise(g.pos(), 17, 3, .55); c = g.noise(g.pos(), 9, 2, .6); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(g.rng(c, .35, .65), (.030, .028, .027), (.105, .095, .085)), 'Roughness': g.rng(f, .3, .7, .32, .75), 'Normal': bump(g, f, 1.0, .045)}).outputs[0]); M['ballast'] = m      # wet stones
    # glazed tiles, a little uneven, with dark joints
    m, g = C.material('gtile'); c, k, r, e = tiles(g); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(k, (.05, .05, .045), c), 'Roughness': g.m('ADD', g.rng(k, 0, 1, .7, .10), g.m('MULTIPLY', r, .10)), 'Coat Weight': .4, 'Normal': bump(g, g.m('ADD', g.rng(e, .0014, .0060), g.m('MULTIPLY', r, .25)), .6, .0015)}).outputs[0]); M['gtile'] = m
    # clear panes that carry only what the browser draws on them; the one on the wall has the tiles' own color
    for n in ('livepane', 'livewall'):
        m, g = C.material(n); q = (1, 1, 1, 1)
        if n == 'livewall': c, k, r, e = tiles(g); q = g.vm('SCALE', g.mix(k, (.05, .05, .045), c), scale=g.m('ADD', 3.0, g.m('MULTIPLY', r, 1.5)))
        g.out(g.n('AddShader', {0: g.n('BsdfTransparent', {'Color': (1, 1, 1, 1)}).outputs[0], 1: g.n('Emission', {'Color': q, 'Strength': 1.0}).outputs[0]}).outputs[0]); M[n] = m
    # concrete platform, wet where feet and rain carried water in
    m, g = C.material('wetc'); p = g.pos(); x, y, _ = g.xyz(p); n = g.noise(p, 1.1, 6, .62); f = g.noise(p, 40, 5, .7); s = 1.2; ln = lambda v: g.m('LESS_THAN', g.m('FRACT', g.m('DIVIDE', v, s)), .007); j = g.m('MAXIMUM', ln(x), ln(y)); wet = g.rng(g.m('ADD', n, g.rng(x, -.5, 2.2, -.10, .12)), .47, .60, smooth=True); c = g.mix(g.rng(f, .3, .7), (.115, .12, .115), (.19, .19, .18)); c = g.mix(g.m('MULTIPLY', wet, .62), c, (.030, .033, .033)); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(j, c, (.02, .02, .02)), 'Roughness': g.m('ADD', g.rng(wet, 0, 1, .62, .06), g.m('MULTIPLY', f, .08)), 'Normal': bump(g, f, g.rng(wet, 0, 1, .45, .04), .0015)}).outputs[0]); M['wetc'] = m


def frame(k, F, w, h, d, rim, name, inset=.012, mat='steel', body='enamel2'):
    """A lit case with a live face: front at y = 0."""
    b = k.b; b.M = F; W, H = w / 2, h / 2; b.bx(-W - rim, W + rim, .02, d, -H - rim, H + rim, body)
    for x0, x1, z0, z1 in ((-W - rim, W + rim, -H - rim, -H), (-W - rim, W + rim, H, H + rim), (-W - rim, -W, -H, H), (W, W + rim, -H, H)): b.bx(x0, x1, 0, .022, z0, z1, mat)
    k.done(f'{name}_case', .005, seg=3); k.surface(F, name, [(-W, inset, H), (W, inset, H), (W, inset, -H), (-W, inset, -H)]); b = k.b; b.M = F; b.nquad((-W, .004, -H), (W, .004, -H), (W, .004, H), (-W, .004, H), 'smoke'); [screw(b, F, x, z, .0055) for x in (-W - rim * .5, W + rim * .5) for z in (-H - rim * .5, H + rim * .5)]; k.done(f'{name}_glass')
def bench(k, F):
    b = k.b; b.M = F
    for i in range(5): b.cur_seed = i * .17; b.bx(-.60, .60, .02 + .085 * i, .095 + .085 * i, .425, .450, 'slat')
    for i in range(3): b.cur_seed = .5 + i * .13; b.bx(-.60, .60, .47 + .03 * i, .492 + .03 * i, .55 + .11 * i, .64 + .11 * i, 'slat')
    k.done('bench', .007, seg=3); b = k.b; b.M = F; [sweep(b, [(x, .06, 0), (x, .05, .30), (x, .10, .415), (x, .42, .415), (x, .50, .56), (x, .56, .90)], .016, 'iron', 10, 6) for x in (-.50, .50)]; [sweep(b, [(x, .44, .41), (x, .46, .2), (x, .50, 0)], .016, 'iron', 10, 5) for x in (-.50, .50)]; k.done('bench_legs')


def backs(k, x0=11.9, y0=-1.0, y1=78):
    """The wrong side of a street: the backs of old houses along the line. Drainpipes, kitchen fans, a few lit panes, somebody's washing forgotten in the rain, and the chimney of the bath house."""
    r = random.Random(12); y = y0; i = 0
    while y < y1:
        w = r.uniform(5.0, 9.5); n = r.choice((2, 2, 3, 3, 4, 5)) if y < 45 else r.choice((3, 4, 6, 7)); H = 2.75 * n + r.uniform(.3, .9); x = x0 + r.uniform(0, .9); wall = ('houseA', 'houseB', 'houseC', 'houseD')[i % 4]; b = k.b; b.M = Matrix(); b.cur_seed = r.random(); b.bx(x, x + 9, y, y + w - .12, -1.1, H, wall)
        if r.random() < .45: b.loft([[(x - .35, a, H), (x + 4.5, a, H + 1.7), (x + 9, a, H)] for a in (y - .15, y + w + .03)], 'tinroof', True, True)
        else: b.bx(x - .08, x + 9, y - .05, y + w - .07, H, H + .22, 'tinroof'); q = r.uniform(.8, w - 2); [b.tube((x + 1.6 + a, y + q + c, H), (x + 1.6 + a, y + q + c, H + 1.3), .04, 6, 'iron') for a in (0, .9) for c in (0, .9)]; lathe(b, T(x + 2.05, y + q + .45, H + 1.3), [(0, 0), (.62, 0), (.62, 1.1), (0, 1.3)], 'duct', 20)
        [b.tube((x - .06, y + a, -1), (x - .06, y + a, H - .1), .042, 8, 'iron') for a in (.35, w - .6)]
        for f in range(n):
            z = 2.75 * f + .75; m = max(2, int(w / 2.1))
            for c in range(m):
                a = y + w * (c + .5) / m + r.uniform(-.15, .15); v = r.random(); ww, hh = (.55, .95) if v < .7 else (.30, .42); lit = r.random() < .15; mt = r.choice(('paneW', 'paneW', 'paneC', 'paneA')) if lit else 'paneD'
                b.bx(x - .05, x, a - ww - .05, a + ww + .05, z - .05, z, 'alud'); b.bx(x - .045, x, a - ww - .05, a + ww + .05, z + hh, z + hh + .05, 'alud'); [b.bx(x - .045, x, a + s * ww - .025, a + s * ww + .025, z, z + hh, 'alud') for s in (-1, 0, 1)]; b.quad((x - .012, a + ww, z), (x - .012, a - ww, z), (x - .012, a - ww, z + hh), (x - .012, a + ww, z + hh), mt)
                if ww > .4 and r.random() < .55: b.bx(x - .40, x - .06, a - .42, a + .42, z - .78, z - .16, 'vend' if r.random() < .3 else 'duct'); lathe(b, T(x - .405, a - .10, z - .47) @ Matrix.Rotation(-math.pi / 2, 4, 'Y'), [(0, 0), (.24, 0), (.24, .02), (.21, .02), (.21, .005), (0, .005)], 'iron', 20)
                elif ww > .4 and f and r.random() < .4:      # a drying pole, and what hangs on it
                    b.tube((x - .55, a - .95, z + 1.02), (x - .55, a + .95, z + 1.02), .014, 6, 'steel'); [b.tube((x, a + s * .8, z + 1.10), (x - .58, a + s * .8, z + 1.02), .012, 6, 'iron') for s in (-1, 1)]
                    for e in range(r.randint(1, 3)): c_ = a - .6 + .5 * e; b.bx(x - .565, x - .535, c_, c_ + .36, z + 1.0 - r.uniform(.45, .8), z + 1.01, r.choice(('washA', 'washB', 'washC')))
            if r.random() < .5: a = y + r.uniform(.8, w - .8); b.bx(x - .30, x, a - .17, a + .17, z + 1.25, z + 1.6, 'duct'); b.tube((x - .15, a, z + 1.6), (x - .15, a, H + .5), .06, 8, 'duct')
        if i % 3 == 1: a = y + w - 1.1; b.bx(x - .12, x, a - .11, a + .11, .98, 1.10, 'iron'); b.bx(x - .16, x - .02, a - .08, a + .08, .90, .98, 'paneA'); b.bx(x - .02, x, a - .45, a + .45, -1.1, .80, 'alud'); k.lamp((x - .35, a, .92), (x - .25, a, -1), 9, (1, .62, .30), .12, glossy=False)
        k.done('backs', smooth=40); y += w + (r.uniform(.5, .9) if r.random() < .3 else 0); i += 1
    # the bath house's chimney
    M = T(17.5, 33.5, 0); b = k.b; lathe(b, M, [(0, -1), (.95, -1), (.62, 19.5), (.70, 19.5), (.70, 19.9), (.5, 19.9), (.5, 19), (0, 19)], 'houseD', 40); [lathe(b, M, [(.955 - .0168 * z, z - .06), (.985 - .0168 * z, z - .06), (.985 - .0168 * z, z + .06), (.955 - .0168 * z, z + .06)], 'iron', 40) for z in (3, 6.2, 9.4, 12.6, 15.8, 18.6)]; d = Vector((-17.5, -36, 0)).normalized(); s = Vector((-d.y, d.x, 0)); u = Vector((s.x, s.y, 0)) * -1
    for z, c in ((16.2, '松'), (14.2, 'の'), (12.2, '湯')): C.text(b, c, tuple(Vector((17.5, 33.5, z)) + d * .78), tuple(u) if u.dot(Vector((1, 0, 0))) > 0 else tuple(-u), (0, 0, 1), 1.12, 'chimw', bold=.02)
    k.done('chimney', smooth=50); k.lamp((14.2, 26.5, 10.4), (17.5, 33.5, 14.2), 120, (1, .74, .48), .5, kind='SPOT', spot=42, glossy=False)
def fence(k, x=11.35, y0=-1, y1=78):
    """Old sleepers and tin between the tracks and the houses. A few boards are gone; light comes through."""
    r = random.Random(7); b = k.b; b.M = Matrix(); b.bx(x, x + .25, y0, y1, -1.1, -.55, 'concd'); y = y0
    while y < y1:
        if any(a < y < c for a, c in ((23.1, 24.5), (31.0, 31.7), (9.0, 9.6))): y += .21; continue
        b.cur_seed = r.random(); h = .62 + r.uniform(-.05, .05); b.bx(x + .08, x + .115, y + .006, y + .200, -.56, h, 'fencew' if (y // 7.3) % 3 != 1 else 'tinroof'); y += .205
    for y in np.arange(y0, y1, 1.85): b.bx(x + .12, x + .22, y - .05, y + .05, -.56, .72, 'iron')
    k.done('fence')
def poles(k):
    """Masts between the two lines, their arms, the wires. One lamp on every second."""
    b = k.b; b.M = Matrix(); X = 6.1
    for i, y in enumerate((-1.0, 12.5, 26.0, 39.5, 53.0)):
        b.bx(X - .11, X + .11, y - .11, y + .11, -1.1, 6.6, 'iron'); [b.tube((X, y, 6.0), (X + s * 2.6, y, 5.75), .035, 8, 'iron') for s in (-1, 1)]; [b.tube((X, y, 5.2), (X + s * 2.3, y, 5.72), .022, 8, 'iron') for s in (-1, 1)]; [lathe(b, T(X + s * 2.1, y, 5.30), [(0, 0), (.05, 0), (.06, .05), (.045, .10), (.06, .15), (.045, .20), (.05, .28), (0, .30)], 'duct', 12) for s in (-1, 1)]
        if i in (1, 2, 3): b.bx(X + .11, X + .75, y - .025, y + .025, 4.45, 4.50, 'iron'); b.bx(X + .45, X + .95, y - .09, y + .09, 4.36, 4.46, 'duct'); b.nquad((X + .48, y - .07, 4.355), (X + .92, y - .07, 4.355), (X + .92, y + .07, 4.355), (X + .48, y + .07, 4.355), 'tubec'); k.lamp((X + .7, y, 4.3), (X + 1.6, y - .3, -1), 260, (.86, 1, .93), .4, .15, glossy=False)
    for x in (4.0, 8.2): [b.tube((x + a, -5, z), (x + a, 70, z), .008, 5, 'iron') for a, z in ((0, 4.35), (.05, 5.3))]
    k.done('masts')


def build(k, view):
    tall = view == 'port'; own(); V.own(); life.people(); Z = Matrix(); b = k.b; b.M = Z; E = 2.9      # x of the platform's edge
    b.quad((-6, -5, 0), (E, -5, 0), (E, 40, 0), (-6, 40, 0), 'wetc'); b.quad((E, 40, 0), (E, -5, 0), (E, -5, -1.1), (E, 40, -1.1), 'concd'); b.quad((E, -5, -1.1), (30, -5, -1.1), (30, 70, -1.1), (E, 70, -1.1), 'roof'); k.done('ground')
    # the yellow line, with its studs
    b = k.b; b.M = Z; b.bx(E - .62, E - .32, -5, 40, 0, .004, 'yel'); [b.revolve([(0, .010), (.010, .010), (.0165, .004)], 10, 'yel', 'Z') for y in np.arange(.2, 11, .06) for x in np.arange(E - .59, E - .33, .06) if not setattr(b, 'M', T(x, y, 0))]; b.M = Z; b.bx(E - .10, E + .003, -5, 40, -.06, .012, 'duct'); k.done('line', smooth=40)
    b = k.b; b.M = Z
    for c in (4.0, 8.2):
        b.loft([[(c - 1.95, y, -1.1), (c - 1.45, y, -1.015), (c + 1.45, y, -1.015), (c + 1.95, y, -1.1)] for y in (-5, 70)], 'ballast', True, True)
        for s in (-.535, .535): b.bx(c + s - .032, c + s + .032, -5, 70, -.885, -.850, 'railh'); b.bx(c + s - .009, c + s + .009, -5, 70, -.985, -.885, 'rust'); b.bx(c + s - .060, c + s + .060, -5, 70, -1.0, -.985, 'rust')
        for y in np.arange(-4, 60, .62): b.cur_seed = y * .37 % 1; b.bx(c - 1.0, c + 1.0, y, y + .22, -1.09, -.998, 'sleeper'); [b.bx(c + s - .10, c + s + .10, y + .06, y + .16, -.998, -.978, 'rust') for s in (-.535, .535)]
    k.done('tracks')
    if not tall: backs(k); fence(k); poles(k)
    if not tall: k.lamp((5.5, 20, 11), (13, 27, 4), 900, (.46, .62, 1), 9, 5, glossy=False); k.lamp((8, 44, 12), (14, 58, 4), 1100, (.50, .64, 1), 10, 5, glossy=False)      # low cloud, lit by the town
    # a signal, still at red
    b = k.b; lathe(b, T(7.1, 24, 2.08) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.10, 0), (0, .02)], 'sigr', 18); b.M = Z; b.bx(7.05, 7.15, 24.02, 24.1, -1, 2.45, 'iron'); b.bx(6.9, 7.3, 24.01, 24.06, 1.35, 2.45, 'black'); [b.bx(7.0, 7.2, 23.88, 24.02, z + .11, z + .125, 'black') for z in (1.72, 2.1)]; lathe(b, T(7.1, 24, 1.70) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.10, 0), (0, .02)], 'paneD', 18); k.done('signal'); k.lamp((7.1, 23.7, 2.0), (5, 12, 0), 14, (1, .06, .03), .12, glossy=False)
    # roof
    b = k.b; b.M = Z; b.bx(-6, E + .30, -5, 40, 2.98, 3.02, 'duct'); [b.bx(-6, E + .28, y - .05, y + .05, 2.80, 2.98, 'tealw') for y in np.arange(-.9, 40, 2.4)]; [b.bx(x - .05, x + .05, -5, 40, 2.84, 2.98, 'tealw') for x in (-.4, E + .2)]; k.done('roof', .004); b = k.b; b.M = Z
    for y in np.arange(.2, 30, 2.4): b.bx(1.10, 1.26, y, y + 1.3, 2.80, 2.86, 'vend'); b.tube((1.18, y + .05, 2.785), (1.18, y + 1.25, 2.785), .015, 8, 'tubec')
    for y in (9.0, 13.8, 18.6): b.bx(E - 1.05, E - .93, y - .06, y + .06, 0, 2.84, 'tealw')
    k.done('tubes'); [k.lamp((1.18, y + .65, 2.76), (1.18, y + .65, 0), 17, (.80, 1, .92), .12, 1.3) for y in (.2, 2.6, 5.0, 9.8)]
    # rain past the edge of the roof
    b = k.b; b.M = Z; r = random.Random(3)
    for _ in range(2600): x, y, z, L, w = r.uniform(E + .35, 9), r.uniform(-1.5, 26), r.uniform(-1, 5), r.uniform(.16, .42), .0016; b.quad((x - w, y, z), (x + w, y, z), (x + w + .015, y, z + L), (x - w + .015, y, z + L), 'rainl')
    k.done('rain').hide_render = True      # still rain, for the walk's pictures only
    if not tall: k.surface(Z, 'track', [(E + .12, PANE[1], PANE[3]), (E + .12, PANE[0], PANE[3]), (E + .12, PANE[0], PANE[2]), (E + .12, PANE[1], PANE[2])], 'livepane')
    # where you stand: the map and the board
    if tall:
        b = k.b; b.M = Z; b.bx(-3, 3, .06, .5, 0, 2.98, 'gtile'); k.done('wall'); frame(k, T(0, -.02, 1.23), 1.0, 1.0, .10, .034, 'map'); frame(k, T(0, -.02, 2.14), 1.0, .664, .10, .028, 'board'); k.surface(Z, 'wall', [(-.80, .058, 2.96), (.80, .058, 2.96), (.80, .058, .14), (-.80, .058, .14)], 'livewall')
        # a ledge with what someone left while waiting
        b = k.b; b.M = Z; [setattr(b, 'cur_seed', i * .21) or b.bx(-.85, .85, -.25 + .10 * i, -.155 + .10 * i, .530, .560, 'slat') for i in range(3)]; k.done('ledge', .006, seg=3); b = k.b; b.M = Z; [b.bx(x - .015, x + .015, -.22, .06, .49, .53, 'iron') for x in (-.42, .42)]; k.done('brackets', .004)
        b = k.b; lathe(b, T(.30, -.12, .56), [(0, 0), (.024, 0), (.0262, .004), (.0262, .098), (.0225, .104), (.0225, .1065), (.020, .1045), (0, .1045)], 'coffee', 40); lathe(b, T(.30, -.12, .56), [(.0264, .030), (.0264, .072)], 'yel', 40); k.done('can', smooth=40)
        k.lamp((0, -1.3, 2.6), (0, .1, .9), 15, (1, .78, .52), 1.2, .2, glossy=False); k.lamp((.5, -.9, .9), (.1, 0, .45), 7, (1, .66, .36), .4, glossy=False)
    else:
        b = k.b; b.M = Z; b.bx(-5, -.27, .06, .86, 0, 2.86, 'gtile'); k.done('pillar', .010, seg=3); b = k.b; b.M = Z; b.bx(-5, -.255, .045, .87, 0, .16, 'enamel2'); b.bx(-5, -.26, .05, .865, 2.30, 2.34, 'tealw'); k.done('skirt', .004)
        frame(k, T(-.82, -.03, 1.42), 1.0, 1.0, .10, .034, 'map'); frame(k, T(.265, .0, 1.83), 1.0, .664, .22, .028, 'board'); b = k.b; b.M = Z; [b.tube((x, .12, 2.16), (x, .12, 2.98), .013, 12, 'steel') for x in (-.10, .63)]; label(b, Z, '環状線のりば', -.82, 2.06, .080, .0585, 'silk'); k.done('hangers')
        k.lamp((-1.0, -1.1, 2.7), (-.9, .1, 1.2), 16, (1, .78, .52), .9, .3, glossy=False)
    # further along: drinks, a bench, one other passenger
    vx = .12; vending(k, T(vx, 3.6, 0)); bench(k, T(1.22, 3.75, 0)); life.place(k.col, 'in_c', 2.25, 4.42, 104, 0).lightgroup = k.room; b = k.b; b.M = Z; b.bx(-6, 1.7, 4.42, 4.5, 0, 2.86, 'gtile'); k.done('back')
    F = T(1.20, 4.40, 1.42) @ Matrix.Scale(.80, 4); b = k.b; b.M = F; b.bx(-.62, .62, -.02, .02, -.26, .26, 'enamel2'); b.nquad((-.60, -.022, -.24), (.60, -.022, -.24), (.60, -.022, .24), (-.60, -.022, .24), 'signw'); C.text(b, '朧', (-.30, -.026, .03), (1, 0, 0), (0, 0, 1), .26, 'ink', bold=.01); C.text(b, 'おぼろ', (.22, -.026, .08), (1, 0, 0), (0, 0, 1), .10, 'ink', bold=.01); C.text(b, 'OBORO', (.22, -.026, -.05), (1, 0, 0), (0, 0, 1), .070, 'ink', bold=.01); b.bx(-.60, .60, -.0245, -.022, -.19, -.13, 'tealw'); k.done('name_sign')
    k.lamp((1.3, 3.3, 2.5), (1.3, 3.9, .4), 34, (1, .66, .36), .3); k.lamp((4.4, 7, 3.4), (1.0, 2.5, .2), 90, (.46, .66, 1), 3, 2, glossy=False); k.lamp((-.2, -2.6, 2.7), (-.4, .3, 1.2), 34, (.86, 1, .92), 1.4, .6, glossy=False); k.lamp((7, 14, 3), (2, 5, 0), 12, C.COL['mag'], 2, 2, glossy=False)
