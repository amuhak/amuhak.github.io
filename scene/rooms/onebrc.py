"""Billion Rows Bank (in Japanese the character for row also means bank): one wicket, long after closing. The rates board on the back wall lists cities; on the counter a banknote counter with a lit face, bundles of slips and a receipt printer."""
from kit import *; from rooms.parts import *
def own():
    M = C.MT; timber('oak', (.21, .095, .042), (.10, .040, .016), .30, coat=.6); timber('oakz', (.18, .080, .034), (.085, .034, .014), .38, 'z', coat=.35); plastic('beige', (.42, .37, .27), .42, grain=.25, dirt=.42); plastic('beiged', (.20, .175, .125), .45, grain=.25); plastic('slip', (.56, .53, .44), .85); plastic('slipg', (.36, .45, .37), .85); plastic('bandr', (.46, .04, .03), .7); plastic('bandb', (.05, .12, .30), .7); plastic('tealw', (.045, .105, .095), .75, grain=.2); plastic('blotter', (.03, .085, .055), .9, grain=.4); plastic('marble', (.46, .45, .41), .16, coat=.5); plastic('letc', (.62, .47, .20), .30)
    glow('bulbw', (1, .68, .36), 13); glow('jade', (.10, .60, .30), .9)
def bundle(b, M, r, n=1, c='slip'):
    """A banded stack of slips."""
    for i in range(n):
        b.M = M @ T(r.uniform(-.003, .003), r.uniform(-.003, .003), .0205 * i, r.uniform(-2, 2)); [b.bx(-.078 + r.uniform(-.0008, .0008), .078, -.036, .036 + r.uniform(-.0008, .0008), .0025 * j, .0025 * j + .0021, c) for j in range(8)]; b.bx(-.014, .014, -.0368, .0368, -.0003, .0204, r.choice(('bandr', 'bandb')))
def counter(k, F, w, h, tall):
    """The counting machine: a lit face of w x h (its lower left at (-w/2, 0)), a hopper on top, slips fanned in the tray below."""
    a, d = w / 2, .26; b = k.b; b.M = F; lo = .055 if tall else .07; prof = [(0, -lo), (0, h + .022), (.06, h + .050), (d, h + .050), (d, -lo)]
    b.loft([[(x, y, z) for y, z in prof] for x in (-a - .030, a + .030)], 'beige', True, True); k.done('note_case', .010, seg=4); b = k.b; b.M = F; [b.bx(*x, -.010, .006, *z, 'blackp') for x, z in (((-a - .014, a + .014), (h, h + .014)), ((-a - .014, a + .014), (-.014, 0)), ((-a - .014, -a), (0, h)), ((a, a + .014), (0, h)))]; k.done('note_bezel', .003)
    k.surface(F, 'machine', [(-a, -.002, h), (a, -.002, h), (a, -.002, 0), (-a, -.002, 0)]); b = k.b; b.M = F if not tall else F @ T(0, .13, -.075); b.bx(-.105, .105, .075, .185, h + .048, h + .056, 'beiged'); [b.bx(*q, .078, .19, h + .05, h + .135, 'smoke') for q in ((-.108, -.104), (.104, .108))]; b.bx(-.104, .104, .186, .190, h + .05, h + .15, 'beiged'); [b.bx(-.086 + .0007 * (i % 3), .086, .10 + .0032 * i, .1024 + .0032 * i, h + .056, h + .130, 'slip') for i in range(24)]; k.done('hopper', .0008)
    label(k.b, F, '朧計数機', -a + .050, -.036 if not tall else -.032, .017, -.0006, 'silkk'); label(k.b, F, 'ROW COUNTER', a - .055, -.036 if not tall else -.032, .009, -.0006, 'silkk'); k.done('note_text')
def printer(k, F, w, h):
    """The receipt stands in its printer's slot, leaning back."""
    b = k.b; b.M = F; a = w / 2 + .026; b.loft([[(x, y, z) for y, z in ((-.05, 0), (-.05, .030), (-.012, .052), (.10, .062), (.10, 0))] for x in (-a, a)], 'beiged', True, True); k.done('printer', .005, seg=3); b = k.b; b.M = F; b.bx(-w / 2 - .006, w / 2 + .006, -.006, .010, .050, .0565, 'black'); lathe(b, F @ T(a - .018, -.032, .043, 0, 28), [(0, 0), (.004, 0), (.0035, .003), (0, .004)], 'pilotg', 14); k.done('printer_slot'); G = F @ T(0, 0, .054, 0, -12); k.surface(G, 'receipt', [(-w / 2, 0, h), (w / 2, 0, h), (w / 2, 0, 0), (-w / 2, 0, 0)], 'paperw')


