"""What the street is made of, for someone standing in front of it: scanned surfaces at their true size, tiles with real relief, dirt that follows the building.
pwsh scene/run.ps1 scene/skins.py IN.blend OUT.blend       (fronts.py also calls apply() itself)
Everything is in metres in the world: a wall's surface runs along the street (u) and up (v), a floor's across (u) and along (v). Heights are metres too, so a 2 mm joint is 2 mm deep."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import json, re
S = json.load(open(f'{ROOT}/scene/scans.json')); SC = f'{ROOT}/.work/scans'; FLOOR = .15; LIM = None      # LIM: in a shop, how far from the middle of the street the rain reaches
def begin(m): m.node_tree.nodes.clear(); return C.NT(m.node_tree)
def X(g, *a):
    r = a[0]
    for b in a[1:]: r = g.m('MULTIPLY', r, b)
    return r
def add(g, *a):
    r = a[0]
    for b in a[1:]: r = g.m('ADD', r, b)
    return r
inv = lambda g, a: g.m('SUBTRACT', 1.0, a)
def flat(g):
    """The surface's own two metres, whichever way it faces -> u, v, how much it is a floor."""
    ge = g.n('NewGeometry').outputs; x, y, z = g.xyz(ge['Position']); nx, ny, nz = (g.m('ABSOLUTE', q) for q in g.xyz(ge['True Normal'])); fl = g.m('GREATER_THAN', nz, .7); sx = g.m('GREATER_THAN', nx, ny); L = lambda f, a, b: g.m('ADD', X(g, inv(g, f), a), X(g, f, b))
    return L(fl, L(sx, x, y), x), L(fl, z, y), fl
def image(g, n, kind, q):
    f = S[n]['disp'] if kind == 'disp' else f'{kind}.jpg'; im = bpy.data.images.load(f'{SC}/{n}/{f}', check_existing=True); im.colorspace_settings.name = 'sRGB' if kind == 'col' else 'Non-Color'; t = g.n('TexImage', {'Vector': q}); t.image = im; return t.outputs[0]
def scan(g, n, u, v, turn=False, shift=None, twice=True, scale=1.0):
    """-> colour relative to the scan's average, roughness, height from -1 to 1. Seen twice, at two sizes and places, so that nothing repeats."""
    k = 1 / S[n]['size'] / scale; a, b = (v, u) if turn else (u, v); q = g.vm('SCALE', g.comb(a, b, 0.0), scale=k); q = g.vm('ADD', q, shift) if shift is not None else q; mean = S[n]['mean']; mid, dev = S[n]['mid'], max(S[n]['std'], .002) * 3
    def one(q): return g.vm('MULTIPLY', image(g, n, 'col', q), tuple(1 / max(c, .004) for c in mean)), g.xyz(image(g, n, 'rough', q))[0], g.m('DIVIDE', g.m('SUBTRACT', g.xyz(image(g, n, 'disp', q))[0], mid), dev)
    A = one(q)
    if not twice: return A
    B = one(g.vm('ADD', g.vm('SCALE', q, scale=.83), (.37, .61, 0))); f = g.rng(g.noise(g.pos(), .8, 4, .6), .46, .54, smooth=True); two = lambda a, b: add(g, X(g, inv(g, f), a), X(g, f, b)); return g.mix(f, A[0], B[0]), two(A[1], B[1]), two(A[2], B[2])
def soften(g, c, k): return g.mix(k, (1, 1, 1), c)
def outside(g): return 1.0 if LIM is None else g.rng(g.m('ABSOLUTE', g.xyz(g.pos())[0]), LIM + .02, LIM)
def dirt(g, col, rough, amt=1.0, out=True, foot=1.0, runs=1.0, crev=1.0, wet=True):
    """Grime where buildings really have it: in corners, in runs below every ledge, splashed up from the ground. And tonight's rain: walls it reaches are darker and carry streams, walls under a canopy stay dry."""
    P = g.pos(); x, y, z = g.xyz(P); n = g.noise(P, 5.5, 6, .68); f = g.noise(P, 38, 4, .7); ge = g.n('NewGeometry').outputs; c = None
    if crev:
        ao = g.n('AmbientOcclusion', {'Distance': .11}, samples=4).outputs['AO']; c = X(g, g.rng(add(g, ao, X(g, g.m('SUBTRACT', n, .5), .55)), .70, .26, smooth=True), .80 * amt * crev); col = g.mix(c, col, (.016, .013, .010)); rough = g.m('MAXIMUM', rough, X(g, c, .85))
    if out:
        wall = g.rng(g.m('ABSOLUTE', g.xyz(ge['True Normal'])[2]), .5, .3)
        if runs:
            over = g.n('AmbientOcclusion', {'Distance': .9, 'Normal': g.vm('NORMALIZE', g.vm('ADD', ge['Normal'], (0, 0, 1.1)))}, samples=4).outputs['AO']; u = add(g, x, y); s = g.noise(g.comb(X(g, u, 13.0), 0, X(g, z, .22)), 1.0, 5, .72); s2 = g.noise(g.comb(X(g, u, 55.0), 3, X(g, z, .5)), 1.0, 3, .6)
            r = X(g, g.rng(add(g, s, X(g, g.m('SUBTRACT', s2, .5), .35)), .50, .72), g.rng(over, .93, .55), wall, .62 * amt * runs); col = g.mix(r, col, (.020, .016, .012)); rough = add(g, rough, X(g, r, .12))
            if wet:
                open_ = X(g, g.rng(over, .60, .88), wall, outside(g)); film = X(g, open_, g.rng(add(g, s, X(g, n, .5)), .55, .88, .30, 1.0)); stream = X(g, open_, g.rng(add(g, s, X(g, g.m('SUBTRACT', s2, .5), .7)), .55, .66))
                col = g.vm('SCALE', col, scale=g.m('SUBTRACT', 1.0, add(g, X(g, film, .24), X(g, stream, .14)))); rough = g.m('SUBTRACT', rough, X(g, rough, film, .38)); rough = g.m('SUBTRACT', rough, X(g, g.m('MAXIMUM', g.m('SUBTRACT', rough, .10), 0.0), stream, .72))
        if foot:
            h = add(g, g.m('SUBTRACT', z, FLOOR), X(g, g.m('SUBTRACT', n, .5), .46)); a = X(g, g.rng(h, .44, .03, smooth=True), g.rng(f, .22, .62, .45, 1.0), wall, .80 * amt * foot); col = g.mix(a, col, g.mix(g.rng(n, .42, .62), (.017, .014, .011), (.020, .022, .012)))
            if wet: low = X(g, g.rng(h, .36, .08, smooth=True), wall, outside(g)); col = g.vm('SCALE', col, scale=inv(g, X(g, low, .32))); rough = g.m('SUBTRACT', rough, X(g, low, rough, .62))
    return col, rough
