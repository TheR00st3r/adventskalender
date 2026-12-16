"""PolarXpress -> public/models/train.glb: Dampflok, Kohlentender, begehbarer Personenwagen, Kakaowagen und eine Tasse für die Hand.

Maße in three.js (Y oben, vorne +Z, links +X). Jedes Fahrzeug: Ursprung Längsmitte, Gleismitte, y = 0 auf Schienenoberkante.
Spurweite 1,5 m (Schienenmitten bei x = ±0,75), Wagenboden y = 0,8, Wagen innen 3,0 m breit.
Kupplungsebenen: Lok ±4,4, Tender ±2,3, Wagen ±5,4 (Knoten coupler_*), Mittenabstand = Summe der beiden halben Längen.
Wagenenden: offene Plattform (Balkon) von |z| 4,4 bis 5,4; je Ende zwei Geländer-Knoten, das Spiel zeigt genau einen:
'balcony_{front|back}_open_{car|choco}' (Durchgang 1,1 m mit Übergangsblech) oder 'balcony_{front|back}_closed_{car|choco}' (Zugende).

Wurzelknoten: 'loco', 'tender', 'car', 'chocoCar', 'mug'. Namen sind im ganzen GLB eindeutig.
Räder: je Achse ein Knoten 'wheel_*' mit Ursprung auf der Achse; Vorwärtsfahrt: rotation.x += Weg / Radius.
Materialien: 'paint' und 'interior' (Vertexfarben; 'interior' kann das Spiel warm leuchten lassen), 'window' (leuchtende Führerhausfenster),
'glass' (Scheiben, im Spiel durchsichtig machen!), 'shine' (immer hell), 'headlight' (Linse der Stirnlampe).
Aufruf: blender --background --python train.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from trainkit import *

reset()
random.seed(24)
materials(['paint', 'interior', 'window', 'shine', 'headlight', 'glass'])

ALONG_Y = R(90, 'X')    # Zylinderachse Z -> -Y (längs zum Zug)
ALONG_X = R(90, 'Y')    # Zylinderachse Z -> +X (Achsen)
# Umriss (x, z) extrudiert längs Y: prism(poly, -y1, -y0, M=XZ)


def circle(n, r, cx=0.0, cz=0.0):
    return [(cx + math.cos(2 * math.pi * i / n) * r, cz + math.sin(2 * math.pi * i / n) * r) for i in range(n)]


def wheel_axle(name, parent, y, r, spokes=6, hub=GOLD, rim=RED, seg=14, pins=None):
    """Radsatz: beide Räder und die Achse in einem Netz; Ursprung auf der Achse."""
    b = B()
    for s in (-1, 1):
        # nach außen zeigende Achse: lokal +Z = außen
        M = T(s * 0.75, y, r) @ R(s * 90, 'Y')
        b.lathe([(r, -0.06), (r, 0.055), (r - 0.07, 0.055)], '#6d727e', seg=seg, M=M, smooth=False)       # Lauffläche
        b.lathe([(r - 0.07, 0.055), (r - 0.075, 0.025)], rim, seg=seg, M=M, smooth=False)
        b.lathe([(r * 0.42, -0.06), (r + 0.04, -0.06), (r + 0.04, -0.09), (r - 0.06, -0.09)], '#4a4d57', seg=seg, M=M, smooth=False)   # Spurkranz
        b.lathe([(r - 0.075, 0.025), (0.0, 0.025)] if spokes == 0 else [(r - 0.075, -0.04), (0.0, -0.04)], rim if spokes == 0 else '#14141a', seg=seg, M=M, smooth=False)
        for k in range(spokes):
            a = 360 * k / spokes
            if k < spokes / 2:   # eine Speiche reicht quer durchs ganze Rad
                b.box((0, 0, 0), (r * 1.84, 0.06, 0.05), rim, M=M @ R(a, 'Z') @ T(0, 0, -0.005))
        b.lathe([(0.15 * r + 0.06, -0.03), (0.15 * r + 0.045, 0.07), (0, 0.085)], hub, seg=8, M=M, smooth=False)
        if pins:   # Kurbelzapfen und Gegengewicht
            off = pins[0] if s > 0 else pins[1]   # (dy, dz) vom Achsmittelpunkt
            b.cyl((s * 0.855, y + off[0], r + off[1]), 0.06, 0.13, STEEL, rot=ALONG_X, seg=8)
            b.box((s * 0.775, y - off[0] * 1.25, r - off[1] * 1.25), (0.05, 0.3, 0.3), rim, ch=0.1)
    b.cyl((0, y, r), 0.07, 1.42, IRON, rot=ALONG_X, seg=6, caps=False)
    return b.obj(name, pivot=(0, y, r), parent=parent)


def icicles(b, x, y0, y1, z, n, col='#d6ecff'):
    for i in range(n):
        y = y0 + (y1 - y0) * (i + random.uniform(0.2, 0.8)) / n
        ln = random.uniform(0.05, 0.15)
        b.cyl((x, y, z - ln / 2), 0.002, ln, col, seg=4, r2=0.018, caps=False)


def coupler(b, y, s, z=0.62):
    """Kupplung am Rahmenende; s = Richtung nach außen (Blender-Y)."""
    b.box((0, y - s * 0.1, z), (0.16, 0.2, 0.12), IRON)
    b.cyl((0, y - s * 0.02, z), 0.09, 0.04, STEEL, rot=ALONG_Y, seg=8)


# =====================================================================================================================
#  Lokomotive  (f = vorwärts = -Y)
# =====================================================================================================================
loco = root('loco')
lb = B()
BZ, BR = 2.1, 0.7    # Kesselachse, Kesselradius

# Rahmen, Pufferbohle
span_box(lb, -0.6, 0.6, -3.35, 4.2, 0.72, 1.04, BLACK)
for s in (-1, 1):
    span_box(lb, s * 0.6, s * 0.64, -3.35, 4.2, 0.86, 0.93, GOLD)
lb.box((0, -3.42, 1.04), (2.7, 0.22, 0.34), RED, ch=0.03)
lb.box((0, -3.54, 1.04), (2.5, 0.02, 0.06), GOLD)
for s in (-1, 1):
    lb.cyl((s * 0.95, -3.6, 1.04), 0.09, 0.14, STEEL, rot=ALONG_Y, seg=8)
    lb.cyl((s * 0.95, -3.69, 1.04), 0.15, 0.05, GRAPHITE, rot=ALONG_Y, seg=10)
    lb.ell((s * 1.15, -3.5, 1.32), (0.08, 0.08, 0.09), (1, 1, 1), 'shine', seg=8, rings=5)
    lb.cyl((s * 1.15, -3.5, 1.23), 0.05, 0.05, BRASS, seg=8)

# Kuhfänger und Schneepflug
TIP_Y, BASE_Z = -4.38, 0.1
for s in (-1, 1):
    p_top = lambda t: (s * 1.22 * t, -3.5 - 0.06 * (1 - t), 0.9)
    p_bot = lambda t: (s * 1.32 * t, TIP_Y + 0.55 * t, BASE_Z + 0.14)
    for k in range(6):
        t = (k + 0.5) / 6.0
        lb.tube([p_top(t), p_bot(t)], 0.035, RED, seg=5)
    lb.tube([(0, TIP_Y, BASE_Z + 0.14), (s * 1.32, TIP_Y + 0.55, BASE_Z + 0.14)], 0.05, GOLD, seg=6)
    # Pflugschar (dicke Platte) unter der Kante
    quad_ = [(0, TIP_Y - 0.02), (s * 1.36, TIP_Y + 0.55), (s * 1.3, TIP_Y + 0.65), (0, TIP_Y + 0.12)]
    lb.prism(quad_, 0.02, BASE_Z + 0.12, GRAPHITE)
    for k in range(5):
        t = 0.1 + k * 0.2
        lb.ell((s * 1.3 * t, TIP_Y + 0.55 * t + 0.02, BASE_Z + 0.19), (0.15, 0.11, 0.06 + 0.02 * random.random()), SNOW, seg=7, rings=4)
lb.tube([(0, -3.55, 0.92), (0, TIP_Y, BASE_Z + 0.16)], 0.045, GOLD, seg=6)

# Umlauf
for s in (-1, 1):
    span_box(lb, s * 0.55, s * 1.38, -3.3, 2.0, 1.34, 1.42, BLACK)
    span_box(lb, s * 1.34, s * 1.4, -3.3, 2.0, 1.22, 1.36, RED)
    span_box(lb, s * 1.4, s * 1.41, -3.3, 2.0, 1.3, 1.33, GOLD)
    for y in (-2.4, -0.9, 0.6):
        lb.box((s * 0.75, y, 1.2), (0.4, 0.1, 0.28), GRAPHITE)
    icicles(lb, s * 1.38, -3.2, 1.9, 1.22, 12)
    lb.box((s * 1.05, -2.0, 1.46), (0.42, 1.4, 0.07), SNOW, ch=0.035)

# Kessel, Rauchkammer
lb.cyl((0, -0.35, BZ), BR, 4.7, BLACK, rot=ALONG_Y, seg=18, caps=False)
lb.cyl((0, -3.02, BZ), 0.75, 0.66, GRAPHITE, rot=ALONG_Y, seg=18)
lb.cyl((0, -3.37, BZ), 0.62, 0.06, BLACK, rot=ALONG_Y, seg=18)
lb.tube([(x, -3.4, z) for x, z in circle(18, 0.63, 0, BZ)], 0.045, GOLD, seg=5, cyclic=True)
lb.tube([(x, -3.4, z) for x, z in circle(14, 0.4, 0, BZ)], 0.018, BRASS, seg=4, cyclic=True)
lb.cyl((0, -3.45, BZ), 0.1, 0.08, GOLD, rot=ALONG_Y, seg=10)
text(lb, '24', 0.24, (0, -3.401, BZ - 0.26), GOLD, '-y', bold=0.02)
for y, r in ((1.9, BR), (0.55, BR), (-0.85, BR), (-2.15, BR), (-2.69, 0.75), (-3.33, 0.75)):
    lb.tube([(x, y, z) for x, z in circle(18, r + 0.01, 0, BZ)], 0.032, GOLD, seg=4, cyclic=True)
lb.box((0, -2.95, 1.4), (1.0, 0.6, 0.36), BLACK, ch=0.05)    # Rauchkammersattel
lb.box((0, -0.35, 1.32), (0.7, 4.6, 0.3), BLACK)
# Handläufe
for s in (-1, 1):
    x = s * (BR + 0.1)
    lb.tube([(x, 1.9, 2.36), (x, -2.6, 2.36), (s * 0.55, -3.36, 2.52)], 0.022, BRASS, seg=5)
    for y in (1.5, 0.1, -1.4, -2.55):
        lb.tube([(s * 0.66, y, 2.34), (x, y, 2.36)], 0.016, BRASS, seg=4)

# Schornstein, Dome
CH_Y = -2.98
lb.lathe([(0.34, 2.78), (0.24, 2.9), (0.19, 3.0), (0.21, 3.3), (0.37, 3.56)], BLACK, seg=16, M=T(0, CH_Y, 0))
lb.lathe([(0.37, 3.56), (0.4, 3.62), (0.4, 3.7), (0.33, 3.73)], GOLD, seg=16, M=T(0, CH_Y, 0), smooth=False)
lb.lathe([(0.33, 3.73), (0.27, 3.72), (0.2, 3.5), (0.0, 3.5)], '#0b0b10', seg=16, M=T(0, CH_Y, 0), smooth=False)
lb.tube([(x, y + CH_Y, 3.0) for x, y in circle(14, 0.2)], 0.025, GOLD, seg=4, cyclic=True)
lb.lathe([(0.4, 2.74), (0.34, 2.9), (0.3, 3.05), (0.2, 3.17), (0.0, 3.2)], RED, seg=14, M=T(0, -1.5, 0))     # Sanddom
lb.tube([(x, y - 1.5, 2.88) for x, y in circle(14, 0.36)], 0.025, GOLD, seg=4, cyclic=True)
lb.lathe([(0.46, 2.72), (0.38, 2.88), (0.36, 3.12), (0.28, 3.3), (0.14, 3.4), (0.0, 3.42)], BRASS, seg=16, M=T(0, 0.05, 0))   # Dampfdom
lb.tube([(x, y + 0.05, 2.9) for x, y in circle(14, 0.38)], 0.025, GOLD, seg=4, cyclic=True)
lb.ell((0, 0.05, 3.45), (0.07, 0.07, 0.08), GOLD, seg=8, rings=5)
for y, s_ in ((0.9, 1.0), (-0.75, 0.8), (-2.45, 0.7), (1.55, 0.9)):
    lb.ell((0, y, 2.8), (0.33 * s_, 0.36 * s_, 0.055), SNOW, seg=10, rings=5)
# Glockenjoch
for s in (-1, 1):
    lb.tube([(s * 0.24, -0.75, 2.76), (s * 0.2, -0.75, 3.24)], 0.025, IRON, seg=5)
lb.tube([(-0.22, -0.75, 3.24), (0.22, -0.75, 3.24)], 0.022, IRON, seg=5)
bell = B()
bell.lathe([(0.0, 3.02), (0.17, 3.0), (0.18, 3.02), (0.14, 3.05), (0.11, 3.15), (0.06, 3.19), (0.0, 3.2)], GOLD, seg=12, M=T(0, -0.75, 0))
bell.cyl((0, -0.75, 3.215), 0.02, 0.05, IRON, seg=5)
bell.ell((0, -0.75, 2.99), (0.03, 0.03, 0.04), IRON, seg=6, rings=4)
bell.obj('bell', pivot=(0, -0.75, 3.24), parent=loco)
# Pfeife
wh = B()
WY = 1.0
wh.cyl((0, WY, 2.86), 0.035, 0.14, BRASS, seg=8)
wh.cyl((0, WY, 3.04), 0.075, 0.22, GOLD, seg=10)
wh.cyl((0, WY, 3.17), 0.09, 0.03, BRASS, seg=10)
wh.ell((0, WY, 3.21), (0.04, 0.04, 0.045), GOLD, seg=8, rings=4)
wh.tube([(0.03, WY, 2.86), (0.2, WY + 0.15, 2.86)], 0.012, BRASS, seg=4)
wh.obj('whistle', pivot=(0, WY, 2.8), parent=loco)

# Stirnlampe
lb.box((0, -3.34, 2.8), (0.34, 0.3, 0.12), IRON)
HL_Z = 3.04
lb.cyl((0, -3.37, HL_Z), 0.25, 0.4, RED, rot=ALONG_Y, seg=14)
lb.tube([(x, -3.58, z) for x, z in circle(14, 0.24, 0, HL_Z)], 0.035, GOLD, seg=5, cyclic=True)
lb.box((0, -3.34, HL_Z + 0.27), (0.2, 0.26, 0.08), BLACK, ch=0.02)
lb.box((0, -3.34, HL_Z + 0.32), (0.3, 0.36, 0.06), SNOW, ch=0.028)
hl = B()
hl.lathe([(0.215, 0.0), (0.14, 0.04), (0.0, 0.06)], (1, 1, 1), 'headlight', seg=14, M=T(0, -3.575, HL_Z) @ ALONG_Y)
hl.obj('headlight', pivot=(0, -3.58, HL_Z), parent=loco)

# Zylinder, Gleitbahnen
for s in (-1, 1):
    lb.cyl((s * 1.07, -2.85, 0.66), 0.25, 0.72, BLACK, rot=ALONG_Y, seg=12)
    for y in (-3.2, -2.5):
        lb.cyl((s * 1.07, y, 0.66), 0.27, 0.07, GOLD, rot=ALONG_Y, seg=12)
    lb.box((s * 0.88, -2.85, 1.0), (0.5, 0.5, 0.3), BLACK, ch=0.04)
    lb.cyl((s * 1.07, -2.2, 0.66), 0.04, 0.6, STEEL, rot=ALONG_Y, seg=6)
    lb.box((s * 1.07, -1.9, 0.66), (0.1, 0.2, 0.18), GRAPHITE)

# Führerhaus  (y = 2.0 .. 4.15)
CY0, CY1, CW = 2.0, 4.15, 1.38
span_box(lb, -CW, CW, CY0, CY1, 1.24, 1.42, BLACK)
cab_win = []
for s in (-1, 1):
    holes = [(2.35, 3.65, 2.35, 3.15)]
    for fa, fb, za, zb in wall_cells(CY0, CY1, 1.42, 3.4, holes):
        span_box(lb, s * (CW - 0.1), s * CW, fa, fb, za, zb, RED)
    # Fensterrahmen, Zierlinien
    for z in (2.31, 3.19):
        span_box(lb, s * CW, s * (CW + 0.04), 2.29, 3.71, z - 0.04, z + 0.04, GOLD)
    for y in (2.33, 3.0, 3.67):
        span_box(lb, s * CW, s * (CW + 0.035), y - 0.04, y + 0.04, 2.35, 3.15, GOLD)
    for z in (1.55, 2.2):
        span_box(lb, s * CW, s * (CW + 0.012), CY0 + 0.08, CY1 - 0.08, z - 0.015, z + 0.015, GOLD)
    lb.box((s * (CW + 0.06), 3.0, 2.26), (0.14, 1.45, 0.05), BLACK)
    lb.box((s * (CW + 0.06), 3.0, 2.3), (0.13, 1.35, 0.05), SNOW, ch=0.022)
    text(lb, 'PolarXpress', 0.36, (s * (CW + 0.004), 3.07, 1.87), GOLD, '+x' if s > 0 else '-x', maxw=1.95, bold=0.015)
    # Einstieg
    for z, w in ((0.9, 0.24), (0.52, 0.3)):
        lb.box((s * 1.28, 3.75, z), (w, 0.5, 0.06), GRAPHITE)
    lb.tube([(s * 1.4, 3.52, 0.52), (s * 1.38, 3.52, 1.35)], 0.022, IRON, seg=4)
    lb.tube([(s * 1.4, 4.1, 1.45), (s * 1.4, 4.1, 2.9)], 0.022, BRASS, seg=5)
# Stirnwand mit runden Fenstern, Rückwand mit Durchgang
lb.box((0, CY0 + 0.05, 2.41), (2 * CW - 0.2, 0.1, 1.98), RED)
for s in (-1, 1):
    span_box(lb, s * 0.55, s * (CW - 0.1), CY1 - 0.1, CY1, 1.42, 3.4, RED)
span_box(lb, -0.55, 0.55, CY1 - 0.1, CY1, 3.0, 3.4, RED)
# Fenster (leuchten warm): seitlich, vorn rund, hinten
gl = B()
for s in (-1, 1):
    pts = [(s * (CW - 0.05), 2.35, 2.35), (s * (CW - 0.05), 3.65, 2.35), (s * (CW - 0.05), 3.65, 3.15), (s * (CW - 0.05), 2.35, 3.15)]
    gl.quad(*(pts if s > 0 else pts[::-1]), (1, 1, 1), 'window')
    gl.prism(circle(14, 0.22, s * 0.99, 2.98), -(CY0), -(CY0 - 0.015), (1, 1, 1), 'window', M=XZ, bottom=False)
    lb.tube([(x, CY0 - 0.025, z) for x, z in circle(14, 0.235, s * 0.99, 2.98)], 0.035, GOLD, seg=5, cyclic=True)
    gl.box((s * 0.92, CY1 + 0.006, 2.65), (0.42, 0.012, 0.55), (1, 1, 1), 'window')
    for z in (2.34, 2.96):
        lb.box((s * 0.92, CY1 + 0.01, z), (0.52, 0.04, 0.06), GOLD)
gl.obj('cab_windows', parent=loco)
span_box(lb, -0.55, 0.55, CY0 + 0.1, CY0 + 0.14, 1.42, 2.6, '#3a1a12')                  # Stehkessel im Führerhaus
lb.box((0, CY0 + 0.16, 1.75), (0.45, 0.03, 0.35), (1, 1, 1), 'shine', ch=0.01)         # Feuerschein


def arch_ring(w, z_eave, rise, thick, n=10):
    """Querschnitt (x, z) eines gewölbten Dachs: außen von rechts nach links, innen zurück."""
    outer = [(w * math.cos(math.pi * i / n), z_eave + rise * math.sin(math.pi * i / n) ** 0.7) for i in range(n + 1)]
    inner = [((w - thick) * math.cos(math.pi * i / n), z_eave - 0.001 + (rise - thick) * math.sin(math.pi * i / n) ** 0.7) for i in range(n, -1, -1)]
    return outer + inner


lb.prism(arch_ring(1.5, 3.38, 0.42, 0.09), -(CY1 + 0.18), -(CY0 - 0.14), BLACK, M=XZ)
for y in (CY0 - 0.05, CY1 - 0.05):    # Giebel der Wölbung
    lb.prism([(-1.37, 3.38), (1.37, 3.38)] + [(1.41 * math.cos(math.pi * i / 10), 3.37 + 0.33 * math.sin(math.pi * i / 10) ** 0.7) for i in range(1, 10)], -(y + 0.1), -y, RED, M=XZ)
for s in (-1, 1):
    lb.tube([(s * 1.5, CY0 - 0.14, 3.39), (s * 1.5, CY1 + 0.18, 3.39)], 0.035, GOLD, seg=5)
    icicles(lb, s * 1.5, CY0, CY1, 3.37, 8)


def roof_snow(b, w, y0, y1, z_eave, rise, ny=10, nx=8, cover=0.86, base=0.05, thick=0.09, m='paint'):
    """Schneedecke auf einem gewölbten Dach (wellige Ränder, ringsum geschlossen)."""
    rows = []
    for j in range(ny + 1):
        y = y0 + (y1 - y0) * j / ny
        cl = cover + 0.07 * math.sin(j * 1.7 + y0) + random.uniform(-0.03, 0.03)
        cr = cover + 0.07 * math.sin(j * 1.1 + 2) + random.uniform(-0.03, 0.03)
        row = []
        for i in range(nx + 1):
            t = i / nx
            u = (1 - t) * cr - t * cl           # x / w von rechts nach links
            a = math.acos(max(-1, min(1, u)))
            zr = z_eave + rise * math.sin(a) ** 0.7
            edge = min(1.0, min(i, nx - i) / 1.2)
            h = 0.032 + (thick * (0.8 + 0.2 * math.sin(j * 2.3 + i))) * edge * (0.45 if j in (0, ny) else 1.0)
            row.append((w * u, y, zr + h))
        rows.append(row)
    vs = [p for r in rows for p in r]
    fs = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            fs.append((a, a + nx + 1, a + nx + 2, a + 1))
    b.add(vs, fs, SNOW, m, smooth=True)
    for j, row in ((0, rows[0]), (ny, rows[-1])):
        low = [(x, y, z_eave + rise * math.sin(math.acos(max(-1, min(1, x / w)))) ** 0.7 - 0.01) for x, y, z in row]
        for i in range(nx):
            q = [row[i], low[i], low[i + 1], row[i + 1]]    # Stirnseite
            if j == 0: q = q[::-1]
            b.add(q, [(0, 1, 2, 3)], SNOW, m)


roof_snow(lb, 1.5, CY0 - 0.1, CY1 + 0.14, 3.38, 0.42, ny=5)
coupler(lb, 4.4, 1, 0.9)
span_box(lb, -1.1, 1.1, 4.12, 4.25, 0.8, 1.1, RED)
span_box(lb, -0.5, 0.5, 4.15, 4.4, 1.28, 1.34, GRAPHITE)     # Übergangsblech zum Tender
span_box(lb, -0.6, 0.6, 2.1, 4.2, 0.72, 1.28, BLACK)
# Schleppachse unter dem Führerhaus: Verkleidung
lb.obj('body_loco', parent=loco)

# Räder
DR = 0.62
CRANK = 0.27
pins = ((0.0, -CRANK), (CRANK, 0.0))      # links (+X): Zapfen unten; rechts (-X): 90° versetzt (nach hinten)
drive = wheel_axle('wheel_loco_drive1', loco, -1.55, DR, spokes=10, seg=18, pins=pins)
for i, f in ((2, 0.2), (3, -1.15)):
    linked(drive, f'wheel_loco_drive{i}', loco).location = (0, -f, DR)
pilot = wheel_axle('wheel_loco_pilot', loco, -2.95, 0.34, spokes=6, seg=12)
linked(pilot, 'wheel_loco_trail', loco).location = (0, 3.15, 0.34)
for s, name, off in ((1, 'rod_left', pins[0]), (-1, 'rod_right', pins[1])):
    rb = B()
    ya, yb = -1.55 + off[0], 1.15 + off[0]
    z = DR + off[1]
    rb.box((s * 0.94, (ya + yb) / 2, z), (0.045, yb - ya, 0.09), STEEL)
    for y in (-1.55, -0.2, 1.15):
        rb.cyl((s * 0.945, y + off[0], z), 0.095, 0.06, STEEL, rot=ALONG_X, seg=10)
        rb.cyl((s * 0.985, y + off[0], z), 0.04, 0.025, GOLD, rot=ALONG_X, seg=6)
    rb.obj(name, pivot=(s * 0.94, -0.2 + off[0], z), parent=loco)

empty('smoke_point', (0, CH_Y, 3.78), parent=loco)
empty('whistle_point', (0, WY, 3.24), parent=loco)
empty('light_point', (0, -3.68, HL_Z), parent=loco)
empty('driver_spot', (0.6, 3.2, 1.42), parent=loco)
empty('coupler_front_loco', (0, -4.4, 0.62), parent=loco)
empty('coupler_back_loco', (0, 4.4, 0.62), parent=loco)

# =====================================================================================================================
#  Tender
# =====================================================================================================================
tender = root('tender')
tb = B()
span_box(tb, -0.65, 0.65, -2.15, 2.15, 0.66, 0.96, BLACK)
span_box(tb, -1.38, 1.38, -2.12, 2.12, 0.94, 1.06, BLACK)
for s in (-1, 1):
    span_box(tb, s * 1.38, s * 1.4, -2.12, 2.12, 0.98, 1.02, GOLD)
    # Kasten
    span_box(tb, s * 1.2, s * 1.34, -1.95, 2.0, 1.06, 2.3, RED)
    for z in (1.18, 2.14):
        span_box(tb, s * 1.34, s * 1.355, -1.8, 1.85, z - 0.018, z + 0.018, GOLD)
    for y in (-1.8, 1.85):
        span_box(tb, s * 1.34, s * 1.355, y - 0.018, y + 0.018, 1.18, 2.14, GOLD)
    text(tb, 'PolarXpress', 0.4, (s * 1.343, 0.02, 1.66), GOLD, '+x' if s > 0 else '-x', maxw=2.5, bold=0.015)
    tb.box((s * 1.28, 0.02, 2.38), (0.2, 4.05, 0.16), BLACK, ch=0.03)
    tb.box((s * 1.28, 0.02, 2.48), (0.18, 3.9, 0.07), SNOW, ch=0.032)
    icicles(tb, s * 1.37, -1.9, 1.9, 2.3, 10)
    for y in (-1.5, 1.5):   # Drehgestellwangen
        tb.box((s * 0.93, y, 0.5), (0.07, 1.3, 0.14), GRAPHITE)
        for dy in (-0.45, 0.45):
            tb.box((s * 0.95, y + dy * 0.92, 0.35), (0.08, 0.18, 0.16), IRON)
span_box(tb, -1.2, 1.2, 1.86, 2.0, 1.06, 2.3, RED)        # Rückwand
span_box(tb, -1.34, 1.34, 1.9, 2.06, 2.3, 2.46, BLACK)
span_box(tb, -1.2, 1.2, -1.95, -1.82, 1.06, 1.7, BLACK)   # niedrige Vorderwand zum Führerhaus
span_box(tb, -1.2, 1.2, -1.82, 1.86, 1.8, 1.9, '#0d0d12')
tb.ell((0, 2.04, 1.75), (0.14, 0.05, 0.14), (1, 0.25, 0.2), 'shine', seg=10, rings=6)
tb.tube([(x, 2.04, z) for x, z in circle(12, 0.16, 0, 1.75)], 0.025, GOLD, seg=4, cyclic=True)
COAL = ['#15151b', '#202029', '#2b2c38', '#101015']
OCT = [(1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
OCT_F = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
for i in range(110):
    x = random.uniform(-1.05, 1.05); y = random.uniform(-1.76, 1.7)
    h = 1.94 + 0.48 * max(0.0, 1 - (x / 1.2) ** 2) * max(0.0, 1 - (y / 2.0) ** 2)
    r = random.uniform(0.13, 0.23)
    M = T(x, y, h) @ R(random.uniform(0, 90), 'Z') @ R(random.uniform(-30, 30), 'X')
    tb.add([(p[0] * r * random.uniform(0.7, 1.2), p[1] * r * random.uniform(0.7, 1.2), p[2] * r * 0.7) for p in OCT], OCT_F, random.choice(COAL), M=M)
tb.prism([(-1.2, -1.82), (1.2, -1.82), (1.2, 1.86), (-1.2, 1.86)], 1.9, 1.92, '#101015', bottom=False)
for x, y in ((-0.4, 0.9), (0.5, -0.3), (-0.2, -1.1)):
    tb.ell((x, y, 2.36), (0.22, 0.28, 0.05), SNOW, seg=8, rings=4)
coupler(tb, 2.3, 1, 0.8)
coupler(tb, -2.3, -1, 0.8)
tb.obj('body_tender', parent=tender)
tw = wheel_axle('wheel_tender_1', tender, -1.95, 0.32, spokes=0, seg=12)
for i, f in ((2, 1.05), (3, -1.05), (4, -1.95)):
    linked(tw, f'wheel_tender_{i}', tender).location = (0, -f, 0.32)
empty('coupler_front_tender', (0, -2.3, 0.62), parent=tender)
empty('coupler_back_tender', (0, 2.3, 0.62), parent=tender)

# =====================================================================================================================
#  Wagen  (Aufbau y = -4.4 .. 4.4, offene Plattformen bis ±5.4; Boden z = 0.8)
# =====================================================================================================================
FL = 0.8                    # Boden-Oberkante
XI, XM, XO = 1.5, 1.55, 1.62    # innen, Schichtgrenze, außen
YE, YEI = 4.4, 4.3          # Stirnwand außen/innen
CPL = 5.4                   # Kupplungsebene = Ende der Plattform
RAILY, RAILX, RAILH = 5.31, 1.43, 1.0   # Stirngeländer (y), Seitengeländer (x), Handlaufhöhe über dem Boden
DOOR_W, DOOR_H = 1.1, 2.2   # Übergangstür
WZ0, WZ1 = FL + 0.8, FL + 1.95
BAYS = (-2.625, -0.875, 0.875, 2.625)     # Fenstermitten (Blender y; negativ = vorne)
WINS = [(c - 0.65, c + 0.65, WZ0, WZ1) for c in BAYS]
SD = [(-4.29, -3.53, FL, FL + 2.15), (3.53, 4.29, FL, FL + 2.15)]     # Seitentüren (Einstieg vom Bahnsteig)
WALL_TOP = 3.2
CREAMW, PANEL, PANEL_D = '#ecd7a8', '#8a5530', '#5e381c'

sh = B()     # Außenhülle (gemeinsam für beide Wagen)
for s in (-1, 1):
    holes = WINS + SD
    for fa, fb, za, zb in wall_cells(-YE, YE, 0.62, 3.3, holes + [(-YE, YE, 1.5, 1.5001)]):
        span_box(sh, s * XM, s * XO, fa, fb, za, zb, RED_D if zb <= 1.501 else RED)
    # Zierleisten außen
    for z, h, col in ((0.7, 0.1, BLACK), (1.46, 0.04, GOLD), (3.1, 0.04, GOLD)):
        for fa, fb, za, zb in wall_cells(-YE, YE, z, z + h, SD):
            span_box(sh, s * XO, s * (XO + 0.015), fa, fb, za, zb, col)
    for c in BAYS:
        for z in (WZ0 - 0.035, WZ1 + 0.035):
            span_box(sh, s * XO, s * (XO + 0.035), c - 0.72, c + 0.72, z - 0.035, z + 0.035, CREAM)
        for y in (c - 0.685, c + 0.685):
            span_box(sh, s * XO, s * (XO + 0.035), y - 0.035, y + 0.035, WZ0, WZ1, CREAM)
        span_box(sh, s * XO, s * (XO + 0.09), c - 0.74, c + 0.74, WZ0 - 0.1, WZ0 - 0.07, GOLD)
        sh.box((s * (XO + 0.05), c, WZ0 - 0.045), (0.09, 1.36, 0.055), SNOW, ch=0.026)
    for y0, y1, z0, z1 in SD:
        for y in (y0 - 0.035, y1 + 0.035):
            span_box(sh, s * XO, s * (XO + 0.03), y - 0.035, y + 0.035, z0, z1, GOLD)
        span_box(sh, s * XO, s * (XO + 0.03), y0 - 0.07, y1 + 0.07, z1, z1 + 0.07, GOLD)
        span_box(sh, s * XM, s * 1.76, y0 - 0.02, y1 + 0.02, 0.68, 0.79, GRAPHITE)      # Schwelle
        span_box(sh, s * 1.52, s * 1.74, y0, y1, 0.3, 0.37, IRON)                       # Trittstufe
        for y in (y0 + 0.05, y1 - 0.05):
            span_box(sh, s * 1.54, s * 1.58, y - 0.02, y + 0.02, 0.37, 0.68, IRON)
        for y in (y0 - 0.1, y1 + 0.1):
            if abs(y) < YE - 0.05:
                sh.tube([(s * 1.68, y, 1.35), (s * 1.68, y, 2.45)], 0.018, BRASS, seg=5)
                for z in (1.35, 2.45):
                    sh.tube([(s * XO, y, z), (s * 1.68, y, z)], 0.014, BRASS, seg=4)
    text(sh, 'PolarXpress', 0.38, (s * (XO + 0.004), 0, 1.2), GOLD, '+x' if s > 0 else '-x', maxw=2.6, bold=0.015)
    for c in (-2.35, 2.35):   # Sternchen neben der Schrift
        star = [(math.cos(math.radians(90 + i * 36)) * (0.14 if i % 2 == 0 else 0.062), math.sin(math.radians(90 + i * 36)) * (0.14 if i % 2 == 0 else 0.062)) for i in range(10)]
        sh.prism(star, 0, 0.014, GOLD, M=T(s * XO, c, 1.18) @ R(90 * s, 'Z') @ XZ, bottom=False)

# Stirnwände (Außenschicht), Eckpfosten, offene Plattformen (Balkone) über der Kupplung
for s in (-1, 1):       # s = Richtung Blender-Y
    for fa, fb, za, zb in wall_cells(-XO, XO, 0.62, 3.3, [(-DOOR_W / 2, DOOR_W / 2, FL, FL + DOOR_H)]):
        span_box(sh, fa, fb, s * (YE - 0.05), s * YE, za, zb, RED)
    for x in (-XO, XO):
        sh.box((x, s * (YE - 0.02), 1.96), (0.09, 0.09, 2.68), BLACK, ch=0.02)
    for x in (-1, 1):
        span_box(sh, x * (DOOR_W / 2), x * (DOOR_W / 2 + 0.05), s * YE, s * (YE + 0.03), FL, FL + DOOR_H, GOLD)
        sh.ell((x * 1.2, s * (YE + 0.04), 2.55), (0.08, 0.05, 0.1), (1, 0.55, 0.3) if s > 0 else (1, 1, 1), 'shine', seg=8, rings=5)
        sh.box((x * 1.2, s * (YE + 0.03), 2.68), (0.2, 0.08, 0.05), BLACK)
    # Boden: Schwelle in der Tür, Bohlen, Übergangszunge in der Mitte bis zur Kupplungsebene
    span_box(sh, -0.62, 0.62, s * (YE - 0.1), s * YE, FL - 0.07, FL - 0.002, STEEL)
    span_box(sh, -1.46, 1.46, s * YE, s * 5.33, FL - 0.16, FL - 0.06, BLACK)
    for k in range(4):
        y = YE + k * 0.235
        span_box(sh, -1.47, 1.47, s * (y + 0.004), s * (y + 0.231), FL - 0.06, FL - 0.002, ['#8f5e32', '#9a6736'][k % 2])
    span_box(sh, -0.55, 0.55, s * 5.34, s * CPL, FL - 0.07, FL - 0.002, STEEL)
    for x in (-1, 1):
        span_box(sh, x * 1.46, x * 1.5, s * YE, s * 5.34, FL - 0.13, FL - 0.02, GOLD)
        # Seitengeländer (in beiden Varianten)
        sh.tube([(x * RAILX, s * (YE + 0.02), FL + RAILH), (x * RAILX, s * RAILY, FL + RAILH)], 0.028, BRASS, seg=5)
        sh.tube([(x * RAILX, s * (YE + 0.02), FL + 0.52), (x * RAILX, s * RAILY, FL + 0.52)], 0.016, IRON, seg=4, caps=False)
        for k in range(1, 4):
            span_box(sh, x * RAILX - 0.014, x * RAILX + 0.014, s * (YE + k * 0.23 - 0.014), s * (YE + k * 0.23 + 0.014), FL, FL + RAILH, IRON)
        # Dachstütze mit Strebe
        sh.tube([(x * RAILX, s * 5.12, FL), (x * RAILX, s * 5.12, 3.24)], 0.026, BRASS, seg=5, caps=False)
        sh.tube([(x * RAILX, s * 5.12, 2.88), (x * RAILX, s * 4.84, 3.2)], 0.015, IRON, seg=4, caps=False)
        sh.ell((x * 1.27, s * 5.2, FL - 0.004), (0.17, 0.11, 0.04), SNOW, seg=7, rings=4)    # Schnee in den Ecken
    icicles(sh, -1.3, s * 5.34, s * 5.33, FL - 0.16, 1)
    for k in range(7):
        x = -1.35 + k * 0.45
        sh.cyl((x, s * 5.31, FL - 0.2), 0.002, 0.08 + 0.05 * (k % 3), '#d6ecff', seg=4, r2=0.017, caps=False)
    # Vordach über der Plattform
    cy0, cy1 = sorted((s * YE, s * 5.2))
    sh.prism(arch_ring(1.52, 3.12, 0.34, 0.06, n=8), -cy1, -cy0, '#2b2d38', M=XZ)
    roof_snow(sh, 1.52, cy0 + (0.03 if s < 0 else 0.1), cy1 - (0.1 if s < 0 else 0.03), 3.12, 0.34, ny=2, nx=6, thick=0.07)
    sh.tube([(1.52 * math.cos(math.pi * i / 8), s * 5.2, 3.115 + 0.34 * math.sin(math.pi * i / 8) ** 0.7) for i in range(9)], 0.026, GOLD, seg=4)
    coupler(sh, s * CPL, s)
    span_box(sh, -0.12, 0.12, s * 4.2, s * 5.3, 0.56, 0.68, IRON)


def end_rail(b, x0, x1):
    """Stück Stirngeländer (hinteres Wagenende, y = +RAILY) von x0 bis x1."""
    b.tube([(x0, RAILY, FL + RAILH), (x1, RAILY, FL + RAILH)], 0.028, BRASS, seg=6)
    for z in (FL + 0.12, FL + 0.52):
        b.tube([(x0, RAILY, z), (x1, RAILY, z)], 0.016, IRON, seg=4, caps=False)
    n = max(1, int(round((x1 - x0) / 0.2)))
    for i in range(1, n):
        x = x0 + (x1 - x0) * i / n
        span_box(b, x - 0.012, x + 0.012, RAILY - 0.012, RAILY + 0.012, FL, FL + RAILH, IRON)


def rail_post(b, x):
    span_box(b, x - 0.03, x + 0.03, RAILY - 0.03, RAILY + 0.03, FL - 0.02, FL + RAILH + 0.03, IRON)
    b.ell((x, RAILY, FL + RAILH + 0.08), (0.05, 0.05, 0.055), GOLD, seg=8, rings=5)


def balcony_variant(closed):
    b = B()
    for x in (-1, 1):
        end_rail(b, *sorted((x * 0.58, x * RAILX)))
        for px in (0.58, RAILX):
            rail_post(b, x * px)
    if closed:   # durchgehendes Geländer mit Kranz und Schleife
        end_rail(b, -0.58, 0.58)
        zc = FL + 0.66
        b.tube([(x, RAILY + 0.045, z) for x, z in circle(14, 0.19, 0, zc)], 0.045, '#2d7a4a', seg=5, cyclic=True)
        for i in range(6):
            a = i * 1.047 + 0.5
            b.ell((math.cos(a) * 0.19, RAILY + 0.095, zc + math.sin(a) * 0.19), (0.028, 0.028, 0.028), '#d8303a', seg=6, rings=4)
        for x in (-1, 1):
            b.tube([(0, RAILY + 0.1, zc - 0.18), (x * 0.11, RAILY + 0.09, zc - 0.14), (x * 0.09, RAILY + 0.09, zc - 0.25), (0, RAILY + 0.1, zc - 0.18)], 0.02, GOLD, seg=4)
        b.ell((0, RAILY + 0.04, FL + RAILH + 0.05), (0.05, 0.05, 0.06), (1, 0.35, 0.25), 'shine', seg=8, rings=5)
    else:        # Übergang: Blech über die Kupplung (überlappt das Gegenstück) und kurze Handläufe
        span_box(b, -0.54, 0.54, 5.28, CPL + 0.12, FL - 0.008, FL + 0.004, '#7d8596')
        for k in range(3):
            span_box(b, -0.5, 0.5, 5.33 + k * 0.06, 5.355 + k * 0.06, FL + 0.004, FL + 0.008, STEEL)
        for x in (-0.58, 0.58):
            b.tube([(x, RAILY, FL + RAILH), (x, CPL, FL + RAILH)], 0.022, BRASS, seg=5)
    return b


# Untergestell, Drehgestelle
span_box(sh, -1.57, 1.57, -YE, YE, 0.66, 0.74, BLACK)
for y in (-0.9, 0.9):
    sh.box((0, y, 0.5), (1.9, 1.2, 0.3), GRAPHITE, ch=0.08)
for yb_ in (-3.4, 3.4):
    for s in (-1, 1):
        sh.box((s * 0.92, yb_, 0.46), (0.07, 1.4, 0.13), GRAPHITE)
        for dy in (-0.5, 0.5):
            sh.box((s * 0.94, yb_ + dy * 0.92, 0.32), (0.08, 0.18, 0.15), IRON)
            sh.cyl((s * 0.99, yb_ + dy * 0.92, 0.31), 0.04, 0.03, GOLD, rot=ALONG_X, seg=6)
    sh.box((0, yb_, 0.57), (1.8, 0.35, 0.16), IRON)

# ---------- Dach (eigener Knoten): Außenhaut, Decke, Stirnbögen, Lampen ----------
rf = B()
N_ARC = 10
RO = [(1.69, 3.24)] + [(1.69 * math.cos(math.pi * i / N_ARC), 3.34 + 0.52 * math.sin(math.pi * i / N_ARC) ** 0.7) for i in range(N_ARC + 1)] + [(-1.69, 3.24)]
CEIL = [(XI * math.cos(math.pi * i / N_ARC), 3.2 + 0.29 * math.sin(math.pi * i / N_ARC) ** 0.8) for i in range(N_ARC + 1)]


def strip(b, prof, y0, y1, col, m='paint', up=True, smooth=True, noise=0.0):
    """Profil [(x, z)] (von +x nach -x) längs Y ziehen; up = Normalen nach außen/oben, sonst nach innen/unten."""
    for (xa, za), (xb, zb) in zip(prof, prof[1:]):
        q = [(xa, y0, za), (xa, y1, za), (xb, y1, zb), (xb, y0, zb)]
        if not up: q = q[::-1]
        c = col(xa, xb) if callable(col) else col
        b.add(q, [(0, 1, 2, 3)], c, m, smooth=smooth)


strip(rf, RO, -4.5, 4.5, '#2b2d38', smooth=False)
strip(rf, CEIL, -YEI, YEI, '#f2e4c4', 'interior', up=False, smooth=True)
# Dachunterseite (Überstand) und Stirnflächen
for s in (-1, 1):
    q = [(s * 1.69, -4.5, 3.24), (s * 1.69, 4.5, 3.24), (s * 1.55, 4.5, 3.24), (s * 1.55, -4.5, 3.24)]
    rf.add(q if s > 0 else q[::-1], [(0, 1, 2, 3)], '#1a1b22')
    rf.tube([(s * 1.7, -4.5, 3.3), (s * 1.7, 4.5, 3.3)], 0.035, GOLD, seg=5)
    icicles(rf, s * 1.71, -4.4, 4.4, 3.27, 22)
for e in (-1, 1):
    rf.prism(RO, -(e * 4.5 + 0.03), -(e * 4.5 - 0.03), RED_D, M=XZ)
    rf.tube([(x * 1.005, e * 4.53, z + 0.01) for x, z in RO], 0.03, GOLD, seg=4)
    # Innenseite des Stirnbogens zwischen Wandoberkante und Decke
    gab = [(-XI, 3.2), (XI, 3.2)] + CEIL[1:-1]
    rf.prism(gab, -max(e * YEI, e * (YEI + 0.04)), -min(e * YEI, e * (YEI + 0.04)), CREAMW, 'interior', M=XZ)
roof_snow(rf, 1.69, -4.46, 4.46, 3.34, 0.52, ny=16, nx=8, cover=0.9, thick=0.11)
for y in (-2.0, 1.6):     # Dachlüfter
    rf.box((0, y, 3.96), (0.34, 0.5, 0.2), '#2b2d38', ch=0.04)
    rf.box((0, y, 4.08), (0.4, 0.58, 0.07), SNOW, ch=0.03)
# Deckenleisten und Lampen
for y in (-3.5, -1.75, 0.0, 1.75, 3.5):
    strip(rf, [(x * 0.995, z - 0.012) for x, z in CEIL], y - 0.05, y + 0.05, PANEL, 'interior', up=False, smooth=False)
for y in BAYS:
    rf.cyl((0, y, 3.47), 0.14, 0.04, BRASS, 'interior', seg=10)
    rf.cyl((0, y, 3.4), 0.016, 0.1, BRASS, 'interior', seg=5, caps=False)
    rf.lathe([(0, 3.18), (0.09, 3.2), (0.13, 3.26), (0.11, 3.33), (0.0, 3.35)], (1, 1, 1), 'shine', seg=10, M=T(0, y, 0))
    rf.tube([(x, y + z, 3.33) for x, z in circle(10, 0.12)], 0.014, BRASS, 'interior', seg=4, cyclic=True)

# ---------- Innenschicht der Wände, Fensterrahmen, Boden (gemeinsam) ----------
fx = B()     # feste Innenausstattung beider Wagen
for s in (-1, 1):
    for fa, fb, za, zb in wall_cells(-YEI, YEI, FL, WALL_TOP, WINS + SD + [(-YEI, YEI, WZ0 - 0.0001, WZ0)]):
        span_box(fx, s * XI, s * XM, fa, fb, za, zb, PANEL if zb <= WZ0 + 1e-3 else CREAMW, 'interior')
    # Täfelung: senkrechte Fugen, Leisten
    y = -3.4
    while y < 3.45:
        span_box(fx, s * (XI - 0.006), s * XI, y - 0.012, y + 0.012, FL + 0.1, WZ0 - 0.1, PANEL_D, 'interior')
        y += 0.35
    span_box(fx, s * (XI - 0.02), s * XI, -3.5, 3.5, FL, FL + 0.1, PANEL_D, 'interior')
    span_box(fx, s * (XI - 0.03), s * XI, -3.5, 3.5, WZ0 - 0.09, WZ0 - 0.04, WOOD_L, 'interior')
    span_box(fx, s * (XI - 0.025), s * XI, -YEI, YEI, 3.02, 3.09, PANEL, 'interior')
    for c in BAYS:
        span_box(fx, s * (XI - 0.07), s * XM, c - 0.69, c + 0.69, WZ0 - 0.045, WZ0 + 0.012, WOOD_L, 'interior')   # Fensterbrett
        span_box(fx, s * (XI - 0.03), s * XI, c - 0.71, c + 0.71, WZ1, WZ1 + 0.07, PANEL, 'interior')
        for y in (c - 0.68, c + 0.68):
            span_box(fx, s * (XI - 0.03), s * XI, y - 0.03, y + 0.03, WZ0, WZ1, PANEL, 'interior')
        span_box(fx, s * XM - s * 0.015, s * XM, c - 0.65, c + 0.65, WZ1 - 0.3, WZ1 - 0.265, PANEL, 'interior')    # Kämpfer
        # Schnee in den Ecken, Vorhänge
        for d in (-1, 1):
            tri = [(0.0, 0.0), (0.24, 0.0), (0.12, 0.05), (0.06, 0.07), (0.0, 0.16)]
            pts = [(c + d * 0.65 - d * a, WZ0 + 0.012 + b_) for a, b_ in tri]
            pts = ccw(pts)
            vs = [(s * 1.545, p, q) for p, q in pts]
            order = list(range(len(vs)))
            fx.add(vs, [order if s < 0 else order[::-1]], SNOW, 'interior')
            # Vorhang als schmale Stoffbahn mit Falten
            y0 = c + d * 0.66
            x0 = s * (XI - 0.045)
            prof = [(0.0, WZ1 + 0.02, 0.2), (0.0, WZ0 + 0.55, 0.15), (0.0, WZ0 + 0.35, 0.07), (0.0, WZ0 + 0.05, 0.13)]
            for (_, za, wa), (_, zb, wb) in zip(prof, prof[1:]):
                for k in range(3):
                    a0, a1 = y0 - d * wa * k / 3, y0 - d * wa * (k + 1) / 3
                    b0, b1 = y0 - d * wb * k / 3, y0 - d * wb * (k + 1) / 3
                    xa = x0 - s * 0.022 * (k % 2); xb = x0 - s * 0.022 * ((k + 1) % 2)
                    q = [(xa, a0, za), (xb, a1, za), (xb, b1, zb), (xa, b0, zb)]
                    n_ = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[0]))
                    if n_.x * s > 0: q = q[::-1]
                    fx.add(q, [(0, 1, 2, 3)], '#a82430' if k % 2 else '#8a1a26', 'interior')
            fx.box((x0 - s * 0.012, y0 - d * 0.035, WZ0 + 0.35), (0.04, 0.09, 0.04), GOLD, 'interior')
        fx.tube([(s * (XI - 0.06), c - 0.74, WZ1 + 0.035), (s * (XI - 0.06), c + 0.74, WZ1 + 0.035)], 0.014, BRASS, 'interior', seg=4)
    for y0, y1, z0, z1 in SD:
        for y in (y0 - 0.03, y1 + 0.03):
            if abs(y) < YEI:
                span_box(fx, s * (XI - 0.025), s * XI, y - 0.03, y + 0.03, z0, z1, PANEL_D, 'interior')
        span_box(fx, s * (XI - 0.025), s * XI, y0, min(y1, YEI), z1, z1 + 0.06, PANEL_D, 'interior')
# Stirnwände innen
for e in (-1, 1):
    for fa, fb, za, zb in wall_cells(-XI, XI, FL, WALL_TOP, [(-DOOR_W / 2, DOOR_W / 2, FL, FL + DOOR_H), (-XI, XI, WZ0 - 0.0001, WZ0)]):
        span_box(fx, fa, fb, e * YEI, e * (YE - 0.05), za, zb, PANEL if zb <= WZ0 + 1e-3 else CREAMW, 'interior')
    for x in (-1, 1):
        span_box(fx, x * DOOR_W / 2, x * (DOOR_W / 2 + 0.07), e * (YEI - 0.025), e * YEI, FL, FL + DOOR_H + 0.07, PANEL_D, 'interior')
    span_box(fx, -DOOR_W / 2, DOOR_W / 2, e * (YEI - 0.025), e * YEI, FL + DOOR_H, FL + DOOR_H + 0.07, PANEL_D, 'interior')
    # Kranz über der Tür, Wandlämpchen
    yk = e * (YEI - 0.045)
    fx.tube([(x, yk, z) for x, z in circle(12, 0.13, 0, 3.17 - 0.04)], 0.035, '#2d7a4a', 'interior', seg=5, cyclic=True)
    for i in range(5):
        a = i * 1.257 + 0.3
        fx.ell((math.cos(a) * 0.13, e * (YEI - 0.085), 3.13 + math.sin(a) * 0.13), (0.022, 0.022, 0.022), '#d8303a', 'interior', seg=6, rings=4)
    for x in (-1.05, 1.05):
        fx.box((x, e * (YEI - 0.02), 2.5), (0.1, 0.04, 0.16), BRASS, 'interior')
        fx.ell((x, e * (YEI - 0.09), 2.58), (0.055, 0.055, 0.075), (1, 1, 1), 'shine', seg=8, rings=5)
# Boden: Dielen und Läufer
npl = 12
for i in range(npl):
    x0, x1 = -XI + 2 * XI * i / npl, -XI + 2 * XI * (i + 1) / npl
    fx.quad((x0 + 0.004, -YEI, FL), (x1 - 0.004, -YEI, FL), (x1 - 0.004, YEI, FL), (x0 + 0.004, YEI, FL), ['#8f5e32', '#9a6736', '#84552c'][i % 3], 'interior')
fx.quad((-XI, -YE, FL - 0.006), (XI, -YE, FL - 0.006), (XI, YE, FL - 0.006), (-XI, YE, FL - 0.006), '#2a1a0e', 'interior')
for e in (-1, 1):   # Boden in den Seiten- und Stirntüren
    span_box(fx, -DOOR_W / 2, DOOR_W / 2, e * YEI, e * (YE - 0.1), FL - 0.05, FL, '#8f5e32', 'interior')
    for s in (-1, 1):
        y0, y1 = (3.53, 4.29) if e > 0 else (-4.29, -3.53)
        span_box(fx, s * XI, s * XM, y0, y1, FL - 0.1, FL, '#6a4224', 'interior')
for k, (w, col) in enumerate(((0.9, GOLD), (0.8, '#9a1f2a'))):
    fx.quad((-w / 2, -4.25, FL + 0.003 + k * 0.002), (w / 2, -4.25, FL + 0.003 + k * 0.002), (w / 2, 4.25, FL + 0.003 + k * 0.002), (-w / 2, 4.25, FL + 0.003 + k * 0.002), col, 'interior')
# Girlande mit Lichtern oben an beiden Seitenwänden
for s in (-1, 1):
    pts = []
    for i in range(41):
        t = i / 40
        pts.append((s * (XI - 0.07), -3.5 + 7.0 * t, 3.0 - 0.1 * math.sin(math.pi * ((t * 4) % 1.0))))
    fx.tube(pts, 0.035, '#1c4a30', 'interior', seg=4)
    for i in range(2, 40, 3):
        x, y, z = pts[i]
        fx.ell((x - s * 0.045, y, z - 0.035), (0.022, 0.022, 0.03), (1, 1, 1), 'shine', seg=6, rings=3)
    for i in (0, 10, 20, 30, 40):
        x, y, z = pts[i]
        fx.ell((x - s * 0.05, y, z), (0.04, 0.05, 0.04), '#d8303a', 'interior', seg=6, rings=4)


# ---------- Sitzbänke ----------
VELVET, VELVET_L = '#245c44', '#2f7254'


def bench(b, s, yb, d):
    """Bank an der Wand s (±1): yb = Rückseite der Lehne, d = Blickrichtung der Sitzenden (Blender-Y)."""
    xa, xb = s * 0.62, s * XI
    span_box(b, xa, xb, yb, yb + d * 0.1, FL, FL + 1.12, WOOD, 'interior')                           # Rückwand
    b.box((s * 1.06, yb + d * 0.05, FL + 1.14), (0.9, 0.13, 0.06), WOOD_L, 'interior')
    span_box(b, s * 0.66, xb, yb + d * 0.1, yb + d * 0.5, FL, FL + 0.34, PANEL_D, 'interior')          # Sitzkasten
    b.box((s * 1.06, yb + d * 0.32, FL + 0.4), (0.88, 0.47, 0.12), VELVET, 'interior', ch=0.045)      # Polster (Oberkante 0.46)
    b.box((s * 1.06, yb + d * 0.13, FL + 0.76), (0.86, 0.09, 0.56), VELVET_L, 'interior', ch=0.04)
    for x in (0.85, 1.27):
        b.ell((s * x, yb + d * 0.178, FL + 0.82), (0.022, 0.012, 0.022), GOLD, 'interior', seg=6, rings=3)
    b.box((s * 0.635, yb + d * 0.3, FL + 0.55), (0.07, 0.42, 0.06), WOOD_L, 'interior')      # Armlehne
    b.box((s * 0.635, yb + d * 0.47, FL + 0.4), (0.05, 0.05, 0.3), WOOD, 'interior')


def mini_mug(b, x, y, z, col, m='interior', r=0.04, h=0.085, cream=True):
    b.cyl((x, y, z + h / 2), r * 0.92, h, col, m, seg=6, r2=r, caps=False)
    b.lathe([(r, h - 0.004), (r - 0.008, h - 0.012), (0, h - 0.012)], '#5a2c16', m, seg=6, M=T(x, y, z))
    b.tube([(x + r * 0.9, y, z + h * 0.8), (x + r * 1.6, y, z + h * 0.6), (x + r * 0.9, y, z + h * 0.25)], 0.009, col, m, seg=3, caps=False)
    if cream:
        b.ell((x, y, z + h - 0.008), (r * 0.7, r * 0.7, 0.022), ICING, m, seg=6, rings=4)


def table_bay(b, s, c, k):
    """Zwei Bänke gegenüber mit Fenstertisch."""
    bench(b, s, c - 0.875, 1)
    bench(b, s, c + 0.875, -1)
    b.box((s * 1.11, c, FL + 0.72), (0.76, 0.5, 0.05), WOOD_L, 'interior')
    b.box((s * 1.11, c, FL + 0.748), (0.5, 0.3, 0.006), '#a82430' if k % 2 else '#f2ead8', 'interior')
    b.cyl((s * 1.15, c, FL + 0.36), 0.045, 0.68, PANEL_D, 'interior', seg=6)
    b.cyl((s * 1.15, c, FL + 0.03), 0.17, 0.04, PANEL_D, 'interior', seg=8)
    # kleine Tischlaterne und Naschzeug
    b.cyl((s * 1.36, c, FL + 0.765), 0.05, 0.025, BRASS, 'interior', seg=8)
    b.cyl((s * 1.36, c, FL + 0.82), 0.032, 0.09, (1, 1, 1), 'shine', seg=6)
    b.cyl((s * 1.36, c, FL + 0.885), 0.045, 0.04, BRASS, 'interior', seg=8, r2=0.01)
    if k % 2:
        mini_mug(b, s * 0.98, c - 0.12, FL + 0.752, '#c8242c')
        mini_mug(b, s * 1.05, c + 0.13, FL + 0.752, '#2d6e4a')
    else:
        b.cyl((s * 1.02, c, FL + 0.762), 0.12, 0.016, ICING, 'interior', seg=10)
        for i in range(4):
            a = i * 1.7
            b.cyl((s * 1.02 + math.cos(a) * 0.055, c + math.sin(a) * 0.055, FL + 0.782), 0.04, 0.02, ['#c8873c', '#a8642a'][i % 2], 'interior', seg=6)


def rack(b, s, y0, y1):
    """Gepäcknetz mit Päckchen über den Fenstern."""
    z = 2.86
    for dx in (0.05, 0.24):
        b.tube([(s * (XI - dx), y0, z), (s * (XI - dx), y1, z)], 0.012, BRASS, 'interior', seg=4)
    y = y0
    while y <= y1 + 0.01:
        b.tube([(s * XI, y, z + 0.07), (s * (XI - 0.03), y, z), (s * (XI - 0.25), y, z - 0.005)], 0.011, BRASS, 'interior', seg=4)
        y += (y1 - y0) / 4


def parcel(b, x, y, z, sx, sy, sz, col, ribbon=None):
    b.box((x, y, z + sz / 2), (sx, sy, sz), col, 'interior')
    if ribbon:
        b.box((x, y, z + sz / 2), (sx + 0.006, 0.035, sz + 0.006), ribbon, 'interior')
        b.box((x, y, z + sz / 2), (0.035, sy + 0.006, sz + 0.008), ribbon, 'interior')


# ---------- Personenwagen ----------
pc = B()
for k, c in enumerate(BAYS):
    for s in (1, -1):
        table_bay(pc, s, c, k + (s > 0))
for s in (1, -1):
    rack(pc, s, -3.4, 3.4)
    for i, y in enumerate((-2.9, -1.6, -0.3, 1.2, 2.5)):
        if (i + (s > 0)) % 2:
            parcel(pc, s * 1.36, y, 2.87, 0.22, 0.5, 0.14, ['#7a4a28', '#2f5e9a', '#8a5a32'][i % 3], '#e8b13a')
        else:
            parcel(pc, s * 1.36, y + 0.1, 2.87, 0.2, 0.24, 0.17, ['#c8242c', '#2d6e4a', '#f0e2c2'][i % 3], ['#e8b13a', '#c8242c'][i % 2 == 0])

# ---------- Kakaowagen ----------
cc = B()
for k, c in enumerate(BAYS[2:]):       # hintere Hälfte: Sitzplätze
    for s in (1, -1):
        table_bay(cc, s, c, k + (s > 0))
for s in (1, -1):
    rack(cc, s, 0.0, 3.4)
    parcel(cc, s * 1.36, 0.9, 2.87, 0.22, 0.45, 0.15, '#7a4a28', '#e8b13a')
    parcel(cc, s * 1.36, 2.4, 2.87, 0.2, 0.24, 0.17, '#c8242c', '#f0e2c2')
# Theke (vordere Hälfte, Seite +X): Front bei x = 0.55, dahinter Platz für die Bedienung
CTX0, CTX1, CTY0, CTY1, CTH = 0.55, 0.95, -3.1, -0.35, 1.05
span_box(cc, CTX0 + 0.03, CTX1 - 0.03, CTY0 + 0.03, CTY1 - 0.03, FL, FL + CTH - 0.05, '#6a3a1e', 'interior')
cc.box(((CTX0 + CTX1) / 2, (CTY0 + CTY1) / 2, FL + CTH - 0.025), (CTX1 - CTX0 + 0.06, CTY1 - CTY0 + 0.06, 0.05), WOOD_L, 'interior', ch=0.015)
span_box(cc, CTX0, CTX1, CTY0, CTY1, FL, FL + 0.1, PANEL_D, 'interior')
for i in range(6):
    y = CTY0 + 0.12 + i * (CTY1 - CTY0 - 0.24) / 6
    w = (CTY1 - CTY0 - 0.24) / 6 - 0.06
    span_box(cc, CTX0 + 0.012, CTX0 + 0.03, y + 0.03, y + 0.03 + w, FL + 0.18, FL + 0.86, '#9a1f2a' if i % 2 else '#f0e2c2', 'interior')
    cc.ell((CTX0 + 0.006, y + 0.03 + w / 2, FL + 0.55), (0.008, 0.06, 0.06), GOLD, 'interior', seg=8, rings=4)
cc.tube([(CTX0 - 0.025, CTY0, FL + 0.93), (CTX0 - 0.025, CTY1, FL + 0.93)], 0.018, BRASS, 'interior', seg=5)
cc.tube([(CTX0 - 0.012, CTY0 + (CTY1 - CTY0) * i / 24, FL + 0.99 - 0.05 * abs(math.sin(math.pi * i / 4))) for i in range(25)], 0.02, '#1c4a30', 'interior', seg=4)
for i in range(1, 6):
    cc.ell((CTX0 - 0.04, CTY0 + (CTY1 - CTY0) * i / 6, FL + 0.99), (0.024, 0.03, 0.024), (1, 1, 1), 'shine', seg=6, rings=4)
TOP = FL + CTH
# Kupferner Kakaokessel
UY = -2.55
cc.cyl((0.77, UY, TOP + 0.03), 0.17, 0.06, IRON, 'interior', seg=12)
cc.lathe([(0.13, 0.06), (0.17, 0.12), (0.17, 0.38), (0.12, 0.47), (0.05, 0.5), (0.0, 0.5)], COPPER, 'interior', seg=14, M=T(0.77, UY, TOP))
for z in (0.14, 0.36):
    cc.tube([(0.77 + x, UY + y, TOP + z) for x, y in circle(14, 0.172)], 0.012, GOLD, 'interior', seg=4, cyclic=True)
cc.ell((0.77, UY, TOP + 0.53), (0.035, 0.035, 0.04), GOLD, 'interior', seg=8, rings=5)
cc.tube([(0.61, UY, TOP + 0.17), (0.52, UY, TOP + 0.17), (0.52, UY, TOP + 0.13)], 0.018, BRASS, 'interior', seg=5)
cc.box((0.54, UY, TOP + 0.21), (0.02, 0.07, 0.015), PANEL_D, 'interior')
for s in (-1, 1):
    cc.tube([(0.77, UY + s * 0.17, TOP + 0.33), (0.77, UY + s * 0.23, TOP + 0.3), (0.77, UY + s * 0.17, TOP + 0.22)], 0.014, GOLD, 'interior', seg=4)
# Tassen, Sahne, Keksglas, Zuckerstangen
for i, col in enumerate(('#c8242c', '#f2ead8', '#2d6e4a', '#2f5e9a', '#c8242c', '#f2ead8')):
    mini_mug(cc, 0.66 + 0.15 * (i % 2), -2.1 + (i // 2) * 0.17, TOP, col, cream=False)
for i in range(3):
    mini_mug(cc, 0.68, -1.45 + i * 0.14, TOP, ['#c8242c', '#2d6e4a', '#f2ead8'][i])
cc.lathe([(0.07, 0.0), (0.13, 0.08), (0.12, 0.085), (0.0, 0.085)], '#2f5e9a', 'interior', seg=10, M=T(0.8, -1.15, TOP))
for i, (dx, dy, dz) in enumerate(((0, 0, 0.12), (0.045, 0.03, 0.095), (-0.04, -0.03, 0.095), (0, 0.01, 0.17))):
    cc.ell((0.8 + dx, -1.15 + dy, TOP + dz), (0.06 - 0.008 * i, 0.06 - 0.008 * i, 0.045), ICING, 'interior', seg=8, rings=5)
cc.cyl((0.76, -0.82, TOP + 0.11), 0.1, 0.22, '#cfe3ea', 'interior', seg=10)
cc.cyl((0.76, -0.82, TOP + 0.235), 0.108, 0.035, '#c8242c', 'interior', seg=10)
for i in range(5):
    a = i * 1.26
    cc.cyl((0.76 + math.cos(a) * 0.095, -0.82 + math.sin(a) * 0.095, TOP + 0.07), 0.035, 0.02, '#b9742f', 'interior', rot=R(90, 'Y') @ R(i * 20, 'X'), seg=7)
cc.cyl((0.74, -0.55, TOP + 0.06), 0.05, 0.12, '#f0e2c2', 'interior', seg=8)
for i in range(4):
    x, y = 0.74 + math.cos(i * 1.57) * 0.025, -0.55 + math.sin(i * 1.57) * 0.025
    cc.tube([(x, y, TOP + 0.08), (x, y, TOP + 0.24), (x + 0.025, y, TOP + 0.27), (x + 0.05, y, TOP + 0.24)], 0.01, '#d8303a' if i % 2 else ICING, 'interior', seg=4)
# Wandbord hinter der Theke mit Vorratsdosen
span_box(cc, 1.24, XI, -3.05, -0.4, FL + 0.48, FL + 0.52, WOOD, 'interior')
span_box(cc, 1.24, XI, -3.05, -0.4, FL + 0.02, FL + 0.1, WOOD, 'interior')
for i in range(8):
    y = -2.9 + i * 0.34
    col = ['#c8242c', '#2d6e4a', '#f0e2c2', '#2f5e9a'][i % 4]
    cc.cyl((1.38, y, FL + 0.52 + 0.1), 0.09, 0.2, col, 'interior', seg=8)
    cc.cyl((1.38, y, FL + 0.52 + 0.215), 0.095, 0.03, GOLD, 'interior', seg=8)
    cc.box((1.37, y, FL + 0.25), (0.2, 0.26, 0.3), ['#8a5a32', '#6a4224', '#a8793f'][i % 3], 'interior', ch=0.012)
# Hängeschild über der Theke
for y in (-2.45, -0.95):
    cc.tube([(0.75, y, 3.36), (0.75, y, 3.07)], 0.007, BRASS, 'interior', seg=4)
cc.box((0.75, -1.7, 2.9), (0.07, 1.8, 0.34), '#26332c', 'interior', ch=0.012)
for z in (2.71, 3.09):
    cc.box((0.75, -1.7, z), (0.09, 1.86, 0.04), WOOD_L, 'interior')
text(cc, 'Heiße Schokolade', 0.2, (0.713, -1.7, 2.9), '#f6efdc', '-x', depth=0.006, m='interior', maxw=1.66)
# Gegenüber: Stehtisch, Tannenbäumchen, Geschenke, Sack
cc.cyl((-1.12, -1.2, FL + 0.55), 0.045, 1.1, PANEL_D, 'interior', seg=6)
cc.cyl((-1.12, -1.2, FL + 0.03), 0.2, 0.05, PANEL_D, 'interior', seg=10)
cc.cyl((-1.12, -1.2, FL + 1.11), 0.3, 0.05, WOOD_L, 'interior', seg=14)
mini_mug(cc, -1.0, -1.12, FL + 1.135, '#c8242c')
mini_mug(cc, -1.2, -1.31, FL + 1.135, '#f2ead8')
TX_, TY_ = -1.14, -2.85
cc.cyl((TX_, TY_, FL + 0.13), 0.14, 0.26, '#a8503a', 'interior', seg=10, r2=0.18)
for k in range(4):
    cc.cyl((TX_, TY_, FL + 0.44 + k * 0.25), 0.33 - k * 0.06, 0.38, '#1f5c3c', 'interior', seg=10, r2=0.015)
cc.ell((TX_, TY_, FL + 1.4), (0.06, 0.06, 0.065), (1, 1, 1), 'shine', seg=6, rings=4)
for i in range(18):
    a = i * 2.4; k = i / 18
    r = 0.3 - 0.22 * k
    cc.ell((TX_ + math.cos(a) * r, TY_ + math.sin(a) * r, FL + 0.42 + k * 0.85), (0.03, 0.03, 0.03), (1, 1, 1) if i % 3 == 0 else ['#d8303a', '#e8b13a'][i % 2], 'shine' if i % 3 == 0 else 'interior', seg=6, rings=4)
parcel(cc, -1.2, -2.3, FL, 0.32, 0.32, 0.26, '#c8242c', '#e8b13a')
parcel(cc, -1.28, -2.0, FL, 0.24, 0.24, 0.18, '#2f5e9a', '#f0e2c2')
parcel(cc, -1.21, -2.3, FL + 0.26, 0.2, 0.2, 0.16, '#2d6e4a', '#c8242c')
cc.lathe([(0, 0), (0.18, 0), (0.24, 0.14), (0.2, 0.4), (0.09, 0.5), (0.12, 0.58), (0, 0.55)], '#b89a68', 'interior', seg=12, M=T(-1.2, -0.45, FL))

# ---------- Schlafwagen (hinter dem Kakaowagen): je Seite drei Stockbetten längs der Wand, unten zum Hineinlegen ----------
# Mitten der Betten (Blender-y; Kopfende hinten = +y). Dieselben Werte stehen in public/js/train.js (BEDS, dort z = -y).
BEDS = (-2.3, 0.0, 2.3)
sl = B()
for k, c in enumerate(BEDS):
    for s in (-1, 1):
        xa, xb = s * 0.66, s * XI
        for z0 in (FL + 0.24, FL + 1.78):                                   # unteres und oberes Bett
            span_box(sl, xa, xb, c - 1.04, c + 1.04, z0, z0 + 0.12, WOOD, 'interior')
            span_box(sl, s * 0.69, s * 1.47, c - 1.0, c + 1.0, z0 + 0.12, z0 + 0.24, '#f2ead8', 'interior')
            sl.box((s * 1.08, c + 0.78, z0 + 0.29), (0.56, 0.34, 0.12), ICING, 'interior', ch=0.05)        # Kissen
            sl.box((s * 1.08, c - 0.3, z0 + 0.27), (0.8, 1.38, 0.09), ['#a82430', '#245c44', '#2f4a86'][(k + (s > 0)) % 3], 'interior', ch=0.04)
            sl.box((s * 1.08, c + 0.42, z0 + 0.29), (0.8, 0.12, 0.09), '#f2ead8', 'interior', ch=0.03)   # Umschlag
        span_box(sl, s * 0.66, s * 0.70, c - 1.0, c + 0.45, FL + 2.02, FL + 2.14, WOOD_L, 'interior')    # Rausfallbrett oben
        for y in (c - 1.07, c + 1.07):                                       # Pfosten und Kopfbretter
            span_box(sl, s * 0.64, s * 0.70, y - 0.03, y + 0.03, FL, FL + 2.2, WOOD_L, 'interior')
        span_box(sl, xa, xb, c + 1.02, c + 1.06, FL + 0.24, FL + 0.8, WOOD, 'interior')
        # Vorhang, am Kopfende zur Seite gerafft
        sl.tube([(s * 0.66, c - 1.04, FL + 1.7), (s * 0.66, c + 1.04, FL + 1.7)], 0.012, BRASS, 'interior', seg=4)
        for i in range(3):
            sl.box((s * (0.665 + 0.012 * (i % 2)), c + 0.98 - i * 0.07, FL + 1.3), (0.03, 0.08, 0.78), '#a82430' if i % 2 else '#8a1a26', 'interior')
        sl.ell((s * 1.4, c + 0.9, FL + 0.98), (0.05, 0.05, 0.06), (1, 1, 1), 'shine', seg=8, rings=5)   # Leselämpchen

# ---------- Seitentüren und Scheiben ----------
doors = {}
for s, side in ((1, 'left'), (-1, 'right')):
    d = B()
    for y0, y1, z0, z1 in SD:
        a, b_ = y0 + 0.005, y1 - 0.005
        wy0, wy1, wz0, wz1 = y0 + 0.15, y1 - 0.15, WZ0 + 0.08, WZ1 - 0.02
        for fa, fb, za, zb in wall_cells(a, b_, z0, z1 - 0.005, [(wy0, wy1, wz0, wz1)]):
            span_box(d, s * 1.565, s * 1.61, fa, fb, za, zb, GREEN_D)
            span_box(d, s * 1.545, s * 1.565, fa, fb, za, zb, PANEL, 'interior')
        for z in (wz0 - 0.025, wz1 + 0.025):
            span_box(d, s * 1.61, s * 1.625, wy0 - 0.045, wy1 + 0.045, z - 0.022, z + 0.022, GOLD)
        for y in (wy0 - 0.022, wy1 + 0.022):
            span_box(d, s * 1.61, s * 1.625, y - 0.022, y + 0.022, wz0, wz1, GOLD)
        span_box(d, s * 1.61, s * 1.62, y0 + 0.12, y1 - 0.12, FL + 0.14, FL + 0.62, '#2a6446')
        hy = y0 + 0.11 if y0 > 0 else y1 - 0.11
        d.ell((s * 1.635, hy, FL + 0.9), (0.03, 0.03, 0.03), GOLD, seg=8, rings=5)
        d.ell((s * 1.53, hy, FL + 0.9), (0.025, 0.03, 0.03), GOLD, 'interior', seg=8, rings=5)
        q = [(s * 1.58, wy0, wz0), (s * 1.58, wy1, wz0), (s * 1.58, wy1, wz1), (s * 1.58, wy0, wz1)]
        pane(d, q)
    doors[side] = d

glass = B()
for s in (-1, 1):
    for y0, y1, z0, z1 in WINS:
        pane(glass, [(s * XM, y0, z0), (s * XM, y1, z0), (s * XM, y1, z1), (s * XM, y0, z1)])

# ---------- Objekte zusammensetzen ----------
car, choco = root('car'), root('chocoCar')
body = sh.obj('body_car', parent=car)
fixed = fx.obj('fitting_car', parent=car)
roof = rf.obj('roof_car', parent=car)
gls = glass.obj('glass_car', parent=car)
pc.obj('interior_car', parent=car)
dl = doors['left'].obj('sidedoor_left_car', parent=car)
dr = doors['right'].obj('sidedoor_right_car', parent=car)
wheels = [wheel_axle('wheel_car_1', car, -3.9, 0.3, spokes=0, seg=12)]
for i, f in ((2, 2.9), (3, -2.9), (4, -3.9)):
    wheels.append(linked(wheels[0], f'wheel_car_{i}', car))
    wheels[-1].location = (0, -f, 0.3)
for src, name in ((body, 'body_choco'), (fixed, 'fitting_choco'), (roof, 'roof_choco'), (gls, 'glass_choco'), (dl, 'sidedoor_left_choco'), (dr, 'sidedoor_right_choco')):
    linked(src, name, choco)
for i, w in enumerate(wheels):
    o = linked(w, f'wheel_choco_{i + 1}', choco); o.location = w.location
cc.obj('interior_choco', parent=choco)
sleeper = root('sleeperCar')
for src, name in ((body, 'body_sleeper'), (fixed, 'fitting_sleeper'), (roof, 'roof_sleeper'), (gls, 'glass_sleeper'), (dl, 'sidedoor_left_sleeper'), (dr, 'sidedoor_right_sleeper')):
    linked(src, name, sleeper)
for i, w in enumerate(wheels):
    o = linked(w, f'wheel_sleeper_{i + 1}', sleeper); o.location = w.location
sl.obj('interior_sleeper', parent=sleeper)

# Balkon-Varianten: ein Netz je Variante, vorne um 180° gedreht (vorne 4 mm tiefer, damit sich die Übergangsbleche nicht überlagern)
rails = {kind: balcony_variant(kind == 'closed').obj(f'balcony_back_{kind}_car', parent=car) for kind in ('open', 'closed')}
for kind, src in rails.items():
    for end, tag, parent in (('front', 'car', car), ('back', 'choco', choco), ('front', 'choco', choco), ('front', 'sleeper', sleeper), ('back', 'sleeper', sleeper)):
        o = linked(src, f'balcony_{end}_{kind}_{tag}', parent)
        if end == 'front':
            o.rotation_euler = (0, 0, math.pi)
            o.location = (0, 0, -0.004)

# Schild außen am Kakaowagen (über den Fenstern)
sg = B()
for s in (-1, 1):
    sg.box((s * (XO + 0.035), 0, 2.94), (0.05, 3.0, 0.3), CREAM)
    for z in (2.78, 3.1):
        span_box(sg, s * XO, s * (XO + 0.075), -1.52, 1.52, z - 0.02, z + 0.02, GOLD)
    text(sg, 'HEISSE SCHOKOLADE', 0.21, (s * (XO + 0.062), 0, 2.94), '#6a2c14', '+x' if s > 0 else '-x', depth=0.012, maxw=2.7, bold=0.02)
    for y in (-1.9, 1.9):
        mx = s * (XO + 0.05)
        sg.cyl((mx, y, 2.9), 0.11, 0.2, '#c8242c', seg=10, r2=0.125)
        sg.tube([(mx, y + 0.11, 2.97), (mx, y + 0.2, 2.92), (mx, y + 0.11, 2.85)], 0.025, '#c8242c', seg=5)
        sg.ell((mx, y, 3.01), (0.09, 0.1, 0.05), ICING, seg=8, rings=5)
        for k in (-1, 1):
            sg.tube([(mx, y + k * 0.04, 3.07), (mx, y + k * 0.07, 3.12), (mx, y + k * 0.03, 3.17)], 0.012, ICING, seg=4)
sg.obj('sign_choco', parent=choco)


ss_ = B()
for s in (-1, 1):
    ss_.box((s * (XO + 0.035), 0, 2.94), (0.05, 2.4, 0.3), CREAM)
    for z in (2.78, 3.1):
        span_box(ss_, s * XO, s * (XO + 0.075), -1.22, 1.22, z - 0.02, z + 0.02, GOLD)
    text(ss_, 'SCHLAFWAGEN', 0.21, (s * (XO + 0.062), 0, 2.94), '#1d2a5a', '+x' if s > 0 else '-x', depth=0.012, maxw=2.1, bold=0.02)
ss_.obj('sign_sleeper', parent=sleeper)


def car_anchors(tag, parent, seat_bays):
    empty(f'door_front_{tag}', (0, -YE, FL), parent=parent)
    empty(f'door_back_{tag}', (0, YE, FL), parent=parent)
    empty(f'coupler_front_{tag}', (0, -CPL, 0.62), parent=parent)
    empty(f'coupler_back_{tag}', (0, CPL, 0.62), parent=parent)
    empty(f'balcony_spot_front_{tag}', (0, -4.85, FL), parent=parent)    # Mitte der Plattform
    empty(f'balcony_spot_back_{tag}', (0, 4.85, FL), parent=parent)
    for s, side in ((1, 'left'), (-1, 'right')):
        for y, end in ((-3.91, 'front'), (3.91, 'back')):
            empty(f'board_{side}_{end}_{tag}', (s * 1.7, y, FL), parent=parent)
    n = 1
    for c in seat_bays:
        for s in (1, -1):
            for d in (1, -1):      # d = 1: Bank vorne in der Nische, Blick nach hinten; d = -1: Blick nach vorne
                e = empty(f'seat_{tag}_{n:02d}', (s * 1.06, c - d * 0.54, FL + 0.46), parent=parent)
                if d > 0: e.rotation_euler = (0, 0, math.pi)
                n += 1


car_anchors('car', car, BAYS)
car_anchors('choco', choco, BAYS[2:])
for i, (x, y, rz) in enumerate(((0.25, -3.9, 0), (-0.25, 0.0, math.pi / 2), (0.2, 3.9, math.pi))):
    e = empty(f'spot_car_{i + 1}', (x, y, FL), parent=car); e.rotation_euler = (0, 0, rz)
for i, (x, y, rz) in enumerate(((-0.65, -1.35, -math.pi / 2), (-0.55, -0.55, math.pi / 2), (0.1, -3.7, 0))):
    e = empty(f'spot_choco_{i + 1}', (x, y, FL), parent=choco); e.rotation_euler = (0, 0, rz)
e = empty('server_spot', (1.22, -1.7, FL), parent=choco); e.rotation_euler = (0, 0, -math.pi / 2)    # schaut zum Gang (-X)
empty('counter_spot', (0.2, -1.7, FL), parent=choco)     # hier steht der Gast
empty('mug_spot', (0.64, -1.7, TOP), parent=choco)       # frische Tasse auf der Theke

# ---------- Tasse für die Hand ----------
mg = B()
mg.lathe([(0.0, 0.0), (0.042, 0.0), (0.05, 0.012), (0.055, 0.11), (0.047, 0.112), (0.044, 0.092)], '#c4242e', seg=14)
mg.lathe([(0.044, 0.092), (0.0, 0.092)], '#5a2c16', seg=14)
mg.tube([(0.05, 0, 0.09), (0.084, 0, 0.085), (0.092, 0, 0.055), (0.08, 0, 0.032), (0.05, 0, 0.028)], 0.011, '#c4242e', seg=6)
mg.tube([(x, y, 0.062) for x, y in circle(14, 0.0535)], 0.007, ICING, seg=4, cyclic=True)
for x, y, rr in ((0.0, 0.0, 0.026), (0.016, 0.012, 0.018), (-0.018, -0.006, 0.017)):
    mg.ell((x, y, 0.096), (rr, rr, rr * 0.6), ICING, seg=7, rings=3)
for x, y in ((0.004, -0.022), (-0.012, 0.02)):
    mg.box((x, y, 0.102), (0.016, 0.016, 0.016), '#ffd8dc', rot=R(30, 'Z') @ R(20, 'X'))
mg.obj('mug')

report('train')
export_q('train')
