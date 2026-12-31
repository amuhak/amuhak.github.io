"""Things on benches, shelves and walls, shared by the rooms. Every function draws into k.b (or finishes its own object) at matrix M."""
from kit import *; import kit
def screwdriver(k, M, c='redp', L=.20, r=.012):
    """Hangs handle up; origin at the top of the handle."""
    b = k.b; lathe(b, M, [(0, 0), (r * .7, -.001), (r, -.008), (r * .95, -.03), (r * 1.05, -.06), (r * .8, -.085), (r * .62, -.092), (0, -.092)], c, 20)
    b.M = M; [b.box((r * math.cos(t), r * math.sin(t), -.036), (.003, .003, .05), 'blackp', t) for t in (i * math.pi / 4 for i in range(8))]; b.tube((0, 0, -.092), (0, 0, -L + .012), .0032, 10, 'chrome2'); b.box((0, 0, -L + .006), (.0065, .0022, .014), 'steel')
def pliers(k, M, c='redp', s=1.0, nose=.055):
    b = k.b; b.M = M @ Matrix.Scale(s, 4)
    for q in (-1, 1):
        sweep(b, [(q * .003, 0, -.055), (q * .016, 0, -.075), (q * .022, 0, -.115), (q * .013, 0, -.165)], lambda t: .0058 + .0012 * math.sin(t * 3.1), c, 10, 6); b.loft([[(q * x, y, z) for x, y in ((0, -.004), (w, -.004), (w, .004), (0, .004))] for z, w in ((0, .002), (-nose * .5, .0055), (-nose, .010), (-nose - .012, .008))], 'steel', True, True)
    b.M = M @ Matrix.Scale(s, 4) @ Matrix.Translation((0, -.004, -nose)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); b.revolve([(0, 0), (.008, 0), (.007, .003), (0, .003)], 18, 'chrome2', 'Z')
def coil(k, M, c, R=.05, r=.0028, n=5, seed=0):
    """A hank of cable on a hook, tied at the top."""
    rd = random.Random(seed); b = k.b; b.M = M
    for i in range(n): q, h, o = R * rd.uniform(.86, 1.08), rd.uniform(1.25, 1.5), rd.uniform(-.01, .004); sweep(b, [(q * math.sin(t) * (1 + .05 * math.sin(3 * t + i)), o + .004 * math.sin(2 * t + i), -q * h + q * h * math.cos(t)) for t in (j * math.tau / 14 for j in range(15))], r, c, 6, 3, False)
    b.box((0, -.002, -.012), (.014, .02, .012), 'blackp')
def spool(k, M, c, R=.036, w=.045):
    """Wire reel, axis along x."""
    b = k.b; M = M @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    for z in (-w / 2, w / 2 - .003): lathe(b, M @ Matrix.Translation((0, 0, z)), [(.009, 0), (R, 0), (R, .003), (.009, .003), (.009, 0)], 'greyp', 28)
    n = 9; lathe(b, M, [(.012, -w / 2 + .004)] + [(R * .80 + (.0012 if i % 2 else 0), -w / 2 + .004 + (w - .008) * i / (2 * n)) for i in range(2 * n + 1)] + [(.012, w / 2 - .004)], c, 28)
def drawers(k, M, nx, nz, w, h, d, body='navy', face='clearp', seed=0):
    """Parts cabinet, front at y = 0, foot at z = 0."""
    b = k.b; b.M = M; rd = random.Random(seed); t = .006; W, H = nx * w + 2 * t, nz * h + 2 * t; b.bx(-W / 2, W / 2, .012, d, 0, H, body); [b.bx(a, c, 0, .012, e, f, body) for a, c, e, f in ((-W / 2, W / 2, 0, t), (-W / 2, W / 2, H - t, H), (-W / 2, -W / 2 + t, 0, H), (W / 2 - t, W / 2, 0, H))]
    for i in range(nx):
        for j in range(nz):
            x, z = -W / 2 + t + (i + .5) * w, t + (j + .5) * h; o = -rd.choice((0, 0, 0, 0, 0, .004, .02)); b.bx(x - w / 2 + .0015, x + w / 2 - .0015, o, .011, z - h / 2 + .0015, z + h / 2 - .0015, face); b.bx(x - w * .22, x + w * .22, o - .008, o, z - h * .36, z - h * .22, face)
            if rd.random() < .8: b.bx(x - w * .34, x + w * .34, o - .0006, o, z + h * .02, z + h * .36, 'paperw'); [b.bx(x - w * .28, x - w * .28 + w * rd.uniform(.25, .52), o - .0009, o - .0006, z + h * q, z + h * (q + .05), 'silkk') for q in (.10, .22)]
