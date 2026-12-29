"""Put the choices for the final look into a finished file, a street or the school's room.  pwsh scene/run.ps1 scene/choose.py IN.blend OUT.blend [fog=.5] [tubes=.67]
fog: so much of the street's haze stays. tubes: so bright are the lamps in the classroom."""
import bpy, sys, os
a, b, *kv = sys.argv[sys.argv.index('--') + 1:]; kv = {k: float(v) for k, v in (q.split('=') for q in kv)}; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a)); street = 'CityFog' in bpy.data.materials; n = 0
if street and kv.get('fog', 1) != 1:
    for q in bpy.data.materials['CityFog'].node_tree.nodes:
        i = q.inputs.get({'VOLUME_SCATTER': 'Density', 'EMISSION': 'Strength'}.get(q.type, '-'))
        if i: assert not i.is_linked; i.default_value *= kv['fog']; n += 1
    assert n == 2
if kv.get('tubes', 1) != 1:
    k = kv['tubes']; here = lambda o: not street or (20.5 < o.matrix_world.translation.x < 30 and -66 < o.matrix_world.translation.y < -56); L = [o for o in bpy.data.objects if o.type == 'LIGHT' and o.lightgroup in ('school',) + (() if street else ('live',)) and here(o)]; assert len(L) >= 5
    for o in L: o.data.energy *= k
    made = {}
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.name.split('.')[0] not in ('tubes', 'Live_tube') or not (o.lightgroup in ('school', 'live') and here(o)): continue
        for s in o.material_slots:
            if s.material and s.material.name.split('.')[0] in ('tube', 'tubel'):
                m = made.get(s.material.name)
                if not m: m = made[s.material.name] = s.material.copy(); e = next(q for q in m.node_tree.nodes if q.type in ('EMISSION', 'BSDF_PRINCIPLED')); e.inputs['Strength' if e.type == 'EMISSION' else 'Emission Strength'].default_value *= k
                s.link = 'OBJECT'; s.material = m; n += 1
    print('[choose] lamps', len(L), 'tubes', n)
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(b), compress=True); print('[choose]', os.path.basename(b), kv)
