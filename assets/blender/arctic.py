"""Tiere am Nordpol: Eisbär, Walross, Pinguin und Husky – je eine eigene GLB (polarbear, walrus, penguin, husky).
Bewegliche Knoten: head (mit nose/eyes/shine, im Spiel angehängt), legFL/FR/BL/BR bzw. wingL/R und footL/R, tail."""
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


# ---------- Eisbär ----------
def polarbear():
    neutral, pupil, shine = start()
    WHITE = srgb('#f4f0e4'); SHADE = srgb('#d8d2c2'); DARK = srgb('#8d8678')
    def fur(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 19 + math.sin(w.x * 23 + w.z * 17) * 2.0)
        return lerp3(WHITE, SHADE, 0.35 * k + (0.4 if n.z < -0.5 else 0))
    soft('body', [limb('t', [(0, -0.6, 0.9, 0.2, 0.12, 0.22), (0, -0.36, 0.88, 0.345, 0.2, 0.36), (0, -0.05, 0.83, 0.375, 0.2, 0.385), (0, 0.3, 0.84, 0.39, 0.2, 0.4), (0, 0.6, 0.83, 0.36, 0.2, 0.38), (0, 0.82, 0.8, 0.2, 0.1, 0.22)], n=20),
                  limb('n', [(0, -0.45, 0.93, 0.29), (0, -0.7, 0.96, 0.225), (0, -0.88, 0.98, 0.195)], n=8), ellipsoid('tl', (0, 0.9, 0.9), (0.075, 0.08, 0.075))]
         + [ellipsoid('sh', (s * 0.24, -0.4, 0.74), (0.15, 0.24, 0.3)) for s in (-1, 1)] + [ellipsoid('ha', (s * 0.24, 0.48, 0.74), (0.17, 0.28, 0.32)) for s in (-1, 1)], neutral, fur, 0.018, 6, 5200, fill=0.13)
    ears = [(s * 0.155, -0.9, 1.185) for s in (-1, 1)]
    def head_col(w, n):
        if n.y < -0.35 and any(math.hypot(w.x - e[0], (w.z - e[2] - 0.008) * 0.9) < 0.04 for e in ears): return lerp3(WHITE, DARK, 0.85)
        return fur(w, n)
    hd = soft('head', [ellipsoid('s', (0, -0.98, 1.0), (0.215, 0.23, 0.195)), limb('m', [(0, -1.08, 0.965, 0.155, 0.12, 0.135), (0, -1.22, 0.935, 0.112, 0.1, 0.1), (0, -1.32, 0.925, 0.085, 0.07, 0.08)], n=10)]
              + [ellipsoid('k', (s * 0.11, -0.98, 0.94), (0.12, 0.15, 0.12)) for s in (-1, 1)] + [ellipsoid('e', e, (0.066, 0.036, 0.07)) for e in ears], neutral,
              head_col, 0.009, 4, 4200, fill=0.04)
    eye = on_skin(hd, 0.092, 1.055, -0.006)
    mo = mouth(hd, [(0, 0.912), (0.022, 0.893), (0.05, 0.89), (0.074, 0.905)], 0.0055, pupil)
    pivot_to(hd, (0, -0.76, 0.95))
    plain('nose', [ellipsoid('no', (0, -1.392, 0.955), (0.052, 0.034, 0.038), seg=16, rings=10)], material('nose', srgb('#17141a'), 0.4))
    face(pupil, shine, *eye, 0.026, mo)
    for name, x, y in (('legFL', 0.25, -0.42), ('legFR', -0.25, -0.42), ('legBL', 0.26, 0.5), ('legBR', -0.26, 0.5)):
        ks = [(x * 0.96, y, 0.72, 0.13, 0.19, 0.16), (x, y, 0.45, 0.135, 0.15, 0.15), (x, y, 0.24, 0.12, 0.13, 0.12), (x, y - 0.05, 0.085, 0.138, 0.18, 0.082)] if y < 0 else \
             [(x * 0.96, y, 0.72, 0.14, 0.24, 0.18), (x, y - 0.05, 0.47, 0.14, 0.18, 0.16), (x, y + 0.045, 0.26, 0.115, 0.125, 0.12), (x, y - 0.02, 0.085, 0.135, 0.19, 0.08)]
        toes = [(x + d, ks[-1][1] - 0.165 + abs(d) * 0.35, 0.055) for d in (-0.093, -0.032, 0.032, 0.093)]
        soft(name, [limb('l', ks, n=14, seg=18)] + [ellipsoid('t', t, (0.037, 0.052, 0.048), seg=14, rings=10) for t in toes]
             + [cone('c', (t[0], t[1] - 0.058, 0.032), 0.012, 0.002, 0.05, rot=(math.radians(100), 0, 0), verts=8) for t in toes], neutral,
             lambda w, n, ty=toes[1][1]: srgb('#3a3733') if (w.y < ty - 0.05 and w.z < 0.05) else DARK if w.z < 0.03 else fur(w, n), 0.0115, 2, 1500, pivot=(x, y, 0.74), fill=0.018)
    done('polarbear', (-3.6, -3.2, 1.9), (0, -0.2, 0.7))


