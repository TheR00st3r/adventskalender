"""Graue Tigerkatze (streift ums Blockhaus): schlanker Körper, runder Kopf mit kurzer Schnauze, hellgrünes rechtes Auge, das linke immer zugekniffen, langer Schwanz, vier Bein-Knoten (legFL, legFR, legBL, legBR)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1)); pupil = material('pupil', srgb('#101018'), 0.3); shine = material('shine', srgb('#ffffff'), 0.2)
iris_m = material('iris', srgb('#b4cf9a'), 0.3); nose_m = material('nose', srgb('#a8716a'), 0.5); hair_m = material('hair', srgb('#f4f2ee'), 0.6)
GREY = srgb('#96959b'); STRIPE = srgb('#5c5b63'); LIGHT = srgb('#dcd6cc'); PINK = srgb('#c99a94')
def cl(x): return max(0.0, min(1.0, x))
def band(x, soft=0.35): return cl((math.sin(x) - 0.25) / soft)

def fur(w, n):
    """Grau mit verwaschenen Querstreifen, dunklem Aalstrich, hellem Bauch."""
    st = band(w.y * 78 + 1.6 * math.sin(w.z * 21) + 0.8 * math.sin(w.x * 30)) * cl((w.z - 0.2) * 16) * 0.55
    st = max(st, cl((n.z - 0.9) * 9) * cl(1 - abs(w.x) * 60) * 0.8)
    return lerp3(lerp3(GREY, STRIPE, st), LIGHT, cl((-n.z - 0.2) * 1.6) * 0.85)

body = join([limb('t', [(0, -0.2, 0.275, 0.05, 0.05, 0.07), (0, -0.14, 0.27, 0.078, 0.07, 0.095), (0, -0.02, 0.268, 0.082, 0.08, 0.088), (0, 0.1, 0.27, 0.084, 0.08, 0.088), (0, 0.18, 0.275, 0.078, 0.07, 0.088), (0, 0.23, 0.28, 0.04, 0.035, 0.05)]),
             limb('n', [(0, -0.15, 0.3, 0.07), (0, -0.2, 0.345, 0.06), (0, -0.235, 0.385, 0.055)], n=8)]
            + [ellipsoid('sh', (s * 0.05, -0.14, 0.24), (0.034, 0.05, 0.072)) for s in (-1, 1)] + [ellipsoid('ha', (s * 0.05, 0.155, 0.245), (0.038, 0.068, 0.078)) for s in (-1, 1)], 'body')
blend_smooth(body, voxel=0.005, smooth_iters=6, target_faces=4200, fill=0.04); body.data.materials.append(neutral); paint_world(body, fur, noise=0.05)

HC = (0, -0.27, 0.425)
EARS = [((s * 0.047, -0.258, 0.478), (s * 0.067, -0.256, 0.556), 0.043) for s in (-1, 1)]
head = join([ellipsoid('s', HC, (0.083, 0.076, 0.07)), ellipsoid('chin', (0, -0.33, 0.388), (0.024, 0.02, 0.016)), ellipsoid('bridge', (0, -0.33, 0.418), (0.022, 0.028, 0.026))]
            + [ellipsoid('m', (s * 0.017, -0.337, 0.401), (0.024, 0.022, 0.018)) for s in (-1, 1)] + [ellipsoid('k', (s * 0.043, -0.283, 0.402), (0.046, 0.048, 0.04)) for s in (-1, 1)] + [ear('e', *e) for e in EARS], 'head')
blend_smooth(head, voxel=0.0036, smooth_iters=4, target_faces=4200, fill=0.015); head.data.materials.append(neutral)
def head_col(w, n):
    if n.y < -0.25 and any(in_ear(w, *e) for e in EARS): return lerp3(GREY, PINK, 0.65)
    if w.y < -0.3 and w.z < 0.413 - 0.25 * abs(w.x): return LIGHT                                     # helles Maul und Kinn
    m = band(abs(w.x) * 190 + 1.0) * cl((w.z - 0.448) * 60) * cl((-w.y - 0.25) * 30 + 0.4)            # das getigerte „M“ auf der Stirn
    c = band(w.z * 150 + abs(w.x) * 40) * cl((abs(w.x) - 0.045) * 60) * cl((0.44 - w.z) * 60)         # Backenstreifen
    return lerp3(lerp3(GREY, STRIPE, max(m, c) * 0.6), LIGHT, cl((0.4 - w.z) * 30) * 0.5)
paint_world(head, head_col, noise=0.03)
eye = [on_skin(head, s * 0.036, 0.436, -0.004) for s in (-1, 1)]
mo = mouth(head, [(0, 0.399), (0.006, 0.394), (0.014, 0.392), (0.022, 0.396)], 0.0016, pupil)
# linkes Auge (+x) zugekniffen: gewölbtes Lid mit dunkler, nach außen ansteigender Falte
lid = ellipsoid('lid', (eye[1][0], eye[1][1] + 0.003, eye[1][2] - 0.001), (0.0195, 0.0085, 0.0135), seg=18, rings=12); lid.data.materials.append(neutral)
paint_world(lid, lambda w, n: lerp3(GREY, STRIPE, 0.25), noise=0.03)
wink = tube('wink', [on_skin(lid, eye[1][0] + dx, eye[1][2] + dz, 0.0006) for dx, dz in ((-0.0145, -0.0045), (-0.007, -0.002), (0.001, -0.001), (0.009, 0.001), (0.0155, 0.0045))], 0.0019, pupil, res=4)
eye = eye[:1]
pivot_to(head, (0, -0.215, 0.375))
nose = join([ellipsoid('no', on_skin(head, 0, 0.412, 0.001), (0.0105, 0.008, 0.0075), seg=14, rings=10)], 'nose'); nose.data.materials.append(nose_m)
iris = join([ellipsoid('i', p, (0.0185, 0.0095, 0.0175), seg=16, rings=10) for p in eye], 'iris'); iris.data.materials.append(iris_m)
eyes = join([ellipsoid('e', (p[0] - (0.0015 if p[0] > 0 else -0.0015), p[1] - 0.0062, p[2]), (0.0065, 0.0045, 0.0145), pupil, seg=12, rings=8) for p in eye] + mo + [wink], 'eyes')
sh = join([ellipsoid('s', (p[0] + 0.004, p[1] - 0.0098, p[2] + 0.006), (0.0032, 0.002, 0.0036), seg=8, rings=6) for p in eye], 'shine'); sh.data.materials.append(shine)
hair = join([tube('w', [(s * 0.026, -0.345, 0.402 + k * 0.004), (s * 0.065, -0.348, 0.404 + k * 0.012), (s * 0.108, -0.33, 0.396 + k * 0.021)], 0.0011, res=3) for s in (-1, 1) for k in (-1, 0, 1)], 'hair')
hair.data.materials.clear(); hair.data.materials.append(hair_m)

tail = join([limb('t', [(0, 0.2, 0.29, 0.026), (0, 0.27, 0.3, 0.027), (0, 0.34, 0.335, 0.026), (0, 0.385, 0.4, 0.025), (0, 0.395, 0.47, 0.024), (0, 0.42, 0.53, 0.022), (0, 0.455, 0.56, 0.014)], n=26)], 'tail')
blend_smooth(tail, voxel=0.004, smooth_iters=3, target_faces=1500, fill=0.0); tail.data.materials.append(neutral)
paint_world(tail, lambda w, n: STRIPE if w.z > 0.535 else lerp3(GREY, STRIPE, band((w.z + w.y) * 75) * 0.6), noise=0.05)
pivot_to(tail, (0, 0.21, 0.29))

for name, x, y in (('legFL', 0.048, -0.14), ('legFR', -0.048, -0.14), ('legBL', 0.05, 0.15), ('legBR', -0.05, 0.15)):
    ks = [(x, y, 0.235, 0.027, 0.036, 0.034), (x, y, 0.155, 0.022, 0.025, 0.024), (x, y, 0.08, 0.018), (x, y - 0.01, 0.026, 0.022, 0.029, 0.021)] if y < 0 else \
         [(x, y + 0.01, 0.235, 0.03, 0.048, 0.04), (x, y - 0.02, 0.165, 0.025, 0.033, 0.028), (x, y + 0.026, 0.1, 0.017, 0.02, 0.02), (x, y + 0.014, 0.043, 0.0175), (x, y - 0.008, 0.024, 0.022, 0.029, 0.02)]
    leg = join([limb('l', ks, n=14, seg=16, rings=10)] + [ellipsoid('toe', (x + d, y - 0.034 + abs(d) * 0.4, 0.0145), (0.0092, 0.015, 0.013), seg=12, rings=8) for d in (-0.0145, 0, 0.0145)], name)
    blend_smooth(leg, voxel=0.0032, smooth_iters=2, target_faces=900, fill=0.006); leg.data.materials.append(neutral)
    paint_world(leg, lambda w, n: LIGHT if w.z < 0.036 else lerp3(GREY, STRIPE, band(w.z * 115) * 0.5), noise=0.03)   # helle Pfoten, geringelte Beine
    pivot_to(leg, (x, y, 0.23))

export('cat', ao=0.5)
if os.environ.get('PREVIEW'): preview('cat', cam=(-0.95, -1.25, 0.6), target=(0, 0.03, 0.29), views=2)
