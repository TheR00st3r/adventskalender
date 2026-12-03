"""Begehbare Backstube von innen -> public/models/backstube.glb. Raum 7 x 6 m, 3 m hoch, Ursprung Bodenmitte.
Blender: Eingang an der Vorderwand (-Y), Ofen an der Rückwand (+Y). In three.js: Eingang bei z=+3, Ofen bei z=-3.
Wände/Boden sind einseitig (Normalen nach innen). Möbel sind eigene Knoten an ihrem Platz; 'ovenDoor' und 'ovenGlow' hängen an 'oven'.
Materialien: 'paint' (Vertexfarben), 'nightview' (Fensterblick, im Spiel unbeleuchtet mit Vertexfarben), 'ovenglow' (Glut, ebenso),
'shine' (immer hell: Lämpchen, Kerzen). Aufruf: blender --background --python backstube.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

reset()
random.seed(6)
mat('paint', '#ffffff', 0.9)
mat('nightview', '#ffffff', 1.0)
mat('ovenglow', '#ffffff', 0.6)
mat('shine', '#ffd98a', 0.3)

X, Y, H = 3.5, 3.0, 3.0
WOOD, WOOD_D, WOOD_L, CREAM, SNOW, ICING, IRON = '#8a5a32', '#54341c', '#b07a46', '#f0e2c2', '#f4f8ff', '#fbf6ee', '#2a2a31'
RED, GREEN, GOLD, COPPER = '#b8262e', '#2d6e4a', '#e8b13a', '#c0703e'
# Wände: (Name, Drehung). Lokal: x nach rechts (vom Raum aus gesehen), -Y zeigt in den Raum, y=0 ist die Wandfläche.
WALLS = {'back': (T(0, Y, 0), 2 * X), 'right': (T(X, 0, 0) @ R(-90, 'Z'), 2 * Y), 'front': (T(0, -Y, 0) @ R(180, 'Z'), 2 * X), 'left': (T(-X, 0, 0) @ R(90, 'Z'), 2 * Y)}


def shade(hexcol, k):
    c = C(hexcol)
    return (c[0] * k, c[1] * k, c[2] * k)


# ---------- Raum: Dielen, Putzwände mit Holzvertäfelung, Eckbalken ----------
room = B()


def ao_floor(base, k):
    c = C(base)
    def f(p):
        d = min(X - abs(p.x), Y - abs(p.y))
        s = k * (0.6 + 0.4 * min(1.0, max(0.0, d) / 0.9))
        return (c[0] * s, c[1] * s, c[2] * s)
    return f


room.quad((-X, -Y, -0.006), (X, -Y, -0.006), (X, Y, -0.006), (-X, Y, -0.006), '#2a1a0e')
PW = 0.25
npl = int(round(2 * X / PW))
for i in range(npl):
    x0 = -X + i * 2 * X / npl + 0.004; x1 = -X + (i + 1) * 2 * X / npl - 0.004
    y = -Y
    first = random.uniform(0.4, 1.8)
    while y < Y - 0.001:
        ln = first if y == -Y else random.uniform(1.3, 2.4)
        ye = min(Y, y + ln)
        col = random.choice(['#a8723e', '#9a6736', '#b47f49', '#8f5e32'])
        k = random.uniform(0.93, 1.07)
        n = max(1, int((ye - y) / 0.7) + 1)
        for j in range(n):
            a = y + (ye - y) * j / n + (0.003 if j == 0 else 0); b_ = y + (ye - y) * (j + 1) / n - (0.003 if j == n - 1 else 0)
            room.quad((x0, a, 0), (x1, a, 0), (x1, b_, 0), (x0, b_, 0), ao_floor(col, k))
        y = ye

WH = 1.0   # Höhe der Vertäfelung
for name, (M, W) in WALLS.items():
    nu = int(W / 0.5) + 1
    zs = [WH, 1.25, 1.7, 2.3, 2.72, H]
    zk = [0.86, 0.97, 1.0, 0.93, 0.8, 0.66]
    for i in range(nu):
        u0, u1 = -W / 2 + W * i / nu, -W / 2 + W * (i + 1) / nu
        for j in range(len(zs) - 1):
            def col(p, M=M, W=W):
                l = M.inverted() @ p
                kz = spline(list(zip(zs, zk)), l.z)
                kc = 0.72 + 0.28 * min(1.0, (W / 2 - abs(l.x)) / 0.8)
                return shade('#ecd3a4', kz * kc)
            room.add([(u0, 0, zs[j]), (u1, 0, zs[j]), (u1, 0, zs[j + 1]), (u0, 0, zs[j + 1])], [(0, 1, 2, 3)], col, M=M)
    room.add([(-W / 2, -0.004, 0), (W / 2, -0.004, 0), (W / 2, -0.004, WH), (-W / 2, -0.004, WH)], [(0, 1, 2, 3)], '#3a2312', M=M)
    nb = int(round(W / 0.19))
    for i in range(nb):
        u0, u1 = -W / 2 + W * i / nb + 0.005, -W / 2 + W * (i + 1) / nb - 0.005
        base = random.choice(['#8a5a32', '#7d5130', '#936338'])
        cz = (W / 2 - abs((u0 + u1) / 2))
        kc = 0.7 + 0.3 * min(1.0, cz / 0.8)
        room.add([(u0, -0.016, 0.09), (u1, -0.016, 0.09), (u1, -0.016, WH - 0.04), (u0, -0.016, WH - 0.04)], [(0, 1, 2, 3)],
                 lambda p, base=base, kc=kc: shade(base, kc * (0.75 + 0.25 * min(1.0, p.z / 0.5))), M=M)
    room.box((0, -0.022, 0.05), (W, 0.044, 0.1), WOOD_D, M=M)
    room.box((0, -0.03, WH - 0.01), (W, 0.06, 0.06), WOOD_D, M=M)
    room.box((0, -0.025, H - 0.22), (W, 0.05, 0.08), WOOD_D, M=M)
    for u in (-W / 2 + 0.06, W / 2 - 0.06):
        room.box((u, -0.04, H / 2), (0.12, 0.08, H), WOOD_D, M=M)

# Backsteinfeld hinter dem Ofen
OX = -0.9
room.add([(OX - 1.15, -0.008, 0.02), (OX + 1.15, -0.008, 0.02), (OX + 1.15, -0.008, H - 0.18), (OX - 1.15, -0.008, H - 0.18)], [(0, 1, 2, 3)], '#bfae9a', M=T(0, Y, 0))
bricks(room, (OX - 1.15, Y - 0.008, 0.02), (1, 0, 0), 2.3, 0.02, H - 0.18, bw=0.24, bh=0.115)

# ---------- Fenster mit Nachtblick ----------
night = B()


def night_view(M, w, h, seed):
    """Blick in die verschneite Nacht: lokal x/z in der Fensterfläche, kleine Tiefenstufen verhindern Flimmern."""
    rnd = random.Random(seed)
    def quad(pts, col, d):
        night.add([(x, -0.012 - d * 0.0012, z) for x, z in pts], [list(range(len(pts)))], col, 'nightview', M=M)
    x0, x1, z0, z1 = -w / 2, w / 2, -h / 2, h / 2
    top, hor = C('#0b1238'), C('#3a4f8c')
    nz = 5
    for j in range(nz):
        a, b_ = z0 + h * j / nz, z0 + h * (j + 1) / nz
        def col(p, M=M):
            t = max(0.0, min(1.0, ((M.inverted() @ p).z - z0) / h))
            return lerp3(hor, top, t ** 0.7)
        quad([(x0, a), (x1, a), (x1, b_), (x0, b_)], col, 0)
    for _ in range(34):
        x, z, s = rnd.uniform(x0 + 0.03, x1 - 0.03), rnd.uniform(-0.02, z1 - 0.03), rnd.uniform(0.004, 0.009)
        quad([(x - s, z), (x, z - s), (x + s, z), (x, z + s)], C('#fff6d8'), 1)
    mx, mz = w * 0.27, h * 0.26
    quad([(mx + math.cos(a) * 0.1, mz + math.sin(a) * 0.1) for a in (i / 20 * 6.283 for i in range(20))], C('#fdf3cc'), 2)
    for k, (base, amp, col) in enumerate(((-0.1, 0.07, '#7f93c8'), (-0.25, 0.06, '#c6d4f2'))):
        n = 12
        hill = [(x0 + w * i / n, base + amp * math.sin(i * 0.7 + k * 2.4 + seed)) for i in range(n + 1)]
        for (xa, za), (xb, zb) in zip(hill, hill[1:]):
            quad([(xa, z0), (xb, z0), (xb, zb), (xa, za)], C(col), 3 + k * 3)
        for t in range(5 - k * 2):
            x = rnd.uniform(x0 + 0.1, x1 - 0.1); zb = base + amp * math.sin((x - x0) / w * n * 0.7 + k * 2.4 + seed) - 0.02
            s = 0.2 + 0.08 * k + rnd.uniform(-0.03, 0.03)
            for e in range(3):
                hw, za = s * 0.34 * (1 - e * 0.22), zb + e * s * 0.26
                quad([(x - hw, za), (x + hw, za), (x, za + s * 0.46)], C('#13253c' if k == 0 else '#16402f'), 4 + k * 3 + e * 0.2)
    hx, hz = -w * 0.22, -0.25
    quad([(hx - 0.11, hz - 0.06), (hx + 0.11, hz - 0.06), (hx + 0.11, hz + 0.09), (hx - 0.11, hz + 0.09)], C('#4a3040'), 9)
    quad([(hx - 0.14, hz + 0.085), (hx + 0.14, hz + 0.085), (hx, hz + 0.2)], C('#eef4ff'), 10)
    for s in (-0.05, 0.05):
        quad([(hx + s - 0.025, hz), (hx + s + 0.025, hz), (hx + s + 0.025, hz + 0.05), (hx + s - 0.025, hz + 0.05)], C('#ffcc66'), 11)
    for _ in range(40):
        x, z, s = rnd.uniform(x0 + 0.02, x1 - 0.02), rnd.uniform(z0 + 0.02, z1 - 0.02), rnd.uniform(0.004, 0.008)
        quad([(x - s, z), (x, z - s), (x + s, z), (x, z + s)], C('#ffffff'), 12)


def window(wall, u, z, w, h, seed):
    M = WALLS[wall][0] @ T(u, 0, z)
    night_view(M, w, h, seed)
    for s in (-1, 1):
        room.box((s * (w / 2 + 0.04), -0.045, 0), (0.09, 0.09, h + 0.17), CREAM, ch=0.012, M=M)
        room.box((0, -0.045, s * (h / 2 + 0.04)), (w + 0.17, 0.09, 0.09), CREAM, ch=0.012, M=M)
    room.box((0, -0.04, 0), (0.045, 0.04, h), CREAM, M=M)
    room.box((0, -0.04, 0.08), (w, 0.04, 0.045), CREAM, M=M)
    for s in (-1, 1):   # Schnee in den unteren Scheibenecken
        room.prism([(s * w / 2, -h / 2), (s * 0.03, -h / 2), (s * w * 0.18, -h / 2 + 0.05), (s * w * 0.36, -h / 2 + 0.06), (s * w / 2, -h / 2 + 0.14)], 0.022, 0.032, SNOW, M=M @ XZ)
    room.box((0, -0.11, -h / 2 - 0.115), (w + 0.34, 0.22, 0.06), WOOD, ch=0.012, M=M)
    # Kerze und Zapfen auf der Fensterbank
    cx = -w * 0.3
    room.cyl((cx, -0.13, -h / 2 - 0.02), 0.032, 0.13, RED, M=M, seg=10)
    room.ell((cx, -0.13, -h / 2 + 0.075), (0.016, 0.016, 0.032), (1, 1, 1), 'shine', M=M, seg=8, rings=5)
    for k in range(3):
        room.ell((w * 0.22 + k * 0.08, -0.12 - 0.02 * (k % 2), -h / 2 - 0.055), (0.035, 0.035, 0.032), ['#7a4a28', RED, GOLD][k], M=M, seg=8, rings=5)
    # Vorhänge (gerafft) und Stange
    room.tube([(-w / 2 - 0.32, -0.12, h / 2 + 0.17), (w / 2 + 0.32, -0.12, h / 2 + 0.17)], 0.018, WOOD_D, M=M, seg=6)
    for s in (-1, 1):
        n, rows = 14, []
        for zz, wd, off in ((h / 2 + 0.17, 0.3, 0.0), (0.12, 0.24, 0.02), (-h * 0.22, 0.11, 0.09), (-h / 2 - 0.22, 0.2, 0.04)):
            rows.append([(s * (w / 2 + 0.28 - off * 0.3 - wd * i / n), -0.12 - 0.028 * math.sin(i * 1.9), zz) for i in range(n + 1)])
        vs = [p for r in rows for p in r]
        for flip in (False, True):
            fs = []
            for r in range(len(rows) - 1):
                for i in range(n):
                    a = r * (n + 1) + i; q = [a, a + 1, a + n + 2, a + n + 1]
                    fs.append(q[::-1] if (s < 0) != flip else q)
            room.add(vs, fs, lambda p: shade(RED, 0.85 + 0.15 * math.sin(p.x * 40 + p.y * 40)), M=M, smooth=True)
        room.box((s * (w / 2 + 0.17), -0.13, -h * 0.22), (0.16, 0.08, 0.05), GOLD, ch=0.012, M=M)


window('right', -0.2, 1.74, 1.5, 1.1, 1)     # rechte Wand, Mitte bei Blender y = +0.2
window('front', 2.1, 1.74, 1.1, 1.0, 4)      # Vorderwand, Blender x = -2.1

# ---------- Ausgang ----------
DW, DH = 1.0, 2.1
for s in (-1, 1):
    room.box((s * (DW / 2 + 0.07), -Y + 0.05, (DH + 0.07) / 2), (0.13, 0.1, DH + 0.07), WOOD_D, ch=0.015)
room.box((0, -Y + 0.05, DH + 0.1), (DW + 0.34, 0.12, 0.14), WOOD_D, ch=0.02)
room.box((0, -Y + 0.012, DH / 2), (DW, 0.014, DH), '#101a38')     # Nacht hinter der Tür
room.box((0, -Y + 0.12, 0.012), (DW + 0.1, 0.22, 0.024), '#8a8f9c')
ex = B()
yd = -Y + 0.05
for i in range(5):
    ex.box((-DW / 2 + (i + 0.5) * DW / 5, yd, 0.025 + DH / 2), (DW / 5 - 0.007, 0.05, DH - 0.03), ['#2f6e52', '#296048'][i % 2], ch=0.008)
yf = yd + 0.034
for z in (0.35, 1.75):
    ex.box((0, yf, z), (DW - 0.1, 0.02, 0.12), '#1f4a38', ch=0.006)
    ex.box((-0.28, yf + 0.012, z), (0.42, 0.012, 0.045), IRON)
ex.tube([(math.cos(i / 18 * 6.283) * 0.2, yf + 0.04, 1.42 + math.sin(i / 18 * 6.283) * 0.2) for i in range(18)], 0.055, '#2d7a4a', seg=6, cyclic=True)
for i in range(8):
    a = i / 8 * 6.283 + 0.3
    ex.ell((math.cos(a) * 0.2, yf + 0.09, 1.42 + math.sin(a) * 0.2), (0.027, 0.027, 0.027), RED, seg=8, rings=5)
for s in (-1, 1):
    ex.tube([(0, yf + 0.1, 1.22), (s * 0.1, yf + 0.09, 1.27), (s * 0.09, yf + 0.09, 1.17), (0, yf + 0.1, 1.22), (s * 0.06, yf + 0.09, 1.08)], 0.02, GOLD, seg=5)
ex.cyl((DW / 2 - 0.13, yf, 1.02), 0.03, 0.05, GOLD, rot=R(90, 'X'), seg=10)
ex.ell((DW / 2 - 0.13, yf + 0.045, 1.02), (0.045, 0.035, 0.045), GOLD, seg=10, rings=6)
ex.obj('exitDoor', pivot=(-DW / 2, yd, 0.0))
empty('exitAnchor', (0, -Y + 0.55, 0))
empty('spawn', (0, -1.9, 0))

room.obj('room')
night.obj('nightview')

# ---------- Decke mit Balken ----------
ceil = B()
n = 22
for i in range(n):
    x0, x1 = -X + 2 * X * i / n + 0.004, -X + 2 * X * (i + 1) / n - 0.004
    c = random.choice(['#9a6c42', '#8c6038', '#a5764a'])
    for j in range(3):
        a, b_ = -Y + 2 * Y * j / 3, -Y + 2 * Y * (j + 1) / 3
        ceil.quad((x0, a, H), (x0, b_, H), (x1, b_, H), (x1, a, H), shade(c, 0.9))
ceil.quad((-X, -Y, H + 0.004), (-X, Y, H + 0.004), (X, Y, H + 0.004), (X, -Y, H + 0.004), '#2a1a0e')
for y in (-1.9, 0.1, 2.0):
    ceil.box((0, y, H - 0.09), (2 * X, 0.18, 0.18), '#6a4224', ch=0.025)
    for x in (-2.4, 2.4):
        for s in (-1, 1):
            ceil.box((x + s * 0.01, y, H - 0.09), (0.05, 0.19, 0.19), IRON)
ceil.obj('ceiling')

# ---------- Ofen ----------
OF, OB = 2.1, Y - 0.01      # Vorder-/Rückseite
ov = B()
STONE, STONE_D, MORTAR = '#8f8a86', '#6f6a68', '#bfae9a'


def block(x0, x1, y0, y1, z0, z1, faces=('front',), col=MORTAR):
    ov.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), col)
    if 'front' in faces: bricks(ov, (x0, y0, z0), (1, 0, 0), x1 - x0, z0, z1, bw=0.22, bh=0.11)
    if 'right' in faces: bricks(ov, (x1, y0, z0), (0, 1, 0), y1 - y0, z0, z1, bw=0.22, bh=0.11)
    if 'left' in faces: bricks(ov, (x0, y1, z0), (0, -1, 0), y1 - y0, z0, z1, bw=0.22, bh=0.11)


block(OX - 0.85, OX - 0.4, OF, OB, 0.1, 1.55, ('front', 'left'))
block(OX + 0.4, OX + 0.85, OF, OB, 0.1, 1.55, ('front', 'right'))
block(OX - 0.85, OX + 0.85, OF, OB, 1.55, 1.84, ('front', 'left', 'right'))
block(OX - 0.4, OX + 0.4, OF, OF + 0.12, 0.68, 0.84, ('front',))
ov.box((OX, (OF + OB) / 2 - 0.02, 0.05), (1.8, OB - OF + 0.06, 0.1), STONE, ch=0.02)
# Holzfach unter dem Backraum
ov.box((OX, OF + 0.5, 0.39), (0.8, 0.02, 0.58), '#1c120c')
ov.box((OX, OF + 0.3, 0.76), (0.8, 0.4, 0.16), '#2a1a10')
for row, cnt in enumerate((5, 4, 3)):
    for i in range(cnt):
        x = OX + (i - (cnt - 1) / 2) * 0.15 + random.uniform(-0.01, 0.01); z = 0.17 + row * 0.12
        ln = random.uniform(0.34, 0.42)
        ov.cyl((x, OF + 0.05 + ln / 2, z), 0.068, ln, '#6e4424', rot=R(90, 'X'), seg=9, caps=False)
        ov.cyl((x, OF + 0.052, z), 0.068, 0.004, '#d8ab6e', rot=R(90, 'X'), seg=9)
        ov.cyl((x, OF + 0.048, z), 0.028, 0.004, '#b7854e', rot=R(90, 'X'), seg=8)
# Backraum (innen rußig, vorne vom Feuer warm)
CX0, CX1, CY1, CZ0, CZ1 = OX - 0.4, OX + 0.4, OF + 0.7, 0.9, 1.5


def soot(p):
    t = max(0.0, min(1.0, (p.y - OF) / (CY1 - OF)))
    return lerp3(C('#231713'), C('#7a2f12'), t ** 2)


def floorc(p):
    t = max(0.0, min(1.0, (p.y - OF) / (CY1 - OF)))
    return lerp3(C('#5a4a42'), C('#a8481c'), t ** 2)


ys = [OF, OF + 0.25, OF + 0.5, CY1]
# Seitenwände und Decke 5 mm nach innen: bei CX0/CX1/CZ1 liegen die Flächen der Mauerblöcke und der Deckplatte (sonst Flimmern)
IX0, IX1, IZ1 = CX0 + 0.005, CX1 - 0.005, CZ1 - 0.005
for a, b_ in zip(ys, ys[1:]):
    ov.quad((CX0, a, CZ0), (CX1, a, CZ0), (CX1, b_, CZ0), (CX0, b_, CZ0), floorc)
    ov.quad((CX0, a, IZ1), (CX0, b_, IZ1), (CX1, b_, IZ1), (CX1, a, IZ1), soot)
    ov.quad((IX0, a, CZ0), (IX0, b_, CZ0), (IX0, b_, CZ1), (IX0, a, CZ1), soot)
    ov.quad((IX1, a, CZ0), (IX1, a, CZ1), (IX1, b_, CZ1), (IX1, b_, CZ0), soot)
ov.box((OX, (CY1 + OB) / 2, 1.2), (0.8, OB - CY1, 0.72), '#1c110d')
ov.box((OX, (OF + CY1) / 2, 0.862), (0.8, CY1 - OF, 0.07), STONE_D)
ov.box((OX, OF - 0.04, 0.859), (1.02, 0.14, 0.074), STONE, ch=0.015)     # Sims vor dem Backraum (Oberkante knapp unter dem Boden)
# Rundbogen
arc = [(OX + 0.4 * math.cos(math.pi - math.pi * i / 14), 1.28 + 0.17 * math.sin(math.pi * i / 14)) for i in range(15)]
fill = [(OX - 0.4, 1.55)] + arc + [(OX + 0.4, 1.55)]
ov.prism(fill, -(OF + 0.1), -OF, MORTAR, M=XZ)
ov.box((OX, OF + 0.4, 1.525), (0.8, 0.65, 0.05), '#1c110d')
for i in range(13):
    a = math.pi - math.pi * (i + 0.5) / 13
    p = (OX + 0.46 * math.cos(a), OF - 0.008, 1.28 + 0.22 * math.sin(a))
    ov.box(p, (0.075 if i != 6 else 0.1, 0.045, 0.11 if i != 6 else 0.15), BRICKS[i % 5] if i != 6 else STONE, ch=0.008, rot=R(90 - math.degrees(a), 'Y'))
for s in (-1, 1):
    for k in range(4):
        ov.box((OX + s * 0.455, OF - 0.008, 0.955 + k * 0.095), (0.1, 0.045, 0.085), BRICKS[(k + s) % 5], ch=0.008)
# Sims mit Zinnkannen und Kerzen
ov.box((OX, (OF + OB) / 2 - 0.04, 1.885), (1.86, OB - OF + 0.1, 0.09), WOOD_D, ch=0.02)
for x, hh, col in ((-0.74, 0.17, '#3f6fb0'), (-0.58, 0.12, '#f0e6d2'), (0.72, 0.2, COPPER)):
    ov.cyl((OX + x, OF + 0.06, 1.93 + hh / 2), 0.055, hh, col, seg=12, r2=0.042)
    ov.cyl((OX + x, OF + 0.06, 1.93 + hh + 0.01), 0.048, 0.022, WOOD, seg=12)
for x in (0.46, 0.58):
    ov.cyl((OX + x, OF + 0.05, 1.99), 0.022, 0.12, CREAM, seg=8)
    ov.ell((OX + x, OF + 0.05, 2.08), (0.012, 0.012, 0.025), (1, 1, 1), 'shine', seg=6, rings=4)
# Kachelhaube und Abzug
def tiles(p00, p10, p11, p01, nu, nv):
    P = lambda u, v: tuple(Vector(p00).lerp(Vector(p10), u).lerp(Vector(p01).lerp(Vector(p11), u), v))
    ov.quad(P(0, 0), P(1, 0), P(1, 1), P(0, 1), '#d8d0bc')
    nrm = (Vector(p10) - Vector(p00)).cross(Vector(p01) - Vector(p00)).normalized() * 0.008
    for j in range(nv):
        for i in range(nu):
            a, b_, c, d = i / nu + 0.06 / nu, (i + 1) / nu - 0.06 / nu, j / nv + 0.07 / nv, (j + 1) / nv - 0.07 / nv
            col = random.choice(['#2f7a5a', '#37866a', '#28694e'])
            ov.quad(*(tuple(Vector(q) + nrm) for q in (P(a, c), P(b_, c), P(b_, d), P(a, d))), col)


hz0, hz1 = 1.93, 2.5
lo = (OX - 0.82, OX + 0.82, OF + 0.04); hi = (OX - 0.36, OX + 0.36, OF + 0.4)
tiles((lo[0], lo[2], hz0), (lo[1], lo[2], hz0), (hi[1], hi[2], hz1), (hi[0], hi[2], hz1), 8, 4)
tiles((lo[1], lo[2], hz0), (lo[1], OB, hz0), (hi[1], OB, hz1), (hi[1], hi[2], hz1), 5, 4)
tiles((lo[0], OB, hz0), (lo[0], lo[2], hz0), (hi[0], hi[2], hz1), (hi[0], OB, hz1), 5, 4)
tiles((hi[0], hi[2], hz1), (hi[1], hi[2], hz1), (hi[1], hi[2], H), (hi[0], hi[2], H), 4, 3)
tiles((hi[1], hi[2], hz1), (hi[1], OB, hz1), (hi[1], OB, H), (hi[1], hi[2], H), 3, 3)
tiles((hi[0], OB, hz1), (hi[0], hi[2], hz1), (hi[0], hi[2], H), (hi[0], OB, H), 3, 3)
ov.box((OX, OF + 0.39, hz1), (0.8, 0.06, 0.06), WOOD_D, ch=0.012)
oven = ov.obj('oven', pivot=(OX, (OF + Y) / 2, 0))

# Ofentür (gusseisern, Angel links)
od = B()
dy = OF - 0.055
outline_ = [(OX - 0.43, 0.905)] + [(OX + 0.43, 0.905)] + [(OX + 0.43 * math.cos(math.pi * i / 14), 1.29 + 0.2 * math.sin(math.pi * i / 14)) for i in range(15)]
od.prism(outline_, -(dy + 0.015), -(dy - 0.015), '#33333c', M=XZ)
od.tube([(OX + (x - OX) * 0.93, dy - 0.02, 1.19 + (z - 1.19) * 0.9) for x, z in outline_], 0.012, '#4a4a55', seg=5, cyclic=True)
for z in (0.99, 1.3):
    od.box((OX - 0.18, dy - 0.022, z), (0.5, 0.014, 0.045), '#1e1e24', ch=0.004)
    for x in (-0.38, -0.2, -0.02):
        od.ell((OX + x, dy - 0.032, z), (0.012, 0.008, 0.012), '#55555f', seg=8, rings=4)
od.tube([(OX + 0.28, dy - 0.02, 1.06), (OX + 0.28, dy - 0.07, 1.07), (OX + 0.28, dy - 0.07, 1.23), (OX + 0.28, dy - 0.02, 1.24)], 0.013, GOLD, seg=6)
od.cyl((OX + 0.02, dy - 0.016, 1.16), 0.09, 0.012, '#22222a', rot=R(90, 'X'), seg=16)
for k in (-1, 0, 1):
    od.box((OX + 0.02 + k * 0.045, dy - 0.02, 1.16), (0.022, 0.008, 0.11 - abs(k) * 0.03), (1, 0.45, 0.12), 'ovenglow')
od.obj('ovenDoor', pivot=(OX - 0.44, dy, 0.905), parent=oven)

# Glut hinten im Backraum
gl = B()
def fire(p):
    t = max(0.0, min(1.0, (p.z - CZ0) / 0.45))
    return lerp3(C('#e8741c'), C('#3a0a04'), t ** 0.6)


zs = [CZ0, 0.98, 1.1, 1.25, CZ1]
for a, b_ in zip(zs, zs[1:]):
    gl.quad((CX0, CY1 - 0.004, a), (CX1, CY1 - 0.004, a), (CX1, CY1 - 0.004, b_), (CX0, CY1 - 0.004, b_), fire, 'ovenglow')
for i in range(26):
    x = OX + random.uniform(-0.36, 0.36); y = CY1 - 0.03 - random.uniform(0, 0.07)
    gl.ell((x, y, CZ0 + 0.012), (0.03 + random.random() * 0.02, 0.028, 0.018 + random.random() * 0.012), random.choice([C('#ff7a1a'), C('#ffb43c'), C('#c8340c'), C('#4a1408')]), 'ovenglow', seg=7, rings=4)
for i in range(9):
    x = OX - 0.3 + i * 0.075 + random.uniform(-0.02, 0.02); hh = random.uniform(0.07, 0.17)
    gl.cyl((x, CY1 - 0.045, CZ0 + 0.02 + hh / 2), 0.028, hh, lambda p, hh=hh: lerp3(C('#ffb020'), C('#e02800'), min(1.0, (p.z - CZ0) / 0.12)), 'ovenglow', seg=6, r2=0.001, caps=False)
gl.obj('ovenGlow', pivot=(OX, CY1 - 0.05, CZ0), parent=oven)
empty('ovenSlot', (OX, OF + 0.27, CZ0), parent=oven)

# ---------- Arbeitstisch (Platte 1,8 x 0,9 m, Oberkante 0,90 m) ----------
tb = B()
TX, TY, TW, TD, TH = 0.0, 0.1, 1.8, 0.9, 0.9
for i in range(5):
    tb.box((TX, TY - TD / 2 + (i + 0.5) * TD / 5, TH - 0.035), (TW, TD / 5 - 0.003, 0.07), ['#d3a469', '#c99a5e', '#daae74'][i % 3], ch=0.006)
for sx in (-1, 1):
    tb.box((TX + sx * (TW / 2 + 0.025), TY, TH - 0.035), (0.05, TD, 0.07), '#a8743f', ch=0.008)
    for sy in (-1, 1):
        x, y = TX + sx * (TW / 2 - 0.09), TY + sy * (TD / 2 - 0.09)
        tb.lathe([(0, 0), (0.035, 0), (0.05, 0.05), (0.038, 0.1), (0.055, 0.2), (0.055, 0.25), (0.036, 0.4), (0.048, 0.6), (0.052, 0.62)], WOOD, seg=10, M=T(x, y, 0))
        tb.box((x, y, 0.73), (0.11, 0.11, 0.21), WOOD, ch=0.01)
for sy in (-1, 1):
    tb.box((TX, TY + sy * (TD / 2 - 0.09), 0.755), (TW - 0.18, 0.045, 0.15), WOOD, ch=0.006)
for sx in (-1, 1):
    tb.box((TX + sx * (TW / 2 - 0.09), TY, 0.755), (0.045, TD - 0.18, 0.15), WOOD, ch=0.006)
    tb.box((TX + sx * 0.4, TY - TD / 2 + 0.062, 0.755), (0.5, 0.014, 0.1), '#a06d3c', ch=0.004)
    tb.ell((TX + sx * 0.4, TY - TD / 2 + 0.045, 0.755), (0.02, 0.018, 0.02), GOLD, seg=8, rings=5)
for i in range(4):
    tb.box((TX, TY - 0.25 + i * 0.167, 0.2), (TW - 0.2, 0.155, 0.03), '#9a6a3c', ch=0.004)
for k in range(3):
    tb.lathe([(0, 0), (0.08, 0), (0.14 - k * 0.012, 0.075), (0.125 - k * 0.012, 0.072), (0.07, 0.015), (0, 0.014)], ['#e8dcc4', '#3f6fb0', '#b8322e'][k], seg=16, M=T(-0.5, TY, 0.215 + k * 0.04))
tb.lathe([(0, 0), (0.15, 0), (0.18, 0.13), (0.165, 0.13), (0.135, 0.02), (0, 0.02)], '#a8793f', seg=14, M=T(0.45, TY, 0.215))
for i in range(11):
    a = i * 2.4; r = 0.1 * math.sqrt(i / 11)
    tb.ell((0.45 + math.cos(a) * r, TY + math.sin(a) * r, 0.31 + 0.035 * (1 - r * 8)), (0.052, 0.052, 0.047), ['#c8242c', '#d8602c', '#a81e28'][i % 3], seg=9, rings=6)
table = tb.obj('worktable', pivot=(TX, TY, 0))
empty('tableTop', (TX, TY, TH), parent=table)

# ---------- Verziertisch unter dem Fenster (0,75 x 1,5 m, Oberkante 0,85 m) ----------
dt = B()
CXd, CYd, DTH = 2.95, 0.2, 0.85
for sx in (-1, 1):
    for sy in (-1, 1):
        dt.box((CXd + sx * 0.3, CYd + sy * 0.67, 0.4), (0.07, 0.07, 0.8), WOOD_D, ch=0.01)
dt.box((CXd, CYd, 0.81), (0.76, 1.52, 0.05), WOOD, ch=0.008)
dt.box((CXd, CYd, 0.842), (0.78, 1.54, 0.016), '#f6f0e2', ch=0.004)    # Tischtuch
for s in (-1, 1):
    dt.box((CXd + s * 0.392, CYd, 0.77), (0.008, 1.544, 0.15), '#f6f0e2')
    dt.box((CXd + s * 0.397, CYd, 0.725), (0.004, 1.546, 0.03), RED)
    dt.box((CXd, CYd + s * 0.772, 0.77), (0.784, 0.008, 0.15), '#f6f0e2')
    dt.box((CXd, CYd + s * 0.777, 0.725), (0.786, 0.004, 0.03), RED)
deco_t = dt.obj('decotable', pivot=(CXd, CYd, 0))
empty('decoTop', (CXd, CYd, DTH), parent=deco_t)

# Hocker
st = B()
for x, y in ((2.25, 0.55),):
    st.cyl((x, y, 0.5), 0.18, 0.05, WOOD, seg=16)
    st.ell((x, y, 0.53), (0.16, 0.16, 0.03), RED, seg=14, rings=6)
    for i in range(3):
        a = i * 2.094 + 0.5
        st.tube([(x + math.cos(a) * 0.17, y + math.sin(a) * 0.17, 0.0), (x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, 0.49)], 0.025, WOOD_D, seg=6)
st.obj('stool', pivot=(2.25, 0.55, 0))


# ---------- Regal mit Vorratsgläsern (linke Wand) ----------
def jar(b, M, x, y, z, r, h, fill, lid=RED):
    b.cyl((x, y, z + h * 0.34), r, h * 0.68, fill, M=M, seg=8)
    b.cyl((x, y, z + h * 0.76), r, h * 0.16, '#cfe4ea', M=M, seg=8, r2=r * 0.85, caps=False)
    b.cyl((x, y, z + h * 0.92), r * 0.9, h * 0.16, lid, M=M, seg=8)
    b.box((x, y - r * 0.98, z + h * 0.36), (r * 1.1, 0.006, h * 0.24), '#f6ecd2', M=M)


def tin(b, M, x, y, z, r, h, col):
    b.cyl((x, y, z + h / 2), r, h, col, M=M, seg=10)
    b.cyl((x, y, z + h + 0.008), r * 1.05, 0.024, GOLD, M=M, seg=10)
    b.cyl((x, y, z + h * 0.45), r * 1.012, h * 0.22, CREAM, M=M, seg=10, caps=False)


def loaf(b, M, x, y, z, rx, col='#b9742f'):
    b.ell((x, y, z + 0.055), (rx, 0.09, 0.07), col, M=M, seg=10, rings=6)
    for k in (-1, 0, 1):
        b.box((x + k * rx * 0.45, y, z + 0.121), (0.025, 0.1, 0.012), '#e8c27a', rot=R(30, 'Z'), M=M)


sh = B()
M = WALLS['left'][0] @ T(0.7, 0, 0)    # lokal x = Blender y, -y = in den Raum
SW_ = 2.2
for s in (-1, 0, 1):
    sh.box((s * (SW_ / 2 - 0.02), -0.17, 1.16), (0.05, 0.34, 2.26), WOOD_D, ch=0.008, M=M)
boards = (0.12, 0.62, 1.14, 1.64, 2.14)
for z in boards:
    sh.box((0, -0.19, z), (SW_ + 0.08, 0.38, 0.045), WOOD, ch=0.008, M=M)
sh.box((0, -0.19, 2.31), (SW_ + 0.14, 0.4, 0.05), WOOD_D, ch=0.012, M=M)
FILL = ['#f2ead8', '#8a5424', '#d9a03c', '#c8242c', '#e8d29a', '#4e2c18', '#7a9a3c', '#e89a3c']
top = lambda z: z + 0.023
x = -0.98
for i in range(6):
    jar(sh, M, x + i * 0.175, -0.19, top(1.14), 0.07, 0.24 + 0.06 * (i % 3 == 0), FILL[i])
for i, col in enumerate((RED, '#2f5e9a', GREEN)):
    tin(sh, M, 0.18 + i * 0.33, -0.19, top(1.14), 0.11, 0.19 + 0.05 * (i % 2), col)
for i in range(4):
    jar(sh, M, -0.9 + i * 0.22, -0.19, top(1.64), 0.085, 0.3 - 0.04 * (i % 2), FILL[(i + 4) % 8], GREEN)
for i in range(5):   # Teller hochkant
    sh.cyl((0.22 + i * 0.19, -0.1, top(1.64) + 0.13), 0.13, 0.018, '#f2ede0', M=M, rot=R(80, 'X'), seg=12)
    sh.cyl((0.22 + i * 0.19, -0.11, top(1.64) + 0.13), 0.075, 0.012, ['#3f6fb0', RED][i % 2], M=M, rot=R(80, 'X'), seg=10)
loaf(sh, M, -0.82, -0.2, top(0.62), 0.17)
loaf(sh, M, -0.46, -0.2, top(0.62), 0.15, '#9c5a24')
loaf(sh, M, -0.14, -0.19, top(0.62), 0.13)
for k in range(2):
    sh.lathe([(0, 0), (0.07, 0), (0.16, 0.1), (0.145, 0.1), (0.06, 0.015), (0, 0.014)], ['#e8dcc4', '#b8322e'][k], seg=18, M=M @ T(0.35 + k * 0.45, -0.19, top(0.62)))
for k in range(6):
    sh.ell((0.35 + math.cos(k) * 0.07, -0.19 + math.sin(k * 1.7) * 0.06, top(0.62) + 0.075), (0.028, 0.035, 0.026), '#f6e8cc', M=M, seg=8, rings=5)
for i, wd in enumerate((0.42, 0.36)):   # Kisten unten
    xx = -0.7 + i * 0.52
    sh.box((xx, -0.2, top(0.12) + 0.13), (wd, 0.3, 0.26), '#a8793f', ch=0.01, M=M)
    for z in (0.06, 0.2):
        sh.box((xx, -0.354, top(0.12) + z), (wd + 0.006, 0.01, 0.05), WOOD_D, M=M)
for i in range(3):
    jar(sh, M, 0.3 + i * 0.3, -0.19, top(0.12), 0.11, 0.38, FILL[(i * 3) % 8], WOOD)
for i in range(7):   # oberstes Brett: Krüge und Nussknacker-Dekor
    tin(sh, M, -0.9 + i * 0.3, -0.2, top(2.14), 0.055 + 0.015 * (i % 2), 0.07 + 0.04 * (i % 3 == 0), ['#e8dcc4', COPPER, '#3f6fb0'][i % 3])
sh.obj('shelf', pivot=(-X, 0.7, 0))

# ---------- Anrichte an der Rückwand (rechts vom Ofen) ----------
dr = B()
M = WALLS['back'][0] @ T(2.05, 0, 0)
dr.box((0, -0.25, 0.46), (1.7, 0.5, 0.86), '#4a7a6a', ch=0.012, M=M)
dr.box((0, -0.26, 0.04), (1.72, 0.52, 0.08), WOOD_D, M=M)
for s in (-1, 1):
    for z, hh in ((0.37, 0.48), (0.75, 0.18)):
        dr.box((s * 0.42, -0.506, z), (0.7, 0.016, hh), '#5a8c7a', ch=0.006, M=M)
        dr.ell((s * (0.12 if hh > 0.3 else 0.42), -0.525, z), (0.024, 0.02, 0.024), GOLD, M=M, seg=8, rings=5)
dr.box((0, -0.27, 0.915), (1.8, 0.56, 0.05), WOOD_L, ch=0.012, M=M)
for s in (-1, 1):
    dr.box((s * 0.82, -0.1, 1.56), (0.05, 0.2, 1.24), WOOD, ch=0.008, M=M)
dr.box((0, -0.008, 1.56), (1.64, 0.016, 1.24), '#7a5030', M=M)
for z in (1.4, 1.82):
    dr.box((0, -0.11, z), (1.66, 0.22, 0.035), WOOD, M=M)
    dr.box((0, -0.215, z + 0.06), (1.62, 0.016, 0.016), WOOD_D, M=M)
dr.box((0, -0.12, 2.2), (1.82, 0.26, 0.06), WOOD_D, ch=0.012, M=M)
for i in range(5):
    dr.cyl((-0.6 + i * 0.3, -0.07, 1.558), 0.135, 0.016, '#f2ede0', M=M, rot=R(81, 'X'), seg=12)
    dr.cyl((-0.6 + i * 0.3, -0.08, 1.558), 0.08, 0.012, ['#3f6fb0', GREEN, RED][i % 3], M=M, rot=R(81, 'X'), seg=10)
for i in range(7):
    jar(dr, M, -0.66 + i * 0.22, -0.11, 1.84, 0.065, 0.2, FILL[(i * 5) % 8], [RED, GREEN, WOOD][i % 3])
# Lebkuchenhaus und Abkühlgitter mit Brötchen
gx = -0.45
dr.box((gx, -0.27, 0.95), (0.46, 0.36, 0.02), SNOW, ch=0.008, M=M)
dr.box((gx, -0.27, 1.06), (0.3, 0.22, 0.2), '#a8642a', M=M)
dr.prism([(-0.19, 0), (0.19, 0), (0, 0.17)], -0.14, 0.14, '#8a4a1e', M=M @ T(gx, -0.27, 1.16) @ XZ)
for s in (-1, 1):
    dr.tube([(gx + s * 0.195, -0.415, 1.16), (gx, -0.415, 1.335)], 0.018, ICING, M=M, seg=5)
    dr.box((gx + s * 0.085, -0.384, 1.07), (0.06, 0.01, 0.06), (1, 1, 1), 'shine', M=M)
    for k in range(3):
        dr.ell((gx + s * (0.06 + k * 0.05), -0.41, 1.29 - k * 0.046), (0.02, 0.02, 0.02), [RED, GREEN, GOLD][k], M=M, seg=8, rings=4)
dr.box((gx, -0.384, 1.02), (0.065, 0.01, 0.11), WOOD_D, M=M)
for i in range(9):
    dr.box((0.12 + i * 0.07, -0.27, 0.975), (0.008, 0.38, 0.008), '#8a929e', M=M)
for y in (-0.45, -0.09):
    dr.box((0.4, y, 0.955), (0.62, 0.012, 0.03), '#8a929e', M=M)
for i in range(3):
    for j in range(2):
        dr.ell((0.23 + i * 0.17, -0.36 + j * 0.17, 1.015), (0.07, 0.065, 0.045), '#c8873c' if (i + j) % 2 else '#b9742f', M=M, seg=10, rings=6)
        dr.box((0.23 + i * 0.17, -0.36 + j * 0.17, 1.059), (0.07, 0.012, 0.008), '#e8c27a', rot=R(i * 40, 'Z'), M=M)
dr.obj('dresser', pivot=(2.05, Y, 0))

# ---------- Mehlsäcke in der hinteren linken Ecke ----------
sk = B()


def sack(x, y, s, rot, opened=False):
    M = T(x, y, 0) @ R(rot, 'Z') @ Matrix.Scale(s, 4)
    c = '#d8c49a'
    if opened:
        sk.lathe([(0, 0), (0.2, 0), (0.27, 0.12), (0.25, 0.36), (0.21, 0.46), (0.235, 0.5), (0.2, 0.5), (0.18, 0.44)], c, seg=14, M=M)
        sk.lathe([(0.19, 0.46), (0.12, 0.49), (0, 0.53)], '#fbf8f0', seg=14, M=M)
        sk.tube([(0.02, -0.02, 0.52), (0.12, -0.1, 0.62), (0.17, -0.15, 0.69)], 0.02, WOOD, M=M, seg=6)
        sk.ell((0.01, -0.01, 0.52), (0.06, 0.05, 0.03), WOOD_L, M=M, seg=8, rings=5)
    else:
        sk.lathe([(0, 0), (0.2, 0), (0.27, 0.12), (0.24, 0.38), (0.13, 0.52), (0.065, 0.57), (0.11, 0.66), (0.05, 0.66), (0, 0.62)], c, seg=14, M=M)
        sk.tube([(math.cos(i / 12 * 6.283) * 0.075, math.sin(i / 12 * 6.283) * 0.075, 0.572) for i in range(12)], 0.016, '#7a5030', M=M, seg=5, cyclic=True)
    # Etikett: Weizenähre
    sk.box((0, -0.262, 0.23), (0.2, 0.012, 0.18), '#f2e6c8', M=M)
    sk.box((0, -0.27, 0.22), (0.012, 0.006, 0.13), '#a8742a', M=M)
    for k in range(3):
        for sd in (-1, 1):
            sk.ell((sd * 0.022, -0.27, 0.22 + k * 0.035), (0.016, 0.006, 0.026), '#c8923a', M=M @ Matrix.Identity(4), seg=6, rings=4)


sack(-3.05, 2.55, 1.15, 40)
sack(-2.45, 2.65, 1.0, 5)
sack(-3.0, 1.97, 0.95, 70, True)
sk.prism([(-2.35 + math.cos(a) * 0.15 * (1 + 0.35 * math.sin(3 * a) + 0.2 * math.sin(7 * a + 1)), 2.1 + math.sin(a) * 0.12 * (1 + 0.3 * math.sin(4 * a + 2))) for a in (i / 22 * 6.283 for i in range(22))], 0, 0.004, '#f8f5ee', bottom=False)
sk.lathe([(0.09, 0.0), (0.05, 0.025), (0, 0.045)], '#fbf8f0', seg=10, M=T(-2.37, 2.11, 0))
sk.obj('sacks', pivot=(-2.8, 2.4, 0))

# ---------- Hängelampen über dem Arbeitstisch ----------
lp = B()
for x in (-0.55, 0.55):
    y = 0.1
    lp.tube([(x, y, H - 0.18), (x, y, 2.36)], 0.008, IRON, seg=4)
    lp.lathe([(0.19, 2.2), (0.17, 2.27), (0.08, 2.35), (0.025, 2.38), (0, 2.385)], RED, seg=18, M=T(x, y, 0))
    lp.lathe([(0, 2.37), (0.07, 2.34), (0.16, 2.26), (0.182, 2.2)], '#fff0cc', seg=18, M=T(x, y, 0))
    lp.tube([(x + math.cos(i / 18 * 6.283) * 0.188, y + math.sin(i / 18 * 6.283) * 0.188, 2.2) for i in range(18)], 0.01, GOLD, seg=4, cyclic=True)
    lp.ell((x, y, 2.24), (0.055, 0.055, 0.07), (1, 1, 1), 'shine', seg=10, rings=7)
lp.obj('lamps')

# ---------- Tannengirlande mit Lichtern und Schleifen ----------
ga = B()


def garland(wall, u0, u1, z, swags):
    M = WALLS[wall][0]
    n = swags * 10
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((u0 + (u1 - u0) * t, -0.12, z - 0.17 * math.sin(math.pi * ((t * swags) % 1.0))))
    ga.tube(pts, 0.026, '#1c4a30', M=M, seg=5)
    for i in range(n * 3):
        t = (i + random.random() * 0.6) / (n * 3)
        k = min(n - 1, int(t * n)); a, b_ = Vector(pts[k]), Vector(pts[k + 1]); p = a.lerp(b_, t * n - k)
        ang = random.uniform(0, 6.283)
        off = Vector((random.uniform(-0.03, 0.03), math.cos(ang) * 0.045, math.sin(ang) * 0.045))
        # Nadelbüschel als flache Raute (zum Raum hin sichtbar): 2 statt 30 Dreiecke
        a0 = random.uniform(-0.9, 0.9) + (math.pi if random.random() < 0.5 else 0)
        d = Vector((math.cos(a0), random.uniform(-0.3, 0.3), math.sin(a0))).normalized(); e = d.cross(Vector((0, 1, 0))).normalized()
        c = p + off
        q = [c - d * 0.07, c - e * 0.022, c + d * 0.07, c + e * 0.022]
        if (q[1] - q[0]).cross(q[3] - q[0]).y > 0: q.reverse()
        ga.add([tuple(v) for v in q], [(0, 1, 2, 3)], random.choice(['#205c38', '#2a6e44', '#174a2c']), M=M)
    for i in range(3, n, 4):
        p = pts[i]
        ga.ell((p[0], p[1] - 0.075, p[2] - 0.03), (0.018, 0.018, 0.027), (1, 1, 1), 'shine', M=M, seg=6, rings=4)
    for s in range(swags + 1):
        u = u0 + (u1 - u0) * s / swags
        for sd in (-1, 1):
            ga.prism([(0, 0), (sd * 0.11, 0.065), (sd * 0.11, -0.055)], 0.15, 0.18, RED, M=M @ T(u, 0, z) @ XZ)
            ga.box((u + sd * 0.035, -0.165, z - 0.11), (0.045, 0.012, 0.19), RED, rot=R(-sd * 16, 'Y'), M=M)
        ga.ell((u, -0.19, z), (0.032, 0.028, 0.032), GOLD, M=M, seg=8, rings=5)


garland('left', -Y + 0.2, Y - 0.2, 2.68, 4)
garland('right', -Y + 0.2, Y - 0.2, 2.68, 4)
garland('front', -X + 0.2, X - 0.2, 2.68, 5)
ga.obj('garland')

# ---------- Wandschmuck: Teppich, Uhr, Kupferpfannen, Rezepttafel, Nudelhölzer ----------
dc = B()
for k, (w, d, col) in enumerate(((1.5, 0.95, RED), (1.34, 0.8, CREAM), (1.2, 0.66, GREEN), (0.7, 0.3, RED))):
    dc.box((0, -2.3, 0.004 + k * 0.0015), (w, d, 0.004), col)
for s in (-1, 1):
    for i in range(16):
        dc.box((s * 0.78, -2.74 + i * 0.058, 0.004), (0.07, 0.014, 0.005), CREAM)
# Uhr über dem Ausgang... links daneben an der Vorderwand
M = WALLS['front'][0] @ T(1.05, 0, 1.9)   # Blender x = -1.05
dc.cyl((0, -0.045, 0), 0.23, 0.07, WOOD_D, M=M, rot=R(90, 'X'), seg=20)
dc.cyl((0, -0.083, 0), 0.19, 0.012, '#f6efdc', M=M, rot=R(90, 'X'), seg=20)
for i in range(12):
    a = i / 12 * 6.283
    dc.box((math.sin(a) * 0.155, -0.092, math.cos(a) * 0.155), (0.012, 0.004, 0.028), IRON, rot=R(math.degrees(a), 'Y'), M=M)
dc.box((0, -0.095, 0.055), (0.016, 0.004, 0.12), IRON, M=M)
dc.box((0.045, -0.097, 0), (0.1, 0.004, 0.018), IRON, M=M)
# Kupferpfannen und Kellen an einer Stange (Rückwand zwischen Ofen und Ecke links)
M = WALLS['back'][0] @ T(-2.65, 0, 0)
dc.tube([(-0.55, -0.1, 2.2), (0.55, -0.1, 2.2)], 0.018, IRON, M=M, seg=6)
for x, r in ((-0.38, 0.14), (-0.05, 0.17), (0.34, 0.12)):
    dc.tube([(x, -0.1, 2.2), (x, -0.09, 2.2 - 0.18)], 0.014, '#8a5030', M=M, seg=5)
    dc.cyl((x, -0.07, 2.02 - r), r, 0.07, COPPER, M=M, rot=R(90, 'X'), seg=18)
    dc.cyl((x, -0.108, 2.02 - r), r * 0.8, 0.008, '#d8905a', M=M, rot=R(90, 'X'), seg=18)
# Rezepttafel
M = WALLS['left'][0] @ T(-1.7, 0, 1.65)    # Blender y = -1.7
dc.box((0, -0.03, 0), (0.86, 0.06, 0.66), WOOD, ch=0.015, M=M)
dc.box((0, -0.065, 0), (0.74, 0.012, 0.54), '#25332c', M=M)
for i in range(5):
    dc.box((-0.08 - 0.02 * (i % 2), -0.074, 0.15 - i * 0.085), (0.42 - 0.06 * (i % 3), 0.004, 0.016), '#e8e6da', M=M)
star = [(math.cos(math.radians(90 + i * 36)) * (0.085 if i % 2 == 0 else 0.04), math.sin(math.radians(90 + i * 36)) * (0.085 if i % 2 == 0 else 0.04)) for i in range(10)]
dc.prism(star, 0.07, 0.078, '#f0d060', M=M @ T(0.24, 0, 0.12) @ XZ)
# Garderobe mit Schürzen (linke Wand)
M = WALLS['left'][0] @ T(-0.85, 0, 0)
dc.box((0, -0.025, 1.75), (0.55, 0.05, 0.07), WOOD_D, ch=0.01, M=M)
for x, col in ((-0.14, '#f2ede0'), (0.14, RED)):
    dc.ell((x, -0.06, 1.75), (0.018, 0.018, 0.018), GOLD, M=M, seg=8, rings=4)
    dc.tube([(x - 0.06, -0.05, 1.52), (x, -0.065, 1.74), (x + 0.06, -0.05, 1.52)], 0.008, col, M=M, seg=4)
    dc.prism([(-0.08, 0.52), (0.08, 0.52), (0.09, 0.3), (0.15, 0.25), (0.14, -0.2), (-0.14, -0.2), (-0.15, 0.25), (-0.09, 0.3)], 0.045, 0.062, col, M=M @ T(x, 0, 1.02) @ XZ)
# Holzkorb neben dem Ofen
for i in range(10):
    x = 0.32 + (i % 4) * 0.11 - 0.0 + (i // 4) * 0.055; z = 0.1 + (i // 4) * 0.1
    dc.cyl((x, 2.72, z), 0.055, 0.42, '#6e4424', rot=R(90, 'X'), seg=8, caps=False)
    dc.cyl((x, 2.511, z), 0.055, 0.004, '#d8ab6e', rot=R(90, 'X'), seg=8)
    dc.cyl((x, 2.929, z), 0.055, 0.004, '#d8ab6e', rot=R(90, 'X'), seg=8)
# Brotschieber an der Wand neben dem Ofen
dc.tube([(0.18, 2.9, 0.02), (0.18, 2.96, 1.85)], 0.022, WOOD, seg=6)
dc.box((0.18, 2.96, 2.05), (0.3, 0.025, 0.42), WOOD_L, ch=0.01)
dc.obj('deco')

report('backstube')
export('backstube')
