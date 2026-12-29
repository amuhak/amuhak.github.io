"""Render many cameras of the street in one go, for the walking test.
pwsh scene/run.ps1 scene/walk.py BLEND CAMS.json OUTDIR WxH SPP [beauty|data] [first last]
CAMS.json: [{name, loc, aim, hfov, (ortho)}]. beauty: every light layer, noisy, with guides. data: positions and distances without fog.
Finished files are skipped, so it can be stopped and started. It waits while .work/PAUSE_WALK exists."""
import sys, os; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [f'{ROOT}/.work/roller', f'{ROOT}/scene']
from core import *; import time, json, math, asphalt
A = argv(); blend, cams, out, res, spp = A[:5]; out = os.path.abspath(out); mode = A[5] if len(A) > 5 else 'beauty'; W, H = map(int, res.split('x')); L = json.load(open(cams)); L = L[int(A[6]):int(A[7])] if len(A) > 7 else L; os.makedirs(out, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend)); sc = bpy.context.scene; r, c = sc.render, sc.cycles; render_setup(sc, (W, H), int(spp), float(os.environ.get('THR', .03))); use_gpu(sc) if not os.environ.get('NOGPU') else setattr(c, 'device', 'CPU'); r.use_persistent_data = False; r.use_motion_blur = r.use_compositing = False; c.use_denoising = False; vl = sc.view_layers[0]; vl.use_pass_z = vl.use_pass_position = True; vl.cycles.denoising_store_passes = mode == 'beauty'; c.seed = 7; c.adaptive_min_samples = 64 if 'THR' in os.environ else 0
if 'FOG' in os.environ:      # so much of the street's haze, for comparing
    for n in bpy.data.materials['CityFog'].node_tree.nodes:
        k = {'VOLUME_SCATTER': 'Density', 'EMISSION': 'Strength'}.get(n.type); j = n.inputs.get(k) if k else None
        if j and not j.is_linked: j.default_value *= float(os.environ['FOG']); print('[fog]', n.type, round(j.default_value, 6))
new = asphalt.mat(); new.displacement_method = 'DISPLACEMENT'      # the road as asphalt.py has it now, whenever the file was built
for o in bpy.data.objects:
    for i in getattr(o, 'material_slots', []):
        if i.material and i.material.name.startswith('WetAsphalt'): i.material = new
if mode != 'beauty':      # data: one exact sample of how far away things are. normal: which way they face, smooth at the edges
    c.samples = 1 if mode == 'data' else int(spp); c.use_adaptive_sampling = False; vl.use_pass_normal = mode == 'normal'
    for o in bpy.data.objects:
        if 'Fog' in o.name or 'halo' in o.name.lower(): o.hide_render = True
    for m in bpy.data.materials:      # one sample cannot be half there: clear umbrellas are solid, window glass and steam are not
        for n in [n for n in (m.node_tree.nodes if m.node_tree else []) if n.type == 'MIX_SHADER']:
            t = [i for i in (1, 2) if n.inputs[i].is_linked and (n.inputs[i].links[0].from_node.type == 'BSDF_TRANSPARENT' or n.inputs[i].links[0].from_node.type == 'MIX_SHADER' and any(q.type == 'BSDF_TRANSPARENT' for q in m.node_tree.nodes))]
            if t: [m.node_tree.links.remove(l) for l in list(n.inputs[0].links)]; n.inputs[0].default_value = (t[0] == 2) != (m.name == 'u_clear')
s = r.image_settings; s.media_type = 'MULTI_LAYER_IMAGE'; s.file_format = 'OPEN_EXR_MULTILAYER'; s.color_depth = '32' if mode == 'data' else '16'; s.exr_codec = 'ZIP'
d = bpy.data.cameras.new('walk'); o = bpy.data.objects.new('walk', d); sc.collection.objects.link(o); sc.camera = o; d.sensor_width = 36; d.sensor_fit = 'HORIZONTAL'; d.clip_start = .05; d.clip_end = 8000; T0 = time.time(); n = 0
for q in L:
    f = f'{out}/{q["name"]}{"" if mode == "beauty" else "_" + mode}.exr'
    if os.path.exists(f): continue
    while mode != 'normal' and os.path.exists(f'{ROOT}/.work/PAUSE_WALK'): time.sleep(3)
    o.location = q['loc']; o.rotation_euler = (Vector(q['aim']) - Vector(q['loc'])).to_track_quat('-Z', 'Y').to_euler()
    if 'ortho' in q: d.type = 'ORTHO'; d.ortho_scale = q['ortho']
    else: d.type = 'PERSP'; d.angle = math.radians(q['hfov'])
    if 'ortho' not in q: asphalt.cut(o, W, H)
    t = time.time(); r.filepath = f'{f[:-4]}.part.exr'; c.seed += 1; bpy.ops.render.render(write_still=True); os.replace(r.filepath, f); n += 1; print(f'[walk] {q["name"]} {mode} {time.time() - t:.1f}s', flush=True)
print(f'[walk] {n} done in {time.time() - T0:.0f}s')
