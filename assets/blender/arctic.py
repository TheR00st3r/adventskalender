"""Tiere am Nordpol: Eisbär, Walross, Pinguin und Husky – je eine eigene GLB (polarbear, walrus, penguin, husky).
Bewegliche Knoten: head (mit nose/eyes/shine, im Spiel angehängt), legFL/FR/BL/BR bzw. wingL/R und footL/R, tail."""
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


# ---------- Eisbär ----------
def polarbear():
    neutral, pupil, shine = start()
    WHITE = srgb('#f4f0e4'); SHADE = srgb('#d8d2c2'); DARK = srgb('#8d8678')
    def fur(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 19 + math.sin(w.x * 23 + w.z * 17) * 2.0)
        return lerp3(WHITE, SHADE, 0.35 * k + (0.4 if n.z < -0.5 else 0))
    soft('body', [ellipsoid('t', (0, 0.05, 0.8), (0.42, 0.72, 0.4)), ellipsoid('sh', (0, -0.32, 0.86), (0.4, 0.38, 0.39)), ellipsoid('ru', (0, 0.48, 0.83), (0.43, 0.42, 0.43)),
                  ellipsoid('n', (0, -0.66, 0.9), (0.24, 0.34, 0.24), rot=(math.radians(-22), 0, 0)), ellipsoid('tl', (0, 0.9, 0.86), (0.08, 0.1, 0.08)),
                  ellipsoid('m1', (0, -0.1, 0.84), (0.41, 0.42, 0.39)), ellipsoid('m2', (0, 0.22, 0.84), (0.42, 0.42, 0.4))], neutral, fur, 0.02, 45, 6500)
    soft('head', [ellipsoid('s', (0, -0.98, 1.0), (0.225, 0.24, 0.205)), ellipsoid('m', (0, -1.2, 0.935), (0.115, 0.19, 0.105)), ellipsoid('j', (0, -1.07, 0.9), (0.15, 0.16, 0.1)),
                  ellipsoid('e1', (0.16, -0.9, 1.19), (0.068, 0.04, 0.078)), ellipsoid('e2', (-0.16, -0.9, 1.19), (0.068, 0.04, 0.078))], neutral,
         lambda w, n: lerp3(WHITE, DARK, 0.5) if (w.z > 1.17 and n.y < -0.6) else fur(w, n), 0.009, 7, 4500, pivot=(0, -0.76, 0.95))
    plain('nose', [ellipsoid('no', (0, -1.385, 0.962), (0.058, 0.042, 0.047), seg=16, rings=10)], material('nose', srgb('#17141a'), 0.4))
    face(pupil, shine, 0.098, -1.185, 1.065, 0.026)
    for name, x, y in (('legFL', 0.27, -0.42), ('legFR', -0.27, -0.42), ('legBL', 0.28, 0.5), ('legBR', -0.28, 0.5)):
        soft(name, [ellipsoid('u', (x * 0.97, y, 0.57), (0.152, 0.19, 0.31)), ellipsoid('k', (x, y, 0.4), (0.138, 0.16, 0.2)), ellipsoid('l', (x, y - 0.01, 0.25), (0.126, 0.138, 0.25)), ellipsoid('p', (x, y - 0.07, 0.08), (0.145, 0.21, 0.085))], neutral,
             lambda w, n: DARK if (w.z < 0.05 and n.y < -0.6) else fur(w, n), 0.014, 16, 1800, pivot=(x, y, 0.74))
    done('polarbear', (-3.6, -3.2, 1.9), (0, -0.2, 0.7))


