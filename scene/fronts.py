"""The other seven shops with real fronts, each joined to its own room, for the walk.
pwsh scene/run.ps1 scene/fronts.py STREET.blend OUT.blend [land|port] [shop ...]     (needs .work/room_SHOP_VIEW.blend from room.py and .work/out/surf_*.png from .work/surf.py)
Everything is drawn in the room's own coordinates (x right, y inwards, floor at z = 0, the front at y = f) and then gets the matrix M, so a walk can end on exactly the room's own camera."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; from forms import sheet, curl, drops, drape; import random, re, bmesh, importlib, layout, life, shops as SH
TOP = 4.15
# side, facade |x|, where the room's x = 0 lies along the street, the front's y in the room, the lot from/to along the street
LOT = {'post': (1, 17.7, -29.85, -2.9, -33.1, -26.6), 'station': (1, 17.2, -48.1, -11.0, -51.1, -45.1), 'workshop': (-1, 17.4, -51.95, -3.9, -55.1, -48.6), 'school': (1, 16.2, -58.65, -10.6, -65.1, -57.1), 'jobs': (-1, 17.5, -74.1, -3.6, -77.1, -71.1),
       'raytracing': (1, 17.5, -38.35, -2.9, -40.6, -36.1), 'onebrc': (1, 17.5, -42.85, -2.9, -45.1, -40.6)}
def matrix(k): s, X, y, f, *_ = LOT[k]; return Matrix.Translation((s * (X - f), y, .15)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'Z')
def span(k): s, X, y, f, a, c = LOT[k]; return tuple(sorted((s * (y - a), s * (y - c))))
TAKEN = {'post': ('Shop_cafe',), 'station': ('Shop_konbini',), 'workshop': ('Shop_hotel.001',), 'school': ('Shop_closed',), 'jobs': ('Shop_bar.002',), 'raytracing': ('Shop_optician',), 'onebrc': ('Shop_teller',)}
SHOWN = {'post': {'letter': 1, 'shoji': 1, 'sorter': 1}, 'station': {'board': 1, 'map': 1}, 'workshop': {'cells': 1, 'plate': 1, 'scope': 1, 'tubes': 1}, 'school': {'blackboard': 1, 'spines': 1}, 'jobs': {'board': 1, 'machine': 1}, 'raytracing': {'glass': 1, 'counter': 1}, 'onebrc': {'board': 1, 'machine': 1, 'receipt': 1}}


# ---------------------------------------------------------------- the street makes room
def clear(k):
    s, X, y, f, a, c = LOT[k]; gone = 0
    for o in list(bpy.data.objects):
        if o.type not in ('MESH', 'LIGHT') or o.lightgroup not in ('city', ''): continue
        p = o.matrix_world.translation
        if o.name in TAKEN[k] or o.name.startswith(('In_shop', 'who_in', 'p_vend', 'p_crates', 'p_lantern')) and a < p.y < c and X - 1.95 < s * p.x < X + 6.6: bpy.data.objects.remove(o); gone += 1
    for o in bpy.data.objects:      # canvas awnings are part of the building
        if o.type != 'MESH' or len(o.data.polygons) < 5000 or not any(m and m.name.startswith('cloth_') for m in o.data.materials): continue
        me = o.data; v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); W = np.array(o.matrix_world); v = v @ W[:3, :3].T + W[:3, 3]; hit = (v[:, 1] > a - .05) & (v[:, 1] < c + .05) & (s * v[:, 0] > X - 1.2) & (s * v[:, 0] < X + .3) & (v[:, 2] > 3.4) & (v[:, 2] < 4.4); ix = {i for i, m in enumerate(me.materials) if m and m.name.startswith('cloth_')}
        if not hit.any(): continue
        b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table(); F = [q for q in b.faces if q.material_index in ix and all(hit[w.index] for w in q.verts)]; gone += len(F); bmesh.ops.delete(b, geom=F, context='FACES'); b.to_mesh(me); b.free()
    if k == 'station': gone += carve()
    print(f'[fronts] {k}: {gone} old parts out')
def carve():
    """The platform lies behind the shops, where the city only has the unseen backs of its blocks: they are cut away there."""
    lo, hi = Vector((23.1, -96, -3)), Vector((80, -41.9, 21)); n = 0
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.startswith(('Street_R', 'p_')): continue
        W = o.matrix_world
        if o.name.startswith('p_'):
            if all(lo[i] < W.translation[i] < hi[i] for i in range(3)): o.hide_render = True; n += 1
            continue
        me = o.data; b = bmesh.new(); b.from_mesh(me); I = W.inverted(); N = W.to_3x3().transposed()
        def near(): return [f for f in b.faces if all(max((W @ v.co)[i] for v in f.verts) > lo[i] + 1e-4 and min((W @ v.co)[i] for v in f.verts) < hi[i] - 1e-4 for i in range(3))]
        for i, c in ((0, lo), (1, lo), (1, hi), (2, hi)): F = near(); nn = Vector((0, 0, 0)); nn[i] = 1; bmesh.ops.bisect_plane(b, geom=list({*F, *(e for f in F for e in f.edges), *(v for f in F for v in f.verts)}), plane_co=I @ c, plane_no=N @ nn)
        F = near(); n += len(F); bmesh.ops.delete(b, geom=F, context='FACES'); b.to_mesh(me); b.free()
    return n
MOVE = {'p_scoot.002': (0, 3.5), 'who_phone': (0, -5.6), 'who_stand': (0, 6.4), 'who_talk': (.5, 5.0), 'p_scoot.007': (0, -2.6), 'who_waiter.001': (0, -5.2), 'who_talk.001': (0, -5.0), 'who_stand.002': (0, -4.0), 'who_couple_a.002': (0, -3.4), 'who_smoker': (.6, 1.9), 'who_office.001': (0, -4.6), 'who_skirt.001': (0, -4.6), 'Bicycle': (0, 3.6), 'Bicycle.001': (0, 3.6), 'Bicycle.002': (0, 1.2), 'Bicycle.004': (0, 2.4), 'Bicycle.005': (0, 2.6), 'Bicycle.006': (0, -5.4)}
RAILS = {(1, -31.5, -22.0): [(1, -28.0, -22.0)], (1, -60.0, -46.0): [(1, -56.8, -50.0)], (-1, -62.0, -47.0): [(-1, -62.0, -53.6), (-1, -50.0, -47.0)], (-1, -96.0, -74.0): [(-1, -96.0, -76.0)], (1, -92.0, -71.0): [(1, -92.0, -86.0), (1, -82.4, -71.0)], (-1, -30.0, -21.0): [(-1, -30.0, -21.0)]}
def lanterns():
    """The street's red lanterns were made to be seen from far away: round and ribbed now, darker towards the rim."""
    b = C.CB(); n = 11; r = lambda z: .105 + .185 * math.sqrt(max(0, 1 - (z / .305) ** 2)); P = []
    for i in range(n * 4 + 1): z = .30 - .60 * i / (n * 4); P.append((r(z) - .009 * math.cos(2 * math.pi * i / 4) ** 2, z))
    b.revolve(P, 48, 'lantern', 'Z'); [b.revolve([(0, z), (.115, z), (.115, z + .045), (0, z + .045)], 32, 'black', 'Z') for z in (.29, -.335)]; me = b.mesh('lantern_near', 50)
    for o in bpy.data.objects:
        if o.name.startswith('p_lantern'): o.data = me
    t = C.MT['lantern'].node_tree; e = next(q for q in t.nodes if q.type == 'EMISSION'); w = t.nodes.new('ShaderNodeLayerWeight'); w.inputs['Blend'].default_value = .5; m = t.nodes.new('ShaderNodeMapRange'); m.inputs['To Min'].default_value = e.inputs['Strength'].default_value * 1.15; m.inputs['To Max'].default_value = e.inputs['Strength'].default_value * .28
    t.links.new(w.outputs['Facing'], m.inputs['Value']); t.links.new(m.outputs[0], e.inputs['Strength'])
def alleys():
    """Between the buildings the city had no ground at all: old concrete at the road's height, below every floor."""
    b = C.CB(); b.cur_seed = .37; q = lambda x0, x1, y0, y1: b.quad((x0, y0, -.004), (x1, y0, -.004), (x1, y1, -.004), (x0, y1, -.004), 'concd'); q(17.0, 23.6, -110, 3); q(-23.6, -17.0, -110, 3); q(23.6, 46, -41.9, -34)
    for s, y in ((1, -34.6), (-1, -32.6)):      # at the end of each a back door: the green light behind it comes through its window and round its edges
        X = s * 22.80; bb = lambda y0, y1, z0, z1, m, d=0.0, e=.05: b.bx(*sorted((X - s * d, X + s * e)), y + y0, y + y1, z0, z1, m); [bb(*q_, 'metalg') for q_ in ((-.405, -.20, .16, 2.15), (.20, .405, .16, 2.15), (-.20, .20, .16, 1.28), (-.20, .20, 1.92, 2.15))]; [bb(*q_, 'metald', .012) for q_ in ((-.56, -.445, 0, 2.31), (.445, .56, 0, 2.31), (-.445, .445, 2.19, 2.31))]; [bb(-.20, .20, z, z + .016, 'metald', .004, .01) for z in (1.44, 1.60, 1.76)]; bb(-.008, .008, 1.28, 1.92, 'metald', .004, .01); bb(-.36, -.31, 1.0, 1.16, 'metal', .03); bb(-.62, .62, -.004, .14, 'concd', .45)
        d = bpy.data.lights.new('Alley_door', 'AREA'); d.energy = 7; d.color = (.36, 1, .80); d.shape = 'RECTANGLE'; d.size, d.size_y = .36, .60; o = bpy.data.objects.new('Alley_door', d); bpy.data.collections['City'].objects.link(o); o.location = (X - s * .10, y, 1.60); o.rotation_euler = Vector((-s * 1.0, 0, -.55)).to_track_quat('-Z', 'Y').to_euler(); o.lightgroup = 'city'; o.visible_camera = o.visible_glossy = False
    b.build('Street_alleys', bpy.data.collections['City']).lightgroup = 'city'
