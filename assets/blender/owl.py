"""Uhu: Körper mit Flügeln/Schwanz/Zehen aus einem Guss, Kopf separat (dreht sich), Augen separat (blinzeln)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1))
amber_m = material('amber', srgb('#d9a03a'), 0.6)
eye_m = material('eye', srgb('#ffbe2e'), 0.3)
dark_m = material('pupil', srgb('#0a0a10'), 0.3)
white_m = material('shine', srgb('#ffffff'), 0.2)

# ---- Körper (Z=0 ist Boden, Figur schaut nach -Y) ----
BASE = srgb('#8a6a4a'); CREAM = srgb('#f0e0c4'); DARK = srgb('#5a432c'); DEEP = srgb('#463321'); AMBER = srgb('#d9a03a')
parts = [
    limb('b', [(0, 0.03, 0.1, 0.16, 0.15, 0.08), (0, 0.0, 0.26, 0.275, 0.24, 0.15), (0, 0.0, 0.45, 0.285, 0.245, 0.15), (0, 0.02, 0.64, 0.225, 0.19, 0.12), (0, 0.02, 0.78, 0.17, 0.15, 0.08)]),   # Rumpf
    ellipsoid('t1', (0, 0.22, 0.12), (0.12, 0.04, 0.2), rot=(math.radians(-38), 0, 0)),      # Schwanz
]
for s in (-1, 1):                                                           # Hosen und Zehen
    parts.append(ellipsoid('leg', (s * 0.12, -0.09, 0.09), (0.085, 0.1, 0.085)))
    for k in (-1, 0, 1):
        parts.append(limb('toe', [(s * 0.12 + k * 0.022, -0.14, 0.032, 0.028), (s * 0.12 + k * 0.05, -0.225 + abs(k) * 0.015, 0.024, 0.022, 0.026, 0.022), (s * 0.12 + k * 0.056, -0.255 + abs(k) * 0.015, 0.014, 0.01)], n=6, seg=12, rings=8))
body = join(parts, 'body')
blend_smooth(body, voxel=0.0105, smooth_iters=4, target_faces=3600, fill=0.035)
body.data.materials.append(neutral)
def body_color(w, n):
    if w.z < 0.052 and w.y < -0.12: return AMBER
    a = math.atan2(w.x, -w.y)
    if w.y < 0.03 and (a / 0.92) ** 2 + ((w.z - 0.42) / 0.36) ** 2 < 1: return CREAM
    k = 0.5 + 0.5 * math.sin(w.z * 40 + math.sin(w.x * 26) * 1.5)
    return lerp3(BASE, DARK, 0.3 * k + 0.6 * max(0, min(1, (0.42 - w.z) * 4)))
paint_world(body, body_color, noise=0.05)

def plume(a, b, wd, col, th=0.013):
    """Eine Deckfeder von a nach b (flach, Spitze dunkler)."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length
    out = Vector(((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.02, 0)).normalized()
    z = d.normalized(); y = (out - z * out.dot(z)).normalized(); x = y.cross(z)
    f = ellipsoid('f', (0, 0, 0), (wd, th, L * 0.56), neutral, seg=8, rings=6)
    f.data.transform(Matrix.Translation((a + b) / 2) @ Matrix((x, y, z)).transposed().to_4x4())
    paint_world(f, lambda w, n: lerp3(col, DEEP, 0.75) if (w - a).dot(z) > L * 0.86 else col, noise=0.05); return f
wings = []
for s in (-1, 1):   # Flügel: Schulter und drei Reihen überlappender Federn
    sh = ellipsoid('sh', (s * 0.262, 0.035, 0.58), (0.055, 0.135, 0.14), neutral, seg=18, rings=12); paint_world(sh, lambda w, n: DARK, noise=0.05); wings.append(sh)
    for row, (z0, L, cnt, c, off) in enumerate(((0.36, 0.3, 5, DEEP, 0.0), (0.49, 0.24, 5, DARK, 0.012), (0.6, 0.19, 4, lerp3(BASE, DARK, 0.45), 0.024))):
        for i in range(cnt):
            t = i / (cnt - 1); y = -0.085 + 0.235 * t; x = 0.302 - 0.055 * abs(t - 0.35) - 0.03 * t + off * 0.6
            wings.append(plume((s * x, y, z0 + 0.04), (s * (x - 0.012 - 0.03 * (2 - row) * 0.6), y + 0.03 + 0.035 * t, z0 - L + 0.05 * t), 0.042, c))
flecks = []
for r, (z, n) in enumerate(((0.62, 3), (0.53, 4), (0.44, 5), (0.35, 4), (0.26, 3))):   # tropfenförmige Brustflecken, versetzt
    for i in range(n):
        a = (i - (n - 1) / 2) * 0.33; d = (-math.sin(a), math.cos(a), 0)
        p = ray_snap(body, (math.sin(a) * 2, -math.cos(a) * 2, z), d, 0.001); q = ray_snap(body, (math.sin(a) * 2, -math.cos(a) * 2, z - 0.055), d, 0.001)
        if p and q: flecks.append(plume(p, q, 0.017, lerp3(BASE, DARK, 0.4), 0.0045))
body = join([body] + wings + flecks, 'body'); body['blended'] = True

# ---- Kopf ----
hp = (0, 0, 0.88)
TUFT = [((s * 0.14, -0.05, 1.08), (s * 0.235, -0.01, 1.3), 0.062) for s in (-1, 1)]
hparts = [ellipsoid('h1', hp, (0.285, 0.24, 0.235)), ellipsoid('h0', (0, 0.0, 0.79), (0.21, 0.185, 0.13))]
for s in (-1, 1):
    hparts += [ellipsoid('h2', (s * 0.1, -0.165, 0.87), (0.145, 0.065, 0.15)),                                                     # Gesichtsschleier
               limb('h4', [(s * 0.03, -0.235, 0.935, 0.022), (s * 0.13, -0.2, 1.01, 0.03), (s * 0.2, -0.11, 1.08, 0.035)], n=8),   # Brauen, laufen in die Federohren aus
               ear('tuft', *TUFT[0 if s < 0 else 1], d=0.5)]
head = join(hparts, 'head')
blend_smooth(head, voxel=0.0088, smooth_iters=4, target_faces=4000, fill=0.022)
head.data.materials.append(neutral)
def head_color(w, n):
    if any(((w - Vector(a)) - (Vector(b) - Vector(a)) * min(1, max(0.12, (w - Vector(a)).dot(Vector(b) - Vector(a)) / (Vector(b) - Vector(a)).length_squared))).length < 0.058 for a, b, _ in TUFT): return DEEP
    q = min(math.hypot((abs(w.x) - 0.1) / 0.142, (w.z - 0.865) / 0.15), 9)
    if w.y < -0.1 and w.z < 0.95 + 0.42 * (abs(w.x) - 0.03):
        if q < 0.86: return srgb('#f5e8d2')
        if q < 1.03: return DARK   # dunkler Rand um den Schleier
    if w.y < -0.1 and abs(w.x) > 0.02 and 0 < w.z - (0.95 + 0.42 * (abs(w.x) - 0.03)) < 0.075: return DEEP   # Brauen
    k = 0.5 + 0.5 * math.sin(w.x * 60 + w.z * 45)
    return lerp3(BASE, DARK, 0.3 * k)
paint_world(head, head_color, noise=0.05)
pivot_to(head, hp)

# ---- Gesichtsdetails als Kinder des Kopfes ----
objs = []
beak = join([limb('beak', [(0, -0.2, 0.845, 0.036, 0.03, 0.04), (0, -0.262, 0.822, 0.03, 0.028, 0.036), (0, -0.288, 0.778, 0.016, 0.014, 0.024), (0, -0.28, 0.745, 0.005)], n=10, seg=14, rings=10)], 'beak')   # gebogener Hakenschnabel
blend_smooth(beak, voxel=0.004, smooth_iters=2, target_faces=500); beak.data.materials.append(amber_m); objs.append(beak)
for s, nm in ((1, 'eyeR'), (-1, 'eyeL')):
    e = ellipsoid(nm, (s * 0.1, -0.2, hp[2] + 0.005), (0.08, 0.05, 0.08), eye_m, seg=32, rings=18)
    p = ellipsoid(nm + 'p', (s * 0.1, -0.24, hp[2] + 0.005), (0.045, 0.022, 0.045), dark_m, seg=24, rings=14)
    sh = ellipsoid(nm + 's', (s * 0.1 + 0.02, -0.257, hp[2] + 0.03), (0.015, 0.008, 0.015), white_m, seg=16, rings=10)
    # Auge + Pupille + Glanzpunkt zu einem Objekt (blinzelt als Ganzes), Ursprung = Augenmitte
    ey = join([e, p, sh], nm)
    objs.append(ey)

export('owl', ao=0.6)
if os.environ.get('PREVIEW'):
    preview('owl', cam=(0, -2.6, 0.7), target=(0, 0, 0.5), views=1)
