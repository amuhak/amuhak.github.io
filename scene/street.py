"""Build the site's street from the film's modules (copied to .work/roller) and save it.
blender -b --factory-startup -P scene/street.py -- .work/street.blend
Every project sign is its own object with its own lamp, both in a light group named after the shop. Everything else is the group `city`."""
import sys, os; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [f'{ROOT}/.work/roller', f'{ROOT}/scene']
from core import *; import city as C, forms, road as R, fx, time, json, shops, asphalt, interiors, life
from layout import *


def grouped(o, k): o.lightgroup = k; return o
def shop_signs(col):
    for k, (sg, s_, x0, o0, o1, z0, z1, *a) in SIGNS.items():
        random.seed(k); b = C.CB(); b.fine = True; b.cur_seed = .3
        b.M = Matrix(((0, 1, 0, x0), (-1, 0, 0, s_), (0, 0, 1, 0), (0, 0, 0, 1))) if sg > 0 else Matrix(((0, -1, 0, -x0), (1, 0, 0, s_), (0, 0, 1, 0), (0, 0, 0, 1)))
        C.blade(b, 0, o0, o1, z0, z1, *a); grouped(b.build(f'Sign_{k}', col), k)
        x = sg * (x0 - o1 - .4); zc, h = (z0 + z1) / 2, z1 - z0        # soft lamp in front of the sign: spill on road, wall and haze
        l = light(f'Lamp_{k}', col, 'AREA', (x, s_ + .8, zc), (x * .1, s_ + 9, 0), POWER[k], C.COL[a[2]], o1 - o0, h); l.visible_camera = l.visible_glossy = False; grouped(l, k)
T0, W0 = C.text, C.text_w
NOW = ['', None]      # the small sign being lettered, and its second line
def own(s):
    """No two signs share a telephone number or a founding year."""
    s = SWAP.get(s, s); n = sum(ord(c) * (i + 3) for i, c in enumerate(NOW[0])); return {'03-0000-7120': f'03-0000-{1200 + n * 37 % 8700}', 'TEL 0000-09': f'TEL 0000-{11 + n * 7 % 88}', 'SINCE 1987': f'SINCE {1952 + n % 46}'}.get(s, s)
def words(mb, s, O, R, U, size, mat, vertical=False, *a, **k):
    if NOW[1] and s == NOW[0]: T0(mb, NOW[1], Vector(O) - Vector(U) * size * .31, R, U, size * .27, mat, False, *a, **k | {'track': .16}); O, size = Vector(O) + Vector(U) * size * .17, size * .68
    s = own(s); return T0(mb, s.replace('ー', '丨') if vertical else s, O, R, U, size, mat, vertical, *a, **k)      # the long-vowel mark stands upright in a column
C.text = words; C.text_w = lambda s, *a, **k: W0(own(s), *a, **k)
def placed(f, blade):
    """The film's signs, with layout.AT and layout.COOL in place of some. The dice roll as before, so nothing else moves."""
    T_ = AT | (COOL if os.environ.get('COOL') != '0' else {})
    def g(mb, *a, **k):
        i = 5; txt = a[i]; NOW[:] = [txt, None]
        if not getattr(mb, 'fine', 0): return f(mb, *a, **k)
        p = mb.M @ (Vector((a[0], -(a[1] + a[2]) / 2, 0)) if blade else Vector(((a[0] + a[1]) / 2, -a[2], 0))); z = a[3]
        q = next((q for q in T_ if q[0] * p.x > 0 and abs(p.y - q[1]) < (.25 if blade else 2.6) and abs(z - q[2]) < .06), None)
        if not q or p.x == 0: return f(mb, *a, **k)
        s = random.getstate(); f(C.CB(), *a, **k); e = random.getstate(); random.setstate(s); v = T_[q]
        if v: NOW[:] = [v[0], v[4] if len(v) > 4 else None]; f(mb, *a[:i], *v[:3], *((None, v[3]) if blade else (v[3],)), **k)
        random.setstate(e); NOW[:] = ['', None]
    return g