def soon():
    """The closed shop at the far end: a sheet of paper on its shutter, and a lamp over it."""
    k = Kit('soon'); M = Matrix.Translation((15.43, -84.2, .15)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'); b = k.b; b.M = T(0, -.012, 1.62); i0 = len(b.v); w, h = 1.18, 1.56; plastic('tape', (.62, .58, .42), .4); plastic('soonr', (.36, .020, .012), .7); sheet(b, w, h, 'paperw' if 'paperw' in C.MT else 'conc')
    for t, z, s, m, q in (('2027', .40, .50, 'silkk', .016), ('開店', -.10, .40, 'soonr', .020), ('OPENING', -.52, .215, 'silkk', .016)): C.text(b, t, (0, -.0016, z), (1, 0, 0), (0, 0, 1), min(s, w * .86 / C.text_w(t, q)), m, bold=q)
    curl(b, i0, h, .05, random.Random(3)); [b.bx(x * w / 2 - .018, x * w / 2 + .018, -.0016, -.0008, h / 2 - .012, h / 2 + .014, 'tape') for x in (-1, 1)]; k.done('soon_paper'); goose(k, 0, -.20, 3.30, .60, 26)
    bpy.context.view_layer.update()
    for o in k.col.objects: o.matrix_world = M @ o.matrix_world; o.lightgroup = 'city'
def lift(col, up=.0035):
    """A room's floor lies a few millimetres over the pavement that runs in under it."""
    n = 0
    for o in col.objects:
        if o.type != 'MESH' or len(o.data.polygons) > 60000: continue
        W = o.matrix_world; I = W.inverted(); me = o.data; hit = {i for p in me.polygons if p.area > .3 and all(abs((W @ me.vertices[i].co).z - .15) < .001 for i in p.vertices) for i in p.vertices}
        for i in hit: v = W @ me.vertices[i].co; v.z += up; me.vertices[i].co = I @ v
        n += len(hit)
    print(f'[fronts] {col.name}: {n} floor corners up')
def pavement():
    """People, bicycles and guard rails leave the doors free; the two small signs hang over their own shops."""
    for n, (x, y) in MOVE.items():
        o = bpy.data.objects.get(n)
        if o: o.location.x += x; o.location.y += y
    for k in (('raytracing', 'onebrc') if VIEW == 'land' else ()):
        o = bpy.data.objects[f'Link_{k}']; y = [(o.matrix_world @ v.co).y for v in o.data.vertices]; d = sum(layout.LINKS[k][1:3]) / 2 - (min(y) + max(y)) / 2; o.location.y += d; bpy.data.objects[f'Lamp_{k}'].location.y += d
    o = bpy.data.objects['Street_furniture']; me = o.data; b = bmesh.new(); b.from_mesh(me); W = o.matrix_world; ok = {i for i, m in enumerate(me.materials) if m and m.name.split('.')[0] in ('pipew', 'metald', 'metaly')}; D = []
    for q in b.faces:
        if q.material_index not in ok: continue
        c = W @ q.calc_center_median()
        if 11.4 < abs(c.x) < 11.85 and c.z < 1.0 and any(s * c.x > 0 and y0 - .35 < c.y < y1 + .35 for s, y0, y1 in RAILS): D.append(q)
    bmesh.ops.delete(b, geom=D, context='FACES'); b.to_mesh(me); b.free(); b = C.CB(); [life.rail(b, *r) for v in RAILS.values() for r in v]; b.build('Street_rails', bpy.data.collections['Shops'], 40).lightgroup = 'city'; print('[fronts] rails', len(D))


# ---------------------------------------------------------------- the room comes in
def verts(o, test, do):
    for v in o.data.vertices:
        if test(v.co): v.co = do(v.co.copy())
def drop(o, test):
    b = bmesh.new(); b.from_mesh(o.data); F = [f for f in b.faces if all(test(v.co) for v in f.verts)]; bmesh.ops.delete(b, geom=F, context='FACES'); b.to_mesh(o.data); b.free()
def stain(m, path):
    """The page's own picture, multiplied into whatever colour the surface has."""
    m = m.copy(); t = m.node_tree; img = bpy.data.images.load(path); uv = t.nodes.new('ShaderNodeUVMap'); x = t.nodes.new('ShaderNodeTexImage'); x.image = img; x.extension = 'EXTEND'; t.links.new(uv.outputs[0], x.inputs[0])
    for n in list(t.nodes):
        i = {'BSDF_PRINCIPLED': 'Base Color', 'EMISSION': 'Color', 'BSDF_TRANSLUCENT': 'Color', 'BSDF_DIFFUSE': 'Color'}.get(n.type)
        if not i: continue
        s = n.inputs[i]; q = t.nodes.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY'
        if s.is_linked: t.links.new(s.links[0].from_socket, q.inputs[0])
        else: q.inputs[0].default_value = s.default_value[:3]
        t.links.new(x.outputs[0], q.inputs[1]); t.links.new(q.outputs[0], s)
    return m
def bring(k, name):
    """Loads the room and opens it towards the street."""
    street = {m.name: m for m in bpy.data.materials}; mats(); importlib.import_module(f'rooms.{name}').own(); SH.mats(); fresh = dict(C.MT); before = set(bpy.data.materials)
    with bpy.data.libraries.load(f'{ROOT}/.work/room_{name}_{VIEW}.blend') as (a, b): b.objects = list(a.objects)
    room = [o for o in b.objects if o and o.type in ('MESH', 'LIGHT')]; [k.col.objects.link(o) for o in room]; own = {re.sub(r'\.\d{3}$', '', m.name): m for m in bpy.data.materials if m not in before}; C.MT.clear(); C.MT.update(street | fresh | own)
    if name == 'station':      # the page draws the train and the rain on two panes: from the street they are not there, and the still rain is
        for o in [o for o in room if o.name.startswith(('Live_track', 'Live_wall'))]: room.remove(o); bpy.data.objects.remove(o)
        for o in room: o.hide_render &= not o.name.startswith('rain')
    f = LOT[name][3]; cam = Vector(layout.CAMS[f'{name}_{VIEW}']['loc']); x0, x1 = span(name)
    def closer(test, ax, to):      # the view out of a window: closer, and exactly as large from where the walk ends
        for o in room:
            if o.type == 'MESH' and any(m and m.name.startswith('outside') for m in o.data.materials) and name != 'station':
                s = lambda v: cam + (v - cam) * ((to - cam[ax]) / (far - cam[ax])); far = max((v.co[ax] for v in o.data.vertices if test(v.co)), key=abs, default=None)
                if far is not None: verts(o, test, s)
    for o in room:
        n = o.name.split('.')[0]
        if name == 'post' and n == 'shell': verts(o, lambda v: v.y < -1.9, lambda v: Vector((v.x, f + .2, v.z)))
        if name == 'station' and n in ('ground', 'line', 'tracks', 'roof'): verts(o, lambda v: v.y < -4.6, lambda v: Vector((v.x, -4.6, v.z)))
        if name == 'station' and n == 'tracks': verts(o, lambda v: 10.9 < v.x < 11.4 and v.y < -1, lambda v: Vector((v.x, -1, v.z)))      # the school's classroom begins there
        if name == 'station' and n == 'rain': drop(o, lambda v: v.x > 8.4 and v.y < 0)
        if name == 'workshop' and n == 'walls': drop(o, lambda v: v.y < -2.3); verts(o, lambda v: v.y < -2.3, lambda v: Vector((v.x, f + .2, v.z))); verts(o, lambda v: v.x > 3.2, lambda v: Vector((3.2, v.y, v.z)))
        if name == 'school' and n == 'shell': drop(o, lambda v: v.y < -6.4)
        if name == 'school' and n in ('shell', 'window_wall', 'glass', 'side'): verts(o, lambda v: v.y < -6.35 and v.x > -3, lambda v: Vector((v.x, -6.35, v.z)))
        if name in ('raytracing', 'onebrc') and n == 'walls': verts(o, lambda v: v.y < -2.6, lambda v: Vector((v.x, f + .2, v.z))); verts(o, lambda v: abs(v.x) > 2.05, lambda v: Vector((math.copysign(2.05, v.x), v.y, v.z)))
        if name == 'jobs' and n == 'walls': verts(o, lambda v: v.y < -2.9, lambda v: Vector((v.x, f + .2, v.z)))
        if name == 'jobs' and n in ('walls', 'wainscot'): verts(o, lambda v: abs(v.x) > 2.85, lambda v: Vector((math.copysign(2.85, v.x), v.y, v.z)))
    if name == 'workshop': closer(lambda v: v.y > 5.5, 1, 1.5)
    if name == 'jobs': closer(lambda v: v.y > 6.5, 1, 2.0)
    if name == 'school': closer(lambda v: v.x < -5, 0, -1.75)
    for o in room:      # what the screens and papers show
        m = re.match(r'Live_(\w+)', o.name)
        if m and m[1] in SHOWN[name]:
            p = f'{ROOT}/.work/out/surf_{name}_{"desk" if VIEW == "land" else "phone"}_{m[1]}.png'; i = next((i for i, q in enumerate(o.data.materials) if q.name.startswith('live')), 0); o.data.materials[i] = stain(o.data.materials[i], p)
    return street
def settle(k, name, street):
    """Room coordinates become street coordinates, for shapes and for everything drawn from positions."""
    M = matrix(name); rot = M.to_euler().z; used = {s.material for o in k.col.objects for s in o.material_slots if s.material}
    for m in used:
        if m in street.values(): continue
        m.cycles.emission_sampling = 'NONE'; t = m.node_tree
        for l in [l for l in t.links if l.from_node.type == 'NEW_GEOMETRY' and l.from_socket.name == 'Position']:
            q = t.nodes.new('ShaderNodeMapping'); q.vector_type = 'TEXTURE'; q.inputs['Location'].default_value = M.translation; q.inputs['Rotation'].default_value = (0, 0, rot); s, p = l.to_socket, l.from_socket; t.links.new(p, q.inputs['Vector']); t.links.new(q.outputs[0], s)
    bpy.context.view_layer.update()
    for o in k.col.objects: o.matrix_world = M @ o.matrix_world; o.lightgroup = name
    print(f'[fronts] {name}: {len(k.col.objects)} parts, {sum(o.type == "LIGHT" for o in k.col.objects)} lamps')


# ---------------------------------------------------------------- shared parts
def bx(k, m, *Q): b = k.b; b.M = Matrix(); [b.bx(*q, m) for q in Q]
def piers(k, x0, x1, f, H, m='concd', w=.22, head=True):
    bx(k, m, (x0, x0 + w, f, f + .35, 0, TOP), (x1 - w, x1, f, f + .35, 0, TOP), *([(x0, x1, f, f + .30, H, TOP)] if head else [])); k.done('piers')
def wall(k, x0, x1, y0, y1, z0, z1, m, holes=()):
    """A wall across the room, y0..y1 thick, with openings (x, x, z, z)."""
    X = sorted({x0, x1, *(h[0] for h in holes), *(h[1] for h in holes)}); b = k.b; b.M = Matrix()
    for a, c in zip(X, X[1:]):
        Z = [z0]; [Z.extend((h[2], h[3])) for h in sorted((h for h in holes if h[0] <= a and h[1] >= c), key=lambda h: h[2])]; Z.append(z1); [b.bx(a, c, y0, y1, p, q, m) for p, q in zip(Z[::2], Z[1::2]) if q - p > 1e-4]
def goose(k, x, y, z, out=.55, power=14, c=(1, .74, .46), glowing='lampw', shade='enamel2'):
    """A lamp on a bent arm over a sign."""
    b = k.b; b.M = Matrix(); sweep(b, [(x, y, z), (x, y - out * .5, z + .26), (x, y - out, z + .10)], .011, 'iron', 8, 6); lathe(b, T(x, y - out, z - .04, 0, 24), [(.030, .14), (.045, .10), (.13, .02), (.135, 0), (.125, .002), (.04, .085), (0, .09)], shade, 28); lathe(b, T(x, y - out, z - .025, 0, 24), [(0, 0), (.035, .010), (.040, .035), (0, .06)], glowing, 16); k.done('goose', smooth=45); k.lamp((x, y - out - .01, z - .06), (x, y, z - .75), power, c, .16, kind='AREA', glossy=False)
def poster(k, F, w, h, m): b = k.b; b.M = F; b.nquad((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2), m)
def notice(k, F, w, h, c, big, small=(), ink='silkk', seed=0):
    """A sheet of paper with real words, taped at its corners."""
    b = k.b; b.M = F; i0 = len(b.v); r = random.Random(round(F.translation.x * 997 + F.translation.y * 577 + F.translation.z * 1371)); sheet(b, w, h, c); n = len(big); v = not small and not big.isascii() and h > w * 1.3; s = min(w * .74, h * .80 / (n * 1.1)) if v else min(h * .34, w * .86 / C.text_w(big, .012)); C.text(b, big, (0, -.0012, 0 if v and not small else h * .20 if not v else h * .06), (1, 0, 0), (0, 0, 1), s, ink, v, .012)
    for i, t in enumerate(small): C.text(b, t, (0, -.0012, -h * (.10 + .15 * i) if not v else -h * .44), (1, 0, 0), (0, 0, 1), min(h * .10, w * .84 / C.text_w(t)), ink)
    curl(b, i0, h, h * r.uniform(.015, .055), r)
    for x in (-1, 1): b.bx(x * w / 2 - .018, x * w / 2 + .018, -.0016, -.0008, h / 2 - .012, h / 2 + .014, 'tape')


# ---------------------------------------------------------------- post office: bamboo lattice, cloth curtain, red postbox
def post(k, P):
    f = LOT['post'][3]; x0, x1 = span('post'); plastic('indigo', (.018, .040, .115), .9, grain=.5); plastic('dye', (.62, .58, .50), .9); plastic('vermil', (.52, .022, .012), .26, coat=.8, dirt=.45); plastic('tape', (.62, .58, .42), .4); r = random.Random(4)
    m, g = C.material('paperg'); z = g.xyz(g.pos())[2]; n = g.noise(g.pos(), 40, 4, .7); g.out(g.n('Emission', {'Color': (1, .54, .20), 'Strength': g.m('MULTIPLY', g.rng(z, .3, 2.2, .10, .36), g.rng(n, .35, .65, .86, 1.08))}).outputs[0]); C.MT['paperg'] = m
    piers(k, x0, x1, f, 3.02, 'concd', .16); D = .95; E = x1 - .16; b = k.b; b.M = Matrix()
    bx(k, 'concw', (-E, -D - .06, f, f + .24, 0, .20), (D + .06, E, f, f + .24, 0, .20), (-D - .06, D + .06, f - .32, f + .30, -.02, .035)); bx(k, 'clay', (-E, E, f + .05, f + .22, 2.42, 3.02)); k.done('front_base', .006)
    for s in (-1, 1):      # each side of the door: split poles below, glowing paper behind a lattice above
        a, c = sorted((s * (D + .10), s * (E - .08))); n = round((c - a) / .066); b = k.b
        for i in range(n + 1): pole(P, b, a + (c - a) * i / n, f + .085, .20, .86, .033, 'bamz', 200 + i + 50 * s, 16)
        k.done('front_split', smooth=50); b = k.b; b.M = Matrix(); b.quad((a, f + .15, .90), (c, f + .15, .90), (c, f + .15, 2.36), (a, f + .15, 2.36), 'paperg'); [b.bx(x - .014, x + .014, f + .095, f + .135, .90, 2.36, 'lamz') for x in np.linspace(a, c, 6)]; [b.bx(a, c, f + .10, f + .13, z - .011, z + .011, 'lamx') for z in (1.26, 1.63, 2.0)]; k.done('front_paper', .002); b = k.b
        for i in range(round((c - a) / .105) + 1): pole(P, b, a + .105 * i, f + .055, .90, 2.36, .0145, 'susz', 300 + i + 50 * s, 12, .30)
        k.done('front_bars', smooth=50)
    b = k.b
    for x in (-E + .03, -D - .02, D + .02, E - .03): P.pole(b, (x, f + .02, .03), (x, f + .02, 3.0), .056, 'susz', int(x * 31) % 97, .36, 'nodes', bloom=False, n=30)
    for z, q in ((.88, .030), (2.39, .042)):
        for a, c in (((-E, -D), (D, E)) if z < 1 else ((-E, E),)): P.pole(b, (a, f - .035, z), (c, f - .035, z), q, 'susx', int(z * 50), .34, 'nodes', bloom=False, n=26)
    k.done('front_posts', smooth=50); b = k.b; [P.bind(b, (x, f - .012, z), .056, .036, 6, .0042) for x in (-E + .03, -D - .02, D + .02, E - .03) for z in (.88, 2.39)]; k.done('front_cord', smooth=60)
    for s in (-1, 1):      # two sliding doors, pushed open
        a, c = sorted((s * .56, s * (D + .32))); y = f + (.17 if s < 0 else .215); b = k.b; b.M = Matrix(); [b.bx(p, q, y, y + .034, .035, 2.30, 'lamdz') for p, q in ((a, a + .055), (c - .055, c))]; [b.bx(a, c, y, y + .034, p, q, 'lamd') for p, q in ((.035, .17), (.78, .84), (2.24, 2.30))]; b.bx(a, c, y + .012, y + .022, .17, .78, 'lamdz'); [b.bx(x - .009, x + .009, y + .004, y + .028, .84, 2.24, 'lamdz') for x in np.arange(a + .10, c - .06, .048)]; b.nquad((a, y + .031, .84), (c, y + .031, .84), (c, y + .031, 2.24), (a, y + .031, 2.24), 'sh_pane'); k.done('door_leaf', .002)
    # the curtain hangs from its own pole, in four pieces
    b = k.b; P.pole(b, (-1.04, f - .12, 2.27), (1.04, f - .12, 2.27), .019, 'bamx', 9, .30); w = 1.92 / 4
    for i in range(4):
        a = -.96 + w * i; q = lambda x, z, i=i: f - .12 + (.010 + .052 * (2.26 - z)) * (math.sin(x * 17 + i * 1.7) + .45 * math.sin(x * 37 + i * 2.9 + 2.2 * (2.26 - z))) + .035 * (2.26 - z) * math.sin(i * 2.1 + 1); X = np.linspace(a + .008, a + w - .008, 41); Z = np.linspace(1.72 + .01 * (i % 2), 2.255, 9); b.M = Matrix(); b.loft([[(x, q(x, z), z) for x in X] for z in Z], 'indigo', False); xc = a + w / 2; drape(b, '〒郵便局'[i], (xc, 0, 1.985), .36, 'dye', lambda x, z, q=q: q(x, z) - .0025, bold=BRUSH)
    k.done('curtain', smooth=60)
    # a little roof of split poles over the door side of the pavement
    b = k.b; b.M = Matrix(); e = .92; zz = lambda y: 2.72 + (y - (f - e)) * .36
    for i in range(round((E * 2) / .078) + 1): x = -E + .02 + .078 * i; pole2(P, b, (x, f - e - r.uniform(0, .03), zz(f - e)), (x, f + .02, zz(f + .02)), .038, 'bamz', 400 + i)
    k.done('eave', smooth=50); b = k.b; [P.pole(b, (-E, y, zz(y) - .068), (E, y, zz(y) - .068), .030, 'susx', 70 + i, .33, 'nodes', bloom=False) for i, y in enumerate((f - e + .12, f - .16))]; b.M = Matrix(); [b.tube((x, f - .02, 2.44), (x, f - e + .14, zz(f - e + .14) - .08), .020, 10, 'lamd') for x in (-E + .1, -D - .05, D + .05, E - .1)]; k.done('eave_beams', smooth=50); b = k.b; b.M = Matrix(); drops(b, (-E, f - e - .012, zz(f - e) - .040), (E, f - e - .012, zz(f - e) - .040), step=.05, seed=3); k.done('eave_drops', smooth=60)
    # the name on a plank, under two small lamps
    b = k.b; b.M = Matrix(); b.bx(-1.75, 1.75, f - .07, f - .01, 3.30, 3.98, 'lamd'); [b.bx(p, q, f - .085, f - .005, u, v, 'lamdz') for p, q, u, v in ((-1.80, -1.75, 3.25, 4.03), (1.75, 1.80, 3.25, 4.03), (-1.75, 1.75, 3.25, 3.30), (-1.75, 1.75, 3.98, 4.03))]; k.done('plank', .002); b = k.b; b.M = Matrix(); wr = lambda s, x, z, h, m, d, **q: raised(b, s, (x, f - .070, z), (1, 0, 0), (0, 0, 1), h, m, d, **q); wr('朧郵便局', -.42, 3.65, .54, 'gilt', .014, bold=BRUSH, track=.06); wr('〒', 1.26, 3.71, .30, 'vermil', .014, bold=.02); wr('POST OFFICE', 1.26, 3.44, .088, 'gilt', .006, bold=.01); k.done('plank_letters', smooth=30); [goose(k, x, f - .02, 4.02, .50, 9) for x in (-1.0, 1.0)]
    M_ = T(-1.42, f - .52, 2.23, 25); P.lantern(k, M_, .165, .43, '〒', .17); k.lamp((-1.42, f - .52, 1.92), (0, 0, 0), 7, (1, .62, .30), .07, kind='POINT', glossy=False)
    # the old round postbox
    b = k.b; B = T(1.62, f - .50, 0); lathe(b, B, [(0, 0), (.235, 0), (.235, .10), (.205, .13), (.198, .16), (.198, 1.13), (.225, 1.145), (.230, 1.175), (.205, 1.20), (.200, 1.24), (.150, 1.325), (.050, 1.365), (.030, 1.39), (0, 1.40)], 'vermil', 56); b.M = B; b.bx(-.105, .105, -.217, -.18, 1.00, 1.075, 'vermil'); b.bx(-.082, .082, -.219, -.19, 1.022, 1.052, 'black'); b.bx(-.085, .085, -.206, -.18, .30, .62, 'vermil'); b.bx(.055, .068, -.214, -.20, .44, .49, 'brass2'); b.bx(-.075, .075, -.2055, -.18, .70, .92, 'dye'); C.text(b, '郵便', (0, -.2075, .855), (1, 0, 0), (0, 0, 1), .068, 'inkred', bold=.012); [b.bx(-.055, .055, -.2065, -.2055, z, z + .006, 'silkk') for z in (.735, .755, .775, .795)]; k.done('postbox', .004, smooth=40)
    for x, y, q, s in ((-2.35, f - .42, 2.5, 3), (2.45, f - .38, 2.2, 5)): P.potted(k, T(x, y, 0) @ Matrix.Scale(q, 4), .66, s, 7)
    # inside, on the way to the counter: a writing shelf, parcels, a bench
    b = k.b; b.M = Matrix(); [b.quad((s * 2.58, f + .2, 0), (s * 2.58, 1.9, 0), (s * 2.58, 1.9, .84), (s * 2.58, f + .2, .84), 'lamdz') for s in (-1, 1)]
    for s in (-1, 1):
        for i in range(26): y = f + .30 + .072 * i; P.pole(b, (s * 2.565, y, 0), (s * 2.565, y, .86), .034, 'bamz', 500 + i, .26, n=12)
        P.pole(b, (s * 2.55, f + .22, .87), (s * 2.55, -.35, .87), .026, 'susz', 9, .33, 'nodes', bloom=False)
    k.done('side_split', smooth=50); b = k.b; b.M = Matrix(); b.bx(-2.56, -2.16, f + .5, -.75, .99, 1.025, 'lamx'); [b.bx(-2.54, -2.20, y, y + .035, .86, .99, 'lamd') for y in (f + .7, -1.0)]; b.bx(2.10, 2.54, f + .5, -.75, .42, .455, 'lamx'); [b.bx(2.14, 2.50, y, y + .04, 0, .42, 'lamdz') for y in (f + .62, -.95)]; b.bx(-2.57, -2.555, f + .7, -1.0, 1.35, 2.05, 'lamd'); k.done('side_wood', .005)
    b = k.b; [notice(k, T(-2.552, y, z, 90), w, h, c, t, q, i) for y, z, w, h, c, t, q, i in ((-2.05, 1.72, .30, .42, 'paperw', '年賀はがき', ('NEW YEAR CARDS', '発売中'), 'inkred'), (-1.70, 1.76, .24, .34, 'envb', '速達', ('EXPRESS',), 'silkk'), (-1.36, 1.70, .28, .40, 'paperw', '料金表', ('手紙 110円', 'はがき 85円'), 'silkk'))]; k.done('side_bills')
    for s in (-1, 1): b = k.b; P.pole(b, (s * 2.545, f + .22, 2.18), (s * 2.545, .2, 2.18), .024, 'susz', 60 + s, .33, 'nodes', bloom=False); P.pole(b, (s * 2.545, f + .22, 2.74), (s * 2.545, .2, 2.74), .030, 'susz', 63 + s, .33, 'nodes', bloom=False); [P.pole(b, (s * 2.55, y, .87), (s * 2.55, y, 2.74), .026, 'susz', 66 + s + i, .30, 'nodes', bloom=False) for i, y in enumerate((-2.62, -.42))]
    k.done('side_poles', smooth=50); b = k.b      # poles where the clay needs them, and on the right what every old post office has: a clock, a scroll, the round's bag on its peg
    X = 2.560; F_ = T(X, -1.62, 1.66, -90); b.M = F_; b.bx(-.17, .17, -.004, .0, -.44, .44, 'dye'); b.bx(-.125, .125, -.0050, -.004, -.32, .30, 'paperw'); [C.text(b, c_, (0, -.0062, .252 - .137 * i), (1, 0, 0), (0, 0, 1), .125, 'silkk', bold=BRUSH) for i, c_ in enumerate('一筆啓上')]; [b.tube((-.195, -.004, z), (.195, -.004, z), .011, 14, 'lamd') for z in (-.44, .44)]; k.done('scroll', smooth=40)
    b = k.b; b.M = F_ = T(X, -.86, 1.70, -90); b.bx(-.13, .13, -.09, .0, -.30, .22, 'lamdz'); b.bx(-.15, .15, -.10, .0, .22, .245, 'lamd'); b.bx(-.14, .14, -.095, .0, -.32, -.30, 'lamd'); k.done('wall_clock', .004); b = k.b; b.M = F_; Z_ = F_ @ Matrix.Translation((0, -.091, .085)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, Z_, [(.105, 0), (.105, .012), (.096, .016), (.092, .004)], 'brass2', 44); lathe(b, Z_, [(.093, .003), (0, .003)], 'paperw', 44); b.M = F_
    for i in range(12): t = math.tau * i / 12; b.tube((.080 * math.sin(t), -.0945, .085 + .080 * math.cos(t)), (.068 * math.sin(t), -.0945, .085 + .068 * math.cos(t)), .0022 if i % 3 else .0036, 6, 'silkk')
    for t, L_, q in ((-52, .046, .0040), (54, .070, .0028)): t = math.radians(t); b.tube((0, -.097, .085), (L_ * math.sin(t), -.097, .085 + L_ * math.cos(t)), q, 8, 'silkk')
    b.bx(-.075, .075, -.0915, -.089, -.27, -.05, 'black'); b.tube((0, -.093, -.05), (.018, -.093, -.19), .0022, 8, 'brass2'); lathe(b, F_ @ Matrix.Translation((.020, -.095, -.205)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, -.003), (.026, 0), (0, .005)], 'brass2', 28); k.done('clock_face', smooth=40)
    b = k.b; b.M = F_ = T(X, -2.28, 1.92, -90); [b.tube((x, 0, 0), (x, -.075, .012), .011, 12, 'lamd') for x in (-.14, .14)]; b.bx(-.24, .24, -.014, 0, -.03, .03, 'lamd'); sweep(b, [(.10, -.045, -.62), (.12, -.050, -.30), (.14, -.055, .016), (.17, -.050, -.30), (.20, -.045, -.62)], .009, 'kraft', 8, 8)
    b.loft([[(.15 + (.155 + e) * math.copysign(abs(math.cos(t)) ** .55, math.cos(t)), -.070 + (.050 + d_) * math.sin(t), z) for t in (math.tau * j / 28 for j in range(28))] for z, e, d_ in ((-.92, -.02, -.012), (-.90, .0, .004), (-.78, .006, .012), (-.62, -.004, .002), (-.60, -.012, -.006))], 'kraft', True, True); b.loft([[(.15 + x, -.128 - .010 * math.sin(math.pi * u), z) for x in np.linspace(-.160, .160, 9)] for u, z in ((0, -.595), (.3, -.64), (.7, -.70), (1, -.745))], 'kraft', False); b.bx(.135, .165, -.140, -.128, -.765, -.725, 'brass2'); C.text(b, '〒', (.15, -.141, -.68), (1, 0, 0), (0, 0, 1), .060, 'inkred', bold=.012); k.done('post_bag', smooth=50)
    from rooms.parts import carton
    for i, (y, z, w, d, h) in enumerate(((-2.0, .455, .34, .26, .22), (-1.62, .455, .26, .24, .16), (-1.98, .675, .24, .20, .14))): carton(k, T(2.20, y, z, 90 + r.uniform(-7, 7)) @ T(0, -.28, 0), w, d, h, 'kraft')
    k.done('side_parcels', .002); P.penpot(k, T(-2.34, -1.3, 1.025)); [P.bundle(k, T(-2.34, y, 1.025, 80), 5) for y in (-1.75, -2.1)]
    for x, y in ((-.95, -1.75), (.95, -1.75)): M_ = T(x, y, 2.33); P.lantern(k, M_, .15, .36, '〒', .15); k.lamp((x, y, 2.05), (0, 0, 0), 15, (1, .72, .42), .07, kind='POINT', glossy=False)
    k.lamp((0, f + .4, 2.35), (0, f - 3, 0), 16, (1, .70, .40), 1.6, .3, glossy=False)