def worn(g, col, rough, metal, to, k=.8, r=.004):
    e = X(g, edges(g, r), k); return g.mix(e, col, to), rough, metal
def finish(m, g, col, rough, h=None, metal=0.0, coat=0.0, r=.003, glow=None, spec=.5, sheen=0.0):
    no = soft(g, r) if r else None
    if h is not None: i = {'Height': h, 'Strength': 1.0, 'Distance': 1.0}; i.update({'Normal': no} if no is not None else {}); no = g.n('Bump', i).outputs[0]
    d = {'Base Color': col, 'Roughness': rough, 'Metallic': metal, 'Coat Weight': coat, 'Coat Roughness': .06, 'Specular IOR Level': spec, 'Sheen Weight': sheen}
    if no is not None: d['Normal'] = no
    if glow is not None: d['Emission Color'] = glow; d['Emission Strength'] = 1.0
    g.out(g.n('BsdfPrincipled', d).outputs[0]); m.displacement_method = 'BUMP'
def lit(g, col):
    """The street walls' share of the light of thousands of small lamps, as city.py gives it."""
    u, v, _ = g.xyz(g.uv()); return C.wash(g, u, v, col)


# ---------------------------------------------------------------- the surfaces
def tiles(m, w, h, a, b, joint=(.10, .095, .085), gap=.005, rough=.12, relief=.0030, tilt=.010, bond=.5, coat=0.0, spots=0.0, street=False, amt=1.0, odd=.02, craze=0.0):
    """Every tile its own: a pillowed face, slightly crooked, a shade lighter or darker, its glaze thin at the edges; sandy joints between them."""
    g = begin(m); u, v, fl = flat(g); P = g.pos(); row = g.m('FLOOR', g.m('DIVIDE', v, h)); uu = add(g, g.m('DIVIDE', u, w), X(g, bond, g.m('FLOORED_MODULO', row, 2.0))); ci = g.m('FLOOR', uu); fu, fv = g.m('SUBTRACT', g.m('FRACT', uu), .5), g.m('SUBTRACT', g.m('FRACT', g.m('DIVIDE', v, h)), .5)
    wob = X(g, g.m('SUBTRACT', g.noise(P, 26, 2), .5), .0016); eu, ev = X(g, g.m('SUBTRACT', .5, g.m('ABSOLUTE', fu)), w), X(g, g.m('SUBTRACT', .5, g.m('ABSOLUTE', fv)), h); e = add(g, g.m('SMOOTH_MIN', eu, ev, .004), wob, gap * .0); W = g.white(g.comb(ci, row, 3.0)); r1, r2, r3 = g.xyz(W[1]); r0 = W[0]
    on = g.rng(e, gap / 2 - .0004, gap / 2 + .0006); dome = g.rng(e, gap / 2, gap / 2 + .0055, smooth=True); n = g.noise(P, 7, 5, .65); gr = g.noise(P, 420, 3, .7); lum, _, sh = scan(g, 'grey_plaster', u, v, shift=g.vm('SCALE', W[1], scale=3.0), twice=False)
    c = g.mix(r0, a, b); c = g.mix(X(g, g.m('LESS_THAN', r2, odd), .7), c, tuple(q * .45 for q in b)); c = g.vm('SCALE', c, scale=add(g, .80, X(g, r3, .34))); c = g.vm('MULTIPLY', c, soften(g, lum, .32)); c = g.vm('SCALE', c, scale=g.rng(e, gap / 2, gap / 2 + .012, .74, 1.0, smooth=True))
    if spots: c = g.mix(X(g, g.rng(g.noise(P, 260, 2, .5), .66, .72), spots), c, tuple(q * .16 for q in a))
    ro = add(g, rough, X(g, r1, .07), X(g, g.rng(n, .35, .75), .13))
    if craze: cz = X(g, g.rng(g.n('TexVoronoi', {'Vector': g.vm('ADD', P, g.vm('SCALE', W[1], scale=9.0)), 'Scale': 95.0}, feature='DISTANCE_TO_EDGE').outputs[0], .035, .008), g.m('GREATER_THAN', r3, .45), craze); c = g.mix(cz, c, tuple(q * .28 for q in a))
    chip = X(g, g.rng(add(g, g.noise(P, 95, 3, .6), X(g, g.rng(e, .009, gap / 2), .30)), .86, .90), g.m('GREATER_THAN', r1, .72)); c = g.mix(chip, c, (.30, .24, .18)); ro = add(g, ro, X(g, chip, .5))
    j = g.vm('SCALE', joint, scale=add(g, .55, X(g, gr, .5), X(g, n, .35))); col = g.mix(on, j, c); ro = g.xyz(g.mix(on, (.88, .88, .88), g.comb(ro, ro, ro)))[0]; col, ro = dirt(g, col, ro, amt, street or True)
    hh = add(g, X(g, dome, relief), X(g, on, add(g, X(g, fu, w, g.m('SUBTRACT', r1, .5), 2 * tilt), X(g, fv, h, g.m('SUBTRACT', r2, .5), 2.4 * tilt), X(g, r3, .0005), X(g, g.noise(P, 34, 2, .5), .00035), X(g, sh, .00010))), X(g, inv(g, on), gr, .0006), X(g, chip, -.0011))
    finish(m, g, col, ro, hh, coat=coat, r=.0025, glow=lit(g, col) if street else None)
def brick(m, base, course=.066, depth=.0042, contrast=.95, street=False, amt=1.0, n='red_brick_03', rows=14, joint=.854):
    """A scanned brick wall that never repeats: every course is some other course of the scan, slid along by some other amount."""
    g = begin(m); u, v, _ = flat(g); f = g.m('DIVIDE', v, course); row = g.m('FLOOR', f); W = g.white(g.comb(row, 7.0, 3.0)); a, b_, c_ = g.xyz(W[1]); q = g.comb(add(g, g.m('DIVIDE', u, S[n]['size'] * course * rows), a), g.m('DIVIDE', add(g, g.m('FLOOR', X(g, b_, rows)), g.m('FRACT', f), joint), rows), 0.0)
    P = g.pos(); col = g.vm('MULTIPLY', soften(g, g.vm('MULTIPLY', image(g, n, 'col', q), tuple(1 / c for c in S[n]['mean'])), contrast), tuple(base)); h = g.m('DIVIDE', g.m('SUBTRACT', g.xyz(image(g, n, 'disp', q))[0], S[n]['mid']), S[n]['std'] * 3); ro = g.xyz(image(g, n, 'rough', q))[0]; col = g.vm('SCALE', col, scale=g.rng(g.noise(P, .7, 5, .6), .3, .7, 1.14, .82)); col, r_ = dirt(g, col, add(g, X(g, ro, .8), .08), amt); finish(m, g, col, r_, X(g, h, depth), r=.003, glow=lit(g, col) if street else None)