# ---------- Walross ----------
def walrus():
    neutral, pupil, shine = start()
    BROWN = srgb('#8f6652'); DEEP = srgb('#68473b'); LIGHT = srgb('#b99381')
    def skin(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 24 + math.sin(w.x * 11) * 1.5)
        return lerp3(BROWN, DEEP, 0.45 * k + (0.35 if n.z > 0.8 else 0))
    soft('body', [ellipsoid('t', (0, 0.18, 0.42), (0.52, 0.82, 0.42)), ellipsoid('ch', (0, -0.32, 0.55), (0.45, 0.42, 0.5)), ellipsoid('b', (0, 0.92, 0.26), (0.27, 0.46, 0.22)),
                  ellipsoid('t1', (0.2, 1.34, 0.09), (0.21, 0.22, 0.06), rot=(0, 0, math.radians(-32))), ellipsoid('t2', (-0.2, 1.34, 0.09), (0.21, 0.22, 0.06), rot=(0, 0, math.radians(32))),
                  ellipsoid('f1', (0.5, -0.46, 0.1), (0.29, 0.15, 0.075), rot=(0, math.radians(14), math.radians(-28))), ellipsoid('f2', (-0.5, -0.46, 0.1), (0.29, 0.15, 0.075), rot=(0, math.radians(-14), math.radians(28)))],
         neutral, skin, 0.022, 30, 6500)
    soft('head', [ellipsoid('s', (0, -0.62, 1.03), (0.28, 0.27, 0.26)), ellipsoid('n', (0, -0.52, 0.86), (0.31, 0.28, 0.26)),
                  ellipsoid('p1', (0.115, -0.85, 0.95), (0.15, 0.12, 0.115)), ellipsoid('p2', (-0.115, -0.85, 0.95), (0.15, 0.12, 0.115))], neutral,
         lambda w, n: lerp3(LIGHT, DEEP, 0.6 if math.sin(w.x * 150) * math.sin(w.z * 150) > 0.55 else 0) if (w.y < -0.84 and w.z < 1.03) else skin(w, n), 0.009, 7, 5000, pivot=(0, -0.45, 0.8))
    ivory = material('ivory', srgb('#f3ead0'), 0.5)
    # Schnurrhaar-Borsten auf den Schnauzenpolstern gehören zum Knoten 'tusks' (der im Spiel am Kopf hängt)
    bristles = [rod('w', (s * (0.035 + 0.04 * i), -0.945 - 0.01 * j, 0.89 + 0.032 * j), (s * (0.06 + 0.055 * i), -1.03 - 0.012 * i, 0.84 + 0.03 * j - 0.03 * i * 0.3), 0.0045, verts=5) for s in (-1, 1) for i in range(4) for j in range(3)]
    plain('tusks', [cone('t', (s * 0.095, -0.95, 0.7), 0.006, 0.042, 0.4, rot=(math.radians(-7), math.radians(-s * 5), 0), verts=12) for s in (-1, 1)] + bristles, ivory)
    plain('nose', [ellipsoid('no', (s * 0.045, -0.955, 1.035), (0.022, 0.012, 0.016), seg=10, rings=8) for s in (-1, 1)], material('nose', srgb('#2a1c1a'), 0.4))
    face(pupil, shine, 0.15, -0.855, 1.115, 0.028)
    done('walrus', (-3.4, -3.2, 1.6), (0, 0.1, 0.55))


# ---------- Pinguin ----------
def penguin():
    neutral, pupil, shine = start()
    BLACK = srgb('#232838'); WHITE = srgb('#f6f5ef'); YELLOW = srgb('#f2b53a'); ORANGE = srgb('#ee8a24')
    def coat(w, n):
        belly = -n.y > 0.35 and abs(w.x) < 0.155 - max(0, w.z - 0.45) * 0.35 and w.z < 0.6
        if belly: return lerp3(WHITE, YELLOW, max(0, min(1, (w.z - 0.48) * 9)))
        return BLACK
    soft('body', [ellipsoid('a', (0, 0, 0.4), (0.19, 0.17, 0.3)), ellipsoid('b', (0, 0.005, 0.28), (0.215, 0.195, 0.22)), ellipsoid('t', (0, 0.18, 0.11), (0.06, 0.09, 0.03), rot=(math.radians(-25), 0, 0))],
         neutral, coat, 0.008, 6, 3200, noise=0.03)
    soft('head', [ellipsoid('s', (0, -0.012, 0.715), (0.138, 0.135, 0.128)), ellipsoid('n', (0, 0, 0.635), (0.12, 0.115, 0.1))], neutral,
         lambda w, n: (lerp3(WHITE, YELLOW, 0.8) if (n.y < -0.55 and w.z < 0.655) else BLACK), 0.005, 5, 5200, pivot=(0, 0, 0.62), noise=0.02)
    plain('face', [ellipsoid('c', (s * 0.052, -0.112, 0.758), (0.034, 0.019, 0.031), rot=(0, 0, math.radians(s * 25)), seg=20, rings=12) for s in (-1, 1)], material('patch', WHITE, 0.9))
    beak = material('beak', ORANGE, 0.5)
    plain('beak', [cone('k', (0, -0.18, 0.71), 0.046, 0.004, 0.13, rot=(math.radians(96), 0, 0), verts=12)], beak)
    face(pupil, shine, 0.054, -0.132, 0.757, 0.016)
    for s, side in ((1, 'L'), (-1, 'R')):
        soft('wing' + side, [ellipsoid('w', (s * 0.205, 0.0, 0.39), (0.032, 0.088, 0.19), rot=(0, math.radians(-s * 13), 0))], neutral, lambda w, n: BLACK, 0.006, 4, 500, pivot=(s * 0.185, 0, 0.555), noise=0.02)
        f = plain('foot' + side, [ellipsoid('f', (s * 0.09, -0.085, 0.028), (0.068, 0.125, 0.028), seg=16, rings=10)]
                  + [ellipsoid('toe', (s * 0.09 + dx, -0.185 - abs(dx) * 0.4, 0.024), (0.02, 0.05, 0.016), seg=10, rings=6, rot=(0, 0, -dx * 4)) for dx in (-0.04, 0, 0.04)], beak)
        pivot_to(f, (s * 0.09, 0, 0.1))
    done('penguin', (-1.4, -1.9, 0.9), (0, 0, 0.4))


