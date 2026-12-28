"""Looped Qwen3: a small platform of the loop line, late, in the rain. The lit route map is the model; the split-flap board has the results.
Wide: the map hangs on a tiled pillar with the platform to its right. Tall: board over map, on posts."""
from kit import *; from rooms.parts import *; import life
RED = (.62, .02, .015)
def own():
    M = C.MT; plastic('yel', (.60, .36, .02), .55, grain=.3); plastic('coffee', (.02, .009, .004), .08); plastic('duct', (.24, .27, .26), .45); plastic('vend', (.60, .60, .57), .30, coat=.4); plastic('tealw', (.03, .13, .125), .40); timber('slat', (.23, .10, .042), (.12, .046, .019), .38, coat=.4); picture('outside', f'{ROOT}/.work/outside.png', emit=.30)
    glow('tubec', (.80, 1, .93), 6.0); glow('shelf', (1, .84, .62), 1.25); glow('signw', (1, .93, .80), .8); glow('sigr', (1, .05, .02), 14); glow('lampy', (1, .62, .28), 9); glow('rainl', (.60, .72, .85), .16)
    # glazed tiles, a little uneven, with dark joints
    m, g = C.material('gtile'); x, y, z = g.xyz(g.pos()); w, h = .148, .074; row = g.m('FLOOR', g.m('DIVIDE', z, h)); u = g.m('ADD', g.m('DIVIDE', g.m('ADD', x, y), w), g.m('MULTIPLY', .5, g.m('FLOORED_MODULO', row, 2.0))); a, b = g.m('FRACT', u), g.m('FRACT', g.m('DIVIDE', z, h)); e = g.m('MINIMUM', g.m('MULTIPLY', g.m('MINIMUM', a, g.m('SUBTRACT', 1.0, a)), w), g.m('MULTIPLY', g.m('MINIMUM', b, g.m('SUBTRACT', 1.0, b)), h)); k = g.rng(e, .0014, .0030, smooth=True); r = g.white(g.comb(g.m('FLOOR', u), row, 3))[0]; n = g.noise(g.pos(), 3, 5, .65)
    c = g.mix(r, (.024, .095, .088), (.050, .150, .134)); c = g.vm('SCALE', c, scale=g.rng(n, .3, .7, 1.1, .72)); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(k, (.05, .05, .045), c), 'Roughness': g.m('ADD', g.rng(k, 0, 1, .7, .10), g.m('MULTIPLY', r, .10)), 'Coat Weight': .4, 'Normal': bump(g, g.m('ADD', g.rng(e, .0014, .0060), g.m('MULTIPLY', r, .25)), .6, .0015)}).outputs[0]); M['gtile'] = m
    # concrete platform, wet where feet and rain carried water in
    m, g = C.material('wetc'); p = g.pos(); x, y, _ = g.xyz(p); n = g.noise(p, 1.1, 6, .62); f = g.noise(p, 40, 5, .7); s = 1.2; ln = lambda v: g.m('LESS_THAN', g.m('FRACT', g.m('DIVIDE', v, s)), .007); j = g.m('MAXIMUM', ln(x), ln(y)); wet = g.rng(g.m('ADD', n, g.rng(x, -.5, 2.2, -.10, .12)), .47, .60, smooth=True); c = g.mix(g.rng(f, .3, .7), (.115, .12, .115), (.19, .19, .18)); c = g.mix(g.m('MULTIPLY', wet, .62), c, (.030, .033, .033)); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(j, c, (.02, .02, .02)), 'Roughness': g.m('ADD', g.rng(wet, 0, 1, .62, .06), g.m('MULTIPLY', f, .08)), 'Normal': bump(g, f, g.rng(wet, 0, 1, .45, .04), .0015)}).outputs[0]); M['wetc'] = m
    # drinks behind the machine's window
    m, g = C.material('cans'); u, v, _ = g.xyz(g.uv()); q = g.comb(g.m('FLOOR', u), g.m('FLOOR', v), 5); a, b = g.m('SUBTRACT', g.m('FRACT', u), .5), g.m('FRACT', v); body = g.m('MULTIPLY', g.m('LESS_THAN', g.m('ABSOLUTE', a), .30), g.m('MULTIPLY', g.m('GREATER_THAN', b, .16), g.m('LESS_THAN', b, .88))); sh = g.rng(g.m('ABSOLUTE', g.m('ADD', a, .08)), .32, .0); t = g.white(q)[0]; lab = g.m('MULTIPLY', g.m('GREATER_THAN', b, .38), g.m('LESS_THAN', b, .62)); col = g.ramp(t, [(0, (.75, .07, .04)), (.16, (.10, .30, .62)), (.32, (.86, .62, .10)), (.48, (.12, .42, .18)), (.62, (.32, .14, .06)), (.78, (.85, .82, .74)), (.9, (.55, .16, .34))], 'CONSTANT'); col = g.mix(g.m('MULTIPLY', lab, .75), col, (.88, .84, .74)); col = g.vm('SCALE', col, scale=g.m('ADD', .35, g.m('MULTIPLY', sh, .9)))
    btn = g.m('MULTIPLY', g.m('LESS_THAN', b, .09), g.m('LESS_THAN', g.m('ABSOLUTE', a), .24)); col = g.mix(body, (.34, .30, .24), col); col = g.mix(btn, col, g.ramp(g.white(g.comb(g.m('FLOOR', u), g.m('FLOOR', v), 9))[0], [(0, (.10, .42, 1)), (.6, (1, .16, .06))], 'CONSTANT')); g.out(g.n('Emission', {'Color': col, 'Strength': .95}).outputs[0]); m.cycles.emission_sampling = 'NONE'; M['cans'] = m


