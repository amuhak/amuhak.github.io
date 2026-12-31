"""Everyone and everything that stands about in the street: people, umbrellas, a waiting taxi, a signal, guard rails, bicycles, bins, and the shrine behind the Oboro gate.
people() models the figures (call it while the scene is still small); street(col) puts everything in place. Figures face -Y; metres; x is + on the left of the picture."""
from core import *; import city as C, props
from mathutils import noise as mn
V = Vector; TAU = 2 * math.pi; ME = {}; H0 = 1.70


# ------------------------------------------------------------------ materials
def cloth(n, c, rough=.8, wet=.25):
    m, g = material('lf_' + n); p = g.obj(); z = g.xyz(p)[2]; w = g.noise(p, 9, 4, .6); soak = g.m('MULTIPLY', g.rng(z, .55, .1, 0, 1), g.rng(w, .3, .6))      # wet at the hems
    g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(soak, g.mix(g.rng(w, .3, .7), c, tuple(v * .72 for v in c)), tuple(v * .35 for v in c)), 'Roughness': rough, 'Sheen Weight': .25, 'Coat Weight': g.m('MULTIPLY_ADD', soak, .5, wet * .4), 'Coat Roughness': .35, 'Normal': g.n('Bump', {'Distance': .002, 'Strength': .5, 'Height': g.noise(p, 420, 2)}).outputs[0]}).outputs[0]); return m
def mats():
    M = C.MT; add = lambda n, m: M.__setitem__(n, m); P = lambda n, c, r=.5, me=0.0, **k: add(n, pbr(n, c, r, me, **k)); E = lambda n, c, s: add(n, emit(n, c, s))
    for n, c in dict(navy=(.018, .028, .065), coal=(.022, .022, .025), sand=(.36, .27, .17), olive=(.060, .068, .035), wine=(.13, .016, .026), cream=(.55, .50, .41), grey=(.13, .135, .14), denim=(.035, .060, .12), rust=(.30, .085, .025), sage=(.17, .23, .18), blush=(.46, .25, .23), slate=(.055, .075, .095)).items(): add('lf_' + n, cloth(n, c))
    add('lf_rain', cloth('rain', (.62, .40, .045), .30, 1.0)); P('lf_skin', (.46, .27, .18), .5, **{'Subsurface Weight': .08, 'Subsurface Radius': (.012, .005, .003)}); P('lf_hair', (.010, .008, .007), .36); P('lf_hair2', (.075, .035, .016), .4); P('lf_leather', (.035, .018, .010), .35, coat=.4); P('lf_shoe', (.012, .011, .011), .3, coat=.5); P('lf_sole', (.55, .54, .50), .5)
    P('u_rib', (.35, .35, .37), .3, .9); P('u_grip', (.02, .018, .016), .35)
    for n, c in dict(black=(.010, .010, .012), navy=(.012, .022, .07), white=(.60, .60, .58), red=(.42, .018, .012), teal=(.02, .16, .17), plum=(.10, .025, .09), yellow=(.65, .40, .03)).items():
        m, g = material('u_' + n); f = g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': .42, 'Coat Weight': .7, 'Coat Roughness': .12, 'Normal': g.n('Bump', {'Distance': .0012, 'Strength': .8, 'Height': g.rng(g.n('TexVoronoi', {'Vector': g.obj(g), 'Scale': 95.0}).outputs[0] if False else g.noise(g.obj(), 160, 2), .55, .7)}).outputs[0]}).outputs[0]; t = g.n('BsdfTranslucent', {'Color': tuple(min(1, v * 1.6) for v in c)}).outputs[0]; g.out(g.n('MixShader', {0: .35, 1: f, 2: t}).outputs[0]); add('u_' + n, m)      # nylon: light from the shops glows through
    m, g = material('u_clear'); fr = g.n('LayerWeight', {'Blend': .25}).outputs['Facing']; dr = g.rng(g.n('TexVoronoi', {'Vector': g.obj(), 'Scale': 70.0}).outputs['Distance'], .22, .14); k = g.m('ADD', g.m('MULTIPLY_ADD', g.m('POWER', fr, 2.0), .50, .10), g.m('MULTIPLY', dr, .25), clamp=True)
    g.out(g.n('MixShader', {0: k, 1: g.n('BsdfTransparent', {'Color': (.90, .93, .94)}).outputs[0], 2: g.n('BsdfPrincipled', {'Base Color': (.75, .80, .82), 'Roughness': .12, 'Alpha': 1.0}).outputs[0]}).outputs[0]); add('u_clear', m)
    E('lf_phone', (.72, .86, 1), 3.0); E('sig_go', (.05, 1, .55), 9.0); E('sig_off', (.35, .02, .01), .12); E('taxi_top', (1, .80, .45), 6.0); E('taxi_led', (1, .05, .02), 9.0); E('toro', (1, .56, .22), 9.0)
    # the shrine: lacquer that has weathered for decades, wet joints between stones, moss
    m, g = material('torii'); p = g.pos(); x, y, z = g.xyz(p); w = g.noise(g.comb(g.m('MULTIPLY', x, 3.0), g.m('MULTIPLY', y, 3.0), g.m('MULTIPLY', z, .5)), 1.6, 5, .65); k = g.noise(p, .9, 4, .6); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(g.rng(k, .56, .74), g.mix(g.rng(w, .35, .7), (.50, .062, .020), (.20, .022, .011)), (.13, .055, .035)), 'Roughness': g.rng(w, .3, .7, .34, .62), 'Coat Weight': .3, 'Coat Roughness': .2}).outputs[0]); add('torii', m)
    m, g = material('sstone'); p = g.pos(); x, y, z = g.xyz(p); n = g.noise(p, 1.1, 6, .65); f = g.noise(p, 9, 4, .7); row = g.m('FLOOR', g.m('MULTIPLY', z, 3.565)); u = g.m('FRACT', g.m('ADD', g.m('DIVIDE', x, 1.9), g.m('MULTIPLY', row, .37))); joint = g.rng(g.m('ABSOLUTE', g.m('SUBTRACT', u, .5)), .482, .495); moss = g.m('MULTIPLY', g.rng(n, .54, .68), g.rng(g.m('ABSOLUTE', x), 3.5, 9.0))
    g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(joint, g.mix(moss, g.mix(g.rng(f, .3, .72), (.060, .058, .056), (.185, .175, .165)), (.022, .036, .014)), (.012, .011, .010)), 'Roughness': g.rng(n, .35, .65, .30, .75), 'Coat Weight': .35, 'Coat Roughness': .22, 'Normal': g.n('Bump', {'Distance': .02, 'Strength': .6, 'Height': f}).outputs[0]}).outputs[0]); add('sstone', m)
    m, g = material('shoji'); p = g.pos(); x, y, z = g.xyz(p); g.out(g.n('Emission', {'Color': (1, .60, .27), 'Strength': g.m('MULTIPLY', g.rng(g.noise(g.comb(g.m('FLOOR', g.m('DIVIDE', x, 1.45)), 0, 0), .83, 1), .32, .68, 1.6, 6.5), g.rng(g.noise(p, .8, 3), .2, .8, .55, 1.2))}).outputs[0]); add('shoji', m)
    P('lacq', (.012, .011, .011), .35, coat=.5); P('gilt', (.62, .38, .11), .34, .9); P('wood', (.055, .030, .017), .6, coat=.2); P('bark', (.040, .027, .019), .9); P('straw', (.34, .25, .12), .9); P('paper', (.72, .70, .66), .8); P('purple', (.10, .028, .16), .7); E('inner', (1, .50, .18), 2.6); m, g = material('leaf'); n = g.noise(g.pos(), .7, 4); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(n, (.006, .013, .007), (.030, .050, .018)), 'Roughness': .6, 'Coat Weight': .25, 'Coat Roughness': .3}).outputs[0]); add('leaf', m)
    m, g = material('tiles'); n = g.noise(g.pos(), 2.2, 4); g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(n, (.020, .024, .027), (.060, .066, .066)), 'Roughness': g.rng(n, .3, .7, .25, .5), 'Coat Weight': .6, 'Coat Roughness': .15}).outputs[0]); add('tiles', m)
    P('stone', (.20, .19, .18), .6, coat=.5); P('rooft', (.018, .022, .026), .4, coat=.5); P('pipew', (.55, .56, .55), .38, .2, coat=.5); P('plateg', (.008, .055, .028), .5); P('bikef', (.03, .10, .13), .3, .3, coat=.8); P('bikes', (.45, .46, .48), .28, 1.0); P('tyre', (.014, .014, .015), .7); P('binb', (.05, .12, .30), .45, coat=.4); P('bing', (.10, .11, .11), .45, .5, coat=.4); P('binhole', (.004, .004, .004), .6)


