"""The street's road surface: stones in tar, worn paint, cracks, repairs, covers and drains, and puddles that fill the low spots.
Everything is in metres on the ground: X across (left of the picture is +), Y along (the view looks towards -Y). The puddle mask also goes out as the AOV `Water`, for the browser's ripples."""
from core import *
OIL = 1.0                                   # strength of the oil film on the puddles
PUDDLES = [(-1.8, -6.5, 3.7, 3.7), (.9, -5.6, 2.3, 2.3), (4.6, -12.5, 1.5, 2.6), (-6.6, -15.0, 1.7, 3.6), (2.0, -21.0, 2.4, 3.0), (-3.4, -31.0, 2.2, 5.0), (6.5, -27.0, 1.6, 4.5), (6.9, -3.6, 1.6, 2.0), (-7.4, -4.4, 1.5, 1.7), (-.35, -5.3, 1.9, 1.9), (-1.1, -1.7, 1.7, .75)]      # x, y, half width, half length
ALONG = [(8.1, -28.6, 1.2, 2.9), (7.7, -37.2, 1.1, 2.4), (8.3, -42.2, 1.3, 2.3), (7.8, -47.6, 1.2, 2.2), (-8.0, -37.4, 1.4, 3.0), (-7.7, -51.0, 1.3, 2.6), (7.9, -57.4, 1.3, 3.0), (-8.1, -72.9, 1.4, 3.0), (7.9, -83.0, 1.3, 2.7),      # between the walk and each door: what a front looks like twice
         (1.4, -49.5, 1.0, 3.2), (-1.2, -61.0, 1.1, 4.0), (-4.6, -67.0, 1.4, 3.2), (.9, -69.0, 1.2, 3.0), (-1.0, -79.0, 1.1, 3.2)]      # and ahead of the walker
