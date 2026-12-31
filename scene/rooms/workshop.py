"""Back Propagation: a repair bench. The scope takes the drawing, ten cards are the hidden layer, ten glow tubes are the answer.
Wide: the card rack stands beside the scope. Tall: it stands underneath."""
from kit import *; from rooms.parts import *; from rooms import views
RAIN = ('brownp', 'redp', 'orangep', 'yellowp', 'greenp', 'bluep', 'violetp', 'greyp', 'whitep', 'blackp')      # the resistor color code, 0 to 9
def own():
    M = C.MT; plastic('brownp', (.10, .04, .015), .34); plastic('violetp', (.16, .04, .28), .34); plastic('coffee', (.02, .009, .004), .08); plastic('mat', (.018, .085, .062), .55, grain=.2); picture('digits', f'{ROOT}/scene/art/digits.jpg', .7, k=.74); picture('outside', views.path('workshop'), emit=1.0); paint('panel', (.15, .165, .155), .42, None, grain=.10, dirt=.45)
    m, g = C.material('pcb'); x, y, z = g.xyz(g.pos()); a = g.m('LESS_THAN', g.m('FRACT', g.m('MULTIPLY', g.m('ADD', x, g.m('MULTIPLY', .004, g.m('FLOOR', g.m('MULTIPLY', y, 90)))), 260)), .30); n = g.m('GREATER_THAN', g.noise(g.pos(), 55, 2, .5), .5); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(g.m('MULTIPLY', a, n), (.008, .075, .035), (.03, .20, .09)), 'Roughness': .28, 'Coat Weight': .5}).outputs[0]); M['pcb'] = m
    m, g = C.material('peg'); x, y, z = g.xyz(g.pos()); f = lambda v: g.m('SUBTRACT', g.m('FRACT', g.m('DIVIDE', v, .0254)), .5); r = g.m('SQRT', g.m('ADD', g.m('POWER', f(x), 2.0), g.m('POWER', f(z), 2.0))); h = g.rng(r, .105, .125); n = g.noise(g.pos(), 4, 6, .7); fib = g.noise(g.pos(), 300, 3, .6); c = g.mix(g.rng(n, .3, .7), (.20, .125, .065), (.115, .068, .034)); c = g.vm('SCALE', c, scale=g.rng(fib, .3, .7, .85, 1.12)); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(h, (.004, .003, .002), c), 'Roughness': .55, 'Normal': bump(g, h, 1.0, .002)}).outputs[0]); M['peg'] = m
    m, g = C.material('rainpane'); p = g.pos(); v = g.n('TexVoronoi', {'Vector': g.vm('MULTIPLY', p, (1, 1, .8)), 'Scale': 62, 'Randomness': 1.0}); d = g.m('GREATER_THAN', g.xyz(v.outputs['Color'])[0], .45); q = g.m('MULTIPLY', d, g.rng(v.outputs['Distance'], .34, .05)); w = g.noise(g.vm('MULTIPLY', p, (24, 24, 1.6)), 1.0, 3, .6); q = g.m('ADD', q, g.rng(w, .60, .72, 0, .6)); no = bump(g, q, 1.0, .006)
    g.out(g.n('MixShader', {0: .07, 1: g.n('MixShader', {0: g.rng(q, .02, .08), 1: g.n('BsdfTransparent', {'Color': (.86, .90, .92)}).outputs[0], 2: g.n('BsdfRefraction', {'IOR': 1.33, 'Roughness': .02, 'Normal': no}).outputs[0]}).outputs[0], 2: g.n('BsdfGlossy', {'Roughness': .04, 'Normal': no}).outputs[0]}).outputs[0]); M['rainpane'] = m


