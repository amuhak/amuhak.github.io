"""What the rooms share. Each room is its own small scene (scene/room.py builds it), in metres: x to the right, y away from the viewer, z up.
Materials have softened, worn edges; `Kit` collects parts per light group and bevels them for real."""
import sys, os; ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); sys.path[:0] = [p for p in (f'{ROOT}/.work/roller', f'{ROOT}/scene') if p not in sys.path]
from core import *; import city as C, bmesh, forms
SURF = {}
def T(x=0, y=0, z=0, a=0, tilt=0): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(a), 4, 'Z') @ Matrix.Rotation(math.radians(tilt), 4, 'X')


# ---------------------------------------------------------------- materials
def soft(g, r=.0012): return g.n('Bevel', {'Radius': r}, samples=6).outputs[0]
def edges(g, r=.004):
    """1 on worn outer edges, 0 on faces."""
    geo = g.n('NewGeometry'); d = g.vm('DOT_PRODUCT', g.n('Bevel', {'Radius': r}, samples=6).outputs[0], geo.outputs['Normal']); return g.m('MULTIPLY', g.rng(d, .985, .90), g.rng(g.noise(g.pos(), 60, 5, .7), .42, .62))
def bump(g, h, k=.3, d=.001, n=None): i = {'Height': h, 'Strength': k, 'Distance': d}; i.update({'Normal': n} if n is not None else {}); return g.n('Bump', i).outputs[0]
def paint(name, c, rough=.45, wear=(.42, .41, .39), coat=.0, grain=.0, dirt=.5, r=.0012):
    """Enamel or powder coat over steel: chipped edges, grime, faint scratches."""
    m, g = C.material(name); P = g.pos(); e = edges(g) if wear else 0.0; n = g.noise(P, 7, 6, .65); f = g.noise(g.vm('MULTIPLY', P, (1, 1, 9)), 40, 3, .6); col = g.vm('SCALE', c, scale=g.rng(n, .3, .72, 1.12, 1.12 - dirt)); no = soft(g, r)
    if grain: no = bump(g, g.noise(P, 900, 2, .5), grain, .0004, no)
    g.out(g.n('BsdfPrincipled', {'Base Color': g.mix(e, col, wear) if wear else col, 'Roughness': g.m('ADD', g.rng(n, .3, .7, rough - .07, rough + .10), g.m('MULTIPLY', g.rng(f, .62, .72), .12)), 'Metallic': e, 'Coat Weight': coat, 'Coat Roughness': .08, 'Normal': no}).outputs[0]); C.MT[name] = m
def metal(name, c, rough=.3, brush=None, r=.0012):
    """Bare metal. brush: axis the grinding marks run along."""
    m, g = C.material(name); P = g.pos(); n = g.noise(P, 9, 5, .65); no = soft(g, r); s = {None: (1, 1, 1), 'x': (.012, 1, 1), 'z': (1, 1, .012), 'y': (1, .012, 1)}[brush]; f = g.noise(g.vm('MULTIPLY', P, s), 900 if brush else 120, 3, .6)
    if brush: no = bump(g, f, .10, .0004, no)
    g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', c, scale=g.rng(n, .3, .7, 1.08, .74)), 'Roughness': g.m('ADD', g.rng(n, .3, .7, rough - .06, rough + .10), g.m('MULTIPLY', f, .10)), 'Metallic': 1.0, 'Normal': no}).outputs[0]); C.MT[name] = m
def timber(name, a, b, rough=.42, along='x', scale=1.0, coat=.25):
    m, g = C.material(name); P = g.vm('SCALE', g.pos(), scale=scale); s = {'x': (.07, 1, 1), 'y': (1, .07, 1), 'z': (1, 1, .07)}[along]; q = g.vm('MULTIPLY', P, s); q = g.vm('ADD', q, g.comb(0, 0, g.m('MULTIPLY', g.attr('seed'), 7.0))); w = g.noise(q, 9, 4, .55, dist=.6); ring = g.m('FRACT', g.m('MULTIPLY', w, 7.0)); ring = g.m('MULTIPLY', ring, g.rng(ring, 1.0, .9)); pore = g.noise(g.vm('MULTIPLY', P, tuple(v * 1.0 if v == 1 else .02 for v in s)), 420, 2, .6); n = g.noise(P, 3, 5, .7)
    c = g.mix(ring, a, b); c = g.mix(g.rng(pore, .58, .70, 0, .55), c, tuple(v * .35 for v in b)); c = g.vm('SCALE', c, scale=g.rng(n, .3, .7, 1.12, .62)); g.out(g.n('BsdfPrincipled', {'Base Color': c, 'Roughness': g.rng(n, .3, .7, rough - .1, rough + .14), 'Coat Weight': coat, 'Coat Roughness': .16, 'Normal': bump(g, g.m('ADD', pore, g.m('MULTIPLY', ring, .4)), .12, .0006, soft(g))}).outputs[0]); C.MT[name] = m
