"""What stands about on the pavement and hangs on the walls: real machines instead of boxes, scanned objects, and the wiring, meters and stickers every shop front collects.
pwsh scene/run.ps1 scene/dress.py IN.blend OUT.blend      (then skins.py)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import random, life, forms, rooms.vending as V, glob
MODEL = {}
def model(n, *parts, tint=None):
    """A scanned object as one mesh, foot at z = 0, middle at x = y = 0."""
    key = (n, parts)
    if key in MODEL: return MODEL[key]
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/.work/scans/models/{n}/{n}.gltf'); new = [o for o in bpy.data.objects if o not in old]; M = [o for o in new if o.type == 'MESH' and (not parts or o.name.split('.')[0] in parts)]
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in M]; bpy.context.view_layer.objects.active = M[0]
    if len(M) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; me = o.data; me.transform(o.matrix_world); c = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', c); c = c.reshape(-1, 3); lo, hi = c.min(0), c.max(0); me.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))); me.name = f'scan_{n}'; me.use_fake_user = True
    [bpy.data.objects.remove(q) for q in bpy.data.objects[:] if q not in old]; MODEL[key] = me; me['size'] = [float(v) for v in hi - lo]; return me
def put(me, M, col, group='city', name=None): o = bpy.data.objects.new(name or me.name, me); col.objects.link(o); o.matrix_world = M; o.lightgroup = group; return o
def joined(objs, name):
    """One mesh out of several, their bevels made real."""
    dg = bpy.context.evaluated_depsgraph_get(); L = []
    for o in objs: me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); q = bpy.data.objects.new('j', me); bpy.context.scene.collection.objects.link(q); q.matrix_world = o.matrix_world.copy(); L.append(q)
    bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in L]; bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.join(); q = bpy.context.view_layer.objects.active; me = q.data; me.transform(q.matrix_world); bpy.data.objects.remove(q); me.name = name; me.use_fake_user = True; return me
def machines():
    """The drinks machine from the station platform, in white and in red, with its own light inside."""
    V.own(); k = Kit('vend_tmp'); V.vending(k, Matrix()); L = [o for o in k.col.objects if o.type == 'MESH']; lamps = [(o.data, o.matrix_world.copy()) for o in k.col.objects if o.type == 'LIGHT']; white = joined(L, 'vend_white'); red = white.copy(); red.name = 'vend_red'; paint('vred', (.46, .022, .016), .28, (.24, .23, .22), coat=.45, dirt=.4, grain=.05)
    for i, m in enumerate(red.materials):
        if m and m.name.split('.')[0] == 'vbody': red.materials[i] = C.MT['vred']
    [bpy.data.objects.remove(o) for o in list(k.col.objects)]; bpy.data.collections.remove(k.col); n = 0
    for o in list(bpy.data.objects):
        if not o.name.startswith('p_vend'): continue
        o.data = red if o.name.startswith('p_vend1') else white; o.matrix_world = o.matrix_world @ Matrix.Translation((0, -.77, 0)); n += 1
        if -86 < o.matrix_world.translation.y < 3:
            for d, m in lamps: q = bpy.data.objects.new('Lamp', d); o.users_collection[0].objects.link(q); q.matrix_world = o.matrix_world @ m; q.lightgroup = 'city'; q.visible_camera = q.visible_transmission = q.visible_glossy = False
    print('machines', n)
def scooter(c='metalr', box=True):
    """A post and delivery scooter of the Cub kind, 1.85 m, pointing to +X, on its side stand."""
    b = C.CB(); b.fine = True; b.cur_seed = .4; T = lambda p, q, r=.012, m='pipew', n=12: b.tube(p, q, r, n, m); R, r0 = .285, .036; rear, front = V3(-.60, 0, .285), V3(.62, 0, .285)
    for w in (rear, front):
        P = [[w + V3((R - r0 + r0 * math.cos(t)) * math.cos(a), r0 * .92 * math.sin(t), (R - r0 + r0 * math.cos(t)) * math.sin(a)) for t in (math.tau * j / 14 for j in range(14))] for a in (math.tau * i / 48 for i in range(49))]; b.loft(P, 'tyre', True, False)
        P = [[w + V3(q * math.cos(a), y, q * math.sin(a)) for q, y in ((R - .060, -.024), (R - .052, -.020), (R - .056, 0), (R - .052, .020), (R - .060, .024))] for a in (math.tau * i / 48 for i in range(49))]; b.loft(P, 'bikes', False, False)
        for i in range(32): a = math.tau * i / 32; s = 1 if i % 2 else -1; e = a + (.24 if i % 4 < 2 else -.24); T(w + V3(.040 * math.cos(e), s * .030, .040 * math.sin(e)), w + V3((R - .058) * math.cos(a), 0, (R - .058) * math.sin(a)), .0016, 'bikes', 5)
        lathe(b, Matrix.Translation(w) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, -.055), (.018, -.055), (.018, -.045), (.055, -.040), (.060, -.020), (.048, .0), (.060, .020), (.055, .040), (.018, .045), (.018, .055), (0, .055)], 'bikes', 30)
    def fender(w, a0, a1, rr, wd): b.loft([[w + V3((rr + dz) * math.cos(a), y, (rr + dz) * math.sin(a)) for y, dz in ((-wd, -.050), (-wd * .96, -.018), (-wd * .6, 0), (0, .008), (wd * .6, 0), (wd * .96, -.018), (wd, -.050))] for a in np.linspace(math.radians(a0), math.radians(a1), 22)], c, False, False)
    fender(front, 12, 172, .325, .058); fender(rear, 38, 205, .325, .070)
    for y in (-.062, .062): T(front + V3(0, y, 0), V3(.43, y * .9, .80), .017, c); T(front + V3(-.02, y, .10), front + V3(-.09, y, .34), .020, 'bikes')
    T(V3(.45, 0, .72), V3(.385, 0, .98), .026, c); lathe(b, Matrix.Translation((.465, 0, .90)) @ Matrix.Rotation(math.radians(96), 4, 'Y'), [(0, -.09), (.045, -.085), (.078, -.04), (.086, .01), (.088, .018), (.080, .020)], c, 36); lathe(b, Matrix.Translation((.465, 0, .90)) @ Matrix.Rotation(math.radians(96), 4, 'Y'), [(0, .036), (.045, .031), (.079, .017)], 'chrome2', 36)
    for s in (-1, 1): b.wire([V3(.385, 0, .985), V3(.38, s * .13, 1.02), V3(.33, s * .27, 1.03), V3(.25, s * .345, 1.00)], .012, 10, 'bikes'); T(V3(.32, s * .285, 1.026), V3(.235, s * .36, .994), .018, 'u_grip', 16); T(V3(.335, s * .25, 1.03), V3(.345, s * .29, 1.20), .005, 'bikes', 8); lathe(b, Matrix.Translation((.350, s * .295, 1.235)) @ Matrix.Rotation(math.radians(90), 4, 'Y'), [(0, -.012), (.048, -.010), (.054, .0), (.050, .004)], 'bikes', 26); T(V3(.36, s * .30, 1.012), V3(.36, s * .20, 1.03), .0055, 'bikes', 8); lathe(b, Matrix.Translation((.415, s * .15, .945)) @ Matrix.Rotation(math.radians(90), 4, 'Y'), [(0, -.05), (.020, -.045), (.030, 0), (.022, .018), (0, .024)], 'metaly', 22)
    # leg shield: a curved white moulding with a rolled rim, then the pressed-steel body
    SH = ((.395, .12, .84), (.370, .20, .76), (.335, .245, .62), (.300, .245, .46), (.255, .215, .34), (.18, .17, .285)); at = lambda t, x, w, z, d=0.0: V3(x + d + .10 * abs(t) ** 2.2, w * t, z); u = np.linspace(-1, 1, 15); b.loft([[at(t, *q, -.004) for t in u] + [at(t, *q, .014) for t in u[::-1]] for q in SH], 'pipew', True, True)
    sweep(b, [at(t, *SH[0], .005) for t in u[2:-2]] + [at(1, *q, .005) for q in SH] + [at(t, *SH[-1], .005) for t in u[::-1][2:-2]] + [at(-1, *q, .005) for q in SH[::-1]] + [at(u[2], *SH[0], .005)], .0125, 'pipew', 10, 2, False)
    ring = lambda x, z, w, h, n=20: [V3(x, w * math.copysign(abs(math.cos(t)) ** .7, math.cos(t)), z + h * math.copysign(abs(math.sin(t)) ** .7, math.sin(t))) for t in (math.tau * j / n for j in range(n))]
    b.loft([ring(*q) for q in ((.40, .70, .035, .05), (.30, .60, .048, .055), (.15, .50, .055, .062), (.0, .50, .072, .085), (-.12, .575, .100, .110), (-.30, .60, .115, .120), (-.50, .61, .105, .100), (-.68, .60, .072, .062), (-.76, .60, .03, .03))], c, True, True)
    b.loft([ring(*q) for q in ((.02, .660, .055, .022), (-.05, .705, .105, .045), (-.20, .725, .125, .052), (-.38, .730, .120, .050), (-.52, .735, .100, .038), (-.57, .735, .06, .02))], 'u_grip', True, True)
    b.loft([[V3(x, y, z) for x, z in ((.22 + d, .24), (.05 + d, .20), (-.10, .20), (-.14, .33), (-.02, .42), (.16 + d, .40), (.27 + d, .33))] for y, d in ((-.075, -.02), (-.062, 0), (.062, 0), (.075, -.02))], 'alu', True, True); [lathe(b, Matrix.Translation((.02, s * .07, .285)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'X'), [(0, .032), (.052, .030), (.064, .020), (.068, 0)], 'alu', 30) for s in (-1, 1)]; [b.box((.215 - .012 * i, 0, .30), (.004, .15 - .01 * (i % 2), .14), 'alu') for i in range(7)]
    b.wire([V3(.14, -.075, .24), V3(.02, -.10, .19), V3(-.20, -.115, .19), V3(-.42, -.118, .215)], .015, 12, 'bikes'); b.tube(V3(-.36, -.120, .212), V3(-.86, -.128, .285), .036, 20, 'bikes'); b.tube(V3(-.861, -.128, .2852), V3(-.863, -.128, .2854), .022, 14, 'black'); [T(V3(-.42, y, .60), rear + V3(0, y, .02), .021, 'bikes') for y in (-.095, .095)]; [T(V3(-.415, y, .535), rear + V3(.03, y, .08), .028, 'pipew') for y in (-.095, .095)]; b.box((-.30, .092, .29), (.60, .022, .085), c)
    T(V3(-.02, .11, .19), V3(.13, .30, .012), .010, 'bikes'); b.box((.135, .305, .010), (.07, .035, .008), 'bikes'); [T(V3(.02, s * .07, .215), V3(.02, s * .21, .215), .008, 'bikes') or T(V3(.02, s * .125, .215), V3(.02, s * .215, .215), .016, 'u_grip') for s in (-1, 1)]
    [T(V3(-.42, s * .10, .775), V3(-.92, s * .10, .775), .008, 'bikes') or T(V3(-.86, s * .10, .775), V3(-.72, s * .075, .63), .007, 'bikes') for s in (-1, 1)]; [T(V3(x, -.10, .775), V3(x, .10, .775), .006, 'bikes') for x in (-.48, -.62, -.76, -.90)]
    b.box((-.905, 0, .60), (.03, .11, .055), 'TrfTail'); b.box((-.935, 0, .475), (.004, .20, .115), 'pipew'); C.text(b, 'お 417', (-.9385, 0, .475), (0, -1, 0), (0, 0, 1), .060, 'lf_rib' if 'lf_rib' in C.MT else 'metald', bold=.012); b.box((-.905, 0, .50), (.05, .025, .10), 'metald')
    if box: b.cham(-.96, -.50, -.21, .21, .785, 1.13, c, .022); b.cham(-.968, -.492, -.218, .218, 1.13, 1.165, c, .012); b.box((-.488, 0, 1.10), (.012, .05, .05), 'bikes'); [b.box((x, s * .2115, .90), (.02, .004, .10), 'bikes') for x in (-.86, -.60) for s in (-1, 1)]; C.text(b, '〒', (-.973, 0, .965), (0, -1, 0), (0, 0, 1), .20, 'pipew', bold=.02); [C.text(b, '朧郵便', (-.73, s * .2125, .96), (-s, 0, 0), (0, 0, 1), .105, 'pipew', bold=.014) for s in (-1, 1)]
    return b.mesh('scoot_near', 38)
V3 = lambda x, y, z: Vector((x, y, z))
def heap(col, M, seed, group='city'):
    """What a shop puts out at the back door: bread crates, boxes that got wet, a bag."""
    r = random.Random(seed); cr, bx, bag = model('plastic_crate_02'), model('cardboard_box_01'), model('trashbag'); q = lambda x, y, z, a, s=1.0: M @ T(x, y, z, a) @ Matrix.Scale(s, 4)
    x = r.uniform(-.42, -.30); [put(cr, q(x + r.uniform(-.015, .015), -.26, .20 * i, r.uniform(-4, 4)), col, group) for i in range(r.choice((3, 4, 5)))]; put(bx, q(.22, -.28, 0, 90 + r.uniform(-8, 8), 1.05), col, group); put(bx, q(.24, -.27, .355, r.uniform(60, 120), .82), col, group); put(bag, q(.72, -.30, 0, r.uniform(0, 360), 1.0), col, group)
    if r.random() < .6: put(bag, q(.60, -.58, 0, r.uniform(0, 360), .82), col, group)
def tidy():
    n = 0; sc = {c: scooter(c, bx) for c, bx in (('metalr', True), ('metalg', False), ('metaly', True))}; ac = model('exterior_aircon_unit', 'exterior_aircon_unit')
    b = C.CB(); b.wire([(.36, -.1, -.2), (.44, -.03, -.30), (.44, -.03, -.62), (.44, .05, -.68)], .018, 10, 'pipew'); b.wire([(.33, -.1, -.24), (.40, -.03, -.34), (.40, -.03, -.60), (.40, .05, -.66)], .010, 8, 'metald'); pipe = b.mesh('ac_pipe', 40)
    for i, o in enumerate(list(bpy.data.objects)):
        p = o.matrix_world.translation; near = -90 < p.y < 6 and abs(p.x) < 19
        if o.name.startswith('p_ac') and near: M = o.matrix_world.copy(); col = o.users_collection[0]; put(ac, M @ T(0, -.19, -.36), col, 'city', 'ac_near'); put(pipe, M, col, 'city', 'ac_pipe'); bpy.data.objects.remove(o); n += 1
        elif o.name.startswith('p_scoot'): o.data = sc['metalr' if -70 < p.y < -60 else 'metalg' if p.x > 0 else 'metaly' if p.y < -70 else 'metalr']
        elif o.name.startswith('p_crates') and -90 < p.y < 6 and abs(p.x) < 22: M = o.matrix_world.copy(); abs(p.y + 41.5) > .5 and heap(o.users_collection[0], M, i); bpy.data.objects.remove(o); n += 1
    print('objects', n)
def wall_things():
    """Meters, pipes, lamps, stickers on the piers beside the doors. Positions are the room's own (fronts.py)."""
    import fronts as F
    b0 = model('power_box_01'); lampm = model('industrial_wall_lamp'); bx = model('cardboard_box_01'); bin_ = model('metal_trash_can', 'metal_trash_can', 'metal_trash_can_handle_left', 'metal_trash_can_handle_right'); bucket = model('wooden_bucket_02'); plastic('stk_w', (.62, .61, .56), .45, dirt=.5); plastic('stk_r', (.50, .035, .02), .45, dirt=.5); plastic('stk_y', (.62, .42, .03), .45, dirt=.5); plastic('stk_k', (.02, .02, .022), .5); plastic('pipeg', (.36, .37, .36), .5, dirt=.6); plastic('meterc', (.42, .42, .40), .35, coat=.3, dirt=.5)
    def pipe(k, P, r=.013, m='pipeg'):
        b = k.b; b.M = Matrix(); b.wire([Vector(p) for p in P], r, 14, m)
        for a, c in zip(P, P[1:]):
            a, c = Vector(a), Vector(c); d = c - a; L = d.length
            for i in range(1, max(2, int(L / .7) + 1)):
                q = a + d * (i / max(2, int(L / .7) + 1)); up = abs(d.z) > abs(d.x); s = (r * 2.6, .006, .016) if up else (.016, .006, r * 2.6); b.box((q.x, q.y + r * .3, q.z), (s[0] * 2, r * 1.7, s[2] * (1 if up else 2)), 'bikes')
    def meter(k, x, y, z):      # an electricity meter: glass drum on a plate, its dial, two pipes
        b = k.b; b.M = Matrix(); b.bx(x - .085, x + .085, y - .012, y, z - .14, z + .13, 'metald'); M = T(x, y - .012, z + .02) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, M, [(.074, 0), (.074, .035), (.068, .040), (.066, .085), (.050, .100), (0, .104)], 'meterc', 40); b.bx(x - .06, x + .06, y - .05, y, z - .135, z - .055, 'meterc'); b.M = T(x, y - .1175, z + .02); b.bx(-.036, .036, 0, .002, -.002, .026, 'stk_w'); C.text(b, '40417', (0, -.001, .012), (1, 0, 0), (0, 0, 1), .019, 'stk_k', bold=.01); b.M = Matrix()
    def sticker(k, x, y, z, w, h, s, c='stk_w', ink='stk_k', a=0, size=None):
        b = k.b; b.M = T(x, y - .0012, z) @ Matrix.Rotation(math.radians(a), 4, 'Y'); b.bx(-w / 2, w / 2, 0, .001, -h / 2, h / 2, c); up = h > w * 1.3; n = size or (min(w * .72, h * .86 / len(s)) if up else min(h * .62, w * .86 / C.text_w(s, .01))); C.text(b, s, (0, -.0006, 0), (1, 0, 0), (0, 0, 1), n, ink, up, .014); b.M = Matrix()
    def feed(k, y, z, x0, x1, taps, seed=0):      # what feeds the lamps over a sign: two or three cables along the wall, clipped where somebody could reach, hanging a little in between
        r = random.Random(seed); X = [x0]
        while X[-1] < x1 - .5: X.append(min(x1, X[-1] + r.uniform(.45, .95)))
        for i, (q, m) in enumerate(((.0085, 'rubber2'), (.0065, 'greyp'), (.0050, 'rubber2'))[:2 + seed % 2]):
            P = [];
            for a, c in zip(X, X[1:]): s = r.uniform(.006, .045); P += [(a, y - q, z + .022 * i), ((a + c) / 2, y - q - r.uniform(0, .006), z + .022 * i - s)]
            k.b.M = Matrix(); sweep(k.b, P + [(X[-1], y - q, z + .022 * i)], q, m, 8, 6)
        k.b.M = Matrix(); [k.b.bx(a - .010, a + .010, y - .020, y, z - .014, z + .058, 'bikes') for a in X]
        for x in taps: k.b.cham(x + .07, x + .15, y - .045, y, z - .035, z + .055, 'meterc', .006); sweep(k.b, [(x + .11, y - .022, z - .035), (x + .10, y - .024, z - .070), (x + .03, y + .040, z - .085), (x, f - .022, 3.965)], .0055, 'rubber2', 8, 7)
    for n in F.FRONT:
        col = bpy.data.collections.get(n)
        if not col: continue
        k = Kit.__new__(Kit); k.room = n; k.col = collection(n + '_things'); k.new(); f = F.LOT[n][3]; x0, x1 = F.span(n); y = f - .004; L, R_ = x0 + .12, x1 - .12; obj = []
        if n == 'post': pipe(k, [(R_, y, 0), (R_, y, 3.1)], .022); sticker(k, L, y, 1.42, .075, .24, '貼紙禁止', 'stk_w', 'stk_r'); obj += [(bucket, T(x0 + .55, f - .42, 0, 20) @ Matrix.Scale(.62, 4))]
        if n == 'station': pipe(k, [(L, y, 0), (L, y, 2.35), (L + .16, y, 2.45), (L + .16, y, 2.86)]); sticker(k, R_ - .02, y, 1.50, .17, .12, '禁煙', 'stk_w', 'stk_r'); sticker(k, R_ - .02, y, 1.34, .17, .10, '足元注意', 'stk_y', 'stk_k'); sticker(k, L + .10, y, 1.55, .10, .30, '貼紙禁止', 'stk_w', 'stk_r')
        if n == 'workshop': meter(k, L + .02, y, 1.72); pipe(k, [(L + .02, y, 1.58), (L + .02, y, 0)]); pipe(k, [(L + .02, y, 1.85), (L + .02, y, 3.0)]); pipe(k, [(R_ + .04, y, 0), (R_ + .04, y, 3.0)], .020); sticker(k, R_ - .05, y, 1.45, .085, .28, '高圧注意', 'stk_y', 'stk_k', 2); sticker(k, R_ - .05, y, 1.14, .11, .08, '修理', 'stk_r', 'stk_w', -4); obj += [(bx, T(x1 - .62, f - .36, 0, 88) @ Matrix.Scale(1.10, 4)), (bx, T(x1 - .60, f - .35, .372, 101) @ Matrix.Scale(.84, 4))]
        if n == 'school': meter(k, x1 - .12, y, 1.70); pipe(k, [(x1 - .12, y, 1.56), (x1 - .12, y, 0)]); pipe(k, [(x1 - .12, y, 1.83), (x1 - .12, y, 4.0)]); sticker(k, x1 - .12, y, 1.38, .10, .30, '貼紙禁止', 'stk_w', 'stk_r', -1)
        if n == 'jobs': pipe(k, [(L, y, 0), (L, y, 3.0)], .020); meter(k, R_, y, 1.75); pipe(k, [(R_, y, 1.61), (R_, y, 0)]); pipe(k, [(R_, y, 1.88), (R_, y, 3.0)]); sticker(k, L + .02, y, 1.20, .10, .30, '求人相談', 'stk_w', 'stk_r', 1.5); obj += [(bin_, T(x0 + .42, f - .42, 0, 10) @ Matrix.Scale(.82, 4))]
        if k.b.v: k.done('things', .0012, 40)
        if n != 'station':      # along the top of the front, over the name, to the lamps
            z, taps = dict(post=(4.075, (-1.0, 1.0)), workshop=(4.075, (-1.5, 1.7)), school=(4.075, (2.5, 4.6)), jobs=(4.075, (-1.6, 0, 1.6)), raytracing=(4.075, (-1.25, .45, 1.6)), onebrc=(4.085, (-1.5, 0, 1.5)))[n]; feed(k, f - .102, z, x0 + .10 if n != 'school' else 1.2, x1 - .12, taps, len(n)); k.b.M = Matrix(); e = {'post': R_, 'workshop': L + .02, 'school': x1 - .12, 'jobs': R_, 'raytracing': L - .02, 'onebrc': R_ + .02}[n]
            if n != 'school': sweep(k.b, [(e + .035, f - .112, z), (e + .036, f - .112, z - .045), (e + .037, y - .009, z - .12), (e + .036, y - .009, z - .35), (e + .034, y - .008, 3.2), (e + .036, y - .008, 2.62), (e + .010, y - .012, 2.45)], .0065, 'rubber2', 8, 7); k.b.bx(e - .035, e + .045, y - .040, y, 2.36, 2.46, 'meterc')
            k.done('cables', smooth=50)
        else:
            k.b.M = Matrix(); sweep(k.b, [(L + .20, y - .008, 2.90), (L + .22, y - .010, 2.955), (L + .8, y - .012, 2.945), (L + 1.7, y - .012, 2.965), (L + 2.6, y - .012, 2.940), (R_ - .1, y - .010, 2.96)], .0075, 'rubber2', 8, 8); [k.b.bx(x - .010, x + .010, y - .022, y, 2.935, 2.985, 'bikes') for x in (L + .5, L + 1.4, L + 2.3, L + 3.4, L + 4.4)]; k.done('cables', smooth=50)
        [put(m, M, k.col, n) for m, M in obj]; W = F.matrix(n)
        for o in list(k.col.objects): o.matrix_world = W @ o.matrix_world; o.lightgroup = n; k.col.objects.unlink(o); col.objects.link(o)
        bpy.data.collections.remove(k.col)