def scope(k, F):
    b = k.b; W, H, D = .35, .47, .42; cx, cz, a, c = -.07, .243, .24, .18
    b.M = F; b.bx(-W, W, .016, D, 0, H, 'enamel'); [b.bx(*q, .006, .017, *z, 'enamel') for q, z in (((-W, W), (0, .012)), ((-W, W), (H - .012, H)), ((-W, -W + .012), (.0121, H - .0121)), ((W - .012, W), (.0121, H - .0121)))]; k.done('scope_case', .004, seg=3); b = k.b; b.M = F
    # the front plate, open where the tube sits
    for x0, x1, z0, z1 in ((-W + .008, cx - a - .02, .008, H - .008), (cx + a + .02, W - .008, .008, H - .008), (cx - a - .02, cx + a + .02, .008, cz - c - .02), (cx - a - .02, cx + a + .02, cz + c + .02, H - .008)): b.quad((x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1), 'panel')
    for z in (.008, H - .008): b.bx(-W + .008, W - .008, 0, .008, z - .0005, z + .0005, 'panel')
    for x in (-W + .008, W - .008): b.bx(x - .0005, x + .0005, 0, .008, .008, H - .008, 'panel')
    R = lambda e, y, r: [(cx + sx * (a + e - r) + r * math.cos(t), y, cz + sz * (c + e - r) + r * math.sin(t)) for sx, sz, t0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)) for t in (math.radians(t0 + i * 15) for i in range(7))]
    b.loft([R(.0205, .001, .002), R(.021, -.010, .025), R(.014, -.013, .020), R(.004, -.008, .010), R(-.001, .010, .004)], 'blackp', True)      # the rubber surround
    k.surface(F, 'scope', [(cx - a, .009, cz + c), (cx + a, .009, cz + c), (cx + a, .009, cz - c), (cx - a, .009, cz - c)]); b = k.b; b.M = F; b.nquad((cx - a, .004, cz - c), (cx + a, .004, cz - c), (cx + a, .004, cz + c), (cx - a, .004, cz + c), 'smoke')
    x = .268; label(b, F, '朧電機', x, .438, .0165); label(b, F, 'MODEL 784', x, .418, .0088)
    for i, (t, q) in enumerate((('FOCUS', 30), ('BRIGHT', -40), ('GAIN', 75))): z = .362 - .083 * i; knob(b, F, x, z, .0195, .022, q); label(b, F, t, x, z - .035, .0085); [b.box((x + .029 * math.sin(math.radians(u)), -.0004, z + .029 * math.cos(math.radians(u))), (.0012, .0006, .0040), 'silkk', 0) for u in range(-135, 136, 27)]
    for i, t in enumerate(('X', 'Y')): knob(b, F, x - .026 + .052 * i, .118, .0105, .014, 20 - 60 * i); label(b, F, t, x - .026 + .052 * i, .095, .008)
    toggle(b, F, x - .026, .050); label(b, F, 'POWER', x - .026, .073, .0072); jack(b, F, x + .026, .050, r=.0075); label(b, F, 'PEN', x + .026, .073, .0072); lathe(b, F @ Matrix.Translation((x, 0, .050)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.0045, 0), (.004, .004), (0, .0055)], 'pilot', 16)
    for sx in (-1, 1):
        for z in (.018, H - .018): screw(b, F, sx * (W - .018), z)
    b.M = F; [b.bx(-.24 + i * .03, -.222 + i * .03, .08, .34, H, H + .0006, 'black') for i in range(17)]; [lathe(b, F @ Matrix.Translation((sx * (W - .05), y, -.012)), [(0, 0), (.014, 0), (.016, .012), (0, .012)], 'rubber2', 20) for sx in (-1, 1) for y in (.06, D - .06)]
    k.done('scope_front')
