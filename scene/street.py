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
def words(mb, s, O, R, U, size, mat, vertical=False, *a, **k): s = SWAP.get(s, s); return T0(mb, s.replace('ー', '丨') if vertical else s, O, R, U, size, mat, vertical, *a, **k)      # the long-vowel mark stands upright in a column
C.text = words; C.text_w = lambda s, *a, **k: W0(SWAP.get(s, s), *a, **k)
def lettering(body, size, bevel=0.0):
    """Properly kerned text -> mesh data in the XZ plane, centred. bevel > 0: only the outline, as a tube of that radius."""
    cu = bpy.data.curves.new('n', 'FONT'); cu.body = body; cu.size = size; cu.align_x = cu.align_y = 'CENTER'; cu.space_character = 1.12; cu.resolution_u = 10
    if bevel: cu.fill_mode = 'NONE'; cu.bevel_depth = bevel; cu.bevel_resolution = 2; cu.offset = -.02 * size
    o = bpy.data.objects.new('n', cu); me = bpy.data.meshes.new_from_object(o); bpy.data.objects.remove(o); me.transform(Matrix.Rotation(math.pi / 2, 4, 'X')); x = [v.co.x for v in me.vertices]; me.transform(Matrix.Translation((-(min(x) + max(x)) / 2, 0, 0))); me.materials.clear(); return me, max(x) - min(x)
def name_sign(col, k):
    """The one sign still lit in the blackout: outlined neon letters on a gantry across the street."""
    random.seed('name'); y, z, sz = k['y'], k['z'], k['size']; b = C.CB(); b.M = C.FRY(y, 1); cap = .35 * sz
    for zz in (z - cap - .55, z + cap + .55): b.bx(-15.6, 15.6, .30, .46, zz - .08, zz + .08, 'metald')
    n = 18
    for i in range(n): x0, x1 = (-15.6 + 31.2 * j / n for j in (i, i + 1)); u, v = (z - cap - .55, z + cap + .55)[::(-1) ** i]; b.tube((x0, .38, u), (x1, .38, v), .035, 5, 'metald')
    b.build('Sign_gantry', col); T = C.FRY(y, 1); w = 0
    for tag, bev, dy, mat in (('back', 0, .10, 'black'), ('fill', 0, .0, 'name_fill'), ('tube', .042, -.07, 't_name')):
        me, w = lettering('AMULYA JAIN', sz, bev); me.materials.append(C.MT[mat]); me.attributes.new('seed', 'FLOAT', 'FACE').data.foreach_set('value', np.full(len(me.polygons), .3, 'f')); o = bpy.data.objects.new(f'Sign_name_{tag}', me); col.objects.link(o); o.matrix_world = T @ Matrix.Translation((0, dy, z)); o.lightgroup = 'name'
    l = light('Lamp_name', col, 'AREA', (0, y + .9, z), (0, y + 14, 0), POWER['name'], C.COL['warm'], w, sz); l.visible_camera = l.visible_glossy = False; grouped(l, 'name'); print('[name] width', round(w, 2))
def small_lamp(col, k, p, d, w, h, c): l = light(f'Lamp_{k}', col, 'AREA', p, Vector(p) + Vector(d), POWER['small'], C.COL[c], w, h); l.visible_camera = l.visible_glossy = False; grouped(l, k)      # the same soft lamp the big signs have, sized down
def link_signs(col, view):
    for k, (sg, s0, s1, x0, z0, z1, *a) in LINKS.items():
        if view == 'port':
            u0, u1 = HANG[k]; z0, z1 = HANG_Z; n = NAME[view]; random.seed(k); b = C.CB(); b.cur_seed = .3; b.M = C.FRY(n['y'], 1); C.hsign(b, u0, u1, .1, z0, z1, *a); top = n['z'] - .35 * n['size'] - .55
            for u in (u0 + .3, u1 - .3): b.tube((u, .1, z1 - .05), (u, .38, top), .03, 6, 'metald')
            grouped(b.build(f'Link_{k}', col), k); small_lamp(col, k, (-(u0 + u1) / 2, n['y'] + 1.0, (z0 + z1) / 2), (0, 1, -.25), u1 - u0, z1 - z0, a[2]); continue
        random.seed(k); b = C.CB(); b.cur_seed = .3; b.M = Matrix(((0, 1, 0, x0), (-1, 0, 0, s1), (0, 0, 1, 0), (0, 0, 0, 1))) if sg > 0 else Matrix(((0, -1, 0, -x0), (1, 0, 0, s0), (0, 0, 1, 0), (0, 0, 0, 1)))
        C.hsign(b, 0, s1 - s0, x0 - 14.4, z0, z1, *a); grouped(b.build(f'Link_{k}', col), k); small_lamp(col, k, (sg * 13.7, (s0 + s1) / 2, (z0 + z1) / 2), (-sg, .5, -.35), s1 - s0, z1 - z0, a[2])