# ------------------------------------------------------------------ people
class Body:
    """Closed shapes collected per material, then fused into one skin each."""
    def __init__(s): s.p = {}; s.X = Matrix()
    def add(s, k, R):
        v, f = s.p.setdefault(k, ([], [])); i = len(v); n = len(R[0]); v += [tuple(s.X @ V(q)) for r in R for q in r]
        for a in range(len(R) - 1): f += [(i + a * n + j, i + a * n + (j + 1) % n, i + (a + 1) * n + (j + 1) % n, i + (a + 1) * n + j) for j in range(n)]
        f += [tuple(i + j for j in range(n))[::-1], tuple(i + (len(R) - 1) * n + j for j in range(n))]
    def ell(s, k, c, r, n=16, m=9, rot=None):
        q = rot or Matrix.Identity(3); s.add(k, [[V(c) + q @ V((r[0] * math.sin(t) * math.cos(TAU * j / n), r[1] * math.sin(t) * math.sin(TAU * j / n), -r[2] * math.cos(t))) for j in range(n)] for t in [math.pi * (i + .2) / (m - .6) for i in range(m)]])
    def cap(s, k, a, b, ra, rb, n=14, fl=1.0):
        a, b = V(a), V(b); d = (b - a).normalized(); u = d.cross(V((0, 1, 0)) if abs(d.y) < .9 else V((1, 0, 0))).normalized(); w = d.cross(u); st = [(a - d * ra * .75, ra * .55), (a - d * ra * .35, ra * .9)] + [(a.lerp(b, t), ra + (rb - ra) * t) for t in (0, .33, .66, 1)] + [(b + d * rb * .35, rb * .9), (b + d * rb * .75, rb * .55)]
        s.add(k, [[p + u * (r * math.cos(TAU * j / n)) + w * (r * fl * math.sin(TAU * j / n)) for j in range(n)] for p, r in st])
    def loft(s, k, st, n=26): s.add(k, [[(a * math.cos(TAU * j / n), o + c * math.sin(TAU * j / n), z) for j in range(n)] for z, a, c, o in st])
    def box(s, k, c, d, rot=None, r=.02):
        q = rot or Matrix.Identity(3); x, y, z = d[0] / 2, d[1] / 2, d[2] / 2; R = lambda i, h: [V(c) + q @ V(p) for p in ((-x + i, -y + i, h), (x - i, -y + i, h), (x - i, y - i, h), (-x + i, y - i, h))]; s.add(k, [R(r, -z), R(0, -z + r), R(0, z - r), R(r, z)])
def bend(a, b, la, lb, to):
    """Elbow or knee between a and b, bending towards `to`."""
    a, b = V(a), V(b); d = b - a; L = min(d.length, (la + lb) * .995); d.normalize(); x = (la * la - lb * lb + L * L) / (2 * L); h = math.sqrt(max(la * la - x * x, 0)); t = V(to); t = (t - d * t.dot(d)).normalized(); return a + d * x + t * h
def fuse(b, extra, seed, scale, name):
    """Voxel-fuse every part, give cloth its folds, join; extra: a C.CB with the hard parts."""
    sc = bpy.context.scene; vs, fs, mi, names, sm = [], [], [], [], []; n0 = 0
    for k, (v, f) in b.p.items():
        me = bpy.data.meshes.new('t'); me.from_pydata(v, [], f); me.update(); o = bpy.data.objects.new('t', me); sc.collection.objects.link(o); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .0075 if k in ('lf_skin', 'lf_hair', 'lf_hair2', 'lf_shoe', 'lf_sole') else .0105; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 4 if k in ('lf_skin', 'lf_shoe', 'lf_sole') else 7
        dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg).to_mesh(); N = len(e.vertices); co = np.empty(N * 3, 'f'); e.vertices.foreach_get('co', co); no = np.empty(N * 3, 'f'); e.vertices.foreach_get('normal', no); co, no = co.reshape(-1, 3), no.reshape(-1, 3)
        if k.startswith('lf_') and k[3:] not in ('skin', 'shoe', 'sole', 'leather'):
            hair = k.startswith('lf_hair'); fold = (lambda p: .006 * mn.noise((p[0] * 60, p[1] * 60, p[2] * 9 + seed))) if hair else (lambda p: .011 * mn.noise((p[0] * 11 + seed, p[1] * 11, p[2] * 3.2)) + .006 * mn.noise((p[0] * 15, p[1] * 15 + seed, p[2] * 17)) - .007 * abs(mn.noise((p[0] * 6, p[1] * 6, p[2] * 13 + seed))))
            co = co + no * np.array([fold(p) for p in co], 'f')[:, None]
        P = len(e.polygons); ls = np.empty(P, 'i'); e.polygons.foreach_get('loop_total', ls); lv = np.empty(len(e.loops), 'i'); e.loops.foreach_get('vertex_index', lv); fs += [tuple(int(q) + n0 for q in a) for a in np.split(lv, np.cumsum(ls)[:-1])]; mi += [len(names)] * P; names.append(C.MT[k]); vs.append(co); n0 += N; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    if extra and extra.v:
        import bmesh; me = extra.mesh('t'); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bm.to_mesh(me); bm.free(); N = len(me.vertices); co = np.empty(N * 3, 'f'); me.vertices.foreach_get('co', co); vs.append(co.reshape(-1, 3)); q = len(names); names += list(me.materials); fs += [tuple(v + n0 for v in p.vertices) for p in me.polygons]; mi += [q + p.material_index for p in me.polygons]; bpy.data.meshes.remove(me)
    out = bpy.data.meshes.new(name); out.from_pydata(np.concatenate(vs) * scale, [], fs); [out.materials.append(m) for m in names]; out.polygons.foreach_set('material_index', mi); out.update(); out.shade_smooth(); out.set_sharp_from_angle(angle=math.radians(50)); out.use_fake_user = True; ME[name] = out
def umbrella(x, hand, ax, kind, R=.52, up=.76, seed=0):
    """Canopy of eight tight panels, scalloped at the rim, on ribs and a shaft."""
    hand, ax = V(hand), V(ax).normalized(); u = ax.cross(V((0, 1, 0))).normalized(); w = ax.cross(u); top = hand + ax * up; rnd = random.Random(seed); a0 = rnd.random(); x.M = Matrix()
    P = lambda r, t: top + (u * math.cos(t) + w * math.sin(t)) * (R * math.sin(r * 1.12) / math.sin(1.12)) - ax * (R * .62 * (1 - math.cos(r * 1.12)) / (1 - math.cos(1.12)))
    nr, na = 7, 6
    for k in range(8):
        t0 = TAU * (k + a0) / 8; G = []
        for i in range(nr + 1):
            row = []
            for j in range(na + 1): s = j / na; dip = math.sin(math.pi * s); r = i / nr; q = P(r * (1 - .085 * dip * (i / nr) ** 3), t0 + TAU / 8 * s) - ax * (.022 * dip * r); row.append(q)
            G.append(row)
        for i in range(nr):
            for j in range(na):
                a = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]]; x.face(x.verts(a if i else a[:3]) if i else x.verts([G[0][0], G[1][j], G[1][j + 1]]), kind)
        pts = [P(i / nr, t0) - ax * .006 for i in range(nr + 1)]; x.wire(pts, .0022, 5, 'u_rib'); x.wire([hand + ax * (up - .26), P(.55, t0) - ax * .008], .0018, 4, 'u_rib')
    x.tube(hand - ax * .05, top + ax * .05, .0045, 8, 'u_rib'); x.tube(hand - ax * .10, hand + ax * .05, .012, 10, 'u_grip')
    hook = [hand - ax * .10 + u * (.032 * (1 - math.cos(t))) - ax * (.034 * math.sin(t)) for t in [math.pi * i / 6 for i in range(7)]]; x.wire(hook, .010, 8, 'u_grip')
