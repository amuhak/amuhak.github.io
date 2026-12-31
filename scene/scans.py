"""Scanned surfaces and objects from Poly Haven (CC0: free for anything, no credit needed).  python scene/scans.py  -> .work/scans/NAME/{col,rough,disp}.* and .work/scans/models/NAME/"""
import sys, os, json, subprocess; from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); OUT = f'{ROOT}/.work/scans'
SURF = dict(granular_concrete='4k', concrete_wall_007='4k', concrete_wall_006='4k', dirty_concrete='4k', plastered_wall='4k', plastered_wall_03='4k', painted_plaster_wall='4k', grey_plaster='2k', green_metal_rust='4k', rusty_metal_sheet='2k', rusty_metal_04='4k', painted_concrete_02='4k', concrete_floor_worn_001='4k', wood_table_worn='8k', walnut_veneer='8k', plywood='8k', oak_veneer_01='8k', old_wooden_floor_03='8k', bamboo_veneer='8k', ash_veneer='8k', teak_veneer='8k', red_brick_03='8k', rough_linen='2k', caban='2k', denim_fabric_03='2k', cotton_jersey='2k', linoleum_brown='4k', clay_plaster='4k', brown_leather='2k')
MODEL = ('cardboard_box_01', 'exterior_aircon_unit', 'plastic_crate_02', 'metal_trash_can', 'modular_electric_cables', 'standing_chalkboard_01', 'industrial_wall_lamp', 'modular_metal_gutter', 'trashbag', 'plastic_broom', 'utility_box_02', 'potted_plant_01', 'power_box_01', 'wooden_bucket_02', 'television_02')
def get(u, f):
    if os.path.exists(f): return 0
    os.makedirs(os.path.dirname(f), exist_ok=True); subprocess.run(['curl', '-sf', '-m', '240', '--retry', '3', '-A', 'Mozilla/5.0', '-o', f + '.part', u], check=True); os.replace(f + '.part', f); return os.path.getsize(f)
def files(n): return json.loads(subprocess.run(['curl', '-sf', '-m', '30', '--retry', '3', '-A', 'Mozilla/5.0', f'https://api.polyhaven.com/files/{n}'], check=True, capture_output=True).stdout)
def surf(n, r):
    q = files(n); J = []
    for k, o, e in (('Diffuse', 'col', 'jpg'), ('Rough', 'rough', 'jpg'), ('Displacement', 'disp', 'png')):
        if k not in q: print('no', k, n, list(q)); continue
        v = q[k].get(r) or q[k]['2k']; e = e if e in v else 'jpg'; J.append((v[e]['url'], f'{OUT}/{n}/{o}.{e}'))
    return J
def model(n):
    v = files(n)['gltf']['2k']['gltf']; d = f'{OUT}/models/{n}'; ok = lambda p: '..' not in p and not os.path.isabs(p); return [(v['url'], f'{d}/{n}.gltf')] + [(w['url'], f'{d}/{p}') for p, w in v['include'].items() if ok(p)]
if __name__ == '__main__':
    with ThreadPoolExecutor(8) as ex: J = [j for l in list(ex.map(lambda a: surf(*a), SURF.items())) + list(ex.map(model, MODEL)) for j in l]
    with ThreadPoolExecutor(8) as ex: print(len(J), 'files', sum(ex.map(lambda j: get(*j), J)) // 10 ** 6, 'MB new')
