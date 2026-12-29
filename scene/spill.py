"""Light on the pavement before the post office, Kasumi Optics and the counting house, put into a finished street file. The street is built without it.
pwsh scene/run.ps1 scene/spill.py IN.blend OUT.blend little|more|wet      (wide, phone opening and phone walk alike)"""
import sys, os; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [f'{ROOT}/.work/roller', f'{ROOT}/scene']
import bpy, math; from mathutils import Vector
SHOPS = {'post': (17.7, -29.85, 3.2, (1, .58, .26)), 'raytracing': (17.5, -38.35, 2.1, (1, .66, .36)), 'onebrc': (17.5, -42.85, 2.1, (1, .66, .36))}      # facade, door, half the front, colour
FORCE = {'little': 18, 'more': 50}
a, b, how = sys.argv[sys.argv.index('--') + 1:][:3]; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a))
if how == 'wet':      # only the water on the slabs stands higher
    import skins, types; s = open(f'{ROOT}/scene/skins.py', encoding='utf-8').read(); t = s.replace('level = add(g, .0015,', 'level = add(g, .0052,'); assert t != s; m = types.ModuleType('skins_wet'); m.__file__ = f'{ROOT}/scene/skins.py'; exec(compile(t, 'skins_wet', 'exec'), m.__dict__); p = bpy.data.materials['pave']; m.paving(p); p.cycles.emission_sampling = 'NONE'
else:
    for k, (X, y, half, c) in SHOPS.items():      # lamps just outside the glass, aimed down and out: nothing inside gets brighter, and the fog does not see them
        for dy, w, h, z, e in ((0, 1.1, 1.9, 1.15, 16), (-half * .56, half * .55, 1.1, 1.65, 7), (half * .56, half * .55, 1.1, 1.65, 7)):
            d = bpy.data.lights.new('Spill', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = w, h; d.energy = e * FORCE[how]; d.color = c; d.spread = math.radians(95); o = bpy.data.objects.new('Spill', d); bpy.context.scene.collection.objects.link(o)
            o.location = (X - .24, y + dy, .15 + z); o.rotation_euler = (Vector((X - 2.6, y + dy, .15)) - o.location).to_track_quat('-Z', 'Y').to_euler(); o.lightgroup = k; o.visible_camera = o.visible_glossy = o.visible_volume_scatter = False
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(b), compress=True); print('[spill]', how)