SPILLS = [(-4.6, -6.0, 1.3), (1.3, -6.2, .9), (3.6, -11.0, 1.2), (-1.0, -4.2, .8)]      # oil: x, y, radius
COVERS = [(5.6, -9.6, 9), (-4.6, -10.6, -24), (5.4, -26.0, 40), (4.2, -40.0, 0), (-4.75, -5.35, -7), (-1.78, -.72, 8)]      # x, y, turned by degrees; the last two are close enough to read
SOAK = (.27, .14)                           # how dark the soaked stones are, barely wet / very wet
FILM, BEAD, ROUGH, FAR = (.03, .008), (.42, .11), (.09, .05), (.028, .010)      # each (where the film is thin, where it is thick): how much of the stones shows through the water's surface, how high it beads, its roughness, and the slope of beads too far away to see
SHINE, GLOW = .60, 2.2                      # the water reflects less than it would, the neon in it more: the street stays black between the streaks instead of filling with the color of the fog
CROSS = (-17.6, -13.4)                      # zebra crossing, from / to
LIMIT = (1.85, -9.2, 1.55, 3.6)              # the painted 40: x, y, width, length
DIAMONDS = [(x, y) for x in (-1.85, -6.25) for y in (-31.0, -44.0)]      # a crossing lies ahead: for the drivers who come towards the camera
def mat():
    m, g = material('WetAsphalt'); M, X = g.m, lambda a, b: g.m('MULTIPLY', a, b); add = lambda a, b: g.m('ADD', a, b); sub = lambda a, b: g.m('SUBTRACT', a, b); mx = lambda a, b: g.m('MAXIMUM', a, b); inv = lambda a: g.m('SUBTRACT', 1.0, a); ab = lambda a: g.m('ABSOLUTE', a); lerp = lambda f, a, b: add(X(inv(f), a), X(f, b))
    x, y, _ = g.xyz(g.pos()); p = g.comb(x, y, 0.0); vor = lambda v, s, f='F1': g.n('TexVoronoi', {'Vector': v, 'Scale': s}, voronoi_dimensions='2D', feature=f).outputs
    warp = lambda v, s, k: g.vm('ADD', v, g.vm('SCALE', g.vm('SUBTRACT', g.n('TexNoise', {'Vector': v, 'Scale': s, 'Detail': 3.0}).outputs[1], (.5, .5, .5)), scale=k))
    # ---- loose stones of four sizes scattered in tar and grit, the small ones filling the gaps. Every stone has its own size, height, grey and tilt; none of them line up.
    def stones(n, k, off, few):      # n cells per metre, k outline roughness
        v = vor(warp(g.vm('ADD', p, off), n * 1.7, k / n), n); t = g.xyz(v['Color']); r = add(.20, X(t[0], .34)); return X(g.rng(v['Distance'], r, X(r, .62), smooth=True), M('GREATER_THAN', t[1], few)), t
    top = height = shade = None
    for n, k, off, few, hh in ((58.0, .55, (0, 0, 0), .42, .0034), (97.0, .60, (3.1, 7.7, 0), .30, .0024), (175.0, .60, (8.3, 1.9, 0), .20, .0014), (340.0, .50, (5.9, 4.3, 0), .15, .0007)):
        a, t = stones(n, k, off, few); e = X(X(a, hh), add(.45, X(t[2], .55)))
        if top is None: top, height, shade, B = a, e, t[2], a
        else: over = M('GREATER_THAN', e, height); shade = lerp(over, shade, t[2]); height = mx(height, e); top = mx(top, X(a, .85)); B = a
    grit = g.noise(p, 620, 3, .7)
    big, mid = g.noise(p, .35, 4, .55), g.noise(p, 2.3, 5, .6); ax = ab(x); lane = sub(ab(sub(ax, lerp(M('GREATER_THAN', ax, 3.6), 1.8, 6.25))), .82); rut = g.m('EXPONENT', X(X(lane, lane), -9.0))
    bare = g.rng(add(add(mid, X(rut, .16)), X(sub(big, .5), .5)), .42, .70)                       # tyres have rubbed the tar off the stone tops
    grey = g.mix(g.rng(shade, 0, 1), (.036, .044, .052), (.42, .50, .56)); grey = g.mix(g.rng(shade, .93, .95), grey, (.40, .32, .24)); tar = g.mix(grit, (.004, .004, .005), (.022, .021, .021))
    top = X(top, g.rng(bare, 0, 1, .50, 1.0)); col = g.mix(top, tar, grey); h = add(height, X(grit, .0009))            # height in metres
    # ---- repairs: cut rectangles of newer, finer, blacker asphalt with a sealed joint
    patch = joint = None
    for cx, cy, w, l in ((-5.2, -6.4, 1.05, 2.3), (4.4, -18.5, 1.3, 3.6), (1.1, -34.0, 1.0, 6.0), (7.6, -9.2, .9, 1.6)):
        d = mx(sub(ab(sub(x, cx)), w), sub(ab(sub(y, cy)), l)); d = add(d, X(sub(g.noise(p, 6, 3), .5), .05)); a, j = g.rng(d, .01, -.01), g.rng(ab(d), .035, .018); patch, joint = (a, j) if patch is None else (mx(patch, a), mx(joint, j))
    col = g.mix(X(patch, .72), col, g.mix(grit, (.008, .008, .009), (.030, .030, .031))); h = M('MULTIPLY', h, sub(1.0, X(patch, .45)))
    # ---- cracks, jagged round the stones: long wandering ones about 5 mm wide, some sealed with tar, and a net of 3 mm ones, 10 to 25 cm apart, where the ruts are worst
    jag = warp(p, 48.0, .013); c1 = vor(warp(jag, .9, 1.1), .23, 'DISTANCE_TO_EDGE')['Distance']; c2 = vor(warp(jag, 6.0, .12), 5.8, 'DISTANCE_TO_EDGE')['Distance']; net = g.rng(add(X(rut, .22), g.noise(p, .5, 2)), .66, .76)
    seal = X(g.rng(add(c1, X(sub(g.noise(p, 14, 3), .5), .006)), .0070, .0045), g.rng(big, .47, .50)); crack = mx(X(g.rng(c1, .0010, .0003), g.rng(big, .50, .47)), X(g.rng(c2, .018, .006), net)); seal = mx(seal, joint)
    col = g.mix(seal, col, (.0045, .0045, .005)); col = g.mix(crack, col, (.003, .003, .003)); h = sub(g.m('MULTIPLY_ADD', X(h, inv(seal)), 1.0, X(seal, .0034)), X(crack, .006))
    # ---- paint: thermoplastic, worn off the stone tops first, cracked, dirty
    band = lambda v, c, w: g.rng(ab(sub(v, c)), w / 2 + .006, w / 2 - .006); dash = M('LESS_THAN', M('FRACT', M('DIVIDE', y, 9.0)), .55); away = M('LESS_THAN', y, CROSS[0] - 3.2); near = M('GREATER_THAN', y, CROSS[1] + 3.2); open_ = M('MAXIMUM', away, near)
    pa = X(X(mx(band(x, -3.6, .15), band(x, 3.6, .15)), dash), open_); pa = mx(pa, X(mx(band(x, .11, .10), band(x, -.11, .10)), open_)); pa = mx(pa, mx(band(x, 8.9, .15), band(x, -8.9, .15)))
    zy = X(g.rng(y, CROSS[0] - .01, CROSS[0] + .01), g.rng(y, CROSS[1] + .01, CROSS[1] - .01)); zebra = X(g.rng(ab(sub(M('FRACT', M('DIVIDE', add(x, 90.0), .95)), .5)), .243, .231), X(zy, M('LESS_THAN', ab(x), 8.4))); pa = mx(pa, zebra)
    pa = mx(pa, X(band(y, CROSS[1] + 2.0, .42), X(M('LESS_THAN', x, 8.4), M('GREATER_THAN', x, .3))))      # stop line of the lanes that come towards the crossing
    pa = mx(pa, X(band(y, CROSS[0] - 2.0, .42), X(M('GREATER_THAN', x, -8.4), M('LESS_THAN', x, -.3))))      # and of the lanes on the far side
    for cx, cy in DIAMONDS: pa = mx(pa, g.rng(ab(sub(add(M('DIVIDE', ab(sub(x, cx)), .75), M('DIVIDE', ab(sub(y, cy)), 2.5)), .86)), .13, .11))
    im = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mark40.png'), check_existing=True); im.colorspace_settings.name = 'Non-Color'; im.pack(); cx, cy, w, l = LIMIT
    t = g.n('TexImage', {'Vector': g.comb(g.m('MULTIPLY_ADD', sub(cx, x), 1 / w, .5), g.m('MULTIPLY_ADD', sub(cy, y), 1 / l, .5), 0.0)}, extension='CLIP'); t.image = im; yel = g.xyz(t.outputs[0])[0]; pa = mx(pa, yel)
    wear = add(add(X(g.noise(p, 7, 6, .7), .9), X(top, -.16)), X(rut, -.13)); pa = X(X(pa, g.rng(wear, .19, .31)), inv(X(g.rng(c2, .016, .006), .8))); pcol = g.mix(g.noise(p, 16, 5, .65), (.50, .49, .46), (.92, .90, .85)); pcol = g.mix(yel, pcol, g.mix(g.noise(p, 16, 5, .65), (.50, .27, .03), (.88, .50, .06)))
    col = g.mix(pa, col, pcol); h = add(X(h, sub(1.0, X(pa, .55))), X(pa, .0021))
    # ---- gutter: a strip of smooth concrete slabs along the kerb, 60 cm long, with open joints
    gut = g.rng(ax, 10.50, 10.51); slab = X(gut, g.rng(ab(sub(M('FRACT', M('DIVIDE', y, .6)), .5)), .490, .484)); edge = g.rng(ab(sub(ax, 10.505)), .012, .005)
    col = g.mix(gut, col, g.mix(g.noise(p, 11, 5, .65), (.16, .155, .145), (.40, .385, .36))); col = g.mix(mx(sub(gut, slab), edge), col, (.01, .01, .01)); h = add(X(h, inv(gut)), sub(X(slab, add(.0035, X(grit, .0004))), X(edge, .006)))
    # ---- iron, its raised parts polished by tyres and the rest full of dirt: round sewer covers (cover.py), slotted drains in the gutter every 9 m
    iron = gap = pat = None
    art = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cover.png'), check_existing=True); art.colorspace_settings.name = 'Non-Color'; art.pack()
    for cx, cy, turn in COVERS:
        c, s_ = math.cos(math.radians(turn)), math.sin(math.radians(turn)); u, v = sub(cx, x), sub(cy, y); u, v = sub(X(u, c), X(v, s_)), add(X(u, s_), X(v, c)); d = g.vm('LENGTH', g.comb(u, v, 0.0)); i = g.rng(d, .318, .314); a = g.rng(ab(sub(d, .327)), .012, .008)      # reads the right way up for the camera
        t = g.n('TexImage', {'Vector': g.comb(g.m('MULTIPLY_ADD', u, 1 / .636, .5), g.m('MULTIPLY_ADD', v, 1 / .636, .5), 0.0)}, interpolation='Cubic', extension='CLIP'); t.image = art; s_ = X(g.xyz(t.outputs[0])[0], i)
        iron, gap, pat = (i, a, s_) if iron is None else (mx(iron, i), mx(gap, a), mx(pat, s_))
    gx, gy = sub(ab(x), 10.62), sub(M('FLOORED_MODULO', y, 9.0), 4.5); dr = X(M('LESS_THAN', ab(gx), .20), M('LESS_THAN', ab(gy), .34)); slot = X(X(dr, M('LESS_THAN', M('FRACT', M('DIVIDE', gy, .062)), .52)), M('LESS_THAN', ab(gx), .165)); iron, gap = mx(iron, dr), mx(gap, slot)
    col = g.mix(iron, col, g.mix(X(pat, g.rng(g.noise(p, 9, 4), .3, .6, .55, 1.0)), g.mix(g.noise(p, 30, 4), (.012, .010, .009), (.040, .026, .018)), (1.5, 1.42, 1.32))); col = g.mix(gap, col, (.002, .002, .002)); h = sub(add(X(h, inv(iron)), X(pat, .0045)), X(gap, .02))
    # ---- water finds the low spots: ruts, gutter, sunken repairs and the big puddles. Stones stand out of it along the edge.
    low = add(add(X(sub(g.noise(g.vm('MULTIPLY', p, (1, .30, 1)), .55, 4, .5), .5), .030), sub(X(X(rut, g.rng(g.noise(g.vm('MULTIPLY', p, (1, .22, 1)), .9, 3), .30, .55)), .0125), .0022)), add(X(g.rng(ab(x), 9.7, 10.9, smooth=True), .012), X(patch, .0022))); hero = None
    ragged = add(X(sub(g.noise(p, .8, 4, .55), .5), .95), X(sub(g.noise(p, 5.0, 3), .5), .10))
    for cx, cy, w, l in PUDDLES + (ALONG if os.environ.get('WET') != '0' else []):
        r = add(g.vm('LENGTH', g.comb(M('DIVIDE', sub(x, cx), w), M('DIVIDE', sub(y, cy), l), 0.0)), ragged); r = g.rng(r, 1.15, .45, 0, .020); hero = r if hero is None else mx(hero, r)
    level = sub(add(low, hero), .0128); deep = sub(level, h); pud = g.rng(deep, -.0006, .0010, smooth=True); damp = g.rng(deep, -.021, -.003, smooth=True)
    ground = g.n('Displacement', {'Height': mx(X(deep, -1.0), 0.0), 'Midlevel': 0.0, 'Scale': 1.0, 'Normal': (0, 0, 1)}).outputs[0]      # real relief: water is flat at z = 0, stones and ground rise out of it
    col = g.vm('SCALE', col, scale=lerp(mx(pa, X(gut, .5)), g.rng(damp, 0, 1, *SOAK), 1.0)); col = g.mix(pud, col, g.mix(g.rng(deep, .0, .014), g.vm('SCALE', col, scale=.72), g.vm('SCALE', col, scale=.30)))
    # ---- surface: soaked stones under a film of rain. The film is far smoother than the stones, so it draws the neon out into streaks instead of scattering it; where it thins out, stone tops catch single glints.
    up = (0, 0, 1); wob = X(g.noise(p, 2.2, 2, .5), .00035); q = warp(p, 38.0, .011); bead = lambda n, off: g.n('TexVoronoi', {'Vector': g.vm('ADD', q, off), 'Scale': n, 'Smoothness': .55}, voronoi_dimensions='2D', feature='SMOOTH_F1').outputs['Distance']
    run = add(X(g.noise(p, 7.0, 2, .5), .0030), X(add(X(bead(84.0, (0, 0, 0)), .0019), X(bead(165.0, (4.7, 1.3, 0)), .0007)), -1.0))      # the film stands in beads over the stones: a light breaks up into a tall streak of small sharp dashes
    nb = g.n('Bump', {'Distance': 1.0, 'Strength': 1.0, 'Height': sub(h, level), 'Normal': up}).outputs[0]
    thin = g.rng(add(damp, X(sub(mid, .5), .9)), .10, .85); film = add(sub(X(h, lerp(iron, lerp(thin, FILM[0], FILM[1]), .30)), level), X(run, lerp(thin, BEAD[0], BEAD[1])))
    nc = g.n('Bump', {'Distance': 1.0, 'Strength': 1.0, 'Height': lerp(pud, film, X(wob, 1.0)), 'Normal': up}).outputs[0]
    far = g.rng(g.n('CameraData').outputs['View Distance'], 3.0, 16.0); cr = lerp(thin, ROUGH[0], ROUGH[1]); cr = M('POWER', add(M('POWER', cr, 4.0), X(far, X(lerp(thin, FAR[0], FAR[1]), lerp(thin, FAR[0], FAR[1])))), .25); cr = lerp(pud, cr, .010)      # stones smaller than a pixel count as roughness
    road = g.n('BsdfPrincipled', {'Base Color': col, 'Roughness': lerp(iron, .60, .38), 'Normal': nb, 'Coat Weight': X(SHINE, lerp(pa, 1.0, .35)), 'Coat IOR': 1.36, 'Coat Roughness': cr, 'Coat Normal': nc}).outputs[0]
    # ---- oil: a film 200 to 760 nm thick, drawn out into swirls. Its color is worked out per wavelength and tints the reflection, because at this low angle the plain film shows no color. Only on standing water: on bare stones it reads as color noise.
    f = warp(warp(g.vm('MULTIPLY', p, (1.0, .6, 1.0)), .9, 1.3), 2.6, .40); th = g.noise(f, 1.3, 3, .5); spots = g.rng(g.noise(p, .42, 2), .54, .64, smooth=True)
    for cx, cy, w in SPILLS: spots = mx(spots, g.rng(add(g.vm('LENGTH', g.comb(sub(x, cx), X(sub(y, cy), .6), 0.0)), X(sub(g.noise(p, 1.6, 4), .5), 1.1)), w, w * .55, smooth=True))
    nm = g.rng(th, .30, .72, 200.0, 760.0); wave = [M('MULTIPLY_ADD', M('COSINE', M('DIVIDE', X(nm, 4 * math.pi * 1.45), l)), -.5, .5) for l in (650.0, 540.0, 450.0)]
    tint = g.mix(OIL, (.8, .8, .8), g.vm('SCALE', g.comb(*wave), scale=1.15)); oil = X(X(spots, pud), g.n('Fresnel', {'IOR': 1.6, 'Normal': nc}).outputs[0])
    film = g.n('BsdfPrincipled', {'Base Color': tint, 'Metallic': 1.0, 'Roughness': g.m('ADD', cr, .012), 'Normal': nc}).outputs[0]
    g.out(g.n('MixShader', {0: oil, 1: road, 2: film}).outputs[0], disp=ground); a = g.n('OutputAOV', {'Value': pud}); a.aov_name = 'Water'; return m
