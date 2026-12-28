"""The six shops, built into the ground floors of the street. Local frame of a shop: x along the facade, y into the building, z up; the door faces -y.
Live surfaces are white emitters (or white paper) in the light group `live`; the browser multiplies them by what the shop is showing."""
from core import *; import city as C
SURF = {}      # 'arcade.screen' -> four world corners, top left first, clockwise as the viewer sees them
UNITS = {'arcade': (-1, -36.5)}      # side, any point of the frontage


def mats():
    M = C.MT; P = lambda n, c, r=.5, m=0.0, **k: M.__setitem__(n, pbr(n, c, r, m, **k)); E = lambda n, c, s: M.__setitem__(n, emit(n, c, s))
    P('lam_black', (.012, .012, .014), .28, 0, coat=.6); P('lam_red', (.30, .012, .016), .25, 0, coat=.8); P('lam_blue', (.012, .03, .16), .25, 0, coat=.8); P('lam_cream', (.55, .47, .36), .35, 0, coat=.4); P('lam_teal', (.01, .16, .15), .25, 0, coat=.8); P('lam_plum', (.09, .012, .10), .25, 0, coat=.8)
    P('rubberf', (.02, .02, .022), .6); P('chrome', (.6, .6, .62), .16, 1.0); P('brass', (.62, .38, .13), .28, 1.0); P('glassd', (.01, .01, .012), .04, 0, coat=1.0); P('seat', (.22, .02, .03), .4, 0, coat=.5); P('ceilk', (.012, .012, .015), .8)
    E('live', (1, 1, 1), 1.0); E('trim_mag', C.COL['mag'], 3.2); E('trim_cyan', C.COL['cyan'], 2.6); E('trim_amb', C.COL['amber'], 3.0); E('coin', (1, .25, .03), 2.2); E('exit', (.05, 1, .35), 1.6)
    m, g = material('tilef'); u, v, _ = g.xyz(g.pos()); s = .45; a, b = g.m('DIVIDE', u, s), g.m('DIVIDE', v, s); ck = g.m('FLOORED_MODULO', g.m('ADD', g.m('FLOOR', a), g.m('FLOOR', b)), 2.0); ln = g.m('MAXIMUM', g.m('LESS_THAN', g.m('FRACT', a), .012), g.m('LESS_THAN', g.m('FRACT', b), .012)); n = g.noise(g.pos(), 5, 5, .7); w = g.rng(g.noise(g.pos(), .9, 3), .45, .62)
    c = g.mix(ck, (.012, .011, .014), (.10, .085, .085)); c = g.mix(g.m('MULTIPLY', ln, .9), c, (.004, .004, .004)); g.out(g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': g.m('ADD', g.rng(w, 0, 1, .26, .07), g.m('MULTIPLY', n, .10)), 'Coat Weight': .5, 'Coat Roughness': .05}).outputs[0]); M['tilef'] = m
    for nm, c in (('poster1', ((.62, .08, .05), (.9, .72, .45), (.03, .05, .10))), ('poster2', ((.03, .20, .32), (.85, .80, .65), (.85, .30, .06))), ('poster3', ((.30, .05, .28), (.95, .55, .60), (.06, .03, .08)))):      # screen-printed bills: a disc, waves, a title bar
        m, g = material(nm); u, v, _ = g.xyz(g.uv()); r = g.m('SQRT', g.m('ADD', g.m('POWER', g.m('SUBTRACT', u, .5), 2.0), g.m('POWER', g.m('MULTIPLY', g.m('SUBTRACT', v, .62), 1.4), 2.0))); d = g.m('LESS_THAN', r, .26); wv = g.m('LESS_THAN', v, g.m('ADD', .34, g.m('MULTIPLY', .05, g.m('SINE', g.m('MULTIPLY', u, 14.0))))); st = g.m('MULTIPLY', wv, g.m('GREATER_THAN', g.m('SINE', g.m('MULTIPLY', g.m('ADD', v, g.m('MULTIPLY', .05, g.m('SINE', g.m('MULTIPLY', u, 14.0)))), 95.0)), 0)); tx = g.m('MULTIPLY', g.m('GREATER_THAN', g.white(g.comb(g.m('FLOOR', g.m('MULTIPLY', u, 26)), g.m('FLOOR', g.m('MULTIPLY', v, 40))))[0], .45), g.m('LESS_THAN', g.m('ABSOLUTE', g.m('SUBTRACT', v, .10)), .035))
        q = g.mix(d, c[0], c[1]); q = g.mix(wv, q, c[2]); q = g.mix(g.m('MULTIPLY', st, .8), q, c[1]); q = g.mix(tx, q, c[1]); ed = g.m('GREATER_THAN', g.m('MAXIMUM', g.m('ABSOLUTE', g.m('SUBTRACT', u, .5)), g.m('ABSOLUTE', g.m('SUBTRACT', v, .5))), .47); q = g.mix(ed, q, (.72, .66, .55)); q = g.vm('SCALE', q, scale=g.rng(g.noise(g.pos(), 6, 5, .7), .3, .7, .6, 1.0)); g.out(g.n('BsdfPrincipled', {'Base Color': q, 'Roughness': .45}).outputs[0]); M[nm] = m
def surface(col, F, name, pts, mat='live'):
    """pts: top left, top right, bottom right, bottom left, seen by the viewer, in local coordinates."""
    b = C.CB(); b.M = F; b.nquad(pts[3], pts[2], pts[1], pts[0], mat); o = b.build(f'Live_{name}', col); o.lightgroup = 'live'; SURF[name] = [list(F @ Vector(p)) for p in pts]; return o
def lamp(col, F, k, a, aim, power, c, w, h=None, glossy=False):
    p, q = F @ Vector(a), F @ Vector(aim); l = light(f'In_{k}', col, 'AREA', p, q, power, c, w, h); l.visible_camera = False; l.visible_glossy = glossy; l.lightgroup = k; return l


def person(i, col, M):
    """One of the street's figures with the umbrella put away."""
    k = f'in{i}'
    if k not in C.PR:
        import bmesh
        me = C.PR[f'man{i}'].copy(); top = 1.62 + .07 * i + .02; bm = bmesh.new(); bm.from_mesh(me); nm = [(m.name if m else '') for m in me.materials]
        bad = [f for f in bm.faces if nm[f.material_index].startswith('metald') or min(v.co.z for v in f.verts) > top]; bmesh.ops.delete(bm, geom=bad, context='FACES'); bm.to_mesh(me); bm.free(); C.PR[k] = me
    return C.prop(k, col, M)


# ------------------------------------------------------------------ arcade
def cabinet(b, M, body='lam_black', art='trim_mag', screen='led_waves', marquee='b_mag', title='', hero=False, seed=0):
    """Upright cabinet, .74 wide, front at y = 0 facing -y."""
    b.M = M; W = .37; P = [(.08, 0), (.08, .11), (0, .13), (0, .80), (-.07, .86), (-.07, .905), (.26, 1.0), (.42, 1.73), (.13, 1.79), (.10, 1.82), (.10, 2.06), (.15, 2.10), (.85, 2.10), (.85, 0)]; t = .02
    for s in (-1, 1):
        x0, x1 = sorted((s * W, s * (W - t))); A = [(x0, y, z) for y, z in P]; B = [(x1, y, z) for y, z in P]; n = len(P); b.face(b.verts(A if s < 0 else A[::-1]) if False else b.verts(A[::-1]), body); b.face(b.verts(B), body)
        for i in range(n): j = (i + 1) % n; edge = 1 <= i <= 11; b.quad(A[i], B[i], B[j], A[j], (art if hero else 'chrome') if edge else body)
    w = W - t; q = lambda y0, z0, y1, z1, m: b.nquad((-w, y0, z0), (w, y0, z0), (w, y1, z1), (-w, y1, z1), m)
    q(.10, 0, .10, .12, 'black'); q(.02, .12, .02, .80, body); q(.02, .80, -.05, .86, body); q(-.05, .86, -.05, .90, 'lam_black'); q(-.05, .90, .27, .995, 'lam_black'); q(.44, 1.73, .15, 1.79, 'lam_black'); q(.12, 2.06, .16, 2.09, body); q(.16, 2.09, .85, 2.09, body); q(.12, 1.80, .12, 2.07, 'glassd')
    q(.30, .995, .46, 1.73, 'glassd')                                        # bezel glass
    b.nquad((-w + .015, .113, 1.815), (w - .015, .113, 1.815), (w - .015, .113, 2.055), (-w + .015, .113, 2.055), marquee)
    if title: C.text(b, title, (0, .105, 1.935), (1, 0, 0), (0, 0, 1), .15 if len(title) < 5 else .105, 'ink' if marquee in ('b_warm', 'b_cool', 'b_gold') else 't_warm', bold=.01)
    for i in range(9): b.box((0, .43 - .24 * (i + 1) / 10 - .02, 1.742 + .05 * (i + 1) / 10 - .006), (.40, .008, .004), 'black')      # speaker slots
    b.bx(-.22, .22, -.004, .03, .24, .66, 'metald'); [b.bx(x - .055, x + .055, -.012, 0, .46, .60, 'metal') for x in (-.09, .09)]; [b.bx(x - .02, x + .02, -.016, -.01, .52, .57, 'coin') for x in (-.09, .09)]; [b.bx(x - .035, x + .035, -.014, -.004, .30, .37, 'black') for x in (-.09, .09)]; b.tube((.17, -.02, .45), (.17, 0, .45), .012, 10, 'chrome')
    if not hero:
        N = Vector((0, -.977, .212)); a, c = (.31, 1.12), (.42, 1.62); b.cur_seed = seed; b.nquad((-.27, a[0], a[1]), (.27, a[0], a[1]), (.27, c[0], c[1]), (-.27, c[0], c[1]), screen)
        for x in (-.17, .17): b.tube((x, .10, .945), (x, .085, 1.01), .008, 6, 'chrome'); b.box((x, .083, 1.02), (.032, .032, .032), 'lam_red')
        for i in range(6): x = -.07 + .05 * (i % 3) + (.24 if i > 2 else 0) - .03; b.tube((x, .10, .945), (x, .097, .958), .014, 10, ('lam_red', 'lam_cream', 'lam_teal')[i % 3])
def stool(b, M): b.M = M; b.revolve([(0, .60), (.17, .60), (.185, .63), (.17, .665), (0, .67)], 20, 'seat', 'Z'); b.tube((0, 0, .02), (0, 0, .60), .025, 10, 'chrome'); b.revolve([(.0, 0), (.19, 0), (.17, .025), (0, .035)], 20, 'chrome', 'Z'); b.revolve([(.135, .24), (.145, .24), (.145, .26), (.135, .26)], 20, 'chrome', 'Z')
def arcade(b, col, F, w, h, kind_k='arcade'):
    D, H, cx = 8.6, 3.05, w / 2; T = lambda x, y, z=0., a=0.: F @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, 'Z'); z0 = .15; b.M = F
    # shell and front
    b.quad((.2, 0, z0), (w - .2, 0, z0), (w - .2, D, z0), (.2, D, z0), 'tilef'); b.quad((.2, D, H), (w - .2, D, H), (w - .2, 0, H), (.2, 0, H), 'ceilk'); b.quad((.2, D, z0), (w - .2, D, z0), (w - .2, D, H), (.2, D, H), 'lam_plum'); b.quad((.2, 0, z0), (.2, D, z0), (.2, D, H), (.2, 0, H), 'concd'); b.quad((w - .2, D, z0), (w - .2, 0, z0), (w - .2, 0, H), (w - .2, D, H), 'concd')
    for a, c in ((0, .3), (w - .3, w)): b.bx(a, c, -.02, .35, 0, h, 'concd')
    b.bx(0, w, 0, .3, H, h, 'concd'); b.bx(.3, w - .3, -.12, .02, H - .02, H + .82, 'metald'); C.panel(b, (cx, -.13, H + .40), (1, 0, 0), w - 1.0, .66, 'neon', 'mag', '遊技場', None, 'cool')
    ox0, ox1 = cx - 1.35, cx + 1.35
    for a, c in ((.3, ox0), (ox1, w - .3)):      # show windows each side of the opening
        b.bx(a, c, .02, .14, z0, .62, 'lam_black'); b.bx(a, c, .03, .13, H - .10, H, 'metald'); [b.bx(x - .03, x + .03, .03, .13, .62, H, 'metald') for x in (a + .03, (a + c) / 2, c - .03)]
    b.bx(ox0 - .06, ox0, -.03, .2, z0, H, 'chrome'); b.bx(ox1, ox1 + .06, -.03, .2, z0, H, 'chrome'); b.bx(ox0, ox1, .02, .20, H - .26, H, 'metald')
    # neon lines run along the ceiling to the back
    for x, m in ((cx - 1.55, 'trim_mag'), (cx + 1.55, 'trim_mag'), (cx - .52, 'trim_cyan'), (cx + .52, 'trim_cyan')):
        for y in np.arange(.5, D - .6, 1.55): b.tube((x, y, H - .07), (x, y + 1.45, H - .07), .016, 8, m)
        b.bx(x - .05, x + .05, .4, D - .4, H - .04, H, 'metald')
    for y in np.arange(1.2, D, 1.55): b.bx(.2, w - .2, y - .05, y + .05, H - .16, H - .02, 'metald')
    b.tube((cx + 2.6, .4, H - .28), (cx + 2.6, D, H - .28), .13, 14, 'metal'); b.tube((cx - 2.75, .4, H - .22), (cx - 2.75, D, H - .22), .06, 10, 'metalr'); [b.bx(cx + 2.44, cx + 2.76, y, y + .05, H - .43, H - .13, 'metald') for y in np.arange(1.0, D, 1.55)]
    # rows along both walls, backs to the wall, two of them being played
    r = random.Random(3); sc = ('led_waves', 'led_bars', 'led_sun', 'led_eye'); bd = ('lam_red', 'lam_blue', 'lam_black', 'lam_teal', 'lam_plum', 'lam_cream'); nm = ('鯉伝', 'NOX', '雨走', 'KAZE', '電波', '霧影', 'TAXI', '銀河', 'BLITZ', '龍虎')
    for s in (-1, 1):
        for i in range(8):
            x = cx + s * (w / 2 - .2 - .87); y = 1.0 + .86 * i; a = -s * math.pi / 2
            if s > 0 and i == 0: continue
            cabinet(b, T(x, y, z0, a), bd[(i * 5 + (s > 0) * 2) % 6], 'chrome', sc[(i + (s > 0)) % 4], ('b_mag', 'b_cyan', 'b_amber', 'b_warm', 'b_teal', 'b_red')[(i * 3 + (s > 0)) % 6], nm[(i + 5 * (s > 0)) % 10], seed=r.random() * .9)
            if i % 2 == (s > 0): stool(b, T(x - s * .42, y + r.uniform(-.06, .06), z0))
    person(0, col, T(cx - 2.12, 3.6, z0, math.pi / 2)); person(2, col, T(cx + 2.10, 6.1, z0, -math.pi / 2))
    # the back wall: the moon again, and the cabinet everything points at
    Mb = T(cx, D - .03); b.M = Mb; C.ring(b, (0, 0, 1.72), (1, 0, 0), (0, 0, 1), 1.12, .020, 'trim_amb', 72); C.ring(b, (0, 0, 1.72), (1, 0, 0), (0, 0, 1), 1.22, .012, 'trim_mag', 72)
    for i, x in enumerate((-2.35, -1.72, 1.72, 2.35)): b.nquad((x - .27, -.01, 1.35), (x + .27, -.01, 1.35), (x + .27, -.01, 2.15), (x - .27, -.01, 2.15), f'poster{i % 3 + 1}')
    b.M = T(cx, D - 1.25); b.bx(-.95, .95, -.75, 1.2, z0, z0 + .12, 'lam_black'); b.bx(-.96, .96, -.765, -.74, z0 + .085, z0 + .10, 'trim_mag'); [b.bx(s * .95 - .008, s * .95 + .008, -.75, 1.2, z0 + .085, z0 + .10, 'trim_mag') for s in (-1, 1)]
    return T(cx, D - 1.25, z0 + .12)