def lettering(body, size, bevel=0.0):
    """Properly kerned text -> mesh data in the XZ plane, centred. bevel > 0: only the outline, as a tube of that radius."""
    cu = bpy.data.curves.new('n', 'FONT'); cu.body = body; cu.size = size; cu.align_x = cu.align_y = 'CENTER'; cu.space_character = 1.12; cu.resolution_u = 10
    if bevel: cu.fill_mode = 'NONE'; cu.bevel_depth = bevel; cu.bevel_resolution = 2; cu.offset = -.02 * size
    o = bpy.data.objects.new('n', cu); me = bpy.data.meshes.new_from_object(o); bpy.data.objects.remove(o); me.transform(Matrix.Rotation(math.pi / 2, 4, 'X')); x = [v.co.x for v in me.vertices]; me.transform(Matrix.Translation((-(min(x) + max(x)) / 2, 0, 0))); me.materials.clear(); return me, max(x) - min(x)
def name_sign(col, k):
    """The one sign still lit in the blackout: outlined neon letters on a gantry across the street."""
    random.seed('name'); y, z, sz = k['y'], k['z'], k['size']; b = C.CB(); b.M = C.FRY(y, 1); cap = .35 * sz
    n = 18; l, r_ = k['walls']; e0, e1 = z - cap - k['rim'], z + cap + k['rim']
    for zz in (e0, e1): b.bx(-l, r_, .30, .46, zz - .08, zz + .08, 'metald')
    for i in range(n): x0, x1 = (-l + (l + r_) * j / n for j in (i, i + 1)); u, v = (e0, e1)[::(-1) ** i]; b.tube((x0, .38, u), (x1, .38, v), .035, 5, 'metald')
    for s, X in ((-1, l), (1, r_)):      # both ends are bolted to the fronts, and two rods carry the middle
        b.bx(*sorted((s * X, s * (X - .16))), .24, .52, e0 - .45, e1 + .45, 'metal'); b.bx(*sorted((s * X, s * (X - .05))), .02, .74, e0 - .62, e1 + .62, 'metal'); b.bx(*sorted((s * X, s * (X - .05))), .12, .64, e1 + 3.1, e1 + 3.7, 'metal'); b.tube((s * X, .38, e1 + 3.4), (s * (X - 7.2), .38, e1), .022, 6, 'metal'); [b.box((s * (X - .06), y_, z_), (.05, .07, .07), 'metalw') for y_ in (.10, .66) for z_ in (e0 - .5, e0 + .4, e1 - .4, e1 + .5)]
    b.build('Sign_gantry', col); T = C.FRY(y, 1); w = 0
    for tag, bev, dy, mat in (('back', 0, .10, 'black'), ('fill', 0, .0, 'name_fill'), ('tube', .042, -.07, 't_name')):
        me, w = lettering('AMULYA JAIN', sz, bev); me.materials.append(C.MT[mat]); me.attributes.new('seed', 'FLOAT', 'FACE').data.foreach_set('value', np.full(len(me.polygons), .3, 'f')); o = bpy.data.objects.new(f'Sign_name_{tag}', me); col.objects.link(o); o.matrix_world = T @ Matrix.Translation((0, dy, z)); o.lightgroup = 'name'
    l = light('Lamp_name', col, 'AREA', (0, y + .9, z), (0, y + 14, 0), POWER['name'], C.COL['warm'], w, sz); l.visible_camera = l.visible_glossy = False; grouped(l, 'name'); print('[name] width', round(w, 2))