def arcade_things():
    """The arcade's bare ceiling and the walls over the machines: beams that carry the lamps, the pipe that feeds them, a fan standing still for the winter, old posters in frames."""
    col = bpy.data.collections.get('arcade')
    if not col: return
    k = Kit.__new__(Kit); k.room = 'arcade'; k.col = collection('arcade_things'); k.new(); r = random.Random(9); W = 3.87; W_ = Matrix.Translation((-21.9, -38.1, .15)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'); b = k.b; Y = [-4.9 + .8 * i for i in range(10)]
    for y in Y: b.cur_seed = r.random(); b.bx(-W, W, y - .045, y + .045, 2.665, 2.752, 'panelw')
    for s in (-1, 1): b.cur_seed = r.random(); b.bx(*sorted((s * W, s * (W - .05))), -5.2, 3.05, 2.66, 2.752, 'panelw'); b.bx(*sorted((s * W, s * (W - .030))), -5.2, 3.05, 2.085, 2.125, 'panelw')
    k.done('beams', .005); b = k.b; b.M = Matrix()
    for x in (-1.75, 1.75):
        b.wire([(x + .07, -5.1, 2.650), (x + .07, 2.6, 2.650)], .009, 10, 'iron'); [b.bx(x + .055, x + .085, y - .008, y + .008, 2.640, 2.668, 'steel') for y in Y]
        for y in (-4.1, -2.5, -.9): lathe(b, T(x, y, 2.665), [(0, -.040), (.018, -.039), (.040, -.014), (.045, 0)], 'bake', 26); b.bx(x + .040, x + .100, y - .030, y + .030, 2.630, 2.667, 'bake')
    b.wire([(1.82, -5.1, 2.650), (3.80, -5.1, 2.650), (3.845, -5.1, 2.60), (3.845, -5.1, 2.13)], .009, 10, 'iron'); k.done('feeds', smooth=50); b = k.b
    for x, y, z in [(s * 1.75, q, 2.10) for s in (-1, 1) for q in (-4.1, -2.5, -.9)] + [(-1.60, 2.20, 1.95), (1.75, 1.75, 2.08)]: lathe(b, T(x, y, z), [(0, -.062), (.022, -.058), (.038, -.040), (.043, -.018), (.036, .006), (.018, .030), (0, .032)], 'opal', 28)      # bulbs that hang below their shades, so they show from the door
    k.done('bulbs', smooth=50); b = k.b
    M = T(0, -3.3, 0); lathe(b, M, [(0, 2.665), (.055, 2.665), (.050, 2.635), (.012, 2.620), (.012, 2.530), (.075, 2.520), (.105, 2.490), (.105, 2.440), (.070, 2.415), (0, 2.410)], 'brass2', 40); b.M = M
    for i in range(4): a = math.radians(24 + 90 * i); b.M = M @ Matrix.Rotation(a, 4, 'Z'); b.bx(.09, .24, -.014, .014, 2.462, 2.468, 'brass2'); b.cur_seed = .2 * i; b.loft([[(x, y, 2.470 + .10 * y) for y in np.linspace(-q, q, 6)] for x, q in ((.20, .040), (.24, .058), (.50, .070), (.66, .066), (.70, .040))], 'veneer', False)
    k.done('ceiling_fan', smooth=40); b = k.b; b.M = Matrix(); b.bx(-3.86, -3.68, 2.62, 2.86, 2.30, 2.60, 'bake'); b.bx(-3.69, -3.676, 2.635, 2.845, 2.315, 2.585, 'velvet'); k.done('speaker', .008)
    for i in range(4): picture(f'bill{i}', f'{ROOT}/scene/art/game{(i * 2 + 1) % 8}.png', .55, k=.55)
    n = 0
    for s in (-1, 1):
        for y in (-4.5, -3.35, -2.1, -.95, .35):
            if (s, y) == (1, -2.1): w, h = .62, .46
            else: w, h = ((.34, .46), (.40, .46), (.34, .46))[n % 3]
            F = T(s * (W - .012), y + r.uniform(-.06, .06), 2.395, -90 * s) @ Matrix.Rotation(math.radians(r.uniform(-1.2, 1.2)), 4, 'Y'); b = k.b; b.M = F; e = .022
            [b.bx(*q, 'skirt2') for q in ((-w / 2, w / 2, -.018, .010, h / 2 - e, h / 2), (-w / 2, w / 2, -.018, .010, -h / 2, -h / 2 + e), (-w / 2, -w / 2 + e, -.018, .010, -h / 2 + e, h / 2 - e), (w / 2 - e, w / 2, -.018, .010, -h / 2 + e, h / 2 - e))]; k.done('frame', .003); b = k.b; b.M = F
            if w > .6:      # this month's best, written up by hand
                b.nquad((-w / 2 + e, 0, -h / 2 + e), (w / 2 - e, 0, -h / 2 + e), (w / 2 - e, 0, h / 2 - e), (-w / 2 + e, 0, h / 2 - e), 'cream'); label(b, F, '今月の最高得点', 0, .158, .056, -.001, 'inkr', PEN)
                for j, (g_, p) in enumerate((('言霊  K.O.  98 420', 0), ('鯉伝  R.S.  71 050', 0), ('疾走  Y.M.  64 900', 0), ('電光  A.T.  52 310', 0))): label(b, F, g_, 0, .078 - .072 * j, .044, -.001, 'ink', PEN)
            else: b.nquad((-w / 2 + e, 0, -h / 2 + e), (w / 2 - e, 0, -h / 2 + e), (w / 2 - e, 0, h / 2 - e), (-w / 2 + e, 0, h / 2 - e), f'bill{n % 4}')
            b.nquad((-w / 2 + e, -.008, -h / 2 + e), (w / 2 - e, -.008, -h / 2 + e), (w / 2 - e, -.008, h / 2 - e), (-w / 2 + e, -.008, h / 2 - e), 'smoke'); k.done('framed'); n += 1
    [k.lamp((s * (W - .42), -2.0, 2.63), (s * W, -2.0, 2.36), 5, (1, .66, .38), 5.2, .03, glossy=False) for s in (-1, 1)]      # just enough to find the frames in the dark
    from rooms import arcade as A; picture('game_words', f'{ROOT}/scene/art/words.png', emit=1.0); C.MT['gamewords'] = C.MT['game_words']; F = T(-1.60, -3.05, 0, 17); A.machine(k, F, 'teal' if 'teal' in C.MT else 'veneer', 'words', '言霊'); A.stool(k, F @ T(.05, -.46, 0)); k.done('stool_words', smooth=40); k.lamp(F @ Vector((0, .10, 1.42)), F @ Vector((0, -1.6, .9)), 2.2, (.62, 1, .55), .42, .5, glossy=False)      # the word game, turned towards the street: what this arcade is about
    bpy.context.view_layer.update()
    for o in list(k.col.objects):
        o.matrix_world = W_ @ o.matrix_world; o.lightgroup = 'arcade'; k.col.objects.unlink(o); col.objects.link(o)
    for m in {s.material for o in col.objects for s in o.material_slots if s.material and s.material.name.split('.')[0] in ('bill0', 'bill1', 'bill2', 'bill3')}: m.cycles.emission_sampling = 'NONE'
    bpy.data.collections.remove(k.col); print('arcade: beams, fan,', n, 'frames')
def awning_drops(view):
    """Rain hangs from the street's canvas awnings too. Where it falls from is written down for the browser."""
    import json, fronts as F; b = C.CB(); L = []
    for o in bpy.data.objects:
        if not o.name.startswith(('Street_L', 'Street_R')): continue
        ix = {i for i, m in enumerate(o.data.materials) if m and m.name.startswith('cloth_')}; W = o.matrix_world
        for p in o.data.polygons:
            if p.material_index not in ix or len(p.vertices) != 4 or abs(p.normal.z) > .2: continue
            V = sorted((W @ o.data.vertices[i].co for i in p.vertices), key=lambda v: v.z); a, c = V[:2]
            if (c - a).length > 2 and V[2].z - a.z < .3 and -95 < a.y < 3 and 2 < a.z < 5: L.append([list(a), list(c)])
    for i, (a, c) in enumerate(L): forms.drops(b, a, c, step=.055, seed=i)
    if b.v: b.build('Awning_drops', bpy.data.collections['Shops'], 60).lightgroup = 'city'
    for n, q in dict(post=(-2.9 - .932, 2.68, -1, 1), school=(-10.6 - 1.06, 2.72, None, 1.77), workshop=(-3.9 - .033, 2.635, -1.72, 2.02)).items():
        x0, x1 = F.span(n); M = F.matrix(n); a = x0 + (.16 if n == 'post' else .05) if q[2] in (-1, None) else q[2]; c = x1 - .16 if n == 'post' else q[3]; L.append([list(M @ Vector((x, q[0], q[1]))) for x in (a, c)])
    json.dump([[[round(v, 3) for v in p] for p in e] for e in L], open(f'{ROOT}/.work/walk/drips_{view}.json', 'w')); print('drip edges', len(L))
def dress(view='land'):
    C.MT.update({m.name: m for m in bpy.data.materials if m.name not in C.MT}); [plastic(n, *a) for n, a in dict(yellowp=((.55, .36, .03), .4), paperw=((.62, .60, .54), .7), silk=((.7, .7, .68), .5), silkk=((.02, .02, .022), .5)).items() if n not in C.MT]
    for n, a in dict(alu=((.62, .62, .60), .32, .9), chrome2=((.72, .73, .74), .12, 1.0), steel=((.42, .43, .44), .34, .9), iron=((.05, .05, .052), .5, .6)).items(): C.MT.setdefault(n, None) or C.MT.__setitem__(n, pbr(n, *a))
    glow('tubec', (.80, 1, .93), 6.0) if 'tubec' not in C.MT else None; plastic('greyp', (.20, .20, .20), .42) if 'greyp' not in C.MT else None; plastic('rubber2', (.018, .018, .019), .62) if 'rubber2' not in C.MT else None; machines(); tidy(); wall_things(); arcade_things(); awning_drops(view)
if __name__ == '__main__':
    a, b = argv()[:2]; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a)); random.seed(5); dress(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(b), compress=True); print('[dress] saved')