def plastic(name, c, rough=.35, **k): paint(name, c, rough, None, dirt=k.pop('dirt', .25), **k)
def picture(name, path, rough=.6, emit=0, k=1.0):
    """A printed sheet, or a lit picture when emit is given; the quad's own 0..1 UVs carry it."""
    m, g = C.material(name); t = g.n('TexImage', {'Vector': g.uv()}, image=bpy.data.images.load(os.path.abspath(path)), extension='EXTEND').outputs[0]
    if emit: g.out(g.n('Emission', {'Color': t, 'Strength': emit}).outputs[0]); m.cycles.emission_sampling = 'NONE'
    else: n = g.noise(g.pos(), 14, 5, .6); g.out(g.n('BsdfPrincipled', {'Base Color': g.vm('SCALE', t, scale=g.rng(n, .3, .7, k, k * .84)), 'Roughness': rough}).outputs[0])
    C.MT[name] = m
def glow(name, c, s): C.MT[name] = emit(name, c, s)
def mats():
    C.materials(); M = C.MT
    paint('enamel', (.10, .135, .125), .40, grain=.12); paint('enamel2', (.045, .05, .055), .42, grain=.2); paint('cream', (.42, .37, .27), .38, grain=.06); paint('oxide', (.30, .045, .025), .42, grain=.08); paint('navy', (.02, .04, .085), .38, grain=.08); paint('teal', (.02, .13, .125), .36, grain=.05)
    metal('alu', (.60, .60, .61), .34, 'x'); metal('steel', (.42, .42, .43), .30); metal('chrome2', (.72, .72, .74), .10); metal('brass2', (.66, .43, .17), .26); metal('copper', (.72, .30, .14), .24); metal('iron', (.10, .10, .105), .48)
    timber('walnut', (.15, .062, .026), (.055, .021, .010), .36, coat=.5); timber('beech', (.36, .20, .095), (.22, .105, .042), .50, coat=.12); timber('ply', (.30, .18, .09), (.20, .11, .05), .62, coat=0)
    plastic('bake', (.013, .012, .012), .22, coat=.5); plastic('blackp', (.016, .016, .018), .46, grain=.3); plastic('redp', (.34, .018, .014), .30, coat=.3); plastic('yellowp', (.52, .27, .015), .34); plastic('bluep', (.018, .07, .26), .34); plastic('greenp', (.02, .20, .09), .36); plastic('whitep', (.55, .53, .47), .38); plastic('orangep', (.55, .13, .012), .34); plastic('greyp', (.20, .20, .20), .42); plastic('clearp', (.42, .42, .40), .16, coat=.6)
    plastic('paperw', (.62, .58, .49), .78); plastic('kraft', (.30, .19, .10), .80); plastic('silk', (.62, .60, .54), .55); plastic('silkk', (.012, .012, .013), .5); plastic('rubber2', (.018, .018, .019), .62, grain=.4); plastic('solder', (.62, .62, .64), .25)
    m, g = C.material('smoke'); fr = g.n('LayerWeight', {'Blend': .25}).outputs['Fresnel']; g.out(g.n('MixShader', {0: g.m('ADD', .035, g.m('MULTIPLY', fr, .5)), 1: g.n('BsdfTransparent', {'Color': (.86, .88, .90)}).outputs[0], 2: g.n('BsdfGlossy', {'Color': (.95, .95, .95), 'Roughness': .03}).outputs[0]}).outputs[0]); M['smoke'] = m
    glow('live', (1, 1, 1), 1.0); glow('pilot', (1, .06, .02), 7); glow('pilotg', (.10, 1, .32), 4); glow('pilota', (1, .42, .06), 6); glow('tubew', (1, .80, .55), 9)


# ---------------------------------------------------------------- parts
class Kit:
    """k.b is the part being drawn; k.done(name) turns it into an object. solid=True welds and bevels it."""
    def __init__(s, room): s.room = room; s.col = collection(room); s.new()
    def new(s): s.b = C.CB(); s.b.cur_seed = .3; s.b.fine = True; return s.b
    def done(s, name, bevel=0.0, smooth=32, group=None, seg=2):
        o = s.b.build(name, s.col, smooth); me = o.data
        if bevel:
            b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-6); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth))
            q = o.modifiers.new('Bevel', 'BEVEL'); q.width = bevel; q.segments = seg; q.limit_method = 'ANGLE'; q.angle_limit = math.radians(35); q.harden_normals = True
        o.lightgroup = group or s.room; s.new(); return o
    def surface(s, F, name, pts, mat='live'):
        """pts: top left, top right, bottom right, bottom left, seen by the viewer, local to F. Paper surfaces pass a white material and stay in the room's light."""
        s.b.M = F; s.b.nquad(pts[3], pts[2], pts[1], pts[0], mat); s.done(f'Live_{name}', group='live' if mat.startswith('live') else None); SURF[f'{s.room}.{name}'] = [list(F @ Vector(p)) for p in pts]
    def lamp(s, a, aim, power, c, w=.2, h=None, kind='AREA', spot=60, glossy=True, group=None):
        o = bpy.data.objects.new('Lamp', None); d = bpy.data.lights.new('Lamp', kind); d.energy = power; d.color = c; o = bpy.data.objects.new('Lamp', d); s.col.objects.link(o); o.location = a; o.rotation_euler = (Vector(aim) - Vector(a)).to_track_quat('-Z', 'Y').to_euler()
        if kind == 'AREA':
            d.shape = 'RECTANGLE' if h else 'SQUARE'; d.size = w
            if h: d.size_y = h
        else: d.shadow_soft_size = w
        if kind == 'SPOT': d.spot_size = math.radians(spot); d.spot_blend = .5
        o.visible_camera = o.visible_transmission = False; o.visible_glossy = glossy; o.lightgroup = group or s.room; return o