def small_lamp(col, k, p, d, w, h, c): l = light(f'Lamp_{k}', col, 'AREA', p, Vector(p) + Vector(d), POWER['small'], C.COL[c], w, h); l.visible_camera = l.visible_glossy = False; return grouped(l, k)      # the same soft lamp the big signs have, sized down
def link_signs(col, view):
    for k, (sg, s0, s1, x0, z0, z1, *a) in LINKS.items():
        if view == 'port':
            u0, u1 = HANG[k]; h0, h1 = HANG_Z; n = NAME[view]; random.seed(k); b = C.CB(); b.cur_seed = .3; b.M = C.FRY(n['y'], 1); C.hsign(b, u0, u1, .1, h0, h1, *a); top = n['z'] - .35 * n['size'] - n['rim']
            for u in (u0 + .3, u1 - .3): b.tube((u, .1, h1 - .05), (u, .38, top), .03, 6, 'metald')
            grouped(b.build(f'Hang_{k}', col), k); small_lamp(col, k, (-(u0 + u1) / 2, n['y'] + 1.0, (h0 + h1) / 2), (0, 1, -.25), u1 - u0, h1 - h0, a[2]).name = f'Lamp_hang_{k}'
        random.seed(k); b = C.CB(); b.cur_seed = .3; b.M = Matrix(((0, 1, 0, x0), (-1, 0, 0, s1), (0, 0, 1, 0), (0, 0, 0, 1))) if sg > 0 else Matrix(((0, -1, 0, -x0), (1, 0, 0, s0), (0, 0, 1, 0), (0, 0, 0, 1)))
        C.hsign(b, 0, s1 - s0, x0 - 14.4, z0, z1, *a); grouped(b.build(f'Link_{k}', col), k); small_lamp(col, k, (sg * 13.7, (s0 + s1) / 2, (z0 + z1) / 2), (-sg, .5, -.35), s1 - s0, z1 - z0, a[2])


# ---------------------------------------------------------------- what hangs over the street
def paper(name='moon', s=5.5):
    """The great lantern's skin, UV -1..1: a lamp behind oiled paper, brightest a little under the middle, every strip between two ribs its own shade."""
    m, g = C.material(name); M = g.m; u, v, _ = g.xyz(g.uv()); r = M('SQRT', M('ADD', M('MULTIPLY', u, u), M('POWER', M('ADD', v, .14), 2.0))); n = g.noise(g.comb(u, v, 0), 1.6, 5, .62); strip = g.white(g.comb(M('FLOOR', M('MULTIPLY', M('ADD', v, 1.0), RIBS / 2)), 3.0, 1.0))[0]; edge = g.rng(M('SQRT', M('ADD', M('MULTIPLY', u, u), M('MULTIPLY', v, v))), 1.0, .80, .42, 1.0, smooth=True)
    k = M('MULTIPLY', M('MULTIPLY', M('MULTIPLY', g.rng(r, 1.05, .1, .34, 1.12, smooth=True), edge), g.rng(n, .36, .66, .55, 1.10)), g.rng(strip, 0, 1, .84, 1.06)); g.out(g.n('Emission', {'Color': g.mix(g.rng(r, .1, 1), (1, .82, .58), (1, .46, .17)), 'Strength': M('MULTIPLY', k, s * .74)}).outputs[0]); m.cycles.emission_sampling = 'NONE'; C.MT[name] = m
