"""Rotkehlchen: runder Körper mit Kopf, Schwanz, Schnabel und Beinchen aus einem Guss, zwei Flügel als eigene Gelenk-Knoten (wingL/wingR), Augen separat."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1))
pupil_m = material('pupil', srgb('#0a0a10'), 0.3)
shine_m = material('shine', srgb('#ffffff'), 0.2)
BROWN = srgb('#8a6a4a'); DARK = srgb('#6a4a2e'); ORANGE = srgb('#e8602c'); CREAM = srgb('#efe3cc'); BEAK = srgb('#2f2f34'); LEG = srgb('#7a6a64')

# ---- Körper (Z=0 Boden, schaut nach -Y) ----
parts = [
    ellipsoid('b', (0, 0.0, 0.115), (0.098, 0.115, 0.1)),
    ellipsoid('c', (0, -0.035, 0.105), (0.088, 0.08, 0.09)),                 # Brust
    ellipsoid('h', (0, -0.07, 0.215), (0.066, 0.064, 0.062)),                # Kopf
    ellipsoid('t', (0, 0.15, 0.125), (0.03, 0.085, 0.012), rot=(math.radians(-18), 0, 0)),   # Schwanz
    cone('beak', (0, -0.145, 0.205), 0.016, 0.002, 0.05, rot=(math.radians(90), 0, 0), verts=12),
]
for s in (-1, 1):
    parts.append(cylinder('leg', (s * 0.03, -0.015, 0.03), 0.004, 0.07, verts=8))
    parts.append(ellipsoid('foot', (s * 0.03, -0.035, 0.004), (0.011, 0.03, 0.005)))
body = join(parts, 'body')
blend_smooth(body, voxel=0.0042, smooth_iters=8, target_faces=5000); body.data.materials.append(neutral)

def col(w, n):
    if w.z < 0.06: return LEG
    if w.y < -0.12 and 0.19 < w.z < 0.225 and abs(w.x) < 0.02: return BEAK      # Schnabel
    if w.y < -0.105 and 0.188 < w.z < 0.222 and abs(w.x) < 0.012: return BEAK
    face = w.y < -0.085 and w.z > 0.17 and abs(w.x) < 0.058
    if face: return ORANGE
    if w.z > 0.16 and w.y < -0.03 and n.y < -0.1 and abs(w.x) < 0.06: return ORANGE
    if w.z < 0.19 and w.y < 0.0 and n.y < -0.1: return ORANGE if w.z > 0.095 else CREAM    # Brust orange, Bauch cremig
    if w.y > 0.12: return DARK
    k = 0.5 + 0.5 * math.sin(w.y * 90 + w.x * 40)
    return lerp3(BROWN, DARK, 0.25 * k)
paint_world(body, col, noise=0.06)

# ---- Flügel (angelegt, Gelenk an der Schulter) ----
for s, nm in ((1, 'wingR'), (-1, 'wingL')):
    w = ellipsoid(nm, (s * 0.088, 0.015, 0.125), (0.02, 0.085, 0.058), rot=(math.radians(-8), 0, 0))
    w.data.materials.append(neutral)
    paint_world(w, lambda p, n: lerp3(DARK, BROWN, 0.3 + 0.3 * math.sin(p.y * 70)), noise=0.05)
    pivot_to(w, (s * 0.09, 0.0, 0.165))

# ---- Augen ----
for s in (-1, 1):
    e = ellipsoid('eye', (s * 0.04, -0.105, 0.23), (0.013, 0.01, 0.014), pupil_m, seg=16, rings=10)
    sh = ellipsoid('sh', (s * 0.04 + 0.004, -0.114, 0.236), (0.004, 0.003, 0.004), shine_m, seg=8, rings=6)
    join([e, sh], 'eye' + ('R' if s > 0 else 'L'))

export('bird')
if os.environ.get('PREVIEW'):
    preview('bird', cam=(0.4, -0.9, 0.4), target=(0, 0, 0.14), views=1)