def pole(P, b, x, y, z0, z1, r, m, seed, n, step=.26): P.pole(b, (x, y, z0), (x, y, z1), r, m, seed, step, 'node' if m[0] == 'b' else 'nodes', n=n, bloom=m[0] == 'b')
def pole2(P, b, a, c, r, m, seed): P.pole(b, a, c, r, m, seed, .30, n=12)


# ---------------------------------------------------------------- station: open front, ticket gates, a short passage to the platform
def station(k, S):
    f = LOT['station'][3]; x0, x1 = span('station'); g0, p0, p1 = f + 2.1, f + 3.4, -4.6; W = 1.5; plastic('tape', (.62, .58, .42), .4); glow('ledg', (.10, 1, .30), 5); glow('ledb', (.12, .42, 1), 4); glow('ledr', (1, .06, .03), 4); plastic('flapo', (.62, .14, .02), .35, coat=.3); plastic('gatew', (.50, .51, .50), .32, coat=.4); plastic('tactile', (.55, .34, .02), .6, grain=.3); r = random.Random(7)
    piers(k, x0, x1, f, 2.86, 'gtile', .34); b = k.b; b.M = Matrix(); b.bx(x0 + .34, x1 - .34, f - .02, f + .32, 2.76, 2.86, 'steel'); k.done('lintel', .003)
    # sign: a plain lit band, and the loop itself in neon
    b = k.b; b.M = Matrix(); b.bx(x0 + .1, x1 - .1, f - .20, f, 3.02, 3.92, 'enamel2'); b.nquad((x0 + .14, f - .205, 3.06), (x1 - .14, f - .205, 3.06), (x1 - .14, f - .205, 3.88), (x0 + .14, f - .205, 3.88), 'signw'); b.bx(x0 + .14, x1 - .14, f - .208, f - .205, 3.10, 3.20, 'tealw'); C.text(b, '朧駅', (-.55, f - .210, 3.56), (1, 0, 0), (0, 0, 1), .46, 'ink', bold=.014); C.text(b, 'Oboro Station', (1.35, f - .210, 3.63), (1, 0, 0), (0, 0, 1), .21, 'ink', bold=.012); C.text(b, '環状線  Loop Line', (1.35, f - .210, 3.38), (1, 0, 0), (0, 0, 1), .135, 'ink', bold=.01); k.done('band', .004); b = k.b; b.M = Matrix(); lathe(b, T(-2.18, f - .208, 3.53, 0, 90), [(0, 0), (.32, 0), (.32, .008), (0, .008)], 'bake', 48); b.M = Matrix(); C.ring(b, (-2.18, f - .235, 3.53), (1, 0, 0), (0, 0, 1), .235, .020, 't_cyan', 48); C.ring(b, (-2.18, f - .235, 3.53), (1, 0, 0), (0, 0, 1), .165, .012, 't_amber', 48); k.done('loop'); k.lamp((0, f - .5, 3.5), (0, f - 4, 0), 26, (.80, .96, 1), 4.6, .6, glossy=False)
    # hall
    b = k.b; b.M = Matrix(); q = b.quad; X = x1 - .06
    q((-X, f, 0), (X, f, 0), (X, p0, 0), (-X, p0, 0), 'wetc'); q((-W, p0, 0), (W, p0, 0), (W, p1 + .02, 0), (-W, p1 + .02, 0), 'wetc'); q((-X, p0, 2.86), (X, p0, 2.86), (X, f, 2.86), (-X, f, 2.86), 'duct'); q((-W, p1, 2.70), (W, p1, 2.70), (W, p0, 2.70), (-W, p0, 2.70), 'duct'); q((-X, f + .3, 0), (-X, p0, 0), (-X, p0, 2.86), (-X, f + .3, 2.86), 'gtile'); q((X, p0, 0), (X, f + .3, 0), (X, f + .3, 2.86), (X, p0, 2.86), 'gtile')
    q((-W, p0, 0), (-W, p1, 0), (-W, p1, 2.7), (-W, p0, 2.7), 'gtile'); q((W, p1, 0), (W, p0, 0), (W, p0, 2.7), (W, p1, 2.7), 'gtile'); k.done('hall'); b = k.b; wall(k, -X, X, p0, p0 + .12, 0, 2.86, 'gtile', [(-W, W, 0, 2.70), (-2.72, -1.78, 1.02, 1.92)]); wall(k, -6, 3.2, p1 - .12, p1, 0, 2.98, 'gtile', [(-W, W, 0, 2.70)]); k.done('hall_walls'); b = k.b; b.M = Matrix(); [b.bx(*z, 'enamel2') for z in ((-X, -X + .02, f + .35, p0, 0, .14), (X - .02, X, f + .35, p0, 0, .14), (-W, -W + .015, p0, p1, 0, .14), (W - .015, W, p0, p1, 0, .14))]; [b.bx(a, c, p0 - .03, p0, 2.66, 2.72, 'steel') for a, c in ((-W, W),)]; [b.bx(s * W - .03, s * W + .03, p0 - .03, p0 + .15, 0, 2.7, 'steel') for s in (-1, 1)]; k.done('trim', .003)
    b = k.b; b.M = Matrix()      # the yellow guide strip comes in from the pavement
    b.bx(-.15, .15, f - .1, p1 + .6, .0, .006, 'tactile'); [b.bx(x - .014, x + .014, y, y + .24, .006, .011, 'tactile') for x in (-.105, -.035, .035, .105) for y in np.arange(f - .05, p1 + .5, .30)]; k.done('guide', .002)
    for y in (f + .9, f + 2.6): b = k.b; b.M = Matrix(); [(b.bx(x - .62, x + .62, y - .07, y + .07, 2.80, 2.86, 'vend'), b.tube((x - .58, y, 2.785), (x + .58, y, 2.785), .015, 8, 'tubec')) for x in (-1.6, 0, 1.6)]; k.done('hall_tubes'); [k.lamp((x, y, 2.76), (x, y, 0), 17, (.80, 1, .92), 1.2, .12, glossy=False) for x in (-1.5, 1.5)]
    for y in (p0 + .9, p0 + 2.4): b = k.b; b.M = Matrix(); b.bx(-.09, .09, y - .6, y + .6, 2.64, 2.70, 'vend'); b.tube((0, y - .57, 2.625), (0, y + .57, 2.625), .015, 8, 'tubec'); k.done('pass_tubes').visible_glossy = False; k.lamp((0, y, 2.6), (0, y, 0), 13, (.80, 1, .92), .12, 1.2, glossy=False)
    # gates: four cabinets, three lanes
    for i, x in enumerate((-1.62, -.56, .56, 1.62)):
        w, L, H = .095, .72, .98; yc = g0 + .3; b = k.b; b.M = T(x, yc, 0); b.loft([[(sx * w, sy * (L - .02 * (z > .9)), z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for z in (.10, H - .03, H)], 'gatew', True); b.bx(-w + .01, w - .01, -L + .03, L - .03, 0, .10, 'bake'); b.bx(-w + .008, w - .008, -L + .02, L - .02, H, H + .010, 'bake'); k.done('gate', .014, seg=4); b = k.b; b.M = T(x, yc, 0); b.bx(-w - .002, w + .002, -L * .92, L * .92, .60, .625, 'tealw'); b.bx(-.066, .066, -L - .003, -L + .01, .62, .86, 'bake')
        b.bx(-.040, .040, -L - .005, -L - .002, .76, .78, 'ledg' if i else 'ledr'); [b.tube((s * .040, -L - .004, .77), (.0 if not i else s * .002, -L - .004, .77 + .034 * 1), .006, 6, 'ledg' if i else 'ledr') for s in (-1, 1)]; b.M = T(x, yc - L + .17, H + .011); C.ring(b, (0, 0, .002), (1, 0, 0), (0, 1, 0), .052, .0045, 'ledb', 36); b.M = T(x, yc, 0); b.bx(-.05, .05, .18, .42, H + .010, H + .013, 'smoke'); b.bx(-.036, .036, .24, .30, H + .013, H + .014, 'ledg')
        for s in (-1, 1):
            if 0 <= i + (s > 0) - 1 < 3: a = 78 if abs(x + s) < 1 else 12; b.M = T(x + s * w, yc + .25, .62) @ Matrix.Rotation(math.radians(s * (a if s > 0 else a)), 4, 'Z'); b.bx(*sorted((0, s * .33)), -.012, .012, -.14, .16, 'flapo')
        k.done('gate_parts', .002)
    b = k.b; b.M = Matrix(); b.bx(-1.45, 1.45, g0 - .02, g0 + .12, 2.24, 2.60, 'enamel2'); b.nquad((-1.42, g0 - .023, 2.27), (1.42, g0 - .023, 2.27), (1.42, g0 - .023, 2.57), (-1.42, g0 - .023, 2.57), 'signw'); b.bx(-1.42, 1.42, g0 - .025, g0 - .023, 2.27, 2.31, 'tealw'); C.text(b, '1', (-1.18, g0 - .028, 2.44), (1, 0, 0), (0, 0, 1), .20, 'ink', bold=.014); C.text(b, '環状線', (-.52, g0 - .028, 2.44), (1, 0, 0), (0, 0, 1), .17, 'ink', bold=.012); C.text(b, 'Loop Line', (.42, g0 - .028, 2.44), (1, 0, 0), (0, 0, 1), .13, 'ink', bold=.012)
    b.tube((1.20, g0 - .027, 2.36), (1.20, g0 - .027, 2.52), .011, 8, 'ink'); [b.tube((1.20 + s * .06, g0 - .027, 2.46), (1.20, g0 - .027, 2.525), .011, 8, 'ink') for s in (-1, 1)]; [b.tube((x, g0 + .05, 2.6), (x, g0 + .05, 2.86), .012, 10, 'steel') for x in (-1.2, 1.2)]; k.done('gate_sign', .003)
    # the clerk's window on the left, blind half down; ticket machines on the right under the fare board
    b = k.b; b.M = Matrix(); y = p0; b.bx(-2.80, -1.70, y - .05, y + .02, .96, 1.02, 'steel'); [b.bx(*z, 'steel') for z in ((-2.76, -2.72, y - .03, y + .06, 1.0, 1.96), (-1.78, -1.74, y - .03, y + .06, 1.0, 1.96), (-2.76, -1.74, y - .03, y + .06, 1.92, 1.96))]; b.nquad((-2.72, y + .02, 1.02), (-1.78, y + .02, 1.02), (-1.78, y + .02, 1.92), (-2.72, y + .02, 1.92), 'sh_pane'); [b.quad((-2.72, y + .05, z), (-1.78, y + .05, z), (-1.78, y + .068, z + .020), (-2.72, y + .068, z + .020), 'vend') for z in np.arange(1.42, 1.92, .024)]; b.quad((-3.0, y + 1.15, .4), (-1.57, y + 1.15, .4), (-1.57, y + 1.15, 2.3), (-3.0, y + 1.15, 2.3), 'gtile'); k.done('clerk', .002); k.lamp((-2.42, y + .18, 1.93), (-2.18, y + .45, 1.2), 9, (1, .80, .55), .10, glossy=False); life.ME.setdefault('in_c', next(o.data for o in bpy.data.objects if o.name.startswith('who_in_c'))); life.place(k.col, 'in_c', -2.18, y + .66, 0, 0)
    b = k.b; b.M = Matrix(); C.text(b, '窓口', (-2.25, y - .012, 2.16), (1, 0, 0), (0, 0, 1), .17, 'silk', bold=.012); C.text(b, 'きっぷ', (2.24, y - .012, 2.62), (1, 0, 0), (0, 0, 1), .14, 'silk', bold=.012); b.bx(1.66, 2.82, y - .05, y, 1.72, 2.50, 'enamel2'); poster(k, T(2.24, y - .053, 2.11), 1.10, .72, 'fares'); k.done('fares_board', .002)
    for x in (1.97, 2.52):
        b = k.b; b.M = T(x, y, 0); b.bx(-.25, .25, -.10, 0, .52, 1.62, 'steel'); b.bx(-.21, .21, -.112, -.10, 1.02, 1.36, 'bake'); poster(k, T(x, y - .114, 1.19), .38, .30, 'fareui'); b.M = T(x, y, 0); [b.bx(p, q, -.114, -.10, u, v, m) for p, q, u, v, m in ((-.20, -.06, 1.42, 1.50, 'bake'), (.02, .20, 1.40, 1.52, 'tealw'), (-.19, .19, .62, .74, 'black'), (.06, .19, .80, .96, 'bake'), (.10, .15, .90, .92, 'ledg'), (-.19, -.02, .80, .94, 'steel'))]; k.done('ticket', .004)
    for s in (-1, 1): [(poster(k, T(s * (W - .012), y_, 1.45, -90 * s), .62, .88, m)) for y_, m in ((p0 + .85, 'poster2' if s < 0 else 'poster1'), (p0 + 1.95, 'poster3' if s < 0 else 'poster2'))]; k.b.M = Matrix(); [k.b.bx(*sorted((s * W, s * (W - .010))), y_ - .34, y_ + .34, .98, 1.92, 'steel') for y_ in (p0 + .85, p0 + 1.95)]; k.done('bills')
    b = k.b; b.M = Matrix()      # the folding grille, pushed aside for the night's last trains
    for i in range(9): x = x0 + .36 + .035 * i; b.bx(x - .006, x + .006, f + .10, f + .14, 0, 2.76, 'steel')
    [b.tube((x0 + .36, f + .12, z), (x0 + .64, f + .12, z + (.25 if i % 2 else -.25)), .005, 6, 'steel') for i, z in enumerate(np.arange(.4, 2.6, .28))]; k.done('grille')


# ---------------------------------------------------------------- workshop: a roller shutter half up
def workshop(k, W):
    f = LOT['workshop'][3]; x0, x1 = span('workshop'); H = 2.62; a, c = -1.72, 2.02; SH_ = 1.92; from rooms import parts as Q; r = random.Random(11); plastic('tape', (.62, .58, .42), .4); plastic('signb', (.030, .070, .085), .42, dirt=.7, grain=.2); plastic('letw', (.58, .53, .42), .6, dirt=.6); plastic('tv', (.055, .045, .038), .4, grain=.3); plastic('tvs', (.23, .22, .20), .42, grain=.2)
    piers(k, x0, x1, f, 3.02, 'concd', .24); bx(k, 'concd', (a - .20, a, f, f + .35, 0, 3.02), (c, c + .20, f, f + .35, 0, 3.02)); k.done('piers2')
    # shutter: box, rails, slats down to eye height, a bar with its lock
    b = k.b; b.M = Matrix(); b.bx(a, c, f, f + .35, H + .04, 3.02, 'concd'); [b.bx(p, q, f + .10, f + .24, 0, H, 'metal') for p, q in ((a, a + .05), (c - .05, c))]; n = int((H - SH_) / .075) + 1
    for i in range(n): z = SH_ + .07 + .075 * i; b.loft([[(x, y, zz) for x in (a + .04, c - .04)] for y, zz in ((f + .185, z), (f + .158, z + .012), (f + .150, z + .037), (f + .158, z + .063), (f + .185, z + .075))], 'shutter', False)
    b.bx(a + .04, c - .04, f + .14, f + .20, SH_, SH_ + .075, 'metalw'); [b.bx(x - .05, x + .05, f + .11, f + .14, SH_ + .02, SH_ + .055, 'metald') for x in (-.6, .95)]; k.done('shutter', smooth=40); b = k.b; b.M = Matrix(); C.text(b, '電脳工房', (.15, f + .143, 2.36), (1, 0, 0), (0, 0, 1), .30, 'letw', bold=.02); k.done('shutter_word')
    b = k.b; b.M = Matrix(); b.bx(a, c, f - .30, f + .34, -.02, .022, 'concw'); b.bx(a, c, f + .15, f + .19, .022, .028, 'steel'); [b.bx(a + .05, c - .05, f - .22 + .05 * i, f - .20 + .05 * i, .022, .0245, 'black') for i in range(3)]; k.done('sill', .004)
    # the roll sits inside the wall, behind four riveted plates; a drip edge, and the box with the key switch
    b = k.b; b.M = Matrix(); P = np.linspace(a + .04, c - .04, 5); [b.bx(p + .003, q - .003, f - .010, f, H + .085, 2.965, 'metalg') for p, q in zip(P, P[1:])]; [b.bx(p + .06, q - .06, f - .014, f - .010, z, z + .012, 'metalg') for p, q in zip(P, P[1:]) for z in (H + .135, 2.905)]; k.done('shutter_plates', .003); b = k.b; b.M = Matrix()
    [lathe(b, T(x, f - .010, z) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(.0085, 0), (.0075, .003), (.004, .005), (0, .0055)], 'metald', 14) for p, q in zip(P, P[1:]) for x in np.linspace(p + .030, q - .030, 6) for z in (H + .108, 2.942)]; b.M = Matrix(); b.bx(a, c, f - .035, f + .10, H + .034, H + .042, 'metald'); b.bx(a, c, f - .035, f - .031, H + .015, H + .042, 'metald'); drops(b, (a, f - .033, H + .015), (c, f - .033, H + .015), step=.05, seed=5); k.done('shutter_rivets')
    b = k.b; b.M = Matrix(); b.bx(c + .055, c + .145, f - .045, f, 1.16, 1.32, 'metalw'); k.done('key_box', .005); b = k.b; b.M = Matrix(); lathe(b, T(c + .10, f - .045, 1.20) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(.013, 0), (.013, .004), (.006, .005), (0, .003)], 'chrome2', 24); [lathe(b, T(c + .10, f - .045, z) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(.011, 0), (.010, .006), (0, .007)], m, 20) for z, m in ((1.285, 'redp'), (1.245, 'greenp'))]; b.wire([(c + .10, f - .015, 1.32), (c + .10, f - .015, 3.0)], .010, 12, 'metald'); k.done('key_parts', smooth=45); import stock; stock.workshop(k, f, VIEW)
    # painted name board with two lamps
    b = k.b; b.M = Matrix(); b.bx(x0 + .3, x1 - .3, f - .08, f, 3.16, 3.92, 'signb'); k.done('board', .004); b = k.b; b.M = Matrix(); raised(b, '修理 承ります', (-1.10, f - .080, 3.55), (1, 0, 0), (0, 0, 1), .36, 'letw', .010, bold=.014); raised(b, 'REPAIRS & NEURAL NETS', (1.62, f - .080, 3.54), (1, 0, 0), (0, 0, 1), .155, 'letw', .008, bold=.012); k.done('board_letters', smooth=30); [goose(k, x, f - .02, 3.95, .52, 13) for x in (-1.5, 1.7)]
    # the window on the left: old televisions stacked, each stuck on a digit
    b = k.b; b.M = Matrix(); p, q = x0 + .24, a - .20; wall(k, p, q, f + .05, f + .20, 0, 3.02, 'signb', [(p + .04, q - .04, .55, 2.45)]); b.nquad((p, f + .10, .55), (q, f + .10, .55), (q, f + .10, 2.45), (p, f + .10, 2.45), 'sh_pane'); k.done('tv_window', .003); b = k.b; b.M = Matrix(); b.bx(p, q, f + .2, f + .75, .50, .55, 'ply'); b.quad((p, f + .78, .5), (q, f + .78, .5), (q, f + .78, 2.6), (p, f + .78, 2.6), 'black'); k.done('tv_shelf'); xm = (p + q) / 2
    for i, (dx, z, w, h, t) in enumerate(((-.21, .56, .44, .37, 3), (.25, .56, .40, .34, 7), (.0, .94, .58, .47, 4), (-.24, 1.42, .38, .33, 9), (.21, 1.42, .44, .38, 1))):
        F = T(xm + dx, f + .27 + r.uniform(0, .04), z, r.uniform(-5, 5)); b = k.b; b.M = F; b.bx(-w / 2, w / 2, .012, .40, 0, h, ('tv', 'tvs', 'signb')[i % 3]); b.bx(-w / 2 + .02, w / 2 - .02, -.002, .014, .02, h - .02, 'bake'); u = w * .62; k.done('tv', .012, seg=3); b = k.b; b.M = F; x_ = -w * .08; s = (h - .10) / 2; cx, cy = 105 + 124 * (i * 3 % 7), 123 + 126 * t; u0, u1, v0, v1 = (cx - 72) / 956, (cx + 72) / 956, 1 - (cy + 61) / 1360, 1 - (cy - 61) / 1360; b.face(b.verts([(x_ - s * 1.18, -.006, h / 2 - s), (x_ + s * 1.18, -.006, h / 2 - s), (x_ + s * 1.18, -.006, h / 2 + s), (x_ - s * 1.18, -.006, h / 2 + s)]), f'crt{i % 2}', [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]); [knob(b, F, w * .42, z_, .013, .012, 30 * j) for j, z_ in enumerate((h * .70, h * .52))]; k.done('tv_face')
    k.lamp((xm, f - .05, 1.3), (xm, f - 3, .4), 5, (.42, .74, 1), .8, 1.4, glossy=False)
    # right: a side door with wired glass, parcels waiting beside it
    b = k.b; b.M = Matrix(); p, q = c + .20, x1 - .24; m_ = (p + q) / 2; b.bx(p, q, f + .10, f + .16, 0, 2.2, 'metalg'); [b.bx(*z, 'metalg') for z in ((p, p + .05, f + .06, f + .12, 0, 2.2), (q - .05, q, f + .06, f + .12, 0, 2.2), (p, q, f + .06, f + .12, 2.14, 2.2))]      # frame proud of the leaf
    [b.bx(*z, 'metalg') for z in ((p + .13, q - .13, f + .085, f + .10, 1.10, 1.15), (p + .13, q - .13, f + .085, f + .10, 1.90, 1.95), (p + .13, p + .17, f + .085, f + .10, 1.15, 1.90), (q - .17, q - .13, f + .085, f + .10, 1.15, 1.90))]; b.nquad((p + .17, f + .097, 1.15), (q - .17, f + .097, 1.15), (q - .17, f + .097, 1.90), (p + .17, f + .097, 1.90), 'warmp'); [b.bx(x - .0007, x + .0007, f + .0955, f + .0965, 1.15, 1.90, 'metald') for x in np.arange(p + .19, q - .17, .025)]; [b.bx(p + .17, q - .17, f + .0955, f + .0965, z - .0007, z + .0007, 'metald') for z in np.arange(1.17, 1.90, .025)]
    b.bx(p + .06, q - .06, f + .094, f + .10, .03, .30, 'alu'); b.bx(m_ - .13, m_ + .13, f + .090, f + .10, .70, .76, 'alu'); b.bx(m_ - .11, m_ + .11, f + .088, f + .092, .722, .738, 'black'); b.bx(p + .065, p + .105, f + .092, f + .10, .92, 1.12, 'alu'); b.tube((p + .085, f + .10, 1.05), (p + .085, f + .045, 1.05), .009, 14, 'chrome2'); b.tube((p + .085, f + .048, 1.05), (p + .20, f + .048, 1.05), .009, 14, 'chrome2'); b.bx(q - .34, q - .12, f + .05, f + .10, 2.05, 2.10, 'alu'); [b.tube((q - .055, f + .092, z - .05), (q - .055, f + .092, z + .05), .010, 12, 'alu') for z in (.30, 1.1, 1.9)]
    b.bx(p, q, f + .08, f + .2, 2.2, 3.02, 'signb'); C.text(b, '通用口', (m_, f + .098, .92), (1, 0, 0), (0, 0, 1), .07, 'letw'); k.done('side_door', .003)
    b = k.b; F = T(-1.45, f - .62, 0, 14); b.M = F      # the board on the pavement
    for s in (-1, 1): b.M = F @ Matrix.Translation((0, .16 * s, 0)) @ Matrix.Rotation(math.radians(10 * s), 4, 'X'); b.bx(-.24, .24, -.012, .012, .06, .86, 'signb'); [b.bx(x - .018, x + .018, -.018, .018, 0, .90, 'ply') for x in (-.25, .25)]; s < 0 and (C.text(b, '修理', (0, -.015, .62), (1, 0, 0), (0, 0, 1), .19, 'letw', bold=.016), C.text(b, 'OPEN LATE', (0, -.015, .40), (1, 0, 0), (0, 0, 1), .068, 'letw', bold=.012), C.text(b, 'ラジオ・テレビ・電脳', (0, -.015, .26), (1, 0, 0), (0, 0, 1), .041, 'letw', bold=.01))
    k.done('aboard', .003)
    # inside, on the way to the bench: steel shelves of dead machines on both sides
    b = k.b; b.M = Matrix(); b.quad((-3.0, f + .2, 0), (-3.0, .9, 0), (-3.0, .9, 2.7), (-3.0, f + .2, 2.7), 'concd'); b.quad((-3, .905, 0), (3.2, .905, 0), (3.2, .905, .75), (-3, .905, .75), 'concd'); b.quad((-3, .905, .75), (-2.55, .905, .75), (-2.55, .905, 2.7), (-3, .905, 2.7), 'concw'); b.quad((2.6, .905, .75), (3.2, .905, .75), (3.2, .905, 2.7), (2.6, .905, 2.7), 'concd'); k.done('side_wall')
    for s in (-1, 1):
        X = -2.98 if s < 0 else 2.98; b = k.b; b.M = Matrix(); Y0, Y1 = f + .95, -1.45
        for y in (Y0, (Y0 + Y1) / 2, Y1): [b.bx(x - .02, x + .02, y - .02, y + .02, 0, 2.3, 'enamel2') for x in (X, X - s * .46)]
        Z = (.12, .68, 1.24, 1.80); [b.bx(*sorted((X, X - s * .48)), Y0, Y1, z - .025, z, 'enamel2') for z in Z]; k.done('rack', .003)
        for z in Z:
            y = Y0 + .22
            while y < Y1 - .15:
                w = r.uniform(.24, .46); h = r.uniform(.20, .44); F = T(X - s * .44, y + w / 2, z, -90 * s if s > 0 else 90); t = r.random(); b = k.b
                if t < .40: Q.carton(k, F, w * .92, .34, h * .8, 'kraft', r.choice((None, '部品', 'VALVES', 'No. 5')))
                elif t < .72: b.M = F; b.bx(-w / 2, w / 2, .01, .36, 0, h, r.choice(('tv', 'tvs', 'enamel', 'navy'))); b.nquad((-w * .32, .006, h * .2), (w * .18, .006, h * .2), (w * .18, .006, h * .85), (-w * .32, .006, h * .85), 'bake'); [knob(b, F, w * .36, h * q_, .014, .014, 20) for q_ in (.35, .65)]
                else: Q.drawers(k, F, 4, 3, w / 4.3, h / 3.4, .30, 'navy', seed=r.randrange(99))
                y += w + r.uniform(.03, .10)
        k.done('stock', .002)
    for y in (f + 1.0,): b = k.b; b.M = Matrix(); b.bx(-.62, .92, y - .07, y + .07, 2.60, 2.66, 'whitep'); b.tube((-.58, y, 2.585), (.88, y, 2.585), .015, 8, 'tubew'); k.done('work_tube').visible_glossy = False; k.lamp((.15, y, 2.55), (.15, y, 0), 26, (1, .78, .50), 1.4, .12, glossy=False)
    k.lamp((.15, -1.75, 2.6), (.15, .6, .8), 16, (1, .78, .50), 2.4, .3, glossy=False); k.lamp((.15, f + .35, 1.75), (.15, f - 3.4, 0), 34, (1, .72, .42), 3.0, .3, glossy=False)


