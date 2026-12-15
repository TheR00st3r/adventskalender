"""Schneehase: weicher Körper, Kopf als Gelenk-Knoten (Schnuppern), Augen separat."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1)); pupil = material('pupil', srgb('#101018'), 0.3); shine = material('shine', srgb('#ffffff'), 0.2)
WHITE = srgb('#f3efe6'); GREY = srgb('#cfc8bc'); PINK = srgb('#e9a2a2')
body = join([ellipsoid('b', (0, 0, 0.21), (0.15, 0.23, 0.17)), ellipsoid('h1', (0.1, 0.13, 0.17), (0.105, 0.14, 0.125)), ellipsoid('h2', (-0.1, 0.13, 0.17), (0.105, 0.14, 0.125)),
             ellipsoid('c', (0, -0.13, 0.2), (0.12, 0.12, 0.14)), ellipsoid('tl', (0, 0.29, 0.25), (0.075, 0.075, 0.075)),
             ellipsoid('f1', (0.06, -0.18, 0.08), (0.032, 0.04, 0.1)), ellipsoid('f2', (-0.06, -0.18, 0.08), (0.032, 0.04, 0.1)),
             ellipsoid('p1', (0.105, 0.05, 0.035), (0.04, 0.13, 0.035)), ellipsoid('p2', (-0.105, 0.05, 0.035), (0.04, 0.13, 0.035))], 'body')
blend_smooth(body, voxel=0.006, smooth_iters=10, target_faces=4500); body.data.materials.append(neutral)
paint_world(body, lambda w, n: lerp3(WHITE, GREY, 0.45 * (0.5 + 0.5 * math.sin(w.y * 55 + w.x * 40 + w.z * 30))) if w.z > 0.07 else lerp3(GREY, PINK, 0.3), noise=0.05)
head = join([ellipsoid('s', (0, -0.29, 0.37), (0.12, 0.125, 0.115)), ellipsoid('m', (0, -0.385, 0.34), (0.066, 0.08, 0.06)),
             ellipsoid('k1', (0.072, -0.35, 0.335), (0.055, 0.06, 0.05)), ellipsoid('k2', (-0.072, -0.35, 0.335), (0.055, 0.06, 0.05)),
             ellipsoid('e1', (0.056, -0.25, 0.53), (0.03, 0.02, 0.15), rot=(math.radians(-8), math.radians(10), math.radians(-6))), ellipsoid('e2', (-0.056, -0.25, 0.53), (0.03, 0.02, 0.15), rot=(math.radians(-8), math.radians(-10), math.radians(6)))], 'head')
blend_smooth(head, voxel=0.0045, smooth_iters=10, target_faces=3500); head.data.materials.append(neutral)
def head_col(w, n):
    if w.y < -0.45 and abs(w.x) < 0.03 and w.z < 0.37: return PINK
    if w.z > 0.46 and n.y < -0.3: return lerp3(WHITE, PINK, 0.75)
    return lerp3(WHITE, GREY, 0.35 * (0.5 + 0.5 * math.sin(w.x * 70 + w.z * 60)))
paint_world(head, head_col, noise=0.04)
# Schnurrhaare (nach dem Glätten, sonst verschwinden sie); gehören zum Kopfknoten
wh = join([tube('wh', [(s * 0.045, -0.37, 0.345 - 0.012 * j), (s * 0.11, -0.4 - 0.01 * j, 0.35 - 0.018 * j + 0.012), (s * 0.19, -0.39 - 0.02 * j, 0.345 - 0.045 * j)], 0.0016, taper=True, res=4) for s in (-1, 1) for j in (-1, 0, 1)], 'wh')
wh.data.materials.append(neutral); paint_world(wh, lambda w, n: (1, 1, 1))
head = join([head, wh], 'head')
pivot_to(head, (0, -0.2, 0.34))
eyes = join([ellipsoid('e', (s * 0.075, -0.372, 0.405), (0.021, 0.014, 0.024), seg=14, rings=10) for s in (-1, 1)], 'eyes'); eyes.data.materials.append(pupil)
sh = join([ellipsoid('s', (s * 0.075 + 0.007, -0.383, 0.415), (0.006, 0.004, 0.007), seg=10, rings=8) for s in (-1, 1)], 'shine'); sh.data.materials.append(shine)
export('rabbit')
if os.environ.get('PREVIEW'): preview('rabbit', cam=(0, -1.6, 0.6), target=(0, 0, 0.3), views=1)