def person(name, seed, top='coat', c='navy', legs='coal', hair='short', walk=0.0, umb=None, tilt=(0, 0), phone=False, bag=None, h=1.70, look=0.0, hc='lf_hair', shoe='lf_shoe', wave=0.0, step='stride', lead=1):
    b, x, rnd = Body(), C.CB(), random.Random(seed); k, L = 'lf_' + c, 'lf_' + legs; bare = legs == 'skirt'; st = walk * (.35 if step == 'pass' else 1)
    # each foot starts from where it touches the ground: (ankle, pitch with the heel up, the same for the toes)
    feet = {}
    for s in (-1, 1):
        f = s * lead; X = s * (.060 if walk else .085); at = lambda y, z, piv, q: V((X, y, z)) + Matrix.Rotation(q, 3, 'X') @ -V(piv)
        if not walk: feet[s] = (V((X, rnd.uniform(-.03, .05), .085)), 0, 0)
        elif step == 'pass': feet[s] = (V((X, .015, .085)), 0, 0) if f > 0 else (V((X, .17 * min(1, walk * 1.2), .085 + .135 * min(1, walk * 1.1))), .62, .45)      # one foot flat, the other swinging past it
        elif f > 0: feet[s] = (at(-.265 * walk, 0, (0, .055, -.085), -.27 * walk), -.27 * walk, -.27 * walk)      # the heel lands
        else: q = .68 * min(1, walk * 1.1); feet[s] = (at(.285 * walk, 0, (0, -.125, -.085), q), q, 0)            # the ball pushes off, toes flat
    dz = min(0, *(math.sqrt(.818 ** 2 - min(.6, (a.y ** 2 + (a.x - s * .080) ** 2))) + a.z - .89 for s, (a, _, _) in feet.items())); lean = Matrix.Translation((0, 0, dz)) @ Matrix.Rotation(-.045 if walk else .0, 4, 'X').inverted()
    for s, (an, q, qt) in feet.items():
        hip = V((s * .080, .0, .89 + dz)); kn = bend(hip, an, .415, .415, (s * .08, -1, 0)); b.cap('lf_skin' if bare else L, hip, kn, .074, .058); b.cap('lf_skin' if bare else L, kn, an + V((0, .004, .012)), .056 if not bare else .050, .047 if not bare else .033)
        R1, R2, yaw, ball = Matrix.Rotation(q, 3, 'X'), Matrix.Rotation(qt, 3, 'X'), Matrix.Rotation(s * .09, 3, 'Z'), V((0, -.125, -.085)); rings = []
        for y, w, t in ((.068, .020, .040), (.060, .031, .062), (.035, .036, .088), (.0, .037, .100), (-.040, .038, .090), (-.085, .042, .066), (-.125, .046, .050), (-.160, .044, .042), (-.186, .035, .034), (-.200, .020, .024)):      # the shoe from heel to toe: half width and height
            P = [V((w * (abs(math.cos(a)) ** .75) * (1 if math.cos(a) > 0 else -1), y, -.085 + max(0, t * .5 + t * .5 * (abs(math.sin(a)) ** .8) * (1 if math.sin(a) > 0 else -1)))) for a in (TAU * n / 16 for n in range(16))]; rings.append([an + yaw @ (R1 @ v if y >= -.125 else R1 @ ball + R2 @ (v - ball)) for v in P])
        b.add(shoe, rings)
    b.ell(L if legs != 'skirt' else k, (0, .0, .93 + dz), (.132, .096, .105) if top not in ('coat', 'trench', 'rain') else (.105, .080, .09)); b.X = lean
    # trunk
    y = .35 * st
    T = dict(coat=[(.50, .225, .165 + y * .28, .01), (.56, .222, .160 + y * .26, .01), (.75, .205, .148 + y * .12, .005), (.98, .172, .128, 0), (1.10, .180, .128, 0), (1.27, .200, .128, .005), (1.37, .188, .112, .01), (1.425, .135, .088, .012), (1.455, .078, .070, .008), (1.485, .066, .064, .0)],
        trench=[(.60, .235, .175 + y * .28, .01), (.80, .205, .150 + y * .1, .005), (.985, .158, .120, 0), (1.01, .168, .128, 0), (1.05, .158, .120, 0), (1.20, .195, .130, 0), (1.32, .205, .125, .005), (1.41, .150, .095, .012), (1.455, .084, .074, .008), (1.50, .074, .070, .0)],
        jacket=[(.80, .182, .135, 0), (.84, .186, .138, 0), (1.0, .172, .128, 0), (1.15, .186, .132, 0), (1.30, .202, .130, .005), (1.385, .180, .110, .01), (1.43, .125, .085, .012), (1.465, .070, .066, .004)],
        puffer=[(.79 + .0325 * i, (.205 if i % 2 else .185) - .05 * max(0, i - 16) / 3, (.158 if i % 2 else .140) - .04 * max(0, i - 16) / 3, .005) for i in range(20)] + [(1.45, .085, .078, .0), (1.49, .080, .076, -.004)],
        hoodie=[(.86, .172, .130, 0), (.90, .184, .138, 0), (1.10, .184, .134, 0), (1.29, .200, .130, .005), (1.385, .178, .110, .01), (1.435, .115, .090, .015), (1.465, .085, .080, .01)])[{'rain': 'coat', 'suit': 'jacket', 'skirt': 'jacket'}.get(top, top)]; b.loft(k, T)
    if legs == 'skirt': b.loft('lf_coal', [(.52, .200, .160 + y * .25, 0), (.62, .190, .150 + y * .15, 0), (.80, .175, .130, 0), (.95, .155, .115, 0)])
    if top == 'suit': b.loft('lf_cream', [(1.30, .05, .125, -.012), (1.42, .045, .085, -.008), (1.475, .062, .062, 0)])
    if top in ('hoodie', 'puffer') and hair != 'hood': b.ell(k, (0, .085, 1.42), (.105, .062, .070))
    if bag == 'pack': b.box('lf_' + rnd.choice(('coal', 'olive', 'wine')), (0, .205, 1.16), (.29, .15, .42), r=.05); [b.cap('lf_coal', (q * .115, -.095, 1.36), (q * .125, -.115, 1.08), .017, .017, 8) for q in (-1, 1)]
    # arms; x < 0 is the right hand
    B = lambda p: lean @ V(p); hands = {}
    for s in (-1, 1):
        sh = V((s * .160, .010, 1.345)); swing = s * lead * .24 * st; hd = V((s * .235, .02 + swing * 1.1, .80 + abs(swing) * .22))
        if s < 0 and umb: hd = V((-.115, -.245, 1.13))
        if s > 0 and phone: hd = V((.07, -.285, 1.20))
        if s > 0 and bag == 'case': hd = V((.225, .02, .775))
        if s > 0 and wave: hd = V((.16, -.33, 1.05))
        el = bend(sh, hd, .285, .265, (s * .5, 1, -.5)); r = .056 if top in ('puffer',) else .048; b.cap(k, sh, el, r + .008, r); b.cap(k, el, el.lerp(hd, .90), r, r - .010); d = (hd - el).normalized(); b.ell('lf_skin', hd + d * .035, (.034, .040, .048) if not (umb and s < 0) else (.040, .044, .042)); hands[s] = hd + d * .035
    if bag == 'case': b.box('lf_leather', hands[1] + V((.01, 0, -.21)), (.085, .40, .28), r=.018); b.cap('lf_leather', hands[1] + V((.01, -.05, -.05)), hands[1] + V((.01, .05, -.05)), .010, .010, 8)
    if bag == 'tote': b.box('lf_' + rnd.choice(('cream', 'rust', 'sage')), (.265, .02, .93), (.09, .34, .32), r=.025); b.cap('lf_coal', (.255, -.09, 1.08), (.175, -.03, 1.41), .011, .011, 8); b.cap('lf_coal', (.255, .12, 1.08), (.175, .04, 1.41), .011, .011, 8)
    # head
    neck = V((0, .0, 1.47)); b.X = lean @ Matrix.Translation(neck) @ Matrix.Rotation(rnd.uniform(-.25, .25) if not phone else 0, 4, 'Z') @ Matrix.Rotation(.42 if phone else look, 4, 'X') @ Matrix.Translation(-neck); S = 'lf_skin'
    b.cap(S, (0, .012, 1.42), (0, -.004, 1.52), .052, .048); b.ell(S, (0, .004, 1.603), (.072, .088, .092)); b.ell(S, (0, -.032, 1.553), (.050, .054, .060)); b.ell(S, (0, -.094, 1.572), (.010, .015, .018), 8, 6); [b.ell(S, (q * .074, .006, 1.575), (.009, .017, .027), 8, 6) for q in (-1, 1)]
    if hair == 'hood': b.ell(k, (0, .022, 1.612), (.106, .118, .116)); b.ell(k, (0, .040, 1.49), (.105, .095, .09))
    elif hair == 'beanie': b.ell('lf_' + rnd.choice(('wine', 'coal', 'sage')), (0, .012, 1.635), (.085, .100, .085)); b.ell(hc, (0, .035, 1.57), (.080, .075, .055))
    else:
        b.ell(hc, (0, .016, 1.627), (.083, .098, .086)); b.ell(hc, (0, .040, 1.585), (.081, .072, .072))
        if hair == 'long': b.cap(hc, (0, .058, 1.58), (0, .088, 1.36), .078, .062, fl=.7); [b.cap(hc, (q * .070, .005, 1.61), (q * .078, .015, 1.42), .026, .022) for q in (-1, 1)]
        if hair == 'bob': b.ell(hc, (0, .030, 1.565), (.093, .083, .085)); [b.ell(hc, (q * .074, -.012, 1.565), (.022, .042, .062)) for q in (-1, 1)]
        if hair == 'bun': b.ell(hc, (0, .100, 1.655), (.043, .043, .040))
    if umb: umbrella(x, B(hands[-1]), (tilt[0], tilt[1], 1), 'u_' + umb, seed=seed)
    if phone: c0 = B(hands[1] + V((-.005, -.02, .055))); q = Matrix.Rotation(-.65, 3, 'X'); uu, vv = q @ V((.037, 0, 0)), q @ V((0, 0, .075)); n = uu.cross(vv).normalized() * .004; x.M = Matrix(); x.nquad(c0 + uu - vv + n, c0 - uu - vv + n, c0 - uu + vv + n, c0 + uu + vv + n, 'lf_phone'); x.nquad(c0 - uu * 1.06 - vv * 1.04 - n, c0 + uu * 1.06 - vv * 1.04 - n, c0 + uu * 1.06 + vv * 1.04 - n, c0 - uu * 1.06 + vv * 1.04 - n, 'u_grip')
    fuse(b, x, seed * 7.31, h / H0, name)