# ---------------------------------------------------------------- night school: glass doors, shoe lockers, then the classroom door
def school(k, S):
    f = LOT['school'][3]; x0, x1 = span('school'); R = -6.35; D = .92; CZ = 2.85; plastic('tape', (.62, .58, .42), .4); r = random.Random(17); plastic('shoew', (.60, .60, .57), .5); plastic('shoeb', (.03, .05, .13), .5); plastic('shoek', (.02, .02, .022), .35, coat=.4); plastic('shoer', (.32, .03, .02), .5); plastic('mator', (.05, .10, .075), .95, grain=.9); plastic('cards', (.66, .60, .46), .8)
    piers(k, x0, x1, f, 2.72, 'tile', .24); bx(k, 'tile', (-D - .42, -D - .08, f, f + .30, 0, 2.72), (D + .08, D + .72, f, f + .30, 0, 2.72)); wx0, wx1 = D + .72, x1 - .24; wall(k, wx0, wx1, f, f + .22, 0, 2.72, 'tile', [(wx0 + .10, wx1 - .10, .92, 2.42)]); k.done('front_wall')
    b = k.b; b.M = Matrix(); [b.bx(a, c, f + .06, f + .14, .92, 2.42, 'sash') for a, c in ((x - .022, x + .022) for x in np.linspace(wx0 + .12, wx1 - .12, 5))]; [b.bx(wx0 + .10, wx1 - .10, f + .06, f + .14, z, z + .04, 'sash') for z in (.92, 1.94, 2.38)]; b.bx(wx0 + .05, wx1 - .05, f - .05, f + .223, .88, .924, 'concw'); b.nquad((wx0 + .1, f + .10, .92), (wx1 - .1, f + .10, .92), (wx1 - .1, f + .10, 2.42), (wx0 + .1, f + .10, 2.42), 'sh_pane'); k.done('front_sash', .003)
    # a class is on: the blind is down in three of the four panes, and the lamp behind it throws their shadows onto the cloth. Beside the door it is up
    X_ = np.linspace(wx0 + .12, wx1 - .12, 5); picture('blind', f'{ROOT}/scene/art/blind.png', emit=.40); b = k.b; b.M = Matrix(); y = f + .185; b.loft([[(x, y + .006 * math.sin(x * 9) * (2.38 - z), z) for x in np.linspace(X_[1] + .03, X_[4] - .03, 60)] for z in (1.0, 1.5, 2.0, 2.38)], 'blind', False); me = k.done('blind', smooth=60).data; uv = me.uv_layers.active; w0, w1 = X_[1] + .03, X_[4] - .03
    for l in me.loops: v = me.vertices[l.vertex_index].co; uv.data[l.index].uv = ((v.x - w0) / (w1 - w0), (v.z - 1.0) / 1.38)
    b = k.b; b.M = Matrix(); b.bx(w0 - .01, w1 + .01, y - .010, y + .014, .975, 1.002, 'whitep'); b.tube((X_[0] + .04, y, 2.35), (X_[1] - .04, y, 2.35), .034, 16, 'cards'); b.bx(X_[0] + .05, X_[1] - .05, y - .036, y - .010, 2.27, 2.295, 'whitep'); [b.tube((x, y - .02, z), (x, y - .02, 2.3), .002, 6, 'whitep') for x, z in ((X_[1] - .10, 1.72), (X_[4] - .12, 1.40))]; k.done('blind_bar', .002); k.lamp(((w0 + w1) / 2, f + .02, 1.7), ((w0 + w1) / 2, f - 2.4, .1), 5, (1, .70, .40), 3.0, 1.1, glossy=False)
    # doors: aluminium and glass, the right one standing open
    b = k.b; b.M = Matrix(); [b.bx(*q, 'sash') for q in ((-D - .08, -D, f + .08, f + .18, 0, 2.72), (D, D + .08, f + .08, f + .18, 0, 2.72), (-D, D, f + .08, f + .18, 2.18, 2.26), (-D, D, f + .08, f + .18, 2.64, 2.72))]; b.nquad((-D, f + .13, 2.26), (D, f + .13, 2.26), (D, f + .13, 2.64), (-D, f + .13, 2.64), 'whitep'); C.text(b, '夜間学校', (0, f + .118, 2.45), (1, 0, 0), (0, 0, 1), .20, 'silkk', bold=.012); k.done('door_frame', .003)
    for s, an in ((-1, 90), (1, -88)):
        b = k.b; b.M = T(s * D, f + .13, 0) @ Matrix.Rotation(math.radians(an), 4, 'Z') if True else None; w = (D - .005) * (-s); q = lambda u, v, z0, z1, m='sash', t=.02: b.bx(*sorted((u, v)), -t, t, z0, z1, m); q(0, w * .07, 0, 2.17); q(w * .93, w, 0, 2.17); q(0, w, 0, .20); q(0, w, 2.09, 2.17); q(0, w, .98, 1.03); b.nquad((0, 0, .2), (w, 0, .2), (w, 0, 2.09), (0, 0, 2.09), 'sh_pane'); [(b.tube((w * .965, y, .80), (w * .965, y, 1.25), .013, 12, 'chrome2'), [b.tube((w * .965, y * .3, z), (w * .965, y, z), .008, 10, 'chrome2') for z in (.85, 1.20)]) for y in (-.055, .055)]; k.done('door_glass', .003)
    # canopy, name, plaque, clock
    b = k.b; b.M = Matrix(); b.bx(x0 + .05, D + .85, f - 1.05, f, 2.74, 2.88, 'concw'); b.bx(x0 + .05, D + .85, f - 1.07, f - 1.05, 2.72, 2.90, 'sash'); b.bx(-.60, .60, f - .62, f - .50, 2.705, 2.74, 'whitep'); b.tube((-.56, f - .56, 2.695), (.56, f - .56, 2.695), .014, 8, 'tube'); k.done('canopy', .006); b = k.b; b.M = Matrix(); drops(b, (x0 + .05, f - 1.06, 2.72), (D + .85, f - 1.06, 2.72), step=.05, seed=7); k.done('canopy_drops', smooth=60); k.lamp((0, f - .56, 2.66), (0, f - .8, 0), 17, (.88, 1, .95), 1.1, .12, glossy=False)
    b = k.b; b.M = Matrix(); raised(b, '朧 夜間学校', (3.55, f, 3.56), (1, 0, 0), (0, 0, 1), .50, 'whitep', .035, bold=.016); raised(b, 'NIGHT SCHOOL', (3.55, f, 3.13), (1, 0, 0), (0, 0, 1), .17, 'whitep', .022, bold=.012); k.done('name'); [goose(k, x, f - .02, 3.92, .55, 15, (.86, 1, .95), 'tube') for x in (2.5, 4.6)]
    b = k.b; b.M = Matrix(); b.bx(D + .26, D + .54, f - .035, f, 1.05, 2.10, 'brass2'); C.text(b, '朧夜間学校', (D + .40, f - .0362, 1.575), (1, 0, 0), (0, 0, 1), .185, 'silkk', True, BRUSH, .06); k.done('plaque', .004); S.clock(k, T(.05, f - .02, 3.56) @ Matrix.Scale(1.9, 4))
    # hall
    X0, X1 = -1.29, x1 - .24; b = k.b; b.M = Matrix(); q = b.quad; q((X0, f, .002), (X1, f, .002), (X1, f + 1.5, .002), (X0, f + 1.5, .002), 'tilef'); q((X0, f + 1.5, .002), (X1, f + 1.5, .002), (X1, R, .002), (X0, R, .002), 'lino'); q((X0, R, CZ), (X1, R, CZ), (X1, f + .2, CZ), (X0, f + .2, CZ), 'ceil'); q((X0, f + .2, 0), (X0, R, 0), (X0, R, CZ), (X0, f + .2, CZ), 'wallp'); q((X1, R, 0), (X1, f + .2, 0), (X1, f + .2, CZ), (X1, R, CZ), 'wallp'); b.bx(X0, X1, f + 1.47, f + 1.53, 0, .012, 'alu'); b.bx(-.75, .75, f + .35, f + 1.25, .002, .014, 'mator'); k.done('hall')
    b = k.b; wall(k, X0, 6.0, R - .12, R, 0, CZ, 'wallp', [(-.60, .60, 0, 2.62), (1.35, 5.6, 1.15, 2.35)]); k.done('class_wall'); b = k.b; b.M = Matrix(); t = 'deskw'; [b.bx(*z, t) for z in ((-.66, -.58, R - .15, R + .03, 0, 2.66), (.58, .66, R - .15, R + .03, 0, 2.66), (-.66, .66, R - .15, R + .03, 2.60, 2.68), (-.58, .58, R - .13, R, 2.02, 2.08))]; [b.bx(*z, t) for z in ((1.29, 5.66, R - .14, R + .02, 1.09, 1.153), (1.29, 5.66, R - .14, R + .02, 2.347, 2.41), *((x - .025, x + .025, R - .12, R - .02, 1.15, 2.35) for x in np.linspace(1.33, 5.62, 6)))]; b.nquad((-.58, R - .07, 2.08), (.58, R - .07, 2.08), (.58, R - .07, 2.60), (-.58, R - .07, 2.60), 'sh_pane'); b.nquad((1.35, R - .07, 1.15), (5.6, R - .07, 1.15), (5.6, R - .07, 2.35), (1.35, R - .07, 2.35), 'sh_pane'); k.done('class_frame', .004)
    b = k.b; b.M = T(.0, R - .19, 0); w0, w1 = .50, 1.42; [b.bx(*z, 'deskw') for z in ((w0, w0 + .08, 0, .035, .01, 2.02), (w1 - .08, w1, 0, .035, .01, 2.02), (w0, w1, 0, .035, .01, .12), (w0, w1, 0, .035, .92, 1.02), (w0, w1, 0, .035, 1.94, 2.02))]; b.bx(w0 + .08, w1 - .08, .012, .022, .12, .92, 'plyw'); b.nquad((w0 + .08, .017, 1.02), (w1 - .08, .017, 1.02), (w1 - .08, .017, 1.94), (w0 + .08, .017, 1.94), 'sh_pane'); b.bx(w0 + .025, w0 + .055, -.004, .0, .90, 1.10, 'steel'); k.done('class_door', .004)      # slid open
    b = k.b; b.M = Matrix(); b.bx(-.70, -.68, R - .42, R - .14, 2.12, 2.32, 'whitep'); b.bx(-1.20, -.76, R - .135, R - .10, 1.68, 2.24, 'whitep'); C.text(b, '一年一組', (-.98, R - .1362, 2.09), (1, 0, 0), (0, 0, 1), .105, 'silkk', bold=.012); C.text(b, 'LINEAR', (-.98, R - .1362, 1.91), (1, 0, 0), (0, 0, 1), .062, 'silkk', bold=.01); C.text(b, 'ALGEBRA', (-.98, R - .1362, 1.81), (1, 0, 0), (0, 0, 1), .062, 'silkk', bold=.01); k.done('class_plate', .002)
    for y, X in ((f + 1.05, (.0, 2.0, 4.2)), (f + 3.0, (-.0, 2.0, 4.2))):
        for x in X: S.fixture(k, x, y, CZ, 1.24); k.lamp((x, y, 2.73), (x, y, 0), 10, S.WHITE, 1.2, .12)
    # lockers: rows of open pigeonholes, most with a pair waiting in them
    def lockers(F, nx, nz, w=.29, h=.235, d=.34):
        b = k.b; b.M = F; t = .018; Wd, Hh = nx * w, nz * h + .10; b.bx(-t, Wd + t, .0, d, 0, .09, 'bake'); b.bx(-t, Wd + t, d - .01, d, .09, Hh, 'plyw'); [b.bx(i * w - t / 2, i * w + t / 2, 0, d - .01, .09, Hh, 'plyw') for i in range(nx + 1)]; [b.bx(-t, Wd + t, 0, d - .01, .09 + j * h - t / 2, .09 + j * h + t / 2, 'plyw') for j in range(nz + 1)]; b.bx(-.03, Wd + .03, -.015, d, Hh, Hh + .03, 'deskw'); k.done('lockers', .002); b = k.b
        for i in range(nx):
            for j in range(nz):
                if r.random() < .26: continue
                m = r.choice(('shoew', 'shoew', 'shoew', 'shoeb', 'shoek', 'shoer')); sole = 'shoew' if m != 'shoek' else 'shoek'
                for s in (-1, 1): shoe(b, F @ T(w * (i + .5) + s * .058, .055 + r.uniform(0, .03), .09 + j * h + t / 2, r.uniform(-6, 6)), m, sole)
        k.done('shoes', smooth=50)
    def shoe(b, M, m, sole):
        """Heel towards the viewer."""
        rows = [(.0, .030, .072), (.02, .036, .078), (.07, .036, .070), (.12, .038, .060), (.17, .043, .046), (.215, .042, .036), (.245, .030, .028), (.255, .012, .020)]; b.M = M; b.loft([[(math.cos(a) * w, y, .012 + max(0, math.sin(a)) * (h - .012)) for a in (math.pi * j / 10 for j in range(11))] for y, w, h in rows], m, True); b.loft([[(-w - .003, y, 0), (w + .003, y, 0), (w + .003, y, .014), (-w - .003, y, .014)] for y, w, h in rows], sole, True); b.M = M @ T(0, .045, .066, 0, -5); b.revolve([(0, 0), (.022, 0), (.026, .008), (.024, .012)], 14, 'shoek', 'Z')
    lockers(T(X0 + .36, f + 1.75, 0, 90), 7, 6); lockers(T(1.02, f + 3.78, 0, -90), 7, 6); lockers(T(3.55, f + 3.78, 0, -90), 7, 6)
    b = k.b; b.M = Matrix(); [b.bx(-.62, .62, y, y + .075, .022, .036, 'deskw') for y in np.arange(f + 1.62, f + 2.55, .105)]; [b.bx(x - .03, x + .03, f + 1.62, f + 2.54, .002, .022, 'deskw') for x in (-.45, 0, .45)]; k.done('duckboard', .003)
    b = k.b; b.M = T(1.30, f + .62, 0); [b.tube((x, y, 0), (x, y, .62), .010, 8, 'steel') for x in (-.22, .22) for y in (-.12, .12)]; [b.tube((-.22, y, z), (.22, y, z), .008, 8, 'steel') for y in (-.12, .12) for z in (.12, .60)]; [b.tube((x, -.12, z), (x, .12, z), .008, 8, 'steel') for x in (-.22, 0, .22) for z in (.12, .60)]
    for x, y, c, an in ((-.14, .02, 'shoeb', .06), (-.02, -.05, 'shoer', -.05), (.13, .04, 'shoek', .08)): lathe(b, b.M @ T(0, 0, 0), [], 'steel') if False else None; M_ = T(1.30 + x, f + .62 + y, .02) @ Matrix.Rotation(an, 4, 'Y'); lathe(b, M_, [(0, 0), (.007, .02), (.016, .06), (.036, .50), (.030, .60), (.007, .62), (.007, .74), (0, .74)], c, 12); K = b.M; b.M = M_; sweep(b, [(0, 0, .73), (0, 0, .82), (.03, 0, .86), (.06, 0, .82)], .009, 'deskw', 8, 6); b.M = K
    k.done('umbrellas', smooth=40)
    b = k.b; b.M = Matrix(); b.bx(X0, X0 + .02, f + .42, f + 1.55, 1.15, 2.05, 'deskw'); b.bx(X0 + .02, X0 + .025, f + .47, f + 1.50, 1.20, 2.00, 'felt'); k.done('hall_board', .003); [notice(k, T(X0 + .027, y, z, 90), w, h, c, t, q, i) for y, z, w, h, c, t, q, i in ((f + .72, 1.66, .32, .46, 'whitep', '夜間生 募集', ('EVENING CLASS', '18:00 - 22:00'), 'silkk'), (f + 1.06, 1.72, .24, .34, 'chalky', '図書室', ('LIBRARY',), 'silkk'), (f + 1.34, 1.62, .24, .36, 'whitep', '期末試験', ('FINALS', '12 JAN'), 'silkk'))]; k.done('hall_bills')


