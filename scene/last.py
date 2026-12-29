"""blender -b -P scene/last.py -- IN.blend OUT.blend : what the last review found in the street.
The cars' paint and glass faced inwards, and the van's windshield was one flat pink reflection. The doors in the side alleys glowed teal around their edge: now a dim warm room behind them. The arcade's floor was the palest thing in the picture."""
import bpy, os, sys
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.open_mainfile(filepath=A[0]); name = lambda m: m.name.split('.')[0] if m else ''; done = {}
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    I = {i for i, s in enumerate(o.material_slots) if name(s.material) in ('TrfGlass', 'TrfVan', 'TrfPaint')}
    if I and len(o.data.polygons):
        me = o.data; c = sum((v.co for v in me.vertices), Vector()) / len(me.vertices); P = [p for p in me.polygons if p.material_index in I]; wrong = [p for p in P if p.normal.dot(p.center - c) < 0]
        for p in wrong: p.flip()
        me.update(); done[o.name] = f'{len(wrong)} of {len(P)} faces turned'
    if name(o) == 'Van':      # its windshield lies just so that a pink sign fills it, and signs shine into reflections much brighter than they look
        i = next(i for i in I if name(o.material_slots[i].material) == 'TrfGlass'); g = o.material_slots[i].material.copy(); g.name = 'TrfGlassVan'; b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Coat Weight'].default_value = 0; b.inputs['Specular IOR Level'].default_value = .1; o.material_slots[i].material = g
    if name(o) in ('Street_L', 'Street_R'):
        J = [i for i, s in enumerate(o.material_slots) if name(s.material) == 't_teal']
        if not J: continue
        P = [p for p in o.data.polygons if p.material_index in J and 22 < abs((o.matrix_world @ p.center).x) < 24 and (o.matrix_world @ p.center).z < 3]
        if not P: continue
        m = bpy.data.materials.get('alley_room')
        if not m:
            m = bpy.data.materials.new('alley_room'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (1, .55, .24, 1); e.inputs['Strength'].default_value = .35; t.links.new(e.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0])
        o.data.materials.append(m); k = len(o.data.materials) - 1
        for p in P: p.material_index = k
        done[o.name] = f'{len(P)} faces of alley doors'
m = next((m for m in bpy.data.materials if name(m) == 'carpet'), None)
if m:
    t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']; s = b.links[0].from_socket; x = t.nodes.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; x.inputs['Scale'].default_value = .5; t.links.new(s, x.inputs[0]); t.links.new(x.outputs[0], b); done['carpet'] = 'half as pale'
assert sum('turned' in v for v in done.values()) >= 1 and any('alley' in v for v in done.values()), done
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A[1]), compress=True); print('[last]', done)
