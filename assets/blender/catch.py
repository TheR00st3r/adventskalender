"""Fänge beim Eisfischen: Schuhe, Dosen, Töpfe, Reifen, Christbaumkugel – je Gegenstand ein eigenes Objekt (Name = id aus world.js CATCH).
Alle liegen nebeneinander in public/models/catch.glb; Ursprung jeweils unten in der Mitte (Boden z=0), Schuhspitze nach -Y. Farben über Materialien."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
_mats = {}
def M(h, rough=0.7):
    k = (h, rough)
    if k not in _mats:
        _mats[k] = material('c' + h.lstrip('#') + ('' if rough == 0.7 else str(int(rough * 10))), srgb(h), rough)
        _mats[k].diffuse_color = (*srgb(h), 1)
    return _mats[k]

def flat(o):
    for p in o.data.polygons:
        p.use_smooth = False
    return o

def cube(name, loc, size, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'NONE'
        bpy.ops.object.modifier_apply(modifier='b')
    o.name = name; o.data.materials.append(mat)
    return o

def cyl(name, loc, r, depth, mat, rot=(0, 0, 0), verts=18):
    return cylinder(name, loc, r, depth, mat, rot=rot, verts=verts)

def ell(name, loc, scale, mat, rot=(0, 0, 0), seg=12, rings=8):
    return ellipsoid(name, loc, scale, mat, seg=seg, rings=rings, rot=rot)

def tor(name, loc, R, r, mat, rot=(0, 0, 0), ms=28, mn=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=ms, minor_segments=mn)
    o = bpy.context.object; o.name = name; o.data.materials.append(mat)
    return o

def arc(name, pts, r, mat):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.resolution_u = 4; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for i, q in enumerate(pts): sp.points[i].co = (q[0], q[1], q[2], 1)
    sp.order_u = 4; sp.use_endpoint_u = True
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH')
    o = bpy.context.object; o.data.materials.append(mat); return o

items = []   # (id, objekt)

def finish(name, parts, tilt=None, warp=None):
    o = join(parts, name)
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    if tilt:
        o.data.transform(Matrix.Rotation(math.radians(tilt[1]), 4, tilt[0]))
    vs = [v.co for v in o.data.vertices]
    mnz = min(v.z for v in vs); cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2; cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2
    o.data.transform(Matrix.Translation((-cx, -cy, -mnz)))
    o['blended'] = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    try: bpy.ops.object.shade_auto_smooth(angle=math.radians(38))
    except Exception: pass
    items.append((name, o))
    return o

# ---- Schuhe (Spitze nach -Y) ----
def sole_lugs(parts, mat, y0=-0.14, y1=0.1, n=6, w=0.0615):
    for i in range(n):
        y = y0 + (y1 - y0) * i / (n - 1)
        for s in (-1, 1): parts.append(cube('lug', (s * w, y, 0.016), (0.014, 0.034, 0.03), mat))

def boot_hike():
    BR, DK, CR, TO, LC = M('#7a4b27'), M('#26221f'), M('#d9c9a2'), M('#553416'), M('#e8e2d0')
    p = [ell('sole', (0, -0.01, 0.026), (0.062, 0.17, 0.026), DK, seg=18, rings=6), ell('mid', (0, -0.01, 0.047), (0.062, 0.168, 0.011), CR, seg=18, rings=5), cube('heel', (0, 0.09, 0.018), (0.09, 0.07, 0.036), DK, bevel=0.006)]
    sole_lugs(p, DK, -0.08, 0.1, 4, 0.06)
    p += [ell('up', (0, -0.05, 0.088), (0.055, 0.145, 0.05), BR), ell('toe', (0, -0.125, 0.07), (0.052, 0.06, 0.036), TO),
          cyl('shaft', (0, 0.075, 0.14), 0.056, 0.17, BR), cyl('collar', (0, 0.075, 0.222), 0.06, 0.026, DK),
          cube('tongue', (0, 0.018, 0.17), (0.044, 0.07, 0.012), TO, rot=(math.radians(32), 0, 0))]
    for i in range(5):
        y = -0.065 + i * 0.026; z = 0.142 + i * 0.0095 + (i * i * 0.0014)
        p.append(cube('lace', (0, y, z), (0.066, 0.012, 0.008), LC, rot=(math.radians(22 + i * 3), 0, 0)))
        for s in (-1, 1): p.append(cube('eye', (s * 0.032, y, z - 0.004), (0.01, 0.012, 0.012), DK))
    return finish('boot_hike', p)

def boot_rubber():
    G, DG, Y = M('#2f7a3b', 0.35), M('#1c3d22', 0.4), M('#e6c93c', 0.4)
    p = [ell('sole', (0, -0.015, 0.022), (0.064, 0.175, 0.022), DG, seg=18, rings=6),
         ell('foot', (0, -0.06, 0.075), (0.056, 0.15, 0.05), G),
         cyl('shaft', (0, 0.07, 0.16), 0.058, 0.28, G, verts=20), cyl('rim', (0, 0.07, 0.3), 0.063, 0.024, Y, verts=20), ell('knee', (0, 0.0, 0.12), (0.05, 0.07, 0.07), G),
         cube('heel', (0, 0.1, 0.03), (0.1, 0.08, 0.03), DG, bevel=0.005)]
    return finish('boot_rubber', p, tilt=((0, 1, 0), 14))   # steht leicht schief

def sneaker():
    W, R, DK, GR = M('#f3f1ea'), M('#d13a3a'), M('#26262b'), M('#cfd4da')
    p = [ell('sole', (0, -0.01, 0.026), (0.058, 0.16, 0.026), W, seg=18, rings=6), ell('stripe', (0, -0.01, 0.03), (0.0595, 0.1615, 0.005), R, seg=18, rings=3),
         ell('up', (0, -0.04, 0.078), (0.05, 0.13, 0.045), W), ell('toe', (0, -0.11, 0.058), (0.051, 0.06, 0.032), GR),
         ell('heel', (0, 0.08, 0.1), (0.05, 0.06, 0.07), W), cyl('collar', (0, 0.07, 0.15), 0.05, 0.03, R, rot=(0, 0, 0), verts=16),
         cube('tongue', (0, 0.0, 0.135), (0.04, 0.07, 0.012), GR, rot=(math.radians(28), 0, 0))]
    for i in range(4):
        y = -0.045 + i * 0.026
        p.append(cube('lace', (0, y, 0.122 + i * 0.011), (0.06, 0.01, 0.007), R, rot=(math.radians(22), 0, 0)))
    # Löcher: dunkle Mulden an den Seiten und oben am Zeh, ausgefranst
    p.append(ell('holerim', (0, -0.09, 0.117), (0.034, 0.038, 0.012), GR, seg=14, rings=6)); p.append(ell('hole', (0, -0.09, 0.122), (0.024, 0.028, 0.012), DK, seg=14, rings=6))
    p.append(ell('sock', (0.01, -0.094, 0.125), (0.012, 0.014, 0.009), M('#e7a1a8', 0.9), seg=8, rings=5))
    return finish('sneaker', p)

def slipper():
    F, FD, WH, IN = M('#c0507a', 0.95), M('#8e3558', 0.95), M('#f7f3ee', 0.95), M('#efe6d6', 0.95)
    p = [ell('sole', (0, 0, 0.012), (0.062, 0.145, 0.014), FD), ell('inner', (0, 0.03, 0.026), (0.052, 0.1, 0.01), IN),
         ell('toe', (0, -0.07, 0.04), (0.06, 0.08, 0.04), F), ell('heel', (0, 0.115, 0.045), (0.057, 0.03, 0.04), F),
         ell('b1', (0, -0.075, 0.095), (0.04, 0.04, 0.04), WH, seg=10, rings=7)]
    for k in range(6):
        a = k * 1.047
        p.append(ell('b', (math.cos(a) * 0.028, -0.075 + math.sin(a) * 0.028, 0.105), (0.024, 0.024, 0.024), WH, seg=8, rings=6))
    return finish('slipper', p)

# ---- Dosen ----
def can_peas():
    RU, RD, GN, WH, OR, ST = M('#8f8780', 0.9), M('#8a4a22', 0.9), M('#3c8a42', 0.8), M('#e8e2cc', 0.8), M('#a65a28', 0.95), M('#5a554f', 0.8)
    r = 0.052; h = 0.14
    p = [cyl('body', (0, 0, h / 2), r, h, RU, verts=22), cyl('bot', (0, 0, 0.007), r + 0.003, 0.014, ST, verts=22), cyl('top', (0, 0, h - 0.007), r + 0.003, 0.014, ST, verts=22),
         cyl('label', (0, 0, h / 2), r + 0.0025, 0.086, WH, verts=22), cyl('bandT', (0, 0, h / 2 + 0.036), r + 0.004, 0.014, GN, verts=22), cyl('bandB', (0, 0, h / 2 - 0.036), r + 0.004, 0.014, GN, verts=22),
         ell('pea1', (-0.02, -r - 0.004, h / 2), (0.014, 0.006, 0.014), GN, seg=10, rings=8), ell('pea2', (0.0, -r - 0.004, h / 2), (0.014, 0.006, 0.014), GN, seg=10, rings=8), ell('pea3', (0.02, -r - 0.004, h / 2), (0.014, 0.006, 0.014), GN, seg=10, rings=8),
         cyl('open', (0, 0, h + 0.001), r - 0.004, 0.004, M('#2a2622'), verts=22),
         cube('flap', (0.035, 0.0, h + 0.014), (0.05, 0.036, 0.003), ST, rot=(0, math.radians(-55), 0))]
    for a, z, s in ((0.5, 0.05, 0.02), (2.4, 0.095, 0.016), (4.1, 0.045, 0.018), (5.3, 0.11, 0.014)):
        p.append(ell('rust', (math.cos(a) * (r + 0.004), math.sin(a) * (r + 0.004), z), (s, s, s * 0.5), OR, rot=(0, 0, a), seg=8, rings=6))
    return finish('can_peas', p)

def can_sardines():
    SI, LID, YE, DK, RI = M('#c3c8cd', 0.35), M('#1f5aa0', 0.5), M('#f1c232', 0.6), M('#2b2f36'), M('#d9dde1', 0.3)
    p = [cube('body', (0, 0, 0.0225), (0.2, 0.115, 0.045), SI, bevel=0.016), cube('lid', (0, 0, 0.0475), (0.176, 0.092, 0.012), LID, bevel=0.01),
         ell('fish', (-0.012, 0, 0.056), (0.05, 0.022, 0.004), YE, seg=14, rings=6), ell('tail', (0.05, 0, 0.056), (0.02, 0.018, 0.004), YE, rot=(0, 0, math.radians(45)), seg=8, rings=5),
         cube('rim', (0, 0, 0.041), (0.208, 0.122, 0.006), SI, bevel=0.01),
         tor('ring', (-0.082, 0, 0.056), 0.019, 0.004, RI, ms=18, mn=6), cube('tab', (-0.062, 0, 0.056), (0.028, 0.014, 0.005), RI)]
    return finish('can_sardines', p)

def can_cookies():
    B, B2, GO, WH = M('#2a5fb0', 0.4), M('#1c438a', 0.4), M('#e3b43c', 0.35), M('#f1ede0', 0.5)
    p = [cyl('body', (0, 0, 0.025), 0.115, 0.05, B, verts=24), cyl('lid', (0, 0, 0.0575), 0.12, 0.025, B2, verts=24, rot=(0, 0, 0)),
         tor('rimline', (0, 0, 0.044), 0.116, 0.004, GO, ms=24, mn=5), tor('ring', (0, 0, 0.0705), 0.095, 0.0035, GO, ms=24, mn=5),
         ell('mid', (0, 0, 0.07), (0.04, 0.04, 0.006), GO, seg=14, rings=6)]
    for k in range(10):
        a = k * 0.6283
        p.append(ell('dot', (math.cos(a) * 0.075, math.sin(a) * 0.075, 0.0705), (0.011, 0.011, 0.004), WH, seg=6, rings=3))
    for k in range(5):
        a = k * 1.2566 + 0.3
        p.append(cube('petal', (math.cos(a) * 0.052, math.sin(a) * 0.052, 0.0715), (0.032, 0.008, 0.004), GO, rot=(0, 0, a)))
    o = finish('can_cookies', p, tilt=((1, 0), 0) if False else None)
    return o

def can_soda():
    RD, SI, WH = M('#d42a2a', 0.35), M('#c9ced3', 0.3), M('#f5f3ee', 0.5)
    p = [cyl('body', (0, 0, 0), 0.034, 0.115, RD, rot=(math.radians(90), 0, 0), verts=16), cyl('band', (0, -0.005, 0), 0.0348, 0.03, WH, rot=(math.radians(90), 0, 0), verts=16),
         cyl('endA', (0, -0.0585, 0), 0.031, 0.01, SI, rot=(math.radians(90), 0, 0), verts=16), cyl('endB', (0, 0.0585, 0), 0.031, 0.01, SI, rot=(math.radians(90), 0, 0), verts=16),
         tor('tab', (0, -0.064, 0), 0.008, 0.0025, SI, rot=(math.radians(90), 0, 0), ms=10, mn=5)]
    o = join(p, 'can_soda'); o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    for v in o.data.vertices:   # plattgedrückt: Höhe klein, Breite groß, zur Mitte hin geknickt
        v.co.x *= 1.8; v.co.z *= 0.34; v.co.z += 0.012 * math.cos(v.co.y * 40); v.co.x += 0.1 * v.co.y * math.sin(v.co.y * 28) * 0.5
    items_obj = [o]
    return finish('can_soda', items_obj, tilt=((0, 0, 1), 18))

# ---- Töpfe ----
def pot():
    ST, DK, IN, DE = M('#8f98a2', 0.35), M('#24201d', 0.7), M('#2a2d33', 0.8), M('#6c747e', 0.4)
    h = 0.15; r = 0.115
    p = [cyl('body', (0, 0, h / 2), r, h, ST, verts=24), tor('rim', (0, 0, h), r, 0.007, ST, ms=24, mn=6), cyl('inner', (0, 0, h - 0.004), r - 0.006, 0.006, IN, verts=24)]
    for s in (-1, 1):   # zwei Seitengriffe: Bügel außen am Rand mit Haltern
        p.append(cube('grip', (s * (r + 0.05), 0, h - 0.025), (0.085, 0.032, 0.014), DK, bevel=0.005))
        p.append(cube('mount', (s * (r + 0.004), 0, h - 0.028), (0.016, 0.03, 0.022), ST))
    p += [ell('dent1', (-0.075, -0.088, 0.085), (0.04, 0.012, 0.035), DE, rot=(0, 0, math.radians(-40)), seg=10, rings=7), ell('dent2', (0.1, 0.05, 0.05), (0.012, 0.035, 0.03), DE, seg=10, rings=7)]
    o = finish('pot', p, tilt=((0, 1, 0), 0))
    return o

def kettle():
    ST, BK, GO = M('#b6bec7', 0.3), M('#1d1b1a', 0.6), M('#d0a838', 0.4)
    p = [ell('body', (0, 0, 0.088), (0.118, 0.118, 0.09), ST, seg=20, rings=12), cyl('foot', (0, 0, 0.012), 0.1, 0.024, ST, verts=24),
         ell('lid', (0, 0, 0.17), (0.07, 0.07, 0.03), ST, seg=16, rings=8), ell('knob', (0, 0, 0.202), (0.017, 0.017, 0.017), BK, seg=10, rings=7),
         tor('lidrim', (0, 0, 0.158), 0.067, 0.005, GO, ms=20, mn=6)]
    th = math.radians(42)   # Tülle schräg nach vorn (-Y) oben
    d = Vector((0, -math.cos(th), math.sin(th))); c = Vector((0, -0.1, 0.085)) + d * 0.09
    p.append(cone('spout', c, 0.034, 0.015, 0.18, ST, rot=(math.radians(90) - th, 0, 0), verts=14))
    tip = Vector((0, -0.1, 0.085)) + d * 0.18
    p.append(cyl('whistle', tip + d * 0.012, 0.019, 0.03, BK, rot=(math.radians(90) - th, 0, 0), verts=12))
    p.append(cyl('whistleCap', tip + d * 0.03, 0.012, 0.012, BK, rot=(math.radians(90) - th, 0, 0), verts=10))
    pts = [(-0.108, 0.0, 0.09), (-0.115, 0.0, 0.17), (-0.07, 0.0, 0.25), (0.0, 0.0, 0.27), (0.07, 0.0, 0.25), (0.115, 0.0, 0.17), (0.108, 0.0, 0.09)]
    p.append(arc('bail', pts, 0.011, BK))
    for s in (-1, 1): p.append(cube('mount', (s * 0.112, 0, 0.1), (0.018, 0.026, 0.03), BK))
    p.append(cyl('grip', (0, 0, 0.268), 0.016, 0.1, BK, rot=(0, math.radians(90), 0), verts=10))
    return finish('kettle', p)

# ---- Reifen ----
def tire_flat():
    TB, TR, SW = M('#1b1b1e', 0.9), M('#2e2e33', 0.9), M('#c8ccd2', 0.5)
    t = tor('tire', (0, 0, 0), 0.165, 0.02, TB, ms=36, mn=10)
    for v in t.data.vertices:   # platt gedrückt und zur Chipsform verbogen
        th = math.atan2(v.co.y, v.co.x)
        v.co.z = v.co.z * 0.55 + 0.055 * math.cos(2 * th); v.co.y *= 0.82
    return finish('tire_flat', [t])

def tire_spokes():
    TB, SI, DK = M('#1b1b1e', 0.9), M('#b9bec4', 0.3), M('#4a4d52')
    p = [tor('tire', (0, 0, 0.024), 0.165, 0.024, TB, ms=36, mn=10), tor('rim', (0, 0, 0.024), 0.14, 0.006, SI, ms=32, mn=6), cyl('hub', (0, 0, 0.024), 0.018, 0.034, DK, verts=12)]
    for k in range(18):
        a = k * math.pi / 9
        p.append(cube('spoke', (math.cos(a) * 0.08, math.sin(a) * 0.08, 0.024 + (0.004 if k % 2 else -0.004)), (0.124, 0.0035, 0.0035), SI, rot=(0, 0, a)))
    return finish('tire_spokes', p, tilt=((0, 1, 0), 0))

def bauble():
    RD, GO, WH = M('#c4262e', 0.15), M('#d9ab2c', 0.3), M('#f3d9d9', 0.3)
    p = [ell('ball', (0, 0, 0.085), (0.085, 0.085, 0.085), RD, seg=22, rings=14), cyl('cap', (0, 0, 0.176), 0.027, 0.03, GO, verts=14),
         tor('loop', (0, 0, 0.205), 0.016, 0.0035, GO, rot=(math.radians(90), 0, 0), ms=14, mn=5), tor('band', (0, 0, 0.085), 0.0855, 0.006, GO, ms=26, mn=5),
         ell('shine', (-0.035, -0.045, 0.115), (0.016, 0.01, 0.02), WH, seg=8, rings=6, rot=(0, 0, 0))]
    o = finish('bauble', p)
    return o

for fn in (boot_hike, boot_rubber, sneaker, slipper, can_peas, can_sardines, can_cookies, can_soda, pot, kettle, tire_flat, tire_spokes, bauble):
    fn()
for i, (n, o) in enumerate(items):
    o.location = (i * 0.5, 0, 0)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('ITEM', n, tris, 'tris', tuple(round(x, 3) for x in o.dimensions))

export('catch')

if os.environ.get('PREVIEW'):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.light = 'STUDIO'
    sc.render.resolution_x, sc.render.resolution_y = 1200, 600
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.16, 0.2, 0.34)
    cd = bpy.data.cameras.new('c'); cd.lens = 28
    co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co); sc.camera = co
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'screenshots'))
    os.makedirs(out, exist_ok=True)
    groups = [(0, 3), (3, 6), (6, 9), (9, 13)] if not os.environ.get('PGROUPS') else eval(os.environ['PGROUPS'])
    for gi, (a, b) in enumerate(groups):
        cx = (a + b - 1) * 0.5 * 0.5
        co.location = (cx + 0.05, -0.45 - 0.22 * (b - a), 0.4); d = Vector((cx, 0, 0.07)) - co.location
        co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, f'catch-preview{gi}.png'); bpy.ops.render.render(write_still=True)