# ---------- Walross ----------
def walrus():
    neutral, pupil, shine = start()
    BROWN = srgb('#8f6652'); DEEP = srgb('#68473b'); LIGHT = srgb('#b99381')
    def skin(w, n):
        k = 0.5 + 0.5 * math.sin(w.y * 24 + math.sin(w.x * 11) * 1.5)
        return lerp3(BROWN, DEEP, 0.45 * k + (0.35 if n.z > 0.8 else 0))
    # Rumpf als durchgehende Tropfenform, dazu Nackenspeck; Flossen mit angedeuteten Fingern
    flip = []
    for s in (-1, 1):
        for d, l in ((-0.09, 0.9), (0.0, 1.0), (0.09, 0.93)):
            flip.append(limb('ff', [(s * 0.34, -0.42, 0.2, 0.11, 0.1, 0.08), (s * 0.55, -0.47 + d * 0.5, 0.1, 0.085, 0.085, 0.05), (s * (0.36 + 0.42 * l), -0.56 + d * 1.5, 0.05, 0.045, 0.055, 0.028)], n=9, seg=14, rings=8))
            flip.append(limb('bf', [(s * 0.08, 1.16, 0.15, 0.09, 0.08, 0.07), (s * (0.2 + d * 0.6), 1.34, 0.08, 0.07, 0.07, 0.04), (s * (0.27 + d * 1.5), 1.34 + 0.17 * l, 0.045, 0.045, 0.05, 0.024)], n=9, seg=14, rings=8))
    soft('body', [limb('t', [(0, -0.44, 0.74, 0.29, 0.2, 0.3), (0, -0.3, 0.57, 0.43, 0.28, 0.5), (0, 0.05, 0.44, 0.51, 0.25, 0.44), (0, 0.45, 0.38, 0.47, 0.25, 0.37), (0, 0.85, 0.27, 0.31, 0.2, 0.25), (0, 1.18, 0.16, 0.13, 0.1, 0.12)], n=22)] + flip,
         neutral, skin, 0.02, 4, 6000, fill=0.09)
    def pad(w, n):   # Schnauzenpolster heller, Reihen dunkler Haarwurzeln
        if (abs(w.x) - 0.105) ** 2 / 0.137 ** 2 + (w.z - 0.945) ** 2 / 0.108 ** 2 > 1 or w.y > -0.82: return skin(w, n)
        u, v = abs(w.x) / 0.042, (w.z - 0.86) / 0.036; u += 0.5 * (int(math.floor(v)) % 2)
        return lerp3(LIGHT, DEEP, 0.75) if math.hypot((u % 1) - 0.5, (v % 1) - 0.5) < 0.2 else LIGHT
    hd = soft('head', [ellipsoid('s', (0, -0.62, 1.03), (0.265, 0.26, 0.25)), ellipsoid('n', (0, -0.52, 0.86), (0.31, 0.28, 0.27))]
              + [ellipsoid('p', (s * 0.105, -0.85, 0.945), (0.14, 0.12, 0.118)) for s in (-1, 1)], neutral, pad, 0.009, 4, 5200, pivot=(0, -0.45, 0.8), fill=0.03)
    ivory = material('ivory', srgb('#f3ead0'), 0.5)
    # Schnurrhaar-Borsten auf den Schnauzenpolstern gehören zum Knoten 'tusks' (der im Spiel am Kopf hängt)
    bristles = [rod('w', (s * (0.035 + 0.04 * i), -0.945 - 0.01 * j, 0.89 + 0.032 * j), (s * (0.06 + 0.055 * i), -1.03 - 0.012 * i, 0.84 + 0.03 * j - 0.03 * i * 0.3), 0.0045, verts=5) for s in (-1, 1) for i in range(4) for j in range(3)]
    plain('tusks', [cone('t', (s * 0.095, -0.95, 0.7), 0.006, 0.042, 0.4, rot=(math.radians(-7), math.radians(-s * 5), 0), verts=12) for s in (-1, 1)] + bristles, ivory)
    plain('nose', [ellipsoid('no', (s * 0.045, -0.955, 1.035), (0.022, 0.012, 0.016), seg=10, rings=8) for s in (-1, 1)], material('nose', srgb('#2a1c1a'), 0.4))
    face(pupil, shine, *on_skin(hd, 0.145, 1.11, -0.006), 0.03)
    done('walrus', (-3.4, -3.2, 1.6), (0, 0.1, 0.55))


