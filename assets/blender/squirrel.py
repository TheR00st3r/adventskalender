"""Eichhörnchen: Oberkörper (torso) mit Kopf, Vorderpfoten und Nuss als eigene Knoten, dazu Schwanz (tail) und die ruhenden Hinterläufe (body)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1)); pupil = material('pupil', srgb('#101018'), 0.3); shine = material('shine', srgb('#ffffff'), 0.2)
nose_m = material('nose', srgb('#2a1a14'), 0.4); nut_m = material('nut', (1, 1, 1), 0.6)
RED = srgb('#b4562a'); DARK = srgb('#6a2c12'); CREAM = srgb('#f2e4cc'); NUT = srgb('#a56a34'); CAP = srgb('#5a3a1e')


def fur(w, n):
    k = 0.5 + 0.5 * math.sin(w.y * 120 + math.sin(w.x * 90 + w.z * 80) * 2.2)
    c = lerp3(RED, DARK, 0.25 * k)
    if n.z > 0.75: c = lerp3(c, DARK, 0.3)
    return c


def part(name, items, voxel, smooth, faces, col, fill=0.0):
    o = join(items, name)
    blend_smooth(o, voxel=voxel, smooth_iters=smooth, target_faces=faces, fill=fill); o.data.materials.append(neutral); paint_world(o, col, noise=0.06)
    return o


# Maße in Blender-Koordinaten: -Y ist vorne, Z oben
body = part('body', [e for s in (-1, 1) for e in (ellipsoid('h', (s * 0.046, 0.058, 0.06), (0.036, 0.055, 0.05)), limb('f', [(s * 0.05, 0.06, 0.017, 0.016), (s * 0.052, 0.01, 0.014, 0.015, 0.018, 0.012), (s * 0.053, -0.028, 0.012, 0.014, 0.014, 0.01)], n=6, seg=12, rings=8), *[ellipsoid('z', (s * 0.053 + d, -0.04 + abs(d), 0.009), (0.0055, 0.011, 0.0065), seg=10, rings=6) for d in (-0.009, 0, 0.009)])], 0.0032, 2, 1500, fur, 0.012)

torso = part('torso', [ellipsoid('a', (0, -0.025, 0.115), (0.076, 0.1, 0.077)), ellipsoid('b', (0, 0.03, 0.095), (0.068, 0.07, 0.068)), ellipsoid('c', (0, -0.09, 0.14), (0.052, 0.06, 0.055)), *[ellipsoid('sh', (s * 0.04, -0.085, 0.11), (0.026, 0.034, 0.04)) for s in (-1, 1)]], 0.0036, 4, 2300,
             lambda w, n: CREAM if (abs(w.x) / 0.046) ** 2 + (max(0, w.z - 0.09) / 0.1) ** 2 < 1 and w.y < 0.02 and (n.y < 0 or n.z < 0) else fur(w, n), 0.025)
pivot_to(torso, (0, 0.05, 0.07))

HC = (0, -0.13, 0.18)
head = part('head', [ellipsoid('s', HC, (0.054, 0.056, 0.052)), ellipsoid('k1', (0.025, -0.148, 0.164), (0.027, 0.03, 0.025)), ellipsoid('k2', (-0.025, -0.148, 0.164), (0.027, 0.03, 0.025)),
                     ellipsoid('m', (0, -0.172, 0.17), (0.028, 0.032, 0.025)),
                     cone('e1', (0.029, -0.12, 0.238), 0.019, 0.003, 0.056, rot=(math.radians(-4), math.radians(14), 0), verts=14),
                     cone('e2', (-0.029, -0.12, 0.238), 0.019, 0.003, 0.056, rot=(math.radians(-4), math.radians(-14), 0), verts=14),
                     cone('t1', (0.037, -0.118, 0.272), 0.009, 0.001, 0.038, rot=(0, math.radians(18), 0), verts=10),
                     cone('t2', (-0.037, -0.118, 0.272), 0.009, 0.001, 0.038, rot=(0, math.radians(-18), 0), verts=10)], 0.0023, 3, 2700,
            lambda w, n: DARK if w.z > 0.254 else CREAM if (w.z < 0.168 - 0.35 * max(0, -0.165 - w.y) and w.y < -0.125) else fur(w, n), 0.008)
smile = mouth(head, [(0, 0.162), (0.006, 0.157), (0.015, 0.159)], 0.0012, pupil)
# Schnurrhaare (nach dem Glätten, sonst verschwinden sie); gehören zum Kopfknoten
wh = join([tube('wh', [(s * 0.02, -0.18, 0.165 - 0.006 * j), (s * 0.05, -0.2 - 0.004 * j, 0.168 - 0.01 * j + 0.006), (s * 0.09, -0.19 - 0.01 * j, 0.162 - 0.022 * j)], 0.0008, taper=True, res=4) for s in (-1, 1) for j in (-1, 0, 1)], 'wh')
wh.data.materials.append(neutral); paint_world(wh, lambda w, n: CREAM)
head = join([head, wh], 'head')
pivot_to(head, (0, -0.11, 0.165))
nose = join([ellipsoid('no', (0, -0.205, 0.175), (0.009, 0.008, 0.008), seg=12, rings=8)], 'nose'); nose.data.materials.append(nose_m)
eyes = join([ellipsoid('e', (s * 0.033, -0.172, 0.19), (0.011, 0.009, 0.013), seg=14, rings=10) for s in (-1, 1)] + smile, 'eyes'); eyes.data.materials.clear(); eyes.data.materials.append(pupil)
sh = join([ellipsoid('s', (s * 0.035, -0.181, 0.195), (0.0036, 0.0026, 0.004), seg=8, rings=6) for s in (-1, 1)], 'shine'); sh.data.materials.append(shine)

for name, s in (('armL', 1), ('armR', -1)):
    arm = part(name, [ellipsoid('u', (s * 0.038, -0.103, 0.092), (0.016, 0.019, 0.032)), ellipsoid('l', (s * 0.034, -0.114, 0.062), (0.011, 0.012, 0.026)), ellipsoid('p', (s * 0.03, -0.126, 0.04), (0.013, 0.019, 0.01))], 0.0024, 2, 800, fur, 0.008)
    pivot_to(arm, (s * 0.034, -0.1, 0.1))

nut = join([ellipsoid('n', (0, -0.145, 0.07), (0.019, 0.019, 0.023), seg=14, rings=10), ellipsoid('k', (0, -0.145, 0.088), (0.022, 0.022, 0.01), seg=14, rings=8)], 'nut')
nut.data.materials.clear(); nut.data.materials.append(nut_m); paint_world(nut, lambda w, n: CAP if w.z > 0.081 else NUT, noise=0.08)
pivot_to(nut, (0, -0.135, 0.07))

# Schwanz: durchgehender Bogen über den Rücken, helle Außenkante
PATH = [(0.1, 0.07, 0.024), (0.165, 0.082, 0.042), (0.212, 0.14, 0.058), (0.212, 0.215, 0.067), (0.178, 0.285, 0.066), (0.115, 0.33, 0.055), (0.055, 0.332, 0.04), (0.012, 0.3, 0.02)]
tail = part('tail', [limb('t', [(0, y, z, r) for y, z, r in PATH], n=26)], 0.0038, 3, 2400, lambda w, n: lerp3(fur(w, n), CREAM, 0.45 * max(0, min(1, (abs(w.x) - 0.042) * 60))), 0.008)
pivot_to(tail, (0, 0.11, 0.08))

export('squirrel', ao=0.6)
if os.environ.get('PREVIEW'): preview('squirrel', cam=(-0.9, -0.75, 0.38), target=(0, 0.01, 0.15), views=2)
