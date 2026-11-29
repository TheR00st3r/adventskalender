"""Rentier: Körper/Hals/Beine weich verschmolzen, Kopf mit Geweih als Gelenk-Knoten, vier Bein-Knoten (legFL, legFR, legBL, legBR), Nase separat (Rudolf!)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1))
horn_m = material('horn', srgb('#d9c7a0'), 0.7)
nose_m = material('nose', srgb('#2a1c14'), 0.4)
pupil_m = material('pupil', srgb('#0a0a10'), 0.3)
shine_m = material('shine', srgb('#ffffff'), 0.2)
BROWN = srgb('#9a6a40'); DARKB = srgb('#6e4a2c'); CREAM = srgb('#efdcbc'); HOOF = srgb('#2a1c14'); LIGHT = srgb('#b58558')

# ---- Rumpf + Hals (kräftig, gedrungen, niedlich) ----
body = join([
    ellipsoid('t', (0, 0, 1.0), (0.31, 0.62, 0.35)), ellipsoid('ch', (0, -0.38, 0.98), (0.29, 0.3, 0.34)), ellipsoid('ha', (0, 0.4, 1.0), (0.3, 0.32, 0.35)),
    ellipsoid('sh1', (0.18, -0.36, 0.94), (0.16, 0.24, 0.3)), ellipsoid('sh2', (-0.18, -0.36, 0.94), (0.16, 0.24, 0.3)),
    ellipsoid('hp1', (0.19, 0.42, 0.92), (0.16, 0.24, 0.3)), ellipsoid('hp2', (-0.19, 0.42, 0.92), (0.16, 0.24, 0.3)),
    ellipsoid('n1', (0, -0.5, 1.2), (0.21, 0.23, 0.28), rot=(math.radians(-25), 0, 0)), ellipsoid('n2', (0, -0.62, 1.4), (0.18, 0.2, 0.23), rot=(math.radians(-30), 0, 0)),
    ellipsoid('n3', (0, -0.7, 1.52), (0.16, 0.16, 0.17)),
    ellipsoid('tl', (0, 0.72, 1.12), (0.09, 0.11, 0.1)),
], 'body')
blend_smooth(body, voxel=0.0125, smooth_iters=12, target_faces=9000); body.data.materials.append(neutral)
def body_col(w, n):
    k = 0.5 + 0.5 * math.sin(w.y * 38 + math.sin(w.x * 30 + w.z * 25) * 2.5)
    c = lerp3(BROWN, DARKB, 0.35 * k)
    if w.z < 0.88 and abs(w.x) < 0.24: c = lerp3(c, CREAM, min(1, (0.88 - w.z) * 9))
    if w.y < -0.45 and w.z < 1.25 and n.y < -0.2: c = lerp3(c, CREAM, 0.85)
    if w.y < -0.5 and w.z > 1.1 and n.z < -0.2: c = lerp3(c, CREAM, 0.85)
    if w.y > 0.7 and w.z > 0.95: c = lerp3(c, CREAM, 0.95)
    return c
paint_world(body, body_col, noise=0.07)

# ---- Kopf + Ohren (Gelenk am Halsansatz) ----
HC = (0, -0.82, 1.62)
head = join([
    ellipsoid('sk', HC, (0.2, 0.23, 0.19)), ellipsoid('mz', (0, -1.0, 1.55), (0.125, 0.16, 0.11)),
    ellipsoid('e1', (0.2, -0.78, 1.76), (0.06, 0.026, 0.13), rot=(0, math.radians(38), math.radians(-12))), ellipsoid('e2', (-0.2, -0.78, 1.76), (0.06, 0.026, 0.13), rot=(0, math.radians(-38), math.radians(12))),
], 'head')
blend_smooth(head, voxel=0.0075, smooth_iters=10, target_faces=4500); head.data.materials.append(neutral)
def head_col(w, n):
    c = lerp3(BROWN, DARKB, 0.25)
    if w.y < -1.0 and w.z < 1.6: c = lerp3(c, CREAM, 0.85)
    if abs(w.x) > 0.15 and w.z > 1.7 and n.y < 0: c = lerp3(c, srgb('#e0b0a4'), 0.7)
    return c
paint_world(head, head_col, noise=0.06)
pivot_to(head, (0, -0.7, 1.5))
nose = ellipsoid('nose', (0, -1.15, 1.58), (0.062, 0.058, 0.055), nose_m, seg=24, rings=14)
eyes = join([ellipsoid('ey', (s * 0.13, -0.955, 1.66), (0.04, 0.024, 0.046)) for s in (-1, 1)], 'eyes'); eyes.data.materials.append(pupil_m)
shine = join([ellipsoid('sh', (s * 0.13 + 0.012, -0.975, 1.678), (0.012, 0.007, 0.014), seg=12, rings=8) for s in (-1, 1)], 'shine'); shine.data.materials.append(shine_m)
tubes = []
for s in (-1, 1):
    beam = [(s * 0.07, -0.78, 1.78), (s * 0.1, -0.76, 1.92), (s * 0.17, -0.73, 2.04), (s * 0.22, -0.76, 2.16), (s * 0.2, -0.84, 2.26)]
    tubes.append(tube('beam', beam, 0.034, horn_m))
    for at, tip in ((1, (s * 0.07, -0.94, 2.0)), (2, (s * 0.17, -0.9, 2.12)), (3, (s * 0.33, -0.76, 2.28)), (2, (s * 0.31, -0.72, 2.08))):
        p0 = beam[at]; mid = tuple((p0[i] + tip[i]) / 2 for i in range(3)); mid = (mid[0], mid[1], mid[2] + 0.02)
        tubes.append(tube('tine', [p0, mid, tip], 0.02, horn_m))
antlers = join(tubes, 'antlers')
pivot_to(antlers, (0, -0.7, 1.5))

# ---- Beine (starke Oberschenkel, ragen in den Körper hinein) ----
for nm, (lx, ly) in (('FL', (-0.2, -0.44)), ('FR', (0.2, -0.44)), ('BL', (-0.2, 0.46)), ('BR', (0.2, 0.46))):
    back = ly > 0
    leg = join([ellipsoid('th', (lx, ly, 0.74), (0.13, 0.15 if back else 0.12, 0.24)), ellipsoid('lo', (lx, ly + (0.03 if back else 0), 0.4), (0.062, 0.066, 0.3)),
                ellipsoid('fe', (lx, ly + (0.02 if back else 0), 0.1), (0.068, 0.075, 0.1))], 'leg' + nm)
    blend_smooth(leg, voxel=0.0095, smooth_iters=8, target_faces=1800); leg.data.materials.append(neutral)
    def leg_col(w, n, _ly=ly):
        if w.z < 0.08: return HOOF
        c = lerp3(BROWN, LIGHT, min(1, max(0, (0.55 - w.z) * 2)))
        return lerp3(c, DARKB, 0.2 * (0.5 + 0.5 * math.sin(w.z * 40)))
    paint_world(leg, leg_col, noise=0.05)
    pivot_to(leg, (lx, ly, 0.9))

export('reindeer')
if os.environ.get('PREVIEW'):
    preview('reindeer', cam=(0, -3.8, 1.3), target=(0, 0, 1.1), views=1)
