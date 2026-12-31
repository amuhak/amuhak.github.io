"""The city's fog is one solid block, rooms included. hollow() cuts each room out of it, so that the haze stays in the street. A closed box facing inwards is a hole in the block: the fog stays one even density, which is what makes it quick."""
import bpy, math
from mathutils import Vector, Matrix
LOT = dict(post=(1, 17.7, -29.85, -2.9), station=(1, 17.2, -48.1, -11.0), workshop=(-1, 17.4, -51.95, -3.9), school=(1, 16.2, -58.65, -10.6), jobs=(-1, 17.5, -74.1, -3.6), raytracing=(1, 17.5, -38.35, -2.9), onebrc=(1, 17.5, -42.85, -2.9), arcade=(-1, 16.4, -38.1, -5.5))      # fronts.LOT, and cafe.py's place for the arcade
ROOMS = dict(post=(-2.57, 2.57, -2.66, 1.97, .012, 2.98), station=(-2.70, 2.88, -10.70, -4.70, .012, 2.68), workshop=(-2.98, 2.98, -3.50, .88, .012, 2.68), school=(-1.27, 5.98, -10.25, -.02, .012, 2.84), jobs=(-2.28, 2.82, -3.30, 1.53, .012, 2.68), raytracing=(-2.03, 2.03, -2.62, 1.53, .012, 2.98), onebrc=(-2.03, 2.03, -2.50, .90, .012, 2.98), arcade=(-3.85, 3.85, -5.20, 3.05, .012, 2.74))      # x, y, z in each room's own coordinates, just inside its walls
def hollow(only=None):
    o = bpy.data.objects['CityFog']; me = o.data; I = o.matrix_world.inverted(); V = [v.co.copy() for v in me.vertices]; F = [list(p.vertices) for p in me.polygons]; m = me.materials[0]
    for n, (x0, x1, y0, y1, z0, z1) in ROOMS.items():
        if only and n not in only: continue
        s, X, y, f = LOT[n]; M = I @ Matrix.Translation((s * (X - f), y, .15)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'Z'); k = len(V)
        V += [M @ Vector(p) for p in ((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1))]
        F += [[k + i for i in q] for q in ((0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3))]      # facing into the hole
    new = bpy.data.meshes.new('CityFog'); new.from_pydata(V, [], F); new.materials.append(m); o.data = new; print('[air]', len(F) // 6 - 1, 'rooms cut out of the fog')
