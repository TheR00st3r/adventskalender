"""Schneehase: weicher Körper, Kopf als Gelenk-Knoten (Schnuppern), Augen separat."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1)); pupil = material('pupil', srgb('#101018'), 0.3); shine = material('shine', srgb('#ffffff'), 0.2)
WHITE = srgb('#f3efe6'); GREY = srgb('#cfc8bc'); PINK = srgb('#e9a2a2')
body = join([limb('t', [(0, -0.2, 0.24, 0.08, 0.06, 0.1), (0, -0.1, 0.215, 0.12, 0.1, 0.145), (0, 0.04, 0.22, 0.145, 0.11, 0.165), (0, 0.16, 0.215, 0.145, 0.1, 0.165), (0, 0.24, 0.19, 0.09, 0.05, 0.11)]),
             limb('n', [(0, -0.15, 0.27, 0.105), (0, -0.23, 0.33, 0.09)], n=5), ellipsoid('tl', (0, 0.285, 0.25), (0.062, 0.06, 0.066))]
            + [ellipsoid('h', (s * 0.092, 0.12, 0.15), (0.075, 0.125, 0.12)) for s in (-1, 1)]
            + [limb('f', [(s * 0.06, -0.15, 0.17, 0.042), (s * 0.06, -0.17, 0.08, 0.03), (s * 0.06, -0.2, 0.03, 0.032, 0.046, 0.028)], n=8, seg=14, rings=10) for s in (-1, 1)]
            + [limb('p', [(s * 0.105, 0.14, 0.04, 0.036), (s * 0.108, 0.02, 0.032, 0.036, 0.05, 0.03), (s * 0.108, -0.065, 0.03, 0.034, 0.04, 0.026)], n=8, seg=14, rings=10) for s in (-1, 1)], 'body')
blend_smooth(body, voxel=0.0055, smooth_iters=4, target_faces=4200, fill=0.03); body.data.materials.append(neutral)
paint_world(body, lambda w, n: lerp3(WHITE, GREY, 0.3 * (0.5 + 0.5 * math.sin(w.y * 31 + w.x * 24 + w.z * 19)) + 0.35 * max(0, min(1, (n.z - 0.55) * 3))), noise=0.04)
head = join([ellipsoid('s', (0, -0.29, 0.375), (0.108, 0.118, 0.106)), ellipsoid('m', (0, -0.38, 0.345), (0.062, 0.066, 0.054))]
            + [ellipsoid('k', (s * 0.055, -0.355, 0.34), (0.058, 0.062, 0.052)) for s in (-1, 1)] + [ellipsoid('w', (s * 0.022, -0.425, 0.336), (0.03, 0.026, 0.026)) for s in (-1, 1)]
            + [limb('e', [(s * 0.042, -0.262, 0.44, 0.024, 0.016, 0.02), (s * 0.058, -0.25, 0.53, 0.034, 0.015, 0.03), (s * 0.075, -0.235, 0.62, 0.031, 0.013, 0.03), (s * 0.088, -0.225, 0.685, 0.014, 0.009, 0.014)], n=14, seg=16, rings=10) for s in (-1, 1)], 'head')
blend_smooth(head, voxel=0.0042, smooth_iters=4, target_faces=3400, fill=0.015); head.data.materials.append(neutral)
def head_col(w, n):
    if n.y < -0.2 and w.z > 0.47 and ((abs(w.x) - 0.066 - (w.z - 0.56) * 0.17) / 0.021) ** 2 + ((w.z - 0.56) / 0.1) ** 2 < 1: return lerp3(WHITE, PINK, 0.8)
    if w.z > 0.675: return srgb('#6f6a68')   # dunkle Löffelspitzen wie beim Schneehasen
    return lerp3(WHITE, GREY, 0.25 * max(0, n.z))
paint_world(head, head_col, noise=0.03)
eye_at = [on_skin(head, s * 0.068, 0.402, -0.004) for s in (-1, 1)]
snout = mouth(head, [(0, 0.335), (0.004, 0.322), (0.02, 0.314), (0.034, 0.32)], 0.0022, pupil)
nose = ellipsoid('no', (0, -0.449, 0.352), (0.015, 0.01, 0.0105), neutral, seg=12, rings=8); paint_world(nose, lambda w, n: PINK)
# Schnurrhaare (nach dem Glätten, sonst verschwinden sie); gehören zum Kopfknoten
wh = join([tube('wh', [(s * 0.045, -0.37, 0.345 - 0.012 * j), (s * 0.11, -0.4 - 0.01 * j, 0.35 - 0.018 * j + 0.012), (s * 0.19, -0.39 - 0.02 * j, 0.345 - 0.045 * j)], 0.0016, taper=True, res=4) for s in (-1, 1) for j in (-1, 0, 1)], 'wh')
wh.data.materials.append(neutral); paint_world(wh, lambda w, n: (1, 1, 1))
head = join([head, wh, nose], 'head')
pivot_to(head, (0, -0.2, 0.34))
eyes = join([ellipsoid('e', q, (0.02, 0.014, 0.0235), pupil, seg=14, rings=10) for q in eye_at] + snout, 'eyes')
sh = join([ellipsoid('s', (q[0] + 0.006, q[1] - 0.0125, q[2] + 0.009), (0.006, 0.004, 0.007), seg=10, rings=8) for q in eye_at], 'shine'); sh.data.materials.append(shine)
export('rabbit', ao=0.6)
if os.environ.get('PREVIEW'): preview('rabbit', cam=(0, -1.6, 0.6), target=(0, 0, 0.3), views=1)