def hero(col, F, title, latin):
    """The WordleSolver cabinet. F: its foot, front at y = 0."""
    b = C.CB(); b.cur_seed = .3; cabinet(b, F, 'lam_blue', 'trim_amb', hero=True, marquee='b_warm'); b.M = F; C.text(b, title, (0, .104, 1.955), (1, 0, 0), (0, 0, 1), .125, 'ink', bold=.012, track=.22); C.text(b, latin, (0, .104, 1.848), (1, 0, 0), (0, 0, 1), .030, 'inkr', bold=.01, track=.5)
    N = Vector((0, -math.cos(math.radians(12.2)), math.sin(math.radians(12.2)))); U = Vector((0, N.z, -N.y)); O = Vector((0, .378, 1.362)) + N * .012; a, c = .243, .324
    for x0, x1, z0, z1 in ((-.36, .36, c + .012, c + .05), (-.36, .36, -c - .05, -c - .012), (-.36, -a - .012, -c - .05, c + .05), (a + .012, .36, -c - .05, c + .05)): p = [O - N * .006 + Vector((x, 0, 0)) + U * z for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]; b.nquad(*p, 'lam_black')
    ob = b.build('Arcade_hero', col); ob.lightgroup = 'arcade'
    surface(col, F, 'arcade.screen', [O + Vector((x, 0, 0)) + U * z for x, z in ((-a, c), (a, c), (a, -c), (-a, -c))])
    d = Vector((0, .32, .095)).normalized(); n = Vector((0, -d.z, d.y)); o = Vector((0, .110, .9475)) + n * .004; a, c = .318, .11925; surface(col, F, 'arcade.keys', [o + Vector((x, 0, 0)) + d * z for x, z in ((-a, c), (a, c), (a, -c), (-a, -c))])
