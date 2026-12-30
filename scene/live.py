"""The stretch of street that a browser traces live (src/live).  pwsh scene/run.ps1 scene/live.py BLEND OUTDIR maps|behind|mesh|env|far|probe
maps: what every surface is made of, seen from the standpoint (main; sharp: twice as fine, for photo mode) and from a few dozen more places (fill), as EXR. behind: from the standpoint once more, but every ray goes on through the first thing it meets (src/art/live/sharp/depth.bin says where that is), so this is what stands behind it: photo mode looks past edges. mesh: the scene thinned to what a visitor can tell apart, plus its lamps, as mesh.npz (no graphics card). env: the city beyond, all round, as EXR. far: the part of it that shows at the end of the street, eight times as fine. probe: everything all round, small: the one reflection picture an ordinary game would have here.
Then .work/blender/5.3/python/bin/python.exe scene/live_pack.py OUTDIR, and live_more.py for env, behind and far -> src/art/live"""
import sys, os; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [f'{ROOT}/.work/roller', f'{ROOT}/scene']
from core import *; import time, json, math, numpy as np, asphalt
blend, out, mode = argv()[:3]; out = os.path.abspath(out); os.makedirs(out, exist_ok=True); T0 = time.time()
EYE, AIM, FOV, MAP, SIZE = (-12.7, -27.3, .85), (-9.3, -50.0, 3.3), 74, 104, (2560, 1792); FAR = 165; Y0, Y1 = EYE[1] - FAR, 0; BUDGET = int(os.environ.get('TRIS', 400000)); FINE = [round(v * 256) / 256 for v in (.5 - 17 / 360, .5 + 12 / 360, .5 - 2 / 180, .5 + 25 / 180)]      # left, right, bottom, top of `far` in `env`
json.dump(dict(eye=EYE, aim=AIM, fov=FOV, map=MAP, size=SIZE, far=FAR), open(f'{out}/view.json', 'w')); bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend)); sc = bpy.context.scene; vl = sc.view_layers[0]; FOGGY = lambda o: 'Fog' in o.name or 'halo' in o.name.lower()
for o in [o for o in bpy.data.objects if o.name.startswith('who_') and (o.matrix_world @ (sum((Vector(c) for c in o.bound_box), Vector()) / 8) - Vector(EYE)).length < 5]: print('[live] steps out of the view:', o.name); bpy.data.objects.remove(o)
def kinds(m):      # the shaders a material is made of
    o = m.node_tree and next((n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output and n.inputs[0].is_linked), None); S, st = [], [o.inputs[0].links[0].from_node] if o else []
    while st: n = st.pop(); S.append(n); st += [q.links[0].from_node for q in n.inputs if q.type == 'SHADER' and q.is_linked]
    return S
def cam(q, W, H):
    d = bpy.data.cameras.new('live'); o = bpy.data.objects.new('live', d); sc.collection.objects.link(o); sc.camera = o; d.sensor_fit = 'HORIZONTAL'; d.angle = math.radians(q['hfov']); d.clip_start = .05; d.clip_end = 8000; o.location = q['loc']; o.rotation_euler = (Vector(q['aim']) - Vector(q['loc'])).to_track_quat('-Z', 'Y').to_euler(); return o
