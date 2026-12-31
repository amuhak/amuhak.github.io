"""The street with the real game cafe behind the arcade's door, for the walk that goes all the way in.
pwsh scene/run.ps1 scene/cafe.py STREET.blend OUT.blend [land|port]     (needs .work/room_arcade_VIEW.blend from room.py)
The room keeps its own coordinates; every part of it gets the matrix M, so the walk can end on exactly the room's own camera."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import random
def main(street, out, view='land'):
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(street)); sc = bpy.context.scene; M = Matrix.Translation((-16.4 - 5.5, -38.1, .15)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
    for o in list(bpy.data.objects):
        if o.name.startswith(('Arcade_', 'In_arcade', 'Live_arcade', 'p_in0', 'p_in2')) and o.name.split('.')[0] != 'p_in0' or o.name in ('p_in0', 'p_in2'): bpy.data.objects.remove(o)
    C.MT.clear(); C.MT.update({m.name: m for m in bpy.data.materials}); old = set(bpy.data.materials)
    with bpy.data.libraries.load(f'{ROOT}/.work/room_arcade_{view}.blend') as (a, b): b.objects = [n for n in a.objects]
    k = Kit('arcade'); room = [o for o in b.objects if o and o.type in ('MESH', 'LIGHT')]; [k.col.objects.link(o) for o in room]
    new = [m for m in bpy.data.materials if m not in old]; import re; C.MT.update({re.sub(r'\.\d{3}$', '', m.name): m for m in new}); inv = dict(type='TEXTURE', loc=M.translation, rot=(0, 0, math.pi / 2))
    for m in new:      # grain and carpet are drawn in room coordinates
        m.cycles.emission_sampling = 'NONE'; t = m.node_tree
        for l in [l for l in t.links if l.from_node.type == 'NEW_GEOMETRY' and l.from_socket.name == 'Position']:
            q = t.nodes.new('ShaderNodeMapping'); q.vector_type = 'TEXTURE'; q.inputs['Location'].default_value = inv['loc']; q.inputs['Rotation'].default_value = inv['rot']; s = l.to_socket; p = l.from_socket; t.links.new(p, q.inputs['Vector']); t.links.new(q.outputs[0], s)
    for o in room:
        if o.type != 'MESH': continue
        me = o.data; import bmesh
        if o.name.startswith('shell'):
            B = bmesh.new(); B.from_mesh(me); bmesh.ops.delete(B, geom=[f for f in B.faces if all(v.co.y < -2.95 for v in f.verts)], context='FACES')
            for v in B.verts: v.co.x = max(-3.87, min(3.87, v.co.x)); v.co.y = -5.2 if v.co.y < -2.95 else v.co.y
            if 'cafe_ceil' not in [m.name for m in me.materials]:      # a matt ceiling: a shiny one reflects differently from every step of the walk
                me.materials.append(C.MT.get('cafe_ceil') or plastic('cafe_ceil', (.030, .016, .011), .95) or C.MT['cafe_ceil']); q = len(me.materials) - 1
                for f in B.faces:
                    if all(v.co.z > 2.7 for v in f.verts) and abs(f.normal.z) > .9: f.material_index = q
            bmesh.ops.dissolve_degenerate(B, edges=B.edges, dist=1e-4); B.to_mesh(me); B.free()
        if any(v.co.y > 7 for v in me.vertices):      # the view out of the back window: closer, and exactly as large from where the walk ends
            c = Vector((0, -1.15, 1.37) if view == 'land' else (0, -1.42, 1.66))
            for v in me.vertices:
                if v.co.y > 7: v.co = c + (v.co - c) * ((3.6 - c.y) / (8 - c.y))
    for i in range(8):      # a saved scene only keeps the pictures it used
        if f'game{i}' not in C.MT: picture(f'game{i}', f'{ROOT}/scene/art/game{i}.png', emit=.42)
    if 'oxide' not in C.MT: paint('oxide', (.30, .045, .025), .42, grain=.08)
    for n in ('screen', 'keys'): picture(f'on_{n}', f'{ROOT}/.work/out/surf_arcade_desk_{n}.png', emit=1.7)
    for o in room:
        if 'Live_' in o.name:
            n = 'screen' if 'screen' in o.name else 'keys'; o.data.materials.clear(); o.data.materials.append(C.MT[f'on_{n}']); me = o.data; uv = me.uv_layers.active or me.uv_layers.new(); X = [v.co.x for v in me.vertices]; Z = [v.co.z for v in me.vertices]
            for l in me.loops: v = me.vertices[l.vertex_index].co; uv.data[l.index].uv = ((v.x - min(X)) / (max(X) - min(X)), (v.z - min(Z)) / (max(Z) - min(Z)))
    from rooms import arcade as A; h = 4.3 - .02; F = Matrix.Translation((-4, -5.5, -.15)); w, cx, H, z0 = 8.0, 4.0, 2.90, .15; b = k.b; b.M = F
    # the front: wood instead of steel, half curtains in the windows, and the same neon over the door
    for a, c in ((0, .3), (w - .3, w)): b.bx(a, c, -.02, .35, 0, h, 'concd')
    b.bx(0, w, 0, .3, H, h, 'concd'); b.bx(.3, w - .3, -.12, .02, H - .02, H + .97, 'metald'); C.panel(b, (cx, -.13, H + .52), (1, 0, 0), w - 1.0, .66, 'neon', 'mag', 'ゲームセンター', None, 'cool'); k.done('front'); b = k.b; b.M = F; o0, o1 = cx - 1.2, cx + 1.2
    for a, c in ((.3, o0), (o1, w - .3)):
        b.bx(a, c, .02, .16, z0 - .15, .66, 'panelw'); b.bx(a, c, -.03, .20, .66, .70, 'skirt2'); b.bx(a, c, .03, .13, H - .10, H, 'skirt2'); [b.bx(x - .03, x + .03, .03, .13, .70, H, 'skirt2') for x in np.linspace(a + .03, c - .03, 4)]; b.bx(a, c, .04, .12, 2.20, 2.25, 'skirt2')
        for i in range(5): x0, x1 = a + (c - a) * (i + .08) / 5, a + (c - a) * (i + .92) / 5; b.bx(x0, x1, .005, .02, .22, .58, 'skirt2')
    b.bx(o0 - .08, o0, -.03, .22, 0, H, 'skirt2'); b.bx(o1, o1 + .08, -.03, .22, 0, H, 'skirt2'); b.bx(o0, o1, .0, .22, H - .16, H, 'skirt2'); b.bx(o0, o1, -.05, .30, z0 - .14, z0, 'concd'); k.done('front_wood', .006)
    b = k.b; b.M = F
    for a, c in ((.36, o0 - .1), (o1 + .1, w - .36)):
        b.tube((a, .17, 1.62), (c, .17, 1.62), .009, 10, 'brass2'); P = [(a + (c - a) * i / 150, .17 + .020 * math.sin(i * .95) + .008 * math.sin(i * .37)) for i in range(151)]; [b.quad((*p, .78), (*q, .78), (*q, 1.61), (*p, 1.61), 'curtain') for p, q in zip(P, P[1:])]
        b.nquad((a, .09, .70), (c, .09, .70), (c, .09, H - .1), (a, .09, H - .1), 'sh_pane')
    k.done('front_curtains', smooth=60)
    # more of the room between the door and the player: two rows of the same quiet machines along the walls
    r = random.Random(5); names = ('NOX', '疾走', '電光', '銀河', 'KAZE', '龍虎', 'TAXI', '朧'); bodies = ('veneer', 'teal', 'veneer', 'cream', 'oxide', 'veneer'); n = 0
    for s in (-1, 1):
        for i in range(6):
            y = -4.35 + .86 * i; A.machine(k, T(s * 2.98, y, 0, -90 * s), bodies[(i * 2 + (s > 0)) % 6], n % 8, names[n % 8]); n += 1
            if (i + (s > 0)) % 2 == 0: A.stool(k, T(s * 2.42, y + r.uniform(-.05, .05), 0))
    k.done('stools', smooth=40); g = next(o for o in room if o.name.startswith('who_'))
    for x, y, a in ((-2.36, -1.75, 266), (2.36, -2.6, 86)): q = g.copy(); q.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(a), 4, 'Z'); k.col.objects.link(q)
    for y in (-4.1, -2.5, -.9):
        for x in (-1.75, 1.75): A.pendant(k, x, y, 2.10, 110)
    k.done('pendants2', smooth=40); k.lamp((0, -3.4, 2.7), (0, -3.2, 0), 90, (1, .62, .36), 3.6, 2.4, glossy=False); k.lamp((0, -5.0, 2.6), (0, -10, 0), 55, (1, .60, .34), 2.2, .5, glossy=False)
    lights = 0; bpy.context.view_layer.update()      # positions are only true after this
    for o in k.col.objects: o.matrix_world = M @ o.matrix_world; o.lightgroup = 'arcade'; lights += o.type == 'LIGHT'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True); print(f'[cafe] {len(k.col.objects)} parts, {lights} lamps')
main(*argv())