def frame(k, F, w, h, d, rim, name, inset=.012, mat='steel', body='enamel2'):
    """A lit case with a live face: front at y = 0."""
    b = k.b; b.M = F; W, H = w / 2, h / 2; b.bx(-W - rim, W + rim, .02, d, -H - rim, H + rim, body)
    for x0, x1, z0, z1 in ((-W - rim, W + rim, -H - rim, -H), (-W - rim, W + rim, H, H + rim), (-W - rim, -W, -H, H), (W, W + rim, -H, H)): b.bx(x0, x1, 0, .022, z0, z1, mat)
    k.done(f'{name}_case', .005, seg=3); k.surface(F, name, [(-W, inset, H), (W, inset, H), (W, inset, -H), (-W, inset, -H)]); b = k.b; b.M = F; b.nquad((-W, .004, -H), (W, .004, -H), (W, .004, H), (-W, .004, H), 'smoke'); [screw(b, F, x, z, .0055) for x in (-W - rim * .5, W + rim * .5) for z in (-H - rim * .5, H + rim * .5)]; k.done(f'{name}_glass')
def vending(k, F):
    b = k.b; b.M = F; b.bx(-.50, .50, .02, .75, .05, 1.83, 'vend'); b.bx(-.47, .47, .06, .72, 0, .05, 'black'); k.done('vend_box', .014, seg=3); b = k.b; b.M = F; b.bx(-.46, .46, .0, .03, .80, 1.60, 'black')
    for j in range(3): z = .82 + .26 * j; b.face(b.verts([(-.44, -.002, z), (.44, -.002, z), (.44, -.002, z + .245), (-.44, -.002, z + .245)]), 'cans', [(0, j), (8, j), (8, j + 1), (0, j + 1)])
    b.nquad((-.46, -.012, .80), (.46, -.012, .80), (.46, -.012, 1.60), (-.46, -.012, 1.60), 'smoke'); b.nquad((-.46, .018, 1.64), (.46, .018, 1.64), (.46, .018, 1.79), (-.46, .018, 1.79), 'signw'); C.text(b, 'つめたい  あたたかい', (0, .014, 1.715), (1, 0, 0), (0, 0, 1), .070, 'tealw', bold=.012); b.bx(-.36, .10, .005, .03, .22, .40, 'black'); b.bx(-.35, .09, -.004, .006, .30, .395, 'greyp'); b.bx(.22, .42, .008, .03, .42, .70, 'alu'); b.bx(.28, .36, .0, .01, .62, .635, 'black'); b.bx(.26, .38, -.004, .01, .46, .54, 'black'); k.done('vend_front')
    k.lamp(F @ Vector((0, -.05, 1.25)), F @ Vector((0, -2, .7)), 20, (1, .84, .62), .85, .8, glossy=False)
