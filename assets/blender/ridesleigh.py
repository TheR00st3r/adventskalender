"""Personenschlitten für die Rentier-Rundfahrt: dünnwandiger roter Kasten mit hoher geschwungener Rückenlehne und nach vorn
hochgezogenem Schwanenhals-Bug, grüne Samtbank, goldene Kufen mit Schnecken vorn, karierte Decke über der Lehne. Ohne Weihnachtsmann
(da sitzt man selbst). Schaut nach -Y. Sitzfläche ca. 0,68 m hoch. Aufruf: blender --background --python ridesleigh.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('wood', (1, 1, 1), 0.7)
RED = srgb('#b8222b'); DRED = srgb('#7e161d'); IRED = srgb('#5e1016'); GOLD = srgb('#e8b13a'); GREEN = srgb('#1f6b46'); DGREEN = srgb('#164d33'); PLAID1 = srgb('#c9a24a'); PLAID2 = srgb('#7a1f24')

# ---- Wanne: Grundriss (abgerundetes Rechteck) wird in Ringen hochgezogen. Die Oberkante folgt dem Seitenprofil TOP (hohe Lehne,
# tiefe Einstiegsmulde, zum Bug wieder ansteigend), die Wand kippt vorn im Schwanenhals-Bogen nach vorn, hinten leicht zurück,
# weitet sich nach oben und ist unten bauchig eingezogen. Danach Schale (Solidify) + Fase: definierte Wände mit weicher Oberkante.
ZB, HW, YF, YR, RC = 0.36, 0.49, -0.92, 1.0, 0.2          # Boden, halbe Breite unten, Vorder-/Hinterkante unten, Eckradius
TOP = [(-0.92, 1.14), (-0.78, 1.02), (-0.55, 0.88), (-0.2, 0.82), (0.25, 0.84), (0.5, 0.93), (0.7, 1.15), (0.88, 1.38), (1.0, 1.45)]   # Oberkante der Seitenwand über y
def ring_plan(n):
    c = []
    for (cx, cy, a0) in ((HW - RC, YR - RC, 0), (-(HW - RC), YR - RC, 90), (-(HW - RC), YF + RC, 180), (HW - RC, YF + RC, 270)):
        for k in range(10):
            a = math.radians(a0 + k * 10); c.append((cx + math.cos(a) * RC, cy + math.sin(a) * RC, 0))
    c.append(c[0])
    return resample(c, n + 1)[:-1]
def top_z(x0, y0):
    u = min(1, abs(x0) / HW) ** 2
    return spline(TOP, y0) + (0.07 * (1 - u) if y0 > YR - 0.05 else 0) - (0.06 * (1 - u) if y0 < YF + 0.05 else 0)   # Lehne mittig gewölbt, Bug mittig etwas tiefer
def wall(x0, y0, t):
    """Punkt der Außenwand über Grundrisspunkt (x0, y0) auf relativer Höhe t (0 Boden, 1 Oberkante)."""
    z = ZB + (top_z(x0, y0) - ZB) * t
    fr = max(0.0, min(1.0, (-0.45 - y0) / 0.45)); bk = max(0.0, min(1.0, (y0 - 0.55) / 0.45))
    tuck = (1 - t) ** 3                                                                        # bauchig eingezogener Boden
    y = y0 - fr * (0.34 * t * t) + bk * 0.12 * t ** 1.5 + fr * 0.04 * tuck     # Schwanenhals vorn, Lehne leicht zurück
    x = x0 * (1 + 0.13 * math.sin(t * math.pi * 0.5) * (1 - fr * 0.5)) - math.copysign(0.035 * tuck, x0) * min(1, abs(x0) / HW)
    return (x, y, z)
P = ring_plan(88); NR = 11
tub = loft('tub', [[wall(p[0], p[1], j / NR) for p in P] for j in range(NR + 1)], neutral, closed=True, caps=(True, False))
solidify(tub, 0.045, -1.0); bevel(tub, 0.016, 2, 30); shade_angle(tub, 45)

# Sitzbank (Holzkasten unter den Kissen)
bench = rbox('bench', (0, 0.56, 0.52), (0.88, 0.78, 0.32), neutral, 0.03)
body = join([tub, bench], 'body')
def col(w, n):
    if abs(w.x) < 0.45 and 0.15 < w.y < 0.97 and w.z < 0.69: return lerp3(DRED, IRED, 0.4)   # Bank
    inner = n.x * -w.x + n.y * (0.05 - w.y) > 0.15 or (n.z > 0.8 and w.z < 0.45)              # Innenseite der Wanne
    return lerp3(DRED, IRED, 0.5) if inner else lerp3(RED, DRED, 0.12 if n.z > 0.2 else 0.3)
paint_world(body, col, noise=0.02)
body['blended'] = True

def on_wall(s, y, z, off=0.012):
    """Punkt außen auf der Seitenwand (s = Seite) – für Zierteile."""
    return ray_snap(body, (s * 2, y, z), (-s, 0, 0), off) or (s * 0.6, y, z)

# Goldene Kufen mit doppelter Schnecke vorn, Stützen; Zierleiste auf der Wandoberkante, vorn zur Schnecke aufgerollt
gold = material('gold', GOLD, 0.35)
def spiral(x, y, z, r0, turns=1.25, a0=0.0, dirn=1, r1=0.3):
    """Spirale in der Y-Z-Ebene bei x (Schneckenverzierung); a0 = Startwinkel, dirn = Drehsinn."""
    pts = []; n = int(turns * 9)
    for i in range(n + 1):
        t = i / n; a = a0 + dirn * t * turns * 2 * math.pi; r = r0 * (1 - (1 - r1) * t)
        pts.append((x, y + math.cos(a) * r, z + math.sin(a) * r))
    return pts
run = []
for s in (-1, 1):
    x = s * 0.48
    run.append(tube('run', [(x, 1.05, 0.14), (x, 0.4, 0.06), (x, -0.6, 0.06), (x, -1.05, 0.1), (x, -1.26, 0.24), (x, -1.32, 0.45), (x, -1.2, 0.6), (x, -1.07, 0.52), (x, -1.12, 0.42)], 0.04, taper=False, res=4))
    for y in (-0.5, 0.15, 0.8):
        run.append(cylinder('post', (x, y, 0.22), 0.028, 0.34, verts=10))
    run.append(cylinder('postb', (x, -0.95, 0.3), 0.024, 0.46, rot=(math.radians(-38), 0, 0), verts=8))
    side = sorted([p for p in P if s * p[0] > 0.36 and p[1] < 0.78], key=lambda p: -p[1])
    rail = [wall(p[0], p[1], 1.0) for p in side]; rail = [(q[0] - s * 0.02, q[1], q[2] + 0.012) for q in rail][::3]
    fx, fy, fz = rail[-1]
    rail += [(fx, fy - 0.07, fz + 0.1), (fx, fy - 0.04, fz + 0.22), (fx, fy + 0.06, fz + 0.26), (fx, fy + 0.12, fz + 0.18), (fx, fy + 0.07, fz + 0.12)]
    run.append(tube('rail', rail, 0.026, taper=False, res=3))
    run.append(ellipsoid('fknob', (fx, fy + 0.07, fz + 0.12), (0.035, 0.035, 0.035), seg=12, rings=8))
    # Schnörkel an der Außenwand: zwei gegenläufige Spiralen, verbunden durch eine S-Linie, Zierlinie am unteren Wannenrand
    for nm, pts in (('curlA', spiral(0, -0.25, 0.66, 0.09, 1.3, 0.3, 1)), ('curlB', spiral(0, 0.3, 0.66, 0.09, 1.3, math.pi + 0.3, -1)),
                    ('curlS', [(0, -0.16, 0.58), (0, -0.02, 0.57), (0, 0.08, 0.74), (0, 0.22, 0.75)]),
                    ('trim', [(0, y, 0.47) for y in (-0.62, -0.3, 0.1, 0.5, 0.82)])):
        run.append(tube(nm, [on_wall(s, p[1], p[2], 0.01) for p in pts], 0.013, taper=False, res=3))
    run.append(ellipsoid('knob', (s * 0.47, 1.13, 1.46), (0.04, 0.04, 0.04), seg=12, rings=8))
back = sorted([p for p in P if p[1] > YR - 0.06 and abs(p[0]) < 0.42], key=lambda p: p[0])
run.append(tube('backrail', [(q[0], q[1] - 0.02, q[2] + 0.012) for q in (wall(p[0], p[1], 1.0) for p in back)][::2], 0.022, taper=False, res=4))
r = join(run, 'runners'); r.data.materials.append(gold)

# Gepolsterte Sitzbank: Sitz- und Lehnenkissen aus grünem Samt (eigene Teile), goldene Knöpfe
vel = material('velvet', GREEN, 0.9); cush = []
for y in (0.36, 0.76):
    cush.append(rbox('cushion', (0, y, 0.74), (0.84, 0.39, 0.13), bev=0.05))
bc = rbox('backcush', (0, 0, 0), (0.8, 0.11, 0.5), bev=0.045); bc.rotation_euler.x = math.radians(-8); bc.location = (0, 0.96, 1.02)
cush.append(bc)
cu = join(cush, 'cushions'); cu.data.materials.append(vel); cu['blended'] = True
paint_world(cu, lambda w, n: lerp3(GREEN, DGREEN, 0.35 if n.z > 0.3 or n.y < -0.3 else 0.7), noise=0.04)
btn = []
for y in (0.36, 0.76):
    for x in (-0.2, 0, 0.2): btn.append(ellipsoid('btn', (x, y, 0.807), (0.025, 0.025, 0.016), seg=8, rings=6))
for x in (-0.2, 0, 0.2):
    for z in (0.92, 1.12): btn.append(ellipsoid('btn', (x, 0.905 + (z - 1.02) * 0.14, z), (0.025, 0.018, 0.025), seg=8, rings=6))
b2 = join(btn, 'buttons'); b2.data.materials.append(gold)

# Karierte Decke über der Lehne: Querschnitt innen hoch, über die Kante, außen herunter (welliger Saum)
dec = []
for i in range(25):
    x = -0.4 + 0.8 * i / 24; zt = top_z(x, YR) + 0.03; yt = wall(x, YR, 1.0)[1] - 0.025
    prof = [(yt - 0.07, zt - 0.3), (yt - 0.06, zt - 0.12), (yt - 0.035, zt - 0.02), (yt, zt + 0.01), (yt + 0.04, zt - 0.03), (yt + 0.065, zt - 0.15),
            (yt + 0.08, zt - 0.36 - 0.03 * math.sin(x * 17))]
    dec.append([(x, p[0], p[1]) for p in resample(prof, 22)])
bl_ = loft('blanket', dec, neutral, closed=False); solidify(bl_, 0.018, 0.0); shade_angle(bl_, 60)
def plaid(w, n):
    u = (w.x + 0.4) * 5 % 1; v = (w.z * 5 + (w.y - 1.1) * 3) % 1
    if u < 0.2 or v < 0.2: return PLAID1 if (u < 0.2) != (v < 0.2) else lerp3(PLAID1, PLAID2, 0.5)
    return PLAID2
paint_world(bl_, plaid); bl_['blended'] = True

# Glöckchen an einem Riemen entlang der Seitenwand (vorn links)
rein = material('strap', DRED, 0.8); bellm = material('bell', GOLD, 0.3)
tube('strap', [on_wall(1, y, z, 0.012) for y, z in ((-0.55, 0.74), (-0.3, 0.68), (0.2, 0.69), (0.55, 0.76))], 0.012, rein, taper=False, res=4)
for i, y in enumerate((-0.42, -0.1, 0.22, 0.5)):
    p = on_wall(1, y, 0.62, 0.035); ellipsoid('bell', (p[0], p[1], 0.64 + 0.03 * math.sin(i * 1.7)), (0.03, 0.03, 0.035), bellm, seg=10, rings=8)

# Laterne vorn links an der Wandoberkante (leuchtet im Spiel über 'shine')
glow = material('shine', srgb('#ffd98a'), 0.2); lamp_m = material('lamp', srgb('#2a2a30'), 0.5)
lx = on_wall(-1, -0.82, 0.9, 0.02)[0]
join([cylinder('lamppost', (lx, -0.82, 1.02), 0.02, 0.36, lamp_m, verts=8), cone('lamproof', (lx, -0.82, 1.36), 0.09, 0.02, 0.08, lamp_m, verts=8)], 'lampframe')
ellipsoid('lamp', (lx, -0.82, 1.24), (0.07, 0.07, 0.09), glow, seg=14, rings=10)

export('ridesleigh')
if os.environ.get('PREVIEW'):
    preview('ridesleigh', cam=(2.8, -3.2, 1.8), target=(0, 0, 0.6), views=3)
    if os.environ.get('SIDE'): preview('ridesleigh-side', cam=(5, 0, 0.8), target=(0, 0, 0.7), views=1)
if os.environ.get('STATS'):
    for o in bpy.data.objects:
        if o.type == 'MESH': print('STAT', o.name, len(o.data.polygons))