RIBS = 15
def great_lantern(col):
    """The disc over the street's end was a flat circle in the air: a paper lantern now, bulging, ribbed, in an iron hoop that arms and rods hold between the two towers."""
    import bmesh; o = bpy.data.objects['Oboro_gate']; ix = {i for i, m in enumerate(o.data.materials) if m.name in ('moon', 'black')}; q = bmesh.new(); q.from_mesh(o.data); F = [f for f in q.faces if f.material_index in ix]; print('[lantern] flat faces out', len(F)); bmesh.ops.delete(q, geom=F, context='FACES'); q.to_mesh(o.data); q.free()
    R, Z, Y, B = 21.0, 73.0, -5.0, 6.5; at = lambda x, z: Y - B * max(0, 1 - (x * x + (z - Z) ** 2) / R ** 2); b = C.CB(); b.M = C.FRY(-318, 1); b.cur_seed = .37; P = lambda r, a: (r * math.cos(a), at(r * math.cos(a), Z + r * math.sin(a)), Z + r * math.sin(a)); n, m = 96, 20; A = [math.tau * i / n for i in range(n + 1)]
    for j in range(m):
        r0, r1 = R * j / m, R * (j + 1) / m
        for a, c in zip(A, A[1:]): V = ((r0, a), (r1, a), (r1, c), (r0, c)) if j else ((r1, a), (r1, c), (0, 0)); b.face(b.verts([P(*v) for v in V]), 'moon', [(v[0] / R * math.cos(v[1]), v[0] / R * math.sin(v[1])) for v in V])
    for i in range(1, RIBS): z = Z - R + 2 * R * i / RIBS; h = math.sqrt(R * R - (z - Z) ** 2) - .05; b.wire([(h * t, at(h * t, z) - .05, z) for t in np.linspace(-1, 1, 40)], .075, 6, 'wood')
    forms.drape(b, '朧', (0, 0, Z), 19, 'black', lambda x, z: at(x, z) - .50, step=.8, vertical=True)
    b.M = C.FRY(-318, 1) @ Matrix.Translation((0, 0, Z)); b.revolve([(20.9, -6.4), (22.9, -6.4), (23.2, -6.0), (23.2, -2.0), (20.9, -2.0), (20.9, -6.4)], 96, 'metal', 'Y'); b.revolve([(23.2, -4.6), (23.9, -4.6), (23.9, -3.6), (23.2, -3.6)], 96, 'metald', 'Y')
    for s in (-1, 1):
        for z in (-10.5, 10.5): x = math.sqrt(23.4 ** 2 - z * z) - .3; b.bx(*sorted((s * x, s * 33.0)), -3.4, -2.2, z - .45, z + .45, 'metald'); b.bx(*sorted((s * 27.6, s * 33.4)), -2.3, -1.2, z - 2.4, z + 2.4, 'metal'); b.tube((s * x, -2.8, z), (s * 30.5, -2.6, z + (7 if z > 0 else -7)), .22, 8, 'metald')
        for x in (5.5, 9.0): b.tube((s * x, -4.0, math.sqrt(23.2 ** 2 - x * x)), (s * x, -.2, 31.5), .16, 8, 'metald')
    b.build('Oboro_lantern', col, 50)
def thin(cable):
    """A third of the wires over the street go, the rest are thinner and hang in real curves. The lanterns' own strings: life.strings."""
    n = [0]
    def g(s, a, b, sag, r=.02, k=8, mat='rubber'):
        a, b = Vector(a), Vector(b)
        if min(abs(a.x), abs(b.x)) < 14.9 or min(a.z, b.z) < 16.5: return cable(s, a, b, sag, r, k, mat)
        if sag == 2.6: return
        n[0] += 1
        if n[0] % 3 == 1: return
        sag = sag * 1.7 + .5; m = 22; s.wire([a.lerp(b, i / m) - Vector((0, 0, sag * 4 * i / m * (1 - i / m))) for i in range(m + 1)], r * .55, 6, mat)
    return g


