"""Eiskunstlauf-Schlittschuh für die Bank am Teich: Objekt 'skate' (ein Schuh) in public/models/skates.glb.
Ursprung = Kufenunterseite in der Mitte, Spitze zeigt nach -Y (vorne), Z oben; ca. 0,30 m lang, 0,25 m hoch.
Weißer Stiefel mit Schaft, Polsterkragen, Zunge, rote Schnürung über Ösen, Sohle, silberne Kufe mit Zacken (Toe-Pick) und Halterungen.
Farben über Materialien. Aufruf: blender --background --python skates.py   (PREVIEW=1 rendert Vorschauen nach screenshots/)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
_mats = {}
def M(h, rough=0.7):
    if h not in _mats:
        _mats[h] = material('s' + h.lstrip('#'), srgb(h), rough)
        _mats[h].diffuse_color = (*srgb(h), 1)
    return _mats[h]

WHITE, CREAM, SOLE, RED, STEEL, DARK = '#f6f2ea', '#e6d9bd', '#4a2e1c', '#c4262e', '#dde6ef', '#3a2a28'
K = 12   # Punkte je Querschnitt


def slab(name, prof, thick, mat):
    """Flaches Teil aus Umriss prof [(y, z), …] in der Ebene X=0, thick dick (X)."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    a = [bm.verts.new((thick / 2, y, z)) for y, z in prof]; b = [bm.verts.new((-thick / 2, y, z)) for y, z in prof]
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    for i in range(len(prof)):
        j = (i + 1) % len(prof); bm.faces.new((a[j], a[i], b[i], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = False
    return o


def ring(cx, cy, z, rx, ry, k=K):
    return [(cx + rx * math.cos(2 * math.pi * i / k), cy + ry * math.sin(2 * math.pi * i / k), z) for i in range(k)]


# ---- Fußteil: Querschnitte entlang Y (Zehe -Y bis Ferse +Y) ----
HW = [(-0.152, 0.008), (-0.14, 0.022), (-0.1, 0.034), (-0.05, 0.035), (0.0, 0.029), (0.05, 0.028), (0.1, 0.03), (0.128, 0.025), (0.137, 0.01)]
ZT = [(-0.152, 0.088), (-0.14, 0.105), (-0.1, 0.118), (-0.05, 0.122), (0.0, 0.128), (0.05, 0.14), (0.1, 0.14), (0.128, 0.122), (0.137, 0.1)]
ZB = 0.074
def foot_top(y): return spline(ZT, y)
def foot_hw(y): return spline(HW, y)
parts = []
secs = []
for y in (-0.152, -0.135, -0.1, -0.05, 0.0, 0.05, 0.1, 0.128, 0.137):
    hw, zt = foot_hw(y), foot_top(y); zc, rz = (ZB + zt) / 2, (zt - ZB) / 2
    secs.append([(hw * math.cos(2 * math.pi * i / K), y, zc + rz * math.sin(2 * math.pi * i / K)) for i in range(K)])
foot = loft('foot', secs, M(WHITE)); subsurf(foot, 1); parts.append(foot)
# Sohle (dunkles Leder) etwas breiter, darunter Absatzblock
secs = []
for y in (-0.156, -0.14, -0.1, -0.05, 0.0, 0.05, 0.1, 0.13, 0.14):
    hw = foot_hw(y) + 0.003
    secs.append([(hw * math.cos(2 * math.pi * i / K), y, 0.066 + 0.0085 * (1 + math.sin(2 * math.pi * i / K))) for i in range(K)])
parts.append(loft('sole', secs, M(SOLE)))
parts.append(rbox('heel', (0, 0.105, 0.064), (0.058, 0.06, 0.012), M(SOLE), 0.004, 2))

# ---- Schaft: Querschnitte in Z, vorne nach hinten geneigt ----
def sh(z):
    t = (z - 0.09) / 0.16
    return 0.0, 0.06 + 0.03 * t, 0.033 - 0.005 * t, 0.075 - 0.028 * t   # cx, cy, rx, ry
secs = [ring(*(lambda c: (c[0], c[1], z, c[2], c[3]))(sh(z))) for z in (0.09, 0.11, 0.14, 0.17, 0.2, 0.23, 0.25)]
shaft = loft('shaft', secs, M(WHITE)); subsurf(shaft, 1); parts.append(shaft)
# Polsterkragen: kleiner Kreisquerschnitt, um die Schaftöffnung herum geführt
cx, cy, rx, ry = sh(0.25); N = 24; secs = []
for i in range(N + 1):
    a = 2 * math.pi * (i % N) / N; ex, ey = cx + rx * math.cos(a), cy + ry * math.sin(a)
    nx, ny = math.cos(a) * ry, math.sin(a) * rx; nl = math.hypot(nx, ny); nx, ny = nx / nl, ny / nl
    secs.append([(ex + nx * 0.0085 * math.cos(2 * math.pi * j / 8), ey + ny * 0.0085 * math.cos(2 * math.pi * j / 8), 0.247 + 0.0085 * math.sin(2 * math.pi * j / 8)) for j in range(8)])
parts.append(loft('cuff', secs, M(CREAM), caps=(False, False)))
parts.append(ellipsoid("inside", (cx, cy, 0.2485), (rx, ry, 0.0025), M(DARK), seg=16, rings=4))
# Zunge: ragt vorn über die Schnürung hinaus
parts.append(ellipsoid('tongue', (0, 0.05, 0.236), (0.022, 0.007, 0.032), M(CREAM), seg=12, rings=8, rot=(0.35, 0, 0)))

# ---- Schnürung: Ösen links/rechts auf der Oberfläche, rote Senkel kreuzweise ----
def surf(x, i):
    """Punkt auf dem Stiefel vorn: i = 0..6 von der Zehe zum Schaftrand; x = seitlicher Versatz."""
    if i < 3:
        y = (-0.075, -0.05, -0.025)[i]; hw, zt = foot_hw(y), foot_top(y); zc, rz = (ZB + zt) / 2, (zt - ZB) / 2
        return (x, y, zc + rz * math.sqrt(max(0, 1 - (x / hw) ** 2)) * 0.97)
    z = (0.15, 0.175, 0.2, 0.225)[i - 3]; cx, cy, rx, ry = sh(z)
    return (x, cy - ry * math.sqrt(max(0, 1 - (x / rx) ** 2)) * 0.97, z)
EX = 0.0175
L = [surf(-EX, i) for i in range(7)]; R = [surf(EX, i) for i in range(7)]
lace = M(RED, 0.6); steel = M(STEEL, 0.3)
for i in range(7):
    for pts in (L, R):
        p = Vector(pts[i]); parts.append(ellipsoid('eyelet', (p.x, p.y, p.z), (0.0034, 0.0034, 0.0034), steel, seg=6, rings=3))
def mid(i, j):
    p = (Vector(surf(0, i)) + Vector(surf(0, j))) / 2
    return tuple(p + (Vector((0, 0, 0.0035)) if i < 3 and j < 3 else Vector((0, -0.0045, 0.0015))))
def lift(p, d=0.0035): return (p[0], p[1] - d * 0.4, p[2] + d)
for i in range(6):
    for a, b in ((L[i], R[i + 1]), (R[i], L[i + 1])):
        m = mid(i if a[0] < 0 else i + 1, i + 1 if a[0] < 0 else i)
        parts.append(tube('lace', [lift(a, 0.002), m, lift(b, 0.002)], 0.0017, lace, taper=False, res=2))
# Schleife und Enden oben
top = Vector(lift(((L[6][0] + R[6][0]) / 2, (L[6][1] + R[6][1]) / 2, (L[6][2] + R[6][2]) / 2), 0.004))
for s in (-1, 1):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0095, minor_radius=0.0017, major_segments=14, minor_segments=5, location=tuple(top + Vector((s * 0.012, -0.004, 0.004))), rotation=(math.radians(60), 0, s * 0.5))
    bw = bpy.context.object; bw.name = 'bow'; bw.data.materials.append(lace); parts.append(bw)
    parts.append(tube('end', [tuple(top), tuple(top + Vector((s * 0.01, -0.012, -0.012))), tuple(top + Vector((s * 0.016, -0.018, -0.034)))], 0.0017, lace, taper=False, res=4))
parts.append(ellipsoid('knot', tuple(top), (0.004, 0.004, 0.003), lace, seg=6, rings=4))

# ---- Kufe: Stahlband mit Zacken vorn, Halterungen und Sohlenplatten ----
prof = [(-0.15, 0.052), (-0.16, 0.046), (-0.166, 0.038), (-0.168, 0.03), (-0.163, 0.0285), (-0.1665, 0.0225), (-0.161, 0.0215), (-0.1635, 0.0155), (-0.157, 0.015), (-0.158, 0.009), (-0.149, 0.0065), (-0.135, 0.003)]   # Bogen mit feinen Zacken
for y in (-0.1, -0.05, 0.0, 0.05, 0.1):
    prof.append((y, 0.0005 + 0.9 * (y / 0.14) ** 2 * 0.0045))
prof += [(0.125, 0.006), (0.137, 0.012), (0.143, 0.02), (0.142, 0.029), (0.132, 0.035), (0.1, 0.037), (0.0, 0.037), (-0.1, 0.037), (-0.15, 0.05)]
parts.append(slab('blade', prof, 0.005, steel))
for y in (-0.095, 0.1):
    parts.append(rbox('post', (0, y, 0.0465), (0.007, 0.016, 0.03), steel, 0.002, 2))
parts.append(rbox('toeplate', (0, -0.09, 0.0585), (0.052, 0.1, 0.006), steel, 0.002, 2))
parts.append(rbox('heelplate', (0, 0.1, 0.0585), (0.04, 0.05, 0.006), steel, 0.002, 2))

from collections import Counter; c = Counter()
for q in parts: c[q.name.split('.')[0]] += sum(len(p.vertices) - 2 for p in q.data.polygons)
print('PARTS', dict(c))
o = join(parts, 'skate')
o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
o['blended'] = True
print('ITEM skate', sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', tuple(round(x, 3) for x in o.dimensions), [m.name for m in o.data.materials])
export('skates')

if os.environ.get('PREVIEW'):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.light = 'STUDIO'
    sc.render.resolution_x, sc.render.resolution_y = 900, 700
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.16, 0.2, 0.34)
    cd = bpy.data.cameras.new('c'); cd.lens = 60
    co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co); sc.camera = co
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'screenshots')); os.makedirs(out, exist_ok=True)
    for i, cam in enumerate(((-0.6, -0.7, 0.45), (0.7, -0.5, 0.3), (0.0, -0.9, 0.2))):
        co.location = cam; co.rotation_euler = (Vector((0, 0.0, 0.12)) - co.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, f'skates-preview{i}.png'); bpy.ops.render.render(write_still=True)
