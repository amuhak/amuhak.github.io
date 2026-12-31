"""The site's cameras. Each: position, aim, vertical field of view in degrees (landscape: horizontal)."""
import bpy, math
from mathutils import Vector
from layout import CAMS
def place(name, aspect):
    k = CAMS[name]; d = bpy.data.cameras.new(name); o = bpy.data.objects.new(name, d); bpy.context.scene.collection.objects.link(o); d.sensor_width = 36; d.clip_start = .02; d.clip_end = 8000; o.location = k['loc']
    o.rotation_euler = (Vector(k['aim']) - Vector(k['loc'])).to_track_quat('-Z', 'Y').to_euler()
    if 'hfov' in k: d.sensor_fit = 'HORIZONTAL'; d.angle = math.radians(k['hfov'])
    else: d.sensor_fit = 'VERTICAL'; d.sensor_height = 36; d.angle_y = math.radians(k['vfov'])
    if 'fstop' in k: d.dof.use_dof = True; d.dof.aperture_fstop = k['fstop']; d.dof.focus_distance = (Vector(k['aim']) - Vector(k['loc'])).length
    bpy.context.scene.camera = o; return o
