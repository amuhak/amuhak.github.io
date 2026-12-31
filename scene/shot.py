"""Render one view as a multilayer EXR, one light layer per sign.
pwsh scene/run.ps1 scene/shot.py --blend .work/street.blend --cam land --res 960x540 --spp 32 --out .work/out/a.exr [--border x0,x1,y0,y1] [--seed 1] [--raw 1 = keep noise, write albedo and normal] [--data 1 = positions only]"""
import sys, os; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [f'{ROOT}/.work/roller', f'{ROOT}/scene']
from core import *; import time, cams, asphalt
A = argv(); a = {A[i][2:]: A[i + 1] for i in range(0, len(A), 2)}; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a.get('blend', '.work/street.blend'))); sc = bpy.context.scene; r, c = sc.render, sc.cycles
W, H = map(int, a.get('res', '960x540').split('x')); render_setup(sc, (W, H), int(a.get('spp', 32)), float(a.get('thr', .03))); c.adaptive_min_samples = int(a.get('min', 0)); c.seed = int(a.get('seed', 1)); use_gpu(sc); sc.frame_set(int(a.get('frame', 1)))
asphalt.cut(cams.place(a.get('cam', 'land'), W / H), W, H)
if 'border' in a: r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = map(float, a['border'].split(','))
r.use_motion_blur = False; r.use_compositing = False; vl = sc.view_layers[0]; vl.use_pass_z = vl.use_pass_position = True
if a.get('raw') == '1': c.use_denoising = False; vl.cycles.denoising_store_passes = True
else: vl.cycles.denoising_store_passes = True
if a.get('data') == '1':       # positions and distances only: fog would hide them
    c.samples = 1; c.use_adaptive_sampling = c.use_denoising = False
    for o in bpy.data.objects:
        if 'Fog' in o.name or 'halo' in o.name.lower(): o.hide_render = True
s = r.image_settings; s.media_type = 'MULTI_LAYER_IMAGE'; s.file_format = 'OPEN_EXR_MULTILAYER'; s.color_depth = '16'; s.exr_codec = 'ZIP'; out = os.path.abspath(a['out']); os.makedirs(os.path.dirname(out), exist_ok=True); r.filepath = out
t = time.time(); bpy.ops.render.render(write_still=True); print(f'[shot] {a["out"]} {time.time() - t:.0f}s')