PEOPLE = dict(
    office=dict(top='coat', c='coal', legs='coal', walk=.95, umb='clear', tilt=(.06, -.16), bag='case', h=1.76),
    trench=dict(top='trench', c='sand', legs='navy', hair='long', walk=.8, umb='navy', tilt=(-.05, -.12), bag='tote', h=1.63),
    couple_a=dict(top='jacket', c='olive', legs='denim', walk=.7, umb='clear', tilt=(.24, -.05), h=1.78, shoe='lf_sole'),
    couple_b=dict(top='puffer', c='cream', legs='denim', hair='bob', walk=.7, lead=-1, h=1.60, shoe='lf_sole'),
    hood=dict(top='rain', c='rain', legs='coal', hair='hood', walk=.92, step='pass', h=1.68),
    student=dict(top='hoodie', c='grey', legs='denim', hair='short', walk=.85, lead=-1, bag='pack', umb='white', tilt=(.10, -.2), h=1.73, shoe='lf_sole'),
    phone=dict(top='puffer', c='slate', legs='coal', hair='beanie', phone=True, umb='black', tilt=(.12, .05), h=1.74, shoe='lf_sole'),
    waiter=dict(top='coat', c='wine', legs='skirt', hair='bun', umb='clear', tilt=(-.10, .08), bag='tote', h=1.62),
    smoker=dict(top='suit', c='navy', legs='navy', hair='short', wave=1, h=1.75, look=-.08),
    tall=dict(top='coat', c='slate', legs='coal', hair='short', umb='black', tilt=(.02, .10), h=1.83, hc='lf_hair2'),
    skirt=dict(top='jacket', c='blush', legs='skirt', hair='long', walk=.8, step='pass', lead=-1, umb='plum', tilt=(.05, -.10), h=1.61, hc='lf_hair2'),
    elder=dict(top='jacket', c='sage', legs='grey', hair='beanie', walk=.45, umb='teal', tilt=(.03, -.22), bag='tote', h=1.56, look=.12),
    kid=dict(top='rain', c='rain', legs='navy', hair='hood', h=1.22, walk=.5, umb='red', tilt=(-.12, .02)),
    talk=dict(top='trench', c='coal', legs='denim', hair='bob', phone=True, h=1.65),
    runner=dict(top='suit', c='grey', legs='grey', hair='short', walk=1.05, bag='case', h=1.72),
    stand=dict(top='hoodie', c='rust', legs='olive', hair='hood', h=1.77, shoe='lf_sole'))
PEOPLE |= dict(      # indoors, without coats and umbrellas
    in_staff=dict(top='jacket', c='sage', legs='coal', hair='bun', wave=1, h=1.64), in_cook=dict(top='jacket', c='cream', legs='cream', hair='beanie', wave=1, h=1.74), in_a=dict(top='hoodie', c='navy', legs='denim', hair='short', h=1.75, shoe='lf_sole'),
    in_b=dict(top='jacket', c='blush', legs='coal', hair='long', wave=1, h=1.62, hc='lf_hair2', look=.15), in_c=dict(top='suit', c='coal', legs='coal', hair='short', bag='case', h=1.77), in_d=dict(top='puffer', c='olive', legs='denim', hair='bob', phone=True, h=1.60, shoe='lf_sole'))
IN = dict(staff=('in_staff',), cook=('in_cook',), stand=('in_a', 'in_c', 'in_d'), browse=('in_b', 'in_a', 'in_d')); turn = [0]
def indoors(m, kind, col): turn[0] += 1; k = IN.get(kind, IN['stand']); o = bpy.data.objects.new('who_in', ME[k[turn[0] % len(k)]]); col.objects.link(o); o.matrix_world = m; return o
def people():
    mats()
    for i, (n, k) in enumerate(PEOPLE.items()): person(n, i + 3, **k)
    print('[life]', len(ME), 'people', sum(len(m.polygons) for m in ME.values()), 'faces')


# ------------------------------------------------------------------ where they are: name, x, y, heading in degrees (0 = towards the camera, 90 = to the left of the picture)
ROAD = [      # on the crossing while the light is green
    ('office', 5.1, -15.0, 84), ('hood', 2.2, -16.3, -97), ('couple_a', -7.75, -15.6, 93), ('couple_b', -7.52, -16.25, 88), ('skirt', -10.0, -14.7, -84)]
WALK = [      # left pavement in knots of one to three, with gaps between them
    ('tall', 12.7, -13.6, -95), ('elder', 13.9, -20.4, 172), ('kid', 12.75, -22.9, 8), ('waiter', 13.45, -23.3, 15), ('smoker', 15.0, -28.6, -70), ('trench', 13.2, -34.6, 186), ('talk', 15.9, -40.4, -48), ('phone', 15.4, -41.2, 118), ('stand', 14.9, -40.1, 205), ('student', 12.9, -52.5, 4), ('office', 13.6, -61.0, 183), ('skirt', 14.3, -61.9, 176), ('runner', 12.8, -70.0, 2),
    # right pavement: the way to the arcade door stays clear
    ('student', -12.6, -19.2, 176), ('phone', -14.9, -23.6, 62), ('trench', -13.0, -29.5, -4), ('stand', -15.6, -20.2, 58), ('smoker', -14.8, -20.8, -110), ('elder', -12.9, -44.6, 181), ('waiter', -15.2, -50.6, 75), ('talk', -14.6, -51.3, -80), ('tall', -13.4, -58.2, -6), ('couple_a', -13.1, -66.4, 178), ('couple_b', -13.85, -66.2, 183)]
def place(col, n, x, y, a, z=.15, s=1.0):
    o = bpy.data.objects.new('who_' + n, ME[n]); col.objects.link(o); o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(a), 4, 'Z') @ Matrix.Scale(s, 4); return o


# ------------------------------------------------------------------ street furniture
def wheel(b, x, z, r=.33):
    n = 40; P = lambda q, t: V((x + q * math.cos(t), 0, z + q * math.sin(t)))
    for i in range(n): a, c = TAU * i / n, TAU * (i + 1) / n; b.tube(P(r, a), P(r, c), .017, 7, 'tyre', caps=False); b.tube(P(r - .022, a), P(r - .022, c), .009, 6, 'bikes', caps=False)
    for i in range(18): a = TAU * i / 18; b.tube(P(.02, a + .5), P(r - .02, a), .0016, 3, 'bikes', caps=False)
    b.tube((x, -.05, z), (x, .05, z), .022, 10, 'bikes')