def jar(k, M, c='yellowp', R=.03, H=.075, seed=0):
    b = k.b; lathe(b, M, [(0, 0), (R, 0), (R, H * .86), (R * .82, H), (0, H)], 'smoke', 24); lathe(b, M, [(0, H), (R * .9, H), (R * .9, H + .014), (0, H + .014)], 'iron', 24); rd = random.Random(seed); b.M = M
    for i in range(46): q, a, z = R * .82 * math.sqrt(rd.random()), rd.random() * 7, .005 + H * .55 * rd.random(); v = Vector((rd.gauss(0, 1), rd.gauss(0, 1), rd.gauss(0, .5))).normalized() * .005; p = Vector((q * math.cos(a), q * math.sin(a), z)); b.tube(p - v, p + v, .0022, 6, c)
def resistor(k, M, seed=0):
    b = k.b; b.M = M; b.tube((-.018, 0, .0022), (.018, 0, .0022), .00035, 5, 'solder'); rd = random.Random(seed); b.tube((-.0035, 0, .0022), (.0035, 0, .0022), .0014, 10, 'kraft'); [b.tube((x - .0004, 0, .0022), (x + .0004, 0, .0022), .00150, 10, rd.choice(('redp', 'yellowp', 'bluep', 'blackp', 'greenp'))) for x in (-.002, -.0008, .0004, .0022)]
def board(k, M, w=.16, d=.10, seed=0):
    """A populated circuit board lying flat."""
    M = M @ T(0, 0, -.0032); b = k.b; b.M = M; rd = random.Random(seed); b.bx(-w / 2, w / 2, -d / 2, d / 2, .004, .0056, 'pcb')
    for i in range(int(w * d * 2600)):
        x, y, q = rd.uniform(-w / 2 + .012, w / 2 - .012), rd.uniform(-d / 2 + .01, d / 2 - .01), rd.random()
        if q < .38: a, c = rd.choice(((.007, .004), (.010, .0045), (.0045, .0045))); b.bx(x - a, x + a, y - c, y + c, .0056, .0088, 'silkk'); [b.bx(x - a + j * .00254 - .0003, x - a + j * .00254 + .0003, y - c - .0015, y + c + .0015, .0056, .0066, 'solder') for j in range(1, int(2 * a / .00254) + 1)]
        elif q < .55: lathe(b, M @ Matrix.Translation((x, y, .0056)), [(0, 0), (.0032, 0), (.0032, .009), (.0028, .0096), (0, .0094)], rd.choice(('bluep', 'blackp', 'navy')), 14)
        else: b.tube((x - .003, y, .0068), (x + .003, y, .0068), .0011, 7, rd.choice(('kraft', 'orangep', 'bluep')))
    [lathe(b, M @ Matrix.Translation((x, y, .0056)), [(0, 0), (.003, 0), (.003, .001), (.0016, .001), (.0016, .0004), (0, .0004)], 'solder', 12) for x in (-w / 2 + .006, w / 2 - .006) for y in (-d / 2 + .006, d / 2 - .006)]
def mug(k, M, c='cream', R=.038, H=.088):
    lathe(k.b, M, [(0, 0), (R * .9, 0), (R, .006), (R, H), (R - .004, H), (R - .005, .012), (0, .010)], c, 36); lathe(k.b, M, [(0, H * .8), (R - .0045, H * .8)], 'coffee', 30); k.b.M = M; sweep(k.b, [(R - .002, 0, H * .82), (R + .024, 0, H * .78), (R + .026, 0, H * .38), (R - .002, 0, H * .22)], .0052, c, 10, 7, False)
def carton(k, M, w, d, h, c='kraft', word=None):
    b = k.b; b.M = M; b.bx(-w / 2, w / 2, 0, d, 0, h, c); b.bx(-w / 2 - .0006, w / 2 + .0006, -.0006, .0, h * .80, h, 'paperw')
    if word: label(b, M, word, 0, h * .40, min(h * .30, w * .8 / C.text_w(word, .01)), -.0008, 'silkk')
