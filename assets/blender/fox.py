"""Schneefuchs (Polarfuchs): weicher Körper, Kopf mit spitzer Schnauze, buschiger Schwanz, vier Bein-Knoten (legFL, legFR, legBL, legBR)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1)); pupil = material('pupil', srgb('#101018'), 0.3); shine = material('shine', srgb('#ffffff'), 0.2)
nose_m = material('nose', srgb('#17141a'), 0.4)
WHITE = srgb('#f6f4f0'); GREY = srgb('#c9cdd8'); DARK = srgb('#5b5f6e'); PINK = srgb('#d9a0a0')

def fur(w, n):
    k = 0.5 + 0.5 * math.sin(w.y * 47 + math.sin(w.x * 36 + w.z * 29) * 2.2)
    c = lerp3(WHITE, GREY, 0.3 * k)
    if n.z > 0.75 and w.z > 0.34: c = lerp3(c, GREY, 0.55)   # Rücken etwas grauer
    return c

body = join([ellipsoid('t', (0, 0.0, 0.31), (0.128, 0.27, 0.132)), ellipsoid('mid', (0, -0.08, 0.31), (0.128, 0.16, 0.135)), ellipsoid('ch', (0, -0.16, 0.31), (0.125, 0.14, 0.14)), ellipsoid('ha', (0, 0.17, 0.31), (0.12, 0.13, 0.13)), ellipsoid('r1', (0.05, -0.23, 0.31), (0.085, 0.085, 0.115)), ellipsoid('r2', (-0.05, -0.23, 0.31), (0.085, 0.085, 0.115)),
             ellipsoid('n', (0, -0.25, 0.39), (0.085, 0.1, 0.11), rot=(math.radians(-30), 0, 0))], 'body')
blend_smooth(body, voxel=0.007, smooth_iters=34, target_faces=5000); body.data.materials.append(neutral); paint_world(body, fur, noise=0.05)

HC = (0, -0.33, 0.49)
head = join([ellipsoid('s', HC, (0.105, 0.1, 0.092)), ellipsoid('k1', (0.065, -0.33, 0.46), (0.05, 0.05, 0.042)), ellipsoid('k2', (-0.065, -0.33, 0.46), (0.05, 0.05, 0.042)),
             ellipsoid('m', (0, -0.43, 0.465), (0.043, 0.085, 0.036)), ellipsoid('m2', (0, -0.49, 0.462), (0.024, 0.045, 0.022)),
             cone('e1', (0.066, -0.31, 0.59), 0.045, 0.004, 0.12, rot=(math.radians(-6), math.radians(18), 0), verts=18),
             cone('e2', (-0.066, -0.31, 0.59), 0.045, 0.004, 0.12, rot=(math.radians(-6), math.radians(-18), 0), verts=18)], 'head')
blend_smooth(head, voxel=0.0045, smooth_iters=6, target_faces=4000); head.data.materials.append(neutral)
def head_col(w, n):
    if w.z > 0.575 and n.y < -0.35: return lerp3(WHITE, PINK, 0.7)
    if w.z > 0.625: return DARK
    return fur(w, n) if w.z > 0.485 else WHITE
paint_world(head, head_col, noise=0.04)
pivot_to(head, (0, -0.27, 0.44))
nose = join([ellipsoid('no', (0, -0.532, 0.468), (0.017, 0.015, 0.014), seg=14, rings=10)], 'nose'); nose.data.materials.append(nose_m)
eyes = join([ellipsoid('e', (s * 0.046, -0.418, 0.508), (0.014, 0.01, 0.016), seg=14, rings=10) for s in (-1, 1)], 'eyes'); eyes.data.materials.append(pupil)
sh = join([ellipsoid('s', (s * 0.046 + 0.005, -0.428, 0.514), (0.0045, 0.003, 0.005), seg=10, rings=8) for s in (-1, 1)], 'shine'); sh.data.materials.append(shine)

tail = join([ellipsoid('a', (0, 0.31, 0.34), (0.06, 0.1, 0.06), rot=(math.radians(20), 0, 0)), ellipsoid('b', (0, 0.42, 0.37), (0.092, 0.13, 0.088), rot=(math.radians(18), 0, 0)),
             ellipsoid('c', (0, 0.54, 0.4), (0.06, 0.1, 0.058), rot=(math.radians(14), 0, 0))], 'tail')
blend_smooth(tail, voxel=0.006, smooth_iters=26, target_faces=3000); tail.data.materials.append(neutral)
paint_world(tail, lambda w, n: lerp3(WHITE, GREY, 0.5) if w.y < 0.42 else WHITE, noise=0.06)
pivot_to(tail, (0, 0.25, 0.33))

for name, x, y in (('legFL', 0.07, -0.17), ('legFR', -0.07, -0.17), ('legBL', 0.072, 0.17), ('legBR', -0.072, 0.17)):
    leg = join([ellipsoid('u', (x, y, 0.2), (0.038, 0.045, 0.09)), ellipsoid('l', (x, y - 0.005, 0.1), (0.026, 0.028, 0.085)), ellipsoid('p', (x, y - 0.022, 0.025), (0.032, 0.046, 0.026))], name)
    blend_smooth(leg, voxel=0.005, smooth_iters=6, target_faces=900); leg.data.materials.append(neutral)
    paint_world(leg, lambda w, n: lerp3(DARK, WHITE, min(1, w.z * 9)), noise=0.04)
    pivot_to(leg, (x, y, 0.26))

export('fox')
if os.environ.get('PREVIEW'): preview('fox', cam=(-1.5, -1.5, 0.8), target=(0, 0.02, 0.33), views=2)