def tubes(k, F):
    b = k.b; W, H, D, a, c = .335, .158, .27, .30, .06; b.M = F; cz = H / 2
    for x0, x1, z0, z1 in ((-W, W, 0, cz - c - .008), (-W, W, cz + c + .008, H), (-W, -a - .010, cz - c - .008, cz + c + .008), (a + .010, W, cz - c - .008, cz + c + .008)): b.bx(x0, x1, 0, .03, z0, z1, 'walnut')
    b.bx(-W, W, .03, D, 0, H, 'walnut'); k.done('tube_case', .0035, seg=3); b = k.b; b.M = F
    P = lambda e, y: [(-a - e, y, cz - c - e), (a + e, y, cz - c - e), (a + e, y, cz + c + e), (-a - e, y, cz + c + e)]
    b.loft([P(.010, -.002), P(.006, -.004), P(.001, -.002), P(0, .014)], 'iron', True); k.surface(F, 'tubes', [(-a, .013, cz + c), (a, .013, cz + c), (a, .013, cz - c), (-a, .013, cz - c)]); b = k.b; b.M = F; b.nquad((-a, .002, cz - c), (a, .002, cz - c), (a, .002, cz + c), (-a, .002, cz + c), 'smoke'); k.done('tube_front')
def rack(k, F):
    b = k.b; W, H, D = .28, .392, .30; b.M = F; b.bx(-W, W, .004, D, 0, H, 'enamel2'); k.done('rack_case', .005, seg=3); b = k.b; b.M = F
    # the plate
    pw, pz0, pz1 = .235, .016, .204; b.bx(-pw - .004, pw + .004, -.002, .004, pz0 - .004, pz1 + .004, 'alu'); k.done('plate_edge', .0015); k.surface(F, 'plate', [(-pw, -.0026, pz1), (pw, -.0026, pz1), (pw, -.0026, pz0), (-pw, -.0026, pz0)], 'platem'); b = k.b; b.M = F
    # ten cards, one for each hidden neuron, in a rack
    z0, z1, p = .220, .374, .051; b.bx(-W + .008, W - .008, -.001, .004, z0 - .004, z1 + .010, 'black'); [b.bx(-W + .006, W - .006, -.004, .004, z - .004, z + .004, 'alu') for z in (z0 - .002, z1 + .008)]
    for i in range(10):
        x = (i - 4.5) * p; b.M = F; b.bx(x - p / 2 + .0008, x + p / 2 - .0008, -.003, .002, z0 + .003, z1 + .003, 'cream' if i % 2 else 'greyc'); [screw(b, F, x, z, .0032, -.003) for z in (z0 + .010, z1 - .004)]
        label(b, F, f'H{i}', x, .350, .0125, -.0034, 'silkk')
        jack(b, F, x, .289, 'steel', -.003, .0040); b.M = F; b.bx(x - .006, x + .006, -.0045, -.003, .244, .272, 'blackp'); b.bx(x - .0032, x + .0032, -.011, -.0045, .252 + .002 * (i % 4), .258 + .002 * (i % 4), 'silk')
    k.surface(F, 'cells', [(-5 * p, -.0034, .326), (5 * p, -.0034, .326), (5 * p, -.0034, .308), (-5 * p, -.0034, .308)]); b = k.b
    [lathe(b, F @ Matrix.Translation((sx * (W - .04), y, -.008)), [(0, 0), (.012, 0), (.013, .008), (0, .008)], 'rubber2', 20) for sx in (-1, 1) for y in (.05, D - .05)]; k.done('rack_front')
def ribbon(k, P, n=10, r=.0017):
    """Ten wires side by side, kept flat towards the viewer."""
    L = curve(P, 12); k.b.M = Matrix(); N = len(L)
    side = [(L[min(i + 1, N - 1)] - L[max(i - 1, 0)]).cross(Vector((0, 1, 0))).normalized() for i in range(N)]
    for i in range(n): sweep(k.b, [p + q * (r * 2.0 * (i - (n - 1) / 2)) for p, q in zip(L, side)], r, RAIN[i], 7, 1, False)