# ---------- Pinguin ----------
def penguin():
    neutral, pupil, shine = start()
    BLACK = srgb('#232838'); WHITE = srgb('#f6f5ef'); YELLOW = srgb('#f2b53a'); ORANGE = srgb('#ee8a24')
    def coat(w, n):   # Bauch: weiße Eiform, oben gelb auslaufend
        a = abs(math.atan2(w.x, -w.y))
        if w.y < 0.02 and a < 1.02 * math.sqrt(max(0, 1 - ((w.z - 0.29) / 0.33) ** 2)) and 0.02 < w.z: return lerp3(WHITE, YELLOW, max(0, min(1, (w.z - 0.45) * 8)))
        return BLACK
    soft('body', [limb('b', [(0, 0.01, 0.1, 0.13, 0.12, 0.08), (0, 0.005, 0.24, 0.212, 0.19, 0.12), (0, 0, 0.38, 0.198, 0.176, 0.12), (0, 0, 0.52, 0.152, 0.136, 0.1), (0, 0, 0.63, 0.11, 0.105, 0.07)]), ellipsoid('t', (0, 0.18, 0.1), (0.055, 0.09, 0.022), rot=(math.radians(-25), 0, 0))]
         + [ellipsoid('l', (s * 0.085, -0.03, 0.075), (0.062, 0.07, 0.07)) for s in (-1, 1)], neutral, coat, 0.0075, 4, 3200, noise=0.02, fill=0.03)
    def cap(w, n):   # gelbe Ohrflecken wie beim Kaiserpinguin
        return YELLOW if math.hypot(w.y + 0.035, (w.z - 0.685) * 0.62) < 0.033 and abs(w.x) > 0.06 else BLACK
    soft('head', [ellipsoid('s', (0, -0.012, 0.715), (0.134, 0.132, 0.122)), ellipsoid('n', (0, 0, 0.635), (0.113, 0.108, 0.09))], neutral, cap, 0.005, 4, 3600, pivot=(0, 0, 0.62), noise=0.02, fill=0.03)
    plain('face', [ellipsoid('c', (s * 0.052, -0.112, 0.758), (0.034, 0.019, 0.031), rot=(0, 0, math.radians(s * 25)), seg=20, rings=12) for s in (-1, 1)], material('patch', WHITE, 0.9))
    beak = material('beak', ORANGE, 0.5)
    bk = join([limb('ob', [(0, -0.1, 0.722, 0.046, 0.03, 0.03), (0, -0.17, 0.715, 0.03, 0.03, 0.02), (0, -0.232, 0.698, 0.008, 0.012, 0.008)], n=10, seg=14, rings=8)], 'beak')
    lower = join([limb('ub', [(0, -0.1, 0.694, 0.038, 0.03, 0.018), (0, -0.16, 0.69, 0.023, 0.025, 0.012), (0, -0.2, 0.688, 0.006, 0.01, 0.005)], n=8, seg=14, rings=8)], 'ub')
    blend_smooth(bk, voxel=0.003, smooth_iters=3, target_faces=700); blend_smooth(lower, voxel=0.003, smooth_iters=2, target_faces=400)
    plain('beak', [bk, lower], beak)
    face(pupil, shine, 0.053, -0.13, 0.758, 0.0165)
    for s, side in ((1, 'L'), (-1, 'R')):
        soft('wing' + side, [limb('w', [(s * 0.165, 0, 0.555, 0.03, 0.05, 0.03), (s * 0.205, 0.0, 0.45, 0.026, 0.078, 0.05), (s * 0.235, 0.015, 0.32, 0.02, 0.07, 0.05), (s * 0.252, 0.04, 0.215, 0.012, 0.035, 0.03)], n=12, seg=16, rings=10)],
             neutral, lambda w, n, s=s: lerp3(BLACK, WHITE, 0.85) if n.x * s < -0.5 and w.z < 0.47 and abs(w.y - 0.01) < 0.045 else BLACK, 0.006, 3, 700, pivot=(s * 0.185, 0, 0.555), noise=0.02)
        f = join([ellipsoid('f', (s * 0.09, -0.06, 0.03), (0.052, 0.085, 0.03), seg=16, rings=10), limb('a', [(s * 0.088, -0.03, 0.11, 0.032), (s * 0.09, -0.04, 0.04, 0.036)], n=5, seg=14, rings=8)]
                 + [limb('toe', [(s * 0.09 + dx * 0.4, -0.09, 0.026, 0.03, 0.03, 0.022), (s * 0.09 + dx, -0.2 + abs(dx) * 0.5, 0.017, 0.02, 0.028, 0.015)], n=5, seg=12, rings=8) for dx in (-0.052, 0, 0.052)], 'foot' + side)
        blend_smooth(f, voxel=0.0045, smooth_iters=2, target_faces=600, fill=0.01); plain('foot' + side, [f], beak)
        pivot_to(f, (s * 0.09, 0, 0.1))
    done('penguin', (-1.4, -1.9, 0.9), (0, 0, 0.4))


