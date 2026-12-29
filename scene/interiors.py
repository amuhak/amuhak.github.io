"""What is behind the street's glass: shops with a trade, and furnished rooms in the windows that stand large in a picture.
install(C) goes before the city is built. Shops are lit by real lamps, one or two each. The rooms upstairs carry their light baked per corner (lamp, shadow, a little bounce), so hundreds of them cost no noise.
Both cameras look along the street, so a shop shows its first metres and the end wall on the far side: every trade is laid out with x = 0 on the camera's side and its best wall at x = w. `Room` mirrors that for the right-hand side of the street."""
from core import *; import detail; from mathutils.bvhtree import BVHTree
import layout, forms
C = None
# which trade stands where: side, middle of the frontage. Anything callable with (Room) works, so a project's own room can take a place here. Two names share one frontage.
TRADES = {(1, -2.8): 'ramen', (1, -8.4): 'bar', (1, -15.6): 'ramen', (1, -23.4): 'ramen', (1, -29.9): 'cafe', (1, -40.6): ('optician', 'teller'), (1, -48.1): 'konbini', (1, -54.1): 'ramen', (1, -61.1): 'closed', (1, -68.6): 'aquarium', (1, -75.6): 'laundry', (1, -82.5): 'closed', (1, -89.4): 'bar', (1, -96.1): 'ramen', (1, -102.6): 'hotel',
          (-1, -5.6): 'closed', (-1, -12.9): 'konbini', (-1, -18.4): 'pharmacy', (-1, -26.1): 'closed', (-1, -45.3): 'books', (-1, -51.8): 'hotel', (-1, -60.1): ('closed', 'barber', 'closed'), (-1, -68.1): 'cranes', (-1, -74.1): 'bar', (-1, -80.5): 'parts', (-1, -87.4): 'closed', (-1, -96.0): 'laundry', (-1, -105.6): 'closed'}
GAIN = 4.4                                  # brightness of the shops' lamps
FOLK = None                                 # FOLK(matrix, kind, collection) may place better people: kind is 'stand', 'staff', 'cook' or 'browse'
WHITE, CREAM, WOOD, DARK, STEEL, RED = (.62, .61, .58), (.55, .47, .34), (.17, .075, .028), (.02, .02, .022), (.35, .36, .37), (.42, .025, .018)
GOODS = [(.62, .05, .03), (.70, .62, .50), (.04, .12, .34), (.70, .42, .05), (.05, .26, .12), (.62, .60, .56), (.30, .13, .05), (.55, .16, .28), (.05, .30, .36), (.72, .24, .04), (.12, .10, .20), (.66, .64, .30)]
SPINES = [(.30, .05, .03), (.42, .36, .24), (.05, .09, .20), (.30, .18, .06), (.06, .16, .09), (.50, .46, .38), (.14, .07, .04), (.24, .22, .20), (.44, .26, .08), (.10, .18, .22)]


# ================================================================ builder with a colour per face
def builder():
    class RB(C.CB):
        def __init__(s): s.tc = []; s.c = WHITE; super().__init__(); s.cur_seed = .3
        def face(s, idx, mat=0, uv=None): super().face(idx, mat, uv); s.tc.append(s.c)
        def quad(s, a, b, c, d, mat=0, uv0=(0, 0)): super().quad(a, b, c, d, mat, uv0); s.tc.append(s.c)
        def mesh(s, name, smooth=None):
            me = super().mesh(name, smooth); c = np.ones((len(s.tc), 4), 'f'); c[:, :3] = s.tc; me.attributes.new('tint', 'FLOAT_COLOR', 'FACE').data.foreach_set('color', c.ravel()); return me
    return RB()
def mats():
    M = C.MT; tint = lambda g: g.attr('tint', out='Color')
    for nm, ro, me, co in (('sh_matte', .75, 0, 0), ('sh_gloss', .28, 0, .4), ('sh_metal', .30, .85, 0)):
        m, g = material(nm); n = g.noise(g.pos(), 3.1, 4, .6); g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', tint(g), scale=g.rng(n, .25, .75, .72, 1.12)), 'Roughness': g.rng(n, .3, .7, ro - .08, ro + .08), 'Metallic': me, 'Coat Weight': co, 'Coat Roughness': .08}).outputs[0]); M[nm] = m
    m, g = material('sh_goods'); u, v, _ = g.xyz(g.uv()); sd = g.attr('seed'); w = g.xyz(g.white(g.comb(sd, 3.1, 7.7))[1]); band = g.m('MULTIPLY', g.m('LESS_THAN', g.m('ABSOLUTE', g.m('SUBTRACT', v, g.m('ADD', .05, g.m('MULTIPLY', w[0], .07)))), g.m('ADD', .012, g.m('MULTIPLY', w[1], .02))), g.m('GREATER_THAN', w[2], .3))      # a printed label
    g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(g.m('MULTIPLY', band, .85), tint(g), g.ramp(w[1], [(0, (.72, .70, .64)), (.5, (.70, .10, .05)), (.7, (.74, .55, .10)), (.85, (.05, .10, .28))], 'CONSTANT')), 'Roughness': .38}).outputs[0]); M['sh_goods'] = m
    m, g = material('sh_floor'); x, y, _ = g.xyz(g.pos()); a, b = g.m('DIVIDE', x, .3), g.m('DIVIDE', y, .3); t = g.white(g.comb(g.m('FLOOR', a), g.m('FLOOR', b), 1))[0]; ln = g.m('MAXIMUM', g.m('LESS_THAN', g.m('FRACT', a), .02), g.m('LESS_THAN', g.m('FRACT', b), .02)); n = g.noise(g.pos(), 1.6, 4, .6)
    g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', tint(g), scale=g.m('MULTIPLY', g.m('SUBTRACT', 1.0, g.m('MULTIPLY', ln, .6)), g.m('MULTIPLY', g.rng(t, 0, 1, .82, 1.0), g.rng(n, .3, .7, .8, 1.05)))), 'Roughness': g.rng(n, .35, .65, .10, .32)}).outputs[0]); M['sh_floor'] = m
    m, g = material('sh_glow'); g.out(g.n('Emission', {'Color': tint(g), 'Strength': 1.0}).outputs[0]); m.cycles.emission_sampling = 'NONE'; M['sh_glow'] = m
    m, g = material('sh_pane'); n = g.noise(g.vm('MULTIPLY', g.pos(), (3, 3, .5)), 1.2, 4, .6); fr = g.n('LayerWeight', {'Blend': .22}).outputs['Fresnel']; g.out(g.n('MixShader', {0: g.m('ADD', .03, g.m('MULTIPLY', fr, .42)), 1: g.n('BsdfTransparent', {'Color': (.93, .95, .94)}).outputs[0], 2: g.n('BsdfGlossy', {'Color': (.9, .9, .9), 'Roughness': g.rng(n, .4, .7, .02, .10)}).outputs[0]}).outputs[0]); M['sh_pane'] = m
    m, g = material('sh_steam'); u, v, _ = g.xyz(g.uv()); n = g.noise(g.vm('MULTIPLY', g.pos(), (3.2, 3.2, 1.3)), 1.0, 5, .6, dist=.8); k = g.m('MULTIPLY', g.rng(n, .42, .72), g.m('MULTIPLY', g.rng(g.m('ABSOLUTE', g.m('SUBTRACT', u, .5)), .5, .1, smooth=True), g.m('MULTIPLY', g.rng(v, 0, .15), g.rng(v, 1, .35, smooth=True)))); g.out(g.n('MixShader', {0: g.m('MULTIPLY', k, .55), 1: g.n('BsdfTransparent').outputs[0], 2: g.n('Emission', {'Color': (1, .80, .58), 'Strength': .5}).outputs[0]}).outputs[0]); m.cycles.emission_sampling = 'NONE'; M['sh_steam'] = m
    # upstairs: colour x baked light
    for nm in ('fl_lit', 'fl_sheer'):
        m, g = material(nm); n = g.noise(g.pos(), 4.0, 4, .6); e = g.n('Emission', {'Color': g.mix(1.0, tint(g), g.attr('lit', out='Color'), 'MULTIPLY'), 'Strength': g.rng(n, .25, .75, .86, 1.08)}).outputs[0]
        if nm == 'fl_sheer': e = g.n('MixShader', {0: .55, 1: g.n('BsdfTransparent').outputs[0], 2: e}).outputs[0]
        g.out(e); m.cycles.emission_sampling = 'NONE'; M[nm] = m