# ---------------------------------------------------------------- job office: a glass door, notices taped in the windows
def jobs(k, J):
    f = LOT['jobs'][3]; x0, x1 = span('jobs'); D = .52; H = 2.62; from rooms import parts as Q; r = random.Random(23); plastic('tape', (.62, .58, .42), .4); plastic('board2', (.022, .062, .045), .40, dirt=.6, grain=.2); plastic('letc', (.62, .50, .28), .55); plastic('papery', (.62, .43, .055), .75); plastic('paperp', (.60, .30, .30), .75); plastic('paperb', (.26, .40, .52), .75); plastic('paperr', (.52, .035, .02), .7); plastic('vinyl', (.075, .022, .018), .4, coat=.4)
    piers(k, x0, x1, f, 3.0, 'concd', .20); b = k.b; b.M = Matrix(); E = x1 - .20
    for s in (-1, 1): a, c = sorted((s * (D + .12), s * E)); b.bx(a, c, f + .02, f + .16, 0, .62, 'oak'); [b.bx(a + (c - a) * (i + .06) / 3, a + (c - a) * (i + .94) / 3, f + .005, f + .02, .10, .53, 'oakz') for i in range(3)]; b.bx(a, c, f - .03, f + .20, .62, .67, 'oak'); [b.bx(x - .028, x + .028, f + .03, f + .13, .67, H, 'oakz') for x in np.linspace(a + .028, c - .028, 3)]; b.bx(a, c, f + .035, f + .125, 2.16, 2.21, 'oak'); b.nquad((a, f + .09, .67), (c, f + .09, .67), (c, f + .09, H), (a, f + .09, H), 'sh_pane')
    [b.bx(*q, 'oakz') for q in ((-D - .12, -D, f, f + .20, 0, H), (D, D + .12, f, f + .20, 0, H))]; b.bx(-E, E, f, f + .20, H - .08, 3.0, 'oak'); b.bx(-D, D, f + .02, f + .18, 2.16, 2.22, 'oak'); b.nquad((-D, f + .09, 2.22), (D, f + .09, 2.22), (D, f + .09, H - .08), (-D, f + .09, H - .08), 'sh_pane'); b.bx(-D - .1, D + .1, f - .25, f + .24, -.02, .02, 'concw'); k.done('front_wood', .005)
    b = k.b; b.M = T(-D, f + .11, 0, 82); [b.bx(*q, -.020, .020, *z, 'oakz') for q, z in (((0, .09), (.02, 2.15)), ((.94, 1.03), (.02, 2.15)))]; [b.bx(.09, .94, -.020, .020, *z, 'oak') for z in ((.02, .30), (2.04, 2.15))]; b.nquad((.09, 0, .30), (.94, 0, .30), (.94, 0, 2.04), (.09, 0, 2.04), 'sh_pane'); [(b.tube((.985, y, .92), (.985, y, 1.22), .012, 12, 'brass2'), [b.tube((.985, y * .3, z), (.985, y, z), .007, 10, 'brass2') for z in (.96, 1.18)]) for y in (-.055, .055)]; k.done('door', .004)      # open, folded against the inside
    b = k.b; b.M = Matrix(); b.bx(-E + .05, E - .05, f - .07, f, 3.14, 3.90, 'board2'); [b.bx(*q, f - .085, f - .005, *z, 'oak') for q, z in (((-E, E), (3.09, 3.14)), ((-E, E), (3.90, 3.95)), ((-E, -E + .05), (3.14, 3.90)), ((E - .05, E), (3.14, 3.90)))]; k.done('name', .003); b = k.b; b.M = Matrix(); raised(b, '朧 職業案内所', (-.72, f - .070, 3.53), (1, 0, 0), (0, 0, 1), .42, 'letc', .012, bold=.014); raised(b, 'JOB OFFICE', (1.88, f - .070, 3.53), (1, 0, 0), (0, 0, 1), .185, 'letc', .009, bold=.012); k.done('name_letters', smooth=30); [goose(k, x, f - .02, 3.94, .52, 13) for x in (-1.6, 0, 1.6)]
    # what the windows are papered with
    A = [('papery', '急募', ('NIGHT SHIFT', 'START TODAY'), 'silkk'), ('paperw', '求人', ('LINE COOK', '3 PEOPLE'), 'silkk'), ('paperr', '募集中', ('HIRING',), 'silk'), ('paperw', '見習い', ('SIGN PAINTER',), 'silkk'), ('paperb', '配達員', ('COURIER', 'OWN BICYCLE'), 'silkk'), ('paperw', '夜間警備', ('NIGHT GUARD',), 'silkk'), ('paperp', '清掃', ('CLEANING', '5:00 - 9:00'), 'silkk'), ('paperw', '電気工事', ('ELECTRICIAN',), 'silkk'), ('papery', '受付', ('FRONT DESK',), 'silkk'), ('paperw', 'インターン募集', ('INTERNS', 'WELCOME'), 'inkred' if 'inkred' in C.MT else 'silkk')]; n = 0
    for s in (-1, 1):
        for i in range(6):
            for j in range(3):
                if (i, j) in (((1, 2), (2, 1), (5, 2), (4, 0)) if s < 0 else ((0, 1), (1, 1), (3, 0), (3, 2), (4, 1))): continue
                x = s * (.875 + .325 * i + .06 * (i > 2)) + r.uniform(-.012, .012); z = .96 + .47 * j + r.uniform(-.05, .05); w = r.choice((.24, .26, .28)); c, t, q, i_ = A[(n * 7 + 3) % len(A)]; n += 1; notice(k, T(x, f + .075, z) @ Matrix.Rotation(math.radians(r.uniform(-2.5, 2.5)), 4, 'Y'), w, r.uniform(.34, .42), c, t, q, i_)
    k.done('notices')
    # inside: chairs along the wall, a ticket machine, one plant
    b = k.b; b.M = Matrix(); b.quad((2.84, 1.6, 0), (2.84, f + .2, 0), (2.84, f + .2, 3.0), (2.84, 1.6, 3.0), 'plaster'); [b.bx(*sorted((s * 2.85, s * 2.825)) if s > 0 else (-2.3, -2.275), f + .2, 1.5, .0, .10, 'oak') for s in (-1, 1)]; k.done('side_wall')
    for i in range(3):
        b = k.b; F = T(2.42, f + .95 + .62 * i, 0, 90); b.M = F; b.bx(-.24, .24, -.22, .22, .42, .48, 'vinyl'); b.bx(-.24, .24, -.27, -.22, .56, .86, 'vinyl'); k.done('chair', .018, seg=4); b = k.b; b.M = F; [b.tube((x, y, 0), (x, y, .42), .011, 10, 'chrome2') for x in (-.20, .20) for y in (-.18, .18)]; [b.tube((x, -.18, .42), (x, -.25, .70), .011, 10, 'chrome2') for x in (-.20, .20)]; k.done('chair_legs', smooth=50)
    b = k.b; b.M = T(-1.62, f + 1.05, 0, -60); b.tube((0, 0, 0), (0, 0, .95), .022, 14, 'steel'); b.revolve([(0, 0), (.15, 0), (.14, .02), (0, .03)], 28, 'steel', 'Z'); b.bx(-.10, .10, -.075, .075, .95, 1.24, 'paperr'); b.bx(-.06, .06, -.082, -.07, 1.00, 1.03, 'black'); b.bx(-.024, .024, -.10, -.078, .97, 1.015, 'paperw'); C.text(b, '番号札', (0, -.078, 1.15), (1, 0, 0), (0, 0, 1), .044, 'silk', bold=.012); k.done('numbers', .004)
    notice(k, T(2.823, f + 1.3, 1.72, -90), .52, .72, 'paperw', '相談 無料', ('ADVICE IS FREE', 'TAKE A NUMBER')); notice(k, T(2.823, f + 2.05, 1.70, -90), .42, .58, 'papery', '急募', ('URGENT',)); k.done('wall_bills')
    for y in (f + 1.15,): b = k.b; b.M = Matrix(); b.tube((0, y, 2.36), (0, y, 3.0), .004, 6, 'blackp'); lathe(b, T(0, y, 2.20), [(.03, .18), (.045, .15), (.19, .035), (.20, 0), (.19, .002), (.04, .13), (0, .14)], 'greenp', 40); lathe(b, T(0, y, 2.20), [(0, 0), (.036, .010), (.042, .04), (0, .09)], 'bulbw', 20); k.done('pendant', smooth=45); k.lamp((0, y, 2.17), (0, y, 0), 30, (1, .72, .42), .30, glossy=False)
    k.lamp((0, f + .4, 2.3), (0, f - 3.2, 0), 14, (1, .72, .42), 4.4, .3, glossy=False)