def build(k, view):
    tall = view == 'port'; own(); Z = Matrix(); r = random.Random(9); Y = .92; B = .92 if not tall else .93
    b = k.b; b.M = Z; b.quad((-4, Y, 0), (4, Y, 0), (4, Y, 3.2), (-4, Y, 3.2), 'tealw'); b.quad((-4, -3, 0), (4, -3, 0), (4, Y, 0), (-4, Y, 0), 'ply'); b.quad((-2.05, -3, 0), (-2.05, Y, 0), (-2.05, Y, 3.2), (-2.05, -3, 3.2), 'tealw'); b.quad((2.05, Y, 0), (2.05, -3, 0), (2.05, -3, 3.2), (2.05, Y, 3.2), 'tealw'); b.quad((-4, Y, 3.0), (4, Y, 3.0), (4, -3, 3.0), (-4, -3, 3.0), 'concd'); k.done('walls')
    # the rates board in its frame
    if tall: x0, x1, z0, z1 = -.442, .442, 1.745, 2.408
    else: x0, x1, z0, z1 = -1.47, .03, .885, 1.8225
    q = .040; b = k.b; b.M = Z; [b.bx(a, c, Y - .055, Y, e, f, 'oak' if i < 2 else 'oakz') for i, (a, c, e, f) in enumerate(((x0 - q, x1 + q, z1, z1 + q), (x0 - q, x1 + q, z0 - q, z0), (x0 - q, x0, z0, z1), (x1, x1 + q, z0, z1)))]; k.done('board_frame', .005, seg=3); b = k.b; b.M = Z; [b.bx(*x, Y - .060, Y - .04, *z, 'brass2') for x, z in (((x0 - .008, x1 + .008), (z1, z1 + .008)), ((x0 - .008, x1 + .008), (z0 - .008, z0)), ((x0 - .008, x0), (z0, z1)), ((x1, x1 + .008), (z0, z1)))]; k.done('board_brass', .001); k.surface(Z, 'board', [(x0, Y - .045, z1), (x1, Y - .045, z1), (x1, Y - .045, z0), (x0, Y - .045, z0)])
    cx = (x0 + x1) / 2; F = T(cx if tall else .92, Y - .012, z1 + .17 if tall else 1.73)      # the bank's name in brass
    raised(k.b, '十億行', F.translation, (1, 0, 0), (0, 0, 1), .15 if tall else .20, 'letc', .012, bold=.012); raised(k.b, 'BILLION ROWS BANK', F.translation - Vector((0, 0, .11 if tall else .15)), (1, 0, 0), (0, 0, 1), .036 if tall else .050, 'letc', .008, bold=.010); k.done('name', smooth=30)
    # counter, and a wooden rail with brass bars at the wicket's sides
    b = k.b; b.M = Z; b.bx(-2.0, 2.0, -.50, .52, B - .035, B, 'marble'); k.done('counter', .008, seg=3); b = k.b; b.M = Z; b.bx(-1.98, 1.98, -.44, .48, 0, B - .035, 'oakz'); k.done('counter_body')
    if tall:
        F = T(0, .10, 1.225); counter(k, F, .506, .316, True); b = k.b; b.M = Z; b.bx(-.25, .25, .11, .36, B, 1.17, 'oak'); k.done('plinth', .004); printer(k, T(-.115, -.085, B), .155, .2325); [bundle(k.b, T(.125, -.02, B, 80 + 6 * i), r, n) for i, n in ((0, 5),)]; bundle(k.b, T(.215, -.04, B, 95), r, 3, 'slipg'); k.done('bundles')
    else:
        F = T(.345, .16, B + .105, -6); counter(k, F, .46, .2875, False); printer(k, T(.735, .06, B, -12), .185, .2775); [bundle(k.b, T(x, y, B, a), r, n, c) for x, y, a, n, c in ((-.13, .30, 6, 2, 'slip'), (-.33, .32, -4, 1, 'slipg'), (-.12, .17, -8, 1, 'slip'), (-.90, .30, 10, 1, 'slip'), (1.02, .30, -14, 6, 'slip'), (1.06, .20, 8, 4, 'slipg'))]; k.done('bundles')
        b = k.b; b.M = T(-.56, .22, B, 3); b.bx(-.17, .17, -.11, .11, 0, .004, 'blotter'); [b.bx(s * .17 - .012, s * .17 + .012, -.112, .112, 0, .006, 'oak') for s in (-1, 1)]; k.done('blotter', .001); b = k.b; b.M = T(-.54, .22, B + .0045, 9); b.bx(-.09, .09, -.055, .055, 0, .0006, 'slip'); [b.bx(-.075, .06 - .02 * (i % 3), .035 - .016 * i, .0365 - .016 * i, .0006, .0008, 'silkk') for i in range(5)]; k.done('form'); b = k.b; b.M = T(-.43, .19, B + .006, 62); b.tube((-.06, 0, .004), (.055, 0, .004), .0042, 14, 'bake'); b.tube((.055, 0, .004), (.072, 0, .004), .0036, 12, 'brass2', r1=.0006); k.done('pen', smooth=40)
        M_ = T(-1.02, .20, B); lathe(k.b, M_, [(0, 0), (.040, 0), (.042, .004), (.040, .010), (0, .010)], 'blackp', 40); lathe(k.b, M_, [(.038, .013), (.0385, .015), (.034, .030), (.022, .041), (.006, .0455), (.004, .046), (.004, .053), (.0065, .054), (.0065, .057), (0, .058)], 'chrome2', 44); k.done('bell', smooth=40)
    # light: a banker's lamp out of view to the left, a pendant, the board's own strip
    if not tall: k.lamp((cx, Y - .30, 2.10), (cx, Y, 1.35), 3.0, (1, .72, .44), 1.3, .08, glossy=False)
    x = 1.0 if not tall else 0; k.lamp((x, .15, 2.35), (x * .8, .1, B), 18 if not tall else 15, (1, .74, .46), .20, kind='SPOT', spot=95); k.lamp((-.75, .05, 1.95), (-.6, .2, B), 7, (1, .72, .42), .18, kind='SPOT', spot=80); k.lamp((0, -1.9, 2.4), (0, .3, 1.1), 12, (1, .82, .62), 1.8, .8, glossy=False); k.lamp((.95, .35, 2.45), (.95, Y, 1.6), 3.5 if not tall else .5, (1, .74, .46), .6, .1, glossy=False)
