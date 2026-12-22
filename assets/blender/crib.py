"""Tiere an der lebenden Krippe: Ochse, Esel und Schaf (je eine GLB: ox, donkey, sheep).
Bewegliche Knoten: head (mit nose/eyes/shine/horns, im Spiel angehängt) und tail; die Beine stehen fest."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *


def start():
    reset()
    return material('fur', (1, 1, 1)), material('pupil', srgb('#101018'), 0.3), material('shine', srgb('#ffffff'), 0.2)


def soft(name, parts, mat, fn, voxel, smooth, faces, pivot=None, noise=0.04, fill=0.0):
    o = join(parts, name)
    blend_smooth(o, voxel=voxel, smooth_iters=smooth, target_faces=faces, fill=fill)
    o.data.materials.append(mat)
    paint_world(o, fn, noise=noise)
    if pivot: pivot_to(o, pivot)
    return o


def plain(name, parts, mat):
    o = join(parts, name) if len(parts) > 1 else parts[0]
    o.name = name; o.data.materials.clear(); o.data.materials.append(mat)
    return o


def face(pupil, shine, x, y, z, r, extra=()):
    """Augen (extra: Mundlinie u. Ä. im selben Material)."""
    plain('eyes', [ellipsoid('e', (s * x, y, z), (r, r * 0.75, r * 1.1), seg=14, rings=10) for s in (-1, 1)] + list(extra), pupil)
    plain('shine', [ellipsoid('s', (s * x + r * 0.35, y - r * 0.7, z + r * 0.4), (r * 0.32, r * 0.22, r * 0.36), seg=10, rings=8) for s in (-1, 1)], shine)


def done(name, cam, target):
    export(name, ao=0.6)
    if os.environ.get('PREVIEW'): preview(name, cam=cam, target=target, views=2)


def legs(neutral, name, pts, fn, top, r, faces=1000):
    """Vorder- und Hinterläufe mit Knie bzw. Sprunggelenk, Fessel und gespaltenem oder rundem Huf (Farbe über fn)."""
    for i, (x, y) in enumerate(pts):
        if y < 0: ks = [(x, y, top * 1.08, r * 1.45, r * 1.9, r * 1.6), (x, y, top * 0.75, r * 1.2, r * 1.4, r * 1.3), (x, y - r * 0.12, top * 0.47, r * 1.02, r * 1.08, r), (x, y, top * 0.28, r * 0.74), (x, y - r * 0.1, r * 1.0, r * 0.95, r, r * 0.7)]
        else: ks = [(x, y, top * 1.08, r * 1.5, r * 2.5, r * 1.8), (x, y - r * 0.4, top * 0.78, r * 1.25, r * 1.7, r * 1.4), (x, y + r * 0.7, top * 0.5, r * 0.88, r * 1.02, r), (x, y + r * 0.45, top * 0.28, r * 0.76), (x, y + r * 0.1, r * 1.0, r * 0.95, r, r * 0.7)]
        hy = y - r * (0.25 if y < 0 else 0.05)
        soft(name + str(i), [limb('l', ks, n=14, seg=16, rings=10), cone('h', (x, hy, r * 0.62), r * 1.28, r * 0.98, r * 1.24, verts=20)], neutral, fn, r * 0.13, 2, faces, fill=r * 0.18)


# ---------- Ochse ----------
def ox():
    neutral, pupil, shine = start()
    BROWN = srgb('#9a6a45'); DEEP = srgb('#6f4830'); CREAM = srgb('#e2cdb0'); HOOF = srgb('#33261e')
    def fur(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 21 + math.sin(w.x * 17 + w.z * 13) * 2.0)
        return lerp3(BROWN, DEEP, 0.4 * k + (0.35 if n.z > 0.8 else 0))
    soft('body', [limb('t', [(0, -0.5, 0.8, 0.19, 0.12, 0.23), (0, -0.32, 0.77, 0.3, 0.18, 0.35), (0, -0.02, 0.73, 0.345, 0.2, 0.345), (0, 0.27, 0.74, 0.335, 0.2, 0.33), (0, 0.5, 0.78, 0.28, 0.17, 0.3), (0, 0.66, 0.8, 0.14, 0.08, 0.19)], n=20),
                  limb('n', [(0, -0.42, 0.88, 0.2, 0.2, 0.25), (0, -0.6, 0.91, 0.165, 0.15, 0.2), (0, -0.74, 0.93, 0.15)], n=8), ellipsoid('bu', (0, -0.34, 1.02), (0.16, 0.24, 0.12)), ellipsoid('wa', (0, -0.55, 0.66), (0.045, 0.14, 0.13))]
         + [ellipsoid('sh', (s * 0.2, -0.33, 0.68), (0.13, 0.17, 0.26)) for s in (-1, 1)] + [ellipsoid('ha', (s * 0.2, 0.42, 0.72), (0.14, 0.2, 0.27)) for s in (-1, 1)], neutral, fur, 0.0155, 5, 5000, fill=0.1)
    legs(neutral, 'leg', [(0.2, -0.34), (-0.2, -0.34), (0.21, 0.42), (-0.21, 0.42)], lambda w, n: HOOF if w.z < 0.085 else fur(w, n), 0.55, 0.07)
    def head_col(w, n):
        if n.y < -0.3 and ((abs(w.x) - 0.262) / 0.062) ** 2 + ((w.z - 1.02 - (abs(w.x) - 0.25) * 0.1) / 0.03) ** 2 < 1: return srgb('#c79a88')
        if (w.x / 0.165) ** 2 + ((w.z - 0.85) / 0.115) ** 2 < 1 and w.y < -0.9: return CREAM   # Flotzmaul
        if abs(w.x) < 0.028 + 0.3 * max(0, w.z - 1.02) and w.z > 0.93 and w.y < -0.75: return CREAM   # Blesse
        return fur(w, n)
    hd = soft('head', [ellipsoid('s', (0, -0.82, 0.98), (0.175, 0.18, 0.175)), limb('m', [(0, -0.89, 0.93, 0.15, 0.12, 0.14), (0, -0.99, 0.87, 0.135, 0.11, 0.115), (0, -1.05, 0.845, 0.125, 0.08, 0.095)], n=8), ellipsoid('po', (0, -0.8, 1.13), (0.1, 0.08, 0.05))]
              + [limb('e', [(s * 0.14, -0.77, 1.0, 0.03, 0.026, 0.034), (s * 0.22, -0.775, 1.015, 0.03, 0.024, 0.052), (s * 0.29, -0.785, 1.024, 0.03, 0.02, 0.046), (s * 0.345, -0.79, 1.03, 0.018, 0.014, 0.02)], n=12, seg=14, rings=10) for s in (-1, 1)], neutral, head_col, 0.0085, 4, 4000, fill=0.035)
    eye = on_skin(hd, 0.118, 1.02, -0.007)
    nos = [on_skin(hd, s * 0.055, 0.868, -0.004) for s in (-1, 1)]
    mo = mouth(hd, [(0, 0.79), (0.04, 0.785), (0.085, 0.8)], 0.0045, pupil)
    lock = soft('lock', [limb('lk', [(x, -0.83, 1.17, 0.035), (x * 1.3, -0.94, 1.15, 0.03), (x * 1.6, -0.995, 1.08, 0.01)], n=8, seg=12, rings=8) for x in (-0.055, 0, 0.055)], neutral, lambda w, n: lerp3(DEEP, BROWN, 0.3), 0.007, 2, 350, fill=0.01)   # Stirnlocke
    hd = join([hd, lock], 'head'); hd['blended'] = True
    pivot_to(hd, (0, -0.66, 0.9))
    horn = material('ivory', srgb('#efe3c4'), 0.5)
    plain('nose', [ellipsoid('no', q, (0.022, 0.012, 0.016), seg=10, rings=8) for q in nos], material('nose', srgb('#2e1d16'), 0.5))
    plain('horns', [tube('h', [(s * 0.1, -0.8, 1.11), (s * 0.2, -0.81, 1.15), (s * 0.285, -0.85, 1.2), (s * 0.3, -0.89, 1.3)], 0.04, taper=True, res=6) for s in (-1, 1)] + [ellipsoid('tp', (s * 0.3, -0.89, 1.3), (0.0098, 0.0098, 0.014), seg=12, rings=8) for s in (-1, 1)], horn)
    face(pupil, shine, *eye, 0.026, mo)
    soft('tail', [limb('a', [(0, 0.7, 0.92, 0.036), (0, 0.79, 0.8, 0.026), (0, 0.81, 0.6, 0.021), (0, 0.82, 0.48, 0.034), (0, 0.825, 0.4, 0.045), (0, 0.83, 0.29, 0.012)], n=26, seg=12, rings=8)], neutral,
         lambda w, n: DEEP if w.z < 0.5 else BROWN, 0.008, 2, 700, pivot=(0, 0.72, 0.9))
    done('ox', (-2.9, -2.8, 1.5), (0, -0.2, 0.65))


# ---------- Esel ----------
def donkey():
    neutral, pupil, shine = start()
    GREY = srgb('#8d8a90'); DEEP = srgb('#5e5b63'); CREAM = srgb('#ddd5ca'); HOOF = srgb('#2c2526'); PINK = srgb('#c79a98')
    def fur(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 27 + math.sin(w.x * 19 + w.z * 23) * 2.0)
        c = lerp3(GREY, DEEP, 0.22 * k)
        if w.z > 0.8 and w.y > -0.45 and (abs(w.x) < 0.022 or (abs(w.y + 0.24) < 0.022 and w.z > 0.74)): return lerp3(c, DEEP, 0.8)   # Aalstrich mit Schulterkreuz
        return lerp3(c, CREAM, max(0, min(1, (-n.z - 0.35) * 3)) * 0.8) if w.z > 0.42 else c
    soft('body', [limb('t', [(0, -0.36, 0.74, 0.12, 0.08, 0.16), (0, -0.24, 0.71, 0.2, 0.12, 0.24), (0, 0.0, 0.68, 0.22, 0.13, 0.235), (0, 0.2, 0.7, 0.21, 0.13, 0.22), (0, 0.36, 0.72, 0.185, 0.11, 0.21), (0, 0.48, 0.74, 0.09, 0.06, 0.13)], n=20),
                  limb('n', [(0, -0.26, 0.8, 0.12, 0.14, 0.18), (0, -0.4, 0.95, 0.09, 0.12, 0.12), (0, -0.52, 1.09, 0.08, 0.1, 0.1)], n=10)]
         + [ellipsoid('sh', (s * 0.125, -0.26, 0.66), (0.085, 0.12, 0.18)) for s in (-1, 1)] + [ellipsoid('ha', (s * 0.125, 0.31, 0.68), (0.09, 0.14, 0.19)) for s in (-1, 1)], neutral, fur, 0.0115, 5, 4600, fill=0.07)
    legs(neutral, 'leg', [(0.13, -0.27), (-0.13, -0.27), (0.14, 0.31), (-0.14, 0.31)], lambda w, n: HOOF if w.z < 0.066 else lerp3(CREAM, fur(w, n), min(1, max(0, (w.z - 0.1) * 9))), 0.56, 0.05)
    EARS = [((s * 0.07, -0.565, 1.25), (s * 0.135, -0.53, 1.57), 0.05) for s in (-1, 1)]
    def head_col(w, n):
        if n.y < -0.2 and any(in_ear(w, *e) for e in EARS): return PINK
        if w.z > 1.5: return DEEP
        if w.y < -0.8 - 0.25 * max(0, w.z - 1.06): return CREAM   # Mehlmaul
        q = Vector((abs(w.x) - 0.092, (w.z - 1.18)))
        if q.length < 0.042 and w.y < -0.64: return CREAM   # heller Augenring
        return fur(w, n)
    hd = soft('head', [ellipsoid('s', (0, -0.62, 1.16), (0.108, 0.125, 0.115)), limb('m', [(0, -0.66, 1.13, 0.095, 0.09, 0.095), (0, -0.78, 1.07, 0.074, 0.08, 0.075), (0, -0.88, 1.015, 0.074, 0.06, 0.068)], n=10)] + [ear('e', *e) for e in EARS], neutral, head_col, 0.0065, 4, 4000, fill=0.03)
    eye = on_skin(hd, 0.078, 1.185, -0.006)
    nos = [on_skin(hd, s * 0.034, 1.03, -0.003) for s in (-1, 1)]
    mo = mouth(hd, [(0, 0.978), (0.025, 0.972), (0.05, 0.982)], 0.0032, pupil)
    mane = soft('mane', [limb('mn', [(0, -0.655, 1.3, 0.016, 0.03, 0.025), (0, -0.56, 1.315, 0.022, 0.035, 0.05), (0, -0.46, 1.22, 0.022, 0.04, 0.055), (0, -0.37, 1.09, 0.022, 0.04, 0.05), (0, -0.28, 0.98, 0.015, 0.03, 0.03)], n=22, seg=12, rings=8)]
                + [ellipsoid('z', (0, -0.6 + i * 0.042, 1.345 - i * 0.04 - (0.012 if i < 1 else 0)), (0.014, 0.016, 0.034), rot=(math.radians(-35), 0, 0), seg=10, rings=8) for i in range(8)], neutral, lambda w, n: DEEP, 0.006, 2, 800, fill=0.006)   # Stehmähne
    hd = join([hd, mane], 'head'); hd['blended'] = True
    pivot_to(hd, (0, -0.55, 1.08))
    dark = material('nose', srgb('#2a2226'), 0.5)
    plain('nose', [ellipsoid('no', q, (0.013, 0.009, 0.016), seg=10, rings=8) for q in nos], dark)
    face(pupil, shine, *eye, 0.021, mo)
    soft('tail', [limb('a', [(0, 0.51, 0.84, 0.028), (0, 0.58, 0.74, 0.02), (0, 0.6, 0.56, 0.016), (0, 0.61, 0.46, 0.028), (0, 0.615, 0.4, 0.036), (0, 0.62, 0.3, 0.01)], n=26, seg=12, rings=8)], neutral,
         lambda w, n: DEEP if w.z < 0.5 else GREY, 0.0065, 2, 700, pivot=(0, 0.54, 0.8))
    done('donkey', (-2.6, -2.6, 1.4), (0, -0.2, 0.7))


# ---------- Schaf ----------
def sheep():
    neutral, pupil, shine = start()
    WOOL = srgb('#f4f0e6'); SHADE = srgb('#d6d0c2'); SKIN = srgb('#4a3d38'); PINK = srgb('#b58884')
    def wool(w, n):
        k = 0.5 + 0.5 * math.sin(w.x * 61) * math.sin(w.y * 57) * math.sin(w.z * 53)
        return lerp3(WOOL, SHADE, 0.5 * k + (0.35 if n.z < -0.5 else 0))
    puffs = [ellipsoid('t', (0, 0.02, 0.4), (0.19, 0.28, 0.18))]
    for i in range(46):
        a = i * 2.399; h = 1 - 2 * (i + 0.5) / 46; r = math.sqrt(1 - h * h)
        puffs.append(ellipsoid('p%d' % i, (math.cos(a) * r * 0.18, 0.02 + h * 0.27, 0.4 + math.sin(a) * r * 0.17), (0.075, 0.075, 0.075), seg=12, rings=8))
    soft('body', puffs, neutral, wool, 0.009, 4, 6000, noise=0.04, fill=0.008)
    legs(neutral, 'leg', [(0.1, -0.15), (-0.1, -0.15), (0.1, 0.19), (-0.1, 0.19)], lambda w, n: srgb('#241d1b') if w.z < 0.042 else SKIN, 0.32, 0.031, 800)
    hd = soft('head', [ellipsoid('s', (0, -0.34, 0.54), (0.087, 0.095, 0.095)), ellipsoid('m', (0, -0.43, 0.505), (0.056, 0.075, 0.056), rot=(math.radians(28), 0, 0)),
                  ellipsoid('e1', (0.12, -0.31, 0.555), (0.07, 0.025, 0.033), rot=(0, math.radians(24), 0)), ellipsoid('e2', (-0.12, -0.31, 0.555), (0.07, 0.025, 0.033), rot=(0, math.radians(-24), 0)),
                  *[ellipsoid('c', (x, y, z), (0.042, 0.042, 0.038), seg=16, rings=10) for x, y, z in ((0, -0.375, 0.632), (0.045, -0.345, 0.638), (-0.045, -0.345, 0.638), (0.05, -0.29, 0.632), (-0.05, -0.29, 0.632), (0, -0.32, 0.664), (0, -0.265, 0.645))]], neutral,
         lambda w, n: wool(w, n) if (w.z > 0.607 and abs(w.x) < 0.095) else (lerp3(SKIN, PINK, 0.7) if abs(w.x) > 0.085 and n.y < -0.55 and (abs(w.x) - 0.135) ** 2 / 0.036 ** 2 + (w.z - 0.553 + (abs(w.x) - 0.12) * 0.42) ** 2 / 0.016 ** 2 < 1 else SKIN), 0.005, 4, 3000, fill=0.012)
    mo = mouth(hd, [(0, 0.474), (0.012, 0.466), (0.03, 0.472)], 0.0022, material('lip', srgb('#17100e')))
    pivot_to(hd, (0, -0.27, 0.5))
    plain('nose', [ellipsoid('no', (0, -0.497, 0.488), (0.022, 0.012, 0.013), seg=10, rings=8)], material('nose', PINK, 0.5))
    face(pupil, shine, 0.046, -0.425, 0.56, 0.016, mo)
    soft('tail', [ellipsoid('a', (0, 0.34, 0.42), (0.055, 0.06, 0.065))], neutral, wool, 0.006, 3, 400, pivot=(0, 0.29, 0.44))
    done('sheep', (-1.5, -1.5, 0.85), (0, -0.05, 0.37))


only = os.environ.get('ONLY', 'ox,donkey,sheep').split(',')
for fn in (ox, donkey, sheep):
    if fn.__name__ in only: fn()