# ---------- Husky ----------
def husky():
    neutral, pupil, shine = start()
    DARK = srgb('#454a5a'); GREY = srgb('#8c92a2'); WHITE = srgb('#f2f0ea'); PINK = srgb('#c99090')
    def coat(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 41 + math.sin(w.x * 33 + w.z * 27) * 2.0)
        if w.z < 0.47 or n.z < -0.35 or (w.y < -0.3 and n.y < -0.5): return WHITE
        t = max(0, min(1, (w.z - 0.47) * 8))
        return lerp3(WHITE, lerp3(GREY, DARK, 0.35 + 0.5 * k), t)
    soft('body', [ellipsoid('t', (0, 0.02, 0.485), (0.165, 0.38, 0.175)), ellipsoid('ch', (0, -0.21, 0.5), (0.18, 0.2, 0.205)), ellipsoid('hi', (0, 0.27, 0.485), (0.16, 0.18, 0.172)),
                  ellipsoid('n', (0, -0.35, 0.63), (0.108, 0.13, 0.175), rot=(math.radians(35), 0, 0))], neutral, coat, 0.009, 10, 5000)
    def head_col(w, n):
        if w.z > 0.87 and n.y < -0.4: return lerp3(WHITE, PINK, 0.7)
        if w.z > 0.835: return DARK
        if w.z < 0.745 or w.y < -0.605: return WHITE
        if abs(w.x) < 0.018 and w.z < 0.82: return WHITE                                   # Blesse
        if ((abs(w.x) - 0.056) ** 2 + (w.z - 0.835) ** 2) < 0.0006 and w.y < -0.52: return WHITE   # Augenbrauen-Tupfen
        if w.y < -0.54 and abs(w.x) > 0.08 and w.z < 0.775: return WHITE
        return DARK
    soft('head', [ellipsoid('s', (0, -0.47, 0.765), (0.135, 0.128, 0.118)), ellipsoid('m', (0, -0.61, 0.722), (0.064, 0.115, 0.056)), ellipsoid('k1', (0.075, -0.48, 0.73), (0.07, 0.075, 0.06)), ellipsoid('k2', (-0.075, -0.48, 0.73), (0.07, 0.075, 0.06)),
                  cone('e1', (0.082, -0.43, 0.9), 0.058, 0.006, 0.14, rot=(math.radians(-6), math.radians(15), 0), verts=18), cone('e2', (-0.082, -0.43, 0.9), 0.058, 0.006, 0.14, rot=(math.radians(-6), math.radians(-15), 0), verts=18)],
         neutral, head_col, 0.0052, 5, 5000, pivot=(0, -0.39, 0.66), noise=0.03)
    plain('nose', [ellipsoid('no', (0, -0.724, 0.737), (0.027, 0.022, 0.021), seg=14, rings=10)], material('nose', srgb('#17141a'), 0.4))
    pupil.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb('#3f8fd0'), 1)
    face(pupil, shine, 0.056, -0.572, 0.797, 0.0165)
    soft('tail', [ellipsoid('a', (0, 0.45, 0.585), (0.062, 0.09, 0.075), rot=(math.radians(40), 0, 0)), ellipsoid('b', (0, 0.49, 0.69), (0.064, 0.07, 0.09)), ellipsoid('c', (0, 0.43, 0.775), (0.055, 0.085, 0.055)), ellipsoid('d', (0, 0.35, 0.77), (0.038, 0.06, 0.036))],
         neutral, lambda w, n: WHITE if (w.y < 0.42 and w.z > 0.7) or n.y > 0.6 and w.z < 0.62 else lerp3(GREY, DARK, 0.6), 0.007, 10, 1800, pivot=(0, 0.37, 0.54))
    for name, x, y in (('legFL', 0.105, -0.245), ('legFR', -0.105, -0.245), ('legBL', 0.108, 0.27), ('legBR', -0.108, 0.27)):
        soft(name, [ellipsoid('u', (x, y, 0.33), (0.06, 0.075, 0.13)), ellipsoid('l', (x, y - 0.006, 0.17), (0.038, 0.042, 0.13)), ellipsoid('p', (x, y - 0.03, 0.035), (0.05, 0.07, 0.036))],
             neutral, lambda w, n: WHITE if w.z < 0.3 else lerp3(WHITE, GREY, 0.8), 0.006, 6, 900, pivot=(x, y, 0.43))
    red = material('harness', srgb('#c4262e'), 0.6)
    ring = torus('harness', (0, -0.19, 0.497), 0.178, 0.022, red, rot=(math.radians(90), 0, 0))
    ring.scale = (1, 1.14, 1)   # nach der Drehung zeigt die lokale Y-Achse nach oben
    bpy.ops.object.select_all(action='DESELECT'); ring.select_set(True); bpy.context.view_layer.objects.active = ring
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    done('husky', (-1.9, -1.9, 1.05), (0, -0.05, 0.48))


for fn in (polarbear, walrus, penguin, husky):
    only = os.environ.get('ONLY')
    if not only or fn.__name__ in only.split(','): fn()
