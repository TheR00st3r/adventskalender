"""Tiere an der lebenden Krippe: Ochse, Esel und Schaf (je eine GLB: ox, donkey, sheep).
Bewegliche Knoten: head (mit nose/eyes/shine/horns, im Spiel angehängt) und tail; die Beine stehen fest."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *


def start():
    reset()
    return material('fur', (1, 1, 1)), material('pupil', srgb('#101018'), 0.3), material('shine', srgb('#ffffff'), 0.2)


def soft(name, parts, mat, fn, voxel, smooth, faces, pivot=None, noise=0.05):
    o = join(parts, name)
    blend_smooth(o, voxel=voxel, smooth_iters=smooth, target_faces=faces)
    o.data.materials.append(mat)
    paint_world(o, fn, noise=noise)
    if pivot: pivot_to(o, pivot)
    return o


def plain(name, parts, mat):
    o = join(parts, name) if len(parts) > 1 else parts[0]
    o.name = name; o.data.materials.clear(); o.data.materials.append(mat)
    return o


def face(pupil, shine, x, y, z, r):
    plain('eyes', [ellipsoid('e', (s * x, y, z), (r, r * 0.75, r * 1.1), seg=14, rings=10) for s in (-1, 1)], pupil)
    plain('shine', [ellipsoid('s', (s * x + r * 0.35, y - r * 0.7, z + r * 0.4), (r * 0.32, r * 0.22, r * 0.36), seg=10, rings=8) for s in (-1, 1)], shine)


def done(name, cam, target):
    export(name)
    if os.environ.get('PREVIEW'): preview(name, cam=cam, target=target, views=2)


def legs(neutral, name, pts, fn, top, r):
    for i, (x, y) in enumerate(pts):
        soft(name + str(i), [ellipsoid('u', (x, y, top * 0.78), (r * 1.35, r * 1.5, top * 0.3)), ellipsoid('l', (x, y, top * 0.42), (r, r * 1.05, top * 0.36)),
                             ellipsoid('p', (x, y - r * 0.3, r * 0.75), (r * 1.18, r * 1.45, r * 0.8))], neutral, fn, 0.012, 7, 800)


# ---------- Ochse ----------
def ox():
    neutral, pupil, shine = start()
    BROWN = srgb('#9a6a45'); DEEP = srgb('#6f4830'); CREAM = srgb('#e2cdb0'); HOOF = srgb('#33261e')
    def fur(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 21 + math.sin(w.x * 17 + w.z * 13) * 2.0)
        return lerp3(BROWN, DEEP, 0.4 * k + (0.35 if n.z > 0.8 else 0))
    soft('body', [ellipsoid('t', (0, 0.05, 0.72), (0.36, 0.62, 0.36)), ellipsoid('sh', (0, -0.28, 0.8), (0.34, 0.34, 0.36)), ellipsoid('ru', (0, 0.42, 0.76), (0.34, 0.34, 0.35)),
                  ellipsoid('n', (0, -0.55, 0.84), (0.2, 0.28, 0.23), rot=(math.radians(-18), 0, 0))], neutral, fur, 0.018, 24, 5200)
    legs(neutral, 'leg', [(0.2, -0.34), (-0.2, -0.34), (0.21, 0.42), (-0.21, 0.42)], lambda w, n: HOOF if w.z < 0.09 else fur(w, n), 0.55, 0.075)
    soft('head', [ellipsoid('s', (0, -0.82, 0.96), (0.2, 0.2, 0.2)), ellipsoid('m', (0, -0.99, 0.86), (0.15, 0.15, 0.12)),
                  ellipsoid('e1', (0.23, -0.77, 1.02), (0.11, 0.035, 0.055), rot=(0, math.radians(18), 0)), ellipsoid('e2', (-0.23, -0.77, 1.02), (0.11, 0.035, 0.055), rot=(0, math.radians(-18), 0))], neutral,
         lambda w, n: CREAM if w.y < -0.96 and w.z < 0.97 else (lerp3(BROWN, CREAM, 0.7) if abs(w.x) < 0.045 and w.z > 1.0 else fur(w, n)), 0.009, 7, 4000, pivot=(0, -0.66, 0.9))
    horn = material('ivory', srgb('#efe3c4'), 0.5)
    plain('nose', [ellipsoid('no', (s * 0.062, -1.128, 0.882), (0.025, 0.014, 0.02), seg=10, rings=8) for s in (-1, 1)], material('nose', srgb('#2e1d16'), 0.5))
    plain('horns', [cone('h', (s * 0.2, -0.8, 1.19), 0.042, 0.004, 0.2, rot=(0, math.radians(s * 48), 0), verts=12) for s in (-1, 1)], horn)
    face(pupil, shine, 0.108, -0.99, 1.02, 0.026)
    soft('tail', [ellipsoid('a', (0, 0.76, 0.66), (0.03, 0.04, 0.24), rot=(math.radians(14), 0, 0)), ellipsoid('b', (0, 0.83, 0.42), (0.06, 0.06, 0.09))], neutral,
         lambda w, n: DEEP if w.z < 0.5 else BROWN, 0.01, 6, 700, pivot=(0, 0.72, 0.9))
    done('ox', (-2.9, -2.8, 1.5), (0, -0.2, 0.65))


# ---------- Esel ----------
def donkey():
    neutral, pupil, shine = start()
    GREY = srgb('#8d8a90'); DEEP = srgb('#5e5b63'); CREAM = srgb('#ddd5ca'); HOOF = srgb('#2c2526'); PINK = srgb('#c79a98')
    def fur(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 27 + math.sin(w.x * 19 + w.z * 23) * 2.0)
        c = lerp3(GREY, DEEP, 0.28 * k)
        return lerp3(c, CREAM, 0.8) if (n.z < -0.55 and w.z > 0.45) else c
    soft('body', [ellipsoid('t', (0, 0.04, 0.68), (0.23, 0.46, 0.25)), ellipsoid('sh', (0, -0.24, 0.72), (0.22, 0.23, 0.25)), ellipsoid('ru', (0, 0.32, 0.71), (0.23, 0.24, 0.25)),
                  ellipsoid('n', (0, -0.45, 0.92), (0.11, 0.15, 0.27), rot=(math.radians(38), 0, 0))], neutral, fur, 0.014, 18, 4600)
    legs(neutral, 'leg', [(0.13, -0.27), (-0.13, -0.27), (0.14, 0.31), (-0.14, 0.31)], lambda w, n: HOOF if w.z < 0.075 else (CREAM if w.z < 0.14 else fur(w, n)), 0.56, 0.048)
    soft('head', [ellipsoid('s', (0, -0.62, 1.15), (0.125, 0.14, 0.13)), ellipsoid('m', (0, -0.79, 1.06), (0.088, 0.16, 0.085), rot=(math.radians(24), 0, 0)),
                  ellipsoid('e1', (0.085, -0.55, 1.4), (0.045, 0.028, 0.17), rot=(math.radians(-10), math.radians(15), 0)), ellipsoid('e2', (-0.085, -0.55, 1.4), (0.045, 0.028, 0.17), rot=(math.radians(-10), math.radians(-15), 0))], neutral,
         lambda w, n: CREAM if w.y < -0.82 else (PINK if (w.z > 1.3 and n.y < -0.55) else (DEEP if w.z > 1.5 else fur(w, n))), 0.007, 6, 4000, pivot=(0, -0.55, 1.08))
    dark = material('nose', srgb('#2a2226'), 0.5)
    plain('nose', [ellipsoid('no', (s * 0.038, -0.93, 1.03), (0.017, 0.012, 0.015), seg=10, rings=8) for s in (-1, 1)] +
          [ellipsoid('ma', (0, -0.47 - i * 0.035, 1.28 - i * 0.075), (0.022, 0.036, 0.055), rot=(math.radians(38), 0, 0), seg=10, rings=8) for i in range(-1, 4) if i != -1], dark)
    face(pupil, shine, 0.078, -0.725, 1.185, 0.022)
    soft('tail', [ellipsoid('a', (0, 0.58, 0.62), (0.022, 0.03, 0.2), rot=(math.radians(18), 0, 0)), ellipsoid('b', (0, 0.66, 0.42), (0.045, 0.045, 0.085))], neutral,
         lambda w, n: DEEP if w.z < 0.5 else GREY, 0.008, 5, 700, pivot=(0, 0.54, 0.8))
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
    soft('body', puffs, neutral, wool, 0.009, 4, 6000, noise=0.04)
    legs(neutral, 'leg', [(0.1, -0.15), (-0.1, -0.15), (0.1, 0.19), (-0.1, 0.19)], lambda w, n: SKIN, 0.32, 0.032)
    soft('head', [ellipsoid('s', (0, -0.34, 0.54), (0.087, 0.095, 0.095)), ellipsoid('m', (0, -0.43, 0.505), (0.056, 0.075, 0.056), rot=(math.radians(28), 0, 0)),
                  ellipsoid('e1', (0.12, -0.31, 0.555), (0.07, 0.025, 0.033), rot=(0, math.radians(24), 0)), ellipsoid('e2', (-0.12, -0.31, 0.555), (0.07, 0.025, 0.033), rot=(0, math.radians(-24), 0)),
                  ellipsoid('c', (0, -0.31, 0.635), (0.07, 0.065, 0.045))], neutral,
         lambda w, n: wool(w, n) if (w.z > 0.605 and abs(w.x) < 0.085) else SKIN, 0.005, 5, 3000, pivot=(0, -0.27, 0.5))
    plain('nose', [ellipsoid('no', (0, -0.497, 0.488), (0.022, 0.012, 0.013), seg=10, rings=8)], material('nose', PINK, 0.5))
    face(pupil, shine, 0.046, -0.425, 0.56, 0.016)
    soft('tail', [ellipsoid('a', (0, 0.34, 0.42), (0.055, 0.06, 0.065))], neutral, wool, 0.006, 3, 400, pivot=(0, 0.29, 0.44))
    done('sheep', (-1.5, -1.5, 0.85), (0, -0.05, 0.37))


only = os.environ.get('ONLY', 'ox,donkey,sheep').split(',')
for fn in (ox, donkey, sheep):
    if fn.__name__ in only: fn()
