"""Billion Rows Bank (in Japanese the character for row also means bank): one wicket, long after closing. The rates board on the back wall lists cities; on the counter a banknote counter with a lit face, a hopper of punched cards (each one a row: a city and a temperature), a banker's lamp and a receipt printer."""
from kit import *; from rooms.parts import *
def own():
    M = C.MT; timber('oak', (.21, .095, .042), (.10, .040, .016), .30, coat=.6); timber('oakz', (.18, .080, .034), (.085, .034, .014), .38, 'z', coat=.35); plastic('beige', (.42, .37, .27), .42, grain=.25, dirt=.42); plastic('beiged', (.20, .175, .125), .45, grain=.25); plastic('slip', (.56, .53, .44), .85); plastic('slipg', (.36, .45, .37), .85); plastic('bandr', (.46, .04, .03), .7); plastic('bandb', (.05, .12, .30), .7); plastic('tealw', (.045, .105, .095), .75, grain=.2); plastic('blotter', (.03, .085, .055), .9, grain=.4); plastic('letc', (.62, .47, .20), .30)
    plastic('manila', (.50, .41, .26), .82); plastic('manilap', (.48, .30, .23), .82); plastic('manilag', (.33, .39, .29), .82); plastic('hole', (.014, .011, .008), .9); plastic('mat2', (.020, .060, .085), .75, grain=.5); metal('coin1', (.68, .50, .26), .28); metal('coin2', (.62, .61, .58), .30)
    m, g = C.material('opal2'); z = g.xyz(g.pos())[2]; f = g.n('LayerWeight', {'Blend': .5}).outputs['Facing']; g.out(g.n('Emission', {'Color': (1, .60, .27, 1), 'Strength': g.rng(f, 0, 1, 1.7, .6)}).outputs[0]); M['opal2'] = m; metal('brassp', (.74, .52, .24), .42, 'x'); m, g = C.material('jade'); g.out(g.n('BsdfPrincipled', {'Base Color': (.010, .115, .050), 'Roughness': .10, 'Coat Weight': .8, 'Coat Roughness': .04, 'Emission Color': (.03, .42, .15, 1), 'Emission Strength': .16}).outputs[0]); M['jade'] = m
    # a stone counter seventy years old: grey veins, the polish gone where hands and coins have crossed it
    m, g = C.material('marble'); p = g.pos(); x, y, z = g.xyz(p); n = g.noise(p, 2.2, 6, .62, dist=1.6); v = g.m('ABSOLUTE', g.m('SUBTRACT', g.noise(g.vm('MULTIPLY', p, (1, 2.4, 1)), 2.6, 7, .60, dist=2.2), .5)); vein = g.rng(v, .030, .0, smooth=True); fine = g.rng(g.m('ABSOLUTE', g.m('SUBTRACT', g.noise(p, 7.5, 5, .6, dist=1.4), .5)), .018, .0, 0, .5)
    wear = g.m('MULTIPLY', g.rng(g.m('ADD', y, g.m('MULTIPLY', g.m('SUBTRACT', n, .5), .30)), .02, -.26, smooth=True), g.rng(g.noise(p, 5, 5, .7), .30, .62)); scr = g.rng(g.noise(g.vm('MULTIPLY', p, (9, 160, 1)), 1.0, 3, .6), .66, .72, 0, .6); spot = g.rng(g.noise(p, 24, 4, .7), .66, .74, 0, .45); c = g.mix(g.rng(n, .32, .68), (.335, .300, .225), (.235, .215, .165)); c = g.mix(g.m('MULTIPLY', vein, .75), c, (.085, .078, .066)); c = g.mix(fine, c, (.12, .11, .09)); c = g.mix(g.m('MULTIPLY', wear, .5), c, (.17, .145, .10)); c = g.mix(spot, c, (.10, .075, .045))
    g.out(g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': g.m('ADD', g.m('ADD', .13, g.m('MULTIPLY', wear, .30)), g.m('MULTIPLY', scr, .22)), 'Coat Weight': g.m('SUBTRACT', .45, g.m('MULTIPLY', wear, .45)), 'Coat Roughness': .06, 'Normal': bump(g, g.m('ADD', g.m('MULTIPLY', scr, -.5), g.noise(p, 60, 4, .6)), .10, .0006, soft(g, .002))}).outputs[0]); M['marble'] = m
CW, CH, CT = .187, .083, .00032      # a punched card
ROWS = 'Hamburg;12.0|Bulawayo;8.9|Palembang;38.8|St. John\'s;15.2|Cracow;12.6|Bridgetown;26.9|Istanbul;6.2|Roseau;34.4|Conakry;31.2|Istanbul;23.0'.split('|')
def card(b, M, seed=0, c='manila', full=True, t=CT):
    """Stands on its long edge, face to -y; the upper left corner is cut. full: with its holes and the row printed along the top."""
    a = CW / 2; P = [(-a, 0), (a, 0), (a, CH), (-a + .008, CH), (-a, CH - .013)]; b.M = M; A, B = [[(x, y, z) for x, z in P] for y in (0, t)]; b.face(b.verts(A), c); b.face(b.verts(B[::-1]), c); [b.quad(A[i], A[(i + 1) % 5], B[(i + 1) % 5], B[i], c) for i in range(5)]
    if not full: return
    r = random.Random(seed); q = ROWS[seed % len(ROWS)]; w, x0 = .00221, -a + .0065
    for i in range(80):
        if i >= len(q) and not (40 <= i < 40 + len(q)) and r.random() > .10: continue
        for j in r.sample(range(12), r.choice((1, 1, 2))): x, z = x0 + w * i, .0045 + .00635 * j; b.nquad((x - .00072, -.0002, z), (x + .00072, -.0002, z), (x + .00072, -.0002, z + .0034), (x - .00072, -.0002, z + .0034), 'hole')
    label(b, M, q, x0 + .024, CH - .0048, .0052, -.0003, 'silkk', bold=.02, track=.30)
FLAT = Matrix.Rotation(-math.pi / 2, 4, 'X')      # a card lying on its back, its top edge away from you
def deck(b, M, n, r, c='manila', band=True, seed=0):
    """n cards squared up by hand, a rubber band round them; somebody drew a line across the edges, to see at once when they are out of order."""
    t = .0016
    for i in range(int(n * CT / t)): b.M = M @ T(r.uniform(-.0011, .0011), -CH / 2 + r.uniform(-.0011, .0011), t * i, r.uniform(-.5, .5)) @ FLAT; a = CW / 2; P = [(-a, 0), (a, 0), (a, CH), (-a + .008, CH), (-a, CH - .013)]; A, B = [[(x, y, z) for x, z in P] for y in (-t * .86, 0)]; b.face(b.verts(A), c); [b.quad(A[k], A[(k + 1) % 5], B[(k + 1) % 5], B[k], c) for k in range(5)]
    H = int(n * CT / t) * t; card(b, M @ T(0, -CH / 2, H + .0004, .8) @ FLAT, seed, c); b.M = M; [b.nquad((x, -CH / 2 - .0016, z), (x + .0016, -CH / 2 - .0016, z), (x + .0016 + .004, -CH / 2 - .0016, z + t * .8), (x + .004, -CH / 2 - .0016, z + t * .8), 'bandb') for i in range(int(H / t)) for z, x in ((t * i, -.052 + .0040 * i),)]
    if band: b.bx(.030, .0325, -CH / 2 - .0022, CH / 2 + .0022, -.0002, H + .0016, 'bandr')
def fan(b, M, n, da, r, seed=0):
    """Cards spread in the hand and laid down."""
    for i in range(n): a = (i - (n - 1) / 2) * da; card(b, M @ T(0, -.30, .0004 + .0009 * i, -a) @ T(0, .30 - CH / 2) @ FLAT, seed + i, 'manilap' if i == n - 3 else 'manilag' if i == 1 else 'manila')
def banker(k, F, L=.25, H=.385, side=1, power=5, turn=0):
    """A banker's lamp: brass foot, stem on one side, a green glass trough that is white inside."""
    b = k.b; lathe(b, F, [(0, 0), (.078, 0), (.080, .004), (.078, .010), (.060, .015), (.030, .021), (.018, .030), (0, .030)], 'brass2', 48); x = side * L * .30; lathe(b, F @ T(0, 0, .030), [(.0125, 0), (.0095, .012), (.0065, .020), (.0065, .10), (.0095, .106), (.0065, .112), (0, .112)], 'brass2', 24)
    b.M = F; sweep(b, [(0, 0, .13), (0, .004, H * .62), (0, .020, H * .90), (0, .030, H + .030), (0, .012, H + .062), (0, -.006, H + .056)], .0055, 'brass2', 12, 8); lathe(b, F @ T(0, -.012, H + .046), [(0, .016), (.008, .012), (.011, 0), (.006, -.012), (0, -.012)], 'brass2', 20); k.done('lamp_brass', .0006, smooth=40)
    G = F @ T(0, -.028, H, turn, -14); n, m = 20, 26; pr = lambda e, s: [(s * (.066 + e) * math.cos(math.radians(a)), (.060 + e) * math.sin(math.radians(a)) - .006) for a in np.linspace(-6, 186, n + 1)]; f = lambda u: (1 - max(0, abs(u) - .80) ** 2 * 12.5) ** .5 if abs(u) < 1 else .71; b = k.b; b.M = Matrix()
    for e, mt, inside in ((0.0, 'jade', 0), (-.0035, 'opal2', 1)):
        R = [[G @ Vector((u * L / 2, y * f(u), z * f(u) + .0)) for y, z in pr(e, 1)] for u in np.linspace(-1, 1, m + 1)]; b.loft(R[::-1] if inside else R, mt, False)
        for s, q in ((0, R[0]), (1, R[-1])): b.face(b.verts(q if bool(s) != bool(inside) else q[::-1]), mt)
    k.done('lamp_shade', smooth=50); b = k.b; b.M = F; sweep(b, [(L * .20, -.050, H - .004), (L * .20, -.051, H - .045), (L * .20, -.050, H - .085)], .0008, 'brass2', 6, 4); lathe(b, F @ T(L * .20, -.050, H - .093), [(0, -.005), (.004, -.003), (.0045, .002), (.002, .008), (0, .008)], 'brass2', 14); k.done('lamp_chain', smooth=50)
    k.lamp(tuple(F @ Vector((0, -.030, H - .012))), tuple(F @ Vector((0, -.045, 0))), power, (1, .72, .42), L * .84, .07, glossy=False)
def bundle(b, M, r, n=1, c='slip'):
    """A banded stack of slips."""
    for i in range(n):
        b.M = M @ T(r.uniform(-.003, .003), r.uniform(-.003, .003), .0205 * i, r.uniform(-2, 2)); [b.bx(-.078 + r.uniform(-.0008, .0008), .078, -.036, .036 + r.uniform(-.0008, .0008), .0025 * j, .0025 * j + .0021, c) for j in range(8)]; b.bx(-.014, .014, -.0368, .0368, -.0003, .0204, r.choice(('bandr', 'bandb')))
def counter(k, F, w, h, tall):
    """The counting machine: a lit face of w x h (its lower left at (-w/2, 0)), a hopper on top, slips fanned in the tray below."""
    a, d = w / 2, .26; b = k.b; b.M = F; lo = .055 if tall else .07; prof = [(0, -lo), (0, h + .022), (.06, h + .050), (d, h + .050), (d, -lo)]
    b.loft([[(x, y, z) for y, z in prof] for x in (-a - .030, a + .030)], 'beige', True, True); k.done('note_case', .010, seg=4); b = k.b; b.M = F; [b.bx(*x, -.010, .006, *z, 'blackp') for x, z in (((-a - .014, a + .014), (h, h + .014)), ((-a - .014, a + .014), (-.014, 0)), ((-a - .014, -a), (0, h)), ((a, a + .014), (0, h)))]; k.done('note_bezel', .003)
    k.surface(F, 'machine', [(-a, -.002, h), (a, -.002, h), (a, -.002, 0), (-a, -.002, 0)]); b = k.b; b.M = F if not tall else F @ T(0, .13, -.075); b.bx(-.105, .105, .075, .185, h + .048, h + .056, 'beiged'); [b.bx(*q, .078, .19, h + .05, h + .118, 'smoke') for q in ((-.108, -.104), (.104, .108))]; b.bx(-.104, .104, .186, .190, h + .05, h + .15, 'beiged'); K = b.M; [card(b, K @ T(.0008 * math.sin(i * 2.1), .100 + .0021 * i, h + .0565 + .00095 * i, 0, -15 + .70 * i) @ Matrix.Rotation(math.radians(.32 * (i - 9) + .5 * math.sin(i * 1.7)), 4, 'Y'), i, 'manilap' if i in (9, 17) else 'manila', i < 1, .0007) for i in range(28)]; b.M = K; k.done('hopper', smooth=25)
    label(k.b, F, '朧計数機', -a + .050 if not tall else a - .150, -.036 if not tall else -.032, .017, -.0006, 'silkk'); label(k.b, F, 'ROW COUNTER', a - .055 if not tall else a - .052, -.036 if not tall else -.032, .009, -.0006, 'silkk')      # tall: the receipt stands before the left half; k.done('note_text')
def printer(k, F, w, h, lean=12, back=.10, front=.05):
    """The receipt stands in its printer's slot, leaning back."""
    b = k.b; b.M = F; a = w / 2 + .026; b.loft([[(x, y, z) for y, z in ((-front, 0), (-front, .030), (-.012, .052), (back, .062 if back > .06 else .054), (back, 0))] for x in (-a, a)], 'beiged', True, True); k.done('printer', .005, seg=3); b = k.b; b.M = F; b.bx(-w / 2 - .006, w / 2 + .006, -.006, .010, .050, .0565, 'black'); lathe(b, F @ T(a - .018, -.032 * front / .05, .043, 0, 28), [(0, 0), (.004, 0), (.0035, .003), (0, .004)], 'pilotg', 14); k.done('printer_slot'); G = F @ T(0, 0, .054, 0, -lean); k.surface(G, 'receipt', [(-w / 2, 0, h), (w / 2, 0, h), (w / 2, 0, 0), (-w / 2, 0, 0)], 'paperw')


def build(k, view):
    tall = view == 'port'; own(); Z = Matrix(); r = random.Random(9); Y = .92; B = .92 if not tall else .93
    b = k.b; b.M = Z; b.quad((-4, Y, 0), (4, Y, 0), (4, Y, 3.2), (-4, Y, 3.2), 'tealw'); b.quad((-4, -3, 0), (4, -3, 0), (4, Y, 0), (-4, Y, 0), 'ply'); b.quad((-2.05, -3, 0), (-2.05, Y, 0), (-2.05, Y, 3.2), (-2.05, -3, 3.2), 'tealw'); b.quad((2.05, Y, 0), (2.05, -3, 0), (2.05, -3, 3.2), (2.05, Y, 3.2), 'tealw'); b.quad((-4, Y, 3.0), (4, Y, 3.0), (4, -3, 3.0), (-4, -3, 3.0), 'concd'); k.done('walls')
    b = k.b; b.M = Z
    if not tall:
        for i in range(17): b.cur_seed = i * .37 % 1; x = -2.0 + .25 * i; b.bx(x + .004, x + .246, Y - .016, Y, .80, 1.475, 'oakz')
        [b.bx(x - .030, x + .030, Y - .030, Y, .80, 1.475, 'oakz') for x in (.105, .605, 1.105, 1.605)]; b.cur_seed = .6; b.bx(-2.05, 2.05, Y - .040, Y, 1.470, 1.505, 'oak'); b.bx(-2.05, 2.05, Y - .030, Y, 2.02, 2.05, 'oak'); b.bx(-2.05, 2.05, Y - .016, Y, 2.05, 2.075, 'oak'); k.done('panelling', .003, seg=2)
    # the rates board in its frame
    if tall: x0, x1, z0, z1 = -.442, .442, 1.745, 2.408
    else: x0, x1, z0, z1 = -1.47, .03, .885, 1.8225
    q = .040; b = k.b; b.M = Z; [b.bx(a, c, Y - .055, Y, e, f, 'oak' if i < 2 else 'oakz') for i, (a, c, e, f) in enumerate(((x0 - q, x1 + q, z1, z1 + q), (x0 - q, x1 + q, z0 - q, z0), (x0 - q, x0, z0, z1), (x1, x1 + q, z0, z1)))]; k.done('board_frame', .005, seg=3); b = k.b; b.M = Z; [b.bx(*x, Y - .060, Y - .04, *z, 'brass2') for x, z in (((x0 - .008, x1 + .008), (z1, z1 + .008)), ((x0 - .008, x1 + .008), (z0 - .008, z0)), ((x0 - .008, x0), (z0, z1)), ((x1, x1 + .008), (z0, z1)))]; k.done('board_brass', .001); k.surface(Z, 'board', [(x0, Y - .045, z1), (x1, Y - .045, z1), (x1, Y - .045, z0), (x0, Y - .045, z0)])
    cx = (x0 + x1) / 2; F = T(cx if tall else .80, Y - .012, z1 + .17 if tall else 1.76)      # the bank's name in brass
    raised(k.b, '十億行', F.translation, (1, 0, 0), (0, 0, 1), .15 if tall else .20, 'letc', .012, bold=.012); raised(k.b, 'BILLION ROWS BANK', F.translation - Vector((0, 0, .11 if tall else .15)), (1, 0, 0), (0, 0, 1), .036 if tall else .050, 'letc', .008, bold=.010); k.done('name', smooth=30)
    # counter, and a wooden rail with brass bars at the wicket's sides
    b = k.b; b.M = Z; b.bx(-2.0, 2.0, -.50, .52, B - .035, B, 'marble'); k.done('counter', .008, seg=3); b = k.b; b.M = Z; b.bx(-1.98, 1.98, -.44, .48, 0, B - .035, 'oakz'); k.done('counter_body')
    if tall:
        F = T(0, .10, 1.225); counter(k, F, .506, .316, True); b = k.b; b.M = Z; b.bx(-.25, .25, .13, .36, B, 1.17, 'oak'); b.bx(-.256, .256, .122, .13, B, B + .030, 'oakz'); k.done('plinth', .004); printer(k, T(-.115, .062, B), .155, .2325, 3, .055, .038)
        F = T(.128, .1295, 1.103); b = k.b; b.M = F; b.bx(-.083, .083, -.004, .0, -.030, .030, 'brassp'); [screw(b, F, x, z, .0028, -.004, 'brass2') for x in (-.076, .076) for z in (-.023, .023)]; k.done('plate', .001); raised(k.b, '十億行', F @ Vector((0, -.004, .006)), (1, 0, 0), (0, 0, 1), .034, 'silkk', .0008, bold=.014, track=.16); label(k.b, F, 'BILLION ROWS BANK', 0, -.019, .0088, -.0046, 'silkk', bold=.012, track=.16); k.done('plate_text')
        deck(k.b, T(.150, .042, B, 4), 170, r, seed=3); fan(k.b, T(.155, .034, B + .0555, -5), 4, 2.7, r, 4); k.done('cards', smooth=25)
    else:
        F = T(.345, .16, B + .105, -6); counter(k, F, .46, .2875, False); printer(k, T(.735, .06, B, -12), .185, .2775); banker(k, T(.965, .44, B, -8), .27, .485, 1, 10)
        deck(k.b, T(-.27, .30, B, -5), 125, r, seed=1); deck(k.b, T(-.90, .31, B, 9), 120, r, 'manilag', seed=5); deck(k.b, T(1.02, .20, B, 8), 210, r, seed=7); fan(k.b, T(-.17, .055, B, 6), 7, 6.0, r, 2); bundle(k.b, T(-.065, .33, B, 4), r, 2, 'slip'); k.done('bundles', smooth=25)
        # the tray for your change, a few coins in it
        F = T(.43, -.10, B, -7); b = k.b; b.M = F; b.bx(-.105, .105, -.075, .075, 0, .006, 'oak'); [b.bx(*q, 0, .017, 'oak') for q in ((-.105, .105, -.075, -.066), (-.105, .105, .066, .075), (-.105, -.096, -.066, .066), (.096, .105, -.066, .066))]; k.done('change_tray', .003); b = k.b; b.M = F; b.bx(-.0955, .0955, -.0655, .0655, .006, .009, 'mat2'); [b.box((-.088 + .0088 * i, -.058 + .0097 * j, .0100), (.0030, .0030, .0022), 'mat2') for i in range(21) for j in range(13)]; [lathe(b, F @ T(x, y, .0112 + z, 0, q), [(0, 0), (e, 0), (e, .0017), (e * .93, .0017), (e * .9, .0013), (0, .0013)], c, 36) for x, y, z, q, e, c in ((-.040, .012, 0, 0, .0132, 'coin2'), (-.021, -.008, 0, 0, .0117, 'coin1'), (-.034, .004, .0018, 5, .0117, 'coin1'), (.030, .022, 0, 0, .0113, 'coin2'), (.046, -.024, 0, 0, .0132, 'coin2'))]; k.done('change', smooth=40)
        b = k.b; b.M = T(-.62, .20, B, 3); b.bx(-.17, .17, -.11, .11, 0, .004, 'blotter'); [b.bx(s * .17 - .012, s * .17 + .012, -.112, .112, 0, .006, 'oak') for s in (-1, 1)]; k.done('blotter', .001); b = k.b; card(b, T(-.63, .235, B + .0046, 9) @ T(0, -CH / 2) @ FLAT, 8); k.done('form'); b = k.b; b.M = T(-.50, .17, B + .006, 62); b.tube((-.06, 0, .004), (.055, 0, .004), .0042, 14, 'bake'); b.tube((.055, 0, .004), (.072, 0, .004), .0036, 12, 'brass2', r1=.0006); k.done('pen', smooth=40)
        M_ = T(-1.02, .20, B); lathe(k.b, M_, [(0, 0), (.040, 0), (.042, .004), (.040, .010), (0, .010)], 'blackp', 40); lathe(k.b, M_, [(.038, .013), (.0385, .015), (.034, .030), (.022, .041), (.006, .0455), (.004, .046), (.004, .053), (.0065, .054), (.0065, .057), (0, .058)], 'chrome2', 44); k.done('bell', smooth=40)
    # light: the banker's lamp, a pendant over the wicket, the board's own strip
    if not tall: k.lamp((cx, Y - .30, 2.10), (cx, Y, 1.35), 2.4, (1, .72, .44), 1.3, .08, glossy=False)
    x = .8 if not tall else 0; k.lamp((x, .15, 2.35), (x * .8, .1, B), 11 if not tall else 11, (1, .74, .46), .20, kind='SPOT', spot=95); k.lamp((-.75, .05, 1.95), (-.6, .2, B), 7, (1, .72, .42), .18, kind='SPOT', spot=80); k.lamp((0, -1.9, 2.4), (0, .3, 1.1), 10, (1, .82, .62), 1.8, .8, glossy=False); k.lamp((.80, .35, 2.45), (.80, Y, 1.6), 3.5 if not tall else .5, (1, .74, .46), .6, .1, glossy=False)
    if tall: k.lamp((.15, -.10, 1.30), (.13, .10, .98), 1.5, (1, .72, .42), .22, .05, glossy=True)