def concrete(m, base, n='concrete_wall_007', pu=2.4, pv=1.2, depth=.0011, contrast=.85, rough=.72, holes=False, street=False, amt=1.0, joint=.010, bare=False, step=False):
    """Cast walls: the scan's own pits and pour lines, open panel joints, and the plugs the formwork leaves."""
    g = begin(m); u, v, fl = flat(g); U, V_, _ = g.xyz(g.uv()); c, ro, h = scan(g, n, u, v); P = g.pos(); a, b = (U, V_) if street else (u, v); q = lambda t, p: X(g, g.m('SUBTRACT', .5, g.m('ABSOLUTE', g.m('SUBTRACT', g.m('FRACT', g.m('DIVIDE', t, p)), .5))), p)
    col = g.vm('MULTIPLY', soften(g, c, contrast), tuple(base)); hh = X(g, h, depth); ro = add(g, X(g, ro, .5), rough - .32)
    if not bare:
        e = g.m('MINIMUM', q(a, pu), q(b, pv)); j = g.rng(e, joint / 2 + .0015, joint / 2 - .001); pt = g.white(g.comb(g.m('FLOOR', g.m('DIVIDE', a, pu)), g.m('FLOOR', g.m('DIVIDE', b, pv)), g.attr('seed') if street else 1.0))[0]; col = g.vm('SCALE', col, scale=add(g, .84, X(g, pt, .30))); col = g.mix(j, col, (.012, .011, .010)); hh = add(g, hh, X(g, j, -.008))
        if holes:
            z = lambda t, p, o: X(g, g.m('SUBTRACT', g.m('FRACT', add(g, g.m('DIVIDE', t, p), o)), .5), p); d = g.vm('LENGTH', g.comb(z(a, pu / 4, .0), z(b, pv / 2, .0), 0.0)); k = g.rng(d, .0165, .0140); col = g.vm('SCALE', col, scale=inv(g, X(g, k, .45))); hh = add(g, hh, X(g, k, -.006))
    col, ro = dirt(g, col, ro, amt)
    if step: k = X(g, fl, outside(g), g.rng(g.xyz(P)[2], FLOOR + .30, FLOOR + .20), g.rng(g.noise(P, 2.4, 6, .65), .36, .58, .30, 1.0)); col = g.vm('SCALE', col, scale=inv(g, X(g, k, .50))); ro = g.m('SUBTRACT', ro, X(g, g.m('MAXIMUM', g.m('SUBTRACT', ro, .09), 0.0), k)); hh = X(g, hh, inv(g, X(g, k, .5)))      # rain carried to the door and trodden in
    finish(m, g, col, ro, hh, r=.006, glow=lit(g, col) if street else None)
def metal(m, base, rough=.42, me=.0, chips=.55, street=False, amt=.8, rust=1.0, coat=.15):
    """Painted steel: rolled-on enamel, dust in the corners, chipped to primer and rust along the edges."""
    g = begin(m); u, v, _ = flat(g); P = g.pos(); c, ro, h = scan(g, 'green_metal_rust', u, v); lum = g.vm('DOT_PRODUCT', c, (.33, .34, .33)); n = g.noise(P, 48, 5, .72); big = g.noise(P, 1.7, 5, .65)
    col = g.vm('SCALE', tuple(base), scale=X(g, g.rng(lum, .3, 1.7, .78, 1.18), g.rng(big, .3, .7, 1.08, .86))); e = X(g, edges(g, .005), chips); sp = X(g, g.rng(add(g, n, X(g, g.m('SUBTRACT', big, .5), .7)), .72, .78), chips); k = g.m('MAXIMUM', e, sp); ring = X(g, g.rng(add(g, n, X(g, g.m('SUBTRACT', big, .5), .7)), .62, .74), .45 * rust * chips)
    col = g.mix(ring, col, (.075, .030, .012)); col = g.mix(k, col, g.mix(g.rng(n, .4, .7), (.050, .022, .010), (.115, .048, .018)) if rust else (.30, .30, .29)); r_ = add(g, rough, X(g, g.m('SUBTRACT', ro, .4), .35), X(g, k, .35)); col, r_ = dirt(g, col, r_, amt)
    finish(m, g, col, r_, add(g, X(g, k, -.00025), X(g, g.noise(P, 210, 2, .5), .00006), X(g, g.noise(P, 5, 2), .0007)), metal=X(g, me, inv(g, k)) if me else 0.0, coat=coat, r=.0035, glow=lit(g, col) if street else None)
