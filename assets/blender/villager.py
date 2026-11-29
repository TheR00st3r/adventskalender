"""Dorfbewohner (Wichtel-Stil): weich verschmolzene Körperteile, Gelenk-Knoten für Kopf, Arme, Beine, Schal-Ende.
Materialnamen coat/hat/scarf/hair werden in three.js je Figur umgefärbt."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
C = dict(coat='#c23b3b', hat='#e5484d', scarf='#2f6fb3', trim='#f6f3ec', skin='#ffffff', boot='#4a2f22', pants='#2b3050', hair='#6a4a30',
         pupil='#101018', shine='#ffffff', belt='#2a2230')
M = {k: material(k, srgb(v)) for k, v in C.items()}
SKIN = srgb('#f3c9a5'); PINK = srgb('#ee8f8f')

def S(x): return x  # lesbar

# ---- Mantel ----
coat = join([
    cone('c1', (0, 0, 0.60), 0.335, 0.20, 0.72, verts=48),
    ellipsoid('c2', (0, 0, 0.55), (0.305, 0.27, 0.29)),
    ellipsoid('c3', (0, 0, 0.86), (0.27, 0.205, 0.15)),
], 'coat')
blend_smooth(coat, voxel=0.0085, smooth_iters=12, target_faces=6500); coat.data.materials.append(M['coat'])
hem = torus('hem', (0, 0, 0.27), 0.325, 0.046, M['trim'])
belt = join([torus('b1', (0, 0, 0.55), 0.28, 0.026, M['belt'])] + [ellipsoid('btn', (0, -0.275 + i * 0.012, 0.42 + i * 0.2 - (0.04 if i == 2 else 0)), (0.024, 0.016, 0.024)) for i in range(3)], 'belt')
for p in belt.data.polygons: p.use_smooth = True
scarf = join([torus('s1', (0, 0, 0.965), 0.2, 0.062, M['scarf']), ellipsoid('s2', (0.105, -0.16, 0.925), (0.075, 0.06, 0.07), M['scarf'])], 'scarf')
tail = ellipsoid('tail', (0.105, 0.17, 0.74), (0.058, 0.026, 0.19), M['scarf'])
pivot_to(tail, (0.105, 0.17, 0.93))

# ---- Kopf (Hautton per Vertexfarbe: Wangen & Nase rosa) ----
head = join([
    ellipsoid('h1', (0, 0, 1.10), (0.2, 0.198, 0.205)),
    ellipsoid('e1', (0.2, 0, 1.095), (0.04, 0.028, 0.052)), ellipsoid('e2', (-0.2, 0, 1.095), (0.04, 0.028, 0.052)),
    ellipsoid('n1', (0, -0.2, 1.07), (0.034, 0.032, 0.03)),
    ellipsoid('k1', (0.115, -0.158, 1.045), (0.04, 0.022, 0.033)), ellipsoid('k2', (-0.115, -0.158, 1.045), (0.04, 0.022, 0.033)),
], 'head')
blend_smooth(head, voxel=0.006, smooth_iters=8, target_faces=5000); head.data.materials.append(M['skin'])
def head_col(w, n):
    d_nose = math.hypot(w.x, w.y + 0.205) + abs(w.z - 1.07) * 0.9
    if d_nose < 0.055: return PINK
    for s in (-1, 1):
        if math.hypot(w.x - s * 0.115, w.z - 1.045) < 0.05 and w.y < -0.14: return lerp3(SKIN, PINK, 0.8)
    return SKIN
paint_world(head, head_col, noise=0.03)
pivot_to(head, (0, 0, 1.0))

face_parts = []
for s in (-1, 1):
    face_parts.append(ellipsoid('eye', (s * 0.072, -0.188, 1.125), (0.028, 0.016, 0.034)))
    face_parts.append(ellipsoid('brow', (s * 0.075, -0.186, 1.2), (0.038, 0.011, 0.011), rot=(0, s * math.radians(-12), 0)))
for i in range(7):
    a = -0.9 + i * 0.3
    face_parts.append(ellipsoid('mo', (math.sin(a) * 0.05, -0.19, 1.06 - math.cos(a) * 0.018), (0.01, 0.008, 0.01), seg=12, rings=8))
face = join(face_parts, 'face'); face.data.materials.append(M['pupil'])
shine = join([ellipsoid('sh', (s * 0.072 + 0.01, -0.201, 1.14), (0.008, 0.005, 0.01), seg=12, rings=8) for s in (-1, 1)], 'shine'); shine.data.materials.append(M['shine'])

# ---- Mütze mit hängender Spitze, Bommel, Fellrand ----
chain = [((0, 0.015, 1.27), 0.228, 0.5), ((0, 0.015, 1.38), 0.195, 0.9), ((0, 0.025, 1.5), 0.155, 1.0), ((0, 0.065, 1.61), 0.12, 1.0), ((0, 0.13, 1.7), 0.09, 1.0), ((0, 0.23, 1.76), 0.065, 1.0), ((0, 0.33, 1.77), 0.045, 1.0)]
hat = join([ellipsoid('ht', p, (r, r, r * k)) for p, r, k in chain], 'hat')
blend_smooth(hat, voxel=0.0085, smooth_iters=14, target_faces=4500); hat.data.materials.append(M['hat'])
hatTrim = join([torus("rim", (0, 0.012, 1.26), 0.226, 0.052, M["trim"]), ellipsoid("pom", (0, 0.38, 1.75), (0.07, 0.07, 0.07), M['trim'])], 'hatTrim')
hair = join([ellipsoid('hr', (s * 0.105, -0.15, 1.2), (0.06, 0.05, 0.045)) for s in (-1, 0, 1)] + [ellipsoid('hr', (0, -0.18, 1.215), (0.065, 0.05, 0.045))], 'hair'); hair.data.materials.append(M['hair'])
beard = join([ellipsoid('bd', p, s_) for p, s_ in [((0, -0.13, 0.95), (0.1, 0.07, 0.085)), ((0.085, -0.115, 0.99), (0.07, 0.06, 0.06)), ((-0.085, -0.115, 0.99), (0.07, 0.06, 0.06)), ((0, -0.1, 0.88), (0.065, 0.055, 0.08))]], 'beard')
beard.data.materials.append(M['trim'])

# ---- Arme / Beine (Gelenk = Schulter / Hüfte) ----
nodes = []
for s, nm in ((-1, 'L'), (1, 'R')):
    sx = s * 0.285
    sl = ellipsoid('arm' + nm, (sx, 0, 0.73), (0.076, 0.076, 0.2), M['coat']); pivot_to(sl, (sx, 0, 0.88))
    cuff = torus('arm' + nm + '_cuff', (sx, 0, 0.58), 0.074, 0.03, M['trim']); pivot_to(cuff, (sx, 0, 0.88))
    mitt = join([ellipsoid('m', (sx, 0, 0.485), (0.086, 0.082, 0.095)), ellipsoid('th', (sx - s * 0.075, -0.03, 0.5), (0.038, 0.036, 0.05))], 'arm' + nm + '_mitt')
    mitt.data.materials.append(M['scarf']); pivot_to(mitt, (sx, 0, 0.88))
    lx = s * 0.105
    leg = ellipsoid('leg' + nm, (lx, 0, 0.19), (0.082, 0.082, 0.15), M['pants']); pivot_to(leg, (lx, 0, 0.3))
    boot = join([ellipsoid('bt', (lx, -0.04, 0.055), (0.098, 0.145, 0.08)), ellipsoid('bt2', (lx, -0.015, 0.1), (0.085, 0.1, 0.07))], 'leg' + nm + '_boot')
    boot.data.materials.append(M['boot']); pivot_to(boot, (lx, 0, 0.3))
    lc = torus('leg' + nm + '_cuff', (lx, 0, 0.115), 0.09, 0.022, M['trim']); pivot_to(lc, (lx, 0, 0.3))

export('villager')
if os.environ.get('PREVIEW'):
    preview('villager', cam=(0, -3.2, 1.0), target=(0, 0, 0.85), views=1)