def build_arcade(col, F, w, h):
    b = C.CB(); b.cur_seed = .3; b.fine = True; G = arcade(b, col, F, w, h); o = b.build('Arcade_room', col); o.lightgroup = 'arcade'; hero(col, G, '五文字', 'FIVE LETTERS')
    for y, c, p in ((1.6, 'mag', 60), (4.2, 'violet', 80), (6.6, 'mag', 60)): lamp(col, F, 'arcade', (w / 2, y, 2.85), (w / 2, y, 0), p, C.COL[c], 2.6, 1.6)
    lamp(col, F, 'arcade', (w / 2, 7.9, 2.7), (w / 2, 7.2, .6), 26, C.COL['warm'], 1.2, .3); lamp(col, F, 'arcade', (w / 2, .9, 2.6), (w / 2, -5, 0), 60, C.COL['mag'], 2.6, .6)
BUILD = {'arcade': build_arcade}


def install(col):
    """Swap the film's random ground-floor shops for these where a unit is wanted; everything else stays."""
    s0 = C.shop
    def shop(mb, cl, F, w, h, kind, r):
        c = F @ Vector((w / 2, 0, 0)); k = next((k for k, (sg, y) in UNITS.items() if sg * c.x > 0 and abs(c.y - y) < w / 2), None)
        if not k: return s0(mb, cl, F, w, h, kind, r)
        st = r.getstate(); s0(C.CB(), bpy.data.collections.new('x'), F, w, h, kind, r); BUILD[k](col, F.copy(), w, h); print('[shop]', k, 'w', round(w, 2), 'at', [round(v, 1) for v in c])
    C.shop = shop
