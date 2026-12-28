"""A drinks machine: twenty-seven sample cans and bottles behind glass, each with its price and button, and the parts that take the money. Front at y = 0, foot at z = 0, 1 m wide, 1.83 m tall."""
from kit import *
ROWS = ((0, 1, 2, 17, 13, 3, 14, 4, 12), (5, 10, 12, 15, 14, 4, 11, 16, 8), (6, 9, 8, 6, 7, 9, 8, 16, 11))      # labels in scene/art/drinks.png
PET = {0: (.10, .26, .06), 1: (.52, .62, .66), 2: (.34, .12, .025), 17: (.28, .06, .02), 13: (.36, .17, .04), 3: (.12, .42, .62), 14: (.03, .008, .004), 4: (.06, .42, .16), 12: (.20, .05, .26)}
def own():
    A = f'{ROOT}/scene/art'; picture('drinks', f'{A}/drinks.png', .28); picture('prices', f'{A}/prices.png', emit=.62); picture('vendart', f'{A}/vendart.png', .22, k=.9)
    paint('vbody', (.56, .55, .50), .30, (.30, .29, .27), coat=.35, dirt=.42, grain=.05); plastic('vin', (.62, .62, .58), .5); plastic('capw', (.70, .70, .68), .35); plastic('inkt', (.012, .085, .085), .5); plastic('inkr', (.52, .03, .015), .45); plastic('inkb', (.02, .11, .40), .45); plastic('btn', (.60, .60, .56), .25, coat=.5); plastic('gasket', (.012, .012, .013), .55)
    glow('ledg', (.12, 1, .42), 2.6); glow('ledr', (1, .07, .03), 3); glow('ledb', (.12, .45, 1), 2.4); glow('digit', (.25, 1, .50), 3.2); glow('head2', (1, .94, .82), .72)
    for i, c in PET.items(): C.MT[f'pet{i}'] = pbr(f'pet{i}', c, .06, .5)
def wrap(b, M, r, z0, z1, i, n=40):
    """A label once round, its front towards the viewer."""
    c, j = i % 6, i // 6; P = lambda k, z: M @ Vector((r * math.sin(math.tau * (k / n - .5)), -r * math.cos(math.tau * (k / n - .5)), z)); K = b.M; b.M = Matrix(); o = [b.verts([P(k, z) for z in (z0, z1)]) for k in range(n + 1)]; v0, v1 = 1 - (j + .995) / 3, 1 - (j + .005) / 3
    for k in range(n): b.face((o[k][0], o[k + 1][0], o[k + 1][1], o[k][1]), 'drinks', [((c + k / n) / 6, v0), ((c + (k + 1) / n) / 6, v0), ((c + (k + 1) / n) / 6, v1), ((c + k / n) / 6, v1)])
    b.M = K
def can(b, M, i, r=.0262, h=.108):
    lathe(b, M, [(0, .003), (r * .72, .003), (r * .80, 0), (r * .98, .007)], 'alu', 36); wrap(b, M, r, .007, h - .011, i); lathe(b, M, [(r, h - .011), (r * .86, h - .0015), (r * .87, h), (r * .82, h), (r * .80, h - .004), (0, h - .004)], 'alu', 36)
def bottle(b, M, i, r=.0268, h=.160):
    m = f'pet{i}'; lathe(b, M, [(0, .004), (r * .6, .002), (r * .86, 0), (r, .008), (r, .020), (r * .94, .023), (r * .99, .026)], m, 40); wrap(b, M, r, .026, .114, i); lathe(b, M, [(r, .114), (r * .95, .117), (r * .97, .121), (r * .82, .132), (r * .52, .142), (r * .46, .145)], m, 40); lathe(b, M, [(r * .46, .145), (r * .60, .1455), (r * .60, .1475), (r * .52, .148)], 'capw', 30); lathe(b, M, [(r * .55, .148), (r * .55, h - .001), (r * .50, h), (0, h)], 'capw', 30)
    K = b.M; b.M = M; [b.box((r * .56 * math.cos(t), r * .56 * math.sin(t), .1535), (.0007, .0007, .009), 'vin', t) for t in (k * math.tau / 26 for k in range(26))]; b.M = K