# ================================================================ one shop
class Room:
    """x = 0 is the end nearest the camera, x = w the far end wall, y goes into the shop, z up from the pavement slab at .15."""
    H = 2.95
    def __init__(s, col, F, w, h, side, seed, D=5.6): s.col, s.w, s.h, s.side, s.D, s.r = col, w, h, side, D, random.Random(seed); s.F = F; s.z0 = .15; s.b = builder(); s.b.M = F; s.X = (lambda x: x) if side > 0 else (lambda x: w - x)
    def box(s, c, x0, x1, y0, y1, z0, z1, mat='sh_matte', seed=None):
        a, b = sorted((s.X(x0), s.X(x1))); s.b.c = c
        if seed is not None: s.b.cur_seed = seed
        s.b.bx(a, b, y0, y1, z0, z1, mat)
    def quad(s, c, pts, mat='sh_matte'): s.b.c = c; s.b.quad(*[(s.X(x), y, z) for x, y, z in pts], mat)
    def tube(s, c, p, q, r, mat='sh_metal', n=8, r1=None): s.b.c = c; s.b.tube((s.X(p[0]), *p[1:]), (s.X(q[0]), *q[1:]), r, n, mat, r1)
    def turn(s, c, x, y, z, prof, mat='sh_gloss', n=16, axis='Z'): s.b.c = c; s.b.M = s.F @ Matrix.Translation((s.X(x), y, z)); s.b.revolve(prof, n, mat, axis); s.b.M = s.F
    def write(s, c, t, x, y, z, size, on='back', mat='sh_matte', vertical=False, bold=.012, wide=None):
        """on: 'back' faces the street, 'end' faces the camera from the far end wall. wide: the most it may take."""
        t2 = layout.SWAP.get(t, t)
        if wide and not vertical: size = min(size, wide / C.text_w(t2, bold))
        s.b.c = c; R = (1, 0, 0) if on == 'back' else (0, -s.side, 0); C.text(s.b, t, (s.X(x), y, z), R, (0, 0, 1), size, mat, vertical, bold)
    def lamp(s, x, y, z, p, c, w, h, aim=None): a, q = s.F @ Vector((s.X(x), y, z)), s.F @ Vector((s.X(aim[0]), *aim[1:]) if aim else (s.X(x), y + .001, 0)); l = light('In_shop', s.col, 'AREA', a, q, p * GAIN, c, w, h); l.visible_camera = l.visible_glossy = False
    def folk(s, x, y, a=0., kind='stand', c=(.03, .035, .05)):
        a = a if s.side > 0 else -a
        if FOLK: return FOLK(s.F @ Matrix.Translation((s.X(x), y, s.z0)) @ Matrix.Rotation(a, 4, 'Z'), kind, s.col)
        s.b.c = c; detail.figure(s.b, s.X(x), y, s.z0, 1.62 + .12 * s.r.random(), a, 'sh_matte', False)
    # ---- parts every shop has
    def shell(s, wall=WHITE, floor=(.42, .40, .36), ceil=(.50, .50, .48), end=None):
        w, D, H, z = s.w, s.D, s.H, s.z0; q = s.quad; q(floor, [(.12, .1, z), (w - .12, .1, z), (w - .12, D, z), (.12, D, z)], 'sh_floor'); q(ceil, [(.12, D, H), (w - .12, D, H), (w - .12, .1, H), (.12, .1, H)]); q(wall, [(.12, D, z), (w - .12, D, z), (w - .12, D, H), (.12, D, H)]); q(wall, [(.12, .1, z), (.12, D, z), (.12, D, H), (.12, .1, H)]); q(end or wall, [(w - .12, D, z), (w - .12, .1, z), (w - .12, .1, H), (w - .12, D, H)])
        s.box((.05, .05, .055), .12, w - .12, D - .04, D, z, z + .10); s.box((.05, .05, .055), w - .16, w - .12, .2, D, z, z + .10)
    def front(s, name, sub='', door=None, sill=.45, post=(.30, .30, .31), board=(.05, .05, .055), ink=(.75, .70, .60), bays=None, stick=(), bold=.012):
        """Concrete piers, a name board, glass in metal frames and a pair of sliding doors. door: its middle."""
        w, z, H = s.w, s.z0, 2.75; s.b.c = WHITE; top = s.h - .55; door = w - 1.35 if door is None else door; dw = .92
        for a, c in ((0, .14), (w - .14, w)): s.b.M = s.F; s.b.bx(min(s.X(a), s.X(c)), max(s.X(a), s.X(c)), -.004, .35, 0, s.h, 'concd')
        s.b.bx(0, w, -.004, .3, top, s.h, 'concd'); s.box(board, .14, w - .14, -.05, .24, H, top, 'sh_gloss'); s.box(post, .14, w - .14, -.07, -.05, H, H + .04, 'sh_metal'); s.box(post, .14, w - .14, -.07, -.05, top - .04, top, 'sh_metal')
        s.write(ink, name, w * (.5 if not sub else .38), -.07, (H + top) / 2, .52, wide=w * (.86 if not sub else .58), bold=bold); sub and s.write(ink, sub, w * .82, -.07, (H + top) / 2 - .05, .22, wide=w * .30)
        d0, d1 = door - dw, door + dw; fr = lambda *a: s.box(post, *a, 'sh_metal'); fr(.14, w - .14, .08, .16, H - .06, H); fr(.14, w - .14, .08, .16, 2.22, 2.27)
        for a, c in ((.14, d0), (d1, w - .14)):
            if c - a < .15: continue
            sill and s.box(post, a, c, .06, .18, z, z + sill, 'sh_gloss'); n = max(1, round((c - a) / 1.25)); fr(a, c, .08, .16, z + sill, z + sill + .05); [fr(a + (c - a) * k / n - .022, a + (c - a) * k / n + .022, .08, .16, z + sill, H) for k in range(n + 1)]; s.quad(WHITE, [(a, .12, z + sill), (c, .12, z + sill), (c, .12, H), (a, .12, H)], 'sh_pane')
        for k, (a, c) in enumerate(((d0, door), (door, d1))):      # two sliding leaves, long handles, a band of dots at eye height
            y = .10 + .05 * k; [fr(x, x + .05, y, y + .04, z, 2.22) for x in (a, c - .05)]; fr(a, c, y, y + .04, z, z + .12); fr(a, c, y, y + .04, 2.16, 2.22); s.quad(WHITE, [(a, y + .02, z), (c, y + .02, z), (c, y + .02, 2.2), (a, y + .02, 2.2)], 'sh_pane'); hx = c - .11 if k == 0 else a + .11; s.tube((.5, .5, .5), (hx, y - .04, .85), (hx, y - .04, 1.45), .013); [s.box((.6, .6, .58), a + .12 + .1 * i, a + .15 + .1 * i, y + .012, y + .016, 1.30, 1.33) for i in range(8)]
        s.quad(WHITE, [(d0, .12, 2.27), (d1, .12, 2.27), (d1, .12, H), (d0, .12, H)], 'sh_pane'); s.box((.035, .03, .028), d0 + .1, d1 - .1, -.75, -.02, z, z + .012); s.box((.08, .08, .09), door - .12, door + .12, .02, .08, 2.29, 2.36, 'sh_gloss')
        for t, x, zz, sz, c in stick: s.write(c, t, x, .10, zz, sz)
    def tubes(s, ys, c=(1, .93, .82), k=2.6, n=None, z=None):
        z = z or s.H; n = n or max(1, round((s.w - .8) / 1.7))
        for y in ys:
            for i in range(n): x = .4 + (s.w - .8) * (i + .5) / n; s.box((.4, .4, .4), x - .64, x + .64, y - .12, y + .12, z - .06, z); s.box(tuple(v * k for v in c), x - .61, x + .61, y - .09, y + .09, z - .068, z - .06, 'sh_glow')
    def goods(s, x0, x1, y0, y1, z, h, pal=GOODS, sz=(.07, .16), along='x', gap=.05, face=1, bottle=.3):
        """One shelf of stock: every article stands several times side by side, some have run out."""
        r = s.r; p = x0 if along == 'x' else y0; e = x1 if along == 'x' else y1
        while p < e - .04:
            wd = r.uniform(*sz); hh = min(h * .94, h * r.uniform(.5, .95)); c = r.choice(pal); f = r.uniform(.7, 1.15); c = tuple(v * f for v in c); sd = r.random(); bt = r.random() < bottle
            for _ in range(r.randint(1, 4)):
                if p + wd > e: break
                if r.random() > gap:
                    a, b_ = p + .004, p + wd - .004; j = r.uniform(0, .05)
                    for q0, q1, z1, z2 in (((0, 1, 0, .68), (.3, .7, .68, 1)) if bt else ((0, 1, 0, 1),)):
                        A, B = a + (b_ - a) * q0, a + (b_ - a) * q1; q = (A, B, y0 + j, y1) if along == 'x' else (x0 + j, x1, A, B); s.box(c, *q, z + hh * z1, z + hh * z2, 'sh_goods', sd)
                p += wd
            p += r.uniform(0, .02)
    def rack(s, x0, x1, y0, y1, z0, z1, n, along='x', c=(.55, .55, .53), back=None, tags=True, **k):
        """Shelves with stock. along: the way they run; the open side is -y (along x) or -x (along y)."""
        s.box(back or c, *((x0, x1, y1 - .03, y1) if along == 'x' else (x1 - .03, x1, y0, y1)), z0, z1); st = (z1 - z0) / n
        for i in range(n):
            z = z0 + st * i + .03; s.box(c, x0, x1, y0, y1, z - .025, z)
            if tags: s.box((.7, .66, .5), *((x0, x1, y0 - .008, y0) if along == 'x' else (x0 - .008, x0, y0, y1)), z - .035, z + .004)
            s.goods(x0 + .02, x1 - .04, y0 + .03, y1 - .04, z, st - .06, along=along, **k)
        for a in ((x0, x0 + .03), (x1 - .03, x1)) if along == 'x' else ((y0, y0 + .03), (y1 - .03, y1)): s.box(c, *((*a, y0, y1) if along == 'x' else (x0, x1, *a)), z0, z1 + .02)
    def bill(s, c, ink, t, u, z, w, h, on='end', sub=None, vertical=False, bold=.012):
        """A printed bill with real words, on the end wall (u = y) or the back wall (u = x)."""
        d = .125; pts = [(s.w - d, u + a * w / 2, z + b * h / 2) for a, b in ((1, -1), (-1, -1), (-1, 1), (1, 1))] if on == 'end' else [(u + a * w / 2, s.D - .01, z + b * h / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; s.quad(c, pts); q = (s.w - d - .006, u) if on == 'end' else (u, s.D - .016)
        n = len(t); sz = min(w * .72, h * .8 / (n * 1.1)) if vertical else min(h * .5, w * .86 / C.text_w(t, bold)); s.write(ink, t, *q, z + (h * .12 if sub else 0), sz, on, vertical=vertical, bold=bold); sub and s.write(ink, sub, *q, z - h * .32, h * .15, on, wide=w * .8)
    def done(s, name): s.b.M = s.F; s.b.build(f'Shop_{name}', s.col)


# ================================================================ the trades
def konbini(s):
    w, D = s.w, s.D; s.shell((.60, .60, .58), (.50, .50, .48)); s.front('ツキヒ商店', '酒・たばこ', door=1.35, sill=.5, board=(.50, .49, .46), ink=(.03, .10, .26), stick=(('営業中', w - 1.2, 2.45, .16, (.6, .05, .03)), ('宅配便', w - 2.3, .95, .13, (.05, .12, .3)), ('コピー', w - 1.4, .95, .13, (.05, .12, .3)))); s.box((.42, .04, .03), .14, w - .14, -.075, -.05, 2.80, 2.90); s.box((.70, .40, .04), .14, w - .14, -.075, -.05, 2.92, 2.96)
    s.rack(2.5, w - .5, .32, .62, .35, 1.25, 3, pal=[(.62, .10, .12), (.10, .30, .45), (.68, .60, .15), (.60, .58, .55), (.45, .10, .30)], sz=(.20, .23), bottle=0, tags=False)      # magazines at the window
    for y in np.arange(.5, 4.6, .82):      # cold cabinets along the far end
        s.box((.12, .13, .14), w - .84, w - .13, y - .41, y + .41, s.z0, 2.25, 'sh_gloss'); s.box((1.15, 1.35, 1.45), w - .845, w - .84, y - .36, y + .36, .42, 2.08, 'sh_glow'); [(s.box((.45, .5, .52), w - .90, w - .845, y - .36, y + .36, z - .02, z), s.goods(w - .90, w - .85, y - .35, y + .35, z, .25, sz=(.06, .08), along='y', bottle=.8, gap=.03)) for z in np.arange(.44, 1.9, .30)]; s.box((.25, .26, .28), w - .95, w - .92, y - .41, y - .37, .36, 2.12, 'sh_metal'); s.box((.6, .6, .6), w - .98, w - .96, y + .28, y + .30, 1.0, 1.5, 'sh_metal'); s.quad(WHITE, [(w - .93, y + .37, .4), (w - .93, y - .37, .4), (w - .93, y - .37, 2.1), (w - .93, y + .37, 2.1)], 'sh_pane')
    s.box((.03, .16, .34), w - .86, w - .14, .1, 4.55, 2.27, 2.72); s.write((.62, .64, .62), '飲料・お酒', w - .875, 2.3, 2.48, .30, 'end')
    for y in (1.75, 3.35): s.rack(.9, w - 1.75, y, y + .36, s.z0, 1.5, 4, pal=GOODS); s.box((.5, .5, .48), .88, .93, y, y + .7, s.z0, 1.52)
    s.box((.45, .44, .42), .2, .85, 2.2, 4.8, s.z0, 1.05, 'sh_gloss'); s.box((.02, .02, .025), .35, .65, 2.6, 2.9, 1.05, 1.35, 'sh_gloss'); s.folk(.5, 3.2, .8, 'staff', (.05, .14, .30)); s.folk(w - 1.6, 1.2, 1.4, 'browse', (.16, .12, .08))
    s.rack(.3, w - 1.0, D - .5, D - .1, s.z0, 2.2, 6); s.tubes((1.2, 2.7, 4.2), (.86, .95, 1.0), 2.6); s.lamp(w / 2, 1.6, 2.85, 46, (.90, .96, 1), w * .7, 1.6); s.lamp(w / 2, 4.0, 2.85, 26, (.90, .96, 1), w * .7, 1.2)
def pharmacy(s):
    w, D = s.w, s.D; s.shell((.60, .62, .60), (.46, .48, .46)); s.front('水鏡薬局', '処方せん受付', door=1.35, board=(.46, .50, .47), ink=(.02, .20, .10), stick=(('くすり', w - 1.3, 2.45, .18, (.02, .30, .12)),)); s.rack(w - .55, w - .13, .4, 4.6, s.z0, 2.45, 7, 'y', sz=(.05, .13), pal=[(.62, .62, .60), (.05, .32, .16), (.60, .10, .06), (.08, .22, .42), (.66, .50, .10)], bottle=.35); s.rack(.6, w - 1.5, 1.9, 2.3, s.z0, 1.4, 4, pal=GOODS); s.rack(.3, w - .8, D - .5, D - .1, 1.0, 2.5, 5, bottle=.6)
    s.box((.50, .52, .50), .4, w - 1.4, 3.6, 4.1, s.z0, 1.1, 'sh_gloss'); s.folk(1.8, 4.5, 0, 'staff', (.60, .60, .58)); s.tubes((1.3, 3.2), (.88, 1, .96)); s.lamp(w / 2, 1.8, 2.85, 48, (.90, 1, .96), w * .7, 1.8)
def ramen(s):
    w, D = s.w, s.D; r = s.r; s.shell((.42, .28, .15), (.20, .13, .09), (.20, .12, .07), end=(.46, .30, .16)); s.front(('中華そば', '麺処 風原', 'らーめん 一番星', 'らーめん 三日月')[0] if w < 5.8 else '麺処 かぜはら', door=w * .5, sill=.75, post=(.12, .055, .025), board=(.10, .045, .02), ink=(.72, .56, .34), stick=(('営業中', w - .9, 2.42, .17, (.6, .08, .03)),), bold=forms.BRUSH)
    n = 5; x0 = w * .5 - 1.15      # noren: split curtain, a sign on each strip
    for k, t in enumerate('ラーメン'): a = x0 + .575 * k; q = [(a + .015, -.10, 1.62), (a + .56, -.12 + .03 * (k % 2), 1.62), (a + .56, -.10, 2.24), (a + .015, -.10, 2.24)]; s.quad((.36, .025, .015), q)
    s.write((.62, .54, .42), 'ラーメン', w * .5, -.135, 1.96, .46, wide=2.2, bold=forms.BRUSH); s.tube((.2, .1, .05), (x0 - .1, -.10, 2.25), (x0 + 2.4, -.10, 2.25), .018, 'sh_matte')
    s.box((.30, .06, .03), .5, w - .13, 1.55, 1.95, 1.02, 1.08, 'sh_gloss'); s.box((.16, .07, .03), .5, w - .13, 1.62, 1.92, s.z0, 1.02); s.box((.26, .12, .05), .5, w - .13, 1.9, 1.98, 1.08, 1.28)      # counter
    for k in range(int((w - 1.0) / .62)):
        x = .85 + .62 * k; s.turn(RED, x, 1.15, s.z0 + .60, [(0, 0), (.15, 0), (.165, .03), (.15, .07), (0, .075)]); s.tube(STEEL, (x, 1.15, s.z0), (x, 1.15, s.z0 + .6), .025); s.turn((.6, .57, .5), x, 1.70, 1.08, [(.04, 0), (.095, .07), (.10, .07), (.05, .01)], n=12) if r.random() < .6 else None; s.box((.4, .2, .05), x + .2, x + .26, 1.80, 1.86, 1.08, 1.21); s.tube((.4, .03, .02), (x + .33, 1.83, 1.08), (x + .33, 1.83, 1.22), .022, 'sh_gloss')
    s.box((.38, .39, .40), .4, w - .13, 2.7, 3.35, s.z0, .95, 'sh_metal'); s.box((.32, .33, .34), .4, w - .13, 2.65, 3.45, 2.25, 2.7, 'sh_metal'); [(s.turn((.5, .5, .5), x, 3.0, .95, [(0, .0), (.21, 0), (.21, .38), (.23, .39), (.19, .39), (.19, .30), (0, .30)], 'sh_metal'), s.quad(WHITE, [(x - .4, 2.95, 1.25), (x + .4, 2.95, 1.25), (x + .4, 2.95, 2.5), (x - .4, 2.95, 2.5)], 'sh_steam')) for x in np.arange(1.2, w - .5, 1.15)]
    s.rack(.4, w - .2, D - .45, D - .1, 1.2, 2.5, 3, c=(.25, .13, .06), pal=[(.6, .58, .52), (.10, .16, .32), (.5, .08, .04), (.30, .16, .07)], sz=(.10, .2), bottle=.2, tags=False)
    for k, t in enumerate(('醤油', '味噌', '塩', '餃子', '炒飯', '煮卵', '叉焼', '定食')): s.bill((.66, .58, .40), (.05, .02, .01), t, .55 + .30 * k, 2.35, .24, .62, vertical=True, bold=forms.BRUSH)      # the menu on wooden slips
    s.bill((.60, .10, .05), (.70, .58, .36), '麦酒', .8, 1.62, .46, .62, sub='冷えてます'); s.bill((.62, .56, .42), (.45, .04, .02), '大盛無料', 1.6, 1.60, .60, .40)
    s.folk(w * .42, 2.35, 0, 'cook', (.55, .54, .50)); s.folk(w - 1.6, 1.05, math.pi, 'stand', (.05, .05, .08)); s.folk(w - 2.9, 1.05, math.pi, 'stand', (.14, .08, .05)) if w > 5 else None
    for x in np.arange(1.0, w - .3, 1.24): s.tube(DARK, (x, 1.7, s.H), (x, 1.7, 2.32), .008); s.turn((.10, .03, .02), x, 1.7, 2.14, [(.02, .18), (.05, .17), (.17, .02), (.16, .01)]); s.turn((4.2, 2.5, 1.1), x, 1.7, 2.12, [(0, .10), (.06, .07), (.06, .02), (0, -.02)], 'sh_glow', 10)
    s.lamp(w / 2, 1.5, 2.7, 34, (1, .62, .30), w * .75, .8); s.lamp(w / 2, 3.2, 2.2, 14, (1, .74, .46), w * .6, .5); [C.prop('lantern', s.col, s.F @ Matrix.Translation((x, -.35, 2.45)) @ Matrix.Scale(.8, 4)) for x in (.5, w - .5)]
def optician(s):
    w, D = s.w, s.D; r = s.r; s.shell((.62, .62, .60), (.40, .38, .34), end=(.56, .55, .52)); s.front('かすみ眼鏡', 'めがね・レンズ', door=1.25, sill=.55, board=(.06, .08, .11), ink=(.70, .72, .72), stick=(('視力検査', w - 1.0, 2.45, .15, (.62, .62, .6)),))
    def specs(x, y, z, on):      # a pair of glasses on its shelf
        c = r.choice([(.03, .03, .035), (.20, .08, .03), (.35, .03, .03), (.05, .09, .22), (.45, .33, .12)])
        for k in (-.034, .034): (s.box(c, x - .004, x, y + k - .024, y + k + .024, z, z + .036, 'sh_gloss'), s.box((.62, .66, .68), x - .006, x - .004, y + k - .018, y + k + .018, z + .006, z + .030, 'sh_gloss')) if on == 'end' else (s.box(c, x + k - .024, x + k + .024, y - .004, y, z, z + .036, 'sh_gloss'), s.box((.62, .66, .68), x + k - .018, x + k + .018, y - .006, y - .004, z + .006, z + .030, 'sh_gloss'))
        s.box(c, *((x - .004, x, y - .012, y + .012) if on == 'end' else (x - .012, x + .012, y - .004, y)), z + .020, z + .028, 'sh_gloss')
    for i in range(7):           # lit display wall on the far end
        z = .95 + .22 * i; s.box((.75, .78, .80), w - .32, w - .13, .35, 2.75, z - .018, z, 'sh_gloss'); s.box((1.0, .98, .92), w - .325, w - .32, .35, 2.75, z - .018, z - .006, 'sh_glow'); [specs(w - .22, y, z + .002, 'end') for y in np.arange(.48, 2.7, .165)]
    s.box((.30, .20, .12), w - .42, w - .13, .30, 2.80, s.z0, .86, 'sh_gloss'); [s.box((.18, .12, .07), w - .43, w - .42, y, y + .55, .30, .80, 'sh_gloss') for y in (.36, .97, 1.58, 2.19)]
    s.box((1.05, 1.02, .95), w - .17, w - .13, 3.15, 3.85, 1.05, 2.35, 'sh_glow')      # the test chart: rings with a gap
    for i, n in enumerate((1, 2, 3, 4, 5)):
        for k in range(n): sz = .26 - .042 * i; s.write((.02, .02, .02), 'C', w - .18, 3.5 + (k - (n - 1) / 2) * .13, 2.18 - .23 * i, sz, 'end')
    s.box((.40, .39, .37), 1.0, 2.6, 2.3, 2.85, s.z0, .95, 'sh_gloss'); s.box((.55, .60, .62), 1.05, 2.55, 2.32, 2.83, .95, .98, 'sh_gloss'); [s.tube(STEEL, (x, 2.6, .98), (x, 2.6, 1.2), .008) for x in (1.4, 2.2)]; [s.turn((.62, .66, .68), x, 2.58, 1.32, [(0, -.004), (.12, -.004), (.12, .004), (0, .004)], 'sh_metal', 20, 'Y') for x in (1.4, 2.2)]
    [specs(x, .48, z, 'back') for z in (.98, 1.22) for x in np.arange(2.55, w - .5, .19)]; [s.box((.66, .70, .72), 2.45, w - .45, .42, .62, z - .02, z, 'sh_gloss') for z in (.96, 1.20)]
    s.write((.20, .24, .28), '霞光学', w / 2, D - .03, 2.2, .42); s.folk(1.7, 3.35, 0, 'staff', (.55, .55, .54)); s.folk(w - 1.0, 1.7, 1.3, 'browse', (.10, .05, .05)); s.tubes((1.0, 2.5), (1, .97, .92), 2.4, 2); s.lamp(w / 2, 1.7, 2.85, 40, (1, .95, .88), w * .7, 1.8)
def teller(s):
    w, D = s.w, s.D; s.shell((.44, .40, .33), (.24, .20, .16), (.40, .37, .32), end=(.10, .19, .15)); s.front('十億行', '第一窓口', door=1.25, sill=.55, board=(.05, .13, .10), ink=(.68, .60, .40), stick=(('平日 九時〜三時', w - 1.05, .92, .10, (.6, .58, .5)),))
    s.box((.012, .014, .014), w - .22, w - .13, .5, 3.6, 1.25, 2.72, 'sh_gloss')      # the board that counts the rows
    for t, z, sz, c in (('1,000,000,000', 2.42, .34, (.95, .55, .12)), ('ROWS READ', 2.10, .15, (.45, .50, .48)), ('受付番号  128', 1.78, .24, (.20, .85, .45)), ('窓口  三番', 1.45, .20, (.95, .55, .12))): s.write(tuple(v * 1.1 for v in c), t, w - .23, 2.05, z, sz, 'end', 'sh_glow', wide=2.8)
    s.box((.20, .10, .045), .6, w - .13, 2.7, 3.15, s.z0, 1.10, 'sh_gloss'); s.box((.42, .34, .22), .55, w - .13, 2.62, 3.2, 1.10, 1.15, 'sh_gloss'); s.box((.20, .10, .045), .6, w - .13, 2.72, 2.80, 2.25, 2.5, 'sh_gloss')      # counter with wickets
    for k in range(3): x = 1.0 + 1.15 * k; s.box((.45, .33, .12), x - .06, x, 2.72, 2.78, 1.15, 2.25, 'sh_metal'); s.write((.75, .62, .35), '一二三'[k], x + .52, 2.70, 2.37, .18); s.folk(x + .5, 3.6, 0, 'staff', (.05, .07, .10)) if k != 1 else None; s.turn((.03, .16, .08), x + .85, 2.95, 1.40, [(0, .08), (.10, .07), (.13, 0), (.12, 0)]); s.box((2.4, 1.9, 1.1), x + .77, x + .93, 2.87, 3.03, 1.385, 1.395, 'sh_glow')
    for k in range(3): x = 1.0 + .62 * k; s.box((.25, .05, .035), x, x + .54, 1.35, 1.80, .50, .58, 'sh_gloss'); s.box((.25, .05, .035), x, x + .54, 1.30, 1.36, .60, .98, 'sh_gloss'); s.tube(STEEL, (x + .27, 1.6, s.z0), (x + .27, 1.6, .5), .03)
    s.box((.40, .40, .38), w - .75, w - .45, .45, .75, s.z0, 1.15, 'sh_gloss'); s.box((.5, .9, 1.1), w - .755, w - .75, .50, .70, .90, 1.08, 'sh_glow'); s.rack(.4, w - .3, D - .45, D - .1, s.z0, 2.6, 7, c=(.20, .11, .05), pal=SPINES, sz=(.05, .08), bottle=0, tags=False, gap=.01); s.folk(1.9, 2.25, math.pi, 'stand', (.18, .14, .10)); s.tubes((1.4,), (1, .86, .62), 2.0, 2); s.lamp(w / 2, 1.6, 2.85, 34, (1, .84, .60), w * .7, 1.6); s.lamp(w / 2, 4.2, 2.85, 14, (1, .84, .60), w * .6, .8)
def books(s):
    w, D = s.w, s.D; r = s.r; s.shell((.34, .24, .14), (.16, .09, .045), (.30, .22, .14)); s.front('古書 水鏡堂', '買取いたします', door=1.35, sill=.35, post=(.09, .045, .02), board=(.07, .05, .035), ink=(.66, .56, .38), stick=(('文庫', w - 1.0, 2.45, .2, (.62, .56, .42)), ('全集', w - 2.2, 2.45, .2, (.62, .56, .42)))); wd = (.17, .085, .035); K = dict(c=wd, pal=SPINES, sz=(.018, .05), bottle=0, tags=False, gap=.02)
    s.rack(w - .42, w - .13, .3, 4.4, s.z0, 2.85, 8, 'y', **K); s.rack(2.6, w - 1.35, 1.7, 2.0, s.z0, 2.15, 6, **K); s.rack(.8, w - 1.35, 3.6, 3.9, s.z0, 2.15, 6, **K); s.rack(.13, w - .2, D - .4, D - .1, s.z0, 2.85, 8, **K)
    for x in np.arange(2.75, w - .7, .52):      # tables of piles behind the glass
        s.box(wd, x - .24, x + .24, .35, .85, .70, .75)
        for a in (-.12, .10):
            for j in range(2): z = .75; y = .48 + .24 * j; n = r.randint(3, 9); [s.box(tuple(v * r.uniform(.8, 1.2) for v in r.choice(SPINES)), x + a - .085 + r.uniform(-.01, .01), x + a + .085, y - .11, y + .10, z + .028 * i, z + .028 * (i + 1) - .002) for i in range(n)]
    s.tube((.25, .14, .06), (w - .85, 2.1, s.z0), (w - .48, 2.1, 2.5), .022, 'sh_matte'); s.tube((.25, .14, .06), (w - .85, 2.5, s.z0), (w - .48, 2.5, 2.5), .022, 'sh_matte'); [s.tube((.25, .14, .06), (w - .85 + .37 * q, 2.1, s.z0 + 2.35 * q), (w - .85 + .37 * q, 2.5, s.z0 + 2.35 * q), .014, 'sh_matte') for q in np.arange(.1, 1, .12)]
    for t, y in (('文学', .9), ('歴史', 1.9), ('科学', 2.9), ('地図', 3.9)): s.quad((.60, .54, .40), [(w - .44, y + .14, 2.42), (w - .44, y - .14, 2.42), (w - .44, y - .14, 2.80), (w - .44, y + .14, 2.80)]); s.write((.05, .02, .01), t, w - .45, y, 2.61, .15, 'end', vertical=True)
    s.box(wd, .3, 1.0, 2.6, 3.3, s.z0, .95); s.turn((2.6, 1.5, .55), .65, 2.9, 1.28, [(0, .10), (.08, .09), (.14, 0), (0, 0)], 'sh_glow'); s.tube(STEEL, (.65, 2.9, .95), (.65, 2.9, 1.28), .012); s.folk(.65, 3.45, 0, 'staff', (.12, .10, .09)); s.folk(w - 1.15, 1.25, 1.4, 'browse', (.05, .07, .12))
    for x in (1.8, w - 1.7): s.tube(DARK, (x, 1.35, s.H), (x, 1.35, 2.5), .008); s.turn((.05, .12, .09), x, 1.35, 2.38, [(.02, .14), (.06, .12), (.19, .0), (.18, 0)]); s.turn((3.6, 2.5, 1.4), x, 1.35, 2.35, [(0, .09), (.055, .06), (.055, .02), (0, -.02)], 'sh_glow', 10)
    s.lamp(w / 2, 1.3, 2.8, 36, (1, .74, .44), w * .7, 1.2); s.lamp(w / 2, 3.4, 2.8, 14, (1, .74, .44), w * .6, .6)
def hotel(s):
    w, D = s.w, s.D; s.shell((.40, .27, .17), (.16, .025, .02), (.42, .34, .24), end=(.30, .16, .08)); s.front('ホテル ノクターン', door=1.5, sill=.3, post=(.42, .30, .12), board=(.05, .025, .03), ink=(.72, .56, .28)); s.box((.20, .09, .035), w - 1.5, w - .13, 2.0, 2.5, s.z0, 1.12, 'sh_gloss'); s.box((.5, .46, .40), w - 1.55, w - .13, 1.95, 2.52, 1.12, 1.16, 'sh_gloss')
    s.box((.22, .11, .05), w - .24, w - .13, .5, 1.85, .9, 2.4, 'sh_gloss')      # pigeonholes with keys
    for i in range(6):
        for k in range(7): y, z = .60 + .175 * k, 1.0 + .225 * i; s.box((.03, .015, .01), w - .245, w - .24, y, y + .14, z, z + .18); s.box((.62, .45, .14), w - .26, w - .245, y + .06, y + .08, z + .04, z + .12, 'sh_metal') if s.r.random() < .7 else None
    s.write((.72, .56, .28), 'フロント', w - .25, 1.2, 2.58, .20, 'end'); s.folk(w - .8, 2.9, .5, 'staff', (.04, .04, .05))
    for y in (3.0, 3.6, 4.2): s.turn((.62, .60, .54), w - .15, y, 1.95, [(0, 0), (.18, 0), (.18, .03), (0, .03)], 'sh_matte', 20, 'X'); s.box(DARK, w - .17, w - .155, y - .008, y + .008, 1.95, 2.07); s.box(DARK, w - .17, w - .155, y, y + .08, 1.945, 1.96)
    s.box((.26, .03, .03), 2.6, 4.2, .75, 1.35, s.z0 + .1, .55, 'sh_gloss') if w > 5.5 else None; s.box((.26, .03, .03), 2.6, 4.2, 1.35, 1.55, s.z0 + .1, .95, 'sh_gloss') if w > 5.5 else None; plant(s, 2.3, .6, 1.5); plant(s, w - .5, .45, 1.3)
    s.b.c = (.30, .06, .04); s.box((.30, .06, .04), .5, w - 1.8, D - .16, D - .1, .5, 2.3); s.bill((.50, .42, .30), (.10, .05, .03), '朧', w * .45, 1.5, .9, 1.2, 'back')
    s.tube((.5, .36, .14), (w * .55, 1.3, s.H), (w * .55, 1.3, 2.45), .012); [s.turn((3.0, 2.2, 1.3), w * .55 + .26 * math.cos(a), 1.3 + .26 * math.sin(a), 2.32, [(0, .09), (.07, .06), (.08, 0), (0, -.05)], 'sh_glow', 10) for a in np.arange(0, 6.2, 1.256)]; s.lamp(w * .55, 1.4, 2.5, 62, (1, .74, .46), w * .55, 1.0)
def plant(s, x, y, h):
    r = s.r; s.turn((.45, .43, .40), x, y, s.z0, [(0, 0), (.13, 0), (.17, .30), (.15, .30), (.14, .26), (0, .26)])
    for _ in range(16):
        a, l = r.uniform(0, 6.28), r.uniform(.25, .5); p = Vector((x, y, s.z0 + .28)); q = p + Vector((math.cos(a) * l * .5, math.sin(a) * l * .5, (h - .3) * r.uniform(.5, 1))); t = q + Vector((math.cos(a) * l * .5, math.sin(a) * l * .5, -.12)); n = Vector((-math.sin(a), math.cos(a), 0)) * .04; c = (.03, r.uniform(.09, .17), .035); s.tube((.05, .09, .03), p, q, .006, 'sh_matte', 4); s.quad(c, [tuple(q - n * .4), tuple(q + n * .4), tuple(q.lerp(t, .5) + n), tuple(q.lerp(t, .5) - n)]); s.quad(c, [tuple(q.lerp(t, .5) - n), tuple(q.lerp(t, .5) + n), tuple(t + n * .1), tuple(t - n * .1)])
def cafe(s):
    w, D = s.w, s.D; s.shell((.34, .22, .12), (.13, .06, .03), (.26, .18, .11), end=(.30, .15, .07)); s.front('純喫茶 すずらん', '珈琲', door=1.4, sill=.6, post=(.10, .045, .02), board=(.14, .06, .025), ink=(.74, .62, .40)); red = (.33, .02, .02)
    for k in range(int((w - 2.6) / 1.75)):      # booths at the window
        x = 2.7 + 1.75 * k
        for a, c in ((x, x + .45), (x + 1.15, x + 1.6)): s.box(red, a, c, .45, 1.6, .3, .58, 'sh_gloss')
        s.box(red, x - .08, x, .45, 1.6, .3, 1.25, 'sh_gloss'); s.box(red, x + 1.6, x + 1.68, .45, 1.6, .3, 1.25, 'sh_gloss'); s.box((.24, .12, .05), x + .52, x + 1.08, .5, 1.5, .78, .82, 'sh_gloss'); s.tube(DARK, (x + .8, 1, s.z0), (x + .8, 1, .78), .03); s.turn((.62, .60, .56), x + .7, .8, .82, [(.02, 0), (.04, .06), (.035, .06), (0, .01)]); s.tube(DARK, (x + .8, 1, s.H), (x + .8, 1, 1.95), .008); s.turn((2.4, 1.0, .30), x + .8, 1, 1.72, [(.03, .2), (.10, .17), (.17, .04), (.16, 0), (0, .02)], 'sh_glow', 14)
    s.rack(w - .4, w - .13, .5, 4.4, 1.3, 2.5, 4, 'y', c=(.17, .08, .03), pal=[(.6, .58, .52), (.12, .20, .30), (.3, .14, .06)], sz=(.09, .12), tags=False, bottle=.5); s.box((.17, .08, .03), w - .75, w - .13, .5, 4.4, s.z0, 1.1, 'sh_gloss'); [s.turn((.55, .40, .20), w - .45, y, 1.1, [(.05, 0), (.07, .10), (.03, .16), (.06, .26), (0, .26)]) for y in (.9, 1.3, 1.7)]
    s.folk(3.25, 1.75, 2.6, 'stand', (.10, .09, .12)); s.folk(w - 1.0, 2.8, -1.3, 'staff', (.05, .05, .05)); s.lamp(w / 2, 1.5, 2.8, 22, (1, .66, .34), w * .7, 1.2)
def bar(s):
    w, D = s.w, s.D; s.shell((.10, .045, .03), (.05, .03, .02), (.05, .03, .025), end=(.12, .05, .03)); s.front(('酒場 宵月', '酒場 宵の口')[w > 6], door=1.4, sill=.9, post=(.05, .03, .02), board=(.035, .018, .02), ink=(.70, .40, .18)); s.box((.95, .50, .16), w - .16, w - .13, .5, 4.2, 1.1, 2.6, 'sh_glow'); [(s.box((.05, .025, .015), w - .42, w - .16, .45, 4.25, z - .03, z), s.goods(w - .34, w - .26, .5, 4.2, z, .32, pal=[(.20, .08, .02), (.05, .14, .06), (.42, .24, .06), (.30, .30, .28), (.28, .03, .02)], sz=(.075, .095), along='y', bottle=1.0, gap=.12)) for z in (1.15, 1.53, 1.91, 2.29)]
    s.box((.16, .06, .025), w - 1.35, w - .95, .5, 4.2, s.z0, 1.12, 'sh_gloss'); s.box((.30, .13, .05), w - 1.42, w - .92, .45, 4.25, 1.12, 1.17, 'sh_gloss'); [(s.turn(RED, w - 1.8, y, .88, [(0, 0), (.16, 0), (.17, .05), (0, .07)]), s.tube(STEEL, (w - 1.8, y, s.z0), (w - 1.8, y, .88), .025)) for y in (.8, 1.45, 2.1, 2.75, 3.4)]
    s.folk(w - .68, 1.6, -1.5, 'staff', (.45, .44, .42)); s.folk(w - 1.85, 2.1, 1.5, 'stand', (.08, .04, .04)); [(s.tube(DARK, (w - 1.15, y, s.H), (w - 1.15, y, 2.2), .008), s.turn((3.0, 1.3, .40), w - 1.15, y, 2.05, [(0, .14), (.07, .12), (.09, 0), (0, 0)], 'sh_glow', 12)) for y in (.9, 1.9, 2.9)]; s.lamp(w - 1.2, 1.6, 2.5, 14, (1, .52, .22), .6, 2.4)
def aquarium(s):
    w, D = s.w, s.D; r = s.r; s.shell((.12, .15, .17), (.12, .14, .15), (.08, .10, .11), end=(.04, .06, .07)); s.front('金魚・錦鯉', '水草 用品', door=1.35, sill=.4, board=(.03, .09, .12), ink=(.72, .36, .14))
    def tank(x0, x1, y0, y1, z):
        [s.box((.012 + .05 * q ** 3, .06 + .26 * q ** 2, .09 + .30 * q ** 2), x0, x1, y0, y1, z + .46 * i / 9, z + .46 * (i + 1) / 9, 'sh_glow') for i in range(9) for q in ((i + 1) / 9,)]; s.box(DARK, x0 - .02, x1 + .02, y0 - .02, y1 + .02, z + .46, z + .52, 'sh_gloss'); s.box((.16, .13, .09), x0 - .01, x1 + .01, y0 - .01, y1 + .01, z, z + .06); on = x1 - x0 < y1 - y0
        for _ in range(9):
            q, zz, l, c = r.uniform(.1, .9), z + r.uniform(.12, .42), r.uniform(.07, .15), r.choice([(1.3, .28, .03), (1.2, .85, .7), (1.2, .50, .06), (.10, .08, .08)]); f = lambda a, b: (x0 - .012, x0 - .006, y0 + (y1 - y0) * q - a, y0 + (y1 - y0) * q + a) if on else (x0 + (x1 - x0) * q - a, x0 + (x1 - x0) * q + a, y0 - .012, y0 - .006); s.box(c, *f(l / 2, 0), zz, zz + l * .42, 'sh_glow')
        for _ in range(7): q, hh = r.uniform(.05, .95), r.uniform(.10, .34); s.box((.03, r.uniform(.12, .30), .05), *((x0 - .011, x0 - .004, y0 + (y1 - y0) * q, y0 + (y1 - y0) * q + .035) if on else (x0 + (x1 - x0) * q, x0 + (x1 - x0) * q + .035, y0 - .011, y0 - .004)), z + .05, z + .05 + hh, 'sh_glow')
    for z in (.45, 1.13, 1.81):
        [tank(w - .55, w - .15, y, y + .82, z) for y in (.45, 1.33, 2.21, 3.09)]; s.box((.06, .06, .065), w - .6, w - .13, .4, 4.0, z - .06, z, 'sh_metal'); [tank(x, x + .9, 2.6, 3.0, z) for x in np.arange(.9, w - 2.0, .98) if z < 1.5]
    s.folk(w - 1.2, 1.5, 1.4, 'browse', (.04, .05, .07)); s.write((.8, .32, .08), '金魚', w * .4, D - .03, 2.2, .6); s.lamp(w - 1.2, 1.8, 2.8, 16, (.55, .90, 1), 1.0, 2.6)
def laundry(s):
    w, D = s.w, s.D; s.shell((.58, .60, .60), (.40, .42, .42), end=(.52, .56, .56)); s.front('コインランドリー', '洗濯・乾燥', door=1.35, sill=.35, board=(.05, .20, .34), ink=(.70, .72, .72), stick=(('年中無休', w - 1.2, 2.45, .16, (.05, .14, .3)),))
    def drum(x, y, z, end, d=.72):
        s.box((.56, .57, .57), *((x - .6, x, y, y + d) if end else (x, x + d, y - .6, y)), z, z + .88, 'sh_gloss'); a, o = ('X', (x - .6, y + d / 2, z + .40)) if end else ('Y', (x + d / 2, y - .6, z + .40)); k = -s.side if end else -1
        s.turn(STEEL, *o, [(.18, 0), (.26, 0), (.26, .05 * k), (.20, .06 * k), (.18, .04 * k)], 'sh_metal', 20, a); s.turn((.015, .02, .03), *o, [(0, .02 * k), (.19, .03 * k)], 'sh_gloss', 20, a); s.box((.05, .16, .30), *((x - .606, x - .6, y + .06, y + d - .06) if end else (x + .06, x + d - .06, y - .606, y - .6)), z + .72, z + .84); s.box((.2, 1.2, .6), *((x - .61, x - .606, y + .10, y + .22) if end else (x + .10, x + .22, y - .61, y - .606)), z + .76, z + .80, 'sh_glow')
    for i in range(5): [drum(w - .13, .4 + .76 * i, z, True) for z in (s.z0 + .12, s.z0 + 1.03)]
    for i in range(int((w - 2.2) / .76)): [drum(.6 + .76 * i, D - .1, z, False) for z in (s.z0 + .12, s.z0 + 1.03)]
    s.write((.04, .16, .32), '洗濯', w - .135, 1.1, 2.5, .30, 'end'); s.write((.45, .10, .05), '乾燥', w - .135, 3.0, 2.5, .30, 'end'); s.box((.40, .22, .08), 2.4, w - 1.9, 1.5, 1.95, .52, .58); [s.box(STEEL, x, x + .05, 1.6, 1.85, s.z0, .52, 'sh_metal') for x in (2.6, w - 2.1)]; s.box((.10, .28, .45), 2.6, 3.05, 1.55, 1.9, .58, .84); s.box((.62, .60, .56), 2.64, 3.0, 1.58, 1.86, .80, .90)
    s.folk(w - 1.4, 1.0, 1.5, 'browse', (.22, .20, .16)); s.tubes((1.1, 2.8), (.84, .95, 1), 2.4); s.lamp(w / 2, 1.8, 2.85, 42, (.88, .96, 1), w * .7, 2.0)
def barber(s):
    w, D = s.w, s.D; s.shell((.56, .56, .53), (.36, .36, .36), end=(.42, .50, .48)); s.front('理容 あさひ', door=.98 if w < 3.6 else 1.2, sill=.5, board=(.50, .49, .46), ink=(.04, .08, .26)); [s.box((.6, .6, .6), .06, .30, -.36, -.12, z, z + .07, 'sh_metal') for z in (1.15, 2.03)]
    for i in range(24): a = (i // 2) % 4; s.turn(((1.0, .06, .04), (1.0, .95, .9), (.05, .14, .75), (1.0, .95, .9))[a], .18, -.24, 1.22 + .034 * i, [(.085, 0), (.085, .034)], 'sh_glow', 14)
    for y in (.9, 2.1): s.box((.62, .66, .68), w - .16, w - .13, y - .42, y + .42, 1.05, 2.1, 'sh_metal'); s.box((1.6, 1.5, 1.35), w - .18, w - .13, y - .42, y + .42, 2.14, 2.20, 'sh_glow'); s.box((.5, .5, .48), w - .45, w - .13, y - .5, y + .5, .92, .98, 'sh_gloss'); s.goods(w - .32, w - .22, y - .4, y + .4, .98, .2, sz=(.05, .07), along='y', bottle=.9, gap=.3); s.box((.30, .03, .025), w - 1.25, w - .75, y - .28, y + .28, .62, .74, 'sh_gloss'); s.box((.30, .03, .025), w - 1.35, w - 1.22, y - .26, y + .26, .74, 1.42, 'sh_gloss'); s.tube(STEEL, (w - 1.0, y, s.z0), (w - 1.0, y, .62), .08); s.turn(STEEL, w - 1.0, y, s.z0, [(0, .03), (.28, .03), (.30, 0)], 'sh_metal')
    s.folk(w - 1.75, 1.0, 1.5, 'staff', (.55, .57, .58)); s.tubes((1.3,), k=2.2); s.lamp(w / 2, 1.4, 2.85, 24, (1, .96, .90), w * .6, 1.6)
def toy(s, c, x, y, z, r):
    """A stuffed animal: a body, a head on one side, two ears."""
    a = r.uniform(0, 6.28); q = lambda dx, dy, dz, k: s.turn(c, x + dx, y + dy, z + dz, [(0, -.9 * k), (.62 * k, -.68 * k), (.98 * k, -.1 * k), (.80 * k, .52 * k), (.42 * k, .82 * k), (0, .92 * k)], 'sh_matte', 14); h = V_(math.cos(a) * .052, math.sin(a) * .052, .058)
    q(0, 0, 0, .066); q(*h, .052); [q(h[0] - math.sin(a) * e, h[1] + math.cos(a) * e, h[2] + .045, .020) for e in (-.036, .036)]
def V_(*v): return Vector(v)
def cranes(s):
    w, D = s.w, s.D; r = s.r; s.shell((.20, .10, .22), (.10, .09, .12), (.05, .04, .06), end=(.30, .08, .22)); s.front('うたごえ会館', '受付 二階', door=1.35, sill=.12, board=(.20, .03, .12), ink=(.75, .66, .40))
    for i in range(4):
        y = .45 + .98 * i; x = w - .95; s.box((.42, .06, .20) if i % 2 else (.06, .24, .40), x, w - .15, y, y + .86, s.z0, .95, 'sh_gloss'); [s.box(tuple(v * q for v in ((.30, .13, .22) if i % 2 else (.13, .22, .27))), w - .2, w - .15, y, y + .86, .95 + 1.05 * j / 7, .95 + 1.05 * (j + 1) / 7, 'sh_glow') for j in range(7) for q in (.25 + .75 * (j / 6) ** 1.6,)]; s.box((.31, .05, .14) if i % 2 else (.04, .18, .29), x, w - .15, y, y + .86, 2.0, 2.3, 'sh_glow'); s.write((.03, .02, .03), '景品', x - .01, y + .43, 2.15, .2, 'end'); [s.box(STEEL, x, x + .03, q, q + .03, .95, 2.0, 'sh_metal') for q in (y, y + .83)]; s.tube(STEEL, (x + .35, y + .4, 2.0), (x + .35, y + .4, 1.7), .012)
        for _ in range(16): a, q, z, c = r.uniform(x + .1, w - .3), r.uniform(y + .1, y + .76), .95 + r.uniform(.03, .22), r.choice([(.62, .50, .10), (.60, .20, .30), (.55, .54, .5), (.12, .34, .5), (.3, .16, .08)]); toy(s, tuple(v * .8 for v in c), a, q, z, r)
    s.folk(w - 1.6, 1.9, 1.5, 'browse', (.10, .05, .12)); s.lamp(w - 1.5, 1.8, 2.85, 11, (1, .60, .85), 1.4, 2.6)
def parts(s):
    w, D = s.w, s.D; r = s.r; s.shell((.42, .42, .38), (.26, .25, .22), (.40, .40, .37)); s.front('電気部品', '真空管・抵抗', door=1.35, sill=.6, board=(.44, .36, .08), ink=(.03, .03, .03))
    for i in range(14):          # a wall of small drawers
        for k in range(26): y, z = .4 + .15 * k, .35 + .165 * i; s.box((.10, .20, .24) if (i // 4 + k // 7) % 2 else (.34, .33, .28), w - .30, w - .13, y, y + .142, z, z + .155, 'sh_gloss'); s.box((.62, .60, .50), w - .305, w - .30, y + .03, y + .11, z + .08, z + .13)
    s.rack(2.6, w - 1.2, .4, .8, .6, 1.5, 3, pal=GOODS, sz=(.08, .2), bottle=.1); s.box((.30, .30, .28), .9, w - 1.4, 2.4, 2.9, s.z0, .95, 'sh_gloss'); [(s.box((.12, .13, .13), x, x + .42, 2.45, 2.8, .95, 1.25, 'sh_gloss'), s.box((.05, .75, .32), x + .04, x + .24, 2.44, 2.45, 1.0, 1.2, 'sh_glow')) for x in np.arange(1.1, w - 2.0, .6)]; s.folk(1.8, 3.3, 0, 'staff', (.10, .14, .20)); s.tubes((1.2, 2.8), (.92, 1, .94), 2.2); s.lamp(w / 2, 1.7, 2.85, 36, (.94, 1, .95), w * .7, 1.8)
def closed(s):
    w, b = s.w, s.b; z0, zt = s.z0, s.h - .55; n = max(1, round(w / 3.2)); bw = (w - .3) / n; s.b.cur_seed = s.r.random() * .9; b.bx(0, w, 0, .3, zt, s.h, 'concd'); [b.bx(a, a + .15, 0, .35, z0, zt, 'concd') for a in (0, w - .15)]
    for k in range(n):           # roller shutters: box, rails, bottom bar with its lock, and a paper notice
        a = .15 + k * bw; c = a + bw; b.bx(a, c, -.04, .3, zt - .42, zt, 'metal'); b.bx(a - .05, a + .05, .06, .3, z0, zt, 'metal'); m = int((zt - .42 - z0) / .085)
        for i in range(m): z = z0 + .10 + .085 * i; b.quad((a + .05, .22, z), (c - .05, .22, z), (c - .05, .19, z + .045), (a + .05, .19, z + .045), 'shutter', (0, z)); b.quad((a + .05, .19, z + .045), (c - .05, .19, z + .045), (c - .05, .22, z + .085), (a + .05, .22, z + .085), 'shutter', (0, z + .045))
        b.bx(a + .05, c - .05, .16, .24, z0, z0 + .10, 'metal'); x = (a + c) / 2; b.bx(x - .07, x + .07, .13, .17, z0 + .02, z0 + .08, 'metalw')
        if k % 2 == 0: x += .3; b.c = (.60, .58, .52); b.quad((x - .2, .165, 1.35), (x + .2, .165, 1.35), (x + .2, .165, 1.90), (x - .2, .165, 1.90), 'sh_matte'); b.c = (.04, .03, .03); C.text(b, '準備中' if s.side > 0 and abs((s.F @ Vector((w / 2, 0, 0))).y + 82.5) < 1.2 else ('本日休業', '準備中')[int(w * 7) % 2], (x, .155, 1.62), (1, 0, 0), (0, 0, 1), .115, 'sh_matte', True, .012)
    b.box((w / 2, -.12, zt + .1), (.5, .2, .12), 'metald'); b.quad((w / 2 - .2, -.2, zt + .035), (w / 2 + .2, -.2, zt + .035), (w / 2 + .2, -.04, zt + .035), (w / 2 - .2, -.04, zt + .035), 'lampw')
def shop(mb, col, F, w, h, kind, r):
    r.random(); c = F @ Vector((w / 2, 0, 0)); side = 1 if c.x > 0 else -1      # one draw from the street's dice, as before, so nothing further down moves
    k = next((v for (sg, y), v in TRADES.items() if sg == side and abs(c.y - y) < 1.2), None)
    if not k: return S0(mb, col, F, w, h, kind, random.Random(int(c.y * 10)))
    k = k if isinstance(k, tuple) else (k,); ws = w / len(k); st = random.getstate(); random.seed(int(c.y * 10))
    for i, t in enumerate(k):
        i_ = i if side > 0 else len(k) - 1 - i; s = Room(col, F @ Matrix.Translation((i_ * ws, 0, 0)), ws, h, side, int(c.y * 10) + i); (t if callable(t) else globals()[t])(s); s.done(t if isinstance(t, str) else 'own')
    if 'ramen' not in k and 'closed' not in k and k[0] in ('konbini', 'books', 'cafe', 'pharmacy'):      # canvas awning
        cl = {'konbini': 'cloth_b', 'books': 'wood', 'cafe': 'cloth_r', 'pharmacy': 'cloth_b'}[k[0]]; zt = h - .55; o = .8; mb.M = F; mb.quad((.1, -o, zt + .05), (w - .1, -o, zt + .05), (w - .1, 0, zt + .5), (.1, 0, zt + .5), cl); mb.quad((.1, -o, zt - .10), (w - .1, -o, zt - .10), (w - .1, -o, zt + .05), (.1, -o, zt + .05), cl)
    mb.M = F; random.setstate(st)


# ================================================================ rooms behind the windows
class Views:
    """How large something stands in the two pictures, in 4K pixels."""
    def __init__(s):
        s.v = []
        for k, W, H in (('land', 3840, 2160), ('port', 2160, 4680)):
            c = layout.CAMS.get(k + '_130') or layout.CAMS[k]; L = Vector(c['loc']); q = (Vector(c['aim']) - L).to_track_quat('-Z', 'Y').inverted(); f = W / 2 / math.tan(math.radians(c['hfov'] / 2)) if 'hfov' in c else H / 2 / math.tan(math.radians(c['vfov'] / 2)); s.v.append((L, q, f, W / 2, H / 2))
    def size(s, P):
        best = 0
        for L, q, f, a, b in s.v:
            Q = [q @ (p - L) for p in P]
            if any(p.z > -.5 for p in Q): continue
            U = [(f * p.x / -p.z, f * p.y / -p.z) for p in Q]; x = [u[0] for u in U]; y = [u[1] for u in U]
            if max(x) < -a or min(x) > a or max(y) < -b or min(y) > b: continue
            best = max(best, abs(sum(U[i][0] * U[(i + 1) % 4][1] - U[(i + 1) % 4][0] * U[i][1] for i in range(4))) / 2)
        return best
class Flats:
    """All furnished rooms of the street in one mesh, light baked per corner."""
    def __init__(s): s.V, s.F, s.T, s.L, s.M, s.n, s.count, s.view = [], [], [], [], [], 0, 0, Views()
    def add(s, b, M, lamps, amb, through):
        """b: builder in the wall's frame. lamps: (point, colour x power, radius). through: material names that light passes."""
        V = np.array(b.v, 'f').reshape(-1, 3); runs = b.runs + [(len(V), None)]
        for (i, A), (j, _) in zip(runs, runs[1:]):
            if j > i: R = np.array(A); V[i:j] = V[i:j] @ R[:3, :3].T + R[:3, 3]
        P = [Vector(v) for v in V.tolist()]; solid = [f for f, m in zip(b.f, b.m) if m not in ('fl_sheer', 'sh_glow', 'sh_pane')]; tree = BVHTree.FromPolygons(P, solid) if solid else None; L = []
        for f, m in zip(b.f, b.m):
            if m not in ('fl_lit', 'fl_sheer'): L += [(0, 0, 0)] * len(f); continue
            p = [P[i] for i in f]; n = (p[1] - p[0]).cross(p[2] - p[0]); n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1)); mid = sum(p, Vector()) / len(p); thin = m == 'fl_sheer' or b.thin
            for q in p:
                q = q.lerp(mid, .04); e = [a * (.75 + .25 * n.z * -1) for a in amb]
                for o, c, rad in lamps:
                    d = o - q; l = d.length; d /= max(l, 1e-6); k = d.dot(n); k = abs(k) * .8 + .2 if thin else abs(k); vis = 0
                    for t in ((0, 0, 0), (rad, 0, -.03), (-rad, 0, -.03), (0, rad, -.03)):
                        dd = o + Vector(t) - q; ll = dd.length; dd /= ll; h = tree.ray_cast(q + dd * .012, dd, ll - .05) if tree and not thin else (None,); vis += h[0] is None
                    k *= vis / 4 / (l * l + .15); e = [a + x * k for a, x in zip(e, c)]
                L.append(tuple(e))
        s.V.append(V @ np.array(M)[:3, :3].T + np.array(M)[:3, 3]); s.F += [[i + s.n for i in f] for f in b.f]; s.T += b.tc; s.L += L; s.M += b.m; s.n += len(V); s.count += 1
    def build(s, col):
        if not s.F: return
        me = bpy.data.meshes.new('Flats'); me.from_pydata(np.concatenate(s.V), [], s.F); names = sorted(set(s.M)); [me.materials.append(C.MT[k]) for k in names]; me.polygons.foreach_set('material_index', [names.index(m) for m in s.M])
        a = np.ones((len(s.T), 4), 'f'); a[:, :3] = s.T; me.attributes.new('tint', 'FLOAT_COLOR', 'FACE').data.foreach_set('color', a.ravel()); a = np.ones((len(s.L), 4), 'f'); a[:, :3] = s.L; me.attributes.new('lit', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', a.ravel()); me.update(); col.objects.link(bpy.data.objects.new('Flats', me)); print(f'[rooms] {s.count} furnished, {len(s.F)} faces')
FL = None
def grid(b, c, o, u, v, nu, nv, mat='fl_lit'):
    o, u, v = Vector(o), Vector(u), Vector(v); b.c = c
    for i in range(nu):
        for j in range(nv): b.quad(o + u * (i / nu) + v * (j / nv), o + u * ((i + 1) / nu) + v * (j / nv), o + u * ((i + 1) / nu) + v * ((j + 1) / nv), o + u * (i / nu) + v * ((j + 1) / nv), mat)
def cloth(b, c, x0, x1, y, z0, z1, r, mat='fl_lit', wave=.03, step=.055):
    n = max(3, int((x1 - x0) / step)); ph = r.uniform(0, 6); X = [(x0 + (x1 - x0) * i / n, y + wave * math.sin(ph + i * 2.0) + .3 * wave * math.sin(i * .7)) for i in range(n + 1)]
    for i in range(n): f = .80 + .20 * math.sin(ph + i * 2.0 + .8); b.c = tuple(v * f for v in c); b.quad((*X[i], z0), (*X[i + 1], z0), (*X[i + 1], z1), (*X[i], z1), mat)
def flat(M, x, zs, ww, wh, y0, x0, x1, depth, zf, zc, office, r, lit, shallow=False):
    """One room behind the opening (x, zs, ww, wh) whose glass stands at y0. Local frame: x along the wall, y into the house."""
    b = builder(); b.M = Matrix(); b.thin = False; a, c, t = x - ww / 2, x + ww / 2, zs + wh; y1 = y0 + depth; bx = lambda col, *q, m='fl_lit': (setattr(b, 'c', col), b.bx(*q, m)); lamps = []
    pane = lambda: (setattr(b, 'c', WHITE), b.quad((a, y0, zs), (c, y0, zs), (c, y0, t), (a, y0, t), 'sh_pane'))
    cur = r.choice([(.62, .56, .44), (.50, .52, .50), (.55, .36, .22), (.30, .38, .42), (.60, .58, .54), (.44, .20, .15), (.26, .34, .24)])
    if shallow or not lit:       # dark: curtains or a blind catch the neon, the room behind stays black
        b.c = (.004, .004, .005); b.quad((a, y0 + .3, zs), (c, y0 + .3, zs), (c, y0 + .3, t), (a, y0 + .3, t), 'sh_matte'); k = r.uniform(.2, .84) if shallow else r.random()
        if office or k < .2: n = int(wh * r.uniform(.3, 1) / .05); [bx((.42, .42, .40), a, c, y0 + .06, y0 + .085, t - .05 * i - .012, t - .05 * i, m='sh_matte') for i in range(n)]
        elif k < .85: g = r.uniform(.12, .5); cloth(b, cur, a, a + ww * g, y0 + .10, zs, t, r, 'sh_matte'); cloth(b, cur, c - ww * (r.uniform(.12, .5) if k < .5 else .98 - g), c, y0 + .13, zs, t, r, 'sh_matte')
        pane(); FL.add(b, M, [], (0, 0, 0), ()); return
    wall = r.choice([(.62, .57, .48), (.58, .58, .55), (.56, .46, .34), (.48, .54, .54), (.60, .50, .42)] if not office else [(.60, .61, .60), (.55, .58, .60)]); wood = r.choice([(.26, .13, .06), (.38, .24, .12), (.14, .08, .05), (.50, .47, .42)]); W = x1 - x0
    grid(b, wall, (x0, y1, zf), (W, 0, 0), (0, 0, zc - zf), 5, 4); grid(b, wall, (x0, y0, zf), (0, depth, 0), (0, 0, zc - zf), 5, 4); grid(b, wall, (x1, y1, zf), (0, -depth, 0), (0, 0, zc - zf), 5, 4); grid(b, (.66, .65, .62), (x0, y0, zc), (W, 0, 0), (0, depth, 0), 6, 6); grid(b, wood, (x0, y0, zf), (W, 0, 0), (0, depth, 0), 2, 2)
    for q in ((x0, y0, 0), (x1 - .03, y0, 0)): bx((.40, .36, .30), q[0], q[0] + .03, y0, y1, zc - .06, zc)      # cornice
    bx((.40, .36, .30), x0, x1, y1 - .03, y1, zc - .06, zc); lx, ly = x + r.uniform(-.25, .25), y0 + depth * r.uniform(.38, .55); mode = 'office' if office else r.choices(('disc', 'pendant', 'tube', 'corner', 'tv'), (4, 3, 2, 2.5, 1.5))[0]; bright = r.uniform(.6, 1.45)
    def rev(col, px, py, pz, prof, mat, n=14): b.c = col; b.M = Matrix.Translation((px, py, pz)); b.revolve(prof, n, mat, 'Z'); b.M = Matrix()
    if mode == 'disc': k = r.choice([(1, .86, .66), (1, .95, .86), (1, .74, .46)]); rev(tuple(2.0 * v * bright for v in k), lx, ly, zc, [(.27, 0), (.28, -.05), (.24, -.10), (0, -.115)], 'sh_glow', 22); lamps.append((Vector((lx, ly, zc - .17)), tuple(1.9 * v * bright for v in k), .2)); b.c = (.5, .5, .5); b.tube((lx + .05, ly, zc - .11), (lx + .05, ly, zc - .55), .004, 4, 'fl_lit')
    elif mode == 'pendant': k = (1, .70, .40); h = zc - r.uniform(.45, .7); b.c = DARK; b.tube((lx, ly, h + .16), (lx, ly, zc), .008, 5, 'fl_lit'); p_ = r.random(); (rev((1.5 * bright, .95 * bright, .52 * bright), lx, ly, h, [(0, .20), (.12, .18), (.21, .06), (.21, -.06), (.12, -.18), (0, -.20)], 'sh_glow', 18) if p_ < .5 else (rev(r.choice([(.40, .10, .06), (.10, .22, .20), (.45, .43, .40)]), lx, ly, h, [(.03, .17), (.08, .15), (.24, -.05)], 'fl_lit', 18), rev((2.6, 1.8, 1.0), lx, ly, h - .04, [(0, .08), (.05, .04), (.05, -.01), (0, -.03)], 'sh_glow', 10))); lamps.append((Vector((lx, ly, h - .24)), tuple(1.7 * v * bright for v in k), .12))
    elif mode in ('tube', 'office'):
        k = (.88, 1, .95) if mode == 'tube' else r.choice([(.86, .95, 1), (1, .96, .88)])
        for q in ((0,) if mode == 'tube' else (-.8, .1, 1.0)): bx((.6, .6, .6), lx - .62, lx + .62, ly + q - .08, ly + q + .08, zc - .06, zc); bx(tuple(2.3 * bright * v for v in k), lx - .60, lx + .60, ly + q - .05, ly + q + .05, zc - .075, zc - .06, m='sh_glow'); lamps.append((Vector((lx, ly + q, zc - .13)), tuple((1.7 if mode == 'tube' else .8) * bright * v for v in k), .4))
    elif mode == 'corner': k = (1, .60, .28); px = r.choice((x0 + .35, x1 - .35)); b.c = DARK; b.tube((px, y1 - .4, zf), (px, y1 - .4, zf + 1.45), .012, 5, 'fl_lit'); rev((1.7, 1.0, .46), px, y1 - .4, zf + 1.45, [(.17, 0), (.11, .26)], 'sh_glow', 16); lamps.append((Vector((px, y1 - .42, zf + 1.78)), tuple(1.1 * v for v in k), .1)); lamps.append((Vector((px, y1 - .42, zf + 1.35)), tuple(.6 * v for v in k), .1))
    else: k = r.choice([(.35, .60, 1), (.55, .70, 1), (.80, .55, .85)]); px = r.choice((x0 + .06, x1 - .10)); bx(DARK, px - .02, px + .06, y0 + .9, y0 + 2.0, zf + .75, zf + 1.42); s_ = px + .07 if px < x else px - .03; bx(tuple(1.5 * v for v in k), s_ - .005, s_ + .005, y0 + .93, y0 + 1.97, zf + .79, zf + 1.38, m='sh_glow'); lamps.append((Vector((px + (.5 if px < x else -.5), y0 + 1.45, zf + 1.15)), tuple(.75 * v for v in k), .3))
    # ---- furniture: what shows from the street is whatever stands tall
    end = x1 if M.to_translation().x > 0 else x0; sg = -1 if end == x1 else 1; E = lambda d0, d1: sorted((end + sg * d0, end + sg * d1))      # the wall that faces the camera
    q = r.random()
    if office or q < .5:         # shelves full of books or binders
        h = r.uniform(1.7, 2.2); y = y0 + r.uniform(.35, .7); L = r.uniform(.9, 1.6); e = E(0, .30); bx(wood, *e, y, y + .03, zf, zf + h); bx(wood, *e, y + L - .03, y + L, zf, zf + h); n = 6
        for i in range(n + 1): bx(wood, *e, y, y + L, zf + h * i / n - .012, zf + h * i / n + .012)
        for i in range(1, n):
            p = y + .04
            while p < y + L - .08:
                d = r.uniform(.03, .07) if not office else .075; hh = h / n * r.uniform(.62, .9); r.random() > .12 and bx(tuple(v * r.uniform(.8, 1.3) for v in (r.choice(SPINES) if not office else r.choice([(.10, .22, .42), (.5, .5, .48), (.45, .10, .06)]))), *E(.04, .24), p, p + d - .004, zf + h * i / n + .012, zf + h * i / n + hh); p += d
    elif q < .8: e = E(0, .55); bx(wood, *e, y0 + .5, y0 + 1.7, zf, zf + 2.05); [bx(tuple(v * 1.25 for v in wood), *E(.55, .56), y, y + .56, zf + .08, zf + 1.98) for y in (y0 + .53, y0 + 1.11)]; bx((.45, .36, .24), *E(.08, .45), y0 + .6, y0 + 1.2, zf + 2.05, zf + 2.27)
    else: bx((.60, .60, .58), *E(0, .62), y0 + .5, y0 + 1.12, zf, zf + 1.75); bx((.3, .3, .3), *E(.62, .64), y0 + .55, y0 + .58, zf + .8, zf + 1.3)      # a fridge
    for _ in range(r.randint(1, 3)):      # pictures, a calendar, a clock
        y, z, w_, h_ = y0 + r.uniform(1.6, depth - .5), zf + r.uniform(1.5, 1.95), r.uniform(.2, .42), r.uniform(.25, .5); bx(wood, *E(0, .025), y, y + w_, z, z + h_); bx(tuple(v * 1.1 for v in r.choice(GOODS)), *E(.025, .028), y + .03, y + w_ - .03, z + .03, z + h_ - .03)
    if r.random() < .55: bx((.62, .62, .60), *E(0, .22), y0 + .25, y0 + 1.05, zc - .48, zc - .20); bx((.25, .25, .25), *E(.05, .20), y0 + .30, y0 + 1.0, zc - .485, zc - .48)      # the air conditioner
    bx(wood, x0 + .3, x0 + 1.3, y1 - .45, y1 - .02, zf, zf + r.uniform(.8, 1.9)); bx((.34, .24, .16), x1 - 1.15, x1 - .3, y1 - .04, y1 - .01, zf, zf + 2.0); r.random() < .5 and bx(r.choice(GOODS), x - .3, x + .35, y1 - .03, y1 - .01, zf + 1.35, zf + 1.85)
    # ---- the window itself
    ry = y0 + .09; q = r.random(); b.c = (.35, .33, .30); b.tube((a - .1, ry, t - .02), (c + .1, ry, t - .02), .012, 5, 'fl_lit'); cz = zs - .15; full = False; K = builder(); K.M = Matrix(); K.thin = True
    if office or q < .16: n = int(wh * r.uniform(.15, .75) / .048); [(setattr(K, 'c', (.60, .60, .56)), K.bx(a + .02, c - .02, ry, ry + .028, t - .03 - .048 * i - .008, t - .03 - .048 * i, 'fl_lit')) for i in range(n)]
    elif q < .34: full = True; g = r.uniform(.42, .5); cloth(K, cur, a, a + ww * g, ry, cz, t, r); cloth(K, cur, c - ww * (.94 - g), c, ry + .04, cz, t, r)      # drawn, with a slit of light
    else:
        g = r.uniform(.10, .26); cloth(K, cur, a, a + ww * g, ry, cz, t, r, step=.035); cloth(K, cur, c - ww * r.uniform(.08, .24), c, ry + .02, cz, t, r, step=.035)
        if q < .62: cloth(K, (.62, .60, .55), a + ww * (0 if q < .5 else .45), c, ry + .07, cz, t, r, 'fl_sheer', .018, .045)
    if not full and r.random() < .30:      # someone at home
        b.c = r.choice([(.10, .12, .20), (.40, .38, .34), (.30, .08, .06), (.08, .10, .09)]); px = x + r.uniform(-.25, .25) * ww; detail.figure(b, px, y0 + r.uniform(.45, 1.1), zf, r.uniform(1.6, 1.74), r.uniform(-.9, .9), 'fl_lit', False)
        for i in range(len(b.m)): b.m[i] = 'fl_lit' if b.m[i] in ('skin', 'black') else b.m[i]
    if not full and r.random() < .22:      # washing hung up inside
        z = t - .12; b.c = (.4, .4, .4); b.tube((a, y0 + .32, z), (c, y0 + .32, z), .01, 5, 'fl_lit'); p = a + .08
        while p < c - .3: d = r.uniform(.22, .36); cloth(b, r.choice([(.62, .60, .56), (.12, .18, .36), (.50, .10, .10), (.55, .50, .20), (.20, .22, .24)]), p, p + d, y0 + .32, z - r.uniform(.4, .75), z - .03, r, wave=.02, step=.09); p += d + r.uniform(.05, .15)
    if r.random() < .5 and not office:      # plants and bottles on the sill
        for _ in range(r.randint(1, 3)):
            px = r.uniform(a + .1, c - .1); hh = r.uniform(.08, .14); b.c = r.choice([(.40, .16, .08), (.55, .54, .50), (.10, .22, .26)]); b.tube((px, y0 + .055, zs), (px, y0 + .055, zs + hh), .035, 8, 'fl_lit', .048)
            for _ in range(9): b.c = (.05, r.uniform(.14, .28), .05); q_ = (px + r.uniform(-.14, .14), y0 + .055 + r.uniform(-.03, .04), zs + hh + r.uniform(.08, .28)); b.tube((px, y0 + .055, zs + hh), q_, .010, 3, 'fl_lit', .004)
    P = tuple(sum(l[1][i] for l in lamps) * .10 for i in range(3)); FL.add(b, M, lamps, P, ()); FL.add(K, M, lamps, tuple(v * .8 for v in P), ()) if K.f else None
    b = builder(); b.M = Matrix(); b.thin = False; b.c = WHITE; b.quad((a, y0, zs), (c, y0, zs), (c, y0, t), (a, y0, t), 'sh_pane'); FL.add(b, M, [], (0, 0, 0), ())
CORNER = [False, False]                     # is there an alley window round the corner at x = 0 / x = w? Then the front keeps to a shallow room there
def lot(col, mb, side, ylo, yhi, *a, alley=(False, False), **k):
    q = [bool(alley[0]) and -75 < yhi < 54, bool(alley[1]) and -75 < ylo < 54]; CORNER[:] = q if side > 0 else q[::-1]
    CAPS.clear(); hood = {}; q0 = mb.bx
    def bx(a, b, c, d, e, f, *m, **kw):      # the sill of a capsule's hood tells how far it stands out
        if CAPS and d == 0 and c < -.1 and abs(b - a - 1.44) < .01 and abs(f - e - .57) < .01: hood[round((a + b) / 2, 1), round(f + .03, 1)] = -c
        q0(a, b, c, d, e, f, *m, **kw)
    mb.bx = bx
    try: out = L0(col, mb, side, ylo, yhi, *a, alley=alley, **k)
    finally: del mb.bx
    for M, x, zs, ww, wh, rec in CAPS: capsule(M, x, zs, ww, wh, rec, hood.get((round(x, 1), round(zs, 1)), 0))
    CAPS.clear(); return out
CAPS = []
def capsule(M, x, zs, ww, wh, rec, o):
    """One bunk of the capsule tower, glazed at the front of its hood: bed, padded wall, shelf with a lamp, small screen."""
    r = random.Random(f'c{M.translation.y:.1f} {x:.1f} {zs:.1f}'); y0 = -(o - .07) if o else rec; a, c, t = x - ww / 2 + .012, x + ww / 2 - .012, zs + wh - .012; z = zs + .012; y1 = rec + 1.75; b = builder(); b.M = Matrix(); b.thin = False; lit = r.random() < .62; m_ = 'fl_lit' if lit else 'sh_matte'
    def bx(col, *q, m=None): b.c = col; b.bx(*q, m or m_)
    for q in ((a, a + .05), (c - .05, c), (x - .02, x + .02)): bx((.10, .10, .11), *q, y0 - .03, y0 + .03, z, t, m='sh_metal')
    for q in ((z, z + .05), (t - .05, t)): bx((.10, .10, .11), a, c, y0 - .03, y0 + .03, *q, m='sh_metal')
    wall = r.choice([(.60, .55, .46), (.56, .56, .53), (.50, .40, .28), (.42, .50, .50)]); L = y1 - y0
    grid(b, wall, (a, y1, z), (c - a, 0, 0), (0, 0, t - z), 3, 3, m_); grid(b, wall, (a, y0, z), (0, L, 0), (0, 0, t - z), 8, 4, m_); grid(b, wall, (c, y1, z), (0, -L, 0), (0, 0, t - z), 8, 4, m_); grid(b, (.62, .61, .58), (a, y0, t), (c - a, 0, 0), (0, L, 0), 3, 6, m_); grid(b, (.20, .12, .07), (a, y0, z), (c - a, 0, 0), (0, L, 0), 3, 6, m_); lamps = []
    if lit:
        k = r.choice([(1, .72, .42), (1, .84, .62), (.90, .96, 1), (1, .60, .32)]); g = r.uniform(.6, 1.2); ly = y0 + r.uniform(.45, .8); bx(tuple(1.9 * g * v for v in k), x - .22, x + .22, ly - .05, ly + .05, t - .03, t - .005, m='sh_glow'); lamps.append((Vector((x, ly, t - .09)), tuple(1.4 * g * v for v in k), .12))
        if r.random() < .3: k = (.40, .62, 1); bx(DARK, c - .05, c - .01, y0 + .5, y0 + 1.0, z + .72, z + 1.02); bx(tuple(1.3 * v for v in k), c - .056, c - .05, y0 + .53, y0 + .97, z + .75, z + .99, m='sh_glow')
    quilt = r.choice([(.12, .20, .36), (.42, .08, .06), (.55, .53, .48), (.14, .30, .22), (.50, .32, .12)]); bx((.62, .61, .58), a + .08, c - .08, y0 + .25, y1 - .05, z, z + .20); bx(quilt, a + .06, c - .06, y0 + .25, y1 - .5, z + .20, z + .30); bx((.64, .63, .60), x - .28, x + .28, y1 - .45, y1 - .12, z + .20, z + .33)
    for w0, w1 in ((a, a + .20), (c - .20, c)):      # shelves on both sides, a few things on each
        bx((.22, .12, .06), w0, w1, y0 + .30, y0 + 1.30, z + .66, z + .685); p = y0 + .34
        while p < y0 + 1.2: d = r.uniform(.03, .11); r.random() < .75 and bx(r.choice(GOODS), w0 + .03, w1 - .03, p, p + d - .006, z + .685, z + .685 + r.uniform(.10, .26)); p += d
    if r.random() < .55: w_ = ww * r.uniform(.15, .45); cur = r.choice([(.60, .56, .46), (.44, .14, .10), (.24, .32, .40)]); (cloth(b, cur, a + .05, a + w_, y0 + .10, z, t, r, m_, .02) if r.random() < .5 else cloth(b, cur, c - w_, c - .05, y0 + .10, z, t, r, m_, .02))
    FL.add(b, M, lamps, tuple(sum(l[1][i] for l in lamps) * .22 for i in range(3)), ()); b = builder(); b.M = Matrix(); b.thin = False; b.c = WHITE; b.quad((a, y0, z), (c, y0, z), (c, y0, t), (a, y0, t), 'sh_pane'); FL.add(b, M, [], (0, 0, 0), ())
BIG = 420                                   # a window earns a real room from this many 4K pixels on
def wall_front(mb, w, z0, nf, fh, nb, ww, wh, sill, wall, glass, rec=.28, frame='metald', x0=0.0, room=1.7):
    M = mb.M.copy(); q0, b0 = mb.quad, mb.box; bw = w / nb; cap = wall == 'metalw' and glass == 'glassw'; hide = [False]
    def quad(a, b, c, d, mat=0, uv0=(0, 0)):
        if mat == glass and cap: hide[0] = M.to_translation().y > -170 and FL.view.size([M @ Vector((p[0], -.7, p[2])) for p in (a, b, c, d)]) > BIG
        if mat == glass and hide[0]: CAPS.append((M, (a[0] + b[0]) / 2, a[2], b[0] - a[0], d[2] - a[2], a[1])); return
        if mat == glass and M.to_translation().y > -170 and FL.view.size([M @ Vector(p) for p in (a, b, c, d)]) > BIG:
            r = random.Random(f'{M.translation.x:.1f} {M.translation.y:.1f} {a[0]:.1f} {a[2]:.1f}'); x = (a[0] + b[0]) / 2; h = max(bw / 2 - .06, (b[0] - a[0]) / 2 + .05); zs, wh_ = a[2], d[2] - a[2]; zf = zs - (.75 if sill < 1.5 else 1.1); zc = min(zf + 2.65, zs - sill + fh - .12); flat(M, x, zs, b[0] - a[0], wh_, a[1], x - h, x + h, 3.4, zf, max(zc, zs + wh_ + .06), glass == 'glassc', r, r.random() < {'glassw': .72, 'glassc': .62, 'glass': .64}[glass], a[2] < z0 + 14.5 and ((CORNER[0] and x < bw) or (CORNER[1] and x > w - bw))); return
        q0(a, b, c, d, mat, uv0)
    def box(c, size, mat=0, *a, **k): None if hide[0] and mat == frame else b0(c, size, mat, *a, **k)      # a capsule brings its own frame
    mb.quad, mb.box = quad, box
    try: return W0(mb, w, z0, nf, fh, nb, ww, wh, sill, wall, glass, rec, frame, x0, room)
    finally: del mb.quad, mb.box
def window(C_, b, x, z, ww, wh, rec, r, cool, lit=True, lim=(-1e9, 1e9)):
    """The alley walls' windows: the film's frame, my room."""
    a, c = x - ww / 2, x + ww / 2; t = z + wh
    for p in (((a, 0, z), (c, 0, z), (c, rec, z), (a, rec, z)), ((a, rec, t), (c, rec, t), (c, 0, t), (a, 0, t)), ((a, 0, z), (a, rec, z), (a, rec, t), (a, 0, t)), ((c, rec, z), (c, 0, z), (c, 0, t), (c, rec, t))): b.quad(*p, 'concw')
    f = .055; y = rec - .03
    for q in (a + f / 2, c - f / 2): b.box((q, y, z + wh / 2), (f, .09, wh), 'metalw')
    for q in (z + f / 2, t - f / 2): b.box((x, y, q), (ww, .09, f), 'metalw')
    b.box((x + .02, y - .02, z + wh / 2), (.06, .04, wh), 'metalw'); b.box((x - .05, y + .02, z + wh / 2), (.05, .04, wh), 'metald'); b.box((x - ww / 4, y + .02, z + .34 * wh), (ww / 2, .025, .03), 'metalw'); b.box((x, -.07, z - .035), (ww + .18, .22, .05), 'metalw'); b.box((x, -.17, t + .10), (ww + .30, .36, .04), 'metald'); [b.box((q, -.16, t + .04), (.03, .32, .10), 'metald') for q in (a - .12, c + .12)]
    lim = (max(lim[0], .72), lim[1]) if x < 2 else (lim[0], lim[1] - .32)
    flat(b.M.copy(), x, z, ww, wh, rec, max(x - 1.6, lim[0]), min(x + 1.6, lim[1]), 2.8, z - .85, z + 1.65, False, random.Random(f'{x:.2f} {z:.2f} {b.M.translation.y:.1f}'), lit)


def install(city):
    """Before the city is built (and before shops.install, so the arcade keeps its place)."""
    global C, S0, W0, L0, FL
    C = city; S0, W0, L0, M0 = C.shop, C.wall_front, C.lot, C.materials; C.shop, C.wall_front, C.lot, detail.window = shop, wall_front, lot, window; FL = Flats()
    def materials(): M0(); mats()
    C.materials = materials
def finish(col): FL.build(col)