def lampstand(k, M, head, aim):
    """Spring-arm lamp from the bench to `head`, shade towards `aim` (both in room coordinates)."""
    b = k.b; lathe(b, M, [(0, 0), (.085, 0), (.085, .012), (.078, .020), (.02, .026), (.012, .05), (0, .05)], 'teal', 40); o = M @ Vector((0, 0, .05)); h = Vector(head); e = o.lerp(h, .45) + Vector((-.17, .06, .10)); b.M = Matrix()
    for a, c in ((o, e), (e, h)):
        d = (c - a).normalized(); s = d.cross(Vector((0, 1, 0))).normalized() * .010; [b.tube(a + s * q, c + s * q, .0042, 10, 'teal') for q in (-1, 1)]; n = 60; sweep(b, [a.lerp(c, .12) + (c - a) * (.26 * i / n) + (s.normalized() * math.cos(i * 1.9) + d.cross(s).normalized() * math.sin(i * 1.9)) * .0055 for i in range(n)], .0011, 'chrome2', 5, 1); b.tube(a - Vector((0, .014, 0)), a + Vector((0, .014, 0)), .013, 18, 'chrome2')
    d = (Vector(aim) - h).normalized(); S = Matrix.Translation(h) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); b.M = S; lathe(b, S, [(0, -.055), (.022, -.055), (.026, -.045), (.028, -.01), (.045, .012), (.074, .062), (.079, .088), (.0765, .088), (.071, .062), (.042, .014), (0, .010)], 'teal', 44); lathe(b, S, [(0, .02), (.016, .026), (.024, .048), (.018, .066), (0, .074)], 'bulb', 24); b.tube(h - Vector((0, .014, 0)), h + Vector((0, .014, 0)), .010, 16, 'chrome2')
    k.done('lamp', smooth=40); k.lamp(h + d * .085, Vector(aim), 15, (1, .66, .36), .10, kind='SPOT', spot=112)
def iron(k, M):
    """Soldering station with its iron resting in the spring."""
    b = k.b; b.M = M; b.bx(-.055, .055, 0, .12, 0, .085, 'navy'); k.done('station', .004); b = k.b; b.M = M; b.quad((-.049, -.001, .008), (.049, -.001, .008), (.049, -.001, .078), (-.049, -.001, .078), 'enamel2'); knob(b, M, .018, .036, .015, .014, 50, -.001); b.M = M; b.bx(-.042, -.006, -.002, -.001, .050, .070, 'black'); C.text(b, '350', (-.024, -.0026, .060), (1, 0, 0), (0, 0, 1), .014, 'pilota', track=.2); lathe(b, M @ Matrix.Translation((-.028, -.001, .028)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.004, 0), (.003, .003), (0, .004)], 'pilot', 12)
    q = M @ Matrix.Translation((.115, .03, 0)); lathe(b, q, [(0, 0), (.042, 0), (.042, .010), (.036, .014), (0, .014)], 'iron', 30); S = q @ Matrix.Translation((0, 0, .062)) @ Matrix.Rotation(math.radians(-38), 4, 'Y'); b.M = S; n = 90; sweep(b, [((.017 + .004 * i / n) * math.cos(i * .8), (.017 + .004 * i / n) * math.sin(i * .8), -.045 + .10 * i / n) for i in range(n)], .0014, 'chrome2', 6, 1); b.M = q; b.tube((0, 0, .012), (.004, 0, .05), .004, 8, 'steel')
    lathe(b, S, [(0, -.05), (.0012, -.046), (.0028, -.02), (.0052, -.015), (.0056, .05), (.012, .056), (.012, .066), (.010, .07), (.0125, .10), (.0115, .165), (.006, .172), (0, .172)], lambda i, j: 'steel' if i < 4 else 'bluep', 20); b.M = Matrix(); e = S @ Vector((0, 0, .17)); sweep(b, [e, e + Vector((.05, 0, .02)), M @ Vector((.20, .10, .05)), M @ Vector((.10, .19, .01)), M @ Vector((.03, .12, .03))], .0032, 'rubber2', 8, 8)
    k.done('iron')