def wood(m, n, tint=(1, 1, 1), upright=False, rough=.42, coat=.15, contrast=1.0, wear=.6, scale=1.0, amt=.5, base=None, out=True, cuts=0.0):
    """Boards with the grain along them. tint: over the scan's own average colour."""
    g = begin(m); u, v, fl = flat(g); k = X(g, fl, 0.0 if upright else 1.0); u, v = add(g, X(g, inv(g, k), u), X(g, k, v)), add(g, X(g, inv(g, k), v), X(g, k, u))      # table tops and floors run along the street, as the fronts do
    mean = S[n]['mean']; tint = tuple(a / b for a, b in zip(base, mean)) if base else tint; along = upright != (n in ('oak_veneer_01', 'walnut_veneer', 'old_wooden_floor_03')); s = g.attr('seed'); c, ro, h = scan(g, n, u, v, turn=along, shift=g.comb(X(g, s, 7.3), X(g, s, 3.1), 0.0), scale=scale); P = g.pos()
    col = g.vm('MULTIPLY', soften(g, c, contrast), tuple(a * b for a, b in zip(mean, tint))); col = g.vm('SCALE', col, scale=g.rng(g.noise(P, 2.1, 5, .65), .3, .7, 1.12, .82)); e = X(g, edges(g, .006), wear); col = g.mix(e, col, tuple(min(1, 2.0 * a * b) for a, b in zip(mean, tint))); r_ = add(g, X(g, ro, .4), rough - .16, X(g, e, .25)); hh = X(g, h, .00016)
    if cuts:      # years of screwdrivers, and where the iron was put down
        k = 0.0
        for i, (t, q) in enumerate(((.45, 1.0), (1.95, 1.35), (-.75, .8))): k = g.m('MAXIMUM', k, g.rng(g.noise(g.comb(X(g, add(g, X(g, u, math.cos(t)), X(g, v, math.sin(t))), 310.0 * q), X(g, add(g, X(g, u, -math.sin(t)), X(g, v, math.cos(t))), 7.0), i * 9.1), 1.0, 1, .5), .72, .76))
        k = X(g, k, fl, g.rng(g.noise(P, 2.6, 3), .40, .60), cuts); w = g.n('TexVoronoi', {'Vector': P, 'Scale': 8.0}).outputs; burn = X(g, g.rng(add(g, w['Distance'], X(g, g.noise(P, 60, 3), .05)), .115, .070), g.m('GREATER_THAN', g.xyz(w['Color'])[0], .80), fl, cuts); col = g.mix(X(g, k, .65), col, tuple(min(1, 2.4 * a * b) for a, b in zip(mean, tint))); col = g.mix(X(g, burn, .85), col, (.012, .008, .005)); r_ = add(g, r_, X(g, k, .25), X(g, burn, .2)); hh = add(g, hh, X(g, k, -.00030), X(g, burn, -.00020)); coat = X(g, coat, inv(g, g.m('MAXIMUM', k, burn)))
    col, r_ = dirt(g, col, r_, amt, out); finish(m, g, col, r_, hh, coat=coat, r=.0025)
def plaster(m, base, n='painted_plaster_wall', depth=.0010, rough=.78, contrast=.8, amt=.7, out=False, cracks=0.0):
    g = begin(m); u, v, _ = flat(g); c, ro, h = scan(g, n, u, v); P = g.pos(); col = g.vm('MULTIPLY', soften(g, c, contrast), tuple(base)); hh = X(g, h, depth)
    if cracks: w = g.vm('ADD', P, g.vm('SCALE', g.vm('SUBTRACT', g.n('TexNoise', {'Vector': P, 'Scale': 3.0, 'Detail': 5.0}).outputs[1], (.5, .5, .5)), scale=.35)); k = X(g, g.rng(g.n('TexVoronoi', {'Vector': w, 'Scale': 1.1}, feature='DISTANCE_TO_EDGE').outputs[0], .0045, .0010), g.rng(g.noise(P, .9, 2), .50, .58), cracks); col = g.mix(k, col, (.03, .026, .02)); hh = add(g, hh, X(g, k, -.0016))
    col, r_ = dirt(g, col, add(g, X(g, ro, .3), rough - .2), amt, out); finish(m, g, col, r_, hh, r=.003)
def cloth(m, base, n='rough_linen', rough=.85, fade=.35, scale=1.0, thin=0.0, amt=.5):
    g = begin(m); u, v, _ = flat(g); c, ro, h = scan(g, n, u, v, twice=False, scale=scale); P = g.pos(); lum = g.vm('DOT_PRODUCT', c, (.33, .34, .33)); col = g.vm('SCALE', tuple(base), scale=X(g, g.rng(lum, .4, 1.6, .62, 1.38), g.rng(g.noise(P, 3.2, 5, .65), .3, .7, 1 + fade, 1 - fade * .6))); col, r_ = dirt(g, col, rough, amt, False); hh = add(g, X(g, h, .00016), X(g, g.noise(P, 9, 3, .5), .004))
    finish(m, g, col, r_, hh, r=0, sheen=.25)
def paving(m):
    """Washed-concrete slabs, 60 by 30, laid by hand: each a little off level with a worn arris, grit in the joints, old chewing gum, and the rain standing where it cannot run off."""
    g = begin(m); x, y, _ = g.xyz(g.pos()); P = g.comb(x, y, 0.0); a, b = .6, .3; row = g.m('FLOOR', g.m('DIVIDE', y, b)); uu = add(g, g.m('DIVIDE', x, a), X(g, .5, g.m('FLOORED_MODULO', row, 2.0))); fu, fv = g.m('SUBTRACT', g.m('FRACT', uu), .5), g.m('SUBTRACT', g.m('FRACT', g.m('DIVIDE', y, b)), .5); W = g.white(g.comb(g.m('FLOOR', uu), row, 1.0)); r0 = W[0]; r1, r2, r3 = g.xyz(W[1])
    wob = X(g, g.m('SUBTRACT', g.noise(P, 30, 4, .7), .5), .0050); e = add(g, g.m('SMOOTH_MIN', X(g, g.m('SUBTRACT', .5, g.m('ABSOLUTE', fu)), a), X(g, g.m('SUBTRACT', .5, g.m('ABSOLUTE', fv)), b), .006), wob); on = g.rng(e, .0022, .0036); face = g.rng(e, .0022, .0095, smooth=True)
    c, ro, h = scan(g, 'granular_concrete', x, y, shift=g.vm('SCALE', W[1], scale=5.0), twice=False); big, mid, gr = g.noise(P, .33, 4, .6), g.noise(P, 2.1, 6, .66), g.noise(P, 300, 3, .7)
    col = g.vm('MULTIPLY', soften(g, c, .95), g.mix(r0, (.098, .096, .092), (.150, .146, .138))); col = g.vm('SCALE', col, scale=g.rng(mid, .30, .70, 1.12, .70)); v = g.n('TexVoronoi', {'Vector': P, 'Scale': 2.3}, voronoi_dimensions='2D').outputs; vr = g.xyz(v['Color']); gum = X(g, g.rng(add(g, v['Distance'], X(g, g.m('SUBTRACT', g.noise(P, 40, 2), .5), .03)), add(g, .030, X(g, vr[0], .025)), .026), g.m('GREATER_THAN', vr[1], .42)); col = g.mix(X(g, gum, .72), col, (.022, .021, .020))
    crack = X(g, g.rng(g.n('TexVoronoi', {'Vector': g.vm('ADD', P, g.vm('SCALE', g.vm('SUBTRACT', g.n('TexNoise', {'Vector': P, 'Scale': 14.0, 'Detail': 5.0}).outputs[1], (.5, .5, .5)), scale=.10)), 'Scale': 3.1}, voronoi_dimensions='2D', feature='DISTANCE_TO_EDGE').outputs[0], .010, .003), g.m('GREATER_THAN', r3, .90)); sand = g.vm('SCALE', (.050, .044, .036), scale=add(g, .4, gr)); col = g.mix(on, sand, col); col = g.mix(crack, col, (.012, .011, .010))
    H = add(g, X(g, face, .0042), X(g, on, add(g, X(g, fu, a, g.m('SUBTRACT', r1, .5), .013), X(g, fv, b, g.m('SUBTRACT', r2, .5), .020), X(g, r3, .0014), X(g, h, .00085))), X(g, inv(g, on), gr, .0012), X(g, crack, -.0022), X(g, gum, .0010), X(g, g.m('SUBTRACT', g.noise(P, 1.3, 3, .5), .5), .009))      # metres
    level = add(g, .0015, X(g, g.rng(big, .40, .62), .0062)); deep = g.m('SUBTRACT', level, H); pool = g.rng(deep, -.0002, .0008, smooth=True); damp = g.rng(add(g, deep, X(g, g.m('SUBTRACT', mid, .5), .004)), -.0060, .0005, .35, 1.0, smooth=True)
    col = g.vm('SCALE', col, scale=g.rng(damp, 0, 1, 1.0, .40)); rough = g.xyz(g.mix(pool, g.comb(add(g, X(g, ro, .45), g.rng(damp, 0, 1, .28, -.10), X(g, gum, -.08))), (.035, 0, 0)))[0]; top = add(g, X(g, inv(g, pool), H), X(g, pool, level)); finish(m, g, col, rough, top, r=0); w = g.n('OutputAOV', {'Value': pool}); w.aov_name = 'Water'      # the walk mirrors the street in these, at the pavement's height