def bicycle():
    """A town bicycle with a basket, 1.75 m, pointing to +X, wheels on z = 0."""
    b = C.CB(); T = lambda p, q, r=.014, m='bikef': b.tube(p, q, r, 10, m); wheel(b, -.55, .33); wheel(b, .55, .33); s, hd, bb = V((-.20, 0, .80)), V((.40, 0, .82)), V((-.08, 0, .30))
    T(hd - V((-.03, 0, .22)), bb, .018); T(hd - V((-.015, 0, .10)), V((-.13, 0, .47)), .016); T(bb, s, .015); T(s + V((.01, 0, -.04)), s + V((-.03, 0, .12)), .012, 'bikes'); T(hd + V((-.03, 0, .10)), hd + V((.05, 0, -.24)), .018)
    for q in (-.045, .045): T(bb + V((0, q * .6, 0)), (-.55, q, .33), .009); T(s + V((.02, q * .4, -.12)), (-.55, q, .33), .008); T(hd + V((.05, q, -.24)), (.55, q, .33), .010, 'bikes'); T((-.55, q * 1.5, .33), (-.80, q * 1.5, .70), .005, 'bikes')
    T(hd + V((-.03, 0, .10)), hd + V((-.06, 0, .24)), .012, 'bikes')
    for q in (-1, 1): b.wire([hd + V((-.06, 0, .24)), hd + V((-.02, q * .16, .27)), hd + V((-.20, q * .28, .23))], .011, 8, 'bikes'); T(hd + V((-.13, q * .25, .24)), hd + V((-.22, q * .285, .228)), .017, 'u_grip')
    b.loft([[(-.23 + dx + a * math.cos(t), w * math.sin(t) * (1 if math.cos(t) < .2 else .55), z) for t in [TAU * i / 16 for i in range(16)]] for z, a, w, dx in ((.905, .10, .075, 0), (.935, .135, .10, 0), (.955, .12, .085, 0))], 'u_grip', caps=True)
    for i in range(12): a = TAU * i / 12; [b.tube((.62 + .155 * math.cos(a) * k, .175 * math.sin(a) * k, z), (.62 + .155 * math.cos(a + TAU / 12) * k, .175 * math.sin(a + TAU / 12) * k, z), .004, 4, 'bikes', caps=False) for z, k in ((.72, .80), (.80, .87), (.88, .94), (.96, 1.0))]; b.tube((.62 + .124 * math.cos(a), .14 * math.sin(a), .72), (.62 + .155 * math.cos(a), .175 * math.sin(a), .96), .0035, 4, 'bikes')
    b.box((-.60, 0, .70), (.34, .13, .012), 'bikes'); fend = lambda x, a0, a1: [b.quad(*[(x + .365 * math.cos(t), w, .33 + .365 * math.sin(t)) for t, w in ((p, -.03), (q, -.03), (q, .03), (p, .03))], 'bikef') for p, q in [(a0 + (a1 - a0) * i / 12, a0 + (a1 - a0) * (i + 1) / 12) for i in range(12)]]; fend(-.55, .35, 3.3); fend(.55, .9, 3.1)
    b.box((.60, 0, .665), (.05, .05, .05), 'bikes'); b.box((-.84, 0, .60), (.02, .06, .05), 'metalr'); b.wire([(-.55, -.07, .33), (-.60, -.17, .02)], .010, 6, 'bikes')
    for i in range(16): a = TAU * i / 16; b.tube(bb + V((.09 * math.cos(a), .06, .09 * math.sin(a))), bb + V((.09 * math.cos(a + TAU / 16), .06, .09 * math.sin(a + TAU / 16))), .005, 4, 'bikes', caps=False)
    T(bb + V((0, .07, 0)), bb + V((.12, .07, -.11)), .008, 'bikes'); b.box(bb + V((.12, .12, -.11)), (.09, .09, .022), 'u_grip'); T(bb - V((0, .07, 0)), bb + V((-.12, -.07, .11)), .008, 'bikes'); b.box(bb + V((-.12, -.12, .11)), (.09, .09, .022), 'u_grip'); return b.mesh('bicycle', 40)
def rail(b, sg, y0, y1):
    """White guard pipe along the kerb, as Japanese pavements have: posts every 1.5 m, two pipes, rounded ends."""
    x = sg * 11.62; b.M = Matrix(); n = max(1, round((y1 - y0) / 1.5)); e = .10
    for i in range(n + 1): y = y0 + (y1 - y0) * i / n; b.tube((x, y, .15), (x, y, .92), .030, 12, 'pipew'); b.tube((x, y, .15), (x, y, .17), .055, 12, 'metald')
    for z in (.50, .90): b.tube((x, y0 - .02, z), (x, y1 + .02, z), .024, 12, 'pipew')
    for y, d in ((y0, -1), (y1, 1)): b.wire([(x, y, .90)] + [(x, y + d * (.02 + .20 * math.sin(t)), .70 + .20 * math.cos(t)) for t in [math.pi * i / 10 for i in range(11)]] + [(x, y, .50)], .024, 10, 'pipew')
    for i in range(n): y = y0 + (y1 - y0) * (i + .5) / n; b.box((x - sg * .026, y, .90), (.006, .09, .03), 'taxi_top' if False else 'metaly')
def bins(b, M):
    """Two bins for bottles and cans, as they stand next to vending machines."""
    b.M = M
    for i, k in enumerate(('binb', 'bing')): x = -.24 + .48 * i; b.cham(x - .21, x + .21, -.40, 0, 0, .92, k, .03); [b.tube((x + q, -.404, .74), (x + q, -.398, .74), .055, 18, 'binhole') for q in (-.09, .09)]; b.bx(x - .13, x + .13, -.404, -.399, .47, .57, 'pipew')
def signal(b, x, y, yaw):
    """Pedestrian signal: red man above, green man below."""
    b.M = Matrix.Translation((x, y, .15)); b.tube((0, 0, 0), (0, 0, 2.95), .055, 14, 'metalg'); b.box((0, 0, .12), (.20, .20, .24), 'metald'); b.box((0, -.09, 1.05), (.12, .10, .22), 'metaly'); b.M = b.M @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
    for z, on in ((2.70, 0), (2.36, 1)):
        k = 'sig_go' if on else 'sig_off'; b.cham(-.16, .16, -.26, -.06, z - .165, z + .165, 'metald', .02); b.quad((-.17, -.34, z + .15), (.17, -.34, z + .15), (.17, -.26, z + .17), (-.17, -.26, z + .17), 'metald'); q = lambda x0, x1, z0, z1: b.quad((x0, -.264, z + z0), (x1, -.264, z + z0), (x1, -.264, z + z1), (x0, -.264, z + z1), k)
        b.quad((-.13, -.262, z - .13), (.13, -.262, z - .13), (.13, -.262, z + .13), (-.13, -.262, z + .13), 'binhole'); q(-.018, .022, .062, .102); q(-.028, .032, -.02, .055)
        if on: b.quad((-.012, -.264, z - .02), (.032, -.264, z - .02), (.075, -.264, z - .11), (.045, -.264, z - .11), k); b.quad((-.028, -.264, z - .02), (.012, -.264, z - .02), (-.040, -.264, z - .11), (-.070, -.264, z - .11), k); b.quad((.032, -.264, z + .03), (.032, -.264, z + .05), (.072, -.264, z + .005), (.060, -.264, z - .008), k); b.quad((-.028, -.264, z + .05), (-.028, -.264, z + .03), (-.060, -.264, z - .008), (-.072, -.264, z + .005), k)
        else: q(-.028, -.002, -.11, -.02); q(.006, .032, -.11, -.02)
STRINGS = [      # the festival's lanterns: from the front on the left to the one on the right, sag, how many
    ((16.2, -58.6, 20.2), (-16.0, -57.0, 22.6), 2.2, 11), ((16.2, -63.9, 23.4), (-16.0, -64.4, 20.9), 3.3, 9), ((15.5, -116.0, 21.2), (-15.5, -119.0, 22.4), 2.9, 13)]
