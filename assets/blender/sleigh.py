"""Schlitten des Weihnachtsmanns: geschwungener Korb, goldene Kufen mit Schnecke, Weihnachtsmann mit Mütze/Bart, Geschenkesack. Schaut nach -Y."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1))
pupil_m = material('pupil', srgb('#0a0a10'), 0.3)
RED = srgb('#c4262e'); DRED = srgb('#8e1a22'); GOLD = srgb('#e8b13a'); SKIN = srgb('#f1c3a0'); WHITE = srgb('#f6f4ee'); SACK = srgb('#b08a5a'); BLACK = srgb('#23232b'); WOOD = srgb('#6a4326')

def lump(name, parts, faces, fn, voxel=0.015, fill=0.03, noise=0.04, smooth=4):
    """Ein zusammenhängendes Teil: weich verschmolzen, eigene Farbe (Kanten zu den Nachbarteilen bleiben dadurch sauber)."""
    o = join(parts, name); blend_smooth(o, voxel=voxel, smooth_iters=smooth, target_faces=faces, fill=fill); o.data.materials.append(neutral)
    paint_world(o, fn if callable(fn) else (lambda w, n: fn), noise=noise); return o

def basket_col(w, n):   # Rot, unten dunkler
    return lerp3(RED, DRED, max(0, min(1, (0.56 - w.z) * 6)))
pieces = [lump('korb', [limb('base', [(0, 0.85, 0.72, 0.26, 0.09, 0.2), (0, 0.7, 0.6, 0.4, 0.14, 0.22), (0, 0.25, 0.53, 0.45, 0.2, 0.19), (0, -0.35, 0.54, 0.43, 0.2, 0.19), (0, -0.78, 0.68, 0.33, 0.12, 0.2), (0, -0.98, 0.88, 0.2, 0.07, 0.12)], n=20, seg=28),
                         limb('back', [(0, 0.76, 0.75, 0.42, 0.1, 0.14), (0, 0.82, 1.0, 0.41, 0.075, 0.14), (0, 0.87, 1.16, 0.3, 0.06, 0.09)], n=8, seg=24)]
          + [limb('side', [(s * 0.32, 0.78, 0.92, 0.07, 0.1, 0.12), (s * 0.41, 0.35, 0.74, 0.055, 0.14, 0.11), (s * 0.42, -0.2, 0.7, 0.055, 0.14, 0.12), (s * 0.35, -0.7, 0.76, 0.06, 0.12, 0.1)], n=14) for s in (-1, 1)], 3600, basket_col, fill=0.07)]
lines = []   # goldene Zierlinie, auf die Bordwand projiziert
for s in (-1, 1):
    q = [ray_snap(pieces[0], (s * 2, y / 20, 0.6 + 0.12 * (y / 20) ** 2), (-s, 0, 0), 0.002) for y in range(-13, 15, 3)]
    lines.append(tube('zier', [p for p in q if p], 0.012, taper=False, res=3))
runners = lines
for s in (-1, 1):
    runners.append(tube('run', [(s * 0.4, 0.98, 0.15), (s * 0.4, 0.3, 0.115), (s * 0.4, -0.6, 0.115), (s * 0.4, -1.02, 0.14), (s * 0.4, -1.24, 0.28), (s * 0.4, -1.2, 0.46), (s * 0.4, -1.07, 0.45), (s * 0.4, -1.08, 0.36)], 0.036, taper=False, res=6))
    for y in (-0.45, 0.4):   # geschwungene Stützen
        runners += [tube('post', [(s * 0.4, y - 0.13, 0.12), (s * 0.41, y - 0.05, 0.24), (s * 0.34, y, 0.44)], 0.026, taper=False, res=6), tube('post', [(s * 0.4, y + 0.13, 0.12), (s * 0.41, y + 0.05, 0.24), (s * 0.34, y, 0.44)], 0.026, taper=False, res=6)]
rn = join(runners, 'kufen'); rn.data.materials.append(neutral); paint_world(rn, lambda w, n: GOLD, noise=0.02); pieces.append(rn)
# Weihnachtsmann: Mantel mit Armen, Kopf, Bart, Mütze; Sack mit Falten
pieces.append(lump('mantel', [limb('c', [(0, 0.05, 0.72, 0.29, 0.26, 0.12), (0, 0.04, 0.9, 0.295, 0.26, 0.14), (0, 0.05, 1.08, 0.24, 0.2, 0.12), (0, 0.04, 1.22, 0.16, 0.14, 0.07)], n=10, seg=26)]
              + [limb('arm', [(s * 0.2, 0.03, 1.12, 0.1), (s * 0.31, -0.06, 0.99, 0.088), (s * 0.28, -0.22, 0.95, 0.075)], n=9) for s in (-1, 1)], 2200, RED, voxel=0.012, fill=0.03))
pieces.append(lump('kopf', [ellipsoid('k', (0, 0.0, 1.4), (0.165, 0.158, 0.165))] + [ellipsoid('ohr', (s * 0.165, 0.01, 1.39), (0.03, 0.025, 0.042)) for s in (-1, 1)], 700, lambda w, n: lerp3(SKIN, RED, 0.35 * max(0, min(1, 1.3 - math.hypot(abs(w.x) - 0.09, w.z - 1.37) / 0.035))) if w.y < -0.08 else SKIN, voxel=0.009, fill=0.01))
pieces.append(lump('bart', [ellipsoid('b', (0, -0.09, 1.27), (0.13, 0.085, 0.1)), limb('b2', [(0, -0.13, 1.24, 0.11, 0.07, 0.07), (0, -0.17, 1.13, 0.085, 0.055, 0.06), (0, -0.2, 1.03, 0.035, 0.03, 0.03)], n=8)]
              + [limb('kb', [(s * 0.155, -0.02, 1.42, 0.028, 0.045, 0.04), (s * 0.14, -0.06, 1.33, 0.045, 0.05, 0.05), (s * 0.09, -0.1, 1.25, 0.05)], n=6) for s in (-1, 1)]
              + [limb('lo', [(x, -0.15, 1.22, 0.032), (x * 0.9, -0.215, 1.13, 0.03), (x * 0.6, -0.235, 1.04, 0.012)], n=7, seg=12, rings=8) for x in (-0.07, 0, 0.07)] + [ellipsoid('ha', (0, 0.085, 1.37), (0.165, 0.1, 0.13))], 1300, lambda w, n: lerp3(WHITE, srgb('#d3dae6'), 0.45 * (0.5 + 0.5 * math.sin(w.x * 95))), voxel=0.009, fill=0.012))
pieces.append(lump('muetze', [limb('m', [(0, 0.01, 1.53, 0.178, 0.17, 0.05), (0, 0.03, 1.64, 0.138, 0.135, 0.06), (0, 0.08, 1.74, 0.092), (0, 0.17, 1.78, 0.062), (0, 0.25, 1.74, 0.043), (0, 0.29, 1.66, 0.028)], n=18, seg=24)], 1000, RED, voxel=0.01, fill=0.01))
rim = [torus('trim', (0, 0.005, 1.53), 0.165, 0.042), ellipsoid('pom', (0, 0.3, 1.61), (0.058, 0.058, 0.058), seg=20, rings=12)] + [torus('cu', (s * 0.278, -0.235, 0.95), 0.068, 0.028, rot=(math.radians(82), 0, 0)) for s in (-1, 1)]
rm = join(rim, 'pelz'); rm.data.materials.append(neutral); paint_world(rm, lambda w, n: WHITE, noise=0.04); pieces.append(rm)
pieces.append(lump('sack', [limb('s', [(0, 0.5, 0.72, 0.27, 0.23, 0.12), (0, 0.5, 0.92, 0.33, 0.28, 0.16), (0, 0.5, 1.1, 0.29, 0.25, 0.12), (0, 0.5, 1.23, 0.17, 0.16, 0.05), (0, 0.5, 1.29, 0.14, 0.13, 0.03), (0, 0.5, 1.35, 0.185, 0.17, 0.03)], n=16, seg=26)]
              + [limb('fa', [(math.sin(a) * 0.15, 0.5 - math.cos(a) * 0.14, 1.25, 0.018), (math.sin(a) * 0.26, 0.5 - math.cos(a) * 0.23, 1.12, 0.024), (math.sin(a) * 0.32, 0.5 - math.cos(a) * 0.27, 0.96, 0.012)], n=7, seg=10, rings=8) for a in (0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6)], 1900, lambda w, n: lerp3(SACK, srgb('#8a6840'), 0.5 * max(0, -n.z)), fill=0.015, voxel=0.013))
body = join(pieces, 'body'); body['blended'] = True

GREEN = srgb('#2f7d4f'); BLUE = srgb('#3563b0')

def solid(objs, name, color, noise=0.03):
    """Eigenes Teil mit einheitlicher Vertexfarbe (Material 'fur' wie der Körper)."""
    o = join(objs, name); o.data.materials.append(neutral)
    for p in o.data.polygons: p.use_smooth = True
    paint_world(o, lambda w, n: color, noise=noise)
    return o

# Goldene Zierleisten entlang der Bordwände, Schnecke vorn, Bänder am Sack
solid([tube('rim', [(s * 0.2, -0.96, 1.0), (s * 0.34, -0.74, 0.87), (s * 0.42, -0.2, 0.825), (s * 0.415, 0.35, 0.855), (s * 0.35, 0.76, 1.03), (s * 0.24, 0.87, 1.22), (0, 0.88, 1.26)], 0.024, taper=False, res=8) for s in (-1, 1)]
      + [torus('scroll', (0, -1.0, 0.98), 0.1, 0.026, rot=(0, math.radians(90), 0)), torus('scroll2', (0, -1.0, 0.98), 0.055, 0.02, rot=(0, math.radians(90), 0)),
         torus('rope', (0, 0.5, 1.29), 0.142, 0.02, rot=(math.radians(4), 0, 0)),
         rbox('buckle', (0, -0.232, 0.93), (0.1, 0.03, 0.09), bev=0.008, seg=2)], 'gold', GOLD)
# Weihnachtsmann: Stiefel, Fäustlinge, Pelzsaum, Schnurrbart, Nase
solid([ellipsoid('boot', (s * 0.12, -0.3, 0.64), (0.08, 0.15, 0.07), seg=16, rings=10) for s in (-1, 1)]
      + [ellipsoid('belt', (0, 0.043, 0.93), (0.306, 0.271, 0.034), seg=28, rings=8)], 'dark', BLACK)
solid([ellipsoid('fur', (0, 0.05, 0.69), (0.31, 0.28, 0.045), seg=24, rings=10)]
      + [ellipsoid('mit', (s * 0.277, -0.295, 0.955), (0.06, 0.075, 0.06), seg=14, rings=10) for s in (-1, 1)]
      + [ellipsoid('mus', (s * 0.05, -0.155, 1.36), (0.06, 0.03, 0.028), seg=12, rings=8, rot=(0, 0, s * 0.35)) for s in (-1, 1)]
      + [ellipsoid('brow', (s * 0.065, -0.145, 1.465), (0.04, 0.015, 0.015), seg=10, rings=6, rot=(0, 0, -s * 0.25)) for s in (-1, 1)], 'white', WHITE)
solid([ellipsoid('nose', (0, -0.165, 1.395), (0.032, 0.03, 0.03), seg=14, rings=10)], 'nose', lerp3(SKIN, RED, 0.4))
# Geschenke im Sack
solid([rbox('g1', (0.09, 0.49, 1.44), (0.19, 0.19, 0.17), bev=0.01)], 'gift1', GREEN, 0.02)
solid([rbox('g2', (-0.1, 0.56, 1.41), (0.15, 0.15, 0.15), bev=0.01)], 'gift2', BLUE, 0.02)
solid([rbox('r1', (0.09, 0.49, 1.44), (0.2, 0.04, 0.18), bev=0.004, seg=1), rbox('r2', (0.09, 0.49, 1.44), (0.04, 0.2, 0.18), bev=0.004, seg=1),
       rbox('r3', (-0.1, 0.56, 1.41), (0.16, 0.035, 0.16), bev=0.004, seg=1), rbox('r4', (-0.1, 0.56, 1.41), (0.035, 0.16, 0.16), bev=0.004, seg=1)], 'ribbon', GOLD, 0.02)

for s in (-1, 1):
    e = ellipsoid('eye', (s * 0.065, -0.145, 1.42), (0.02, 0.012, 0.024), pupil_m, seg=12, rings=8)
    join([e], 'eye' + ('R' if s > 0 else 'L'))

export('sleigh', ao=0.6)
if os.environ.get('PREVIEW'):
    preview('sleigh', cam=(1.9, -3.2, 1.6), target=(0, 0, 0.9), views=1)
