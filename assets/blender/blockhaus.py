"""Das eigene Blockhaus etwas außerhalb des Dorfes -> public/models/blockhaus.glb. Rundstämme mit überkreuzten Ecken auf Steinsockel,
verschneites Schindeldach (Giebel nach vorn), Veranda mit zwei Pfosten, Steinkamin an der rechten Seite, Holzstapel links.
Vorne -Y, Ursprung Boden-Mitte. Knoten: 'house' (alles Feste), 'door' (Angel links), 'windows' (leuchtend), 'lights' (Laterne, Lichterkette),
'sign' (leeres Schild unter dem Giebel; die Schrift malt das Spiel), 'smokeAnchor', 'doorAnchor', 'signAnchor'.
Aufruf: blender --background --python blockhaus.py   (PREVIEW=1 rendert Vorschaubilder)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

reset()
random.seed(21)
mat('paint', '#ffffff', 0.9)
mat('window', '#ffcf7a', 0.4)
mat('shine', '#ffd98a', 0.3)

LOG = ['#8a5731', '#7c4c2a', '#956037', '#724526']
END, END_IN = '#c99a63', '#a97b48'
WOOD, WOOD_D, CREAM, SNOW, IRON = '#8a5a32', '#4e3019', '#f0e2c2', '#f4f8ff', '#2a2a33'
STONE = ['#8d929f', '#7b808e', '#9ea3ae', '#6f7482', '#8a8590']
GREEN, RED = '#2f6e52', '#b8333a'
W, D = 3.64, 3.14                # halbe Breite, halbe Tiefe (Stammachsen); innen 7 x 6 m, die Stube steht darin (blockstube.py)
F = 0.2                          # Fußbodenhöhe (Steinsockel)
LR, LS, NL = 0.14, 0.245, 13     # Stammradius, Lagenhöhe, Lagen
H = F + NL * LS + 0.02           # Wandoberkante
XE, ZE = W + 0.5, H - 0.12       # Dach: Traufe (x, z)
ZR = ZE + 0.645 * XE             # First
SL = (ZR - ZE) / XE
YF, YB = -D - 1.35, D + 0.35     # Dach vorn (über der Veranda) und hinten
DW, DH = 1.0, 1.9                # Tür
WX, WZ, WW, WH = -1.85, F + 1.575, 0.82, 0.75   # Fenster vorn (links der Tür; Höhe: Stubenfenster + Sockel)

house = B(noise=0.03)


def log(a, b, r, col, ends=(True, True)):
    """Rundstamm von a nach b mit hellem Hirnholz an den Enden."""
    a, b = Vector(a), Vector(b); d = (b - a).normalized()
    house.tube([tuple(a), tuple(b)], r, col, seg=9, caps=False)
    for p, s, on in ((a, -1, ends[0]), (b, 1, ends[1])):
        if not on: continue
        rot = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        M = T(*(p + d * (s * 0.004))) @ rot
        house.cyl((0, 0, 0), r * 0.98, 0.012, END, seg=10, smooth=False, M=M)
        house.cyl((0, 0, 0), r * 0.5, 0.018, END_IN, seg=8, smooth=False, M=M)
        house.cyl((0, 0, 0), r * 0.16, 0.022, WOOD_D, seg=6, smooth=False, M=M)


def spans(lo, hi, z, holes):
    """Stammstücke zwischen lo und hi, ohne die Öffnungen [(u0, u1, z0, z1)]."""
    out = [(lo, hi)]
    for h0, h1, z0, z1 in holes:
        if z + LR * 0.7 <= z0 or z - LR * 0.7 >= z1: continue
        nxt = []
        for p, q in out:
            if q <= h0 or p >= h1: nxt.append((p, q)); continue
            if p < h0: nxt.append((p, h0))
            if q > h1: nxt.append((h1, q))
        out = nxt
    return [(p, q) for p, q in out if q - p > 0.05]


FRONT = [(-DW / 2 - 0.06, DW / 2 + 0.06, 0, F + DH + 0.04), (WX - WW / 2, WX + WW / 2, WZ - WH / 2, WZ + WH / 2)]
SIDE = [(-0.32, 0.92, WZ - 0.475, WZ + 0.475)]   # linke Wand: Fensterplatz der Stube (y)
BACK = []
for i in range(NL):
    z = F + LR + i * LS
    for y, holes in ((-D, FRONT), (D, BACK)):
        for p, q in spans(-W - 0.3, W + 0.3, z, holes):
            log((p, y, z), (q, y, z), LR, random.choice(LOG), (p < -W, q > W))
    zz = z + LS / 2
    if i < NL - 1 or True:
        zz = min(zz, H - 0.1)
        for x, holes in ((-W, SIDE), (W, [])):
            for p, q in spans(-D - 0.3, D + 0.3, zz, holes):
                log((x, p, zz), (x, q, zz), LR * 0.97, random.choice(LOG), (p < -D, q > D))

# ---------- Steinsockel ----------
def stones(x0, y0, x1, y1, z0, z1, n):
    for i in range(n):
        t = (i + 0.5) / n
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        L = math.hypot(x1 - x0, y1 - y0) / n
        along = abs(x1 - x0) > abs(y1 - y0)
        house.box((x, y, (z0 + z1) / 2 + random.uniform(-0.015, 0.015)), ((L - 0.02) if along else 0.34, 0.34 if along else (L - 0.02), z1 - z0), random.choice(STONE), ch=0.07)


for yy in (-D, D):
    stones(-W - 0.14, yy, W + 0.14, yy, -0.25, F + 0.02, 13)
for xx in (-W, W):
    stones(xx, -D + 0.16, xx, D - 0.16, -0.25, F + 0.02, 9)

# ---------- Veranda: Dielen, Stufe, Pfosten, Geländer ----------
PY = -D - 1.2
for k in range(5):
    y = -D - 0.14 - (k + 0.5) * (1.1 / 5)
    house.box((0, y, F - 0.045), (2 * W + 0.3, 1.1 / 5 - 0.012, 0.075), random.choice(['#8c6440', '#7d5836', '#966c46']), ch=0.01)
stones(-W - 0.1, PY - 0.02, W + 0.1, PY - 0.02, -0.25, F - 0.09, 11)
house.box((0, PY - 0.3, 0.035), (1.5, 0.42, 0.11), '#7d5836', ch=0.02)
house.box((0, PY - 0.3, 0.1), (1.36, 0.3, 0.025), SNOW, ch=0.012)
PX = W - 0.12


def under(x):   # Dachunterseite
    return ZR - abs(x) * SL - 0.12


for sx in (-1, 1):
    house.tube([(sx * PX, PY + 0.1, F - 0.05), (sx * PX, PY + 0.1, under(PX))], 0.11, WOOD, seg=10)
    house.box((sx * PX, PY + 0.1, F + 0.05), (0.3, 0.3, 0.12), WOOD_D, ch=0.03)
    house.tube([(sx * PX, PY + 0.1, under(PX) - 0.55), (sx * (PX - 0.42), PY + 0.1, under(PX - 0.42) - 0.04)], 0.05, WOOD_D, seg=6)
    # Geländer von der Wand bis zum Pfosten (seitlich) und vorn bis zur Stufe
    for z, r in ((F + 0.72, 0.055), (F + 0.34, 0.035)):
        house.tube([(sx * PX, PY + 0.1, z), (sx * PX, -D - 0.12, z)], r, WOOD, seg=7)
        house.tube([(sx * PX, PY + 0.1, z), (sx * 0.95, PY + 0.1, z)], r, WOOD, seg=7)
    for x in (0.95, 1.37, 1.79, 2.13):
        house.tube([(sx * x, PY + 0.1, F - 0.02), (sx * x, PY + 0.1, F + (0.82 if x == 0.95 else 0.7))], 0.06 if x == 0.95 else 0.03, WOOD, seg=7)
    house.ell((sx * 0.95, PY + 0.1, F + 0.85), (0.085, 0.085, 0.05), SNOW, seg=10, rings=5)
    for y in (-D - 0.5, -D - 0.85):
        house.tube([(sx * PX, y, F - 0.02), (sx * PX, y, F + 0.7)], 0.03, WOOD, seg=6)
    house.tube([(sx * 0.98, PY + 0.1, F + 0.775), (sx * (PX - 0.04), PY + 0.1, F + 0.775)], 0.042, SNOW, seg=8)
    house.ell((sx * PX, PY + 0.1, F - 0.0), (0.24, 0.2, 0.06), SNOW, seg=10, rings=5)
# Querbalken vorn unter dem Dach
house.tube([(-PX - 0.2, PY + 0.1, 2.52), (PX + 0.2, PY + 0.1, 2.52)], 0.1, WOOD_D, seg=9)

# ---------- Giebel (vorn und hinten): senkrechte Bretter ----------
GZ, GR = 4.3, 0.3   # rundes Giebelfenster: Mitte (Höhe) und Radius
for yy, th in ((-D, -1), (D, 1)):
    n = 26
    for i in range(n):
        xa, xb = -W - 0.02 + (2 * W + 0.04) * i / n, -W - 0.02 + (2 * W + 0.04) * (i + 1) / n
        col = random.choice(['#9a6a40', '#8b5e38', '#a47247'])
        y = yy + th * (0.02 + 0.012 * (i % 2))
        k = 8 if xb > -0.45 and xa < 0.45 else 1   # um das runde Giebelfenster feiner teilen
        for j in range(k):
            sa, sb = xa + (xb - xa) * j / k, xa + (xb - xa) * (j + 1) / k
            far = 0 if sa < 0 < sb else min(abs(sa), abs(sb)); h = math.sqrt(GR * GR - far * far) if far < GR and yy < 0 else None   # nur das vordere Giebelfenster (hinten stünde der Kamin davor)
            spans = [(H - 0.05, None)] if h is None else [(H - 0.05, GZ - h), (GZ + h, None)]   # Fensterloch: das Fenster ist eine echte Öffnung
            for z0, z1 in spans:
                poly = [(sa + 0.006, z0), (sb - 0.006, z0), (sb - 0.006, z1 if z1 is not None else under(sb) + 0.08), (sa + 0.006, z1 if z1 is not None else under(sa) + 0.08)]
                house.prism(poly, -y - 0.03, -y + 0.03, col, M=XZ)
    house.box((0, yy + th * 0.1, H + 0.0), (2 * W + 0.3, 0.1, 0.13), WOOD_D, ch=0.02)

# ---------- Dach: Schindelreihen, Schneehaube, Ortgang ----------
ang = math.degrees(math.atan(SL))
SK_S0, SK_S1, SK_Y0, SK_Y1 = 1.5, 2.9, 1.05, 2.85   # Dachfenster über dem Bett (rechte Dachseite): Abstand vom First entlang der Schräge, Lage entlang des Firsts
SKM = (0.4, 0.22)   # Schneewall ums Fenster (Schneehaube hat dort Lücke)
SLEN = math.hypot(XE, ZR - ZE)
TILE = ['#5a3524', '#66402b', '#4d2c1e', '#6f4831']
for s in (-1, 1):
    Mx = T(0, 0, ZR) @ R(s * ang, 'Y')
    plate = [((0, SLEN), (YF, YB))]
    if s > 0: plate = [((0, SK_S0), (YF, YB)), ((SK_S1, SLEN), (YF, YB)), ((SK_S0, SK_S1), (YF, SK_Y0)), ((SK_S0, SK_S1), (SK_Y1, YB))]   # Fensterloch
    for (a0, a1), (b0, b1) in plate:
        house.box((0, 0, 0), (a1 - a0, b1 - b0, 0.1), '#43261a', M=Mx @ T(s * (a0 + a1) / 2, (b0 + b1) / 2, -0.05))
    rows, cols = 13, 22
    for r in range(rows):
        x = SLEN - (r + 0.5) * SLEN / rows
        for c in range(cols + 1):
            w = (YB - YF) / cols
            y0 = max(YF, YF + (c - (r % 2) * 0.5) * w); y1 = min(YB, YF + (c + 1 - (r % 2) * 0.5) * w)
            if y1 - y0 < 0.05: continue
            M = Mx @ T(s * x, (y0 + y1) / 2, 0.02) @ R(s * -4.5, 'Y')
            hl, hw = SLEN / rows / 2 + 0.03, (y1 - y0) / 2 - 0.008
            if s > 0 and abs(x - (SK_S0 + SK_S1) / 2) < (SK_S1 - SK_S0) / 2 + hl + 0.09 and y1 > SK_Y0 - 0.09 and y0 < SK_Y1 + 0.09: continue   # Fensterloch
            top = [(-hl, -hw, 0.018), (hl, -hw, 0.018), (hl, hw, 0.018), (-hl, hw, 0.018)]
            house.add(top, [(0, 1, 2, 3)], random.choice(TILE), M=M)
            e = s * hl
            edge = [(e, -hw * s, -0.018), (e, hw * s, -0.018), (e, hw * s, 0.018), (e, -hw * s, 0.018)]
            house.add(edge, [(0, 1, 2, 3)], '#2e180e', M=M)
    NU, NV = 8, 30
    def grid_in(p, q, Mx):
        a, b = Mx.inverted() @ Vector(p), Mx.inverted() @ Vector(q)
        return min(a.x, b.x) < SK_S1 and max(a.x, b.x) > SK_S0 and min(a.y, b.y) < SK_Y1 and max(a.y, b.y) > SK_Y0
    grid = []
    for j in range(NV + 1):
        y = YF + 0.04 + (YB - YF - 0.08) * j / NV
        lim = SLEN * (0.68 + 0.09 * math.sin(j * 0.5 + s) + 0.04 * math.sin(j * 1.35 + 1))
        row = []
        for i in range(NU + 1):
            t = i / NU
            th = 0.06 + 0.12 * math.sin(math.pi * min(1.0, t * 0.9 + 0.1)) ** 0.5 if i < NU else 0.025
            if j in (0, NV): th *= 0.6
            row.append(tuple(Mx @ Vector((s * lim * t, y, th + 0.014))))
        grid.append(row)
    vs = [p for row in grid for p in row]
    fs = []
    for j in range(NV):
        for i in range(NU):
            if s > 0 and (grid_in(grid[j][i], grid[j + 1][i + 1], Mx)): continue   # Lücke im Schnee ums Dachfenster
            a = j * (NU + 1) + i; q = (a, a + 1, a + NU + 2, a + NU + 1)
            fs.append(q if s > 0 else q[::-1])
    house.add(vs, fs, SNOW, smooth=True, noise=0)
    for y_end, rows_ in ((0, grid[0]), (NV, grid[-1])):
        base = []
        for p in rows_:
            q = Mx.inverted() @ Vector(p)
            base.append(tuple(Mx @ Vector((q.x, q.y, 0.0))))
        for i in range(NU):
            q = (rows_[i], base[i], base[i + 1], rows_[i + 1])
            if (s > 0) != (y_end == 0): q = q[::-1]
            house.quad(*q, SNOW)
    for y in (YF, YB):
        house.box((0, 0, 0), (SLEN + 0.06, 0.09, 0.18), WOOD_D, M=Mx @ T(s * SLEN / 2, y, -0.06))
        house.tube([tuple(Mx @ Vector((s * x, y, 0.07))) for x in (0.0, SLEN * 0.35, SLEN * 0.7, SLEN)], 0.06, SNOW, seg=7)
    # Wulst an der Traufe und Eiszapfen
    for k in range(36):
        y = YF + 0.1 + (YB - YF - 0.2) * k / 35
        p = Mx @ Vector((s * (SLEN - 0.05), y, -0.1))
        L = random.uniform(0.07, 0.24)
        house.cyl((p.x, p.y, p.z - L / 2), 0.004, L, '#d8ecff', seg=5, r2=0.022)
house.tube([(0, YF - 0.02, ZR + 0.14), (0, 0, ZR + 0.2), (0, YB + 0.02, ZR + 0.14)], 0.12, SNOW, seg=10)

# ---------- Steinkamin an der Rückwand (hinter dem Kamin der Stube) ----------
def face(org, u, n, width, z, h):
    """Eine Steinreihe auf einer Kaminseite: ungleich breite, leicht vorstehende Steine auf dem Mörtelkern."""
    s = 0.0
    while s < width - 0.03:
        w = min(width - s, random.uniform(0.2, 0.36))
        if width - s - w < 0.13: w = width - s
        c = Vector(org) + Vector(u) * (s + w / 2) + Vector(n) * random.uniform(0.0, 0.022)
        size = (w - 0.025 if u[0] else 0.1, w - 0.025 if u[1] else 0.1, h - 0.025)
        house.box((c.x, c.y, z + h / 2), size, random.choice(STONE), ch=0.035)
        s += w


def course(cx, cy, wx, wy, z, h, back=True):
    house.box((cx, cy, z + h / 2), (wx - 0.05, wy - 0.05, h + 0.002), '#5d5a63')
    face((cx - wx / 2, cy + wy / 2 - 0.04, 0), (1, 0, 0), (0, 1, 0), wx, z, h)
    face((cx - wx / 2, cy - wy / 2 + 0.04, 0), (1, 0, 0), (0, -1, 0), wx, z, h)
    face((cx + wx / 2 - 0.04, cy - wy / 2, 0), (0, 1, 0), (1, 0, 0), wy, z, h)
    face((cx - wx / 2 + 0.04, cy - wy / 2, 0), (0, 1, 0), (-1, 0, 0), wy, z, h)


CX = 0.0
z = -0.2
while z < 6.55:
    low = z < 2.5   # unten ein breiter Sockel an der Wand, darüber der schlanke Schacht neben dem Dachende
    wx, wy, cy = (1.7, 0.8, D + 0.47) if low else (0.72, 0.5, D + 0.62)
    h = random.uniform(0.19, 0.27)
    course(CX, cy, wx, wy, z, h)
    if low and z + h >= 2.5: house.box((CX, cy, z + h + 0.015), (wx + 0.06, wy + 0.06, 0.07), SNOW, ch=0.03)
    z += h
CY = D + 0.62
house.box((CX, CY, z + 0.05), (0.88, 0.66, 0.12), '#6a6f7c', ch=0.03)
house.box((CX, CY, z + 0.15), (0.84, 0.62, 0.1), SNOW, ch=0.045)
for dx in (-0.2, 0.2):
    house.cyl((CX + dx, CY, z + 0.3), 0.1, 0.24, '#8a3f2c', seg=10)
    house.cyl((CX + dx, CY, z + 0.425), 0.075, 0.02, '#1a1210', seg=10)
empty('smokeAnchor', (CX, CY, z + 0.5))

# ---------- Fenster mit Läden und Blumenkasten ----------
heart = [(0.16 * math.sin(t) ** 3 * 0.34, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) * 0.0034) for t in (2 * math.pi * i / 18 for i in range(18))]


def window(c, rot, w=WW, h=WH, shutters=True, box=True):
    M = T(*c) @ R(rot, 'Z')
    for s in (-1, 1):
        house.box((0, 0, 0), (0.09, 0.14, h + 0.16), CREAM, ch=0.015, M=M @ T(s * (w / 2 + 0.02), -0.09, 0))
        house.box((0, 0, 0), (w + 0.14, 0.14, 0.09), CREAM, ch=0.015, M=M @ T(0, -0.09, s * (h / 2 + 0.02)))
        if shutters:
            x = s * (w / 2 + 0.25)
            for k in (-1, 0, 1):
                house.box((x + k * 0.103, -0.17, 0), (0.098, 0.05, h + 0.08), GREEN if k else '#357a5c', ch=0.01, M=M)
            for zz in (-0.27, 0.27):
                house.box((x, -0.2, zz), (0.31, 0.025, 0.06), '#1f4a38', ch=0.006, M=M)
            house.prism(heart, 0, 0.02, CREAM, M=M @ T(x, -0.195, 0.07) @ XZ)
    # Sprossenkreuz sitzt nur im Innenmodell (blockstube.py), sonst doppelt
    house.box((0, 0, 0), (w + 0.24, 0.22, 0.07), WOOD, ch=0.015, M=M @ T(0, -0.13, -h / 2 - 0.08))
    if box:
        house.box((0, 0, 0), (w + 0.1, 0.18, 0.15), RED, ch=0.02, M=M @ T(0, -0.15, -h / 2 - 0.19))
        for k in range(9):
            x = -w / 2 + k * w / 8
            house.ell((x, -0.16, -h / 2 - 0.07 + random.uniform(-0.01, 0.03)), (0.085, 0.085, 0.065), random.choice(['#1f5c3c', '#2a6e48']), seg=8, rings=5, M=M)
            if k % 2:
                house.ell((x, -0.24, -h / 2 - 0.05), (0.028, 0.028, 0.028), '#e03a3a', seg=7, rings=4, M=M)
            else:
                house.ell((x, -0.17, -h / 2 + 0.0), (0.06, 0.06, 0.025), SNOW, seg=8, rings=4, M=M)
    else:
        house.box((0, 0, 0), (w + 0.2, 0.2, 0.055), SNOW, ch=0.025, M=M @ T(0, -0.13, -h / 2 - 0.02))


window((WX, -D - 0.02, WZ), 0)
window((-W - 0.02, 0.3, WZ), -90, w=1.24, h=0.95, shutters=False)
# rundes Giebelfenster
circ = [(math.cos(2 * math.pi * i / 24) * 0.3, math.sin(2 * math.pi * i / 24) * 0.3) for i in range(24)]
for sy in (-1,):
    M = T(0, sy * (D + 0.08), 4.3) @ R(0 if sy < 0 else 180, 'Z')
    house.tube([(x * 1.1, -0.03, z * 1.1) for x, z in circ], 0.05, CREAM, seg=7, cyclic=True, M=M)
    house.box((0, 0, 0), (0.035, 0.035, 0.6), CREAM, M=M @ T(0, -0.025, 0))
    house.box((0, 0, 0), (0.6, 0.035, 0.035), CREAM, M=M @ T(0, -0.025, 0))
# (kein Glas: die Fenster sind echte Öffnungen)
# Dachfenster über dem Bett auf der Galerie (rechte Dachseite; innen blickt man in den Sternenhimmel, blockstube.py)
Mk = T(0, 0, ZR) @ R(ang, 'Y')
for s0_, s1_, y0_, y1_ in ((SK_S0 - 0.09, SK_S0, SK_Y0 - 0.09, SK_Y1 + 0.09), (SK_S1, SK_S1 + 0.09, SK_Y0 - 0.09, SK_Y1 + 0.09), (SK_S0, SK_S1, SK_Y0 - 0.09, SK_Y0), (SK_S0, SK_S1, SK_Y1, SK_Y1 + 0.09)):
    house.box((0, 0, 0), (s1_ - s0_, y1_ - y0_, 0.3), WOOD_D, ch=0.02, M=Mk @ T((s0_ + s1_) / 2, (y0_ + y1_) / 2, 0.1))
for s0_, s1_, y0_, y1_ in ((SK_S0 - 0.09 - SKM[0], SK_S0 - 0.09, SK_Y0 - 0.09 - SKM[1], SK_Y1 + 0.09 + SKM[1]), (SK_S1 + 0.09, SK_S1 + 0.09 + SKM[0], SK_Y0 - 0.09 - SKM[1], SK_Y1 + 0.09 + SKM[1]), (SK_S0 - 0.09, SK_S1 + 0.09, SK_Y0 - 0.09 - SKM[1], SK_Y0 - 0.09), (SK_S0 - 0.09, SK_S1 + 0.09, SK_Y1 + 0.09, SK_Y1 + 0.09 + SKM[1])):
    house.box((0, 0, 0), (s1_ - s0_, y1_ - y0_, 0.3), SNOW, ch=0.08, M=Mk @ T((s0_ + s1_) / 2, (y0_ + y1_) / 2, 0.05))

# ---------- Tür ----------
for sx in (-1, 1):
    house.box((sx * (DW / 2 + 0.085), -D - 0.08, F + DH / 2), (0.15, 0.2, DH), WOOD_D, ch=0.02)
house.box((0, -D - 0.08, F + DH + 0.08), (DW + 0.42, 0.24, 0.15), WOOD_D, ch=0.03)
door = B(noise=0.03)
yd = -D - 0.07
for i in range(5):
    door.box((-DW / 2 + (i + 0.5) * DW / 5, yd - (i % 2) * 0.004, F + DH / 2), (DW / 5 + 0.004, 0.07, DH - 0.01), ['#a5703f', '#98653a'][i % 2], ch=0.014)
for z in (F + 0.35, F + 1.55):
    door.box((-0.1, yd - 0.042, z), (DW - 0.24, 0.016, 0.065), IRON, ch=0.006)
    door.ell((0.27, yd - 0.046, z), (0.05, 0.012, 0.05), IRON, seg=8, rings=4)
# kleines Herzfenster und Kranz
door.prism([(x * 2.1, z * 2.1) for x, z in heart], 0, 0.01, (1, 0.97, 0.9), 'window', M=T(0, yd - 0.036, F + 1.62) @ XZ)
door.tube([(x * 2.25, yd - 0.05, F + 1.62 + z * 2.25) for x, z in heart], 0.016, WOOD_D, seg=5, cyclic=True)
wz = F + 1.08
door.tube([(math.cos(i / 18 * 6.283) * 0.19, yd - 0.07, wz + math.sin(i / 18 * 6.283) * 0.19) for i in range(18)], 0.055, '#2d7a4a', seg=7, cyclic=True)
for i in range(22):
    a = i / 22 * 6.283
    door.ell((math.cos(a) * 0.19 + random.uniform(-0.03, 0.03), yd - 0.1, wz + math.sin(a) * 0.19 + random.uniform(-0.03, 0.03)), (0.045, 0.035, 0.045), random.choice(['#2d7a4a', '#37895a', '#246640']), seg=6, rings=4)
for i in range(8):
    a = i / 8 * 6.283 + 0.3
    door.ell((math.cos(a) * 0.19, yd - 0.135, wz + math.sin(a) * 0.19), (0.025, 0.025, 0.025), '#e0353a' if i % 2 else '#f0c24a', seg=7, rings=4)
for s in (-1, 1):
    door.tube([(0, yd - 0.15, wz - 0.19), (s * 0.1, yd - 0.14, wz - 0.14), (s * 0.09, yd - 0.14, wz - 0.24), (0, yd - 0.15, wz - 0.19), (s * 0.06, yd - 0.14, wz - 0.34)], 0.018, '#d8303a', seg=5)
door.ell((DW / 2 - 0.13, yd - 0.06, F + 0.98), (0.045, 0.045, 0.045), '#e8b13a', seg=10, rings=6)
door.obj('door', pivot=(-DW / 2, yd, F))
empty('doorAnchor', (0, PY - 0.75, 0.0))
house.box((0, -D - 0.45, F + 0.012), (0.8, 0.4, 0.025), '#7a2e2e', ch=0.01)    # Fußmatte
house.box((0, -D - 0.45, F + 0.027), (0.66, 0.27, 0.012), '#b98d55', ch=0.005)

# ---------- Schild unter dem Giebel (Schrift im Spiel) ----------
sg = B()
sz = 2.9
sg.box((0, -D - 0.17, sz), (1.7, 0.07, 0.42), '#8b5c36', ch=0.04)
sg.box((0, -D - 0.185, sz), (1.58, 0.06, 0.31), '#a77446', ch=0.02)
sg.box((0, -D - 0.19, sz + 0.235), (1.66, 0.13, 0.07), SNOW, ch=0.03)
sg.obj('sign')
empty('signAnchor', (0, -D - 0.222, sz))

# ---------- Bank mit Decke (links auf der Veranda) ----------
bx, by = -2.85, -D - 0.5
for k in range(3):
    house.box((bx, by - 0.14 + k * 0.13, F + 0.38), (1.05, 0.115, 0.05), WOOD, ch=0.012)
for k in range(2):
    house.box((bx, by + 0.22, F + 0.58 + k * 0.16), (1.05, 0.045, 0.11), WOOD, ch=0.012)
for sx in (-1, 1):
    house.box((bx + sx * 0.47, by - 0.03, F + 0.18), (0.08, 0.4, 0.36), WOOD_D, ch=0.015)
    house.box((bx + sx * 0.47, by + 0.23, F + 0.55), (0.07, 0.06, 0.55), WOOD_D, ch=0.015)
house.box((bx - 0.24, by - 0.04, F + 0.425), (0.4, 0.4, 0.05), '#b8333a', ch=0.02)
house.box((bx - 0.24, by - 0.255, F + 0.3), (0.4, 0.035, 0.24), '#b8333a', ch=0.012)
for k in (-1, 1):
    house.box((bx - 0.24 + k * 0.09, by - 0.275, F + 0.3), (0.045, 0.012, 0.235), CREAM)
house.box((bx - 0.24, by - 0.04, F + 0.452), (0.402, 0.05, 0.008), CREAM)
house.box((bx + 0.3, by + 0.1, F + 0.56), (0.32, 0.12, 0.28), '#e8d9b8', ch=0.055, rot=R(-8, 'X'))
house.prism([(x * 1.7, z * 1.7) for x, z in [(0.16 * math.sin(t) ** 3 * 0.34, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) * 0.0034) for t in (2 * math.pi * i / 18 for i in range(18))]], 0, 0.015, '#c4262e', M=T(bx + 0.3, by + 0.03, F + 0.57) @ XZ)

# Schlitten rechts an der Wand, Gießkanne/Milchkanne, zwei Paar Stiefel
sx0, sy0 = 1.55, -D - 0.28
for dx in (-0.17, 0.17):
    house.tube([(sx0 + dx, sy0 - 0.1, F + 0.02), (sx0 + dx, sy0 + 0.04, F + 0.75), (sx0 + dx, sy0 + 0.1, F + 0.98), (sx0 + dx, sy0 - 0.02, F + 1.07), (sx0 + dx, sy0 - 0.08, F + 0.98)], 0.022, '#a8333a', seg=6)
for k in range(5):
    house.box((sx0, sy0 - 0.055 + k * 0.027, F + 0.18 + k * 0.145), (0.42, 0.03, 0.1), '#b88450', ch=0.008, rot=R(-11, 'X'))
for x, col, sc in ((0.68, '#5a3a28', 1.0), (0.85, '#5a3a28', 1.0), (-0.72, '#8c2f38', 0.82), (-0.86, '#8c2f38', 0.82)):
    house.cyl((x, -D - 0.34, F + 0.11 * sc), 0.065 * sc, 0.2 * sc, col, seg=10)
    house.ell((x, -D - 0.42, F + 0.045 * sc), (0.068 * sc, 0.115 * sc, 0.05 * sc), col, seg=10, rings=6)
    house.cyl((x, -D - 0.34, F + 0.215 * sc), 0.075 * sc, 0.045 * sc, CREAM, seg=10)

# ---------- Holzstapel links unter kleinem Dach ----------
hx = -W - 0.48
ny = [6, 5, 6, 5, 4]
for lvl, n in enumerate(ny):
    for i in range(n):
        y = 1.6 + i * 0.235 + (0.117 if n < 6 else 0) + (0.117 if n == 4 else 0)
        z = 0.12 + lvl * 0.205
        r = random.uniform(0.095, 0.118)
        house.tube([(hx - 0.24, y, z), (hx + 0.2, y, z)], r, random.choice(['#6b4526', '#5e3b20', '#77502e']), seg=9, caps=False)
        house.cyl((0, 0, 0), r * 0.98, 0.014, END, seg=9, smooth=False, M=T(hx - 0.245, y, z) @ R(90, 'Y'))
        house.cyl((0, 0, 0), r * 0.45, 0.02, END_IN, seg=7, smooth=False, M=T(hx - 0.25, y, z) @ R(90, 'Y'))
for y in (1.42, 3.02):
    house.box((hx - 0.2, y, 0.65), (0.08, 0.08, 1.5), WOOD_D, ch=0.015)
house.box((0, 0, 0), (0.78, 1.86, 0.07), '#43261a', M=T(hx + 0.02, 2.22, 1.42) @ R(-14, 'Y'))
house.box((0, 0, 0), (0.72, 1.8, 0.1), SNOW, ch=0.045, M=T(hx + 0.02, 2.22, 1.5) @ R(-14, 'Y'))
# Hackklotz mit Axt
kx, ky = -W - 0.55, -1.2
house.cyl((kx, ky, 0.2), 0.23, 0.4, '#6b4526', seg=14)
house.cyl((kx, ky, 0.405), 0.2, 0.012, END, seg=14)
house.tube([(kx + 0.02, ky, 0.46), (kx - 0.3, ky - 0.04, 0.83)], 0.026, '#b88450', seg=7)
house.box((0, 0, 0), (0.17, 0.045, 0.13), '#9aa0ad', ch=0.012, M=T(kx + 0.02, ky, 0.47) @ R(40, 'Y'))

# ---------- Klohäuschen hinten rechts (begehbar): Brettertür mit Herz steht offen, innen Sitzbank mit Herzloch ----------
OX, OY, OW, OD, OH = 5.8, -1.5, 1.6, 2.0, 2.2   # Mitte, Breite (x), Tiefe (y), Wandhöhe; Eingang vorn (-y), cabin.js kennt dieselben Maße
OPL = ['#c28a55', '#b87f4c', '#cf9560']
KA = math.radians(-25)   # das Häuschen steht um 25° zum Haus gedreht (Tür schaut zur Veranda), cabin.js kennt denselben Winkel
def krot(x, y): return (OX + (x - OX) * math.cos(KA) - (y - OY) * math.sin(KA), OY + (x - OX) * math.sin(KA) + (y - OY) * math.cos(KA))
K0 = len(house.v)
NB = 12
for i in range(NB):   # Rückwand und Front (mit Türöffnung) aus senkrechten Brettern
    x = OX - OW / 2 + (i + 0.5) * OW / NB
    house.box((x, OY + OD / 2, OH / 2 - 0.1), (OW / NB + 0.004, 0.05, OH + 0.2), random.choice(OPL), ch=0.008)
    if abs(x - OX) > 0.45: house.box((x, OY - OD / 2, OH / 2 - 0.1), (OW / NB + 0.004, 0.05, OH + 0.2), random.choice(OPL), ch=0.008)
for sx in (-1, 1):
    for i in range(14):
        y = OY - OD / 2 + (i + 0.5) * OD / 14
        house.box((OX + sx * OW / 2, y, OH / 2 - 0.1), (0.05, OD / 14 + 0.004, OH + 0.2), random.choice(OPL), ch=0.008)
house.box((OX, OY - OD / 2, 1.95), (0.98, 0.06, 0.4), random.choice(OPL), ch=0.008)   # Feld über der Tür
house.box((OX, OY - OD / 2, 2.2), (OW + 0.1, 0.07, 0.12), WOOD_D, ch=0.015)   # Sturz
for sx in (-1, 1): house.box((OX + sx * 0.47, OY - OD / 2 - 0.01, 0.95), (0.06, 0.07, 1.9), WOOD_D, ch=0.012)   # Türpfosten
house.box((OX, OY, 0.03), (OW - 0.08, OD - 0.08, 0.08), '#7a5230', ch=0.01)   # Dielenboden
for i in range(5): house.box((OX - OW / 2 + 0.2 + i * 0.3, OY, 0.075), (0.012, OD - 0.1, 0.01), WOOD_D)
# Tür: links angeschlagen, schließbar (eigener Knoten 'kloDoor', Angel links wie bei der Haustür); das Herz leuchtet (Licht im Häuschen)
hp = [(0.07 * 16 * math.sin(t) ** 3 / 16 * 2.6, 0.07 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16 * 2.6) for t in [i * 2 * math.pi / 28 for i in range(28)]]
kd = B(noise=0.03)
ky = OY - OD / 2 - 0.075
def in_heart(x, z):   # Punkt im Herzumriss (Mitte der Tür, Höhe 1,4)
    px, pz, hit = x - OX, z - 1.4, False
    for i in range(len(hp)):
        (x1, z1), (x2, z2) = hp[i], hp[(i + 1) % len(hp)]
        if (z1 > pz) != (z2 > pz) and px < (x2 - x1) * (pz - z1) / (z2 - z1) + x1: hit = not hit
    return hit
HZ0, HZ1 = 1.4 + min(q[1] for q in hp) - 0.02, 1.4 + max(q[1] for q in hp) + 0.02
for i in range(4):   # vier Bretter; im Herzbereich in kleine Zellen zerlegt, die im Herzumriss fehlen (echter Ausschnitt)
    bx0, bx1, col = OX - 0.47 + i * 0.235, OX - 0.47 + (i + 1) * 0.235, ['#a5703f', '#98653a'][i % 2]
    for z0, z1 in ((0.025, HZ0), (HZ1, 1.875)): kd.box(((bx0 + bx1) / 2, ky - (i % 2) * 0.004, (z0 + z1) / 2), (0.239, 0.045, z1 - z0), col, ch=0.01)
    nc = 14
    for c in range(nc):
        cx0, cx1 = bx0 + (bx1 - bx0) * c / nc, bx0 + (bx1 - bx0) * (c + 1) / nc
        run = None
        for r in range(int((HZ1 - HZ0) / 0.015) + 1):
            za, zb = HZ0 + r * 0.015, min(HZ1, HZ0 + (r + 1) * 0.015)
            solid = not in_heart((cx0 + cx1) / 2, (za + zb) / 2)
            if solid and run is None: run = za
            if (not solid or zb >= HZ1) and run is not None:
                ze = zb if solid else za
                kd.box(((cx0 + cx1) / 2, ky - (i % 2) * 0.004, (run + ze) / 2), ((cx1 - cx0) + 0.002, 0.045, ze - run), col, ch=0.002); run = None
for z in (0.35, 1.78): kd.box((OX, ky - 0.03, z), (0.94, 0.02, 0.07), IRON, ch=0.005)
kd.box((OX + 0.34, ky - 0.04, 0.95), (0.05, 0.03, 0.14), IRON)   # Riegel
for p in kd.v: p.x, p.y = krot(p.x, p.y)
kd.obj('kloDoor', pivot=krot(OX - 0.47, ky) + (0,))
# Innen: Sitzbank mit Herzloch, Klopapier, Haken, Laterne
house.box((OX, OY + OD / 2 - 0.3, 0.4), (0.9, 0.5, 0.8), '#8b5e38', ch=0.02)
house.box((OX, OY + OD / 2 - 0.3, 0.83), (0.96, 0.56, 0.06), '#a47247', ch=0.02)
house.cyl((OX, OY + OD / 2 - 0.3, 0.865), 0.1, 0.012, '#1a120c', seg=12)   # Loch
house.cyl((OX - 0.6, OY + OD / 2 - 0.1, 1.2), 0.07, 0.12, CREAM, seg=10)   # Klopapierrolle
house.tube([(OX + 0.7, OY + OD / 2 - 0.05, 1.7), (OX + 0.7, OY + OD / 2 - 0.12, 1.7)], 0.02, IRON, seg=5)   # Haken
oa = math.degrees(math.atan(0.55 / 0.95)); OL = math.hypot(0.55, 0.95) + 0.12
for sg in (-1, 1):   # Satteldach
    Mo = T(OX, OY, OH + 0.55) @ R(sg * oa, 'Y')
    house.box((0, 0, 0), (OL, OD + 0.3, 0.07), '#43261a', M=Mo @ T(sg * OL / 2, 0, -0.035))
    house.box((0, 0, 0), (OL - 0.08, OD + 0.26, 0.07), SNOW, ch=0.03, M=Mo @ T(sg * (OL / 2 - 0.02), 0, 0.045))
for sy in (-1, 1): house.prism([(-0.8, OH), (0.8, OH), (0.0, OH + 0.55)], -(OY + sy * OD / 2) - 0.03, -(OY + sy * OD / 2) + 0.03, '#8b5e38', M=T(OX, 0, 0) @ XZ)   # Giebeldreieck
house.ell((OX + 0.15, OY - OD / 2 - 0.5, -0.02), (0.8, 0.45, 0.14), SNOW, seg=14, rings=7, noise=0)
house.cyl((OX, OY, -0.15), 0.95, 0.25, '#7b808e', seg=10)   # Fundamentstein
for p in house.v[K0:]: p.x, p.y = krot(p.x, p.y)
# Laterne am Dachbalken (leuchtet, Material shine)

# ---------- Schneewehen am Sockel ----------
for x, y, rx, ry, rz in [(-W - 0.15, D - 0.1, 0.6, 0.5, 0.22), (W + 0.5, D, 0.6, 0.55, 0.25), (W + 0.55, -0.35, 0.45, 0.5, 0.18), (0.4, D + 0.25, 1.1, 0.4, 0.2),
                         (-1.8, D + 0.2, 0.7, 0.4, 0.24), (-W - 0.2, -D - 1.15, 0.5, 0.35, 0.16), (W + 0.25, -D - 1.1, 0.55, 0.4, 0.18), (-W - 0.75, 1.9, 0.5, 0.4, 0.17)]:
    house.ell((x, y, -0.02), (rx, ry, rz), SNOW, seg=16, rings=8, noise=0)

# ---------- Laterne neben der Tür, Lichterkette entlang des Giebels und am Querbalken ----------
lt = B()
lx, ly, lz = 0.78, -D - 0.34, 1.78
house.tube([(lx, -D - 0.1, lz + 0.22), (lx, ly, lz + 0.19)], 0.014, IRON, seg=5)
house.cyl((lx, ly, lz + 0.15), 0.1, 0.08, IRON, seg=8, r2=0.02)
house.cyl((lx, ly, lz - 0.12), 0.065, 0.03, IRON, seg=8)
for dx, dy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
    house.box((lx + dx * 0.055, ly + dy * 0.055, lz), (0.012, 0.012, 0.22), IRON)
lt.box((lx, ly, lz), (0.095, 0.095, 0.19), (1, 1, 1), 'shine', ch=0.012)
lt.box(krot(OX, OY + 0.2) + (1.95,), (0.1, 0.1, 0.2), (1, 0.78, 0.42), 'shine', ch=0.012)   # Laterne im Klohäuschen (warm, nicht weiß)
for zc, hh in ((2.07, 0.03), (1.83, 0.03)): house.box(krot(OX, OY + 0.2) + (zc,), (0.14, 0.14, hh), IRON, ch=0.008)
house.tube([krot(OX, OY + 0.2) + (2.05,), krot(OX, OY + 0.2) + (2.6,)], 0.01, IRON, seg=4)
wire = []
for i in range(49):
    t = i / 48 * 2 - 1
    x = t * (XE - 0.1)
    wire.append((x, YF - 0.09, ZR - abs(x) * SL - 0.21 - 0.07 * abs(math.sin(i * math.pi / 4))))
house.tube(wire, 0.007, '#1f3b26', seg=3, caps=False)
COLS = 24
for i in range(1, 49, 2):
    x, y, z = wire[i]
    lt.ell((x, y - 0.012, z - 0.025), (0.026, 0.026, 0.038), (1, 1, 1), 'shine', seg=6, rings=4)
swag = [(-PX + 2 * PX * i / 48, PY - 0.015, 2.41 - 0.1 * abs(math.sin(i * math.pi / 12))) for i in range(49)]
house.tube(swag, 0.035, '#215c3a', seg=6, caps=False)
for i in range(0, 49, 2):
    x, y, z = swag[i]
    house.ell((x + random.uniform(-0.03, 0.03), y - 0.02, z + random.uniform(-0.03, 0.02)), (0.06, 0.045, 0.045), random.choice(['#2a6e48', '#37895a', '#1f5c3c']), seg=6, rings=4)
for i in range(6, 49, 12):
    x, y, z = swag[i]
    house.ell((x, y - 0.07, z - 0.04), (0.032, 0.032, 0.032), '#e0353a', seg=8, rings=5)
for i in range(3, 49, 6):
    x, y, z = swag[i]
    lt.ell((x, y - 0.075, z - 0.02), (0.022, 0.022, 0.03), (1, 1, 1), 'shine', seg=6, rings=4)
lt.obj('lights')

house.obj('house')
report('blockhaus')
export('blockhaus')
if os.environ.get('PREVIEW'):
    preview('blockhaus', cam=(3.5, -12.5, 4.4), target=(0, 0, 2.0), views=3, size=900)