def pen(k, port, tip, rest):
    """The light pen on its coiled cord. port: the socket; rest: where the cord meets the pen; tip: its point."""
    b = k.b; b.M = Matrix(); a, t = Vector(rest), Vector(tip); d = (a - t).normalized(); S = Matrix.Translation(t) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); lathe(b, S, [(0, 0), (.0022, .001), (.0032, .010), (.0062, .020), (.0066, .045), (.0060, .05), (.0066, .055), (.0070, .115), (.0058, .125), (.003, .130), (0, .130)], lambda i, j: 'clearp' if i < 2 else 'chrome2' if i in (4, 5, 9) else 'blackp', 24)
    a = S @ Vector((0, 0, .128)); p = Vector(port); high = p.z > 1      # tall: from the socket straight down to the bench, a bend, then the coil to the pen
    L = curve([a, a + d * .03 + Vector((0, 0, .002)), a.lerp(p, .45) + Vector((.05, -.05, 0)) - Vector((0, 0, max(0, a.lerp(p, .45).z - .772))), Vector((p.x + .01, p.y - .07, .775)), p + Vector((0, -.03, -.01)), p] if not high else [a, a + d * .025 + Vector((0, 0, .001)), Vector((.225, .128, .7672)), Vector((.292, .150, .7672)), Vector((.318, .196, .7690)), Vector((.312, .232, .815)), Vector((.306, .246, .98)), Vector((.301, .254, 1.14)), p + Vector((.002, -.030, -.016)), p + Vector((0, -.026, .0)), p], 60); o = []; ph = 0
    if high:      # even steps along the wire, so that the coil keeps its pitch
        s = [0]; [s.append(s[-1] + (v - u).length) for u, v in zip(L, L[1:])]; N = 900; j = 0; E = []
        for i in range(N + 1):
            t = s[-1] * i / N
            while j < len(s) - 2 and s[j + 1] < t: j += 1
            E.append(L[j].lerp(L[j + 1], (t - s[j]) / max(1e-9, s[j + 1] - s[j])))
        for i, q in enumerate(E): t = s[-1] * i / N; v = (E[min(i + 1, N)] - E[max(i - 1, 0)]).normalized(); u = Vector((0, 0, 1)) - v * v.z; u = u.normalized() if u.length > .1 else v.orthogonal().normalized(); w = v.cross(u); f = ss(.030, .040, t) * (1 - ss(.155, .172, t)); ph = t / .0052 * math.tau; o.append(q + Vector((0, 0, .0046 * f)) + (u * math.cos(ph) + w * math.sin(ph)) * .0046 * f)
        sweep(b, o, .0014, 'rubber2', 6, 1); k.done('pen'); return
    for i, q in enumerate(L):
        v = (L[min(i + 1, len(L) - 1)] - L[max(i - 1, 0)]).normalized(); u = v.orthogonal().normalized(); w = v.cross(u); f = ss(.10, .16, i / len(L)) * (1 - ss(.80, .88, i / len(L))); ph += .75; o.append(q + Vector((0, 0, .0045 * f)) + (u * math.cos(ph) + w * math.sin(ph)) * .0046 * f)
    sweep(b, o, .0014, 'rubber2', 6, 1); k.done('pen')