# ---------- Husky ----------
def husky():
    neutral, pupil, shine = start()
    DARK = srgb('#454a5a'); GREY = srgb('#8c92a2'); WHITE = srgb('#f2f0ea'); PINK = srgb('#c99090')
    def coat(w, n):   # Decke dunkel, Bauch und Brust weiß; der Rand folgt der Flanke in weichen Zacken
        k = 0.5 + 0.5 * math.sin(w.y * 41 + math.sin(w.x * 33 + w.z * 27) * 2.0)
        edge = 0.455 + 0.012 * math.sin(w.y * 34) + 0.007 * math.sin(w.y * 71 + 1) + 0.6 * max(0, -w.y - 0.2)
        if w.z < edge or (w.y < -0.3 and n.y < -0.45): return WHITE
        return lerp3(GREY, DARK, min(1, 0.25 + 0.3 * k + max(0, w.z - edge) * 4))
    soft('body', [limb('t', [(0, -0.33, 0.52, 0.09, 0.08, 0.12), (0, -0.22, 0.5, 0.155, 0.1, 0.19), (0, -0.02, 0.5, 0.145, 0.1, 0.165), (0, 0.15, 0.51, 0.13, 0.1, 0.145), (0, 0.28, 0.5, 0.14, 0.1, 0.155), (0, 0.38, 0.51, 0.065, 0.06, 0.08)]),
                  limb('n', [(0, -0.24, 0.58, 0.135), (0, -0.35, 0.67, 0.115), (0, -0.43, 0.74, 0.1)], n=8), ellipsoid('br', (0, -0.345, 0.5), (0.085, 0.06, 0.12))]
         + [ellipsoid('sh', (s * 0.09, -0.235, 0.44), (0.06, 0.085, 0.13)) for s in (-1, 1)] + [ellipsoid('ha', (s * 0.09, 0.265, 0.45), (0.06, 0.12, 0.14)) for s in (-1, 1)], neutral, coat, 0.008, 5, 4600, fill=0.055)
    EARS = [((s * 0.078, -0.43, 0.85), (s * 0.102, -0.43, 0.985), 0.055) for s in (-1, 1)]
    def head_col(w, n):   # Maske: dunkle Kappe mit Spitze zwischen den Augen, weiße Brauen, Wangen und Schnauze
        if n.y < -0.25 and any(in_ear(w, *e) for e in EARS): return lerp3(WHITE, PINK, 0.7)
        q = abs(w.x)
        if w.z > 0.85: return DARK
        if w.z < 0.75 or w.y < -0.6: return WHITE
        if w.y < -0.5 and (q - 0.056) ** 2 / 0.040 ** 2 + (w.z - 0.79) ** 2 / 0.05 ** 2 < 1: return WHITE
        return DARK
    hd = soft('head', [ellipsoid('s', (0, -0.47, 0.775), (0.125, 0.12, 0.108)), limb('m', [(0, -0.54, 0.75, 0.076, 0.06, 0.062), (0, -0.63, 0.73, 0.054, 0.05, 0.046), (0, -0.69, 0.726, 0.038, 0.032, 0.036)], n=10)]
              + [ellipsoid('k', (s * 0.076, -0.465, 0.738), (0.066, 0.07, 0.06)) for s in (-1, 1)] + [ear('e', *e) for e in EARS], neutral, head_col, 0.005, 4, 4600, noise=0.03, fill=0.022)
    eye = on_skin(hd, 0.053, 0.797, -0.004)
    mo = mouth(hd, [(0, 0.712), (0.01, 0.704), (0.026, 0.703), (0.042, 0.71)], 0.003, pupil)
    pivot_to(hd, (0, -0.39, 0.66))
    plain('nose', [ellipsoid('no', (0, -0.722, 0.738), (0.026, 0.02, 0.02), seg=14, rings=10)], material('nose', srgb('#17141a'), 0.4))
    face(pupil, shine, *eye, 0.0175, mo)
    iris = plain('iris', [ellipsoid('i', (s * eye[0], eye[1] - 0.007, eye[2]), (0.0135, 0.0095, 0.0145), seg=14, rings=10) for s in (-1, 1)], material('eye', srgb('#4aa3e0'), 0.3))   # hellblaue Iris mit dunklem Rand und Pupille
    core = plain('core', [ellipsoid('c', (s * eye[0], eye[1] - 0.0145, eye[2]), (0.0068, 0.0045, 0.0078), seg=10, rings=8) for s in (-1, 1)], pupil)
    join([bpy.data.objects['eyes'], iris, core], 'eyes'); bpy.data.objects['shine'].location.y -= 0.006
    soft('tail', [limb('t', [(0, 0.36, 0.55, 0.05), (0, 0.45, 0.6, 0.062), (0, 0.5, 0.69, 0.07), (0, 0.46, 0.785, 0.066), (0, 0.375, 0.815, 0.05), (0, 0.31, 0.785, 0.022)], n=20)],
         neutral, lambda w, n: WHITE if (w.y < 0.4 and w.z > 0.7) or (n.z < -0.3 and w.y < 0.47 and w.z > 0.66) else lerp3(GREY, DARK, 0.6), 0.007, 3, 1700, pivot=(0, 0.37, 0.54), fill=0.015)
    for name, x, y in (('legFL', 0.095, -0.245), ('legFR', -0.095, -0.245), ('legBL', 0.098, 0.265), ('legBR', -0.098, 0.265)):
        ks = [(x, y, 0.42, 0.05, 0.068, 0.06), (x, y, 0.28, 0.042, 0.05, 0.045), (x, y, 0.14, 0.033), (x, y - 0.016, 0.045, 0.042, 0.052, 0.038)] if y < 0 else \
             [(x, y + 0.01, 0.42, 0.052, 0.088, 0.065), (x, y - 0.03, 0.3, 0.044, 0.058, 0.05), (x, y + 0.045, 0.18, 0.03, 0.035, 0.035), (x, y + 0.025, 0.08, 0.032), (x, y - 0.01, 0.04, 0.041, 0.052, 0.035)]
        soft(name, [limb('l', ks, n=14, seg=16, rings=10)] + [ellipsoid('t', (x + d, y - 0.062 + abs(d) * 0.4, 0.025), (0.0165, 0.027, 0.0225), seg=12, rings=8) for d in (-0.027, 0, 0.027)],
             neutral, lambda w, n: WHITE if w.z < 0.3 + 0.01 * math.sin(w.y * 80) else lerp3(GREY, DARK, 0.2), 0.0052, 2, 1000, pivot=(x, y, 0.43), fill=0.01)
    red = material('harness', srgb('#c4262e'), 0.6)
    ring = torus('harness', (0, -0.19, 0.497), 0.178, 0.022, red, rot=(math.radians(90), 0, 0))
    ring.scale = (1, 1.14, 1)   # nach der Drehung zeigt die lokale Y-Achse nach oben
    bpy.ops.object.select_all(action='DESELECT'); ring.select_set(True); bpy.context.view_layer.objects.active = ring
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    done('husky', (-1.9, -1.9, 1.05), (0, -0.05, 0.48))


for fn in (polarbear, walrus, penguin, husky):
    only = os.environ.get('ONLY')
    if not only or fn.__name__ in only.split(','): fn()
