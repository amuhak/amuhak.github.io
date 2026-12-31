"""The pictures outside the rooms' windows.  pwsh scene/run.ps1 scene/outside.py STREET.blend SPP WIDTH name[,name] -> .work/out/view_NAME.exr; then PY scene/outside.py clean name ... -> .work/outside_NAME.exr (linear, half floats)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
if len(sys.argv) > 1 and sys.argv[1] == 'clean':
    import numpy as np, OpenImageIO as oiio; from rooms import views
    for n in sys.argv[2:]:
        d = np.load(f'{views.ROOT}/.work/out/view_{n}.npz'); y = np.minimum(sum(d[k].astype('f4') for k in d.files if k[0] != '_'), 6); b = oiio.ImageBuf(np.ascontiguousarray(y, 'f4')); b.set_write_format('half'); b.write(views.path(n)); print(n, y.shape, y.mean())
    sys.exit()
from kit import *; from rooms import views; import time
blend, spp, width, names = argv(); bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend)); sc = bpy.context.scene; r, c = sc.render, sc.cycles; vl = sc.view_layers[0]
for o in bpy.data.objects:
    if o.name.startswith(('Sign_name', 'Lamp_name', 'Sign_gantry', 'Taxi', 'Hang_')): o.hide_render = True      # the name belongs to the street alone, and a cab must not stop in front of the window
for n in names.split(','):
    ax, d, (u0, u1), (z0, z1), eye, loc, aim, wide = views.VIEWS[n]; w, D = u1 - u0, abs(d - eye[ax == 'y']); W = int(width); H = round(W * (z1 - z0) / w); render_setup(sc, (W, H), int(spp), .03); use_gpu(sc); r.use_motion_blur = r.use_compositing = False; c.use_denoising = False; vl.cycles.denoising_store_passes = True
    s = r.image_settings; s.media_type = 'MULTI_LAYER_IMAGE'; s.file_format = 'OPEN_EXR_MULTILAYER'; s.color_depth = '16'; s.exr_codec = 'ZIP'; mid = (u0 + u1) / 2 - eye[ax == 'x']; look = math.atan2(aim[1] - loc[1], aim[0] - loc[0]); off = math.atan2(mid, D) * 1.0      # the card's middle is what looks at `aim`
    a = look + off - math.pi / 2; q = bpy.data.cameras.new(n); o = bpy.data.objects.new(n, q); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (math.pi / 2, 0, a); q.clip_end = 8000; q.sensor_fit = 'HORIZONTAL'; q.angle = 2 * math.atan(w * wide / 2 / D); q.shift_x = mid / (w * wide); q.shift_y = ((z0 + z1) / 2 - eye[2]) / w; sc.camera = o
    r.filepath = f'{ROOT}/.work/out/view_{n}.exr'; t = time.time(); bpy.ops.render.render(write_still=True); print(f'[shot] {n} {W}x{H} {time.time() - t:.0f}s')
