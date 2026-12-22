"""Dorfbewohner (Wichtel-Stil): weich verschmolzene Körperteile, Gelenk-Knoten für Kopf, Arme, Beine, Schal-Ende.
Materialnamen coat/hat/scarf/hair werden in three.js je Figur umgefärbt."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *
from bl import _decimate as bl_dec

reset()
C = dict(coat='#c23b3b', hat='#e5484d', scarf='#2f6fb3', trim='#f6f3ec', skin='#ffffff', boot='#4a2f22', pants='#2b3050', hair='#6a4a30',
         pupil='#101018', shine='#ffffff', belt='#2a2230', buckle='#d8a838')
M = {k: material(k, srgb(v)) for k, v in C.items()}
SKIN = srgb('#f3c9a5'); PINK = srgb('#ee8f8f')

def S(x): return x  # lesbar

# ---- Mantel ----
coat = join([
    limb('c1', [(0, 0, 0.3, 0.3, 0.29, 0.06), (0, 0, 0.42, 0.288, 0.27, 0.1), (0, 0, 0.56, 0.262, 0.24, 0.1), (0, 0, 0.72, 0.246, 0.215, 0.1), (0, 0, 0.86, 0.228, 0.185, 0.09), (0, 0, 0.95, 0.15, 0.135, 0.05)], n=16, seg=28),
] + [ellipsoid('sch', (s * 0.2, 0, 0.86), (0.095, 0.1, 0.085)) for s in (-1, 1)], 'coat')
blend_smooth(coat, voxel=0.0085, smooth_iters=5, target_faces=3000, fill=0.04)
coat.data.materials.append(M['coat'])
def on(x, z, off): return on_skin(coat, x, z, off)
trims = [torus('hem', (0, 0, 0.27), 0.312, 0.042, M['trim'])]
trims.append(tube('leiste', [on(0, z, -0.004) for z in (0.3, 0.42, 0.52, 0.64, 0.78, 0.9)], 0.021, M['trim'], taper=False, res=3))   # Pelzbesatz der Knopfleiste
hem = join(trims, 'hem')
buttons = [ellipsoid('btn', on(0, z, 0.02), (0.02, 0.012, 0.02), M['belt'], seg=12, rings=8) for z in (0.42, 0.66, 0.79)]
belt = join([torus('b1', (0, 0, 0.55), 0.256, 0.024, M['belt'])] + buttons, 'belt'); belt.data.transform(Matrix.Diagonal((1.0, 0.95, 1, 1)))
bk = on(0, 0.55, 0.026)
join([rbox('bk', (0, bk[1] + 0.004, 0.55), (0.085, 0.022, 0.07), M['buckle'], bev=0.008, seg=2)], 'buckle')
pockets = []
for s in (-1, 1):   # aufgesetzte Taschen mit Patte, liegen auf der Rundung auf
    q = on(s * 0.155, 0.44, 0.0); a = math.atan2(q[0], -q[1])
    for z, sz in ((0.425, (0.1, 0.018, 0.085)), (0.47, (0.112, 0.026, 0.03))): pockets.append(rbox('po', (0, 0, 0), sz, M['coat'], bev=0.009, seg=2)); pockets[-1].data.transform(Matrix.Translation((q[0] + math.sin(a) * 0.008, on(s * 0.155, z, 0)[1] - math.cos(a) * 0.008, z)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.radians(-8), 4, 'X'))
pk = join(pockets, 'pockets'); paint_world(pk, lambda w, n: (0.74, 0.74, 0.74))
# Schal: zwei Lagen, Knoten, vorderes Ende; hinteres Ende (tail) schwingt im Spiel
def strip(pts, w, d):
    secs = [[(p[0] + math.cos(2 * math.pi * j / 14) * w, p[1] + math.sin(2 * math.pi * j / 14) * d, p[2]) for j in range(14)] for p in pts]
    b = pts[-1]; return [loft('st', secs, M['scarf'])] + [rod('fr', (b[0] + dx, b[1], b[2] + 0.01), (b[0] + dx * 1.15, b[1], b[2] - 0.05), 0.0075, M['scarf'], verts=6) for dx in (-0.038, -0.013, 0.013, 0.038)]
scarf = join([torus('s1', (0, 0, 0.952), 0.18, 0.046, M['scarf'], rot=(math.radians(4), math.radians(4), 0)), torus('s0', (0, 0, 0.91), 0.194, 0.046, M['scarf'], rot=(math.radians(-3), math.radians(-4), 0)), ellipsoid('s2', (0.1, -0.195, 0.9), (0.054, 0.046, 0.052), M['scarf'])]
             + strip([(0.105 + 0.012 * i / 4, on(0.11, 0.9 - 0.05 * i, 0.02)[1], 0.92 - 0.052 * i) for i in range(5)], 0.048, 0.019), 'scarf')
tail = join(strip([(0.105, 0.2, 0.95), (0.107, 0.235, 0.88), (0.108, 0.252, 0.8), (0.108, 0.262, 0.71), (0.11, 0.272, 0.64)], 0.05, 0.019), 'tail')
pivot_to(tail, (0.105, 0.17, 0.93))

# ---- Kopf (Hautton per Vertexfarbe: Wangen & Nase rosa) ----
head = join([
    ellipsoid('h1', (0, 0, 1.10), (0.2, 0.198, 0.205)),
    ellipsoid('e1', (0.2, 0, 1.095), (0.04, 0.028, 0.052)), ellipsoid('e2', (-0.2, 0, 1.095), (0.04, 0.028, 0.052)),
    ellipsoid('n1', (0, -0.2, 1.07), (0.034, 0.032, 0.03)),
    ellipsoid('k1', (0.115, -0.158, 1.045), (0.04, 0.022, 0.033)), ellipsoid('k2', (-0.115, -0.158, 1.045), (0.04, 0.022, 0.033)),
], 'head')
blend_smooth(head, voxel=0.006, smooth_iters=4, target_faces=2700, fill=0.008); head.data.materials.append(M['skin'])
def head_col(w, n):   # Wangen und Nase laufen weich aus
    if w.y > -0.09: return SKIN
    t = max(1.5 - math.hypot(w.x, w.z - 1.07) / 0.03, 1.25 - math.hypot(abs(w.x) - 0.115, w.z - 1.045) / 0.045)
    return lerp3(SKIN, PINK, max(0.0, min(0.85, t)))
paint_world(head, head_col, noise=0.03)
pivot_to(head, (0, 0, 1.0))

face_parts = []
for s in (-1, 1):
    face_parts.append(ellipsoid('eye', (s * 0.072, -0.188, 1.125), (0.028, 0.016, 0.034)))
    face_parts.append(ellipsoid('brow', (s * 0.075, -0.186, 1.2), (0.038, 0.011, 0.011), rot=(0, s * math.radians(-12), 0)))
face_parts += mouth(head, [(0, 1.024), (0.022, 1.027), (0.046, 1.041)], 0.0062, None)
face = join(face_parts, 'face'); face.data.materials.clear(); face.data.materials.append(M['pupil'])
shine = join([ellipsoid('sh', (s * 0.072 + 0.01, -0.201, 1.14), (0.008, 0.005, 0.01), seg=12, rings=8) for s in (-1, 1)], 'shine'); shine.data.materials.append(M['shine'])

# ---- Mütze mit hängender Spitze, Bommel, Fellrand ----
hat = join([limb('ht', [(0, 0.01, 1.25, 0.222, 0.222, 0.08), (0, 0.012, 1.36, 0.2, 0.2, 0.09), (0, 0.025, 1.48, 0.158, 0.158, 0.08), (0, 0.07, 1.59, 0.115), (0, 0.15, 1.67, 0.083), (0, 0.25, 1.69, 0.06), (0, 0.33, 1.64, 0.042), (0, 0.375, 1.565, 0.03)], n=30, seg=28)]
           + [limb('fa', [(math.sin(a) * 0.19, 0.02 - math.cos(a) * 0.17, 1.4, 0.02), (math.sin(a + 0.5) * 0.155, 0.03 - math.cos(a + 0.5) * 0.15, 1.5, 0.022), (math.sin(a + 1.0) * 0.09, 0.07 - math.cos(a + 1.0) * 0.09, 1.6, 0.012)], n=8, seg=12, rings=8) for a in (0.4, 2.4, 4.4)], 'hat')   # durchgehende Zipfelmütze mit Falten
blend_smooth(hat, voxel=0.0085, smooth_iters=5, target_faces=2300, fill=0.02); hat.data.materials.append(M['hat'])
hatTrim = join([torus("rim", (0, 0.01, 1.255), 0.218, 0.05, M["trim"]), ellipsoid("pom", (0, 0.385, 1.51), (0.066, 0.066, 0.066), M['trim'], seg=24, rings=14)], 'hatTrim')
# Haar: Schopf rund um den Kopf mit Strähnen (auch ohne Mütze vollständig), vorne ein Pony
secs = []
for i in range(15):
    t = i / 14; ring = []
    for j in range(48):
        a = 2 * math.pi * j / 48; front = max(0.0, math.cos(a))
        th = t * (2.05 - 0.98 * front ** 0.6); r = 1 + 0.028 * math.sin(a * 13) * min(1, t * 2)
        ring.append((math.sin(a) * math.sin(th) * 0.211 * r, 0.012 - math.cos(a) * math.sin(th) * 0.209 * r, 1.108 + math.cos(th) * 0.21))
    secs.append(ring)
cap = loft('cap', secs, caps=(False, False)); solidify(cap, 0.014, 0.0)
hair = join([cap] + [limb('po', [(x * 0.6, -0.14, 1.27, 0.03), (x, -0.19, 1.225, 0.032, 0.022, 0.03), (x * 1.25, -0.197, 1.19, 0.012)], n=6, seg=10, rings=8) for x in (-0.12, -0.06, 0.0, 0.06, 0.12)], 'hair'); hair.data.materials.append(M['hair'])
beard = join([limb('bd', [(0, -0.2, 0.968, 0.1, 0.05, 0.045), (0, -0.24, 0.9, 0.088, 0.052, 0.05), (0, -0.264, 0.82, 0.036, 0.03, 0.03)], n=9, seg=20)]
             + [limb('bk', [(s * 0.188, -0.06, 1.1, 0.024), (s * 0.158, -0.13, 1.005, 0.04), (s * 0.08, -0.2, 0.965, 0.05)], n=8, seg=14) for s in (-1, 1)]
             + [limb('lo', [(x, -0.24, 0.95, 0.03), (x * 0.95, -0.278, 0.88, 0.028), (x * 0.6, -0.285, 0.815, 0.01)], n=7, seg=10, rings=8) for x in (-0.062, 0, 0.062)]
             + [limb('sb', [(s * 0.01, -0.222, 1.052, 0.013), (s * 0.045, -0.214, 1.046, 0.017), (s * 0.088, -0.19, 1.06, 0.006)], n=6, seg=10, rings=8) for s in (-1, 1)], 'beard')   # Vollbart über dem Schal, Schnurrbart
blend_smooth(beard, voxel=0.0065, smooth_iters=3, target_faces=1100, fill=0.01)
beard.data.materials.append(M['trim'])

# ---- Arme / Beine (Gelenk = Schulter / Hüfte) ----
nodes = []
for s, nm in ((-1, 'L'), (1, 'R')):
    sx = s * 0.285
    sl = join([limb('ar', [(sx - s * 0.045, 0, 0.885, 0.07), (sx - s * 0.008, 0, 0.82, 0.077), (sx, 0, 0.7, 0.073), (sx, -0.004, 0.59, 0.07)], n=9, seg=18, rings=10)], 'arm' + nm)
    blend_smooth(sl, voxel=0.0075, smooth_iters=3, target_faces=650); sl.data.materials.append(M['coat']); pivot_to(sl, (sx, 0, 0.88))
    cuff = torus('arm' + nm + '_cuff', (sx, 0, 0.58), 0.068, 0.029, M['trim']); pivot_to(cuff, (sx, 0, 0.88))
    mitt = join([limb('m', [(sx, 0, 0.56, 0.056), (sx, -0.003, 0.5, 0.074, 0.06, 0.05), (sx, -0.01, 0.435, 0.062, 0.052, 0.045)], n=7, seg=16, rings=10), limb('th', [(sx - s * 0.04, -0.02, 0.52, 0.03), (sx - s * 0.085, -0.035, 0.48, 0.026)], n=4, seg=12, rings=8)], 'arm' + nm + '_mitt')   # Fäustling
    blend_smooth(mitt, voxel=0.006, smooth_iters=3, target_faces=550, fill=0.012); mitt.data.materials.append(M['scarf']); pivot_to(mitt, (sx, 0, 0.88))
    lx = s * 0.105
    leg = ellipsoid('leg' + nm, (lx, 0, 0.2), (0.08, 0.08, 0.14), M['pants'], seg=18, rings=10); pivot_to(leg, (lx, 0, 0.3))
    boot = join([limb('bt', [(lx, 0.012, 0.13, 0.078, 0.082, 0.04), (lx, 0.008, 0.07, 0.076, 0.085, 0.05), (lx, -0.055, 0.056, 0.08, 0.075, 0.046), (lx, -0.115, 0.05, 0.072, 0.055, 0.042)], n=9, seg=18, rings=10)], 'leg' + nm + '_boot')
    blend_smooth(boot, voxel=0.007, smooth_iters=3, target_faces=600, fill=0.03); boot.data.materials.append(M['boot'])
    paint_world(boot, lambda w, n: (0.42, 0.42, 0.42) if w.z < 0.028 else (1, 1, 1)); pivot_to(boot, (lx, 0, 0.3))   # dunkle Sohle
    lc = torus('leg' + nm + '_cuff', (lx, 0.01, 0.14), 0.08, 0.022, M['trim']); pivot_to(lc, (lx, 0, 0.3))

for o in bpy.data.objects:   # Ringe und Kleinteile kräftig ausdünnen: im Dorf stehen viele Figuren gleichzeitig
    if o.type == 'MESH' and not o.get('blended') and len(o.data.polygons) > 120: bl_dec(o, 0.42 if len(o.data.polygons) < 1500 else 0.3); o['blended'] = True
export('villager', ao=0.6)
if os.environ.get('PREVIEW'):
    preview('villager', cam=(0, -3.2, 1.0), target=(0, 0, 0.85), views=1)