def exr(): s = sc.render.image_settings; s.media_type = 'MULTI_LAYER_IMAGE'; s.file_format = 'OPEN_EXR_MULTILAYER'; s.color_depth = '16'; s.exr_codec = 'ZIP'
if mode in ('maps', 'behind'):
    r, c = sc.render, sc.cycles; render_setup(sc, SIZE, 8, 0); use_gpu(sc); exr(); r.use_persistent_data = False; r.use_motion_blur = r.use_compositing = False; c.use_denoising = c.use_adaptive_sampling = False; c.max_bounces = 0; c.transparent_max_bounces = 0; new = asphalt.mat(); new.displacement_method = 'DISPLACEMENT'
    for n in ('z', 'normal', 'diffuse_color', 'glossy_color', 'emit'): setattr(vl, 'use_pass_' + n, True)
    a = vl.aovs.add(); a.name = 'mat'; a.type = 'COLOR'; a = vl.aovs.add(); a.name = 'thin'; a.type = 'VALUE'; [setattr(o, 'hide_render', True) for o in bpy.data.objects if FOGGY(o) or o.type == 'LIGHT']
    for o in bpy.data.objects:
        for i in getattr(o, 'material_slots', []):
            if i.material and i.material.name.startswith('WetAsphalt'): i.material = new
    def value(t, n):      # (roughness, varnish or water on top, that layer's roughness) of a shader node, as sockets or numbers
        new = t.nodes.new; get = lambda s: s.links[0].from_socket if s.is_linked else float(s.default_value)
        if n.type == 'BSDF_PRINCIPLED': return [get(n.inputs['Roughness']), get(n.inputs['Coat Weight']), get(n.inputs['Coat Roughness'])]
        if n.type in ('BSDF_GLOSSY', 'BSDF_REFRACTION', 'BSDF_GLASS'): return [get(n.inputs['Roughness']), 0., 0.]
        if n.type in ('MIX_SHADER', 'ADD_SHADER'):
            i = (1, 2) if n.type == 'MIX_SHADER' else (0, 1); A, B = [value(t, n.inputs[k].links[0].from_node) if n.inputs[k].is_linked else [1., 0., 0.] for k in i]; f = get(n.inputs[0]) if n.type == 'MIX_SHADER' else .5; R = []
            for x, y in zip(A, B):
                m = new('ShaderNodeMix'); m.data_type = 'FLOAT'
                for s, v in ((m.inputs[0], f), (m.inputs[2], x), (m.inputs[3], y)): t.links.new(v, s) if hasattr(v, 'links') else setattr(s, 'default_value', v)
                R.append(m.outputs[0])
            return R
        return [1., 0., 0.]
    for m in {i.material for o in bpy.data.objects for i in getattr(o, 'material_slots', []) if i.material}:
        S = kinds(m)
        if not S: continue
        t = m.node_tree; k = t.nodes.new('ShaderNodeCombineColor'); [t.links.new(v, k.inputs[i]) if hasattr(v, 'links') else setattr(k.inputs[i], 'default_value', v) for i, v in enumerate(value(t, S[0]))]; q = t.nodes.new('ShaderNodeOutputAOV'); q.aov_name = 'mat'; t.links.new(k.outputs[0], q.inputs[0])
        x = next((n for n in S if n.type == 'MIX_SHADER' and any(n.inputs[i].is_linked and n.inputs[i].links[0].from_node.type == 'BSDF_TRANSLUCENT' for i in (1, 2))), None)
        if x: q = t.nodes.new('ShaderNodeOutputAOV'); q.aov_name = 'thin'; f = .5 if x.inputs[0].is_linked else x.inputs[0].default_value; q.inputs['Value'].default_value = f if x.inputs[2].links[0].from_node.type == 'BSDF_TRANSLUCENT' else 1 - f
        for n in S:      # clear things are left out of the maps: what is behind them is wanted
            if n.type == 'MIX_SHADER' and any(q.type == 'BSDF_TRANSPARENT' for q in S) and m.name != 'u_clear': m.surface_render_method = 'BLENDED'
    glass = {m for m in bpy.data.materials if any(n.type in ('BSDF_TRANSPARENT', 'BSDF_REFRACTION', 'BSDF_GLASS') for n in kinds(m)) and m.name != 'u_clear'}; clear = bpy.data.materials.new('clear'); clear.use_nodes = True; t = clear.node_tree; t.nodes.clear(); t.links.new(t.nodes.new('ShaderNodeBsdfTransparent').outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); c.transparent_max_bounces = 32
    for o in bpy.data.objects:
        for i in getattr(o, 'material_slots', []):
            if i.material in glass: i.material = clear
    if mode == 'behind':
        import gzip; W, H = SIZE[0] * 2, SIZE[1] * 2; b = np.frombuffer(gzip.decompress(open(f'{ROOT}/src/art/live/sharp/depth.bin', 'rb').read()), 'u1').reshape(2, H, W).astype('i8'); q = b[0] + b[1] * 256; q = np.where(q & 1, 65535 - (q >> 1), q >> 1); q = np.cumsum(np.cumsum(q, 0), 1) & 65535; z = np.where(q > 0, .5 * 65535 / np.maximum(q, 1), 1e9); print('[live] first things, from', z.min().round(2), 'm; no more:', (q == 0).mean().round(3))
        im = bpy.data.images.new('first', W, H, alpha=False, float_buffer=True, is_data=True); im.pixels.foreach_set(np.repeat(z[::-1, :, None], 4, 2).astype('f4').ravel()); im.pack(); c.transparent_max_bounces = 256
        for m in {i.material for o in bpy.data.objects for i in getattr(o, 'material_slots', []) if i.material and i.material.node_tree} - {clear}:
            t = m.node_tree; new, link = t.nodes.new, t.links.new; math_ = lambda op, a, b, k=0.: (lambda n: ([link(v, n.inputs[i]) if hasattr(v, 'links') else setattr(n.inputs[i], 'default_value', v) for i, v in enumerate((a, b, k))], setattr(n, 'operation', op), n.outputs[0])[2])(new('ShaderNodeMath'))
            x = new('ShaderNodeTexImage'); x.image = im; x.interpolation = 'Closest'; link(new('ShaderNodeTexCoord').outputs['Window'], x.inputs[0]); near = math_('LESS_THAN', new('ShaderNodeCameraData').outputs['View Z Depth'], math_('MULTIPLY_ADD', x.outputs[0], 1.004, .3)); over = math_('MULTIPLY', math_('MAXIMUM', near, new('ShaderNodeNewGeometry').outputs['Backfacing']), new('ShaderNodeLightPath').outputs['Is Camera Ray']); left = math_('SUBTRACT', 1., over)
            for n in list(t.nodes):
                if n.type == 'OUTPUT_AOV':
                    for s in n.inputs[:2]:
                        if s.is_linked or n.aov_name == 'thin' and s.name == 'Value': v = new('ShaderNodeVectorMath'); v.operation = 'SCALE'; link(s.links[0].from_socket, v.inputs[0]) if s.is_linked else setattr(v.inputs[0], 'default_value', [s.default_value] * 3); link(left, v.inputs['Scale']); link(v.outputs[0], s)
                if n.type == 'OUTPUT_MATERIAL' and n.inputs[0].is_linked: k = new('ShaderNodeMixShader'); link(over, k.inputs[0]); link(n.inputs[0].links[0].from_socket, k.inputs[1]); link(new('ShaderNodeBsdfTransparent').outputs[0], k.inputs[2]); link(k.outputs[0], n.inputs[0])
    L = [dict(name='main', loc=EYE, aim=AIM, hfov=MAP)] + [dict(name=f'f{n:02d}', loc=l, aim=a, hfov=100) for n, (l, a) in enumerate([((x, y, 1.7), (x * .9, y - 10, 1.7 + p), ) for y in (-8, -24, -40, -58, -78, -100, -128) for x, p in ((-11.5, 2.4), (11.5, 2.4))] + [((x, y, 2.2), (-x, y - 3, 4.6)) for y in (-14, -30, -42, -54, -70, -92) for x in (-6, 6)] + [((0, y, 9), (0, y - 10, 13)) for y in (-10, -45, -85)] + [((x, y, 1.6), (x, y + 10, 3.6)) for y in (-60, -95) for x in (-11.5, 11.5)])]
    for q in [dict(L[0], name='behind')] if mode == 'behind' else L + [dict(L[0], name='sharp')]:
        f = f'{out}/{q["name"]}.exr'
        if os.path.exists(f): continue
        k = dict(main=2, sharp=4, behind=int(os.environ.get('FINE', 4))).get(q['name'], 0); main = k > 0; W, H = (SIZE[0] * k, SIZE[1] * k) if main else (1152, 640); c.samples = 1 if main else 8; c.pixel_filter_type = 'BOX' if main else 'BLACKMAN_HARRIS'; c.filter_width = .01 if main else 1.5; r.resolution_x, r.resolution_y = W, H; o = cam(q, W, H); asphalt.cut(o, W, H); t = time.time(); r.filepath = f'{f[:-4]}.part.exr'; bpy.ops.render.render(write_still=True); os.replace(r.filepath, f); print(f'[live] {q["name"]} {time.time() - t:.1f}s', flush=True)
    if mode == 'maps': json.dump(L, open(f'{out}/cams.json', 'w'))
