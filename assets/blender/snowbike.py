"""Snowbike: Geländemotorrad mit einem Ski statt des Vorderrads und schmaler Raupe statt des Hinterrads. Schlanke Verkleidung ohne
Schriftzüge und Marken, langer schmaler Sitz, Motorblock, Raupenträger mit Federbeinen, grobe Stollen. Gabel, Ski, Lenker und Schutzblech
sind ein eigenes Objekt ('bar', Ursprung im Lenkkopf = lenkbar), Scheinwerfer 'shine'. Schaut nach -Y, Sitz ca. 0,9 m hoch.
Aufruf: blender --background --python snowbike.py, danach node tools/optimize-models.mjs snowbike"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *
from mathutils import Vector

reset()
neutral = material('paint', (1, 1, 1), 0.55)
LACK = srgb('#0f8f8a'); TIEF = srgb('#0a5f66'); HELL = srgb('#f3f1ea'); BLACK = srgb('#1b1d24'); GREY = srgb('#6b7280'); GELB = srgb('#f2b22c')
black = material('black', BLACK, 0.6); grey = material('grey', GREY, 0.45); gelb = material('gelb', GELB, 0.5); gummi = material('gummi', srgb('#23252b'), 0.9)
lack = material('lack', LACK, 0.45); hell = material('hell', HELL, 0.5); licht = material('shine', srgb('#fff4cc'), 0.2)

# ---- Verkleidung: vom Lenkkopf über Tank und Seitenteile nach hinten zum spitzen Heck (Loft, Querschnitt mit 8 Punkten) ----
def body_sec(y):
    t = (y + 0.42) / 1.35
    k = lambda p: spline(p, t)
    zo = k([(0, 1.0), (0.2, 1.0), (0.42, 0.88), (0.75, 0.86), (1, 0.93)]); zu = k([(0, 0.72), (0.2, 0.56), (0.45, 0.55), (0.75, 0.7), (1, 0.89)])
    w = k([(0, 0.07), (0.2, 0.17), (0.42, 0.135), (0.75, 0.115), (1, 0.05)]); zm = zu + (zo - zu) * 0.62
    return [(w * 0.55, y, zu), (w, y, zu + (zm - zu) * 0.45), (w * 1.04, y, zm), (w * 0.62, y, zo), (-w * 0.62, y, zo), (-w * 1.04, y, zm), (-w, y, zu + (zm - zu) * 0.45), (-w * 0.55, y, zu)]
N = 14
body = loft('body', [body_sec(-0.42 + 1.35 * i / N) for i in range(N + 1)], neutral, closed=True, crease_pts=(2, 3, 4, 5), crease=0.7)
paint_faces(body, lambda c, n, i: HELL if c.y > 0.42 or c.y < -0.3 else (LACK if c.z > 0.72 else TIEF))
subsurf(body, 1); shade_angle(body, 35)
for s in (-1, 1):   # Kühlerverkleidung: schräge Platte mit hellem Streifen
    p = loft('shroud', [[(s * x, y, z) for x, y, z in ((0.1, -0.46, 0.98), (0.19, -0.3, 0.95), (0.2, -0.12, 0.83))], [(s * x, y, z) for x, y, z in ((0.1, -0.42, 0.8), (0.2, -0.28, 0.74), (0.2, -0.14, 0.66))],
                        [(s * x, y, z) for x, y, z in ((0.09, -0.34, 0.6), (0.17, -0.24, 0.56), (0.17, -0.14, 0.55))]], lack, closed=False)
    solidify(p, 0.02, 0); shade_angle(p, 40)
    o = rbox('stripe', (s * 0.212, -0.2, 0.79), (0.012, 0.2, 0.05), gelb, 0.004, 1); o.rotation_euler = (math.radians(-28), 0, 0)
# Sitz
seat = loft('seat', [[(x * w, y, z + dz) for x, dz in ((-1, -0.05), (-0.95, 0.0), (-0.5, 0.025), (0.5, 0.025), (0.95, 0.0), (1, -0.05))] for y, w, z in ((-0.1, 0.07, 1.0), (0.02, 0.1, 0.94), (0.2, 0.12, 0.905), (0.45, 0.12, 0.9), (0.68, 0.1, 0.92), (0.78, 0.07, 0.93))], black, closed=True)
subsurf(seat, 1); shade_angle(seat, 50)
tube('tail', [(0, 0.8, 0.9), (0, 0.98, 0.94), (0, 1.12, 0.97)], 0.028, hell, taper=True)

# ---- Motor, Rahmen, Auspuff, Fußrasten ----
rbox('case', (0, 0.0, 0.42), (0.24, 0.36, 0.26), grey, 0.05, 2); rbox('cyl', (0, -0.08, 0.6), (0.17, 0.17, 0.2), grey, 0.02, 1).rotation_euler = (math.radians(-12), 0, 0)
for i in range(4): rbox('fin', (0, -0.09, 0.54 + 0.04 * i), (0.21, 0.21, 0.012), black, 0, 1)
for s in (-1, 1):
    cylinder('deckel', (s * 0.13, 0.04, 0.4), 0.085, 0.03, black, rot=(0, math.radians(90), 0), verts=18)
    tube('rahmen', [(s * 0.05, -0.4, 0.86), (s * 0.11, -0.3, 0.5), (s * 0.11, -0.2, 0.28), (s * 0.11, 0.1, 0.27), (s * 0.1, 0.28, 0.42), (s * 0.08, 0.34, 0.72)], 0.021, black, taper=False)
    cylinder('raste', (s * 0.2, 0.17, 0.36), 0.018, 0.16, grey, rot=(0, math.radians(90), 0), verts=8)
tube('kruemmer', [(0.06, -0.18, 0.6), (0.13, -0.32, 0.5), (0.15, -0.2, 0.34), (0.16, 0.1, 0.42), (0.16, 0.36, 0.6)], 0.026, grey, taper=False)
cylinder('topf', (0.16, 0.56, 0.72), 0.052, 0.4, grey, rot=(math.radians(-62), 0, 0), verts=14)

# ---- Raupe: umlaufendes Band (vorn hoch am Antrieb, hinten rund am Boden), Stollen außen, Träger und Federbeine ----
kontur = [(0.34, 0.5), (0.27, 0.4), (0.3, 0.28), (0.52, 0.1), (0.68, 0.05), (1.3, 0.05), (1.43, 0.1), (1.48, 0.2), (1.44, 0.31), (1.34, 0.36), (0.9, 0.43), (0.46, 0.54), (0.34, 0.5)]
ring = resample([(0, y, z) for y, z in kontur], 46)[:-1]
def aussen(i, d):   # Punkt i der Kontur, um d nach außen versetzt
    a, b = Vector(ring[i - 1]), Vector(ring[(i + 1) % len(ring)]); t = (b - a).normalized(); n = Vector((0, t.z, -t.y)); p = Vector(ring[i])
    return p + (n if n.dot(p - Vector((0, 0.86, 0.28))) > 0 else -n) * d
band = loft('band', [[(x, *aussen(i % len(ring), d)[1:]) for x, d in ((-0.13, 0), (0.13, 0), (0.13, 0.022), (-0.13, 0.022))] for i in range(len(ring) + 1)], gummi, closed=True, caps=(False, False)); shade_angle(band, 35)
for i in range(0, len(ring), 2):
    p = aussen(i, 0.04); d = p - aussen(i, 0.0); rbox('stollen', tuple(p), (0.24, 0.016, 0.05), gummi, 0, 1).rotation_euler = (math.atan2(-d.y, d.z), 0, 0)
for s in (-1, 1):
    x = s * 0.155
    tr = loft('traeger', [[(x, y, z) for y, z in q] for q in (((0.22, 0.6), (0.36, 0.36)), ((0.5, 0.64), (0.55, 0.42)), ((0.95, 0.6), (0.95, 0.47)), ((1.5, 0.68), (1.5, 0.64)))], black, closed=False); solidify(tr, 0.022, 0); shade_angle(tr, 30)
    rbox('schiene', (s * 0.11, 0.98, 0.15), (0.025, 0.78, 0.055), gelb, 0.008, 1)
    rod('strebe', (s * 0.12, 0.62, 0.5), (s * 0.12, 0.98, 0.17), 0.016, black); rod('strebe', (s * 0.12, 1.02, 0.5), (s * 0.12, 1.28, 0.18), 0.016, black)
    for y0, y1 in ((0.52, 0.72), (0.9, 1.1)): rod('feder', (s * 0.085, y0, 0.45), (s * 0.085, y1, 0.18), 0.034, grey, 10)
    for y, z, r in ((0.4, 0.42, 0.075), (0.66, 0.13, 0.05), (0.9, 0.12, 0.05), (1.12, 0.12, 0.05), (1.35, 0.2, 0.12)): cylinder('rolle', (s * 0.12, y, z), r, 0.03, grey, rot=(0, math.radians(90), 0), verts=16)
    rod('schwinge', (s * 0.09, 0.2, 0.4), (s * 0.13, 0.5, 0.5), 0.03, gelb)
rod('traverse', (-0.155, 1.48, 0.66), (0.155, 1.48, 0.66), 0.018, black); rbox('ruecklicht', (0, 1.13, 0.965), (0.09, 0.02, 0.035), material('shine_rot', srgb('#ff3030'), 0.2), 0.006, 1)

# ---- Lenkbares Vorderteil: Gabel, Ski, Schutzblech, Scheinwerfermaske, Lenker ----
fr = []
for s in (-1, 1):
    fr.append(rod('gabel', (s * 0.1, -0.42, 1.02), (s * 0.1, -0.72, 0.5), 0.028, grey, 12)); fr.append(rod('tauch', (s * 0.1, -0.66, 0.6), (s * 0.1, -0.84, 0.29), 0.036, gelb, 12)); fr.append(rod('halter', (s * 0.1, -0.83, 0.3), (s * 0.05, -0.9, 0.12), 0.026, black, 8))
for z, y in ((0.99, -0.44), (0.84, -0.525)): fr.append(rbox('bruecke', (0, y, z), (0.27, 0.09, 0.035), black, 0.01, 1))
path = resample([(0, -0.42, 0.08), (0, -0.6, 0.045), (0, -1.05, 0.04), (0, -1.3, 0.06), (0, -1.44, 0.14), (0, -1.5, 0.24)], 20)
ski = loft('ski', [[(dx * (1 if 1 < i < 17 else 0.82), p[1], p[2] + dz) for dx, dz in ((-0.115, 0.0), (0.0, -0.022), (0.115, 0.0), (0.115, 0.03), (0.03, 0.03), (0.03, 0.055), (-0.03, 0.055), (-0.03, 0.03), (-0.115, 0.03))] for i, p in enumerate(path)], black, closed=True); shade_angle(ski, 40); fr.append(ski)
fr.append(tube('buegel', [(0, -1.12, 0.09), (0, -1.2, 0.27), (0, -1.36, 0.37), (0, -1.5, 0.33), (0, -1.5, 0.24)], 0.016, gelb, taper=False))
sb = loft('schutz', [[(x * w, y, z - 0.05 * abs(x)) for x in (-1, -0.5, 0, 0.5, 1)] for y, w, z in ((-0.42, 0.07, 0.86), (-0.6, 0.1, 0.84), (-0.85, 0.11, 0.8), (-1.08, 0.085, 0.71), (-1.16, 0.04, 0.66))], hell, closed=False); solidify(sb, 0.014, 0); shade_angle(sb, 60); fr.append(sb)
mk = loft('maske', [[(x * w, y + 0.05 * abs(x), z) for x in (-1, -0.5, 0, 0.5, 1)] for y, w, z in ((-0.53, 0.07, 1.16), (-0.57, 0.11, 1.05), (-0.62, 0.1, 0.92), (-0.63, 0.06, 0.87))], lack, closed=False); solidify(mk, 0.014, 0); shade_angle(mk, 60); fr.append(mk)
# Lenker: die Enden laufen gerade aus (Zwischenpunkte auf der Geraden), Griffe, Hebel und Handschützer richten sich nach dieser Endrichtung.
knick, ende = Vector((0.22, -0.36, 1.12)), Vector((0.38, -0.27, 1.13))
halb = [(0.08, -0.42, 1.05), tuple(knick), tuple(knick.lerp(ende, 1 / 3)), tuple(knick.lerp(ende, 2 / 3)), tuple(ende)]
fr.append(tube('lenker', [(-x, y, z) for x, y, z in reversed(halb)] + halb, 0.017, black, taper=False))
for s in (-1, 1):
    spiegel = lambda v: Vector((s * v.x, v.y, v.z))
    e = spiegel(ende); d = (e - spiegel(knick)).normalized()   # Richtung des Lenkerendes, nach außen
    n = Vector((d.y, -d.x, 0)).normalized()
    if n.y > 0: n = -n                                          # nach vorn (Fahrtrichtung = -Y)
    fr.append(rod('griff', e - d * 0.13, e, 0.027, gummi, 10))                       # Rohr mittig im Griff
    fr.append(rod('stopfen', e, e + d * 0.012, 0.031, grey, 10))                     # Endstopfen, außen bündig
    fr.append(rod('wulst', e - d * 0.14, e - d * 0.128, 0.033, black, 10))           # Griffkragen innen
    bock = e - d * 0.155
    fr.append(rod('hebelbock', bock, bock + n * 0.058, 0.014, black, 8))
    fr.append(rod('hebel', bock + n * 0.055, e - d * 0.012 + n * 0.055, 0.009, grey, 8))   # Bremse bzw. Kupplung: vor dem Griff, parallel
    fr.append(rod('schuetzerhalter', bock + n * 0.04, bock + n * 0.105 + d * 0.02, 0.009, black, 6))
    h = rbox('handschutz', tuple(e - d * 0.07 + n * 0.105 - Vector((0, 0, 0.012))), (0.17, 0.02, 0.09), lack, 0.012, 1)
    h.rotation_euler = (0, 0, math.atan2(s * d.y, s * d.x)); fr.append(h)
fr.append(rbox('licht', (0, -0.622, 1.0), (0.12, 0.03, 0.08), licht, 0.012, 1))
pivot = (0, -0.46, 0.9)
bar = join(fr, 'bar'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); set_pivot(bar, pivot)

export('snowbike')
if os.environ.get('PREVIEW'): preview('snowbike', cam=(3.0, -2.2, 1.5), target=(0, 0, 0.5), views=2); preview('snowbike-side', cam=(4.4, 0, 0.7), target=(0, 0, 0.5), views=1)