# ---------------------------------------------------------------- the optician: dark green frames, a window of spectacles, a giant pair over the door
def raytracing(k, R):
    f = LOT['raytracing'][3]; x0, x1 = span('raytracing'); D = .56; H = 2.66; E = x1 - .16; r = random.Random(31); paint('sashg', (.016, .042, .036), .34, coat=.35); plastic('boardg', (.012, .030, .026), .34, coat=.4); plastic('letb', (.66, .48, .22), .32); plastic('linen', (.40, .36, .28), .9, grain=.3); plastic('cards', (.66, .60, .46), .8); glow('winlamp', (1, .70, .38), 7); piers(k, x0, x1, f, 3.0, 'concd', .16); b = k.b; b.M = Matrix()
    for s in (-1, 1):      # window: panelled foot, thin bars, a rounded head light
        a, c = sorted((s * (D + .09), s * E)); b.bx(a, c, f + .02, f + .17, 0, .58, 'sashg'); [b.bx(a + (c - a) * (i + .07) / 2, a + (c - a) * (i + .93) / 2, f + .006, f + .02, .09, .49, 'sashg') for i in range(2)]; b.bx(a, c, f - .035, f + .20, .58, .63, 'sashg'); [b.bx(x - .024, x + .024, f + .04, f + .13, .63, H, 'sashg') for x in (a + .024, c - .024)]; b.bx(a, c, f + .045, f + .125, 2.12, 2.16, 'sashg'); [b.bx(a + (c - a) * i / 4 - .010, a + (c - a) * i / 4 + .010, f + .06, f + .11, 2.16, H - .06, 'sashg') for i in (1, 2, 3)]; b.nquad((a, f + .09, .63), (c, f + .09, .63), (c, f + .09, H), (a, f + .09, H), 'sh_pane')
    [b.bx(*q, f, f + .20, 0, H, 'sashg') for q in ((-D - .09, -D), (D, D + .09))]; b.bx(-E, E, f, f + .20, H - .07, 3.0, 'sashg'); b.bx(-D, D, f + .02, f + .18, 2.14, 2.19, 'sashg'); b.nquad((-D, f + .09, 2.19), (D, f + .09, 2.19), (D, f + .09, H - .07), (-D, f + .09, H - .07), 'sh_pane'); b.bx(-D - .08, D + .08, f - .28, f + .24, -.02, .02, 'concw'); k.done('front_frame', .004)
    b = k.b; b.M = T(-D, f + .12, 0, 84); w = 2 * D - .02; [b.bx(*q, -.020, .020, .02, 2.13, 'sashg') for q in ((0, .085), (w - .085, w))]; [b.bx(.085, w - .085, -.020, .020, *z, 'sashg') for z in ((.02, .34), (2.03, 2.13))]; b.nquad((.085, 0, .34), (w - .085, 0, .34), (w - .085, 0, 2.03), (.085, 0, 2.03), 'sh_pane'); [b.tube((w - .042, y, .86), (w - .042, y, 1.24), .011, 12, 'brass2') for y in (-.05, .05)]; k.done('door', .004)
    # the name, and over it a pair of brass spectacles as wide as an arm
    b = k.b; b.M = Matrix(); b.bx(-E + .03, E - .03, f - .06, f, 3.12, 3.92, 'boardg'); [b.bx(*q, f - .072, f - .005, *z, 'letb') for q, z in (((-E + .06, E - .06), (3.150, 3.158)), ((-E + .06, E - .06), (3.882, 3.890)), ((-E + .06, -E + .068), (3.15, 3.89)), ((E - .068, E - .06), (3.15, 3.89)))]; k.done('name', .003); raised(k.b, '霞光学', (-.98, f - .060, 3.52), (1, 0, 0), (0, 0, 1), .43, 'letb', .012, bold=.014); raised(k.b, 'KASUMI OPTICS', (.86, f - .060, 3.60), (1, 0, 0), (0, 0, 1), .185, 'letb', .009, bold=.012); raised(k.b, 'めがね ・ レンズ研磨', (.86, f - .060, 3.36), (1, 0, 0), (0, 0, 1), .115, 'letb', .006, bold=.010); k.done('name_letters', smooth=30); [goose(k, x, f - .02, 3.92, .50, 12) for x in (-1.25, .45, 1.6)]
    F = T(E - .02, f - .52, 2.62, 90); b = k.b; b.M = Matrix(); b.tube((E - .02, f, 2.90), (E - .02, f - .98, 2.90), .012, 14, 'iron'); [b.tube((E - .02, f - y, 2.90), (E - .02, f - y, 2.76), .004, 8, 'iron') for y in (.28, .76)]
    X = Matrix.Rotation(math.pi / 2, 4, 'X')
    for s in (-1, 1): lathe(b, F @ T(s * .235, 0, 0) @ X, [(.165, -.016), (.198, -.016), (.198, .016), (.165, .016), (.165, -.016)], 'brass2', 56); lathe(b, F @ T(s * .235, 0, 0) @ X, [(0, -.003), (.166, -.003), (.166, .003), (0, .003)], 'smoke', 48)
    b.M = F; sweep(b, [(-.050, 0, .04), (0, 0, .085), (.050, 0, .04)], .014, 'brass2', 12, 6); [b.bx(*sorted((s * .43, s * .475)), -.014, .014, .02, .07, 'brass2') for s in (-1, 1)]; k.done('spectacles', smooth=45)
    # in the window: stepped linen, spectacles on it, lenses on stands that turn the street upside down
    from rooms.raytracing import specs, disc, ring
    for s in (-1, 1):
        a, c = sorted((s * (D + .14), s * (E - .05))); b = k.b; b.M = Matrix(); [b.bx(a, c, f + .21 + .17 * i, f + .72, .0 if i == 0 else .60 + .13 * i, .73 + .13 * i, 'linen') for i in range(3)]; k.done('steps', .010, seg=3)
        for i in range(3):
            for x in np.arange(a + .10, c - .06, .185): specs(k.b, T(x + r.uniform(-.012, .012), f + .27 + .17 * i, .731 + .13 * i, r.uniform(-12, 12)) @ Matrix.Scale(1.12, 4), r.choice(('framek', 'frameb', 'brass2', 'steel', 'redp', 'framek')))
        k.done('window_specs', smooth=60)
        for x, z, q in ((s * 1.02, 1.36, .150), (s * 1.62, 1.24, .100)): b = k.b; b.M = Matrix(); lathe(b, T(x, f + .60, .99), [(0, 0), (.06, 0), (.058, .008), (.012, .016), (.008, .03), (.008, z - .99 - q), (0, z - .99 - q)], 'brass2', 30); ring(b, T(x, f + .60, z, 8 * s) @ X, q, .009, .016); k.done('stand', smooth=45); disc(k.b, T(x, f + .60, z, 8 * s) @ X, q, .010, bulge=1.4, n=48); k.done('window_lens', smooth=70)
        k.lamp(((a + c) / 2, f + .30, 2.10), ((a + c) / 2, f + .45, .8), 7, (1, .76, .50), .9, .06, glossy=False)
        # behind them a dark board with the season's frames on cream cards, under one small brass lamp
        b = k.b; b.M = Matrix(); xm, p, q = (a + c) / 2, a + .05, c - .05; b.bx(p, q, f + .80, f + .83, .60, 1.86, 'boardg'); [b.bx(*z, f + .785, f + .835, *u, 'brass2') for z, u in (((p, q), (1.846, 1.86)), ((p, p + .012), (1.0, 1.86)), ((q - .012, q), (1.0, 1.86)))]; k.done('card_board', .003); n = 0
        for z in (1.20, 1.45, 1.70):
            for x in np.linspace(p + .17, q - .17, 4): b = k.b; b.M = Matrix(); b.bx(x - .128, x + .128, f + .786, f + .796, z - .068, z + .068, 'cards'); n += 1; specs(k.b, T(x, f + .768, z - .036) @ Matrix.Scale(1.62, 4), ('framek', 'redp', 'framek', 'brass2', 'frameb')[(n * 3 + (s > 0)) % 5])
        k.done('card_specs', smooth=60); b = k.b; b.M = Matrix(); b.tube((xm - .30, f + .60, 1.965), (xm + .30, f + .60, 1.965), .026, 18, 'brass2'); b.bx(xm - .27, xm + .27, f + .590, f + .612, 1.934, 1.942, 'winlamp'); sweep(b, [(xm, f + .60, 1.99), (xm, f + .66, 2.06), (xm, f + .81, 2.00), (xm, f + .82, 1.86)], .008, 'brass2', 10, 6); k.done('card_lamp', smooth=45); k.lamp((xm, f + .60, 1.93), (xm, f + .79, 1.35), 6.5, (1, .76, .48), .54, .03, glossy=False)
    notice(k, T(-1.55, f + .075, 1.78), .30, .42, 'paperw', '検眼 無料', ('EYE TESTS FREE',)); notice(k, T(1.72, f + .075, 1.80), .24, .34, 'paperw', '修理', ('REPAIRS', 'WHILE YOU WAIT')); k.done('notices'); k.lamp((0, f + .5, 2.5), (0, f - 2.6, 0), 12, (1, .74, .46), 3.0, .3, glossy=False)