def stone(m, base=(.17, .165, .155)):
    """Kerbstones: concrete, blackened by tyres along the arris."""
    g = begin(m); u, v, fl = flat(g); x, y, z = g.xyz(g.pos()); c, ro, h = scan(g, 'dirty_concrete', y, add(g, z, g.m('ABSOLUTE', x))); P = g.pos(); s = g.white(g.comb(g.m('FLOOR', g.m('DIVIDE', y, 1.2)), g.m('SIGN', x), 5.0))[0]; col = g.vm('SCALE', g.vm('MULTIPLY', soften(g, c, .95), base), scale=add(g, .75, X(g, s, .45))); scuff = X(g, g.rng(g.noise(g.vm('MULTIPLY', P, (3, 1.1, 30)), 1.6, 5, .7), .50, .68), g.rng(z, -.02, .12), g.rng(g.m('ABSOLUTE', x), 11.16, 11.02)); col = g.mix(X(g, scuff, .75), col, (.012, .012, .012)); wet = g.rng(g.noise(P, 1.2, 5, .65), .40, .62)
    col = g.vm('SCALE', col, scale=g.rng(wet, 0, 1, .95, .50)); col, r_ = dirt(g, col, g.rng(wet, 0, 1, .62, .16), .8, True, runs=0); finish(m, g, col, r_, add(g, X(g, h, .0011), X(g, g.rng(g.noise(P, 22, 4, .7), .66, .74), edges(g, .02), -.005)), r=.014)
def guide(m, floor=False):
    """The yellow line for people who cannot see: 30 cm blocks with four raised bars, worn pale and black by shoes."""
    g = begin(m); x, y, z = g.xyz(g.pos()); P = g.pos(); c, ro, h = scan(g, 'dirty_concrete', x, y); by = g.m('FRACT', g.m('DIVIDE', y, .30)); bx_ = g.m('FRACT', g.m('DIVIDE', g.m('SUBTRACT', g.m('ABSOLUTE', x), 12.05), .075)); dx = X(g, g.m('ABSOLUTE', g.m('SUBTRACT', bx_, .5)), .075); dy = X(g, g.m('MAXIMUM', g.m('SUBTRACT', g.m('ABSOLUTE', g.m('SUBTRACT', by, .5)), .40), 0.0), .30); d = g.vm('LENGTH', g.comb(dx, dy, 0.0)); bar = g.rng(d, .0155, .0095, smooth=True); s = g.white(g.comb(g.m('FLOOR', g.m('DIVIDE', y, .30)), g.m('SIGN', x), 2.0))[0]; n = g.noise(P, 16, 6, .7)
    if floor: bar = 0.0
    col = g.vm('SCALE', g.vm('MULTIPLY', soften(g, c, .8), g.mix(s, (.50, .27, .018), (.62, .36, .030))), scale=.9); col = g.mix(X(g, g.rng(add(g, n, X(g, bar, .10)), .52, .66), .62), col, (.20, .17, .12)); col = g.mix(X(g, g.rng(add(g, g.noise(P, 5, 6, .7), X(g, bar, -.16)), .44, .66), .75), col, (.035, .028, .018)); wet = g.rng(add(g, g.noise(P, .9, 4, .6), X(g, bar, -.10)), .42, .52)
    finish(m, g, g.vm('SCALE', col, scale=g.rng(wet, 0, 1, 1.0, .62)), g.rng(wet, 0, 1, .55, .09), add(g, X(g, bar, .0048), X(g, h, .0006), X(g, n, .0006)), r=.004)
def shutter(m, base=(.17, .18, .185), pitch=.075, street=True):
    """Roller shutter: curled steel slats, bleached paint, rust starting at the laps, palm-high dirt."""
    g = begin(m); u, v, _ = flat(g); P = g.pos(); f = g.m('FRACT', g.m('DIVIDE', v, pitch)); row = g.m('FLOOR', g.m('DIVIDE', v, pitch)); prof = g.m('POWER', g.m('SINE', X(g, g.rng(f, .0, .86), 3.14159)), .55); lap = g.rng(f, .86, .93); c, ro, h = scan(g, 'rusty_metal_sheet', u, v); lum = g.vm('DOT_PRODUCT', c, (.33, .34, .33)); w = g.white(g.comb(row, g.m('FLOOR', X(g, u, .3)), 4.0))[0]
    n = g.noise(g.vm('MULTIPLY', P, (1, 1, 3)), 11, 6, .72); run = g.noise(g.comb(X(g, u, 17.0), 0, X(g, v, .4)), 1.0, 5, .7); col = g.vm('SCALE', tuple(base), scale=X(g, g.rng(lum, .35, 1.6, .72, 1.25), add(g, .92, X(g, w, .16)))); rust = g.m('MAXIMUM', X(g, g.rng(add(g, n, X(g, lap, .16)), .66, .78), .85), X(g, g.rng(run, .60, .76), g.rng(n, .45, .60), .55)); col = g.mix(rust, col, g.mix(n, (.050, .020, .008), (.150, .058, .020))); col = g.vm('SCALE', col, scale=inv(g, X(g, lap, .80)))
    col, r_ = dirt(g, col, add(g, .40, X(g, rust, .4)), 1.0); dent = X(g, g.m('SUBTRACT', g.noise(P, 1.9, 3, .5), .5), .016); finish(m, g, col, r_, add(g, X(g, prof, .0095), X(g, lap, -.004), dent, X(g, h, .0002)), metal=X(g, .35, inv(g, rust)), r=0, glow=lit(g, col) if street else None)
