"""Licht und Schatten der Stube -> public/models/blockstube.bin: ein Raster über den Raum (10 cm), je Zelle per Strahlen gegen das fertige Modell berechnet, wie frei sie liegt
(Eckenschatten) und welche Lampen sie sieht (weiche Schatten). cabin.js liest es als zwei 3D-Texturen, Farbe und Flackern der Lampen kommen erst dort dazu.
Raumkoordinaten wie in cabin.js (x quer, y hoch, z zum Eingang). Nach jeder Änderung an blockstube.py neu aufrufen, vor `npm run optimize-models` (Blender liest Meshopt nicht):
  blender --background --python stubenlicht.py   (verteilt die Schichten auf mehrere Prozesse, ca. 15 s)"""
import os, sys, math, subprocess
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'models'))
X, H, Z, S = 3.5, 5.7, 3.0, 0.1                       # Grundriss, Höhe, Zellgröße: wie VOL in cabin.js
NX, NY, NZ = round(2 * X / S), round(H / S), round(2 * Z / S)
PART = os.environ.get('SCHICHTEN')                     # "k/n" = Teilprozess: nur jede n-te Schicht
SKIP = ('treeLights', 'tree', 'candles', 'embers', 'stoveGlow', 'mugs', 'bretle', 'record')   # leuchtet, bewegt sich oder ist nicht immer da
MOON = Vector((-0.622, 0.742, -0.251))                # Richtung zum Mond in Raumkoordinaten, wie in stubenlicht.js: steiler als am Himmel, sonst liegt der Lichtfleck verdeckt hinter der Treppe


def ring(x, y, z, r, n): return [(x + math.cos(i * 6.2832 / n) * r, y, z + math.sin(i * 6.2832 / n) * r) for i in range(n)]


# Reihenfolge = Kanäle 1 bis 6 (0 = Eckenschatten, 7 = Mond): Kamin, Radleuchter, Stehlampe, Ofenglut, Nachttische, Laterne auf der Truhe. Mehrere Punkte = weicher Schatten
LAMPS = [
    [(x, y, z) for x in (-0.32, -0.1, 0.1, 0.32) for y, z in ((0.42, -2.5), (0.66, -2.56), (0.9, -2.6))],
    ring(0, 2.72, 0.9, 0.46, 6),
    ring(-2.0, 1.46, -2.8, 0.1, 4) + ring(-2.0, 1.8, -2.8, 0.08, 4),
    [(2.76, 0.4, -2.25), (2.76, 0.52, -2.05)],
    ring(1.1, 3.42, -1.18, 0.03, 3) + ring(1.1, 3.3, -2.85, 0.07, 3),
    ring(-2.55, 3.24, -2.37, 0.1, 5),
]