# ---------------------------------------------------------------- the bank: stone, bronze bars, a night safe
def onebrc(k, R):
    f = LOT['onebrc'][3]; x0, x1 = span('onebrc'); D = .62; H = 2.70; E = x1 - .02; plastic('stone', (.215, .205, .185), .46, grain=.35, dirt=.55); plastic('stoned', (.075, .072, .068), .30, coat=.3, dirt=.5); metal('bronze', (.30, .185, .085), .36); plastic('letg', (.66, .49, .20), .30); plastic('voile', (.34, .33, .29), .9, grain=.3); W = (1.02, 1.82); Z = (.86, 2.46)
    wall(k, x0, x1, f, f + .30, 0, TOP, 'stone', [(-D, D, 0, H), (-W[1], -W[0], *Z), (W[0], W[1], *Z)]); k.done('stone_wall', .006); b = k.b; b.M = Matrix(); [b.bx(*q, f - .035, f + .01, 0, .42, 'stoned') for q in ((x0, -D - .12), (D + .12, x1))]; [b.bx(*q, f - .050, f + .02, 0, H + .12, 'stoned') for q in ((-D - .13, -D), (D, D + .13))]; b.bx(-D - .13, D + .13, f - .050, f + .02, H, H + .12, 'stoned'); b.bx(x0, x1, f - .07, f + .02, 2.98, 3.06, 'stoned'); b.bx(x0, x1, f - .09, f + .02, 3.94, 4.06, 'stoned'); b.bx(-D - .10, D + .10, f - .30, f + .32, -.02, .02, 'stoned'); k.done('stone_trim', .006, seg=3)
    b = k.b; b.M = Matrix(); [b.bx(*q, f - .0012, f, z - .003, z + .003, 'stoned') for z in (.86, 1.38, 1.90, 2.46) for q in ((x0 + .001, -W[1]), (-W[0], -D - .13), (D + .13, W[0]), (W[1], x1 - .001))]; k.done('joints')
    for s in (-1, 1):
        a, c = sorted((s * W[0], s * W[1])); b = k.b; b.M = Matrix(); [b.bx(*q, f + .08, f + .15, *z, 'bronze') for q, z in (((a, c), (Z[0], Z[0] + .04)), ((a, c), (Z[1] - .04, Z[1])), ((a, a + .04), Z), ((c - .04, c), Z))]; b.nquad((a, f + .12, Z[0]), (c, f + .12, Z[0]), (c, f + .12, Z[1]), (a, f + .12, Z[1]), 'sh_pane'); [b.tube((x, f + .035, Z[0] + .001), (x, f + .035, Z[1] - .001), .009, 12, 'bronze') for x in np.linspace(a + .10, c - .10, 6)]; [b.bx(a, c, f + .026, f + .044, z, z + .022, 'bronze') for z in (1.20, 1.66, 2.12)]; b.bx(a - .04, c + .04, f - .055, f + .08, Z[0] - .06, Z[0], 'stoned'); k.done('window', .002, smooth=40)
        b = k.b; b.M = Matrix(); n = 60; P = [(a + .03 + (c - a - .06) * i / n, f + .22 + .016 * math.sin(i * 1.05) + .006 * math.sin(i * 2.3)) for i in range(n + 1)]; b.loft([[(x, y, z) for x, y in P] for z in (Z[0] + .02, 1.62)], 'voile', False); b.tube((a, f + .22, 1.63), (c, f + .22, 1.63), .008, 10, 'brass2'); k.done('half_curtain', smooth=60)
    # folding bronze doors, standing open
    for s in (-1, 1):
        b = k.b; b.M = T(s * D, f + .30, 0, 90 - s * 4) if s > 0 else T(s * D, f + .30, 0, 94); w = .56; [b.bx(*q, -.022, .022, .02, H - .03, 'bronze') for q in ((0, .07), (w - .07, w))]; [b.bx(.07, w - .07, -.022, .022, *z, 'bronze') for z in ((.02, .44), (1.02, 1.10), (H - .13, H - .03))]; b.nquad((.07, 0, .44), (w - .07, 0, .44), (w - .07, 0, H - .13), (.07, 0, H - .13), 'sh_pane'); [b.tube((w - .036, y, .95), (w - .036, y, 1.35), .012, 12, 'brass2') for y in (-.055, .055)]; k.done('door', .003)
    b = k.b; b.M = Matrix(); b.bx(x0, x1, f - .045, f + .01, 3.06, 3.94, 'stoned'); k.done('name_band', .004)      # a band of dark stone, or the gold sinks into the wall
    raised(k.b, '十億行', (-1.08, f - .045, 3.50), (1, 0, 0), (0, 0, 1), .50, 'letg', .020, bold=.014); raised(k.b, 'BILLION ROWS BANK', (1.00, f - .045, 3.58), (1, 0, 0), (0, 0, 1), .190, 'letg', .013, bold=.014); raised(k.b, '創業 昭和三年', (1.00, f - .045, 3.30), (1, 0, 0), (0, 0, 1), .125, 'letg', .008, bold=.012); k.done('name_letters', smooth=30); [goose(k, x, f - .06, 4.00, .52, 13) for x in (-1.5, 0, 1.5)]
    # beside the door: opening hours in bronze, and the night safe's flap
    F = T(-.875, f, 1.62); b = k.b; b.M = F; b.bx(-.105, .105, -.012, 0, -.16, .16, 'bronze'); [label(b, F, t, 0, z, h, -.0124, 'letg', bold=.012) for t, z, h in (('営業時間', .105, .038), ('平日', .045, .032), ('9:00 - 15:00', .000, .026), ('CLOSED ON', -.065, .018), ('SATURDAY, SUNDAY', -.095, .018))]; [screw(b, F, x, z, .005, -.012, 'brass2') for x in (-.09, .09) for z in (-.145, .145)]; k.done('hours', .002)
    F = T(.875, f, 1.28); b = k.b; b.M = F; b.bx(-.120, .120, -.016, 0, -.17, .20, 'bronze'); b.bx(-.090, .090, -.030, -.016, -.11, .05, 'steel'); b.tube((-.05, -.052, -.02), (.05, -.052, -.02), .008, 12, 'brass2'); [b.tube((x, -.030, -.02), (x, -.052, -.02), .006, 10, 'brass2') for x in (-.05, .05)]; lathe(b, F @ T(0, -.030, -.075) @ Matrix.Rotation(math.pi / 2, 4, 'X'), [(0, 0), (.013, 0), (.012, .004), (0, .005)], 'brass2', 24); label(b, F, '夜間金庫', 0, .150, .042, -.0164, 'letg', bold=.012); label(b, F, 'NIGHT SAFE', 0, .095, .024, -.0164, 'letg', bold=.010); k.done('night_safe', .0025)
    b = k.b; b.M = Matrix(); b.bx(-.9, .9, f + .55, f + 1.45, .0, .012, 'velvetr' if 'velvetr' in C.MT else 'rubber2'); k.done('mat', .004); k.lamp((0, f + .5, 2.6), (0, f - 2.6, 0), 14, (1, .78, .52), 3.0, .3, glossy=False); k.lamp((0, f + 1.2, 2.85), (0, f + 1.6, 0), 16, (1, .78, .52), 1.6, .5, glossy=False)


