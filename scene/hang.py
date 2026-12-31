"""The tall street for the walk: the copies of the four small signs under the name's gantry come down, the shops' own hang over their doors as in the wide street.
pwsh scene/run.ps1 scene/hang.py IN_port.blend OUT.blend"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy; a, b = sys.argv[sys.argv.index('--') + 1:][:2]; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a)); L = [o for o in bpy.data.objects if o.name.startswith(('Hang_', 'Lamp_hang_'))]; print('[hang]', sorted(o.name for o in L))
if len(L) != 8: raise SystemExit('the hanging signs are not all there')
[bpy.data.objects.remove(o) for o in L]; bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(b), compress=True)