def rechne(first, step):
    """Jede step-te Schicht ab first: (Werte, frei)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(DIR, 'blockstube.glb'))
    vs, fs = [], []
    for o in bpy.data.objects:
        if o.type != 'MESH' or any(o.name.startswith(s) for s in SKIP): continue
        shine = [i for i, m in enumerate(o.data.materials) if m and m.name.split('.')[0] in ('shine', 'ember', 'sky')]
        n = len(vs); vs += [(p.x, p.z, -p.y) for p in (o.matrix_world @ v.co for v in o.data.vertices)]
        fs += [[n + i for i in f.vertices] for f in o.data.polygons if f.material_index not in shine]
    for a, b in (((-X, -Z), (X, -Z)), ((X, -Z), (X, Z)), ((X, Z), (-X, Z)), ((-X, Z), (-X, -Z))):   # Blockwände (stehen im Hausmodell), Innenseite nach innen
        n = len(vs); vs += [(a[0], -0.1, a[1]), (b[0], -0.1, b[1]), (b[0], 3.4, b[1]), (a[0], 3.4, a[1])]; fs.append([n, n + 1, n + 2, n + 3])
    ray = BVHTree.FromPolygons([Vector(v) for v in vs], fs).ray_cast

    N_AO, R_AO = 36, 1.1
    DIRS = [Vector((math.cos(i * 2.39996) * math.sqrt(1 - y * y), y, math.sin(i * 2.39996) * math.sqrt(1 - y * y))) for i in range(N_AO) for y in (1 - (2 * i + 1) / N_AO,)]
    out = np.zeros((NZ, NY, NX, 8), np.float32); ok = np.zeros((NZ, NY, NX), bool)
    for k in range(first, NZ, step):
        for j in range(NY):
            for i in range(NX):
                p = Vector((-X + (i + 0.5) * S, (j + 0.5) * S, -Z + (k + 0.5) * S))
                if p.y > 5.62 - 0.645 * abs(p.x): continue                                       # über dem Dach
                occ = back = 0
                for d in DIRS:
                    hit, nor, _, t = ray(p, d, R_AO)
                    if hit is not None: occ += 1 - t / R_AO; back += nor.dot(d) > 0
                if back > N_AO * 0.35: continue                                                   # steckt in einem Körper
                v = [1 - occ / N_AO]
                for pts in LAMPS:
                    see = 0
                    for q in pts:
                        d = Vector(q) - p; L = d.length
                        see += L < 0.17 or ray(p, d / L, L - 0.15)[0] is None                     # 15 cm um die Lampe zählen nicht (Kerze, Schirm, Holzscheite)
                    v.append(see / len(pts))
                see = 0
                for a, b in ((-0.03, -0.03), (0.03, -0.03), (-0.03, 0.03), (0.03, 0.03)):
                    L = (p.x + 3.2) / -MOON.x                                                     # bis kurz vor die Vorhänge; das Fenster selbst rechnet cabin.js scharf
                    see += L < 0.05 or ray(p + Vector((0, a, b)), MOON, L)[0] is None
                out[k, j, i] = v + [see / 4]; ok[k, j, i] = True
    return out[first::step], ok[first::step]


if PART:
    k, n = map(int, PART.split('/')); o, f = rechne(k, n); np.savez(os.path.join(DIR, f'blockstube.bin.{k}.npz'), out=o, ok=f); sys.exit()
n = max(1, min(8, (os.cpu_count() or 2) // 2)); path = os.path.join(DIR, 'blockstube.bin')
jobs = [subprocess.Popen([bpy.app.binary_path, '--background', '--python-exit-code', '1', '--python', os.path.abspath(__file__)], env={**os.environ, 'SCHICHTEN': f'{k}/{n}'}, stdout=subprocess.DEVNULL) for k in range(n)]
if any([j.wait() for j in jobs]): sys.exit('Ein Teilprozess ist gescheitert')
out, ok = np.zeros((NZ, NY, NX, 8), np.float32), np.zeros((NZ, NY, NX), bool)
for k in range(n):
    f = f'{path}.{k}.npz'
    with np.load(f) as d: out[k::n], ok[k::n] = d['out'], d['ok']
    os.remove(f)
print('Zellen', ok.size, 'frei', int(ok.sum()))
for _ in range(4):   # Zellen in Körpern bekommen den Mittelwert ihrer freien Nachbarn, sonst zieht die Textur dort dunkle Ränder
    s, c = np.zeros_like(out), np.zeros(ok.shape, np.float32); P, M = np.pad(out * ok[..., None], ((1, 1), (1, 1), (1, 1), (0, 0))), np.pad(ok.astype(np.float32), 1)
    for a in (0, 1, 2):
        for b in (0, 1, 2):
            for e in (0, 1, 2): s += P[a:a + NZ, b:b + NY, e:e + NX]; c += M[a:a + NZ, b:b + NY, e:e + NX]
    new = ~ok & (c > 0); out[new] = s[new] / c[new][:, None]; ok |= new
q = (np.round(np.clip(out, 0, 1) * 63) * 255 / 63).astype(np.uint8)   # 64 Stufen reichen und packen besser
open(path, 'wb').write(q[..., :4].tobytes() + q[..., 4:].tobytes()); print('LICHT', path, os.path.getsize(path), 'Bytes')
