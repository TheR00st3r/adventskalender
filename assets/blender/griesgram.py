"""Griesgram, der Weihnachtsmuffel: gedrungenes, zotteliges Moos-Wesen mit Schlappohren, Knollennase, Zottelbrauen, schiefem Grinsen und Flicken-Sack.
Knoten (Ursprung im Gelenk): torso, head, armL, armR, legL, legR, sack. Alles Vertexfarben (ein Material), nur die Augen leuchten (Material 'eye')."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
fur_m = material('fur', (1, 1, 1)); eye_m = material('eye', srgb('#e6f03a'), 0.3)
MOSS = srgb('#74ae24'); DARK = srgb('#406c14'); LIGHT = srgb('#b9da58'); SKIN = srgb('#97c23c'); NOSE = srgb('#8a5a6e')
BLACK = srgb('#16120c'); MOUTH = srgb('#3a1418'); TOOTH = srgb('#e9deb0'); CLAW = srgb('#2e2a1c'); SACK = srgb('#9a7442'); PATCH = srgb('#8c3a34'); ROPE = srgb('#d8bc78')
RED = srgb('#c01c22'); TRIM = srgb('#f4f1e8'); PUPIL = srgb('#8a0f0a')


def flat(o, col, noise=0.08):
    o.data.materials.clear(); o.data.materials.append(fur_m); paint_world(o, col if callable(col) else (lambda w, n: col), noise=noise); o['blended'] = True
    return o


def blob(name, items, voxel, smooth, faces, col):
    o = join(items, name); blend_smooth(o, voxel=voxel, smooth_iters=smooth, target_faces=faces, fill=0.015)
    return flat(o, col)


def tufts(center, radii, count, length, rad, col, keep=lambda d: True, droop=0.55, seed=1):
    """Zotteln: kleine Spitzen gleichmäßig über ein Ellipsoid, hängen leicht nach unten."""
    rnd = random.Random(seed); out = []; c = Vector(center)
    for i in range(count):
        z = 1 - 2 * (i + 0.5) / count; r = math.sqrt(1 - z * z); a = i * 2.39996
        d = Vector((r * math.cos(a), r * math.sin(a), z))
        if not keep(d): continue
        p = c + Vector((d.x * radii[0], d.y * radii[1], d.z * radii[2]))
        nrm = Vector((d.x / radii[0], d.y / radii[1], d.z / radii[2])).normalized()
        direction = (nrm * (1 - droop) + Vector((0, 0, -1)) * droop + Vector((rnd.uniform(-.2, .2), rnd.uniform(-.2, .2), 0))).normalized()
        ln = length * rnd.uniform(0.7, 1.3)
        o = cone('t', tuple(p + direction * ln * 0.35), rad, 0.0, ln, verts=4, rot=direction.to_track_quat('Z', 'Y').to_euler())
        shade = rnd.random()
        out.append(flat(o, lerp3(col, DARK, 0.7) if shade < 0.25 else lerp3(col, LIGHT, 0.5) if shade > 0.85 else col))
    return out


def part(name, objs, pivot):
    o = join(objs, name) if len(objs) > 1 else objs[0]
    o.name = name; o['blended'] = True; pivot_to(o, pivot)
    return o


def belly(w, n):
    return LIGHT if n.y < -0.35 and abs(w.x) < 0.14 and w.z < 0.72 else MOSS


# Rumpf (birnenförmig, vornüber)
trunk = blob('trunkm', [ellipsoid('a', (0, 0.0, 0.55), (0.245, 0.23, 0.21)), ellipsoid('b', (0, -0.01, 0.72), (0.17, 0.155, 0.18))], 0.015, 8, 3200, belly)
fur = tufts((0, 0.01, 0.56), (0.225, 0.205, 0.205), 190, 0.1, 0.032, MOSS, keep=lambda d: d.z < -0.45, seed=2)
fur += tufts((0, -0.01, 0.72), (0.185, 0.165, 0.175), 90, 0.085, 0.028, MOSS, keep=lambda d: d.z > 0.8, seed=3)
# Weihnachtsmannjacke: rot, vorn eine weiße Knopfleiste, Pelzsaum unten und am Kragen
def jacke(w, n):
    return RED
coat = blob('coatm', [ellipsoid('a', (0, 0.0, 0.575), (0.262, 0.248, 0.17)), ellipsoid('b', (0, -0.01, 0.72), (0.19, 0.175, 0.15))], 0.012, 8, 2600, jacke)
hem = flat(torus('hem', (0, 0.0, 0.5), 0.232, 0.03), TRIM, 0.04)
collar = flat(torus('collar', (0, -0.025, 0.845), 0.115, 0.032, rot=(math.radians(14), 0, 0)), TRIM, 0.04)
knobs = [flat(ellipsoid('k', (0, y, z), (0.022, 0.016, 0.022), seg=10, rings=8), BLACK, 0) for y, z in ((-0.278, 0.6), (-0.236, 0.72))]
placket = flat(tube('placket', [(0, -0.2, 0.83), (0, -0.215, 0.76), (0, -0.248, 0.66), (0, -0.258, 0.58), (0, -0.235, 0.51)], 0.02, taper=False), TRIM, 0.04)
part('torso', [trunk, coat, hem, collar, placket] + knobs + fur, (0, 0, 0.42))

# Kopf
HC = (0, -0.09, 0.98)
skull = blob('skull', [ellipsoid('s', HC, (0.17, 0.155, 0.15)), ellipsoid('j', (0, -0.14, 0.91), (0.15, 0.115, 0.085))], 0.01, 6, 3000, lambda w, n: SKIN if w.y < -0.17 and w.z < 1.06 else MOSS)
bits = [skull]
bits += tufts(HC, (0.168, 0.153, 0.148), 130, 0.085, 0.026, MOSS, keep=lambda d: d.y > -0.4 and d.z < 0.6, droop=0.35, seed=4)
for s in (-1, 1):
    bits += tufts((s * 0.12, -0.13, 0.9), (0.06, 0.06, 0.055), 30, 0.09, 0.022, MOSS, keep=lambda d, s=s: d.x * s > 0 and d.z < 0.3, droop=0.7, seed=6 + s)   # Backenbart
    # Schlappohren
    bits.append(blob('ear', [ellipsoid('e1', (s * 0.19, -0.06, 1.02), (0.06, 0.035, 0.04)), ellipsoid('e2', (s * 0.255, -0.055, 0.985), (0.055, 0.025, 0.038)), ellipsoid('e3', (s * 0.305, -0.055, 0.935), (0.03, 0.018, 0.035))], 0.006, 5, 700,
                     lambda w, n: NOSE if n.y < -0.5 else MOSS))
    # Augenhöhlen-Rand dunkel
    bits.append(flat(ellipsoid('lid', (s * 0.062, -0.215, 1.015), (0.047, 0.022, 0.04), seg=16, rings=10), DARK))
    # Zottelbrauen: schräg nach innen unten = griesgrämig
    for i in range(7):
        k = i / 6; x = s * (0.018 + 0.115 * k); z = 1.04 + 0.055 * k
        bits.append(flat(cone('brow', (x, -0.238 + 0.025 * k * k, z), 0.019, 0.0, 0.085 + 0.02 * k, verts=5, rot=(math.radians(25), math.radians(s * (55 + 25 * k)), 0)), DARK))
nose = flat(ellipsoid('nose', (0, -0.262, 0.965), (0.048, 0.044, 0.04), seg=18, rings=12), NOSE)
bits.append(nose)
# Grinsen: breiter dunkler Bogen, Mundwinkel hoch, rechts höher als links; unten zwei schiefe Zähne
pts = [(-0.105, -0.222, 0.935), (-0.06, -0.246, 0.898), (0.0, -0.257, 0.89), (0.06, -0.248, 0.902), (0.112, -0.218, 0.952)]
bits.append(flat(tube('mouth', pts, 0.014, taper=False), MOUTH, 0))
for x, z, h in ((-0.05, 0.909, 0.04), (0.042, 0.908, 0.03), (0.008, 0.9, 0.018)):
    bits.append(flat(cone('tooth', (x, -0.262, z), 0.012, 0.002, h, verts=5, rot=(0, math.radians(x * 120), 0)), TOOTH, 0))
# Zipfelmütze: sitzt schief, der Zipfel hängt zur Seite
bits.append(flat(torus('brim', (0, -0.075, 1.098), 0.118, 0.03, rot=(math.radians(-8), math.radians(6), 0)), TRIM, 0.04))
cap = limb('cap', [(0.0, -0.072, 1.1, 0.118, 0.112, 0.05), (0.012, -0.058, 1.17, 0.1, 0.098, 0.06), (0.045, -0.035, 1.235, 0.078), (0.105, -0.01, 1.272, 0.062), (0.175, 0.01, 1.265, 0.05), (0.228, 0.018, 1.215, 0.04), (0.25, 0.02, 1.17, 0.028)], n=22, seg=16, rings=10)
blend_smooth(cap, voxel=0.008, smooth_iters=4, target_faces=900, fill=0.012); bits.append(flat(cap, RED, 0.05))   # ein Stück statt Kegel + Schlauch
bits.append(flat(ellipsoid('bommel', (0.256, 0.02, 1.155), (0.046, 0.046, 0.046), seg=14, rings=10), TRIM, 0.05))
for s in (-1, 1):
    bits.append(flat(ellipsoid('pu', (s * 0.054, -0.262, 1.008), (0.012, 0.008, 0.015), seg=10, rings=8), PUPIL, 0))
eyes = []
for s in (-1, 1):
    e = ellipsoid('ey', (s * 0.062, -0.232, 1.012), (0.034, 0.024, 0.026), seg=16, rings=10); e.data.materials.append(eye_m); e['blended'] = True
    me = e.data; a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for d in a.data: d.color = (1, 1, 1, 1)
    eyes.append(e)
part('head', bits + eyes, (0, -0.05, 0.86))

# Arme: lang und dünn, große Greifhände
for name, s in (('armL', 1), ('armR', -1)):
    a = blob(name + 'm', [ellipsoid('u', (s * 0.21, -0.02, 0.72), (0.06, 0.06, 0.09)), ellipsoid('m', (s * 0.255, -0.05, 0.6), (0.048, 0.05, 0.09)), ellipsoid('l', (s * 0.265, -0.1, 0.49), (0.044, 0.048, 0.085)), ellipsoid('h', (s * 0.265, -0.14, 0.4), (0.055, 0.055, 0.048))], 0.008, 6, 1500, lambda w, n: SKIN if w.z < 0.43 else MOSS)
    objs = [a] + tufts((s * 0.25, -0.05, 0.6), (0.055, 0.06, 0.18), 55, 0.075, 0.022, MOSS, keep=lambda d: d.z < -0.45, droop=0.75, seed=10 + s)
    for i in range(3):
        objs.append(flat(cone('f', (s * (0.235 + 0.03 * i), -0.175, 0.36), 0.017, 0.002, 0.095, verts=5, rot=(math.radians(150), math.radians(s * (i - 1) * -16), 0)), CLAW))
    objs.append(blob('sleeve', [ellipsoid('su', (s * 0.212, -0.02, 0.72), (0.082, 0.082, 0.11)), ellipsoid('sm', (s * 0.255, -0.05, 0.62), (0.07, 0.072, 0.085))], 0.008, 6, 700, lambda w, n: RED))
    objs.append(flat(torus('cuff', (s * 0.262, -0.07, 0.555), 0.056, 0.022, rot=(math.radians(18), math.radians(s * -8), 0)), TRIM, 0.04))
    part(name, objs, (s * 0.18, 0, 0.77))

# Beine mit großen Zottelfüßen (auf Zehenspitzen)
for name, s in (('legL', 1), ('legR', -1)):
    l = blob(name + 'm', [ellipsoid('u', (s * 0.105, 0.02, 0.35), (0.075, 0.08, 0.11)), ellipsoid('l', (s * 0.115, -0.01, 0.2), (0.052, 0.055, 0.11))], 0.008, 6, 900, lambda w, n: MOSS)
    foot = blob('foot', [ellipsoid('f', (s * 0.12, -0.05, 0.06), (0.07, 0.11, 0.045)), ellipsoid('h', (s * 0.118, 0.01, 0.09), (0.05, 0.05, 0.05))], 0.008, 5, 800, lambda w, n: SKIN)
    objs = [l, foot] + tufts((s * 0.11, 0.005, 0.27), (0.07, 0.075, 0.15), 50, 0.08, 0.022, MOSS, droop=0.8, seed=20 + s)
    for i in range(3):
        x = s * (0.08 + 0.04 * i)
        objs.append(flat(ellipsoid('toe', (x, -0.155 + abs(i - 1) * 0.012, 0.038), (0.022, 0.032, 0.022), seg=10, rings=8), SKIN))
    part(name, objs, (s * 0.1, 0.02, 0.42))

# Sack auf dem Rücken mit Zipfel, Schnur und Flicken
sk = blob('sackm', [ellipsoid('a', (0.03, 0.3, 0.68), (0.17, 0.15, 0.17)), ellipsoid('b', (0.04, 0.3, 0.6), (0.15, 0.14, 0.12)), ellipsoid('c', (0.09, 0.22, 0.86), (0.05, 0.045, 0.07))], 0.012, 5, 1500,
          lambda w, n: PATCH if w.y > 0.36 and -0.06 < w.x < 0.06 and 0.6 < w.z < 0.7 else SACK)
tie = flat(torus('tie', (0.082, 0.232, 0.828), 0.046, 0.012, rot=(math.radians(25), math.radians(20), 0)), ROPE, 0)
flap = flat(cone('flap', (0.105, 0.21, 0.925), 0.02, 0.062, 0.08, verts=9, rot=(math.radians(25), math.radians(20), 0)), SACK)
strap = flat(tube('strap', [(0.085, 0.21, 0.84), (0.13, 0.08, 0.9), (0.14, -0.1, 0.87), (0.17, -0.2, 0.76)], 0.011, taper=False), ROPE, 0)
part('sack', [sk, tie, flap, strap], (0.07, 0.17, 0.8))

export('griesgram', ao=0.6)
if os.environ.get('PREVIEW'): preview('griesgram', cam=(0, -3.0, 1.0), target=(0, 0, 0.6), views=3)
