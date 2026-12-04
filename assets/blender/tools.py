"""Werkzeug für das Tannenbaum-Wäldchen: Axt ('axe') und Handsäge/Fuchsschwanz ('saw') als eigene Objekte in public/models/tools.glb.
Axt: Ursprung unten am Stielende, Stiel nach +Z (oben), Schneide zeigt nach -Y (vorne). Säge: Ursprung in der Griffmitte,
Blatt zeigt nach -Y (vorne), Zähne nach unten (-Z). Farben über Materialien (Stahlkopf mit Vertexfarben: blanke Schneide).
Aufruf: blender --background --python tools.py   (PREVIEW=1 rendert eine Vorschau nach screenshots/)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
_mats = {}
def M(h, rough=0.7):
    if h not in _mats:
        _mats[h] = material('t' + h.lstrip('#'), srgb(h), rough)
        _mats[h].diffuse_color = (*srgb(h), 1)
    return _mats[h]

WOOD, WOOD_D, BRASS = '#9a6434', '#5e3a1c', '#c9a043'
STEEL_D, STEEL_L = srgb('#4b525c'), srgb('#e4e9ef')


def slab(name, prof, thick, mat=None, taper=None):
    """Flaches Teil aus einem Umriss prof [(y, z), …] (Ebene X=0), um thick dick (X); taper(y) -> Faktor für die Dicke (Keil)."""
    import bmesh
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    a = [bm.verts.new((thick / 2, y, z)) for y, z in prof]
    b = [bm.verts.new((-thick / 2, y, z)) for y, z in prof]
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    n = len(prof)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    if taper:
        for v in bm.verts:
            v.co.x *= taper(v.co.y)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat is not None:
        o.data.materials.append(mat)
    return o


def loop(name, pts, r, mat):
    """Geschlossene Röhre (Sägegriff) durch die Punkte pts."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; cu.resolution_u = 6
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for i, q in enumerate(pts): sp.points[i].co = (q[0], q[1], q[2], 1)
    sp.order_u = 4; sp.use_cyclic_u = True
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH')
    o = bpy.context.object; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o


def finish(name, parts, origin):
    o = join(parts, name)
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    o.data.transform(Matrix.Translation(Vector(origin) * -1))
    o['blended'] = True   # nicht von export()/shrink_parts ausdünnen lassen (Sägezähne, Keilform)
    return o


# ---------- Axt ----------
def axe():
    parts = []
    # Stiel: leicht geschwungen, unten dicker mit Knauf
    st = tube('helve', [(0, 0.0, 0.0), (0, -0.012, 0.2), (0, 0.006, 0.45), (0, 0.0, 0.72)], 0.019, M(WOOD, 0.8), taper=False)
    parts.append(st)
    parts.append(ellipsoid('knob', (0, 0.004, 0.0), (0.024, 0.03, 0.026), M(WOOD_D, 0.8), seg=14, rings=8))
    # Kopf: Keil mit Öhr um den Stiel, nach vorn (-Y) breite, geschwungene Schneide
    prof = [(0.05, 0.635), (0.05, 0.715), (0.0, 0.728), (-0.06, 0.738), (-0.12, 0.765), (-0.16, 0.795), (-0.178, 0.775), (-0.188, 0.72),
            (-0.186, 0.66), (-0.176, 0.6), (-0.16, 0.57), (-0.12, 0.6), (-0.06, 0.618), (0.0, 0.624)]
    head = slab('head', prof, 0.052, material('steel', (1, 1, 1), 0.35), taper=lambda y: 1.0 if y > -0.02 else max(0.12, 1.0 - (-0.02 - y) / 0.17 * 0.88))
    # Schneide blank: Kopf feiner unterteilen und nach Abstand zur Schneide einfärben
    bpy.context.view_layer.objects.active = head; bpy.ops.object.select_all(action='DESELECT'); head.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.subdivide(number_cuts=3); bpy.ops.object.mode_set(mode='OBJECT')
    paint(head, lambda co, n: lerp3(STEEL_D, STEEL_L, max(0.0, min(1.0, (-co.y - 0.135) / 0.035))))
    for p in head.data.polygons: p.use_smooth = False
    parts.append(head)
    parts.append(cube_('wedge', (0, 0.0, 0.73), (0.012, 0.03, 0.02), M(WOOD_D, 0.8)))   # Keil oben im Öhr
    return finish('axe', parts, (0, 0, 0))


def cube_(name, loc, size, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.name = name; o.data.materials.append(mat)
    return o


# ---------- Handsäge (Fuchsschwanz) ----------
def saw():
    parts = []
    # Blatt: oben gerade, unten Zähne; vorn schmaler. Blatt reicht von y=-0.06 (am Griff) bis y=-0.58
    teeth, N = [], 26
    for i in range(N + 1):   # Unterkante (z≈0.015) mit schrägen Zähnen, von vorn nach hinten
        y = -0.58 + i * (0.54 / N)
        teeth.append((y, 0.015))
        if i < N:
            teeth.append((y + 0.54 / N * 0.7, 0.003))
    # Umriss: obere Kante vom Griff nach vorn, Spitze, Zähne zurück zum Griff
    prof = [(-0.03, 0.135), (-0.58, 0.078), (-0.588, 0.06), (-0.585, 0.03)] + teeth + [(-0.03, 0.015)]
    blade = slab('blade', prof, 0.004, M('#c3cad3', 0.25))
    parts.append(blade)
    # Griff: geschlossene Schlaufe (Holz) mit Steg zum Blatt, drei Messingschrauben
    W = M(WOOD, 0.75)
    g = loop('grip', [(0, -0.035, 0.0), (0, 0.05, -0.025), (0, 0.1, 0.01), (0, 0.115, 0.09), (0, 0.09, 0.16), (0, 0.02, 0.17), (0, -0.03, 0.15), (0, -0.045, 0.08)], 0.019, W)
    g.scale = (1.5, 1, 1); bpy.context.view_layer.objects.active = g; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    parts.append(g)
    parts.append(cube_('cheek', (0, -0.04, 0.075), (0.05, 0.05, 0.15), W))     # Steg zwischen Griff und Blatt
    for y, z in ((-0.045, 0.035), (-0.045, 0.11), (-0.02, 0.075)):
        parts.append(cylinder('screw', (0, y, z), 0.008, 0.056, M(BRASS, 0.3), rot=(0, math.radians(90), 0), verts=10))
    return finish('saw', parts, (0, 0.075, 0.08))   # Ursprung = Griffmitte (dort hält die Hand)


a = axe(); s = saw()
a.location = (0, 0, 0); s.location = (0.4, 0, 0)
for o in (a, s):
    print('ITEM', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', tuple(round(x, 3) for x in o.dimensions))
a.location = (0, 0, 0); s.location = (0, 0, 0)
export('tools')

if os.environ.get('PREVIEW'):
    a.location = (-0.25, 0, 0); s.location = (0.25, 0, 0.3)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.light = 'STUDIO'
    sc.render.resolution_x, sc.render.resolution_y = 900, 700
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.16, 0.2, 0.34)
    cd = bpy.data.cameras.new('c'); cd.lens = 40
    co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co); sc.camera = co
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'screenshots'))
    for i, (cx, cy) in enumerate(((1.4, -0.6), (-1.2, -0.9))):
        co.location = (cx, cy, 0.6); d = Vector((0, -0.15, 0.35)) - co.location
        co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, f'tools-preview{i}.png'); bpy.ops.render.render(write_still=True)