def strings(col):
    """Every lantern hangs by its own cord from a wire that is there; no two cords, sizes or tilts the same."""
    r = random.Random(23); b = C.CB(); b.M = Matrix()
    for a, c, sag, n in STRINGS:
        a, c = V(a), V(c); at = lambda t: a.lerp(c, t) - V((0, 0, sag * 4 * t * (1 - t))); X = [(i + .5 + r.uniform(-.24, .24)) / n for i in range(n)]; b.wire([at(t) for t in sorted({0.0, 1.0, *X, *(i / 26 for i in range(27))})], .021, 6, 'rubber'); [b.box(p, (.12, .16, .16), 'metal') for p in (a, c)]
        for t in X: p = at(t); d = r.uniform(.06, .55); s = r.choice((1.05, 1.25, 1.45, 1.45, 1.70)) * r.uniform(.95, 1.05); b.tube(p, p - V((0, 0, d)), .010, 5, 'rubber'); C.prop('lantern', col, Matrix.Translation(p - V((0, 0, d))) @ Matrix.Rotation(r.uniform(0, TAU), 4, 'Z') @ Matrix.Rotation(math.radians(r.uniform(0, 8)), 4, 'X') @ Matrix.Translation((0, 0, -.335 * s)) @ Matrix.Scale(s, 4))
    b.build('Lantern_strings', col)
def mercury(col):
    """Old mercury lamps along the second half of the street: they are what makes it blue-green there."""
    b = C.CB(); b.fine = True; c = (.36, 1, .84); E = C.MT; E['mercury'] = emit('mercury', (.50, 1, .88), 13)
    for sg, y in MERCURY:
        F = Matrix.Translation((sg * 12.62, y, .15)) @ Matrix.Rotation(0 if sg > 0 else math.pi, 4, 'Z'); b.M = F      # the arm reaches over the road
        b.revolve([(0, 0), (.15, 0), (.15, .05), (.105, .09), (.10, .75), (.085, .80), (.062, .84), (.052, 4.6), (0, 4.6)], 20, 'metalg', 'Z'); b.bx(-.045, .045, -.108, -.09, .30, .62, 'metald')
        b.wire([(0, 0, 4.5)] + [(-1.05 * math.sin(t) ** 1.0, 0, 4.55 + .75 * (1 - math.cos(t)) * .9) for t in [math.pi / 2 * i / 10 for i in range(1, 11)]] + [(-1.50, 0, 5.24)], .030, 12, 'metalg')
        b.M = F @ Matrix.Translation((-1.62, 0, 5.16)); b.revolve([(0, .16), (.055, .16), (.07, .10), (.20, .05), (.235, -.03), (.225, -.03), (.19, .035), (0, .05)], 28, 'metalg', 'Z'); b.revolve([(.150, .02), (.155, -.05), (.110, -.13), (0, -.165)], 24, 'mercury', 'Z')
        p = F @ Vector((-1.62, 0, 4.94)); l = light('Mercury', col, 'AREA', p, p - Vector((-sg * .9, 0, 4.0)), 130, c, .34); l.data.spread = math.radians(165); l.visible_camera = l.visible_glossy = False
    b.build('Mercury_lamps', col, 40)
def cooler():
    """The light on the walls between the school and the job office turns blue-green, no brighter; both ends of the street stay as they are."""
    if os.environ.get('COOL') == '0' or getattr(C.bounce, 'cool', 0): return
    warm = C.bounce
    def bounce(g):
        b = warm(g); y = g.xyz(g.pos())[1]; k = g.m('MULTIPLY', g.m('MULTIPLY', g.rng(y, -50.0, -60.0, smooth=True), g.rng(y, -92.0, -80.0, smooth=True)), .95); return g.mix(k, b, g.vm('SCALE', (.24, 1.02, .98), scale=g.vm('DOT_PRODUCT', b, (.30, .55, .15))))
    bounce.cool = 1; C.bounce = bounce
MERCURY = [(1, -62.6), (1, -71.4), (1, -79.6), (-1, -56.9), (-1, -65.4), (-1, -78.2)]      # side, down the street: beside the doors, not before them
def cars(col):
    """A taxi waits at the stop line of the far lanes, a van stands where it hides no shop from the walk; a few more further down, too far to look frozen."""
    T = props.build_traffic(col)['protos']; put = lambda k, x, y, a, n: props.place_proto(T[k], n, col, Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(a), 4, 'Z'))
    put('sedan', -6.15, -22.5, 0, 'Taxi'); put('van', -6.30, -82.0, 0, 'Van_wait'); put('sedan', 6.4, -88, 180, 'Car_a'); put('sedan', 1.9, -118, 180, 'Car_b'); put('van', 6.2, -160, 180, 'Car_c'); put('sedan', -1.9, -150, 0, 'Car_d'); put('sedan', -6.2, -205, 0, 'Car_e'); b = C.CB(); b.M = Matrix.Translation((-6.15, -22.5, 0))
    b.cham(-.20, .20, -.42, -.28, 1.42, 1.56, 'taxi_top', .03); C.text(b, 'TAXI', (0, -.275, 1.492), (-1, 0, 0), (0, 0, 1), .105, 'black', bold=.01); b.box((.28, .86, 1.08), (.20, .03, .07), 'black'); C.text(b, '空車', (.28, .878, 1.08), (-1, 0, 0), (0, 0, 1), .060, 'taxi_led'); b.build('Taxi_roof', col)
    b = C.CB(); b.fine = True      # number plates: rear ones of the cars that drive away from the walk, front ones of those that come
    for x, y, a, d, t, u in ((6.4, -88, 180, -2.392, '朧 501', 'さ 20-46'), (1.9, -118, 180, -2.392, '朧 330', 'み 11-87'), (-6.15, -22.5, 180, -2.39, '朧 500', 'か 35-12')):
        b.M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(a), 4, 'Z'); b.bx(-.170, .170, d - .012, d + .01, .435, .605, 'metald'); b.bx(-.165, .165, d - .014, d - .010, .4375, .6025, 'pipew'); C.text(b, t, (0, d - .0152, .574), (1, 0, 0), (0, 0, 1), .040, 'plateg', bold=.012); C.text(b, u, (0, d - .0152, .500), (1, 0, 0), (0, 0, 1), .078, 'plateg', bold=.016)
    b.build('Plates', col)
    for x, y in ((-6.15, -20.1), (-6.30, -79.1)):
        for q in (-.62, .62): l = light('Beam', col, 'SPOT', (x + q, y, .62), (x + q * 1.15, y + 9, -.35), 110, (.86, .93, 1), .06, spot=46, blend=.9); l.visible_glossy = l.visible_camera = False


# ------------------------------------------------------------------ behind the Oboro gate: a stair of torii up to a shrine, so the street leads somewhere
def torii(b, y, z, w, h, rope=False):
    """Myojin torii: leaning pillars on black feet, a tie beam with wedges, a curved double lintel with a tiled cap."""
    t = w * .040; b.M = Matrix.Translation((0, y, z)); n = 24; rise = lambda u: h + .085 * h * abs(u) ** 2.4; B = lambda *a: b.bx(*a)
    for s in (-1, 1):
        b.tube((s * w * .52, 0, 0), (s * w * .485, 0, h), t, 24, 'torii', t * .88); b.tube((s * w * .52, 0, 0), (s * w * .5165, 0, h * .085), t * 1.14, 24, 'lacq'); b.tube((s * w * .52, 0, -.15), (s * w * .52, 0, .18), t * 1.6, 20, 'sstone'); b.tube((s * w * .4855, 0, h - .22), (s * w * .4845, 0, h - .02), t * 1.25, 20, 'lacq')
        b.box((s * (w * .497 + t * 1.25), 0, h * .775 + t * 1.05), (t * .9, t * .8, t * .5), 'torii')
    b.box((0, 0, h * .775), (w * 1.13, t * 1.05, t * 1.75), 'torii'); b.box((0, .0, h * .885), (t * 2.6, t * .9, h * .15), 'lacq'); b.box((0, t * .5, h * .885), (t * 2.0, t * .2, h * .125), 'gilt')
    for i in range(n):
        u0, u1 = -1 + 2 * i / n, -1 + 2 * (i + 1) / n; x0, x1 = u0 * w * .69, u1 * w * .69
        for a, c, d, m in ((0, t * 1.15, t * .72, 'torii'), (t * 1.15, t * 2.35, t * .98, 'torii'), (t * 2.35, t * 2.85, t * 1.5, 'tiles')): P = [(x, s * d, rise(u) + q) for x, u in ((x0, u0), (x1, u1)) for q in (a, c) for s in (-1, 1)]; A, B, D, E, F_, G, I, J = P; [b.face(b.verts(f), m) for f in ((A, F_, I, D), (B, E, J, G), (A, B, G, F_), (D, I, J, E), (A, D, E, B), (F_, G, J, I))]
    if rope:      # shimenawa: a twisted straw rope that is thickest in the middle, with paper streamers
        P = [V((w * .47 * u, t * 1.3, h * .70 - .75 * (1 - u * u))) for u in [i / 20 for i in range(-20, 21)]]
        for q in range(3):
            K = [p + V((0, math.cos(i * 1.1 + q * TAU / 3), math.sin(i * 1.1 + q * TAU / 3))) * (.05 + .13 * (1 - abs(i - 20) / 20)) for i, p in enumerate(P)]; [b.tube(K[i], K[i + 1], .06 + .10 * (1 - abs(i - 19.5) / 20), 7, 'straw') for i in range(40)]
        for u in (-.62, -.22, .22, .62): p = V((w * .47 * u, t * 1.3 + .16, h * .70 - .75 * (1 - u * u) - .1)); [b.box(p + V((.16 * (k % 2) - .08, 0, -.22 - .30 * k)), (.24, .02, .32), 'paper') for k in range(4)]