def vending(k, F):
    W = .50; X0, X1, Z0, Z1 = -.452, .452, .790, 1.588; b = k.b; b.M = F
    # cabinet, and the door that carries everything else
    b.bx(-W, W, .150, .76, .055, 1.83, 'vbody'); b.bx(-.47, .47, .10, .72, 0, .055, 'black'); k.done('vend_box', .012, seg=3); b = k.b; b.M = F; b.bx(-W + .006, W - .006, .138, .152, .062, 1.823, 'gasket'); k.done('vend_seam')
    b = k.b; b.M = F
    for x0, x1, z0, z1 in ((-W, X0 - .014, .06, 1.826), (X1 + .014, W, .06, 1.826), (X0 - .014, X1 + .014, Z1 + .014, 1.826), (X0 - .014, X1 + .014, .06, Z0 - .014)): b.bx(x0, x1, 0, .14, z0, z1, 'vbody')
    k.done('vend_door', .009, seg=3); b = k.b; b.M = F
    R = lambda e, y: [(X0 - e, y, Z0 - e), (X1 + e, y, Z0 - e), (X1 + e, y, Z1 + e), (X0 - e, y, Z1 + e)]; b.loft([R(.0145, .004), R(.0145, -.005), R(.004, -.005), R(0, .002), R(0, .02)], 'gasket', True); b.nquad(*[(x, .004, z) for x, z in ((X0, Z0), (X1, Z0), (X1, Z1), (X0, Z1))], 'smoke'); k.done('vend_frame', smooth=50)
    # the show case
    b = k.b; b.M = F; b.nquad((X0, .137, Z0), (X1, .137, Z0), (X1, .137, Z1), (X0, .137, Z1), 'vin'); b.quad((X0, .137, Z0), (X0, .02, Z0), (X0, .02, Z1), (X0, .137, Z1), 'vin'); b.quad((X1, .02, Z0), (X1, .137, Z0), (X1, .137, Z1), (X1, .02, Z1), 'vin'); b.quad((X0, .02, Z1), (X1, .02, Z1), (X1, .137, Z1), (X0, .137, Z1), 'vin'); k.done('vend_case')
    p, cw = (Z1 - Z0) / 3, (X1 - X0) / 9; b = k.b
    for j in range(3):
        z = Z1 - (j + 1) * p; b.M = F; b.bx(X0, X1, .022, .137, z + .080, z + .086, 'vin'); b.bx(X0, X1, .014, .024, z, z + .086, 'alu'); b.face(b.verts([(X0, .0135, z + .028), (X1, .0135, z + .028), (X1, .0135, z + .084), (X0, .0135, z + .084)]), 'prices', [(0, 1 - (j + 1) / 3), (1, 1 - (j + 1) / 3), (1, 1 - j / 3), (0, 1 - j / 3)])
        for i in range(9):
            x = X0 + (i + .5) * cw; out = (j, i) in ((0, 6), (2, 4)); b.M = F; b.bx(x - .032, x + .032, .006, .015, z + .004, z + .024, 'btn'); b.bx(x - .026, x + .026, .0050, .0062, z + .008, z + .020, 'ledr' if out else 'ledg' if (i + j) % 5 else 'btn')
            n = ROWS[j][i]; M = F @ T(x, .078, z + .086, random.Random(i * 7 + j).uniform(-9, 9))
            if j == 0: bottle(b, M @ Matrix.Scale(1.06, 4), n)
            elif j == 1: can(b, M, n, .0315, .130) if i < 6 else can(b, M, n, .0305, .122)
            else: can(b, M, n, .0300, .118)
    k.done('vend_goods', smooth=40)
    b = k.b; b.M = F; [b.tube((X0 + .012, .030, Z1 - (j + 1) * p + .092), (X0 + .012, .030, Z1 - j * p - .006), .0045, 10, 'tubec') for j in range(3)]; [b.tube((X1 - .012, .030, Z1 - (j + 1) * p + .092), (X1 - .012, .030, Z1 - j * p - .006), .0045, 10, 'tubec') for j in range(3)]; k.done('vend_tubes')
    [k.lamp(F @ Vector((0, .026, Z1 - j * p - .008)), F @ Vector((0, .10, Z1 - j * p - .16)), 1.15, (1, .95, .84), .86, .012, glossy=False) for j in range(3)]
    # lit head
    b = k.b; b.M = F; b.bx(-.462, .462, -.007, .004, 1.632, 1.796, 'alu'); b.nquad((-.452, -.0085, 1.642), (.452, -.0085, 1.642), (.452, -.0085, 1.786), (-.452, -.0085, 1.786), 'head2'); label(b, F, 'おぼろドリンク', -.115, 1.716, .082, -.0092, 'inkt', bold=.012); label(b, F, 'つめたい', .335, 1.747, .040, -.0092, 'inkb', bold=.014); label(b, F, 'あたたかい', .335, 1.688, .040, -.0092, 'inkr', bold=.014); b.M = F; b.bx(-.452, .452, -.0092, -.0086, 1.645, 1.655, 'inkt'); k.done('vend_head')
    # picture on the lower door
    b = k.b; b.M = F; b.bx(-.452, .152, -.003, .002, .452, .764, 'alu'); b.nquad((-.448, -.0036, .456), (.148, -.0036, .456), (.148, -.0036, .760), (-.448, -.0036, .760), 'vendart'); [screw(b, F, x, z, .004, -.003) for x in (-.440, .140) for z in (.464, .752)]; k.done('vend_art')
    # money
    b = k.b; b.M = F; b.bx(.180, .452, -.004, .002, .330, .764, 'steel'); k.done('vend_plate', .003); b = k.b; b.M = F; y = -.0045
    b.bx(.196, .330, y - .004, y, .700, .744, 'black'); label(b, F, '120', .285, .722, .034, y - .0046, 'digit'); b.M = F; label(b, F, '円', .345, .722, .020, y - .0004, 'silkk'); lathe(b, F @ T(.420, y, .722) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.007, 0), (.006, .004), (0, .005)], 'ledg', 18)
    b.M = F; b.bx(.196, .330, y - .010, y, .628, .680, 'blackp'); b.bx(.206, .320, y - .0106, y - .0095, .650, .656, 'black'); [b.bx(.222 + .022 * i, .236 + .022 * i, y - .0108, y - .010, .636, .640, 'ledg') for i in range(4)]; label(b, F, '千円', .263, .669, .013, y - .0104, 'silk')
    lathe(b, F @ T(.392, y, .652) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, .0), (.030, 0), (.030, .004), (.026, .007), (.012, .0075), (.010, .004), (0, .004)], 'chrome2', 40); b.M = F; b.bx(.3905, .3935, y - .0092, y - .002, .638, .666, 'black'); label(b, F, '硬貨', .392, .608, .015, y - .0004, 'silkk')
    lathe(b, F @ T(.392, y, .560) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.021, 0), (.021, .003), (.015, .005), (.015, .013), (.012, .015), (0, .015)], 'chrome2', 34); b.M = F; b.bx(.389, .395, y - .026, y - .010, .538, .582, 'chrome2'); label(b, F, '返却', .392, .526, .015, y - .0004, 'silkk')
    b.M = F; b.bx(.200, .326, y - .007, y, .500, .604, 'blackp'); lathe(b, F @ T(.263, y - .0072, .558) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(.030, 0), (.030, .0008), (.027, .0008), (.027, 0)], 'ledb', 44); label(b, F, 'IC', .263, .558, .024, y - .0076, 'silk'); label(b, F, 'タッチ', .263, .514, .013, y - .0076, 'silk')
    b.M = F; b.bx(.232, .400, y - .010, y, .350, .356, 'chrome2'); b.bx(.232, .400, y - .010, y, .448, .454, 'chrome2'); [b.bx(x - .003, x + .003, y - .010, y, .350, .454, 'chrome2') for x in (.235, .397)]; b.bx(.238, .394, y - .001, y, .356, .448, 'black'); b.quad((.238, y - .009, .372), (.394, y - .009, .372), (.394, y - .001, .446), (.238, y - .001, .446), 'smoke'); label(b, F, 'おつり', .316, .470, .017, y - .0004, 'silkk'); [screw(b, F, x, z, .004, -.004) for x in (.190, .442) for z in (.340, .754)]; k.done('vend_money', .0008)
    # where the drink falls
    b = k.b; b.M = F; b.bx(-.400, .100, -.006, .002, .160, .400, 'iron'); k.done('vend_mouth', .006, seg=3); b = k.b; b.M = F; b.bx(-.380, .080, -.0068, -.006, .180, .352, 'black'); b.quad((-.378, -.020, .196), (.078, -.020, .196), (.078, -.008, .350), (-.378, -.008, .350), 'smoke'); b.bx(-.378, .078, -.024, -.017, .186, .200, 'chrome2'); [b.bx(x - .004, x + .004, -.020, -.006, .186, .352, 'blackp') for x in (-.380, .080)]; b.bx(-.210, -.090, -.024, -.014, .286, .318, 'alu'); label(b, F, '取出口', -.150, .377, .024, -.0066, 'silk'); label(b, F, '押', -.150, .302, .018, -.0246, 'silkk'); k.done('vend_flap', .001)
    # louvres, lock, stickers
    b = k.b; b.M = F; [b.quad((-.44, .000, .078 + .013 * i), (.44, .000, .078 + .013 * i), (.44, -.007, .072 + .013 * i), (-.44, -.007, .072 + .013 * i), 'iron') for i in range(5)]; b.bx(-.445, .445, -.0006, .002, .066, .144, 'black'); M = F @ T(.476, 0, 1.16) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, M, [(0, 0), (.015, 0), (.015, .003), (.009, .004), (.009, .002), (0, .002)], 'chrome2', 30); b.M = F; b.bx(.4745, .4775, -.0045, -.002, 1.150, 1.170, 'black')
    b.bx(.196, .300, -.0008, .0, .216, .292, 'paperw'); label(b, F, '節電中', .248, .268, .024, -.0012, 'inkt', bold=.012); label(b, F, 'ご協力ください', .248, .238, .011, -.0012, 'silkk'); b.M = F; b.bx(.330, .440, -.0008, .0, .200, .262, 'yellowp'); label(b, F, 'No. 0417', .385, .242, .016, -.0012, 'silkk'); label(b, F, '故障のとき 係員へ', .385, .216, .0095, -.0012, 'silkk'); k.done('vend_small')
    k.lamp(F @ Vector((0, -.05, 1.25)), F @ Vector((0, -2, .7)), 14, (1, .84, .62), .85, .8, glossy=False)
