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
body = join([limb('b', [(0, 0.1, 0.12, 0.04, 0.035, 0.035), (0, 0.045, 0.112, 0.085, 0.06, 0.08), (0, -0.025, 0.112, 0.095, 0.07, 0.092), (0, -0.06, 0.155, 0.078, 0.058, 0.07), (0, -0.07, 0.212, 0.064, 0.062, 0.06)], n=14),
             limb('tl', [(0, 0.09, 0.128, 0.032, 0.03, 0.018), (0, 0.17, 0.112, 0.026, 0.035, 0.008), (0, 0.235, 0.096, 0.03, 0.02, 0.006)], n=8, seg=14, rings=8)], 'body')
blend_smooth(body, voxel=0.004, smooth_iters=4, target_faces=2600, fill=0.022); body.data.materials.append(neutral)
def col(w, n):
    if w.y > 0.12: return DARK
    face = math.hypot(w.x / 0.062, (w.z - 0.205) / 0.05) < 1 and w.y < -0.075   # Gesicht und Brust orange, dazwischen kein Rand
    chest = w.y < -0.02 and 0.088 + 0.25 * w.x * w.x / 0.01 * 0.1 < w.z < 0.2 and abs(math.atan2(w.x, -w.y - 0.0)) < 0.95
    if face or chest: return ORANGE
    if w.z < 0.098 and w.y < 0.09: return CREAM
    k = 0.5 + 0.5 * math.sin(w.y * 90 + w.x * 40)
    return lerp3(BROWN, DARK, 0.25 * k)
paint_world(body, col, noise=0.05)
eye_at = [on_skin(body, s * 0.037, 0.23, -0.004) for s in (-1, 1)]
extra = []
def hue(o, c): o.data.materials.clear(); o.data.materials.append(neutral); paint_world(o, lambda w, n: c); extra.append(o)
hue(cone('beak', (0, -0.144, 0.208), 0.0115, 0.0015, 0.042, rot=(math.radians(94), 0, 0), verts=12), BEAK)
for s in (-1, 1):
    hue(tube('leg', [(s * 0.03, 0.0, 0.05), (s * 0.032, 0.004, 0.025), (s * 0.032, -0.008, 0.005)], 0.0042, taper=False, res=3), LEG)
    for dx, dy in ((-0.012, -0.03), (0, -0.034), (0.012, -0.03), (0, 0.022)): hue(tube('toe', [(s * 0.032, -0.006, 0.0045), (s * 0.032 + dx, -0.006 + dy, 0.0035)], 0.0035, taper=True, res=2), LEG)
body = join([body] + extra, 'body'); body['blended'] = True

# ---- Flügel (angelegt, Gelenk an der Schulter): Schulter mit Decken und Schwungfedern ----
for s, nm in ((1, 'wingR'), (-1, 'wingL')):
    fs = [ellipsoid('sh', (s * 0.088, -0.005, 0.14), (0.017, 0.05, 0.042), neutral, seg=16, rings=10)]
    paint_world(fs[0], lambda p, n: BROWN, noise=0.05)
    for i in range(5):
        t = i / 4
        f = ellipsoid('f', (s * (0.094 - 0.012 * t), 0.045 + 0.02 * t, 0.14 - 0.044 * t + 0.0), (0.0065, 0.062 - 0.006 * t, 0.0135), neutral, seg=10, rings=8, rot=(math.radians(-22 + 5 * t), 0, math.radians(s * 7)))
        paint_world(f, lambda p, n, t=t: CREAM if p.y > 0.092 + 0.01 * t and p.y < 0.099 + 0.01 * t else lerp3(DARK, BROWN, 0.55 - 0.5 * t), noise=0.05); fs.append(f)
    w = join(fs, nm); w['blended'] = True
    pivot_to(w, (s * 0.09, 0.0, 0.165))

# ---- Augen ----
for s in (-1, 1):
    q = eye_at[0 if s < 0 else 1]
    e = ellipsoid('eye', q, (0.0115, 0.0085, 0.0125), pupil_m, seg=16, rings=10)
    sh = ellipsoid('sh', (q[0] + 0.0035, q[1] - 0.0072, q[2] + 0.0045), (0.004, 0.003, 0.004), shine_m, seg=8, rings=6)
    join([e, sh], 'eye' + ('R' if s > 0 else 'L'))

export('bird', ao=0.5)
if os.environ.get('PREVIEW'):
    preview('bird', cam=(0.4, -0.9, 0.4), target=(0, 0, 0.14), views=1)