def aged(m, amt=.8, out=False, grain=.18, gloss=.10, wear=0.0, to=(.5, .48, .45), n='grey_plaster', deep=.00012):
    """Keep a material's own colour and make it used: uneven, smudged, dirty in the corners, rubbed at the edges."""
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None: return
    g = C.NT(m.node_tree); get = lambda k: b.inputs[k].links[0].from_socket if b.inputs[k].is_linked else (tuple(b.inputs[k].default_value)[:3] if k == 'Base Color' else b.inputs[k].default_value); u, v, _ = flat(g); c, ro, h = scan(g, n, u, v, scale=.8); lum = g.vm('DOT_PRODUCT', c, (.33, .34, .33)); P = g.pos(); sm = g.noise(g.vm('MULTIPLY', P, (1, 1, .6)), 6, 6, .7)
    col = g.vm('SCALE', get('Base Color'), scale=X(g, g.rng(lum, .4, 1.6, 1 - grain, 1 + grain), g.rng(sm, .3, .7, 1.06, .88))); rough = add(g, get('Roughness'), X(g, g.rng(sm, .40, .68), gloss), X(g, g.m('SUBTRACT', lum, 1.0), gloss * .5))
    if wear: e = X(g, edges(g, .004), wear); col = g.mix(e, col, to); rough = add(g, rough, X(g, e, .2))
    col, rough = dirt(g, col, rough, amt, out, wet=False); g.set(b.inputs['Base Color'], col); g.set(b.inputs['Roughness'], rough); i = {'Height': add(g, X(g, h, deep), X(g, g.noise(P, 6, 2), .0005)), 'Strength': 1.0, 'Distance': 1.0}
    if b.inputs['Normal'].is_linked: i['Normal'] = b.inputs['Normal'].links[0].from_socket
    g.t.links.new(g.n('Bump', i).outputs[0], b.inputs['Normal'])
def used(m, amt=.32):
    """Things from a factory: their colour stays even; hands leave smudges, corners keep a little dust."""
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None: return
    g = C.NT(m.node_tree); get = lambda k: b.inputs[k].links[0].from_socket if b.inputs[k].is_linked else (tuple(b.inputs[k].default_value)[:3] if k == 'Base Color' else b.inputs[k].default_value); sm = g.noise(g.pos(), 9, 5, .62); col, rough = dirt(g, get('Base Color'), add(g, get('Roughness'), X(g, g.rng(sm, .44, .70), .07)), amt, False); g.set(b.inputs['Base Color'], col); g.set(b.inputs['Roughness'], rough)
def pane(m):
    """Window glass on a wet night: beads of rain that catch the signs, a few of them run down. Inside the shop the same glass is dry. The mix of clear and mirror stays on top, walk.py looks for it."""
    g = begin(m); P = g.pos(); u, v, _ = flat(g); o = outside(g); bead = 0.0
    for s, keep, big in ((58.0, .60, .22), (150.0, .45, .36)):
        w = g.n('TexVoronoi', {'Vector': g.comb(u, X(g, v, .86), 0.0), 'Scale': s}, voronoi_dimensions='2D').outputs; a, b, _ = g.xyz(w['Color']); R = X(g, g.rng(b, 0, 1, .35, 1.0), big); k = X(g, g.m('SQRT', g.m('MAXIMUM', 0.0, g.m('SUBTRACT', 1.0, g.m('POWER', g.m('DIVIDE', w['Distance'], R), 2.0)))), g.m('GREATER_THAN', a, keep)); bead = g.m('MAXIMUM', bead, X(g, k, R, .55 / s))
    c = X(g, u, 7.0); ci = g.m('FLOOR', c); w = g.white(g.comb(ci, 4.0, 2.0)); a, b, _ = g.xyz(w[1]); d = g.m('ABSOLUTE', add(g, g.m('DIVIDE', g.m('SUBTRACT', g.m('FRACT', c), .5), 7.0), X(g, g.m('SUBTRACT', g.noise(g.comb(X(g, ci, 3.3), X(g, v, 4.0), 0.0), 1.0, 3, .5), .5), .06)))
    run = X(g, g.rng(d, .0030, .0008, smooth=True), g.m('GREATER_THAN', a, .66), g.rng(g.noise(g.comb(X(g, ci, 5.1), X(g, v, 2.6), 1.0), 1.0, 2), .54, .62), g.rng(g.noise(g.comb(ci, X(g, v, 60.0), 3.0), 1.0, 2), .42, .60, .0, 1.0)); H = X(g, g.m('MAXIMUM', bead, X(g, run, .0007)), o); rim = X(g, g.rng(H, .00005, .0004), g.rng(H, .0014, .0005)); on = g.rng(H, .00005, .0003)
    n = g.noise(g.vm('MULTIPLY', P, (3, 3, .5)), 1.2, 4, .6); fr = g.n('LayerWeight', {'Blend': .22}).outputs['Fresnel']; no = g.n('Bump', {'Height': H, 'Strength': 1.0, 'Distance': 1.0}).outputs[0]
    f = g.m('ADD', add(g, .03, X(g, fr, .42)), add(g, X(g, on, .05), X(g, rim, .24)), clamp=True); g.out(g.n('MixShader', {0: f, 1: g.n('BsdfTransparent', {'Color': g.mix(rim, (.93, .95, .94), (.62, .68, .70))}).outputs[0], 2: g.n('BsdfGlossy', {'Color': (.9, .9, .9), 'Roughness': g.m('MAXIMUM', .02, X(g, g.rng(n, .4, .7, .02, .10), inv(g, on))), 'Normal': no}).outputs[0]}).outputs[0])