def build(out, view='land'):
    global SIGNS; SIGNS = {'land': LAND, 'port': PORT}[view]; t0 = time.time(); sc = reset(); C.MT.clear(); life.people(); own = dict(C.MT); col = {k: collection(k) for k in ('Road', 'City', 'Shops', 'FX')}; world(); fog(col['FX'], size=(3600, 1255, 700), center=(200, -572.5, 250))
    names = {a[0][7] for a in C.HEROES}; mine = {(s[0], s[1]) for s in SIGNS.values()}; C.HEROES[:] = [h for h in C.HEROES if h[0][7] in KEEP and (view == 'land' or h[0][7] != '夢ノ宿') or h[0][1] > -20]
    interiors.FOLK = life.indoors; interiors.install(C); M0 = C.materials
    def mats(): M0(); C.MT.update(own); shops.mats(); C.m_neon('t_name', C.COL['warm'], 7.0); C.MT['name_fill'] = emit('name_fill', (1, .70, .40), .55)
    C.materials = mats; C.m_moon = paper; life.cooler(); blade0, st0, hs0 = placed(C.blade, True), C.street, placed(C.hsign, False); cable0, prop0 = C.CB.cable, C.prop
    C.hsign = lambda mb, u0, u1, o, z0, z1, txt, *a, **k: None if 'KEEP LEFT' in txt else hs0(mb, u0, u1, o, z0, z1, txt, *a, **k)      # the film's height limit of 16 m made no sense on a street
    def street(c, o):      # shop signs reserve their place first, so no balcony or small sign stands in them
        real = C.HEROES[:]; C.HEROES[:] = real + [(v[:8] + ('box', 'red'), {}) for v in SIGNS.values()] + [((v[0], (v[1] + v[2]) / 2, v[3], 0, v[3] - 14.2, v[4], v[5], '', 'box', 'red'), {}) for v in LINKS.values()]; skip = {v[7] for v in SIGNS.values()} | {''}
        C.blade = lambda mb, u, o0, o1, z0, z1, txt, *a, **k: None if txt in skip and getattr(mb, 'fine', 0) else blade0(mb, u, o0, o1, z0, z1, txt, *a, **k)
        C.CB.cable = thin(cable0); C.prop = lambda n, cl, M: None if n == 'lantern' and M.translation.z > 15 else prop0(n, cl, M)
        try: return st0(c, o)
        finally: C.blade = blade0; C.HEROES[:] = real; C.CB.cable = cable0; C.prop = prop0
    R.mat_asphalt = asphalt.mat; A = sc.view_layers[0].aovs.add(); A.name, A.type = 'Water', 'VALUE'      # calm water: the browser draws every ripple
    C.street = street; shops.install(col['Shops']); R.build_road(col['Road']); C.build_city(col['City'], ('street',)); interiors.finish(col['City']); great_lantern(col['City']); life.strings(col['City']); os.environ.get('COOL') != '0' and life.mercury(col['Shops']); life.street(col['Shops']); shop_signs(col['Shops']); name_sign(col['Shops'], NAME[view]); link_signs(col['Shops'], view)
    asphalt.relief(bpy.data.objects['Road']); asphalt.glow(); bpy.data.objects.remove(bpy.data.objects['Studs'])      # the studs read as litter up close
    for n in ('City_red', 'City_cyan', 'City_portal', 'City_exit', 'City_v1', 'City_v2', 'City_v3', 'City_v4', 'City_v5', 'City_teal'): bpy.data.objects.remove(bpy.data.objects[n])
    for v in bpy.data.objects['Street_overhead'].data.vertices:      # the railway's two girders far down the street hung into the word OBORO
        if -198 < v.co.y < -186 and v.co.z < 16.5: v.co.z = 17.02
    if os.environ.get('COOL') != '0': l = bpy.data.objects['City_mag'].data; l.color = (.04, .60, .78); l.energy = 7200; a = bpy.data.objects['City_amb']; a.rotation_euler = (Vector((0, -104, 0)) - a.location).to_track_quat('-Z', 'Y').to_euler()      # the film's pink wash on the second half becomes blue-green, and the amber one starts behind it
    for m in bpy.data.materials: m.cycles.emission_sampling = 'NONE'
    vl = sc.view_layers[0]; keys = ['city', 'name', 'live', *SIGNS, *LINKS]
    for k in keys: vl.lightgroups.add(name=k)
    sc.world.lightgroup = 'city'
    for o in bpy.data.objects:
        if not o.lightgroup: o.lightgroup = 'city'
    render_setup(sc); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True); json.dump(shops.SURF, open(os.path.splitext(out)[0] + '.json', 'w')); print(f'[street] saved in {time.time() - t0:.0f}s, {len(bpy.data.objects)} objects')
if __name__ == '__main__': build(*argv())
