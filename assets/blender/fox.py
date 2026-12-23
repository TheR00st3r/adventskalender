"""Schneefuchs (Polarfuchs im Winterfell): rundlicher Körper mit dicker Halskrause, breiter Kopf mit Backenfell, kurzer Schnauze und runden Ohren,
sehr buschiger Schwanz, kurze kräftige Läufe. Knoten: head (mit nose, eyes, iris, shine), tail, vier Beine (legFL, legFR, legBL, legBR)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1)); pupil = material('pupil', srgb('#101018'), 0.3); shine = material('shine', srgb('#ffffff'), 0.2)
nose_m = material('nose', srgb('#17141a'), 0.4); iris_m = material('iris', srgb('#b9772c'), 0.3)
WHITE = srgb('#fbf8f3'); GREY = srgb('#8d94a8'); DARK = srgb('#5f6373'); PINK = srgb('#d8a39c')
def cl(x): return max(0.0, min(1.0, x))

def fur(w, n):
    """Weiß, auf dem Rücken ein weicher rauchgrauer Mantel mit unregelmäßigem Rand."""
    wob = 0.02 * math.sin(w.y * 41 + 2 * math.sin(w.x * 33)) + 0.012 * math.sin(w.y * 93)
    return lerp3(WHITE, GREY, 0.85 * cl((n.z - 0.15) * 1.3) * cl((w.z + wob - 0.37) * 14))

T = [tuft((s * 0.06 * k, -0.295 - 0.012 * (1 - k), 0.31 - 0.03 * (1 - k)), (s * 0.35 * k, -0.45, -1), 0.05, 0.028) for s in (-1, 1) for k in (0.25, 1.0)]                       # Brust
T += [tuft((s * 0.1, 0.225, 0.26), (s * 0.2, 0.8, -0.8), 0.045, 0.03) for s in (-1, 1)]                                                                                      # Hosen
body = join([limb('t', [(0, -0.26, 0.335, 0.085, 0.07, 0.1), (0, -0.17, 0.33, 0.135, 0.09, 0.145), (0, -0.03, 0.33, 0.132, 0.1, 0.128), (0, 0.1, 0.335, 0.136, 0.1, 0.132), (0, 0.19, 0.335, 0.132, 0.085, 0.132), (0, 0.27, 0.34, 0.062, 0.05, 0.075)]),
             limb('n', [(0, -0.16, 0.37, 0.125), (0, -0.23, 0.42, 0.118, 0.11, 0.115), (0, -0.275, 0.46, 0.1, 0.09, 0.095)], n=8), ellipsoid('ruff', (0, -0.26, 0.375), (0.105, 0.07, 0.115))]
            + [ellipsoid('ha', (s * 0.075, 0.17, 0.285), (0.062, 0.1, 0.105)) for s in (-1, 1)] + T, 'body')
blend_smooth(body, voxel=0.006, smooth_iters=4, target_faces=6800, fill=0.03); body.data.materials.append(neutral); paint_world(body, fur, noise=0.04)

HC = (0, -0.33, 0.502)
EARS = [((s * 0.08, -0.305, 0.562), (s * 0.112, -0.3, 0.655), 0.055) for s in (-1, 1)]
CH = [tuft((s * 0.108, -0.318, z), (s * 1, 0.5, dz), l, 0.028) for s in (-1, 1) for z, dz, l in ((0.5, -0.35, 0.038), (0.47, -0.7, 0.048), (0.44, -1.2, 0.042))]
head = join([ellipsoid('s', HC, (0.122, 0.105, 0.1)), limb('m', [(0, -0.39, 0.48, 0.072, 0.05, 0.054), (0, -0.43, 0.47, 0.048, 0.036, 0.04), (0, -0.458, 0.466, 0.034, 0.024, 0.031)], n=12)]
            + [ellipsoid('k', (s * 0.075, -0.335, 0.468), (0.062, 0.062, 0.054)) for s in (-1, 1)] + [ear('e', *e, d=0.5) for e in EARS] + CH, 'head')
blend_smooth(head, voxel=0.0042, smooth_iters=5, target_faces=5600, fill=0.018); head.data.materials.append(neutral)
def head_col(w, n):
    if n.y < -0.25 and any(in_ear(w, *e, k=0.58) for e in EARS): return lerp3(WHITE, PINK, 0.75)
    brow = cl((w.z - 0.535) * 22) * cl((n.z - 0.1) * 2)                                                       # rauchgraue Stirn
    return lerp3(lerp3(WHITE, GREY, 0.6 * brow), DARK, 0.85 * cl((w.z - 0.59) * 18))                          # Ohren nach oben dunkler
paint_world(head, head_col, noise=0.03)
sg = lambda p: 1 if p[0] > 0 else -1
eye = [on_skin(head, s * 0.052, 0.512, -0.006) for s in (-1, 1)]
lids = [tube('lid', [on_skin(head, p[0] + sg(p) * dx, p[2] + dz, 0.001) for dx, dz in ((-0.0165, 0.0105), (-0.008, 0.0195), (0.003, 0.0215), (0.0155, 0.0155), (0.027, 0.0065))], 0.0034, pupil, res=5) for p in eye]   # dunkler Lidstrich, außen hochgezogen
mo = mouth(head, [(0, 0.45), (0.008, 0.443), (0.019, 0.442), (0.032, 0.45)], 0.0024, pupil)
pivot_to(head, (0, -0.25, 0.44))
nose = join([ellipsoid('no', (0, -0.482, 0.479), (0.02, 0.015, 0.0155), seg=14, rings=10)], 'nose'); nose.data.materials.append(nose_m)
iris = join([ellipsoid('i', p, (0.0185, 0.012, 0.0205), seg=16, rings=12) for p in eye], 'iris'); iris.data.materials.append(iris_m)
eyes = join([ellipsoid('e', (p[0] - sg(p) * 0.0005, p[1] - 0.0036, p[2]), (0.0162, 0.0102, 0.0184), pupil, seg=16, rings=12) for p in eye]
            + lids + mo, 'eyes')
sh = join([ellipsoid('s', (p[0] + 0.0055, p[1] - 0.0125, p[2] + 0.0068), (0.005, 0.003, 0.0055), seg=10, rings=8) for p in eye], 'shine'); sh.data.materials.append(shine)

tk = [(0, 0.23, 0.335, 0.045), (0, 0.3, 0.345, 0.082, 0.07, 0.08), (0, 0.385, 0.365, 0.112, 0.09, 0.108), (0, 0.48, 0.4, 0.118, 0.09, 0.112), (0, 0.57, 0.445, 0.092, 0.08, 0.088), (0, 0.635, 0.487, 0.05, 0.05, 0.05), (0, 0.675, 0.52, 0.014)]
TT = [tuft((math.cos(a) * 0.096, y, z + math.sin(a) * 0.09), (math.cos(a) * 0.3, 1, 0.4 + math.sin(a) * 0.3), 0.06, 0.036) for y, z, o in ((0.36, 0.36, 0), (0.45, 0.39, 0.5), (0.53, 0.43, 0)) for a in [(i + o) * math.pi / 3.5 for i in range(7)]]
tail = join([limb('t', tk, n=22)] + TT, 'tail')
blend_smooth(tail, voxel=0.006, smooth_iters=3, target_faces=3600, fill=0.0); tail.data.materials.append(neutral)
paint_world(tail, lambda w, n: lerp3(WHITE, GREY, 0.75 * cl((n.z + 0.1) * 1.6) * cl((0.56 + 0.015 * math.sin(w.x * 60) - w.y) * 14)), noise=0.05)   # Spitze bleibt weiß
pivot_to(tail, (0, 0.24, 0.335))

for name, x, y in (('legFL', 0.074, -0.17), ('legFR', -0.074, -0.17), ('legBL', 0.08, 0.17), ('legBR', -0.08, 0.17)):
    ks = [(x, y, 0.29, 0.046, 0.056, 0.05), (x, y, 0.19, 0.042, 0.047, 0.04), (x, y, 0.09, 0.034, 0.036, 0.034), (x, y - 0.01, 0.036, 0.037, 0.046, 0.032)] if y < 0 else \
         [(x, y + 0.01, 0.28, 0.048, 0.07, 0.055), (x, y - 0.012, 0.19, 0.043, 0.055, 0.042), (x, y + 0.03, 0.115, 0.032, 0.036, 0.034), (x, y + 0.014, 0.055, 0.033), (x, y - 0.01, 0.034, 0.036, 0.046, 0.03)]
    leg = join([limb('l', ks, n=30, seg=16, rings=10)] + [ellipsoid('toe', (x + d, y - 0.05 + abs(d) * 0.4, 0.02), (0.0145, 0.022, 0.0185), seg=12, rings=8) for d in (-0.023, 0, 0.023)], name)
    blend_smooth(leg, voxel=0.0042, smooth_iters=3, target_faces=1300, fill=0.007); leg.data.materials.append(neutral)
    paint_world(leg, lambda w, n: lerp3(GREY, WHITE, cl(0.45 + w.z * 7)), noise=0.03)
    pivot_to(leg, (x, y, 0.27))

export('fox', ao=0.5)
if os.environ.get('PREVIEW'): preview('fox', cam=(-1.5, -1.5, 0.8), target=(0, 0.02, 0.33), views=2)
