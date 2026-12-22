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
    return lerp3(WHITE, GREY, 0.18 * k + 0.45 * max(0, min(1, (n.z - 0.55) * 3)) * max(0, min(1, (w.z - 0.32) * 12)))   # Rücken etwas grauer

body = join([limb('t', [(0, -0.25, 0.32, 0.07, 0.06, 0.09), (0, -0.17, 0.315, 0.118, 0.08, 0.135), (0, -0.02, 0.32, 0.112, 0.08, 0.115), (0, 0.11, 0.325, 0.104, 0.08, 0.108), (0, 0.21, 0.32, 0.108, 0.08, 0.118), (0, 0.28, 0.325, 0.05, 0.04, 0.06)]),
             limb('n', [(0, -0.17, 0.36, 0.1), (0, -0.25, 0.42, 0.085), (0, -0.3, 0.47, 0.072)], n=8), ellipsoid('ruff', (0, -0.262, 0.345), (0.07, 0.05, 0.09))]
            + [ellipsoid('sh', (s * 0.066, -0.17, 0.27), (0.045, 0.065, 0.09)) for s in (-1, 1)] + [ellipsoid('ha', (s * 0.066, 0.18, 0.285), (0.045, 0.085, 0.095)) for s in (-1, 1)], 'body')
blend_smooth(body, voxel=0.006, smooth_iters=6, target_faces=4600, fill=0.045); body.data.materials.append(neutral); paint_world(body, fur, noise=0.04)

HC = (0, -0.33, 0.49)
EARS = [((s * 0.062, -0.312, 0.545), (s * 0.088, -0.312, 0.668), 0.044) for s in (-1, 1)]
head = join([ellipsoid('s', HC, (0.098, 0.095, 0.084)), limb('m', [(0, -0.38, 0.478, 0.062, 0.05, 0.05), (0, -0.45, 0.466, 0.037, 0.04, 0.032), (0, -0.505, 0.463, 0.022, 0.025, 0.021)], n=10)]
            + [ellipsoid('k', (s * 0.062, -0.325, 0.462), (0.052, 0.056, 0.046)) for s in (-1, 1)] + [ear('e', *e) for e in EARS], 'head')
blend_smooth(head, voxel=0.0042, smooth_iters=4, target_faces=4000, fill=0.018); head.data.materials.append(neutral)
def head_col(w, n):
    if n.y < -0.25 and any(in_ear(w, *e) for e in EARS): return lerp3(WHITE, PINK, 0.7)
    if w.z > 0.64: return DARK
    return fur(w, n)
paint_world(head, head_col, noise=0.03)
eye = [on_skin(head, s * 0.043, 0.507, -0.003) for s in (-1, 1)]
mo = mouth(head, [(0, 0.452), (0.008, 0.447), (0.018, 0.448), (0.028, 0.454)], 0.0022, pupil)
pivot_to(head, (0, -0.27, 0.44))
nose = join([ellipsoid('no', (0, -0.53, 0.469), (0.0175, 0.014, 0.0135), seg=14, rings=10)], 'nose'); nose.data.materials.append(nose_m)
eyes = join([ellipsoid('e', p, (0.0135, 0.009, 0.0155), pupil, seg=14, rings=10) for p in eye] + mo, 'eyes')
sh = join([ellipsoid('s', (p[0] + 0.005, p[1] - 0.0085, p[2] + 0.006), (0.0045, 0.003, 0.005), seg=10, rings=8) for p in eye], 'shine'); sh.data.materials.append(shine)

tail = join([limb('t', [(0, 0.24, 0.33, 0.035), (0, 0.31, 0.342, 0.062), (0, 0.4, 0.365, 0.088), (0, 0.49, 0.392, 0.08), (0, 0.57, 0.418, 0.05), (0, 0.625, 0.435, 0.016)], n=18)], 'tail')
blend_smooth(tail, voxel=0.006, smooth_iters=4, target_faces=1700, fill=0.02); tail.data.materials.append(neutral)
paint_world(tail, lambda w, n: lerp3(WHITE, GREY, 0.45 * max(0, min(1, (0.44 - w.y) * 12))), noise=0.05)
pivot_to(tail, (0, 0.25, 0.33))

for name, x, y in (('legFL', 0.066, -0.17), ('legFR', -0.066, -0.17), ('legBL', 0.068, 0.17), ('legBR', -0.068, 0.17)):
    ks = [(x, y, 0.27, 0.036, 0.046, 0.04), (x, y, 0.18, 0.029, 0.033, 0.03), (x, y, 0.09, 0.023), (x, y - 0.012, 0.032, 0.029, 0.036, 0.026)] if y < 0 else \
         [(x, y + 0.01, 0.27, 0.038, 0.058, 0.045), (x, y - 0.022, 0.19, 0.031, 0.04, 0.034), (x, y + 0.03, 0.115, 0.021, 0.024, 0.024), (x, y + 0.016, 0.05, 0.022), (x, y - 0.01, 0.028, 0.028, 0.036, 0.024)]
    leg = join([limb('l', ks, n=14, seg=16, rings=10)] + [ellipsoid('toe', (x + d, y - 0.042 + abs(d) * 0.4, 0.017), (0.0115, 0.019, 0.0155), seg=12, rings=8) for d in (-0.019, 0, 0.019)], name)
    blend_smooth(leg, voxel=0.0036, smooth_iters=2, target_faces=950, fill=0.007); leg.data.materials.append(neutral)
    paint_world(leg, lambda w, n: lerp3(DARK, WHITE, min(1, 0.25 + w.z * 9)), noise=0.03)
    pivot_to(leg, (x, y, 0.26))

export('fox', ao=0.6)
if os.environ.get('PREVIEW'): preview('fox', cam=(-1.5, -1.5, 0.8), target=(0, 0.02, 0.33), views=2)
