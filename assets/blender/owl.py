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
parts = [
    ellipsoid('b1', (0, 0, 0.36), (0.30, 0.26, 0.42)),                       # Rumpf
    ellipsoid('b2', (0, -0.05, 0.30), (0.24, 0.2, 0.32)),                    # Bauch/Brust
    ellipsoid('b3', (0, 0.07, 0.62), (0.22, 0.16, 0.2)),                     # Schulterbereich
    ellipsoid('w1', (0.265, 0.05, 0.40), (0.075, 0.17, 0.32), rot=(0, math.radians(-6), 0)),   # Flügel links
    ellipsoid('w2', (-0.265, 0.05, 0.40), (0.075, 0.17, 0.32), rot=(0, math.radians(6), 0)),   # Flügel rechts
    ellipsoid('t1', (0, 0.20, 0.10), (0.13, 0.045, 0.22), rot=(math.radians(-38), 0, 0)),      # Schwanz
]
for s in (-1, 1):                                                           # Zehen
    for k in range(3):
        parts.append(ellipsoid('toe', (s * (0.09 + k * 0.04), -0.2 + k * 0.01, 0.02), (0.022, 0.07, 0.02), rot=(0, 0, math.radians(s * (8 - k * 8)))))
body = join(parts, 'body')
blend_smooth(body, voxel=0.011, smooth_iters=14, target_faces=7000)
body.data.materials.append(neutral)

def body_color(co, n):
    # Rumpf braun, Brust cremefarben mit Federflecken, Flügel dunkler, Zehen amber
    z = co.z + 0.36   # lokale Koordinaten -> Welt (Objektursprung liegt auf z=0.36)
    base = srgb('#8a6a4a'); cream = srgb('#f0e0c4'); dark = srgb('#5a432c'); amber = srgb('#d9a03a')
    if z < 0.045 and co.y < -0.12:
        return amber
    belly = co.y < -0.06 and abs(co.x) < 0.2 and 0.12 < z < 0.62
    if belly:
        k = 0.5 + 0.5 * math.sin(z * 70 + math.sin(co.x * 60) * 2.0)
        return tuple(c * (0.84 + 0.16 * k) for c in cream)
    if abs(co.x) > 0.2 and 0.1 < z < 0.7:
        k = 0.5 + 0.5 * math.sin(z * 60 + co.y * 20)
        return tuple(c * (0.9 + 0.2 * k) for c in dark)
    if co.y > 0.13 and z < 0.35:
        return dark
    k = 0.5 + 0.5 * math.sin(z * 55 + math.sin(co.x * 45) * 1.5)
    return tuple(c * (0.88 + 0.16 * k) for c in base)
paint(body, body_color, mult_noise=0.08)

# ---- Kopf ----
hp = (0, 0, 0.88)
hparts = [
    ellipsoid('h1', hp, (0.295, 0.25, 0.255)),
    ellipsoid('h2', (0.092, -0.17, hp[2] - 0.01), (0.16, 0.06, 0.17)),       # Gesichtsschleier rechts
    ellipsoid('h3', (-0.092, -0.17, hp[2] - 0.01), (0.16, 0.06, 0.17)),
    ellipsoid('h4', (0.12, -0.15, hp[2] + 0.11), (0.1, 0.05, 0.035), rot=(0, math.radians(-22), 0)),   # Brauen
    ellipsoid('h5', (-0.12, -0.15, hp[2] + 0.11), (0.1, 0.05, 0.035), rot=(0, math.radians(22), 0)),
    cone('tuft1', (0.185, 0.0, hp[2] + 0.27), 0.065, 0.004, 0.23, rot=(0, math.radians(26), 0)),            # Federohren
    cone('tuft2', (-0.185, 0.0, hp[2] + 0.27), 0.065, 0.004, 0.23, rot=(0, math.radians(-26), 0)),
]
head = join(hparts, 'head')
blend_smooth(head, voxel=0.009, smooth_iters=10, target_faces=5000)
head.data.materials.append(neutral)

def head_color(co, n):
    z = co.z + hp[2]
    base = srgb('#8a6a4a'); cream = srgb('#f5e8d2'); dark = srgb('#4e3a26')
    if z > hp[2] + 0.2 and abs(co.x) > 0.12:
        return dark
    face = co.y < -0.13 and abs(co.x) < 0.24 and (hp[2] - 0.13) < z < (hp[2] + 0.09)
    if face:
        return cream
    if co.y < -0.11 and z > hp[2] + 0.07 and abs(co.x) > 0.05:
        return dark
    k = 0.5 + 0.5 * math.sin(co.x * 90 + z * 70)
    return tuple(c * (0.9 + 0.14 * k) for c in base)
paint(head, head_color, mult_noise=0.08)
# (Ursprung des Kopfes liegt durch join() bereits im Gelenk hp)

# ---- Gesichtsdetails als Kinder des Kopfes ----
objs = []
beak = cone('beak', (0, -0.285, hp[2] - 0.07), 0.04, 0.003, 0.1, amber_m, rot=(math.radians(-90 + 32), 0, 0)); objs.append(beak)
for s, nm in ((1, 'eyeR'), (-1, 'eyeL')):
    e = ellipsoid(nm, (s * 0.1, -0.205, hp[2] + 0.02), (0.088, 0.05, 0.088), eye_m, seg=32, rings=18)
    p = ellipsoid(nm + 'p', (s * 0.1, -0.245, hp[2] + 0.02), (0.046, 0.022, 0.046), dark_m, seg=24, rings=14)
    sh = ellipsoid(nm + 's', (s * 0.1 + 0.02, -0.262, hp[2] + 0.045), (0.015, 0.008, 0.015), white_m, seg=16, rings=10)
    # Auge + Pupille + Glanzpunkt zu einem Objekt (blinzelt als Ganzes), Ursprung = Augenmitte
    ey = join([e, p, sh], nm)
    objs.append(ey)

export('owl')
if os.environ.get('PREVIEW'):
    preview('owl', cam=(0, -2.6, 0.7), target=(0, 0, 0.5), views=1)