elif mode in ('env', 'far', 'probe'):
    r, c = sc.render, sc.cycles; fine = mode == 'far'; far = mode != 'probe'; render_setup(sc, (24576, 12288) if fine else (4096, 2048) if far else (1024, 512), 512 if fine else 160, .01 if fine else .02); use_gpu(sc); exr(); r.use_compositing = r.use_motion_blur = False; o = cam(dict(loc=EYE, aim=(EYE[0], EYE[1] - 10, EYE[2]), hfov=90), 1, 1); d = o.data; d.type = 'PANO'; d.panorama_type = 'EQUIRECTANGULAR'; d.clip_start = FAR if far else .4; r.filepath = f'{out}/{mode}.exr'; r.use_border = True; r.use_crop_to_border = fine; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = FINE if fine else (0, 1, .47 if far else 0, 1); c.use_denoising = True; bpy.ops.render.render(write_still=True); print(f'[live] {mode} {time.time() - T0:.0f}s')
else:
    E = np.array(EYE); dg = bpy.context.evaluated_depsgraph_get(); I, LAMPS, meshes, glass = [], [], {}, {}; look = np.array(AIM) - E; look /= np.linalg.norm(look)
    for i in dg.object_instances:
        o = i.object; M = np.array(i.matrix_world)
        if o.type == 'LIGHT':
            d = o.data; p = M[:3, 3]
            if not Y0 < p[1] < Y1 + 6 or not i.show_self: continue
            ax = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0); s = np.linalg.norm(M[:3, :3], axis=0); LAMPS.append(dict(type=d.type, name=o.name, loc=p.tolist(), x=ax[:, 0].tolist(), y=ax[:, 1].tolist(), n=(-ax[:, 2]).tolist(), power=d.energy * 2 ** getattr(d, 'exposure', 0), color=list(d.color), size=[d.size * s[0], (d.size_y if d.shape in ('RECTANGLE', 'ELLIPSE') else d.size) * s[1]] if d.type == 'AREA' else [getattr(d, 'shadow_soft_size', .05)], spot=[d.spot_size, d.spot_blend] if d.type == 'SPOT' else None, spread=getattr(d, 'spread', math.pi), shine=bool(bpy.data.objects[o.name].visible_glossy), round=d.type == 'AREA' and d.shape in ('DISK', 'ELLIPSE'))); continue
        if o.type not in ('MESH', 'CURVE', 'FONT') or FOGGY(o) or o.hide_render: continue
        B = np.array([M[:3, :3] @ np.array(c) + M[:3, 3] for c in o.bound_box]); lo, hi = B.min(0), B.max(0)
        if hi[1] < Y0 or lo[1] > Y1 or lo[0] > 60 or hi[0] < -60: continue
        k = o.data.name
        if k not in meshes:
            me = bpy.data.meshes.new_from_object(o, depsgraph=dg); me.calc_loop_triangles(); n = len(me.loop_triangles); meshes[k] = (me, n, [s.material.original if s.material else None for s in o.material_slots])
        if meshes[k][1]: I.append((k, M, lo, hi))
    print('[live]', len(I), 'things,', sum(meshes[q[0]][1] for q in I), 'triangles,', len(LAMPS), 'lamps', f'{time.time() - T0:.0f}s', flush=True)
    # long things are cut where they get far, so that each piece can be thinned by how large it looks
    CUT = (0, 14, 32, 62, 108, 1e9); own = bpy.data.scenes.new('thin'); tmp = own.collection; parts = []
    def arrays(me):
        n = len(me.vertices); V = np.empty(n * 3, 'f4'); me.vertices.foreach_get('co', V); me.calc_loop_triangles(); m = len(me.loop_triangles); F = np.empty(m * 3, 'i4'); me.loop_triangles.foreach_get('vertices', F); A = np.empty(m, 'i4'); me.loop_triangles.foreach_get('material_index', A); K = np.empty(m * 9, 'f4'); me.loop_triangles.foreach_get('split_normals', K); return V.reshape(-1, 3), F.reshape(-1, 3), A, K.reshape(-1, 3, 3)
    def lump(V, F, A, K, goal):      # where collapsing edges gets stuck (loose shells, slits): points that share a small cube become one
        lo, hi, o = V.min(0), V.max(0), (V, F, A, K); a, b = 0., float((hi - lo).max()) / 2
        for _ in range(9):
            c = (a + b) / 2 if a else b / 8; q = np.floor((V - lo) / c).astype('i8'); _, first, inv = np.unique(q @ np.array([1 << 42, 1 << 21, 1]), return_index=True, return_inverse=True); f = inv.reshape(-1)[F]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
            _, one = np.unique(np.sort(f[ok], 1), axis=0, return_index=True); n = len(one)
            if n > goal: a = c
            else:
                b = c
                if n >= max(2, goal * .5): o = (V[first], f[ok][one], A[ok][one], K[ok][one])
                if n >= goal * .8: break
        return o
    def seen(lo, hi): p = np.clip(E, lo, hi); d = max(1.2, np.linalg.norm(p - E)); r = np.linalg.norm(hi - lo) / 2; f = np.dot((lo + hi) / 2 - E, look) / max(1e-6, np.linalg.norm((lo + hi) / 2 - E)); return 1100 * min(r, 14) / d * (1 if f > .45 else .22)
    for k, M, lo, hi in I:
        if (hi - lo).max() < 18 or meshes[k][1] < 200: parts.append((k, None, M, seen(lo, hi), meshes[k][1])); continue
        me = meshes[k][0]; V, F, A, K = arrays(me); C = V[F].mean(1) @ M[:3, :3].T + M[:3, 3]; D = np.linalg.norm(C - E, axis=1); D = np.where((C - E) @ look < -3, D * 3, D); ok = (C[:, 1] > Y0) & (C[:, 1] < Y1 + 4)
        for a, b in zip(CUT, CUT[1:]):
            s = np.where(ok & (D >= a) & (D < b))[0]
            if not len(s): continue
            u, f = np.unique(F[s], return_inverse=True); n = bpy.data.meshes.new('cut'); n.from_pydata(V[u].tolist(), [], f.reshape(-1, 3).tolist()); [n.materials.append(q) for q in meshes[k][2]]; n.polygons.foreach_set('material_index', A[s]); kk = f'{k}|{a}|{len(parts)}'; meshes[kk] = (n, len(s), meshes[k][2]); parts.append((kk, None, M, 1100 * 11 / max(a, 6), len(s)))
    # how many triangles each thing may keep: more for what looks larger, never more than it has
    want = np.array([p[3] for p in parts]) ** 1.15; have = np.array([p[4] for p in parts], float); lo_, hi_ = 0, 1e4
    for _ in range(60):
        c = (lo_ + hi_) / 2; tot = np.minimum(have, 4 + c * want).sum(); lo_, hi_ = (c, hi_) if tot < BUDGET else (lo_, c)
    goal = np.minimum(have, 4 + lo_ * want); cache, P, N, X, Y = {}, [], [], [], []; mats = {}; big = {}
    for (k, _, M, _, _), g in zip(parts, goal):
        me, n, slots = meshes[k]; step = min(0, math.ceil(math.log2(max(g, 4) / n) * 2) / 2); key = (k, step)
        if key not in cache:
            o = bpy.data.objects.new('t', me); tmp.objects.link(o)
            if step < 0:
                if n > 60: m = o.modifiers.new('w', 'WELD'); m.merge_threshold = 1e-4
                m = o.modifiers.new('d', 'DECIMATE'); m.ratio = max(2 ** step, 4 / n); m.use_collapse_triangulate = True
            own.view_layers[0].update(); q = own.view_layers[0].depsgraph; e = o.evaluated_get(q); d = e.to_mesh(); r = tuple(np.copy(a) for a in arrays(d)); cache[key] = lump(*r, max(n * 2 ** step, 4)) if step < 0 and len(r[1]) > 1.35 * n * 2 ** step and len(r[1]) > 12 else r; e.to_mesh_clear(); bpy.data.objects.remove(o)
        V, F, A, K = cache[key]
        if not len(F): continue
        R = M[:3, :3]; W = V @ R.T + M[:3, 3]; G = K @ np.linalg.inv(R); G /= np.maximum(np.linalg.norm(G, axis=2, keepdims=True), 1e-9); f = F[:, ::-1] if np.linalg.det(R) < 0 else F; G = G[:, ::-1] if np.linalg.det(R) < 0 else G
        ids = np.array([mats.setdefault(s.name if s else '-', len(mats)) for s in slots] or [mats.setdefault('-', len(mats))]); P.append(W[f].astype('f4')); N.append(G.astype('f4')); X.append(ids[np.clip(A, 0, len(ids) - 1)]); big[k.split('|')[0]] = big.get(k.split('|')[0], 0) + len(F)
    P, N, X = np.concatenate(P), np.concatenate(N), np.concatenate(X); keep = (P[..., 1].min(1) > Y0 - 8) & (P[..., 1].max(1) < Y1 + 12) & (np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-8); P, N, X = P[keep], N[keep], X[keep]
    info = {}; fog = bpy.data.materials['CityFog'].node_tree.nodes; v = next(n for n in fog if n.type == 'VOLUME_SCATTER'); e = next(n for n in fog if n.type == 'EMISSION'); FOG = dict(color=list(v.inputs['Color'].default_value)[:3], density=v.inputs['Density'].default_value, g=v.inputs['Anisotropy'].default_value, glow=[c * e.inputs['Strength'].default_value for c in list(e.inputs['Color'].default_value)[:3]], linked=[i.name for n in (v, e) for i in n.inputs if i.is_linked]); print('[live] fog', FOG)
    for n, i in mats.items():
        m = bpy.data.materials.get(n); S = kinds(m) if m else []; T = {s.type for s in S}; p = next((s for s in S if s.type == 'BSDF_PRINCIPLED'), None); g = lambda k, d: d if not p or p.inputs[k].is_linked else (list(p.inputs[k].default_value)[:3] if hasattr(p.inputs[k].default_value, '__len__') else p.inputs[k].default_value)
        info[i] = dict(name=n, glass=bool(T & {'BSDF_TRANSPARENT', 'BSDF_REFRACTION', 'BSDF_GLASS'}) and n != 'u_clear', skip=n in ('fl_sheer', 'sh_steam', 'CityFog') or not S, thin='BSDF_TRANSLUCENT' in T, base=g('Base Color', [.18, .16, .14]), rough=g('Roughness', .6), metal=g('Metallic', 0.), coat=g('Coat Weight', 0.))
    ok = ~np.isin(X, [i for i, q in info.items() if q['skip']]); np.savez(f'{out}/mesh.npz', P=P[ok], N=N[ok], X=X[ok]); json.dump(dict(mats=info, lamps=LAMPS, fog=FOG), open(f'{out}/mesh.json', 'w'), default=float); print('[live]', int(ok.sum()), 'triangles kept,', len(cache), 'pieces thinned', sorted(big.items(), key=lambda q: -q[1])[:14], f'{time.time() - T0:.0f}s')