def lightbox(m, c, s):
    """A back-lit acrylic face: the tubes behind it show as soft bars, dust and dead insects gather along the bottom, rain has left lines."""
    g = begin(m); u, v, _ = g.xyz(g.uv()); P = g.pos(); a, z, _ = flat(g); t = C.tsec(g); sd = g.attr('seed'); far = lambda q, p: g.m('POWER', g.m('ABSOLUTE', g.m('SUBTRACT', X(g, q, 2.0), 1.0)), p); e = X(g, inv(g, X(g, far(u, 7.0), .55)), inv(g, X(g, far(v, 9.0), .50))); bar = g.rng(g.m('COSINE', X(g, a, 6.28318 / .30)), -1, 1, .90, 1.05); line = g.noise(g.comb(X(g, a, 24.0), 0, X(g, z, .35)), 1.0, 5, .7); fly = g.rng(add(g, g.noise(P, 85, 2, .5), X(g, g.rng(v, .10, 0), .16)), .80, .83)
    seg = g.white(g.comb(g.m('FLOOR', X(g, u, 4.0)), X(g, sd, 91.0), 2.2))[0]; k = X(g, e, bar, g.rng(line, .45, .75, 1.0, .82), g.rng(v, 0, .12, .70, 1.0), inv(g, X(g, fly, .75)), g.xyz(g.mix(g.m('LESS_THAN', seg, .09), (1, 1, 1), (.62, 0, 0)))[0]); c2 = tuple(c); g.out(g.n('BsdfPrincipled', {'Base Color': tuple(x * .3 for x in c2), 'Roughness': g.rng(line, .4, .7, .10, .32), 'Emission Color': g.mix(g.rng(k, .35, .85), tuple(x ** 1.6 for x in c2), c2), 'Emission Strength': X(g, k, C.flick(g, sd, t), s * .96), 'Normal': soft(g, .004)}).outputs[0]); m.cycles.emission_sampling = 'NONE'


def ribmat(m, base):
    """Entrance matting: ribs of looped pile, flattened and grey with grit where everyone steps."""
    g = begin(m); u, v, _ = flat(g); P = g.pos(); f = g.noise(g.vm('MULTIPLY', P, (1, .5, 1)), 520, 3, .7); rib = g.m('MULTIPLY_ADD', g.m('SINE', X(g, u, 6.28318 / .011)), .5, .5); n = g.noise(P, 3.2, 6, .68); wear = g.rng(n, .40, .66); col = g.vm('SCALE', tuple(base), scale=X(g, add(g, .30, X(g, rib, .75)), add(g, .45, X(g, f, 1.1)))); col = g.mix(X(g, wear, .6), col, g.vm('SCALE', (.085, .078, .066), scale=add(g, .3, X(g, rib, .5), X(g, f, .5)))); finish(m, g, col, .93, add(g, X(g, rib, .0032, inv(g, X(g, wear, .5))), X(g, f, .0022)), r=0, sheen=.3)
def wired(m, c, s):
    """Frosted wire glass with a lamp somewhere behind it."""
    g = begin(m); u, v, _ = flat(g); P = g.pos(); w = g.rng(g.noise(g.comb(X(g, u, 2.6), 0, X(g, v, 1.1)), 1.0, 3, .5), .34, .68, .22, 1.15, smooth=True); pat = g.noise(P, 150, 2, .5); dust = g.rng(g.noise(P, 7, 6, .7), .4, .7, 1.0, .72); g.out(g.n('BsdfPrincipled', {'Base Color': (.10, .10, .095), 'Roughness': .22, 'Emission Color': tuple(c), 'Emission Strength': X(g, w, dust, add(g, .75, X(g, pat, .5)), s), 'Normal': g.n('Bump', {'Height': X(g, pat, .0009), 'Strength': 1.0, 'Distance': 1.0}).outputs[0]}).outputs[0]); m.cycles.emission_sampling = 'NONE'


# ---------------------------------------------------------------- who wears what
def street():
    M = {}
    M['pave'] = paving; M['kerb'] = stone; M['shutter'] = shutter; M['sh_pane'] = pane
    M['conc'] = lambda m: concrete(m, (.205, .200, .190), holes=True, street=True); M['concd'] = lambda m: concrete(m, (.105, .100, .094), 'dirty_concrete', 3, 1.5, .0016, street=True); M['concw'] = lambda m: concrete(m, (.25, .222, .185), 'plastered_wall', 1.8, 1.8, .0011, .7, street=True); M['board'] = lambda m: concrete(m, (.17, .168, .16), pu=6, pv=.32, street=True)
    M['tile'] = lambda m: brick(m, (.150, .118, .092), .060, .0034, .85, street=True); M['wood'] = lambda m: wood(m, 'wood_table_worn', base=(.055, .030, .017), contrast=.8); M['tileb'] = lambda m: tiles(m, .095, .045, (.030, .062, .070), (.055, .090, .100), rough=.10, tilt=.016, bond=0, street=True)
    for n, c, r, me in (('metal', (.20, .21, .215), .45, .5), ('metald', (.045, .047, .050), .42, .3), ('metalw', (.44, .43, .40), .42, 0), ('metalg', (.05, .10, .092), .42, 0), ('metalr', (.26, .035, .022), .36, 0)): M[n] = lambda m, c=c, r=r, me=me: metal(m, c, r, me, street=True)
    for n in ('sh_matte', 'sh_gloss', 'sh_metal'): M[n] = lambda m: aged(m, .85, True, grain=.30, gloss=.16, wear=.35, to=(.20, .19, .17))
    for n in ('navy', 'coal', 'sand', 'olive', 'wine', 'cream', 'grey', 'rust', 'sage', 'blush', 'slate'): M['lf_' + n] = lambda m: aged(m, .5, grain=.28, gloss=.0, n='rough_linen', deep=.00022)
    M['lf_denim'] = lambda m: aged(m, .5, grain=.45, gloss=.0, n='denim_fabric_03', deep=.00022)
    for n, s in (('red', 1.5), ('amber', 1.5), ('mag', 1.4), ('cyan', 1.2), ('teal', 1.0), ('warm', 1.6), ('cool', 1.5), ('green', .9), ('gold', 1.5)): M['b_' + n] = lambda m, n=n, s=s: lightbox(m, C.COL[n], s)
    return M