def bench(k, F, tall):
    b = k.b; b.M = F; b.bx(-2.2, 2.7, 0, .90, .720, .760, 'beech'); k.done('top', .004); b = k.b; b.M = F; b.bx(-2.2, 2.7, .03, .06, .60, .72, 'ply'); b.bx(-2.2, 2.7, .84, .88, 0, .72, 'enamel2'); [b.bx(x - .03, x + .03, .05, .11, 0, .72, 'enamel') for x in (-1.6, -.5, .52, 1.9)]
    for i, x in enumerate((-.24, .24) if tall else (-.8, .1, 1.1)):
        b.bx(x - .21, x + .21, .012, .03, .612, .708, 'ply'); sweep(b, [(x - .05, .012, .66), (x - .045, -.006, .66), (x + .045, -.006, .66), (x + .05, .012, .66)], .004, 'steel', 8, 6)
    b.bx(-.44, .44, .07, .80, .10, .56, 'enamel'); [b.bx(-.42, .42, .055, .07, .115 + .148 * i, .25 + .148 * i, 'enamel') for i in range(3)]; [b.bx(-.09, .09, .045, .055, .20 + .148 * i, .212 + .148 * i, 'alu') for i in range(3)]; k.done('bench', .003)
def clutter(k, x0):
    """Small things on the bench in front of the instruments."""
    b = k.b; rd = random.Random(5); b.M = Matrix(); b.bx(x0 - .30, x0 + .30, .035, .27, .760, .7625, 'mat'); k.done('mat', .001); b = k.b; b.M = Matrix(); zt = .7628
    for i in range(1, 12): b.bx(x0 - .28, x0 + .28, .045 + .0195 * (i - 1), .0454 + .0195 * (i - 1), zt - .0003, zt, 'matline')
    for i in range(29): b.bx(x0 - .28 + .02 * i, x0 - .2796 + .02 * i, .045, .245, zt - .0003, zt, 'matline')
    for i in range(16): resistor(k, T(x0 + rd.gauss(-.17, .035), .14 + rd.gauss(0, .035), zt, rd.uniform(0, 180)), i)
    k.done('mat_bits')