def bench(k, F):
    b = k.b; b.M = F
    for i in range(5): b.cur_seed = i * .17; b.bx(-.60, .60, .02 + .085 * i, .095 + .085 * i, .425, .450, 'slat')
    for i in range(3): b.cur_seed = .5 + i * .13; b.bx(-.60, .60, .47 + .03 * i, .492 + .03 * i, .55 + .11 * i, .64 + .11 * i, 'slat')
    k.done('bench', .007, seg=3); b = k.b; b.M = F; [sweep(b, [(x, .06, 0), (x, .05, .30), (x, .10, .415), (x, .42, .415), (x, .50, .56), (x, .56, .90)], .016, 'iron', 10, 6) for x in (-.50, .50)]; [sweep(b, [(x, .44, .41), (x, .46, .2), (x, .50, 0)], .016, 'iron', 10, 5) for x in (-.50, .50)]; k.done('bench_legs')


def build(k, view):
    tall = view == 'port'; own(); life.people(); Z = Matrix(); b = k.b; b.M = Z; E = 2.9      # x of the platform's edge
    b.quad((-6, -5, 0), (E, -5, 0), (E, 40, 0), (-6, 40, 0), 'wetc'); b.quad((E, 40, 0), (E, -5, 0), (E, -5, -1.1), (E, 40, -1.1), 'concd'); b.quad((E, -5, -1.1), (30, -5, -1.1), (30, 70, -1.1), (E, 70, -1.1), 'roof'); k.done('ground')
    # the yellow line, with its studs
    b = k.b; b.M = Z; b.bx(E - .62, E - .32, -5, 40, 0, .004, 'yel'); [b.revolve([(0, .010), (.010, .010), (.0165, .004)], 10, 'yel', 'Z') for y in np.arange(.2, 11, .06) for x in np.arange(E - .59, E - .33, .06) if not setattr(b, 'M', T(x, y, 0))]; b.M = Z; b.bx(E - .10, E, -5, 40, -.06, .012, 'duct'); k.done('line', smooth=40)
    b = k.b; b.M = Z
    for c in (4.0, 8.2):
        for s in (-.535, .535): b.bx(c + s - .012, c + s + .012, -5, 70, -.98, -.95, 'chrome2'); b.bx(c + s - .035, c + s + .035, -5, 70, -1.0, -.98, 'iron')
        [b.bx(c - 1.0, c + 1.0, y, y + .22, -1.09, -1.0, 'ply') for y in np.arange(-4, 45, .62)]
    b.bx(11.0, 11.3, -5, 70, -1.1, 1.1, 'concd'); b.nquad((24, 52, -1), (11.6, 9, -1), (11.6, 9, 17), (24, 52, 17), 'outside'); b.nquad((8, 55, -1), (46, 55, -1), (46, 55, 22), (8, 55, 22), 'outside'); k.done('tracks')
    # a signal, still at red
    b = k.b; lathe(b, T(6.1, 24, 2.0) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.10, 0), (0, .02)], 'sigr', 18); b.M = Z; b.bx(6.05, 6.15, 24.02, 24.1, -1, 2.3, 'iron'); b.bx(5.9, 6.3, 24.01, 24.06, 1.5, 2.3, 'black'); k.done('signal')
    # roof
    b = k.b; b.M = Z; b.bx(-6, E + .30, -5, 40, 2.98, 3.02, 'duct'); [b.bx(-6, E + .28, y - .05, y + .05, 2.80, 2.98, 'tealw') for y in np.arange(-.9, 40, 2.4)]; [b.bx(x - .05, x + .05, -5, 40, 2.84, 2.98, 'tealw') for x in (-.4, E + .2)]; k.done('roof', .004); b = k.b; b.M = Z
    for y in np.arange(.2, 30, 2.4): b.bx(1.10, 1.26, y, y + 1.3, 2.80, 2.86, 'vend'); b.tube((1.18, y + .05, 2.785), (1.18, y + 1.25, 2.785), .015, 8, 'tubec')
    for y in (9.0, 13.8, 18.6): b.bx(E - 1.05, E - .93, y - .06, y + .06, 0, 2.84, 'tealw')
    k.done('tubes'); [k.lamp((1.18, y + .65, 2.76), (1.18, y + .65, 0), 17, (.80, 1, .92), .12, 1.3) for y in (.2, 2.6, 5.0, 9.8)]
    # rain past the edge of the roof
    b = k.b; b.M = Z; r = random.Random(3)
    for _ in range(2600): x, y, z, L, w = r.uniform(E + .35, 9), r.uniform(-1.5, 26), r.uniform(-1, 5), r.uniform(.16, .42), .0016; b.quad((x - w, y, z), (x + w, y, z), (x + w + .015, y, z + L), (x - w + .015, y, z + L), 'rainl')
    k.done('rain')
    # where you stand: the map and the board
    if tall:
        b = k.b; b.M = Z; b.bx(-3, 3, .06, .5, 0, 2.98, 'gtile'); k.done('wall'); frame(k, T(0, -.02, 1.23), 1.0, 1.0, .10, .034, 'map'); frame(k, T(0, -.02, 2.14), 1.0, .664, .10, .028, 'board')
        # a ledge with what someone left while waiting
        b = k.b; b.M = Z; [setattr(b, 'cur_seed', i * .21) or b.bx(-.85, .85, -.25 + .10 * i, -.155 + .10 * i, .530, .560, 'slat') for i in range(3)]; k.done('ledge', .006, seg=3); b = k.b; b.M = Z; [b.bx(x - .015, x + .015, -.22, .06, .49, .53, 'iron') for x in (-.42, .42)]; k.done('brackets', .004)
        b = k.b; lathe(b, T(.30, -.12, .56), [(0, 0), (.024, 0), (.0262, .004), (.0262, .098), (.0225, .104), (.0225, .1065), (.020, .1045), (0, .1045)], 'coffee', 40); lathe(b, T(.30, -.12, .56), [(.0264, .030), (.0264, .072)], 'yel', 40); k.done('can', smooth=40)
        k.lamp((0, -1.3, 2.6), (0, .1, .9), 15, (1, .78, .52), 1.2, .2, glossy=False); k.lamp((.5, -.9, .9), (.1, 0, .45), 7, (1, .66, .36), .4, glossy=False)
    else:
        b = k.b; b.M = Z; b.bx(-5, -.27, .06, .86, 0, 2.86, 'gtile'); k.done('pillar', .010, seg=3); b = k.b; b.M = Z; b.bx(-5, -.255, .045, .87, 0, .16, 'enamel2'); b.bx(-5, -.26, .05, .865, 2.30, 2.34, 'tealw'); k.done('skirt', .004)
        frame(k, T(-.82, -.03, 1.42), 1.0, 1.0, .10, .034, 'map'); frame(k, T(.265, .0, 1.83), 1.0, .664, .22, .028, 'board'); b = k.b; b.M = Z; [b.tube((x, .12, 2.16), (x, .12, 2.98), .013, 12, 'steel') for x in (-.10, .63)]; label(b, Z, '環状線のりば', -.82, 2.06, .080, .0585, 'silk'); k.done('hangers')
        k.lamp((-1.0, -1.1, 2.7), (-.9, .1, 1.2), 16, (1, .78, .52), .9, .3, glossy=False)
    # further along: drinks, a bench, one other passenger
    vx = .12; vending(k, T(vx, 3.6, 0)); bench(k, T(1.36, 3.75, 0)); life.place(k.col, 'in_c', 2.38, 6.5, -70, 0).lightgroup = k.room; b = k.b; b.M = Z; b.bx(-6, 1.7, 4.42, 4.5, 0, 2.86, 'gtile'); k.done('back')
    F = T(1.20, 4.40, 1.42) @ Matrix.Scale(.80, 4); b = k.b; b.M = F; b.bx(-.62, .62, -.02, .02, -.26, .26, 'enamel2'); b.nquad((-.60, -.022, -.24), (.60, -.022, -.24), (.60, -.022, .24), (-.60, -.022, .24), 'signw'); C.text(b, '朧', (-.30, -.026, .03), (1, 0, 0), (0, 0, 1), .26, 'ink', bold=.01); C.text(b, 'おぼろ', (.22, -.026, .08), (1, 0, 0), (0, 0, 1), .10, 'ink', bold=.01); C.text(b, 'OBORO', (.22, -.026, -.05), (1, 0, 0), (0, 0, 1), .070, 'ink', bold=.01); b.bx(-.60, .60, -.0245, -.022, -.19, -.13, 'tealw'); k.done('name_sign')
    k.lamp((1.3, 3.3, 2.5), (1.3, 3.9, .4), 34, (1, .66, .36), .3); k.lamp((4.4, 7, 3.4), (1.0, 2.5, .2), 90, (.46, .66, 1), 3, 2); k.lamp((-.2, -2.6, 2.7), (-.4, .3, 1.2), 34, (.86, 1, .92), 1.4, .6, glossy=False); k.lamp((7, 14, 3), (2, 5, 0), 12, C.COL['mag'], 2, 2)
