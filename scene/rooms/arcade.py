"""WordleSolver: a corner of an old game cafe on a wet night. The cabinet KOTODAMA in wood veneer, a booth at the window, two quieter machines at the back."""
from kit import *; from rooms.parts import *; import life
S0, Sn, Su = Vector((0, .378, 1.362)), Vector((0, -math.cos(math.radians(12.2)), math.sin(math.radians(12.2)))), Vector((0, math.sin(math.radians(12.2)), math.cos(math.radians(12.2))))      # the tube: middle, facing, up
KO, Kd = Vector((0, .100, .958)), Vector((0, math.cos(math.radians(24)), math.sin(math.radians(24)))); Kn = Vector((0, -Kd.z, Kd.y))                                                              # the keys
def own():
    M = C.MT; timber('veneer', (.17, .070, .030), (.075, .028, .013), .34, 'z', coat=.45); timber('panelw', (.115, .047, .021), (.050, .019, .010), .46, 'z', coat=.15); timber('tablew', (.20, .085, .036), (.09, .034, .015), .30, coat=.6)
    plastic('bezel', (.012, .011, .012), .34, grain=.15); plastic('deckm', (.030, .026, .025), .40, grain=.35); plastic('velvet', (.17, .018, .020), .85); plastic('wallg', (.030, .062, .052), .80); plastic('curtain', (.24, .10, .055), .9); plastic('soda', (.03, .42, .16), .08, coat=.6); plastic('icecream', (.72, .66, .52), .5); plastic('leafg', (.020, .070, .022), .5); plastic('skirt2', (.045, .020, .012), .5)
    glow('opal', (1, .60, .28), 1.5); glow('mq', (1, .68, .40), .42); glow('coin', (1, .25, .03), 1.6); picture('outside', f'{ROOT}/.work/outside.png', emit=.42)
    for i in range(8): picture(f'game{i}', f'{ROOT}/scene/art/game{i}.png', emit=.42)
    m, g = C.material('carpet'); p = g.pos(); x, y, _ = g.xyz(p); s = .34; a = lambda v: g.m('ABSOLUTE', g.m('SUBTRACT', g.m('FRACT', g.m('DIVIDE', v, s)), .5)); d = g.m('ADD', a(x), a(y)); k = g.m('MAXIMUM', g.m('LESS_THAN', d, .13), g.m('MULTIPLY', g.m('GREATER_THAN', d, .46), g.m('LESS_THAN', d, .54))); n = g.noise(p, 260, 3, .7); g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', g.mix(k, (.105, .014, .018), (.20, .095, .035)), scale=g.rng(n, .3, .7, .6, 1.2)), 'Roughness': .95, 'Sheen Weight': .3, 'Normal': bump(g, n, .8, .003)}).outputs[0]); M['carpet'] = m
    from rooms import workshop; keep = dict(M); workshop.own(); M['rain'] = M['rainpane']; M.update({k: v for k, v in keep.items() if k != 'rainpane'})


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
    """Melon cream soda."""
    b = k.b; lathe(b, M, [(0, 0), (.030, 0), (.031, .004), (.010, .010), (.008, .030), (.020, .042), (.031, .075), (.036, .150), (.0345, .150), (.029, .075), (.018, .046), (0, .040)], 'smoke', 40); lathe(b, M, [(0, .044), (.018, .049), (.0285, .077), (.0335, .132), (0, .132)], 'soda', 40); lathe(b, M @ Matrix.Translation((.003, 0, .146)), [(0, -.02), (.018, -.016), (.027, .0), (.022, .018), (.010, .026), (0, .027)], 'icecream', 28); lathe(b, M @ Matrix.Translation((-.012, -.012, .172)), [(0, -.010), (.008, -.006), (.0105, 0), (.007, .008), (0, .009)], 'redp', 20)
    b.M = M; sweep(b, [(-.012, -.012, .18), (-.016, -.010, .195), (-.010, -.006, .212)], .0008, 'leafg', 6, 5); b.tube((.018, .010, .06), (.044, .016, .235), .003, 10, 'whitep'); lathe(b, M, [(0, -.004), (.046, -.004), (.047, -.002), (.046, 0), (0, 0)], 'paperw', 30)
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
    b.nquad((wx0, y1 + .01, wz0), (wx1, y1 + .01, wz0), (wx1, y1 + .01, wz1), (wx0, y1 + .01, wz1), 'rain'); b.nquad((-8.6, 8, -.8), (.8, 8, -.8), (.8, 8, 6.9), (-8.6, 8, 6.9), 'outside'); b.tube((wx0 - .05, y1 - .07, wz1 + .02), (wx1 + .05, y1 - .07, wz1 + .02), .010, 12, 'brass2')
    for a, c in ((wx1 - .34, wx1 + .02), (wx0 - .02, wx0 + .34)): P = [(a + (c - a) * i / 60, y1 - .075 - .020 * math.sin(i * .95) - .008 * math.sin(i * .37)) for i in range(61)]; [b.quad((*p, wz0 - .02), (*q, wz0 - .02), (*q, wz1 + .01), (*p, wz1 + .01), 'curtain') for p, q in zip(P, P[1:])]
    k.done('window', smooth=60)
    # the booth
    tx, ty = -1.60, 2.35; b = k.b; b.M = Z; b.bx(tx - .42, tx + .42, ty - .30, ty + .30, .700, .728, 'tablew'); k.done('table', .006, seg=3); b = k.b; lathe(b, T(tx, ty, 0), [(0, 0), (.20, 0), (.19, .018), (.035, .04), (.028, .70), (0, .70)], 'iron', 30); b.M = Z
    for s in (-1, 1): x = tx + s * .80; b.bx(x - .26, x + .26, ty - .42, ty + .42, .10, .45, 'velvet'); b.bx(x + s * .20 - .06, x + s * .20 + .06, ty - .42, ty + .42, .45, 1.02, 'velvet'); b.bx(x + s * .20 - .075, x + s * .20 + .075, ty - .44, ty + .44, 1.02, 1.05, 'panelw')
    k.done('booth', .03, seg=4); tablelamp(k, T(tx + .10, ty + .12, .728)); mug(k, T(tx - .16, ty - .10, .728, 200), 'cream', .040, .062); mug(k, T(tx + .24, ty - .14, .728, 20), 'cream', .040, .062); b = k.b; b.M = T(tx - .02, ty - .16, .7285, 12); b.bx(-.10, .10, -.07, .07, 0, .012, 'kraft'); b.bx(-.095, .095, -.066, .066, .002, .0135, 'paperw'); k.done('on_table', smooth=40)
    # the back of the room, right: two machines, one of them taken
    machine(k, T(1.42, 2.22, 0, -7), 'veneer', 3, '鯉伝'); machine(k, T(2.26, 2.16, 0, -12), 'teal', 7, '夜霧'); stool(k, T(1.36, 1.66, 0)); k.done('stool', smooth=40); life.place(k.col, 'in_a', 2.13, 1.72, 176, 0).lightgroup = k.room
    # beside the player
    if not tall:
        lathe(k.b, T(-.70, .22, 0), [(0, 0), (.15, 0), (.145, .012), (.02, .03), (.016, .06), (.016, .80), (0, .80)], 'iron', 30); lathe(k.b, T(-.70, .22, .80), [(0, 0), (.165, 0), (.170, .008), (.168, .020), (0, .022)], 'tablew', 48); soda(k, T(-.685, .17, .826)); [lathe(k.b, T(-.62 + .024 * (i % 3) - .01 * (i // 3), .115 + .02 * (i // 3), .822 + .002 * (i % 2)), [(0, 0), (.0118, 0), (.0118, .0017), (0, .0017)], 'brass2' if i % 2 else 'steel', 24) for i in range(5)]; k.done('side_table', smooth=40)
        capsule(k, T(.86, .95, 0, -14))
    pendant(k, -1.60, 2.20, 1.95, 48); pendant(k, 1.75, 1.75, 2.08, 46); k.done('pendants', smooth=40); plant(k, T(-.72, 2.80, 0))
    # soft light: the room, the window, the marquee on the deck
    k.lamp((-2.2, 3.3, 1.7), (-.9, .4, .6), 60, (.42, .72, 1), 2.4, 1.3); k.lamp((.2, -1.6, 2.6), (0, .6, .9), 95, (1, .70, .44), 1.6, .8, glossy=False); k.lamp((0, .20, 1.79), (0, .02, .9), 2.2, (1, .72, .45), .5, .04, glossy=False); k.lamp((0, 1.4, 2.7), (0, 1.9, 0), 95, (1, .62, .36), 3.6, 1.4, glossy=False)
def capsule(k, M):
    """A capsule-toy machine."""
    b = k.b; b.M = M; b.bx(-.16, .16, 0, .30, .52, .80, 'oxide'); b.bx(-.16, .16, 0, .30, 1.16, 1.20, 'oxide'); b.bx(-.13, .13, .03, .27, 0, .52, 'iron'); k.done('cap_box', .008, seg=3); b = k.b; b.M = M; [b.bx(x - .008, x + .008, y - .008, y + .008, .80, 1.16, 'steel') for x in (-.15, .15) for y in (.01, .29)]; [b.quad(*q, 'smoke') for q in (((-.15, .006, .80), (.15, .006, .80), (.15, .006, 1.16), (-.15, .006, 1.16)), ((-.154, .30, .80), (-.154, 0, .80), (-.154, 0, 1.16), (-.154, .30, 1.16)))]
    r = random.Random(2)
    for j in range(5):
        for i in range(20): c = r.choice(('redp', 'yellowp', 'bluep', 'greenp', 'whitep', 'orangep')); R = .031; q = M @ Matrix.Translation((-.115 + .058 * (i % 5) + .012 * (j % 2), .04 + .066 * (i // 5), .832 + .054 * j)) @ Matrix.Rotation(r.uniform(0, 6), 4, 'X') @ Matrix.Rotation(r.uniform(0, 6), 4, 'Y'); P = [(R * math.sin(t * math.pi / 10), -R * math.cos(t * math.pi / 10)) for t in range(11)]; lathe(b, q, P[:6], c, 18); lathe(b, q, P[5:], 'clearp', 18)
    knob(b, M, 0, .67, .034, .022, 90, 0, 'chrome2', 'steel'); b.M = M; b.bx(-.045, .045, -.004, .001, .545, .600, 'black'); b.bx(-.11, .11, -.003, .001, .735, .785, 'cream'); C.text(b, 'ガチャ 200円', (0, -.0036, .760), (1, 0, 0), (0, 0, 1), .026, 'inkr', bold=.01); k.done('capsules', smooth=40)
def plant(k, M):
    b = k.b; lathe(b, M, [(0, 0), (.12, 0), (.16, .28), (.15, .28), (0, .24)], 'cream', 32); r = random.Random(4); b.M = M
    for i in range(22):
        a, t, L = r.uniform(0, 6.3), r.uniform(.25, .95), r.uniform(.5, .95); d = Vector((math.cos(a), math.sin(a), 0)); P = [Vector((0, 0, .24)) + d * (L * t * u ** 1.3 * .7) + Vector((0, 0, L * (u - .35 * t * u * u))) for u in (i / 9 for i in range(10))]; s = Vector((-d.y, d.x, 0))
        w = [.034 * math.sin(math.pi * min(1, .12 + .9 * i / 9)) for i in range(10)]; [b.quad(P[i] - s * w[i], P[i] + s * w[i], P[i + 1] + s * w[i + 1], P[i + 1] - s * w[i + 1], 'leafg') for i in range(9)]
    k.done('plant', smooth=60)