def build(k, view):
    tall = view == 'port'; own(); plastic('greyc', (.33, .32, .29), .4); plastic('ledoff', (.10, .035, .01), .3); plastic('matline', (.09, .24, .19), .6); C.MT['platem'] = pbr('platem', (.96, .95, .93), .34, .55); glow('bulb', (1, .74, .46), 26)
    B = .76; bench(k, Matrix(), tall); wx = .30
    if tall: rk, sc = T(0, .285, B + .008), T(0, .30, B + .408 + .012); xr = 0
    else: sc = T(0, .30, B + .012, -1.5); rk = T(.665, .275, B + .008, 6); xr = .665
    rack(k, rk); scope(k, sc); tb = sc @ T(0, .012, .4705, 1.2); tubes(k, tb)
    # wires: the picture goes to the cards, the ten answers to the tubes
    if tall: ribbon(k, [rk @ Vector((.281, .20, .30)), rk @ Vector((.33, .20, .32)), sc @ Vector((.375, .22, .22)), tb @ Vector((.375, .16, .06)), tb @ Vector((.336, .16, .08))])
    else: ribbon(k, [rk @ Vector((-.16, .10, .390)), rk @ Vector((-.16, .10, .42)), rk @ Vector((-.19, .10, .475)), tb @ Vector((.40, .09, .085)), tb @ Vector((.334, .09, .080))])
    k.done('ribbon'); b = k.b; b.M = Matrix()
    for i in range(3): p = sc @ Vector((-.352, .10 + .05 * i, .10 + .03 * i)); sweep(b, [p, p + Vector((-.05, 0, -.01)), Vector((-.44 - .02 * i, .45, B + .02)), Vector((-.40, .80, B + .01))], .0038, ('rubber2', 'greyp', 'rubber2')[i], 8, 8)
    k.done('leads'); clutter(k, 0 if tall else .02); pen(k, sc @ Vector((.294, -.012, .050)), (.02, .085, B + .009) if not tall else (-.06, .09, B + .009), (.145, .125, B + .0095) if not tall else (.06, .13, B + .0095))
    # wall
    b = k.b; b.M = Matrix(); b.quad((-.52, .90, .74), (2.7, .90, .74), (2.7, .90, 3), (-.52, .90, 3), 'peg'); b.bx(-.60, -.52, .82, .90, .74, 3, 'ply'); b.quad((-2.6, .90, .74), (-1.62, .90, .74), (-1.62, .90, 3), (-2.6, .90, 3), 'concw'); b.quad((-1.62, .90, 2.0), (-.60, .90, 2.0), (-.60, .90, 3), (-1.62, .90, 3), 'concw'); b.quad((-1.62, .90, .74), (-.60, .90, .74), (-.60, .90, .92), (-1.62, .90, .92), 'concw')
    for x in (-1.62, -1.11, -.62): b.bx(x - .022, x + .022, .86, .93, .92, 2.0, 'enamel')
    for z in (.92, 1.46, 2.0): b.bx(-1.62, -.60, .865, .925, z - .02, z + .02, 'enamel')
    b.bx(-1.66, -.58, .78, .93, .885, .905, 'ply'); b.quad((-3, -2.4, 0), (3.6, -2.4, 0), (3.6, .9, 0), (-3, .9, 0), 'ply'); b.quad((-3, .9, 2.7), (3.6, .9, 2.7), (3.6, -2.4, 2.7), (-3, -2.4, 2.7), 'concd'); b.quad((3.0, .9, 0), (3.0, -2.4, 0), (3.0, -2.4, 2.7), (3.0, .9, 2.7), 'concd'); b.quad((3.6, -2.4, 0), (-3, -2.4, 0), (-3, -2.4, 2.7), (3.6, -2.4, 2.7), 'black'); k.done('walls'); b = k.b; b.M = Matrix()
    b.nquad((-1.62, .895, .92), (-.60, .895, .92), (-.60, .895, 2.0), (-1.62, .895, 2.0), 'rainpane'); views.card(b, 'workshop'); k.done('window')
    # shelves with the lamp under the lower one
    for z in (1.50, 1.90): b = k.b; b.M = Matrix(); b.bx(-.50, 2.6, .67, .90, z, z + .022, 'beech'); k.done('shelf', .002); b = k.b; b.M = Matrix(); [sweep(b, [(x, .895, z - .14), (x, .895, z - .004), (x, .70, z - .004)], .005, 'iron', 8, 1) for x in (-.40, .50, 1.42, 2.3)]
    b.bx(.30, 1.50, .735, .775, 1.470, 1.498, 'enamel2'); b.tube((.32, .755, 1.464), (1.48, .755, 1.464), .0065, 12, 'tubew'); k.done('strip'); k.lamp((.90, .75, 1.455), (.90, .60, .8), 6.5, (1, .78, .55), 1.15, .02)
    # on the shelf
    drawers(k, T(-.20, .70, 1.522), 6, 3, .062, .044, .16, 'navy', 'clearp', 1); k.done('drawers', .0012)
    b = k.b; b.M = Matrix(); b.tube((.03, .76, 1.590), (.66, .76, 1.590), .005, 10, 'steel'); [b.bx(x - .004, x + .004, .73, .79, 1.522, 1.60, 'ply') for x in (.03, .66)]
    for i in range(10): spool(k, T(.082 + i * .0585, .76, 1.590), RAIN[i])
    k.done('spools'); [jar(k, T(.74 + .078 * i, .76, 1.522), c, seed=i) for i, c in enumerate(('kraft', 'yellowp', 'bluep', 'redp'))]; k.done('jars'); carton(k, T(1.20, .70, 1.522), .26, .18, .13, 'kraft', '真空管'); carton(k, T(1.50, .69, 1.522), .22, .19, .17, 'kraft', '抵抗'); carton(k, T(1.80, .70, 1.522), .28, .18, .12, 'cream', '電源'); k.done('cartons', .002)
    drawers(k, T(.28, .70, 1.922), 5, 3, .075, .05, .16, 'oxide', 'clearp', 7); carton(k, T(-.16, .69, 1.922), .30, .2, .18, 'kraft', '部品'); carton(k, T(-.42, .70, 1.922), .16, .18, .13, 'cream', None); k.done('top_shelf', .002)
    # on the pegboard
    y = .885; b = k.b; b.M = Matrix(); hook = lambda x, z: (setattr(k.b, 'M', Matrix()), sweep(k.b, [(x, .90, z), (x, y - .012, z), (x, y - .016, z + .008)], .0016, 'steel', 6, 1))
    z = 1.425
    for i, (c, L) in enumerate((('redp', .20), ('yellowp', .17), ('blackp', .22), ('bluep', .16))): x = .985 + i * .040; screwdriver(k, T(x, y - .012, z), c, L, .0105); k.b.M = Matrix(); k.b.bx(x - .019, x + .019, y - .026, .90, z - .096, z - .090, 'steel')
    for i, (c, s, n) in enumerate((('redp', 1.0, .055), ('bluep', .9, .04), ('yellowp', 1.05, .07))): x = 1.185 + i * .068; hook(x, z - .02); pliers(k, T(x, y - .006, z), c, s, n)
    for i, c in enumerate(('redp', 'blackp', 'yellowp', 'greenp')): hook(1.43 + .10 * i, z - .01); coil(k, T(1.43 + .10 * i, y - .012, z), c, .045, .0024, 6, i)
    k.done('tools'); F = T(.80, .893, 1.300, 0) @ Matrix.Rotation(math.radians(1.5), 4, 'Y'); b = k.b; b.M = F; b.nquad((-.092, 0, -.128), (.092, 0, -.128), (.092, -.004, .128), (-.092, -.004, .128), 'digits'); [lathe(b, F @ Matrix.Translation((x, -.004, .120)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.0045, 0), (.004, .006), (.0055, .008), (0, .010)], 'redp', 14) for x in (-.08, .08)]; k.done('digits')
    # left and right of the instruments
    if tall: lampstand(k, T(-.60, .55, B), (-.40, .30, 1.86), (-.12, .25, 1.1)); mug(k, T(-.318, .150, B, 205)); k.done('mug')
    else:
        lampstand(k, T(-.66, .62, B), (-.52, .34, 1.40), (-.44, .18, .8)); iron(k, T(-.56, .34, B, 8)); mug(k, T(-.40, .13, B, 200), 'navy'); k.done('mug'); board(k, T(-.80, .20, B, 14), .20, .13, 3); board(k, T(-.62, .12, B, -9), .10, .075, 5); k.done('boards'); drawers(k, T(1.32, .50, B, -8), 4, 5, .07, .05, .2, 'enamel', 'clearp', 3); k.done('drawers2', .0012); [spool(k, T(1.06 + .05 * i, .22 + .03 * i, B + .036, 80 + 14 * i), c, .036, .04) for i, c in enumerate(('redp', 'bluep', 'yellowp'))]; board(k, T(1.36, .20, B, -20), .22, .14, 9); k.done('right')
    # the street comes in through the window; a warm bulb hangs behind the viewer
    k.lamp((-1.1, 1.0, 1.55), (.1, .1, 1.0), 30, C.COL['cyan'], .9, 1.0); k.lamp((-1.3, 1.1, 1.3), (.3, .0, .8), 9, C.COL['red'], .5, .8, glossy=False); k.lamp((2.1, -1.0, 2.2), (.6, .4, 1.0), 7, C.COL['mag'], .7, .5)
    k.lamp((.15, -1.25, 2.35), (.25, .45, .95), 24, (1, .74, .48), .7, .5, glossy=False); k.lamp((-.9, -1.6, 1.7), (.2, .3, 1.0), 5, (.55, .76, 1), .8, .8, glossy=False)
    if tall: k.lamp((.1, .62, 1.885), (.1, .75, 1.5), 5, (1, .78, .55), .9, .03); k.lamp((.0, .35, 2.5), (0, .8, 1.95), 3.5, (1, .76, .52), .8, .3)