def curve(P, n=8):
    """Smooth line through the points."""
    P = [Vector(p) for p in P]; Q = [P[0] * 2 - P[1], *P, P[-1] * 2 - P[-2]]; o = []
    for a, b, c, d in zip(Q, Q[1:], Q[2:], Q[3:]): o += [.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for t in (i / n for i in range(n))]
    return o + [P[-1]]
def sweep(b, P, r, mat, n=10, k=8, caps=True, flat=1.0):
    """A cable, handle or bent rod. r: radius, or a function of 0..1 along it."""
    P = curve(P, k) if k > 1 else [Vector(p) for p in P]; N = len(P); f = r if callable(r) else (lambda t: r); d = [(P[min(i + 1, N - 1)] - P[max(i - 1, 0)]).normalized() for i in range(N)]; u = d[0].orthogonal().normalized(); R = []
    for i in range(N): u = (u - d[i] * u.dot(d[i])).normalized(); w = d[i].cross(u); q = f(i / (N - 1)); R.append([P[i] + (u * math.cos(2 * math.pi * j / n) + w * math.sin(2 * math.pi * j / n) * flat) * q for j in range(n)])
    b.loft(R, mat, True, caps)
def sag(a, b, d, k=5):
    a, b = Vector(a), Vector(b); return [a.lerp(b, i / k) - Vector((0, 0, d * 4 * (i / k) * (1 - i / k))) for i in range(k + 1)]
def lathe(b, M, prof, mat, n=32): K = b.M; b.M = M; b.revolve(prof, n, mat, 'Z'); b.M = K
def knob(b, F, x, z, r=.016, h=.018, a=0, y=0, mat='bake', cap='alu'):
    """A turned knob on a front panel (panel faces -y at y)."""
    M = F @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, M, [(0, 0), (r * 1.18, 0), (r * 1.18, h * .16), (r, h * .24), (r * .93, h * .93), (r * .86, h), (0, h)], lambda i, j: mat); lathe(b, M, [(0, h + .0002), (r * .62, h + .0002), (r * .60, h + .0012), (0, h + .0012)], cap)
    K = b.M; b.M = M @ Matrix.Rotation(math.radians(a), 4, 'Z'); b.bx(-r * .05, r * .05, r * .55, r * 1.02, h * .3, h + .0014, 'silk')
    for i in range(18): t = i * math.pi / 9; b.box((r * .97 * math.cos(t), r * .97 * math.sin(t), h * .58), (r * .10, r * .10, h * .66), mat, t)
    b.M = K
def screw(b, F, x, z, r=.0042, y=0, mat='steel'):
    M = F @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, M, [(0, 0), (r, 0), (r * .92, r * .35), (0, r * .52)], mat, 14); K = b.M; b.M = M @ Matrix.Rotation(x * 91 + z * 37, 4, 'Z'); b.bx(-r * .72, r * .72, -r * .11, r * .11, r * .42, r * .56, 'black'); b.bx(-r * .11, r * .11, -r * .72, r * .72, r * .42, r * .56, 'black'); b.M = K
def jack(b, F, x, z, mat='steel', y=0, r=.006):
    M = F @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, M, [(0, 0), (r * 1.5, 0), (r * 1.5, .002), (r, .0025), (r, .011), (r * .72, .011), (r * .72, .004), (0, .004)], mat, 20); lathe(b, M, [(0, .004), (r * .2, .004), (r * .2, .009), (0, .009)], 'brass2', 8)
def toggle(b, F, x, z, up=True, y=0):
    M = F @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); lathe(b, M, [(0, 0), (.0075, 0), (.0075, .0025), (.0045, .003), (.0045, .008), (0, .008)], 'steel', 6); s = .55 if up else -.55; a = F @ Vector((x, y - .006, z)); c = F @ Vector((x, y - .024, z + s * .02)); K = b.M; b.M = Matrix(); sweep(b, [a, c], lambda t: .0016 + .0014 * t, 'chrome2', 10, 1); b.M = K
raised = forms.raised; BRUSH, PEN = forms.BRUSH, forms.PEN
def label(b, F, s, x, z, size, y=-.0004, mat='silk', bold=.01, vertical=False, track=.12): K = b.M; b.M = F; C.text(b, s, (x, y, z), (1, 0, 0), (0, 0, 1), size, mat, vertical, bold, track); b.M = K
