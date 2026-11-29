"""Schlitten des Weihnachtsmanns: geschwungener Korb, goldene Kufen mit Schnecke, Weihnachtsmann mit Mütze/Bart, Geschenkesack. Schaut nach -Y."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1))
pupil_m = material('pupil', srgb('#0a0a10'), 0.3)
RED = srgb('#c4262e'); DRED = srgb('#8e1a22'); GOLD = srgb('#e8b13a'); SKIN = srgb('#f1c3a0'); WHITE = srgb('#f6f4ee'); SACK = srgb('#b08a5a'); BLACK = srgb('#23232b'); WOOD = srgb('#6a4326')

parts = [
    ellipsoid('base', (0, 0.0, 0.5), (0.46, 0.82, 0.2)),
    ellipsoid('side1', (0.38, 0.0, 0.66), (0.1, 0.8, 0.2)), ellipsoid('side2', (-0.38, 0.0, 0.66), (0.1, 0.8, 0.2)),
    ellipsoid('front', (0, -0.82, 0.72), (0.4, 0.12, 0.3), rot=(math.radians(25), 0, 0)),
    ellipsoid('back', (0, 0.74, 0.88), (0.44, 0.1, 0.34), rot=(math.radians(-8), 0, 0)),
    ellipsoid('curl', (0, -1.0, 0.98), (0.1, 0.1, 0.1)),
]
for s in (-1, 1):
    parts.append(tube('run', [(s * 0.4, 0.95, 0.14), (s * 0.4, 0.3, 0.12), (s * 0.4, -0.6, 0.12), (s * 0.4, -1.0, 0.15), (s * 0.4, -1.18, 0.26), (s * 0.4, -1.2, 0.4)], 0.042, taper=False))
    for y in (-0.45, 0.4):
        parts.append(cylinder('post', (s * 0.38, y, 0.3), 0.035, 0.3, verts=10))
# Weihnachtsmann
parts += [
    ellipsoid('coat', (0, 0.05, 0.95), (0.29, 0.26, 0.32)), ellipsoid('head', (0, 0.0, 1.4), (0.17, 0.16, 0.17)),
    ellipsoid('beard', (0, -0.09, 1.28), (0.14, 0.1, 0.13)),
    cone('hat', (0, 0.05, 1.66), 0.18, 0.02, 0.4, rot=(math.radians(-12), 0, 0), verts=24), ellipsoid('pom', (0, 0.14, 1.86), (0.06, 0.06, 0.06)),
    ellipsoid('trim', (0, 0.01, 1.53), (0.19, 0.18, 0.05)),
    ellipsoid('sack', (0, 0.5, 0.95), (0.34, 0.3, 0.38)),
    ellipsoid('arm1', (0.27, -0.12, 1.0), (0.08, 0.2, 0.09), rot=(math.radians(-25), 0, 0)), ellipsoid('arm2', (-0.27, -0.12, 1.0), (0.08, 0.2, 0.09), rot=(math.radians(-25), 0, 0)),
]
body = join(parts, 'body')
blend_smooth(body, voxel=0.017, smooth_iters=6, target_faces=11000); body.data.materials.append(neutral)

def d(w, c): return math.sqrt((w.x - c[0]) ** 2 + (w.y - c[1]) ** 2 + (w.z - c[2]) ** 2)
def col(w, n):
    if d(w, (0, 0.14, 1.86)) < 0.075: return WHITE                                       # Bommel
    if w.z > 1.52 and abs(w.x) < 0.22 and w.y < 0.4 and d(w, (0, 0.03, 1.4)) > 0.1 and w.z < 1.58 and d(w, (0, 0.01, 1.53)) < 0.22: return WHITE   # Mützenrand
    if w.z > 1.54 and w.z < 2.0 and d(w, (0, 0.03, 1.4)) > 0.16: return RED               # Mütze
    if d(w, (0, 0.0, 1.4)) < 0.185:
        if w.y < -0.1 and w.z < 1.36: return WHITE                                       # Bart
        if w.y < -0.12 and abs(w.x) < 0.05 and 1.36 < w.z < 1.42: return lerp3(SKIN, RED, 0.35)   # Nase
        if w.y < -0.05: return SKIN
        return WHITE if w.z < 1.42 else SKIN
    if d(w, (0, -0.09, 1.28)) < 0.15 and w.y < -0.02: return WHITE                       # Bart
    if d(w, (0, 0.5, 0.95)) < 0.4 and w.y > 0.3: return SACK                              # Sack
    if abs(w.x) > 0.2 and w.z > 0.88 and w.z < 1.14 and w.y < 0.0: return WHITE if w.y < -0.28 else RED  # Ärmel + Fäustling
    if 0.75 < w.z < 1.3 and abs(w.x) < 0.33 and w.y < 0.4 and w.y > -0.3:
        return BLACK if abs(w.z - 0.93) < 0.03 else RED                                  # Mantel mit Gürtel
    if w.z < 0.3 or (abs(abs(w.x) - 0.4) < 0.07 and w.y < -0.95 and w.z < 0.5): return GOLD                                                            # Kufen + Stützen
    if w.z > 0.9 and w.y < -0.85: return GOLD                                            # Schnecke vorn
    k = 0.5 + 0.5 * math.sin(w.y * 14)
    if w.z > 0.78 and w.z < 0.88: return GOLD
    return lerp3(RED, DRED, 0.25 * (1 - k) + (0.4 if w.z < 0.45 else 0))
paint_world(body, col, noise=0.04)

for s in (-1, 1):
    e = ellipsoid('eye', (s * 0.065, -0.145, 1.42), (0.02, 0.012, 0.024), pupil_m, seg=12, rings=8)
    join([e], 'eye' + ('R' if s > 0 else 'L'))

export('sleigh')
if os.environ.get('PREVIEW'):
    preview('sleigh', cam=(1.9, -3.2, 1.6), target=(0, 0, 0.9), views=1)