def cedar(b, rnd, x, y, z, h):
    """An old cedar: a bare trunk, then ragged drooping boughs, each a cluster of small sprays."""
    b.M = Matrix.Translation((x, y, z)); b.tube((0, 0, -1), (rnd.uniform(-.4, .4), 0, h * .96), h * .022, 9, 'bark', .05); k = 0
    for i in range(int(h * 5.5)):
        t = rnd.random() ** .8; zz = h * (.20 + .80 * t); r = (h * .17 * (1 - t) ** .75 + .25) * rnd.uniform(.55, 1.1); a = rnd.uniform(0, TAU); d = V((math.cos(a), math.sin(a), 0)); tip = V((0, 0, zz)) + d * r - V((0, 0, r * rnd.uniform(.12, .40))); b.tube((0, 0, zz), tip, .05, 4, 'bark', .015)
        for q in range(16):
            c = V((0, 0, zz)).lerp(tip, rnd.uniform(.25, 1.05)) + V([rnd.gauss(0, 1) * r * .13 for _ in range(3)]); l = rnd.uniform(.35, .85); e = (d * rnd.uniform(.3, 1) + V((rnd.gauss(0, .5), rnd.gauss(0, .5), rnd.uniform(-.9, .1)))).normalized() * l; s = e.cross(V((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))).normalized() * l * .26; b.face(b.verts((c - s * .5, c + e * .5 - s, c + e, c + e * .5 + s, c + s * .5)), 'leaf')


def andon(b, col, x, y, z, k, s=1.0):
    """A wooden votive lantern on a post: paper behind a frame under a small roof. It really lights the steps."""
    b.M = Matrix.Translation((x, y, z)) @ Matrix.Scale(s, 4); b.box((0, 0, .10), (.62, .62, .20), 'sstone'); b.box((0, 0, .80), (.16, .16, 1.4), 'torii'); b.box((0, 0, 1.50), (.66, .66, .08), 'lacq'); b.box((0, 0, 1.90), (.50, .50, .72), 'toro')
    for p in (-1, 1):
        for q in (-1, 1): b.box((p * .27, q * .27, 1.90), (.06, .06, .76), 'lacq')
        b.box((p * .262, 0, 1.90), (.02, .5, .035), 'lacq'); b.box((0, p * .262, 1.90), (.5, .02, .035), 'lacq'); b.box((p * .262, 0, 1.90), (.02, .035, .74), 'lacq'); b.box((0, p * .262, 1.90), (.035, .02, .74), 'lacq')
    b.loft([[(p * r, q * r, zz) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for r, zz in ((.56, 2.27), (.54, 2.33), (.28, 2.50), (.06, 2.64))], 'tiles', caps=True)
    l = light(f'Andon_{k}', col, 'POINT', (x - .75 * (1 if x > 0 else -1), y + .55, z + 1.75 * s), None, 1500, (1, .56, .24), .25); l.visible_camera = l.visible_glossy = False


def shrine(col):
    """Behind the Oboro gate: worn stone flights between cedars, two torii, and a hall under a heavy tiled roof."""
    b = C.CB(); rnd = random.Random(8); W = 11.0; y, z = -326.0, 0.0; b.M = Matrix(); b.bx(-60, 60, y - .2, -300, -.4, .02, 'sstone'); marks = []; walk = []
    for flight in range(3):
        marks.append((y, z))
        for i in range(9):
            z += .165 * 1.7; b.M = Matrix(); b.bx(-W, W, y - 1.0, y, z - .9, z, 'sstone'); b.bx(-W, W, y - .02, y + .045, z - .075, z + .004, 'sstone'); walk.append((y - .4, z)); y -= .85      # each step is as high as two, so it still reads at 330 m
        b.bx(-W, W, y - 4.4, y + .3, z - 1.2, z, 'sstone'); y -= 4.2
    top, Z = y, z; y0 = -326.0
    for s in (-1, 1):      # side walls, handrails, slopes with moss
        for (ya, za), (yb, zb) in zip(marks, marks[1:] + [(top, Z)]):
            b.M = Matrix(); ye = ya - 9 * .85; x0, x1 = sorted((s * W, s * (W + .8))); A = [(x0, ya + .3, za - 1), (x1, ya + .3, za - 1), (x1, ye, zb - 1), (x0, ye, zb - 1)]; T = [(x0, ya + .3, za + .55), (x1, ya + .3, za + .55), (x1, ye, zb + .55), (x0, ye, zb + .55)]; b.loft([A, T], 'sstone', caps=True); b.bx(x0, x1, yb - .1, ye + .1, zb - 1, zb + .55, 'sstone')
            for x in (s * 2.4,): b.tube((x, ya, za + .95), (x, ye, zb + .95), .035, 8, 'pipew'); b.tube((x, ye, zb + .95), (x, ye - .5, zb + .95), .035, 8, 'pipew'); [b.tube((x, ya + (ye - ya) * q, za + (zb - za) * q - .1), (x, ya + (ye - ya) * q, za + (zb - za) * q + .95), .028, 6, 'pipew') for q in (0, .33, .66, 1)]
        b.M = Matrix(); x0, x1 = sorted((s * (W + .8), s * 40)); b.loft([[(x0, y0, -1), (x1, y0, -1), (x1, top, Z - 1), (x0, top, Z - 1)], [(x0, y0, .5), (x1, y0, 2.5), (x1, top, Z + 2.5), (x0, top, Z + .5)]], 'leaf', caps=True)
        for x, yy, h in ((13.2, -333, 13), (14.8, -341, 17), (13.0, -350, 15), (15.2, -357, 21), (13.4, -366, 19), (17.5, -350, 20), (17.8, -372, 24), (15.0, -377, 23)): cedar(b, rnd, s * (x + rnd.uniform(-.5, .5)), yy + rnd.uniform(-1.5, 1.5), Z * (y0 - yy) / (y0 - top), h * rnd.uniform(.92, 1.1))
    k = 0
    for ya, za in marks:
        for s in (-1, 1):
            for i in (0, 5): andon(b, col, s * (W - .9), ya - i * .85 - .45, za + .2805 * (i + 1), k, 1.05); k += 1
    torii(b, marks[0][0] + 1.6, 0, 11.6, 6.9, True); torii(b, marks[2][0] + 2.1, marks[2][1], 8.6, 5.4)
    # the hall
    Y = top - 11.0; F = Matrix.Translation((0, Y, Z)); b.M = F; b.bx(-40, 40, -14, 11.5, -3, 0, 'sstone'); b.bx(-11.0, 11.0, -6, 6.4, 0, .9, 'sstone'); [b.bx(-2.8, 2.8, 6.4 + .4 * i, 6.8 + .4 * i, 0, .9 - .22 * (i + 1), 'sstone') for i in range(3)]; b.bx(-9.6, 9.6, -5, 3.4, .9, 6.0, 'wood')
    X = [-9.6, -6.4, -3.2, 3.2, 6.4, 9.6]
    for x in X: b.tube((x, 5.6, .9), (x, 5.6, 5.4), .21, 14, 'torii'); b.tube((x, 5.6, .9), (x, 5.6, 1.2), .25, 14, 'gilt'); b.box((x, 5.6, 5.5), (.95, .7, .22), 'torii'); b.box((x, 5.6, 5.74), (1.5, .8, .2), 'torii')
    b.bx(-10.2, 10.2, 5.45, 5.75, 4.75, 5.05, 'torii'); b.bx(-10.6, 10.6, 5.35, 5.85, 5.84, 6.1, 'torii')
    for x0, x1 in zip(X, X[1:]):
        if x1 - x0 > 4: b.bx(x0 + .3, x1 - .3, 3.42, 3.5, .9, 4.6, 'inner'); [b.bx(x - .9, x + .9, 3.7, 3.76, 3.1, 4.6, 'purple') for x in (-1.9, 0, 1.9)]; b.tube((0, 5.0, 1.8), (0, 5.0, 4.6), .07, 8, 'straw'); b.box((0, 5.7, 1.35), (2.2, .8, .8), 'wood'); continue
        for j in range(2):      # sliding doors of paper in a fine lattice, some rooms darker than others
            a = x0 + .25 + j * (x1 - x0 - .5) / 2; c = a + (x1 - x0 - .5) / 2 - .06; b.bx(a, c, 3.42, 3.46, 1.7, 4.5, 'shoji'); b.bx(a, c, 3.42, 3.5, .9, 1.7, 'wood')
            for q in range(5): u = a + (c - a) * q / 4; b.bx(u - .03, u + .03, 3.46, 3.52, 1.7, 4.5, 'lacq')
            for q in range(7): u = 1.7 + 2.8 * q / 6; b.bx(a, c, 3.46, 3.52, u - .025, u + .025, 'lacq')
        b.bx(x0 + .1, x1 - .1, 5.56, 5.64, 1.65, 1.75, 'torii'); [b.bx(u - .04, u + .04, 5.57, 5.63, .9, 1.7, 'torii') for u in np.linspace(x0 + .4, x1 - .4, 6)]
    N = 40      # a heavy hipped roof with a hollow slope and lifted corners, tiles in ribs, rafters below
    ring = lambda a, d, z, lift: [(sx * a * (1 - 2 * j / N) if e % 2 == 0 else sx * a, sy * d if e % 2 == 0 else sy * d * (1 - 2 * j / N), z + lift * abs(1 - 2 * j / N) ** 3.2) for e, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))) for j in range(N)]; prof = lambda t: (13.2 - 5.6 * t ** .82, 9.0 - 8.5 * t ** .82, 6.1 + 6.4 * t ** 1.75, 1.15 * (1 - t) ** 2)
    b.loft([ring(12.9, 8.7, 5.86, 1.1)] + [ring(*prof(i / 12)) for i in range(13)], 'tiles', caps=True)
    for x in np.arange(-12.9, 13.0, .52):      # ribs down the front slope, following the curve
        P = []
        for i in range(9): a, d, zz, lift = prof(i / 8); (P.append((x, d + .03, zz + lift * abs(x / a) ** 3.2 + .05)) if abs(x) < a else None)
        [b.tube(p, q, .085, 5, 'tiles') for p, q in zip(P, P[1:])]
    for x in np.arange(-12.4, 12.5, .62): b.bx(x - .07, x + .07, 3.4, 8.75, 5.95 + 1.1 * abs(x / 12.9) ** 3.2 - .20, 5.95 + 1.1 * abs(x / 12.9) ** 3.2 - .04, 'torii')
    b.bx(-7.9, 7.9, -.42, .42, 12.3, 13.1, 'tiles'); b.bx(-8.1, 8.1, -.5, .5, 13.1, 13.25, 'tiles'); [b.box((s * 7.95, 0, 12.95), (.35, 1.1, 1.5), 'gilt') for s in (-1, 1)]
    for s in (-1, 1): [b.tube((s * 5.2 + .9 * e, .0, 13.0), (s * 5.2 - .9 * e, .0, 15.1), .10, 6, 'gilt') for e in (-1, 1)]; andon(b, col, s * 5.0, Y + 9.5, Z, 90 + s, 1.5)
    for s in (-1, 1): b.M = F; b.tube((s * 4.8, 6.0, 4.75), (s * 4.8, 6.0, 4.6), .02, 5, 'lacq'); b.loft([[(s * 4.8 + r * math.cos(TAU * j / 14), 6.0 + r * math.sin(TAU * j / 14), zz) for j in range(14)] for r, zz in ((.16, 3.55), (.32, 3.7), (.40, 4.05), (.32, 4.45), (.16, 4.6))], 'toro', caps=True)
    b.M = Matrix(); C.m_halo('halo_shrine', (1, .46, .20), 1.15); C.halo(b, (0, Y - 18, Z + 7), (1, 0, 0), (0, 0, 1), 34, 'halo_shrine'); b.build('Shrine', col, 40)
    for n, p, q, e, w, h, c in (('eaves', (0, Y + 7.6, Z + 1.3), (0, Y + 4.2, Z + 7), 6500, 19, .5, (1, .55, .22)), ('inside', (0, Y + 5.2, Z + 5.2), (0, Y + 8, Z), 3200, 17, .6, (1, .58, .26)), ('up1', (-4.6, y0 + 4.2, .3), (-5.8, y0 + 1.6, 7), 1900, .5, .5, (1, .62, .34)), ('up2', (4.6, y0 + 4.2, .3), (5.8, y0 + 1.6, 7), 1900, .5, .5, (1, .62, .34)), ('up3', (0, marks[2][0] + 5, marks[2][1] + .3), (0, marks[2][0] + 2, marks[2][1] + 7), 2400, 5, .4, (1, .58, .28)), ('roof', (-22, Y + 26, Z + 26), (0, Y, Z + 8), 42000, 7, 7, (.52, .62, 1))):
        l = light(f'Shrine_{n}', col, 'AREA', p, q, e, c, w, h); l.visible_camera = l.visible_glossy = False
    for n, x, i, a in (('tall', 3.9, 3, 4), ('waiter', 4.7, 3, -8), ('elder', -5.2, 7, 176), ('trench', -3.4, 12, 6), ('student', 6.0, 15, 184), ('office', -.6, 20, -3), ('talk', 5.4, 24, 172)): place(col, n, x, walk[i][0], a, walk[i][1])