OAK, CEDAR = (.46, .36, .29), (1.35, 1.15, .95)
TIMBER = {k: (lambda m, a=a: wood(m, a[0], base=a[1], upright=a[2], rough=a[3], coat=a[4])) for k, a in dict(      # the rooms' own colours, on scanned wood
    beech=('ash_veneer', (.290, .152, .068), False, .48, .12), ply=('plywood', (.250, .145, .070), False, .60, 0), walnut=('walnut_veneer', (.102, .042, .018), False, .36, .5), veneer=('walnut_veneer', (.122, .049, .021), True, .34, .45), panelw=('walnut_veneer', (.083, .033, .015), True, .46, .15), tablew=('walnut_veneer', (.145, .060, .025), False, .30, .6),
    deskw=('oak_veneer_01', (.335, .205, .096), False, .32, .5), plyw=('plywood', (.305, .180, .082), False, .40, .35), stage=('teak_veneer', (.200, .112, .053), False, .36, .4), slat=('teak_veneer', (.165, .073, .030), False, .38, .4), lamx=('bamboo_veneer', (.445, .270, .102), False, .36, .3), lamz=('bamboo_veneer', (.405, .242, .090), True, .36, .3), lamd=('bamboo_veneer', (.185, .097, .037), False, .36, .3), lamdz=('bamboo_veneer', (.185, .097, .037), True, .36, .3)).items()}
SHOP = {      # by the names the shop's own files use
    '*': dict(concd=lambda m: concrete(m, (.105, .100, .094), 'dirty_concrete', bare=True), concw=lambda m: concrete(m, (.150, .145, .135), 'granular_concrete', depth=.0009, contrast=1.0, rough=.60, bare=True, step=True), sh_pane=pane),
    'station': dict(gtile=lambda m: tiles(m, .148, .074, (.020, .088, .080), (.044, .142, .124), rough=.07, tilt=.014, craze=.45, gap=.004, amt=.8), duct=lambda m: metal(m, (.24, .265, .255), .45, 0, .5, amt=.8), tactile=lambda m: guide(m, True)),
    'school': dict(tile=lambda m: brick(m, (.235, .112, .082)), mator=lambda m: ribmat(m, (.050, .115, .080)), brass2=lambda m: wood(m, 'oak_veneer_01', (1.25, 1.10, .92), True, .5, .05, 1.1)),
    'workshop': dict(beech=lambda m: wood(m, 'ash_veneer', (1, 1, 1), False, .48, .12, base=(.290, .152, .068), cuts=.9), floorb=lambda m: wood(m, 'old_wooden_floor_03', base=(.150, .088, .046), rough=.50, coat=.1, wear=0, amt=.8), signb=lambda m: metal(m, (.028, .072, .086), .40, 0, .75, amt=1.0), metalg=lambda m: metal(m, (.030, .075, .066), .38, 0, .9, amt=1.0), metalw=lambda m: metal(m, (.33, .32, .29), .42, 0, .8, amt=1.0), warmp=lambda m: wired(m, (1, .60, .30), .42), shutter=lambda m: shutter(m, (.115, .125, .130), street=False)),
    'jobs': dict(oak=lambda m: wood(m, 'oak_veneer_01', OAK, False, .40, .3, 1.2), oakz=lambda m: wood(m, 'oak_veneer_01', OAK, True, .40, .3, 1.2)),
    'post': dict(vermil=lambda m: metal(m, (.50, .022, .012), .27, 0, .45, coat=.6), clay=lambda m: plaster(m, (.42, .30, .175), 'clay_plaster', .0016, .9, .8, .6), indigo=lambda m: cloth(m, (.010, .022, .085), fade=.45)),
}
ARCADE = dict(TIMBER, wallg=lambda m: plaster(m, (.030, .062, .052), depth=.0007, rough=.82, amt=.5), cafe_ceil=lambda m: wood(m, 'walnut_veneer', (1, 1, 1), False, .95, 0, base=(.030, .016, .011), wear=0, amt=.3, out=False), velvet=lambda m: cloth(m, (.17, .018, .020), scale=.6), curtain=lambda m: cloth(m, (.24, .10, .055), scale=.8), concd=lambda m: concrete(m, (.105, .100, .094), 'dirty_concrete', 3, 1.5, .0016, street=True), sh_pane=pane)
PLASTER = re.compile(r'^(wallp|plaster|ceil|lino|wetc|roof|terra|kraft|manil[abr]|dye|felt|foam|curtain|vinyl|dry)$')      # what may look stained; everything else indoors came out of a factory
def apply():
    import fronts, life; life.cooler(); global LIM; seen = set(); ST = street(); n = 0; reach = {k: v[1] + .32 for k, v in fronts.LOT.items()} | {'arcade': 16.72}; skip = re.compile(r'letterw|cork|platem|glow|glass|pane|live|crt|tube|bulb|lamp|led|paper|washi|leaf|green|ink|silk|chalk|text|halo|blind|picture|outside|shelf|fares|fareui|drinks|digit|game|smoke|water|coffee|icecream|warmp')
    for o in bpy.data.objects:
        col = o.users_collection[0].name if o.users_collection else ''
        if o.type != 'MESH' or col not in ('City', 'Shops', 'arcade', *SHOP): continue
        for s in o.material_slots:
            m = s.material
            if not m or m.name in seen: continue
            b = m.name.split('.')[0]
            if col in ('City', 'Shops'):
                if o.name.startswith('Street_pave') and b == 'metaly': s.material = bpy.data.materials.get('guide') or bpy.data.materials.new('guide'); s.material.use_nodes = True; guide(s.material); continue
                if '.' in m.name or b not in ST: continue
                f = ST[b]
            else:
                f = ARCADE.get(b) if col == 'arcade' else SHOP[col].get(b, TIMBER.get(b, SHOP['*'].get(b, 0)))
                if f == 0: f = None if col == 'arcade' or skip.search(b) else (lambda m: aged(m, .45, False, wear=.0)) if PLASTER.match(b) else used
            if f: town = col in ('City', 'Shops', 'arcade') and b in ST; LIM = 17.95 if town and b == 'sh_pane' else None if town else reach.get(col); f(m); n += 1; seen.add(m.name)      # a material that nothing changes here may still belong to somebody else
    for m in bpy.data.materials: m.cycles.emission_sampling = 'NONE'      # nothing that glows is a lamp: the lamps are real ones
    print(f'[skins] {n} materials')
if __name__ == '__main__':
    a, b = argv()[:2]; bpy.ops.wm.open_mainfile(filepath=os.path.abspath(a)); C.MT.update({m.name: m for m in bpy.data.materials}); apply(); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(b), compress=True)
