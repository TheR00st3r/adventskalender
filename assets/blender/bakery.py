"""Weihnachtsbäckerei von außen -> public/models/bakery.glb. Backsteinhaus mit steilem Lebkuchen-Giebel (First von vorn nach hinten),
Schaufenster mit Auslage und gestreifter Markise, hängende Brezel, großer Außenkamin links. Vorne -Y, Ursprung Boden-Mitte.
Knoten: 'house' (alles Feste), 'door' (Angel links), 'windows', 'shopwindow', 'awning', 'sign' (Drehpunkt = Aufhängung),
'lights' (Lichter/Laterne, Material 'shine'), 'smokeAnchor' (Schornsteinmündung), 'doorAnchor' (vor der Tür am Boden).
Leuchtende Materialien: 'window' (Fenster + Türfenster), 'shopwindow' (Scheibe hinter der Auslage), 'shine' (immer hell).
Aufruf: blender --background --python bakery.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

reset()
random.seed(12)
mat('paint', '#ffffff', 0.9)
mat('window', '#ffcf7a', 0.4)
mat('shopwindow', '#ffd68c', 0.4)
mat('shine', '#ffd98a', 0.3)

MORTAR, STONE, WOOD, WOOD_D, CREAM, SNOW, ICING = '#c9b8a4', '#8a8f9c', '#8a5a32', '#4e3019', '#f0e2c2', '#f4f8ff', '#fbf6ee'
IRON = '#2a2a33'
W, D, H = 2.1, 1.7, 2.5      # halbe Breite, halbe Tiefe, Wandhöhe
ZR, XE, ZE = 4.15, 2.45, 2.35   # Firsthöhe, Traufe (x, z)
SL = (ZR - ZE) / XE

house = B()


# ---------- Baukörper: Steinsockel, Backsteinwände ----------
house.box((0, 0, 0.17), (2 * W + 0.14, 2 * D + 0.14, 0.34), STONE, ch=0.03)
house.box((0, 0, H / 2), (2 * W, 2 * D, H), MORTAR)
# Aussparungen: Schaufenster, Tür (vorn), Fenster (rechts/hinten)
SX, SW = -0.8, 2.0      # Schaufenster Mitte/Breite
DX, DW, DH, DZ = 1.15, 1.0, 1.86, 0.08
bricks(house, (-W, -D, 0.34), (1, 0, 0), 2 * W, 0.34, H,
       holes=[(SX - SW / 2 - 0.1 + W, SX + SW / 2 + 0.1 + W, 0.66, 2.04), (DX - DW / 2 - 0.1 + W, DX + DW / 2 + 0.1 + W, 0, 2.04)])
bricks(house, (W, -D, 0.34), (0, 1, 0), 2 * D, 0.34, H, holes=[(1.32, 2.08, 1.02, 1.86)])
bricks(house, (W, D, 0.34), (-1, 0, 0), 2 * W, 0.34, H, holes=[(1.07, 1.83, 1.02, 1.86), (2.37, 3.13, 1.02, 1.86)])
bricks(house, (-W, D, 0.34), (0, -1, 0), 2 * D, 0.34, H)
for sx in (-1, 1):   # Eckbalken
    for sy in (-1, 1):
        house.box((sx * W, sy * D, H / 2 + 0.17), (0.15, 0.15, H - 0.34), WOOD_D, ch=0.02)
house.box((0, 0, H), (2 * W + 0.16, 2 * D + 0.16, 0.12), WOOD_D, ch=0.02)

# ---------- Giebel (vorn und hinten): Putz mit Fachwerk ----------
gable = [(-W, H), (W, H), (W, ZE + (XE - W) * SL), (0, ZR - 0.02), (-W, ZE + (XE - W) * SL)]
house.prism(gable, D - 0.1, D, CREAM, M=XZ)           # vorn: y von -D bis -D+0.1
house.prism(gable, -D, -D + 0.1, CREAM, M=XZ)         # hinten
for sy in (-1, 1):
    y = sy * (D + 0.012)
    for sx in (-1, 1):
        house.tube([(sx * 1.5, y, H), (sx * 0.45, y, H + 0.97)], 0.045, WOOD_D, seg=4, smooth=False)
        house.box((sx * 1.55, y, H + 0.25), (0.09, 0.05, 0.42), WOOD_D)
    house.box((0, y, H + 1.05), (1.2, 0.05, 0.09), WOOD_D)
    house.box((0, y, H + 1.4), (0.09, 0.05, 0.62), WOOD_D)

# ---------- Dach: Schindelreihen in Schokoladenbraun, weiße Zuckerguss-Kanten, Schnee ----------
YF, YB = -D - 0.32, D + 0.25
ang = math.degrees(math.atan(SL))
SLEN = math.hypot(XE, ZR - ZE)
TILE = ['#6b3a24', '#7a442a', '#5e3220', '#834b2c']
for s in (-1, 1):
    Mx = T(0, 0, ZR) @ R(s * ang, 'Y')        # lokal: x läuft die Dachschräge hinab (s = Seite)
    house.box((0, 0, 0), (SLEN, YB - YF, 0.09), '#4a2718', rot=None, M=Mx @ T(s * SLEN / 2, (YF + YB) / 2, -0.045))
    rows, cols = 9, 13
    for r in range(rows):
        x = SLEN - (r + 0.5) * SLEN / rows
        for c in range(cols + 1):
            w = (YB - YF) / cols
            y0 = max(YF, YF + (c - (r % 2) * 0.5) * w); y1 = min(YB, YF + (c + 1 - (r % 2) * 0.5) * w)
            if y1 - y0 < 0.05: continue
            # Schindel: nur Oberseite und sichtbare Unterkante (spart gegenüber ganzen Quadern gut zwei Drittel)
            M = Mx @ T(s * x, (y0 + y1) / 2, 0.018) @ R(s * -4.5, 'Y')
            hl, hw = SLEN / rows / 2 + 0.03, (y1 - y0) / 2 - 0.007
            col_ = random.choice(TILE)
            top = [(-hl, -hw, 0.016), (hl, -hw, 0.016), (hl, hw, 0.016), (-hl, hw, 0.016)]
            house.add(top, [(0, 1, 2, 3)], col_, M=M)
            e = s * hl
            edge = [(e, -hw * s, -0.016), (e, hw * s, -0.016), (e, hw * s, 0.016), (e, -hw * s, 0.016)]
            house.add(edge, [(0, 1, 2, 3)], '#3c1e12', M=M)
    # Schneehaube: von oben bis zu einer welligen Kante
    NU, NV = 7, 26
    grid = []
    for j in range(NV + 1):
        y = YF + 0.03 + (YB - YF - 0.06) * j / NV
        lim = SLEN * (0.52 + 0.09 * math.sin(j * 0.55 + s) + 0.035 * math.sin(j * 1.3 + 1))
        row = []
        for i in range(NU + 1):
            t = i / NU
            th = 0.05 + 0.075 * math.sin(math.pi * min(1.0, t * 0.9 + 0.1)) ** 0.5 if i < NU else 0.022
            if j in (0, NV): th *= 0.55
            row.append(tuple(Mx @ Vector((s * lim * t, y, th + 0.012))))
        grid.append(row)
    vs = [p for row in grid for p in row]
    fs = []
    for j in range(NV):
        for i in range(NU):
            a = j * (NU + 1) + i; q = (a, a + 1, a + NU + 2, a + NU + 1)
            fs.append(q if s > 0 else q[::-1])
    house.add(vs, fs, SNOW, smooth=True)
    for y_end, rows_ in ((0, grid[0]), (NV, grid[-1])):   # Stirnseiten der Schneehaube schließen
        base = [tuple(Mx @ Vector((Vector(Mx.inverted() @ Vector(p)).x, Vector(Mx.inverted() @ Vector(p)).y, 0.0))) for p in rows_]
        for i in range(NU):
            q = (rows_[i], base[i], base[i + 1], rows_[i + 1])
            if (s > 0) != (y_end == 0): q = q[::-1]
            house.quad(*q, SNOW)
    # Ortgang (Stirnbrett) vorn und hinten mit Zuckerguss-Bögen
    for y in (YF, YB):
        house.box((0, 0, 0), (SLEN + 0.04, 0.07, 0.16), WOOD_D, M=Mx @ T(s * SLEN / 2, y, -0.05))
        yo = y + (-0.045 if y < 0 else 0.045)
        n = 11
        pts = []
        for i in range(n):
            for k in range(5):
                t = (i + k / 4) / n
                pts.append(tuple(Mx @ Vector((s * SLEN * t, yo, -0.045 - 0.07 * math.sin(math.pi * k / 4)))))
        house.tube(pts, 0.024, ICING, seg=5)
        for i in range(1, n + 1):
            house.ell(tuple(Mx @ Vector((s * SLEN * i / n, yo, 0.01))), (0.035, 0.03, 0.035), ['#c4262e', '#2e8a55'][i % 2], seg=8, rings=5)
    # Traufe: Schneewulst und Eiszapfen
    for i in range(14):
        y = YF + 0.12 + i * (YB - YF - 0.24) / 13
        house.ell((s * (XE - 0.03), y, ZE + 0.055), (0.12, 0.17, 0.065 + 0.02 * random.random()), SNOW, seg=8, rings=5)
        if i % 2 == 0 or random.random() < 0.4:
            ln = 0.1 + random.random() * 0.18
            house.cyl((s * (XE + 0.04), y + 0.04, ZE - 0.05 - ln / 2), 0.002, ln, '#cfeaff', seg=5, r2=0.022, caps=False)
house.tube([(0, YF - 0.02 + i * (YB - YF + 0.04) / 10, ZR + 0.07 + 0.012 * math.sin(i * 2.1)) for i in range(11)], 0.11, SNOW, seg=8)
for y in (YF, YB):   # Spitze: Lebkuchenstern
    star = [(math.cos(math.radians(90 + i * 36)) * (0.17 if i % 2 == 0 else 0.08), math.sin(math.radians(90 + i * 36)) * (0.17 if i % 2 == 0 else 0.08)) for i in range(10)]
    house.prism(star, -0.025, 0.025, '#f0c040', M=T(0, y, ZR + 0.27) @ XZ)

# ---------- Außenkamin links ----------
CH = [(-2.46, -2.0, -0.25, 0.85, 0.0, 2.05), (-2.5, -2.02, 0.02, 0.62, 2.05, 4.85)]   # x0, x1, y0, y1, z0, z1
for x0, x1, y0, y1, z0, z1 in CH:
    house.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), MORTAR)
    za = max(z0, 0.0)
    bricks(house, (x0, y0, za), (1, 0, 0), x1 - x0, za, z1, bw=0.22)
    bricks(house, (x0, y1, za), (0, -1, 0), y1 - y0, za, z1, bw=0.22)
    bricks(house, (x1, y1, za), (-1, 0, 0), x1 - x0, za, z1, bw=0.22)
    bricks(house, (x1, y0, za), (0, 1, 0), y1 - y0, za, z1, bw=0.22)
house.box((-2.23, 0.3, 2.08), (0.56, 1.18, 0.1), STONE, ch=0.03)
house.box((-2.23, 0.3, 2.16), (0.52, 1.08, 0.08), SNOW, ch=0.035)
house.box((-2.26, 0.32, 4.91), (0.64, 0.76, 0.13), STONE, ch=0.03)
house.box((-2.26, 0.32, 5.0), (0.6, 0.72, 0.07), SNOW, ch=0.03)
for y in (0.14, 0.5):
    house.cyl((-2.26, y, 5.13), 0.11, 0.26, '#b86a42', seg=10, r2=0.085, caps=False)
    house.cyl((-2.26, y, 5.24), 0.075, 0.015, '#17100c', seg=10)
empty('smokeAnchor', (-2.26, 0.32, 5.3))

# ---------- Schaufenster: Erker mit Brett, Auslage, Sprossen ----------
SZ0, SZ1 = 0.76, 1.94
yb = -D - 0.34     # Vorderkante
house.box((SX, -D - 0.17, SZ0 - 0.05), (SW + 0.22, 0.42, 0.1), WOOD, ch=0.02)
house.box((SX, -D - 0.1, 0.5), (SW + 0.02, 0.2, 0.4), WOOD_D, ch=0.02)                # Brüstung mit Kassetten
for k in (-1, 0, 1):
    house.box((SX + k * 0.62, -D - 0.205, 0.5), (0.5, 0.02, 0.28), '#a86f3e', ch=0.008)
for sx in (-1, 1):
    house.box((SX + sx * (SW / 2 + 0.04), -D - 0.15, (SZ0 + SZ1) / 2), (0.11, 0.34, SZ1 - SZ0), WOOD, ch=0.015)
    house.box((SX + sx * SW / 6, yb + 0.03, (SZ0 + SZ1) / 2), (0.035, 0.035, SZ1 - SZ0), CREAM)
house.box((SX, -D - 0.16, SZ1 + 0.05), (SW + 0.24, 0.38, 0.11), WOOD, ch=0.02)
house.box((SX, yb + 0.03, SZ1 - 0.28), (SW, 0.032, 0.032), CREAM)
house.box((SX, -D - 0.1, SZ0 + 0.52), (SW, 0.14, 0.03), '#a86f3e')   # Zwischenbrett

pane = B()
nx, nz = 6, 4
for i in range(nx):
    for j in range(nz):
        def P(a, c): return (SX - SW / 2 + SW * a / nx, -D - 0.016, SZ0 + (SZ1 - SZ0) * c / nz)
        def col(p): k = 0.62 + 0.38 * max(0.0, 1 - math.hypot((p.x - SX) / 1.2, (p.z - 1.55) / 0.8)); return (k, k * 0.93, k * 0.82)
        pane.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), col, 'shopwindow')
pane.obj('shopwindow')


def loaf(x, y, z, rx, col='#b9742f', rz=0.07):
    house.ell((x, y, z + rz * 0.8), (rx, 0.085, rz), col, seg=10, rings=6)
    for k in (-1, 0, 1):
        house.box((x + k * rx * 0.45, y, z + rz * 1.7), (0.025, 0.1, 0.012), '#e8c27a', rot=R(30, 'Z'))


# unten: Brote, Lebkuchenhaus, Stollen
y = -D - 0.17
loaf(SX - 0.78, y, SZ0, 0.15)
loaf(SX - 0.52, y - 0.06, SZ0, 0.11, '#9c5a24', 0.06)
gx = SX - 0.05
house.box((gx, y, SZ0 + 0.11), (0.32, 0.2, 0.22), '#a8642a')
house.prism([(-0.2, 0), (0.2, 0), (0, 0.17)], -0.13, 0.13, '#8a4a1e', M=T(gx, y, SZ0 + 0.22) @ XZ)
for s in (-1, 1):
    house.tube([(gx + s * 0.205, y - 0.135, SZ0 + 0.22), (gx, y - 0.135, SZ0 + 0.395)], 0.016, ICING, seg=5)
    house.box((gx + s * 0.09, y - 0.103, SZ0 + 0.13), (0.07, 0.01, 0.07), '#ffe49a')
    house.ell((gx + s * 0.13, y - 0.11, SZ0 + 0.03), (0.025, 0.02, 0.03), '#c4262e', seg=8, rings=4)
house.box((gx, y - 0.103, SZ0 + 0.055), (0.06, 0.01, 0.11), WOOD_D)
house.ell((SX + 0.45, y, SZ0 + 0.065), (0.19, 0.09, 0.075), '#e8d9b8', seg=12, rings=6)   # Stollen mit Puderzucker
house.ell((SX + 0.45, y, SZ0 + 0.1), (0.15, 0.07, 0.05), ICING, seg=10, rings=5)
house.cyl((SX + 0.8, y, SZ0 + 0.1), 0.085, 0.2, '#cfe3ea', seg=12)                          # Bonbonglas
house.cyl((SX + 0.8, y, SZ0 + 0.215), 0.092, 0.035, '#c4262e', seg=12)
for i in range(3):
    xx = SX + 0.77 + i * 0.03
    house.tube([(xx, y - 0.088, SZ0 + 0.03), (xx, y - 0.088, SZ0 + 0.14), (xx + 0.015, y - 0.088, SZ0 + 0.165), (xx + 0.03, y - 0.088, SZ0 + 0.14)], 0.009, '#d8303a', seg=5)
# oben: Brezeln, Plätzchenstapel, Törtchen
zz = SZ0 + 0.535
for k in range(6):
    x = SX - 0.82 + k * 0.33
    if k % 3 == 0:
        house.tube([(x + math.cos(a / 12 * 6.283) * 0.08, y + 0.06, zz + 0.07 + math.sin(a / 12 * 6.283) * 0.065) for a in range(12)], 0.022, '#9c5a1e', seg=5, cyclic=True)
        house.tube([(x - 0.05, y + 0.045, zz + 0.1), (x, y + 0.05, zz + 0.04), (x + 0.05, y + 0.045, zz + 0.1)], 0.018, '#9c5a1e', seg=5)
    elif k % 3 == 1:
        for i in range(4):
            house.cyl((x, y + 0.05, zz + 0.012 + i * 0.026), 0.075 - i * 0.004, 0.022, '#c8873c' if i % 2 else '#d9a055', seg=10)
        house.ell((x, y + 0.05, zz + 0.118), (0.022, 0.022, 0.022), '#c4262e', seg=8, rings=5)
    else:
        house.cyl((x, y + 0.05, zz + 0.045), 0.07, 0.09, '#6b3a24', seg=12, r2=0.075)
        house.ell((x, y + 0.05, zz + 0.09), (0.078, 0.078, 0.045), ICING, seg=12, rings=5)
        house.ell((x, y + 0.05, zz + 0.14), (0.018, 0.018, 0.018), '#c4262e', seg=8, rings=5)

# ---------- Markise ----------
aw = B()
AX0, AX1 = SX - SW / 2 - 0.22, SX + SW / 2 + 0.22
y0, z0, y1, z1 = -D - 0.01, 2.42, -D - 0.62, 2.07
n = 12
for i in range(n):
    xa, xb = AX0 + (AX1 - AX0) * i / n, AX0 + (AX1 - AX0) * (i + 1) / n
    col = '#c22c34' if i % 2 == 0 else '#f6efe0'
    prof = [(y0, z0), ((y0 + y1) / 2, (z0 + z1) / 2 + 0.045), (y1, z1)]
    for (ya, za), (yc, zc) in zip(prof, prof[1:]):
        aw.quad((xa, yc, zc), (xb, yc, zc), (xb, ya, za), (xa, ya, za), col)                                       # oben
        aw.quad((xa, ya, za - 0.018), (xb, ya, za - 0.018), (xb, yc, zc - 0.018), (xa, yc, zc - 0.018), '#8c2026' if i % 2 == 0 else '#cfc6b4')   # unten
    xm, r = (xa + xb) / 2, (xb - xa) / 2
    scal = [(xa, z1)] + [(xm - r * math.cos(math.pi * k / 6), z1 - 0.07 - 0.07 * math.sin(math.pi * k / 6)) for k in range(7)] + [(xb, z1)]
    aw.prism(scal, -y1 - 0.008, -y1 + 0.008, col, M=XZ)
for x in (AX0 + 0.02, AX1 - 0.02):
    aw.tube([(x, -D, 1.98), (x, y1 + 0.03, z1 - 0.03)], 0.012, IRON, seg=5)
for i in range(9):
    aw.ell((AX0 + 0.18 + i * (AX1 - AX0 - 0.36) / 8, y0 - 0.1 - 0.03 * random.random(), z0 - 0.02), (0.18, 0.09 + 0.04 * random.random(), 0.04 + 0.02 * random.random()), SNOW, seg=8, rings=5)
aw.obj('awning', pivot=(SX, -D, z0))

# ---------- Tür ----------
for sx in (-1, 1):
    house.box((DX + sx * (DW / 2 + 0.06), -D - 0.04, (DZ + DH) / 2), (0.11, 0.1, DH + DZ), CREAM, ch=0.015)
house.box((DX, -D - 0.05, DZ + DH + 0.06), (DW + 0.3, 0.14, 0.12), CREAM, ch=0.02)
house.box((DX, -D - 0.004, DZ + DH / 2), (DW, 0.012, DH), '#3a2416')       # dunkle Türöffnung (hinter der Tür)
house.box((DX, -D - 0.28, 0.04), (DW + 0.35, 0.55, 0.08), '#b7bfd0', ch=0.02)
door = B()
yd = -D - 0.045
for i in range(5):
    door.box((DX - DW / 2 + (i + 0.5) * DW / 5, yd, DZ + DH / 2), (DW / 5 - 0.008, 0.055, DH - 0.01), ['#2f6e52', '#296048'][i % 2], ch=0.01)
wy = yd - 0.034
for z in (0.42, 0.9):
    door.box((DX, wy, z), (DW - 0.14, 0.018, 0.08), '#1f4a38', ch=0.006)
win_c = (DX, 1.45)
circ = [(math.cos(2 * math.pi * i / 20) * 0.21, math.sin(2 * math.pi * i / 20) * 0.21) for i in range(20)]
door.prism(circ, 0, 0.008, (1, 0.97, 0.9), 'window', M=T(DX, wy + 0.004, win_c[1]) @ XZ)
door.tube([(DX + x * 1.07, wy - 0.006, win_c[1] + y * 1.07) for x, y in circ], 0.026, CREAM, seg=6, cyclic=True)
door.box((DX, wy - 0.008, win_c[1]), (0.024, 0.014, 0.44), CREAM)
door.box((DX, wy - 0.008, win_c[1]), (0.44, 0.014, 0.024), CREAM)
door.tube([(DX + math.cos(i / 16 * 6.283) * 0.15, wy - 0.025, 0.66 + math.sin(i / 16 * 6.283) * 0.15) for i in range(16)], 0.045, '#2d7a4a', seg=6, cyclic=True)
for i in range(7):
    a = i / 7 * 6.283 + 0.4
    door.ell((DX + math.cos(a) * 0.15, wy - 0.065, 0.66 + math.sin(a) * 0.15), (0.022, 0.022, 0.022), '#d8303a', seg=8, rings=5)
for s in (-1, 1):
    door.tube([(DX, wy - 0.075, 0.51), (DX + s * 0.08, wy - 0.07, 0.55), (DX + s * 0.07, wy - 0.07, 0.47), (DX, wy - 0.075, 0.51), (DX + s * 0.04, wy - 0.07, 0.4)], 0.016, '#f2c24a', seg=5)
door.ell((DX + DW / 2 - 0.12, wy - 0.03, 1.0), (0.04, 0.04, 0.04), '#e8b13a', seg=10, rings=6)
door.obj('door', pivot=(DX - DW / 2, yd, DZ))
empty('doorAnchor', (DX, -D - 0.9, 0.0))

# Schild über der Tür: Brett mit drei Lebkuchenherzen
house.box((DX, -D - 0.05, 2.24), (1.12, 0.06, 0.3), WOOD, ch=0.03)
house.box((DX, -D - 0.09, 2.42), (1.1, 0.13, 0.06), SNOW, ch=0.028)
heart = [(0.16 * math.sin(t) ** 3 * 0.62, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) * 0.0062) for t in (2 * math.pi * i / 20 for i in range(20))]
for k in (-1, 0, 1):
    house.prism(heart, 0, 0.025, '#b8702f', M=T(DX + k * 0.33, -D - 0.08, 2.25) @ XZ)
    house.tube([(DX + k * 0.33 + x * 0.78, -D - 0.108, 2.25 + z * 0.78) for x, z in heart], 0.009, ICING, seg=4, cyclic=True)

# ---------- Brezelschild am Ausleger ----------
HX, HY, HZ = DX, -D - 0.45, 3.04
house.tube([(HX, -D, HZ + 0.03), (HX, HY - 0.06, HZ + 0.03)], 0.022, IRON, seg=6)
house.tube([(HX, -D, HZ - 0.28), (HX, -D - 0.16, HZ - 0.12), (HX, HY + 0.08, HZ + 0.02)], 0.014, IRON, seg=5)
house.box((HX, HY + 0.18, HZ + 0.09), (0.09, 0.42, 0.07), SNOW, ch=0.03)
sg = B()
cz = HZ - 0.36
for s in (-1, 1):
    sg.tube([(HX + s * 0.13, HY, HZ), (HX + s * 0.13, HY, cz + 0.19)], 0.008, IRON, seg=4)
    sg.tube([(HX + x * s, HY - (0.025 if k > 5 else 0), cz + z) for k, (x, z) in enumerate(
        [(0.0, -0.2), (0.17, -0.19), (0.29, -0.06), (0.29, 0.1), (0.19, 0.2), (0.07, 0.17), (0.01, 0.06), (-0.07, -0.05), (-0.17, -0.14)])],
        [0.048, 0.052, 0.058, 0.058, 0.055, 0.048, 0.044, 0.04, 0.036], '#b06a24' if s > 0 else '#a56220', seg=8)
for k in range(22):
    s = -1 if k % 2 else 1
    x, z = random.choice([(0.05, -0.2), (0.18, -0.18), (0.28, -0.07), (0.3, 0.05), (0.26, 0.14), (0.14, 0.2), (0.09, -0.2)])
    sg.box((HX + s * x + random.uniform(-0.02, 0.02), HY - 0.056, cz + z + random.uniform(-0.02, 0.02)), (0.018, 0.012, 0.014), ICING, rot=R(random.uniform(0, 90), 'Y'))
sg.obj('sign', pivot=(HX, HY, HZ))

# ---------- Fenster (rechts, hinten, Giebel) ----------
glass = B()


def window(c, rot, w=0.68, h=0.8, shutters=True):
    """Fenster an einer Wand: c = Mitte auf der Wandfläche, rot dreht die Vorderseite (-Y) auf die Wandrichtung."""
    M = T(*c) @ R(rot, 'Z')
    glass.box((0, 0, 0), (w, 0.012, h), (1, 0.97, 0.9), 'window', M=M @ T(0, -0.012, 0))
    for s in (-1, 1):
        house.box((0, 0, 0), (0.07, 0.07, h + 0.12), CREAM, M=M @ T(s * (w / 2 + 0.03), -0.02, 0))
        house.box((0, 0, 0), (w + 0.12, 0.07, 0.07), CREAM, M=M @ T(0, -0.02, s * (h / 2 + 0.03)))
        if shutters:
            house.box((0, 0, 0), (0.22, 0.05, h + 0.08), '#2f6e52', ch=0.012, M=M @ T(s * (w / 2 + 0.18), -0.03, 0))
            house.ell((s * (w / 2 + 0.18), -0.058, 0.1), (0.045, 0.01, 0.045), CREAM, seg=8, rings=4, M=M)
    house.box((0, 0, 0), (0.03, 0.035, h), CREAM, M=M @ T(0, -0.032, 0))
    house.box((0, 0, 0), (w, 0.035, 0.03), CREAM, M=M @ T(0, -0.032, 0.03))
    house.box((0, 0, 0), (w + 0.24, 0.18, 0.07), WOOD, ch=0.015, M=M @ T(0, -0.08, -h / 2 - 0.085))
    house.box((0, 0, 0), (w + 0.2, 0.17, 0.055), SNOW, ch=0.025, M=M @ T(0, -0.08, -h / 2 - 0.03))


window((W, 0.0, 1.43), 90)
window((0.65, D, 1.43), 180)
window((-0.65, D, 1.43), 180)
# runde Giebelfenster
for sy in (-1, 1):
    c = (0, sy * (D + 0.02), 3.1)
    circ = [(math.cos(2 * math.pi * i / 24) * 0.28, math.sin(2 * math.pi * i / 24) * 0.28) for i in range(24)]
    M = T(*c) @ R(0 if sy < 0 else 180, 'Z')
    glass.prism(circ, 0, 0.01, (1, 0.97, 0.9), 'window', M=M @ XZ)
    house.tube([(x * 1.08, -0.025, z * 1.08) for x, z in circ], 0.045, CREAM, seg=6, cyclic=True, M=M)
    house.box((0, 0, 0), (0.03, 0.03, 0.56), CREAM, M=M @ T(0, -0.025, 0))
    house.box((0, 0, 0), (0.56, 0.03, 0.03), CREAM, M=M @ T(0, -0.025, 0))
glass.obj('windows')

# ---------- Deko: Bäumchen im Topf, Mehlsäcke, Laterne, Lichterkette ----------
for x in (0.47, 1.92):
    house.cyl((x, -D - 0.22, 0.12), 0.1, 0.24, '#a8503a', seg=10, r2=0.13)
    for k in range(3):
        house.cyl((x, -D - 0.22, 0.35 + k * 0.17), 0.18 - k * 0.04, 0.26, '#1f5c3c', seg=10, r2=0.01)
    house.ell((x, -D - 0.22, 0.88), (0.035, 0.035, 0.035), '#f0c040', seg=8, rings=5)
for x, yy, s in ((-2.02, -D - 0.3, 1.0), (-2.34, -D - 0.12, 0.82)):
    house.lathe([(0, 0), (0.15, 0), (0.19, 0.1), (0.16, 0.28), (0.07, 0.38), (0.095, 0.46), (0, 0.44)], '#d8c9a4', seg=12, M=T(x, yy, 0) @ Matrix.Scale(s, 4))
    house.tube([(x + math.cos(i / 10 * 6.283) * 0.08 * s, yy + math.sin(i / 10 * 6.283) * 0.08 * s, 0.375 * s) for i in range(10)], 0.012 * s, '#8a5a32', seg=4, cyclic=True)

lt = B()
lx, ly, lz = 1.9, -D - 0.16, 1.72
house.tube([(lx, -D, lz + 0.2), (lx, ly, lz + 0.17)], 0.012, IRON, seg=5)
house.cyl((lx, ly, lz + 0.14), 0.09, 0.07, IRON, seg=8, r2=0.02)
house.cyl((lx, ly, lz - 0.11), 0.055, 0.025, IRON, seg=8)
lt.box((lx, ly, lz), (0.1, 0.1, 0.19), (1, 1, 1), 'shine', ch=0.012)
# Lichterkette entlang der vorderen Giebelkanten
wire = []
for i in range(41):
    t = i / 40 * 2 - 1
    x = t * (XE - 0.08)
    z = ZR - abs(x) * SL - 0.2 - 0.05 * abs(math.sin(i * math.pi / 4))
    wire.append((x, YF - 0.07, z))
house.tube(wire, 0.006, '#1f3b26', seg=3, caps=False)
for i in range(1, 41, 2):
    x, yy, z = wire[i]
    lt.ell((x, yy - 0.01, z - 0.02), (0.022, 0.022, 0.032), (1, 1, 1), 'shine', seg=6, rings=4)
lt.obj('lights')

house.obj('house')
report('bakery')
export('bakery')
