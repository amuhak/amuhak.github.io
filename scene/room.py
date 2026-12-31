"""Build one room's scene.  pwsh scene/run.ps1 scene/room.py ROOM land|port   -> .work/room_ROOM_VIEW.blend and .json (corners of its live surfaces)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import importlib, json, time
def main(room, view):
    t = time.time(); sc = reset(); C.MT.clear(); SURF.clear(); world((.004, .006, .010), (.012, .010, .014)); mats(); K = Kit(room); importlib.import_module(f'rooms.{room}').build(K, view); vl = sc.view_layers[0]
    for k in (room, 'live'): vl.lightgroups.add(name=k)
    sc.world.lightgroup = room; render_setup(sc); out = f'{ROOT}/.work/room_{room}_{view}'; bpy.ops.wm.save_as_mainfile(filepath=out + '.blend', compress=True); json.dump(SURF, open(out + '.json', 'w')); print(f'[room] {room} {view} {time.time() - t:.0f}s')
main(*argv())