def relief(o, px=1.5):
    """Cut the road mesh fine enough, by what the camera sees, for the stones to be real."""
    for m in o.data.materials:
        if m.name.startswith('WetAsphalt'): m.displacement_method = 'DISPLACEMENT'
    s = o.modifiers.new('relief', 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.levels = 0; s.use_adaptive_subdivision = True; s.adaptive_space = 'PIXEL'; s.adaptive_pixel_size = px
def cut(cam, W, H):
    """Cut the road by angle, whatever the resolution. Coarser stones turn into a smooth, brighter sheet of water and finer ones go dark, so every picture has to use the approved still's cut (2688 x 1512 and 1512 x 3276 at 1.5 px)."""
    f = max(W, H) / 2 / math.tan(cam.data.angle / 2) if cam.data.sensor_fit == 'AUTO' else (H / 2 / math.tan(cam.data.angle_y / 2) if cam.data.sensor_fit == 'VERTICAL' else W / 2 / math.tan(cam.data.angle_x / 2)); px = (.00069 if H > W else .000628) * f
    for m in [m for o in bpy.data.objects for m in o.modifiers if m.type == 'SUBSURF' and m.use_adaptive_subdivision]: m.adaptive_pixel_size = px
    return px
def glow():
    """Neon counts GLOW times in reflections, the big lantern and its haze only half; fog, walls and windows stay as they are."""
    for m in bpy.data.materials:
        k = GLOW if m.name[:2] in ('b_', 'g_', 'n_', 't_') or m.name == 'name_fill' else .5 if m.name in ('moon', 'halo_moon') else None
        if k is None: continue
        g = NT(m.node_tree)
        for n in [n for n in m.node_tree.nodes if n.type in ('EMISSION', 'BSDF_PRINCIPLED')]:
            i = n.inputs['Strength' if n.type == 'EMISSION' else 'Emission Strength']; v = i.links[0].from_socket if i.is_linked else i.default_value
            m.node_tree.links.new(g.m('MULTIPLY', v, g.m('MULTIPLY_ADD', g.n('LightPath').outputs['Is Glossy Ray'], k - 1, 1.0)), i)