def extra(name):
    """Pictures and glows a front needs beyond its room's own."""
    glow('warmp', (1, .60, .30), .30); m, g = C.material('dropw'); fr = g.n('Fresnel', {'IOR': 1.33}).outputs[0]; g.out(g.n('MixShader', {0: g.m('ADD', .05, fr, clamp=True), 1: g.n('BsdfRefraction', {'IOR': 1.33, 'Roughness': .0}).outputs[0], 2: g.n('BsdfGlossy', {'Roughness': .01}).outputs[0]}).outputs[0]); C.MT['dropw'] = m
    for i, c in enumerate(((.55, .85, 1), (.45, 1, .55))):      # a tube showing one handwritten digit, line by line
        m, g = C.material(f'crt{i}'); t = g.n('TexImage', {'Vector': g.uv()}, image=bpy.data.images.load(f'{ROOT}/scene/art/digits.jpg'), extension='EXTEND').outputs[0]; q = g.rng(g.xyz(t)[0], .75, .12, .045, 1.35); ln = g.rng(g.m('SINE', g.m('MULTIPLY', g.xyz(g.pos())[2], 1050.0)), -1, 1, .55, 1.0); g.out(g.n('Emission', {'Color': c, 'Strength': g.m('MULTIPLY', q, ln)}).outputs[0]); C.MT[f'crt{i}'] = m
    glow('sashw', (.9, 1, .96), .55); plastic('gilt', (.62, .44, .17), .42)
    if name == 'station':
        picture('fares', f'{ROOT}/scene/art/fares.png', emit=.62)
        for n, k in (('fareui', .9),):      # a machine's buttons
            m, g = C.material(n); u, v, _ = g.xyz(g.uv()); cx = g.m('MULTIPLY', u, 4.0); cy = g.m('MULTIPLY', v, 5.0); a, b = g.m('FRACT', cx), g.m('FRACT', cy); w = g.white(g.comb(g.m('FLOOR', cx), g.m('FLOOR', cy), 5))[0]
            q = g.m('MULTIPLY', g.m('LESS_THAN', g.m('ABSOLUTE', g.m('SUBTRACT', a, .5)), .40), g.m('LESS_THAN', g.m('ABSOLUTE', g.m('SUBTRACT', b, .5)), .36)); c = g.mix(q, (.01, .02, .03), g.mix(g.m('GREATER_THAN', w, .5), (.05, .30, .42), (.70, .42, .10)))
            g.out(g.n('Emission', {'Color': c, 'Strength': k}).outputs[0]); C.MT[n] = m
FRONT = dict(post=post, station=station, workshop=workshop, school=school, jobs=jobs, raytracing=raytracing, onebrc=onebrc)


def main(street, out, view='land', *names):
    global VIEW; VIEW = view; import time; t = time.time(); bpy.ops.wm.open_mainfile(filepath=os.path.abspath(street)); C.MT.clear(); C.MT.update({m.name: m for m in bpy.data.materials}); random.seed(5)
    if 'Street_rails' not in bpy.data.objects: alleys(); pavement(); lanterns(); lift(bpy.data.collections['arcade'])
    for n in names or FRONT:
        clear(n); k = Kit(n); s = bring(k, n); extra(n); FRONT[n](k, importlib.import_module(f'rooms.{n}')); settle(k, n, s); lift(k.col)
    if 'soon' not in bpy.data.collections: soon()
    for o in bpy.data.objects:      # wide lamps stand in for the light of a room's back window: in the wet pavement they showed as bright cyan sheets that nothing in the room explains
        if o.type == 'LIGHT' and o.data.type == 'AREA' and o.lightgroup not in ('city', '') and min(o.data.size, o.data.size_y) > .45: o.visible_glossy = False
    import dress, skins; dress.dress(VIEW); skins.apply(); import air; air.hollow()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True); print(f'[fronts] saved in {time.time() - t:.0f}s')
if __name__ == '__main__': main(*argv())