def build(out, view='land'):
    global SIGNS; SIGNS = {'land': LAND, 'port': PORT}[view]; t0 = time.time(); sc = reset(); C.MT.clear(); life.people(); own = dict(C.MT); col = {k: collection(k) for k in ('Road', 'City', 'Shops', 'FX')}; world(); fog(col['FX'], size=(3600, 1255, 700), center=(200, -572.5, 250))
    names = {a[0][7] for a in C.HEROES}; mine = {(s[0], s[1]) for s in SIGNS.values()}; C.HEROES[:] = [h for h in C.HEROES if h[0][7] in KEEP and (view == 'land' or h[0][7] != '夢ノ宿') or h[0][1] > -20]
    interiors.FOLK = life.indoors; interiors.install(C); M0 = C.materials
    def mats(): M0(); C.MT.update(own); shops.mats(); C.m_neon('t_name', C.COL['warm'], 7.0); C.MT['name_fill'] = emit('name_fill', (1, .70, .40), .55)
    C.materials = mats; blade0, st0, hs0 = C.blade, C.street, C.hsign
    C.hsign = lambda mb, u0, u1, o, z0, z1, txt, *a, **k: None if 'KEEP LEFT' in txt else hs0(mb, u0, u1, o, z0, z1, txt, *a, **k)      # the film's height limit of 16 m made no sense on a street
    def street(c, o):      # shop signs reserve their place first, so no balcony or small sign stands in them
        real = C.HEROES[:]; C.HEROES[:] = real + [(v[:8] + ('box', 'red'), {}) for v in SIGNS.values()] + [((v[0], (v[1] + v[2]) / 2, v[3], 0, v[3] - 14.2, v[4], v[5], '', 'box', 'red'), {}) for v in LINKS.values()]; skip = {v[7] for v in SIGNS.values()} | {''}
        C.blade = lambda mb, u, o0, o1, z0, z1, txt, *a, **k: None if txt in skip and getattr(mb, 'fine', 0) else blade0(mb, u, o0, o1, z0, z1, txt, *a, **k)
        try: return st0(c, o)
        finally: C.blade = blade0; C.HEROES[:] = real
    R.mat_asphalt = asphalt.mat; A = sc.view_layers[0].aovs.add(); A.name, A.type = 'Water', 'VALUE'      # calm water: the browser draws every ripple
    C.street = street; shops.install(col['Shops']); R.build_road(col['Road']); C.build_city(col['City'], ('street',)); interiors.finish(col['City']); life.street(col['Shops']); shop_signs(col['Shops']); name_sign(col['Shops'], NAME[view]); link_signs(col['Shops'], view)
    asphalt.relief(bpy.data.objects['Road']); asphalt.glow(); bpy.data.objects.remove(bpy.data.objects['Studs'])      # the studs read as litter up close
    for n in ('City_red', 'City_cyan', 'City_portal', 'City_exit', 'City_v1', 'City_v2', 'City_v3', 'City_v4', 'City_v5', 'City_teal'): bpy.data.objects.remove(bpy.data.objects[n])
    for m in bpy.data.materials: m.cycles.emission_sampling = 'NONE'
    vl = sc.view_layers[0]; keys = ['city', 'name', 'live', *SIGNS, *LINKS]
    for k in keys: vl.lightgroups.add(name=k)
    sc.world.lightgroup = 'city'
    for o in bpy.data.objects:
        if not o.lightgroup: o.lightgroup = 'city'
    render_setup(sc); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True); json.dump(shops.SURF, open(os.path.splitext(out)[0] + '.json', 'w')); print(f'[street] saved in {time.time() - t0:.0f}s, {len(bpy.data.objects)} objects')
if __name__ == '__main__': build(*argv())