def street(col):
    """Replace the film's mannequins, then dress the street."""
    rnd = random.Random(31)
    for o in [o for o in bpy.data.objects if o.name.startswith('p_man')]: bpy.data.objects.remove(o)
    for n, x, y, a in ROAD: place(col, n, x, y, a, 0)
    for n, x, y, a in WALK: place(col, n, x, y, a)
    N = [n for n in PEOPLE if n not in ('hood', 'kid') and not n.startswith('in_')]; last = []; y = -76.0      # further down: loose knots at uneven distances
    while y > -290:
        sg = rnd.choice((-1, 1)); k = rnd.choice((1, 1, 1, 2, 2, 3)); x = sg * rnd.uniform(12.6, 14.6); a = rnd.choice((0, 180, 180, 0, 90, -90))
        for i in range(k): last = [rnd.choice([n for n in N if n not in last])] + last[:5]; place(col, last[0], x + sg * .75 * i * rnd.uniform(.8, 1.2) * (1 if abs(x) < 13.6 else -1), y + rnd.uniform(-.5, .5), a + rnd.uniform(-22, 22), s=rnd.uniform(.95, 1.05))
        y -= rnd.expovariate(1 / 4.2) + .8
    b = C.CB(); [rail(b, *r) for r in ((1, -31.5, -22.0), (1, -60.0, -46.0), (1, -92.0, -71.0), (-1, -30.0, -21.0), (-1, -62.0, -47.0), (-1, -96.0, -74.0))]; signal(b, -11.95, -18.6, 90); signal(b, 11.95, -18.6, -90); signal(b, -11.95, -12.4, 90)
    vend = [(-1, 16.7, -24.9, 'vend0'), (-1, 16.7, -26.05, 'vend1')]
    for sg, x, y, k in vend: C.prop(k, col, Matrix.Translation((sg * x, y, .15)) @ Matrix.Rotation(-sg * math.pi / 2, 4, 'Z'))
    for sg, x, y in ((-1, 16.7, -27.15),): bins(b, Matrix.Translation((sg * x, y, .15)) @ Matrix.Rotation(-sg * math.pi / 2, 4, 'Z'))
    b.build('Street_furniture', col, 40); me = bicycle()
    for x, y, a, lean in ((12.2, -28.2, 82, .10), (12.25, -29.0, 97, .12), (12.2, -56.4, 88, .10), (-12.2, -24.2, -84, -.10), (-12.25, -50.0, -95, -.11), (-12.2, -50.7, -88, -.10), (-12.3, -51.6, -101, -.12)): o = bpy.data.objects.new('Bicycle', me); col.objects.link(o); o.matrix_world = Matrix.Translation((x, y, .15)) @ Matrix.Rotation(math.radians(a), 4, 'Z') @ Matrix.Rotation(lean, 4, 'X')
    cars(col); shrine(col)

