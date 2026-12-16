"""Das Café Zimtstern von innen -> public/models/cafe.glb. Raum 7 x 6 x 3 m, Ursprung Bodenmitte.
Gedacht in three.js-Koordinaten (x rechts, y oben, z zur Eingangswand); V() rechnet nach Blender um (x, -z, y).
Eingang vorn (three z = +3, Tür rechts bei x = 1.6, Schaufenster links), Tresen mit Kuchenvitrine und Kaffeemaschine hinten (z = -3).
Karierte Fliesen, Wandvertäfelung, gestreifte Tapete, Kachelofen hinten links, Bank mit Tisch an der linken Wand, runde Marmortischchen
mit Bugholzstühlen, Christbaum vorn rechts, Garderobe, Hängelampen, Girlanden.
Bewegliche/leuchtende Knoten: 'exitDoor', 'bell', 'carousel', 'globe', 'stoveGlow' (Material 'ember'), 'lamps' ('shine'), 'treeLights' ('shine').
Materialien: 'paint' (Vertexfarben), 'nightview' (Fensterblick, im Spiel unbeleuchtet), 'glass' (Vitrine, Schneekugel, Trinkgeldglas: im Spiel durchsichtig),
'shine' (immer hell), 'ember' (Ofenglut). Anker: 'spawn', 'exitAnchor', 'steamAnchor', 'mugAnchor', 'menuAnchor', 'globeAnchor', 'stoveAnchor'.
Die Maße stimmen mit public/js/cafe.js überein (Kollision, Sitzplätze, Gäste). Aufruf: blender --background --python cafe.py   (PREVIEW=1: Vorschaubilder)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

reset()
random.seed(42)
mat('paint', '#ffffff', 0.9)
mat('nightview', '#ffffff', 1.0)
mat('glass', '#dfeef5', 0.1)
mat('shine', '#ffd98a', 0.3)
mat('ember', '#ff7a30', 0.6)

X, Z, H = 3.5, 3.0, 3.0
WOOD, WOOD_D, WOOD_L, CREAM, SNOW, IRON = '#8a5a32', '#4e3019', '#b98a55', '#f3e6c8', '#f4f8ff', '#26252b'
RED, RED_D, GREEN, GREEN_D, GOLD, BRASS, MARBLE = '#b8262e', '#7a1c22', '#2d6e4a', '#1f4a36', '#e8b13a', '#c89a40', '#ece6dc'
CHOC, CHOC_L, CHERRY, CINNAMON = '#4a2a1a', '#7a4a2c', '#a8141e', '#b8783e'


def V(x, y, z):
    """three.js (x, y, z) -> Blender (x, -z, y)"""
    return (x, -z, y)


def S(w, h, d):
    return (w, d, h)


def RY(a):
    """Drehung um three.js +y (Bogenmaß) = Blender +Z"""
    return R(math.degrees(a), 'Z')


def bx(b, x, y, z, w, h, d, col, ch=0.0, m='paint', M=None, ry=0.0):
    b.box(V(x, y, z), S(w, h, d), col, m, ch=ch, rot=RY(ry) if ry else None, M=M)


def cy(b, x, y, z, r, h, col, r2=None, seg=14, m='paint', M=None, caps=True):
    b.cyl(V(x, y, z), r, h, col, m, seg=seg, r2=r2, M=M, caps=caps)


def el(b, x, y, z, rx, ry_, rz, col, m='paint', seg=10, rings=6, M=None):
    b.ell(V(x, y, z), (rx, rz, ry_), col, m, seg=seg, rings=rings, M=M)


def tu(b, pts, r, col, m='paint', seg=6, cyclic=False, M=None, caps=True):
    b.tube([V(*p) for p in pts], r, col, m, seg=seg, cyclic=cyclic, M=M, caps=caps)


def shade(h, k):
    c = C(h)
    return (c[0] * k, c[1] * k, c[2] * k)


def at(x, z, ry=0.0):
    """Ortsmatrix für Möbel: lokale three-Koordinaten um (x, z) und um y gedreht"""
    return T(x, -z, 0) @ RY(ry)


# ---------- Raum ----------
room = B()
# Boden: Schachbrettfliesen (terrakotta / creme), zum Rand hin etwas dunkler
TS = 0.5
for i in range(int(2 * X / TS)):
    for j in range(int(2 * Z / TS)):
        x0, z0 = -X + i * TS, -Z + j * TS
        base = '#b5643e' if (i + j) % 2 else '#efe3c8'
        d = min(X - abs(x0 + TS / 2), Z - abs(z0 + TS / 2))
        k = (0.72 + 0.28 * min(1.0, d / 1.0)) * random.uniform(0.95, 1.04)
        g = 0.006
        room.quad(V(x0 + g, 0, z0 + g), V(x0 + TS - g, 0, z0 + g), V(x0 + TS - g, 0, z0 + TS - g), V(x0 + g, 0, z0 + TS - g), shade(base, k))
room.quad(V(-X, -0.004, -Z), V(X, -0.004, -Z), V(X, -0.004, Z), V(-X, -0.004, Z), '#6a5a48')

# Wände: unten grüne Vertäfelung, oben Tapete mit roten Streifen, Leisten. Lokal: u nach rechts (vom Raum aus), Wandfläche bei v = 0
WALLS = {'back': (T(0, Z, 0), 2 * X), 'right': (T(X, 0, 0) @ R(-90, 'Z'), 2 * Z), 'front': (T(0, -Z, 0) @ R(180, 'Z'), 2 * X), 'left': (T(-X, 0, 0) @ R(90, 'Z'), 2 * Z)}
WH = 1.05
for name, (M, W) in WALLS.items():
    n = int(W / 0.25)
    for i in range(n):
        u0, u1 = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
        stripe = i % 2 == 0
        for z0, z1, kz in ((WH, 1.6, 0.92), (1.6, 2.3, 1.0), (2.3, H, 0.86)):
            kc = 0.74 + 0.26 * min(1.0, (W / 2 - abs((u0 + u1) / 2)) / 0.9)
            room.add([(u0, 0, z0), (u1, 0, z0), (u1, 0, z1), (u0, 0, z1)], [(0, 1, 2, 3)], shade('#f0dcb4' if stripe else '#e7c9a0', kz * kc), M=M)
        room.add([((u0 + u1) / 2 - 0.012, -0.002, WH + 0.05), ((u0 + u1) / 2 + 0.012, -0.002, WH + 0.05), ((u0 + u1) / 2 + 0.012, -0.002, H - 0.2), ((u0 + u1) / 2 - 0.012, -0.002, H - 0.2)], [(0, 1, 2, 3)], shade('#c0464a', 0.9), M=M)
    # Vertäfelung mit Kassetten
    room.add([(-W / 2, -0.004, 0), (W / 2, -0.004, 0), (W / 2, -0.004, WH), (-W / 2, -0.004, WH)], [(0, 1, 2, 3)], GREEN_D, M=M)
    nk = int(W / 0.6)
    for i in range(nk):
        u = -W / 2 + W * (i + 0.5) / nk
        room.box((u, -0.012, 0.56), (W / nk - 0.12, 0.02, 0.62), GREEN, ch=0.008, M=M)
    room.box((0, -0.03, WH), (W, 0.06, 0.06), WOOD_D, M=M)
    room.box((0, -0.025, 0.06), (W, 0.05, 0.12), WOOD_D, M=M)
    room.box((0, -0.04, H - 0.06), (W, 0.08, 0.12), CREAM, ch=0.02, M=M)

# Decke mit Stuckrand und Balken
ceil = B()
ceil.quad(V(-X, H, -Z), V(-X, H, Z), V(X, H, Z), V(X, H, -Z), '#e8d6b6')
for z in (-1.5, 0.5, 2.2):
    bx(ceil, 0, H - 0.08, z, 2 * X, 0.16, 0.16, '#6a4224', ch=0.02)
ceil.obj('ceiling')

# ---------- Fenster mit Nachtblick aufs verschneite Dorf ----------
night = B()


def night_view(M, w, h, seed):
    rnd = random.Random(seed)
    def quad(pts, col, d):
        night.add([(x, -0.012 - d * 0.0012, z) for x, z in pts], [list(range(len(pts)))], col, 'nightview', M=M)
    x0, x1, z0, z1 = -w / 2, w / 2, -h / 2, h / 2
    top, hor = C('#0b1238'), C('#3a4f8c')
    for j in range(5):
        a, b_ = z0 + h * j / 5, z0 + h * (j + 1) / 5
        quad([(x0, a), (x1, a), (x1, b_), (x0, b_)], lerp3(hor, top, ((j + 0.5) / 5) ** 0.7), 0)
    for _ in range(30):
        x, z, s = rnd.uniform(x0 + 0.03, x1 - 0.03), rnd.uniform(0, z1 - 0.03), rnd.uniform(0.004, 0.008)
        quad([(x - s, z), (x, z - s), (x + s, z), (x, z + s)], C('#fff6d8'), 1)
    quad([(w * 0.3 + math.cos(a) * 0.08, h * 0.3 + math.sin(a) * 0.08) for a in (i / 18 * 6.283 for i in range(18))], C('#fdf3cc'), 2)
    # Häuser gegenüber mit warmen Fenstern, davor Schnee
    hx = x0 + 0.1
    while hx < x1 - 0.25:
        hw, hh = rnd.uniform(0.28, 0.42), rnd.uniform(0.2, 0.32)
        base = z0 + 0.14
        quad([(hx, base), (hx + hw, base), (hx + hw, base + hh), (hx, base + hh)], C(rnd.choice(['#5a3040', '#3a3050', '#4a3a2a', '#6a3a2a'])), 3)
        quad([(hx - 0.04, base + hh), (hx + hw + 0.04, base + hh), (hx + hw / 2, base + hh + 0.16)], C('#e8eefa'), 4)
        for k in range(2):
            wx_ = hx + hw * (0.22 + 0.42 * k)
            quad([(wx_, base + hh * 0.35), (wx_ + 0.06, base + hh * 0.35), (wx_ + 0.06, base + hh * 0.35 + 0.07), (wx_, base + hh * 0.35 + 0.07)], C('#ffcc66'), 5)
        hx += hw + rnd.uniform(0.12, 0.3)
    quad([(x0, z0), (x1, z0), (x1, z0 + 0.16), (x0, z0 + 0.16)], C('#dfe8f8'), 6)
    for _ in range(4):   # Laternen
        x = rnd.uniform(x0 + 0.1, x1 - 0.1)
        quad([(x - 0.006, z0 + 0.1), (x + 0.006, z0 + 0.1), (x + 0.006, z0 + 0.34), (x - 0.006, z0 + 0.34)], C('#22222a'), 7)
        quad([(x - 0.02, z0 + 0.33), (x + 0.02, z0 + 0.33), (x + 0.02, z0 + 0.38), (x - 0.02, z0 + 0.38)], C('#ffe08a'), 8)
    for _ in range(40):
        x, z, s = rnd.uniform(x0 + 0.02, x1 - 0.02), rnd.uniform(z0 + 0.02, z1 - 0.02), rnd.uniform(0.004, 0.008)
        quad([(x - s, z), (x, z - s), (x + s, z), (x, z + s)], C('#ffffff'), 9)


def window(wall, u, zc, w, h, seed, sill_deco=True):
    M = WALLS[wall][0] @ T(u, 0, zc)
    night_view(M, w, h, seed)
    for s in (-1, 1):
        room.box((s * (w / 2 + 0.05), -0.05, 0), (0.1, 0.1, h + 0.2), CREAM, ch=0.012, M=M)
        room.box((0, -0.05, s * (h / 2 + 0.05)), (w + 0.2, 0.1, 0.1), CREAM, ch=0.012, M=M)
    nm = max(1, int(round(w / 0.5)))
    for i in range(1, nm):
        room.box((-w / 2 + w * i / nm, -0.04, 0), (0.04, 0.04, h), CREAM, M=M)
    room.box((0, -0.04, h * 0.18), (w, 0.04, 0.04), CREAM, M=M)
    for s in (-1, 1):   # Schnee in den unteren Ecken
        room.prism([(s * w / 2, -h / 2), (s * 0.05, -h / 2), (s * w * 0.2, -h / 2 + 0.05), (s * w / 2, -h / 2 + 0.13)], 0.022, 0.032, SNOW, M=M @ XZ)
    room.box((0, -0.13, -h / 2 - 0.12), (w + 0.36, 0.26, 0.06), WOOD, ch=0.012, M=M)
    # Raffvorhänge in Rot, Stange, Lambrequin mit Zacken
    room.tube([(-w / 2 - 0.3, -0.13, h / 2 + 0.2), (w / 2 + 0.3, -0.13, h / 2 + 0.2)], 0.018, BRASS, M=M, seg=6)
    for s in (-1, 1):
        for k in range(4):
            x = s * (w / 2 + 0.18 - k * 0.05)
            room.tube([(x, -0.15, h / 2 + 0.18), (x - s * 0.03 * k, -0.17, 0.0), (x + s * 0.06, -0.15, -h / 2 - 0.05)], 0.035, shade(RED, 0.85 + 0.05 * k), M=M, seg=6)
        room.box((s * (w / 2 + 0.14), -0.19, -0.05), (0.18, 0.04, 0.05), GOLD, ch=0.01, M=M)
    nz = int((w + 0.5) / 0.16)
    for i in range(nz):
        x = -w / 2 - 0.25 + (w + 0.5) * (i + 0.5) / nz
        room.prism([(x - 0.08, h / 2 + 0.24), (x + 0.08, h / 2 + 0.24), (x, h / 2 + 0.12)], 0.17, 0.19, '#c0303a' if i % 2 else CREAM, M=M @ XZ)
    if sill_deco:   # Kerze und Tannenzweig auf dem Fensterbrett
        room.cyl((-w * 0.38, -0.14, -h / 2 - 0.02), 0.03, 0.12, CREAM, M=M, seg=10)
        room.ell((-w * 0.38, -0.14, -h / 2 + 0.065), (0.014, 0.014, 0.028), (1, 1, 1), 'shine', M=M, seg=8, rings=5)
        for k in range(7):
            room.ell((w * 0.05 + k * 0.05, -0.15 + 0.02 * math.sin(k), -h / 2 - 0.06), (0.05, 0.035, 0.025), random.choice(['#2a6e48', '#1f5c3c']), M=M, seg=6, rings=4)
        for k in range(3):
            room.ell((w * 0.08 + k * 0.1, -0.11, -h / 2 - 0.04), (0.02, 0.02, 0.02), RED, M=M, seg=6, rings=4)


window('front', 1.4, 1.72, 2.0, 1.1, 3)          # Schaufenster: three x = -1.4, Unterkante über der Vertäfelung
window('left', 0.8, 1.68, 1.3, 1.05, 8, False)   # über der Bank: three z = -0.8

# Fensterschrift „Café Zimtstern“ (Spiegelschrift von innen): ein goldener Bogen aus Punkten
M = WALLS['front'][0] @ T(1.4, 0, 1.72)
for i in range(15):
    a = math.pi * (0.18 + 0.64 * i / 14)
    room.ell((math.cos(a) * 0.7, -0.03, 0.12 + math.sin(a) * 0.36), (0.022, 0.006, 0.022), GOLD, M=M, seg=6, rings=4)

# ---------- Tür mit Glasfenster und Kranz ----------
DX, DW, DH = 1.6, 1.0, 2.1
for s in (-1, 1):
    bx(room, DX + s * (DW / 2 + 0.07), (DH + 0.07) / 2, Z - 0.05, 0.13, DH + 0.07, 0.1, WOOD_D, ch=0.015)
bx(room, DX, DH + 0.1, Z - 0.05, DW + 0.34, 0.14, 0.12, WOOD_D, ch=0.02)
bx(room, DX, DH / 2, Z - 0.012, DW, DH, 0.014, '#101a38')
bx(room, DX, 0.012, Z - 0.45, 1.0, 0.024, 0.6, RED_D, ch=0.008)   # Fußmatte
bx(room, DX, 0.026, Z - 0.45, 0.82, 0.01, 0.44, '#b98d55', ch=0.004)
ex = B()
zd = Z - 0.05
for i in range(4):
    bx(ex, DX - DW / 2 + (i + 0.5) * DW / 4, 0.4, zd, DW / 4 - 0.008, 0.76, 0.05, ['#6a2a22', '#5e251e'][i % 2], ch=0.008)
for s in (-1, 1):
    bx(ex, DX + s * (DW / 2 - 0.06), 1.45, zd, 0.12, 1.3, 0.05, '#6a2a22', ch=0.008)
bx(ex, DX, 2.05, zd, DW, 0.1, 0.05, '#6a2a22', ch=0.008)
bx(ex, DX, 0.82, zd, DW, 0.08, 0.05, '#6a2a22', ch=0.008)
mv = T(DX, -(zd - 0.03), 1.42) @ R(180, 'Z')   # Glasfenster (von innen gesehen)
night_view(mv, DW - 0.24, 1.15, 11)
tu(ex, [(DX + math.cos(i / 18 * 6.283) * 0.2, 1.45 + math.sin(i / 18 * 6.283) * 0.2, zd - 0.06) for i in range(18)], 0.05, '#2d7a4a', seg=6, cyclic=True)
for i in range(7):
    a = i / 7 * 6.283 + 0.3
    el(ex, DX + math.cos(a) * 0.2, 1.45 + math.sin(a) * 0.2, zd - 0.1, 0.025, 0.025, 0.025, RED)
el(ex, DX - DW / 2 + 0.13, 1.02, zd - 0.06, 0.045, 0.045, 0.035, GOLD)
ex.obj('exitDoor', pivot=V(DX - DW / 2, 0, zd))
empty('exitAnchor', V(DX, 0, Z - 0.5))
empty('spawn', V(DX, 0, Z - 0.8))
# Türglocke über der Tür (bimmelt beim Öffnen)
bl = B()
tu(bl, [(DX + 0.42, 2.22, Z - 0.1), (DX + 0.42, 2.22, Z - 0.22)], 0.008, BRASS)
bl.lathe([(0.0, -0.075), (0.05, -0.07), (0.045, -0.04), (0.03, 0.0), (0.0, 0.01)], BRASS, seg=12, M=T(*V(DX + 0.42, 2.15, Z - 0.22)))
bl.obj('doorBell', pivot=V(DX + 0.42, 2.22, Z - 0.22))

# ---------- Tresen mit Kuchenvitrine ----------
CX0, CX1, CZ0, CZ1, CH = -0.9, X, -1.9, -1.3, 1.05
ct = B()
bx(ct, (CX0 + CX1) / 2, 0.5, (CZ0 + CZ1) / 2, CX1 - CX0, 1.0, CZ1 - CZ0, RED_D)
nk = 7
for i in range(nk):   # Kassetten an der Front
    x = CX0 + (CX1 - CX0) * (i + 0.5) / nk
    bx(ct, x, 0.52, CZ1 + 0.012, (CX1 - CX0) / nk - 0.1, 0.62, 0.02, '#8e2a2c', ch=0.01)
    bx(ct, x, 0.52, CZ1 + 0.024, 0.06, 0.06, 0.01, GOLD)
bx(ct, -0.9 - 0.012, 0.52, (CZ0 + CZ1) / 2, 0.02, 0.62, 0.45, '#8e2a2c', ch=0.01)
bx(ct, (CX0 + CX1) / 2 - 0.02, CH - 0.025, (CZ0 + CZ1) / 2 + 0.03, CX1 - CX0 + 0.06, 0.05, CZ1 - CZ0 + 0.1, MARBLE, ch=0.012)
bx(ct, (CX0 + CX1) / 2, 0.06, CZ1 + 0.04, CX1 - CX0, 0.12, 0.04, WOOD_D)
tu(ct, [(CX0 + 0.05, 0.18, CZ1 + 0.14), (CX1 - 0.05, 0.18, CZ1 + 0.14)], 0.018, BRASS, seg=8)   # Fußstange
for x in (CX0 + 0.3, 1.2, 2.6):
    tu(ct, [(x, 0.18, CZ1 + 0.14), (x, 0.18, CZ1 + 0.01)], 0.012, BRASS, seg=6)
# Vitrine: Holzsockel, Glas (eigenes Material), zwei Ebenen mit Kuchen
VX0, VX1, VZ0, VZ1 = -0.78, 0.78, -1.86, -1.36
bx(ct, 0, CH + 0.03, (VZ0 + VZ1) / 2, VX1 - VX0 + 0.04, 0.06, VZ1 - VZ0 + 0.04, WOOD, ch=0.01)
bx(ct, 0, CH + 0.56, (VZ0 + VZ1) / 2, VX1 - VX0 + 0.04, 0.04, VZ1 - VZ0 + 0.04, WOOD, ch=0.01)
for x in (VX0, VX1):
    for z in (VZ0, VZ1):
        bx(ct, x, CH + 0.3, z, 0.025, 0.5, 0.025, BRASS)
bx(ct, 0, CH + 0.3, (VZ0 + VZ1) / 2, VX1 - VX0 - 0.04, 0.012, VZ1 - VZ0 - 0.04, '#e8eef2')
gl = B()
bx(gl, 0, CH + 0.3, VZ1, VX1 - VX0, 0.48, 0.006, '#ffffff', m='glass')
for x in (VX0, VX1):
    bx(gl, x, CH + 0.3, (VZ0 + VZ1) / 2, 0.006, 0.48, VZ1 - VZ0, '#ffffff', m='glass')


def torte(x, y, z, r, h, body, cream, top=None, slice_=True):
    cy(ct, x, y + h / 2, z, r, h, body, seg=18)
    cy(ct, x, y + h + 0.004, z, r * 1.01, 0.01, cream, seg=18)
    for k in (0.35, 0.68):
        cy(ct, x, y + h * k, z, r * 1.005, 0.012, cream, seg=18, caps=False)
    for i in range(8):
        a = i / 8 * 6.283
        el(ct, x + math.cos(a) * r * 0.78, y + h + 0.02, z + math.sin(a) * r * 0.78, 0.018, 0.016, 0.018, cream, seg=6, rings=4)
        if top:
            el(ct, x + math.cos(a) * r * 0.78, y + h + 0.042, z + math.sin(a) * r * 0.78, 0.011, 0.011, 0.011, top, seg=6, rings=4)
    cy(ct, x, y + 0.004, z, r + 0.03, 0.008, '#f6f2ea', seg=18)


# untere Ebene: Schwarzwälder Kirsch, Käsekuchen, Apfelstrudel
torte(-0.48, CH + 0.06, -1.6, 0.12, 0.1, CHOC, '#fbf4ea', CHERRY)
torte(-0.12, CH + 0.06, -1.6, 0.11, 0.08, '#f2d79a', '#e9c27a')
cy(ct, 0.25, CH + 0.064, -1.6, 0.13, 0.008, '#f6f2ea', seg=18)
for k in range(3):
    ct.box(V(0.2 + k * 0.035, CH + 0.1, -1.6), (0.03, 0.2, 0.07), '#d8a058', ch=0.012)
    el(ct, 0.2 + k * 0.035, CH + 0.14, -1.6, 0.016, 0.008, 0.09, '#fbfbf6', seg=6, rings=4)
torte(0.56, CH + 0.06, -1.6, 0.1, 0.11, '#f4c4c8', '#fff4f4', '#e04a5a')
# obere Ebene: Zimtsterne, Zimtschnecken, Lebkuchenherzen, Muffins
star = [(math.cos(math.radians(90 + i * 36)) * (0.03 if i % 2 == 0 else 0.014), math.sin(math.radians(90 + i * 36)) * (0.03 if i % 2 == 0 else 0.014)) for i in range(10)]
cy(ct, -0.5, CH + 0.316, -1.6, 0.15, 0.008, '#f6f2ea', seg=18)
for i in range(9):
    a, rr = i * 2.4, 0.03 + (i % 3) * 0.035
    ct.prism(star, 0, 0.012, CINNAMON, M=T(*V(-0.5 + math.cos(a) * rr, CH + 0.32 + (i // 4) * 0.012, -1.6 + math.sin(a) * rr)) @ R(i * 20, 'Z'))
    ct.prism(star, 0.012, 0.016, '#fbfaf4', M=T(*V(-0.5 + math.cos(a) * rr, CH + 0.32 + (i // 4) * 0.012, -1.6 + math.sin(a) * rr)) @ R(i * 20, 'Z'))
cy(ct, -0.12, CH + 0.316, -1.6, 0.14, 0.008, '#f6f2ea', seg=18)
for i in range(5):
    a = i * 1.25
    x, z = -0.12 + math.cos(a) * 0.075 * (i > 0), -1.6 + math.sin(a) * 0.075 * (i > 0)
    tu(ct, [(x + math.cos(t * 0.5) * 0.008 * t, CH + 0.345, z + math.sin(t * 0.5) * 0.008 * t) for t in range(10)], 0.013, '#c8884a', seg=5)
heart = [(math.sin(t) ** 3 * 0.05, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16 * 0.05) for t in (i / 20 * 6.283 for i in range(20))]
for i, x in enumerate((0.18, 0.3)):
    ct.prism(heart, 0, 0.014, '#8a4a22', M=T(*V(x, CH + 0.33, -1.62 + i * 0.06)) @ R(10 - i * 25, 'Z'))
    tu(ct, [(x + math.sin(t) ** 3 * 0.04, CH + 0.346, -1.62 + i * 0.06 - (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t)) / 16 * 0.04) for t in (k / 14 * 6.283 for k in range(15))], 0.004, '#fbfaf4', seg=3, caps=False)
for i in range(3):
    x = 0.5 + i * 0.1
    cy(ct, x, CH + 0.355, -1.6 + (i % 2) * 0.05, 0.032, 0.05, '#d84a5a' if i % 2 else '#4a7ac0', r2=0.04, seg=10)
    el(ct, x, CH + 0.39, -1.6 + (i % 2) * 0.05, 0.042, 0.03, 0.042, '#c8803a', seg=10, rings=6)
    el(ct, x, CH + 0.42, -1.6 + (i % 2) * 0.05, 0.022, 0.018, 0.022, '#fbf4ea', seg=8, rings=5)
# Kärtchen mit Preisen (kleine Schildchen)
for x in (-0.48, -0.12, 0.25, 0.56):
    bx(ct, x, CH + 0.09, -1.43, 0.06, 0.035, 0.004, CREAM, ry=0.0)
# Trinkgeldglas, Zuckerdosen, Milchkännchen
TJX = 1.85
cy(gl, TJX, CH + 0.08, -1.48, 0.06, 0.16, '#ffffff', m='glass', seg=14, caps=False)
cy(ct, TJX, CH + 0.005, -1.48, 0.06, 0.01, '#d8e4ea', seg=14)
for i in range(7):   # Münzen im Glas
    cy(ct, TJX + random.uniform(-0.03, 0.03), CH + 0.015 + i * 0.006, -1.48 + random.uniform(-0.03, 0.03), 0.014, 0.004, GOLD, seg=8)
bx(ct, TJX, CH + 0.11, -1.415, 0.07, 0.04, 0.004, CREAM)   # „Danke“-Schild
for x in (1.35, 1.48):
    cy(ct, x, CH + 0.06, -1.55, 0.05, 0.12, '#f6f2ea', seg=12)
cy(ct, 1.41, CH + 0.06, -1.7, 0.04, 0.1, '#e8eef6', seg=12)
gl.obj('glass')
empty('globeAnchor', V(-2.15, 1.13, Z - 0.13))

# Tresenklingel (wird beim Drücken heruntergedrückt)
bel = B()
cy(bel, 2.35, CH + 0.012, -1.55, 0.05, 0.02, WOOD_D, seg=14)
bel.lathe([(0.045, 0.0), (0.044, 0.012), (0.035, 0.03), (0.018, 0.042), (0.0, 0.046)], '#e0c070', seg=16, M=T(*V(2.35, CH + 0.022, -1.55)))
cy(bel, 2.35, CH + 0.075, -1.55, 0.006, 0.014, IRON, seg=6)
bel.obj('bell', pivot=V(2.35, CH, -1.55))

# Spieluhr mit Karussell (dreht sich, solange sie spielt)
mb = B()
bx(mb, 2.95, CH + 0.06, -1.6, 0.22, 0.12, 0.16, '#5a2a52', ch=0.012)
bx(mb, 2.95, CH + 0.125, -1.6, 0.24, 0.01, 0.18, GOLD)
for s in (-1, 1):
    el(mb, 2.95 + s * 0.12, CH + 0.06, -1.6, 0.012, 0.012, 0.012, GOLD, seg=6, rings=4)
tu(mb, [(3.08, CH + 0.06, -1.6), (3.12, CH + 0.06, -1.6), (3.12, CH + 0.09, -1.6)], 0.006, GOLD, seg=4)
mb.obj('musicbox')
cr = B()
cy(cr, 2.95, CH + 0.14, -1.6, 0.09, 0.012, '#f0e4c8', seg=16)
cy(cr, 2.95, CH + 0.22, -1.6, 0.008, 0.16, GOLD, seg=6)
cr.lathe([(0.1, 0.0), (0.06, 0.04), (0.0, 0.06)], '#c4303a', seg=12, M=T(*V(2.95, CH + 0.3, -1.6)))
for k in range(4):
    a = k * 1.5708
    x, z = 2.95 + math.cos(a) * 0.065, -1.6 + math.sin(a) * 0.065
    tu(cr, [(x, CH + 0.15, z), (x, CH + 0.3, z)], 0.003, GOLD, seg=3)
    el(cr, x, CH + 0.2, z, 0.018, 0.022, 0.03, ['#f4f4f0', '#a87048', '#f4f4f0', '#e8c070'][k], seg=8, rings=5)   # Pferdchen
    el(cr, x, CH + 0.225, z - 0.018, 0.01, 0.012, 0.014, ['#f4f4f0', '#a87048', '#f4f4f0', '#e8c070'][k], seg=6, rings=4)
cr.obj('carousel', pivot=V(2.95, CH + 0.13, -1.6))

# ---------- Rückbuffet mit Kaffeemaschine, Mühle, Regalen, Tafel ----------
bb = B()
BZ0, BZ1, BH = -Z, -2.45, 0.95
bx(bb, (CX0 + X) / 2, BH / 2, (BZ0 + BZ1) / 2, X - CX0, BH, BZ1 - BZ0, WOOD)
for i in range(6):
    x = CX0 + (X - CX0) * (i + 0.5) / 6
    bx(bb, x, 0.48, BZ1 + 0.012, (X - CX0) / 6 - 0.08, 0.7, 0.02, WOOD_L, ch=0.008)
    el(bb, x + 0.2, 0.62, BZ1 + 0.03, 0.015, 0.015, 0.015, BRASS, seg=6, rings=4)
bx(bb, (CX0 + X) / 2, BH + 0.02, (BZ0 + BZ1) / 2 + 0.02, X - CX0 + 0.04, 0.04, BZ1 - BZ0 + 0.06, MARBLE, ch=0.01)
# Kaffeemaschine (Siebträger, verchromt, mit roter Haube und Adler obendrauf)
MX, MY, MZ = 1.1, BH + 0.04, -2.75
CHROME = '#c8ccd4'
bx(bb, MX, MY + 0.22, MZ, 0.78, 0.44, 0.42, CHROME, ch=0.03)
bx(bb, MX, MY + 0.3, MZ + 0.215, 0.62, 0.18, 0.01, '#9a2228', ch=0.004)
cy(bb, MX, MY + 0.3, MZ + 0.225, 0.045, 0.012, '#f6f2ea', seg=14, M=None)
el(bb, MX, MY + 0.3, MZ + 0.232, 0.038, 0.038, 0.004, '#f6f2ea')
for s in (-1, 1):   # Brühgruppen mit Siebträgern
    x = MX + s * 0.2
    cy(bb, x, MY + 0.15, MZ + 0.26, 0.05, 0.08, CHROME, seg=12)
    tu(bb, [(x, MY + 0.12, MZ + 0.27), (x, MY + 0.12, MZ + 0.45)], 0.012, IRON, seg=6)
    el(bb, x, MY + 0.12, MZ + 0.47, 0.022, 0.022, 0.03, IRON, seg=8, rings=5)
    cy(bb, x, MY + 0.025, MZ + 0.27, 0.035, 0.05, '#f4f0e6', r2=0.04, seg=10)   # Tässchen
bx(bb, MX, MY + 0.005, MZ + 0.27, 0.7, 0.01, 0.14, IRON)
cy(bb, MX, MY + 0.5, MZ, 0.22, 0.12, '#9a2228', r2=0.14, seg=16)
el(bb, MX, MY + 0.6, MZ, 0.1, 0.06, 0.1, BRASS, seg=12, rings=6)
el(bb, MX, MY + 0.7, MZ, 0.04, 0.05, 0.04, BRASS, seg=8, rings=5)
for s in (-1, 1):
    el(bb, MX + s * 0.06, MY + 0.7, MZ, 0.06, 0.012, 0.02, BRASS, seg=8, rings=4)   # Flügel
tu(bb, [(MX - 0.42, MY + 0.32, MZ + 0.1), (MX - 0.48, MY + 0.3, MZ + 0.2), (MX - 0.48, MY + 0.12, MZ + 0.24)], 0.01, CHROME, seg=6)   # Dampflanze
empty('steamAnchor', V(MX - 0.48, MY + 0.12, MZ + 0.24))
for k in range(6):   # Tassen auf der Haube
    a = k / 6 * 6.283
    cy(bb, MX + math.cos(a) * 0.11 - 0.25 * (k > 2) + 0.12, MY + 0.48, MZ + math.sin(a) * 0.08, 0.035, 0.05, '#f4f0e6', r2=0.04, seg=10)
# Kaffeemühle
cy(bb, 0.35, MY + 0.1, -2.75, 0.07, 0.2, IRON, seg=12)
cy(bb, 0.35, MY + 0.3, -2.75, 0.03, 0.2, '#8a5030', r2=0.1, seg=12)
el(bb, 0.35, MY + 0.39, -2.75, 0.09, 0.02, 0.09, '#5a3018', seg=12, rings=5)
# Gläser mit Keksen, Zuckerstangen, Kakaodose, Milchkanne
for i, (x, col) in enumerate(((1.95, '#c8884a'), (2.2, '#e8d0a0'), (2.45, '#c4303a'))):
    cy(bb, x, MY + 0.12, -2.75, 0.07, 0.22, '#ffffff', m='glass', seg=12, caps=False)
    for k in range(6):
        el(bb, x + random.uniform(-0.03, 0.03), MY + 0.03 + k * 0.03, -2.75 + random.uniform(-0.03, 0.03), 0.04, 0.012, 0.04, col, seg=8, rings=4)
    cy(bb, x, MY + 0.24, -2.75, 0.075, 0.025, WOOD_D, seg=12)
# Strohhalme: im Glas (unten eng beieinander, oben leicht gefächert)
for k in range(5):
    x, d = 2.8 + (k - 2) * 0.012, (k - 2) * 0.014
    z = -2.75 + (0.018 if k % 2 else -0.018)
    tu(bb, [(x, MY + 0.015, z), (x + d, MY + 0.23, z), (x + d + 0.015, MY + 0.265, z), (x + d + 0.042, MY + 0.25, z)], 0.008, '#e8303a' if k % 2 else '#fbfbf6', seg=4)
cy(bb, 2.8, MY + 0.085, -2.75, 0.062, 0.17, '#ffffff', r2=0.072, m='glass', seg=14, caps=False)
cy(bb, 2.8, MY + 0.008, -2.75, 0.064, 0.016, '#b8d0dc', seg=14)
tu(bb, [(2.8 + math.cos(i * math.pi / 8) * 0.072, MY + 0.17, -2.75 + math.sin(i * math.pi / 8) * 0.072) for i in range(17)], 0.005, '#d8ecf4', seg=4)
cy(bb, 3.1, MY + 0.09, -2.75, 0.06, 0.18, '#c8ccd4', r2=0.05, seg=12)
bx(bb, -0.55, MY + 0.11, -2.75, 0.16, 0.22, 0.12, '#2f5f8e', ch=0.01)
bx(bb, -0.55, MY + 0.12, -2.688, 0.1, 0.08, 0.004, GOLD)
# Wandregale mit Tassen und Kannen
for y in (1.7, 2.1):
    bx(bb, 1.3, y, -Z + 0.13, 3.8, 0.04, 0.26, WOOD_L, ch=0.008)
    for k in range(3):
        bx(bb, -0.4 + k * 1.75, y - 0.07, -Z + 0.06, 0.03, 0.12, 0.1, WOOD_D)
cols = ['#f4f0e6', '#c4303a', '#2f6e4a', '#2f5f8e', '#e8b13a']
for i in range(14):
    x = -0.6 + i * 0.28
    c = cols[i % 5]
    cy(bb, x, 1.77, -Z + 0.14, 0.05, 0.1, c, r2=0.055, seg=10)
    tu(bb, [(x + 0.05, 1.8, -Z + 0.14), (x + 0.08, 1.77, -Z + 0.14), (x + 0.05, 1.74, -Z + 0.14)], 0.008, c, seg=4)
for i in range(7):
    x = -0.5 + i * 0.55
    if i % 2:
        cy(bb, x, 2.22, -Z + 0.14, 0.08, 0.2, ['#f4f0e6', '#2f5f8e', '#c4303a'][i % 3], r2=0.05, seg=12)
        tu(bb, [(x + 0.07, 2.25, -Z + 0.14), (x + 0.16, 2.3, -Z + 0.14)], 0.01, '#f4f0e6', seg=4)
    else:
        cy(bb, x, 2.21, -Z + 0.14, 0.07, 0.18, '#ffffff', m='glass', seg=10, caps=False)
        for k in range(4):
            el(bb, x, 2.14 + k * 0.035, -Z + 0.14, 0.05, 0.015, 0.05, ['#c8884a', '#7a4a2c', '#e8d0a0'][(i + k) % 3], seg=8, rings=4)
# Tafel mit dem Angebot (Text malt cafe.js darauf, Anker in der Mitte)
bx(bb, 2.6, 2.45, -Z + 0.035, 1.0, 0.7, 0.05, WOOD, ch=0.012)
bx(bb, 2.6, 2.45, -Z + 0.062, 0.9, 0.6, 0.01, '#25332c')
empty('menuAnchor', V(2.6, 2.45, -Z + 0.07))
bb.obj('backbar')

# ---------- Kachelofen hinten links ----------
ko = B()
KX0, KX1, KZ0, KZ1 = -X, -2.1, -Z, -2.2
TILE = ['#2f6e52', '#2a6249', '#367a5c']
kx, kz = (KX0 + KX1) / 2, (KZ0 + KZ1) / 2
bx(ko, kx, 0.12, kz, KX1 - KX0 + 0.1, 0.24, KZ1 - KZ0 + 0.1, '#5a4a40', ch=0.02)
for j in range(7):   # Kacheln (Vorder- und Seitenfläche)
    y0 = 0.26 + j * 0.2
    for i in range(7):
        x = KX0 + 0.1 + i * 0.2
        if x > KX1 - 0.08: continue
        bx(ko, x, y0 + 0.095, KZ1 + 0.012, 0.19, 0.19, 0.03, random.choice(TILE), ch=0.02)
    for i in range(4):
        z = KZ0 + 0.1 + i * 0.2
        if z > KZ1 - 0.08: continue
        bx(ko, KX1 + 0.012, y0 + 0.095, z, 0.03, 0.19, 0.19, random.choice(TILE), ch=0.02)
bx(ko, kx, 0.26 + 0.7, kz, KX1 - KX0 - 0.02, 1.4, KZ1 - KZ0 - 0.02, '#244e3a')
bx(ko, kx, 1.7, kz, KX1 - KX0 + 0.08, 0.06, KZ1 - KZ0 + 0.08, CREAM, ch=0.015)
bx(ko, kx, 1.85, kz - 0.05, KX1 - KX0 - 0.2, 0.26, KZ1 - KZ0 - 0.2, '#367a5c', ch=0.03)
bx(ko, kx + 0.1, 0.6, KZ1 + 0.03, 0.42, 0.34, 0.03, IRON, ch=0.01)   # Feuertür
bx(ko, kx + 0.1, 0.6, KZ1 + 0.047, 0.3, 0.2, 0.006, '#1a0c06')
for k in range(4):
    bx(ko, kx + 0.1, 0.52 + k * 0.05, KZ1 + 0.05, 0.3, 0.012, 0.008, IRON)
el(ko, kx + 0.28, 0.6, KZ1 + 0.06, 0.016, 0.016, 0.016, BRASS, seg=6, rings=4)
# Ofenbank aus Holz, Bratäpfel auf dem Sims, Holzstapel
bx(ko, KX1 + 0.25, 0.45, kz + 0.05, 0.45, 0.06, KZ1 - KZ0 - 0.05, WOOD_L, ch=0.01)
for z in (KZ0 + 0.1, KZ1 - 0.05):
    bx(ko, KX1 + 0.42, 0.21, z, 0.06, 0.42, 0.06, WOOD_D)
for i in range(3):
    el(ko, kx - 0.3 + i * 0.25, 1.78, kz + 0.25, 0.045, 0.045, 0.045, '#c4303a', seg=10, rings=6)
    tu(ko, [(kx - 0.3 + i * 0.25, 1.82, kz + 0.25), (kx - 0.29 + i * 0.25, 1.85, kz + 0.25)], 0.005, '#4a3018', seg=3)
for i in range(7):
    ko.cyl(V(KX1 + 0.6 + (i % 3) * 0.1, 0.06 + (i // 3) * 0.1, -2.82), 0.05, 0.38, '#6e4424', rot=R(90, 'X'), seg=8)
ko.obj('stove')
eg = B()
bx(eg, kx + 0.1, 0.6, KZ1 + 0.045, 0.28, 0.18, 0.004, '#ffffff', m='ember')
eg.obj('stoveGlow')
empty('stoveAnchor', V(kx + 0.1, 0.6, KZ1 + 0.2))

# ---------- Möbel: Bank, Tische, Bugholzstühle ----------
fu = B()


def chair(x, z, ry, cushion=RED):
    M = at(x, z, ry)
    for sx in (-0.17, 0.17):   # Beine, hinten etwas gespreizt
        tu(fu, [(sx, 0, -0.17), (sx * 0.95, 0.45, -0.15)], 0.016, WOOD_D, M=M, seg=6)
        tu(fu, [(sx * 1.05, 0, 0.2), (sx, 0.45, 0.16)], 0.016, WOOD_D, M=M, seg=6)
    tu(fu, [(0.19 * math.cos(a), 0.2, 0.19 * math.sin(a)) for a in (i / 16 * 6.283 for i in range(16))], 0.01, WOOD_D, M=M, seg=4, cyclic=True)
    cy(fu, 0, 0.46, 0, 0.21, 0.035, WOOD_D, seg=16, M=M)
    cy(fu, 0, 0.49, 0, 0.18, 0.03, cushion, seg=16, M=M)
    tu(fu, [(-0.17, 0.47, 0.17), (-0.17, 0.8, 0.2), (-0.12, 0.93, 0.21), (0, 0.96, 0.215), (0.12, 0.93, 0.21), (0.17, 0.8, 0.2), (0.17, 0.47, 0.17)], 0.016, WOOD_D, M=M, seg=6)
    tu(fu, [(-0.12, 0.62, 0.19), (-0.08, 0.86, 0.205), (0, 0.9, 0.21), (0.08, 0.86, 0.205), (0.12, 0.62, 0.19)], 0.01, WOOD_D, M=M, seg=4)


def round_table(x, z, r=0.36, top=0.76):
    cy(fu, x, 0.015, z, 0.24, 0.03, IRON, seg=16)
    cy(fu, x, 0.36, z, 0.03, 0.7, IRON, seg=8)
    for k in range(3):
        a = k * 2.094
        tu(fu, [(x + math.cos(a) * 0.22, 0.03, z + math.sin(a) * 0.22), (x + math.cos(a) * 0.08, 0.12, z + math.sin(a) * 0.08), (x, 0.2, z)], 0.014, IRON, seg=5)
    cy(fu, x, top - 0.035, z, 0.06, 0.03, IRON, seg=10)
    cy(fu, x, top - 0.015, z, r, 0.03, MARBLE, seg=22)
    cy(fu, x, top - 0.015, z, r + 0.008, 0.012, BRASS, seg=22, caps=False)


def cup(x, y, z, col='#f4f0e6', fill=CHOC, saucer=True):
    if saucer: cy(fu, x, y + 0.005, z, 0.065, 0.01, col, seg=12)
    cy(fu, x, y + 0.045, z, 0.04, 0.07, col, r2=0.045, seg=12)
    cy(fu, x, y + 0.077, z, 0.04, 0.004, fill, seg=12)
    tu(fu, [(x + 0.04, y + 0.06, z), (x + 0.065, y + 0.05, z), (x + 0.04, y + 0.03, z)], 0.007, col, seg=4)


def plate(x, y, z, cake='#c8884a'):
    cy(fu, x, y + 0.005, z, 0.09, 0.01, '#f6f2ea', seg=14)
    fu.prism([(0, 0), (0.07, -0.03), (0.07, 0.03)], 0, 0.05, cake, M=T(*V(x - 0.03, y + 0.01, z)) @ R(random.uniform(0, 300), 'Z'))
    tu(fu, [(x + 0.03, y + 0.013, z + 0.05), (x + 0.07, y + 0.013, z + 0.02)], 0.004, '#c8ccd4', seg=3)


# Fensterplatz (Spieler): Tisch vor dem Schaufenster, Stuhl mit Blick hinaus
round_table(-1.4, 2.25)
chair(-1.4, 1.6, math.pi, GREEN)
empty('mugAnchor', V(-1.4, 0.76, 2.1))
# Ecke an der linken Wand: Polsterbank, Holztisch, Stuhl (drei Gäste)
bx(fu, -3.27, 0.22, -0.8, 0.45, 0.44, 1.95, WOOD_D, ch=0.02)
bx(fu, -3.25, 0.47, -0.8, 0.47, 0.08, 1.9, RED, ch=0.03)
bx(fu, -3.44, 0.78, -0.8, 0.1, 0.62, 1.9, RED, ch=0.04)
for k in range(5):
    el(fu, -3.39, 0.82, -1.6 + k * 0.4, 0.012, 0.012, 0.012, GOLD, seg=6, rings=4)
bx(fu, -2.6, 0.745, -0.8, 0.68, 0.04, 1.22, WOOD, ch=0.01)
for sx in (-0.27, 0.27):
    for sz in (-0.52, 0.52):
        bx(fu, -2.6 + sx, 0.36, -0.8 + sz, 0.05, 0.72, 0.05, WOOD_D)
bx(fu, -2.6, 0.767, -0.8, 0.3, 0.004, 1.24, '#f6efe0')   # Tischläufer
for k in range(3):
    bx(fu, -2.6, 0.768, -1.35 + k * 0.55, 0.32, 0.005, 0.03, RED)
chair(-1.9, -0.8, math.pi / 2)
cup(-2.82, 0.765, -1.15); cup(-2.82, 0.765, -0.4, '#c4303a'); cup(-2.32, 0.765, -0.85, '#2f6e4a')
plate(-2.75, 0.765, -0.8, '#4a2a1a'); plate(-2.4, 0.765, -1.15, '#f2d79a')
# Adventskranz mit Kerzen auf dem Tisch
tu(fu, [(-2.62 + math.cos(a) * 0.12, 0.79, -0.8 + math.sin(a) * 0.12) for a in (i / 16 * 6.283 for i in range(16))], 0.04, '#2a6e48', seg=6, cyclic=True)
for k in range(4):
    a = k * 1.5708 + 0.78
    cy(fu, -2.62 + math.cos(a) * 0.12, 0.85, -0.8 + math.sin(a) * 0.12, 0.022, 0.1, RED, seg=8)
# Tisch in der Mitte (Zeitungsleser) und am rechten Fenster
round_table(0.3, 0.5)
chair(0.3, -0.15, math.pi)
chair(0.3, 1.15, 0.0)
cup(0.2, 0.76, 0.3); plate(0.42, 0.76, 0.35, '#e8c070')
round_table(2.8, 0.9, 0.33)
chair(2.15, 0.9, -math.pi / 2)
chair(2.8, 1.55, 0.0, GREEN)
cup(2.6, 0.76, 0.95, '#2f5f8e'); plate(2.85, 0.76, 0.8, CHOC)
fu.obj('furniture')

# ---------- Schneekugel auf dem Fensterbrett (wird geschüttelt) ----------
gb = B()
GX, GY, GZ = -2.15, 1.08, Z - 0.13
cy(gb, GX, GY + 0.03, GZ, 0.075, 0.06, WOOD_D, r2=0.065, seg=14)
cy(gb, GX, GY + 0.065, GZ, 0.067, 0.01, GOLD, seg=14)
el(gb, GX, GY + 0.08, GZ, 0.06, 0.012, 0.06, SNOW, seg=12, rings=4)
bx(gb, GX - 0.012, GY + 0.105, GZ, 0.04, 0.035, 0.035, RED)
gb.prism([(-0.026, 0), (0.026, 0), (0, 0.022)], -0.02, 0.02, SNOW, M=T(*V(GX - 0.012, GY + 0.122, GZ)) @ XZ)
cy(gb, GX + 0.028, GY + 0.12, GZ, 0.018, 0.06, '#1f5c3c', r2=0.0, seg=8)
gg = B()
el(gg, GX, GY + 0.135, GZ, 0.075, 0.075, 0.075, '#ffffff', m='glass', seg=16, rings=10)
gg.obj('globeGlass', pivot=V(GX, GY, GZ))
gb.obj('globe', pivot=V(GX, GY, GZ))

# ---------- Christbaum vorn rechts, Garderobe, Uhr, Bilder ----------
tr = B()
TX, TZ = 2.88, 2.42
cy(tr, TX, 0.15, TZ, 0.2, 0.3, '#8a2a2a', r2=0.24, seg=12)
cy(tr, TX, 0.4, TZ, 0.05, 0.3, WOOD_D, seg=6)
for r, h, y in ((0.6, 0.65, 0.7), (0.5, 0.6, 1.1), (0.38, 0.55, 1.47), (0.24, 0.45, 1.8)):
    cy(tr, TX, y, TZ, r, h, '#1f5c3c', r2=0.02, seg=14)
    for i in range(10):
        a = i / 10 * 6.283 + y
        el(tr, TX + math.cos(a) * r * 0.85, y - h * 0.38, TZ + math.sin(a) * r * 0.85, 0.07, 0.035, 0.05, '#2a6e48', seg=6, rings=4)
for i in range(16):
    y = 0.6 + (i / 16) * 1.3; rr = 0.56 * (1 - (y - 0.5) / 1.6) + 0.03; a = i * 2.3
    el(tr, TX + math.cos(a) * rr, y, TZ + math.sin(a) * rr, 0.035, 0.035, 0.035, [RED, GOLD, '#2f5f8e', '#e8e8f0'][i % 4], seg=8, rings=5)
for k in range(5):   # Geschenke unter dem Baum
    bx(tr, TX - 0.35 + (k % 3) * 0.3, 0.09, TZ - 0.4 + (k // 3) * 0.2, 0.18, 0.18, 0.18, [RED, '#2f5f8e', GOLD, GREEN, '#7a4a8e'][k], ch=0.01, ry=k * 0.5)
tr.obj('tree')
tl = B()
for i in range(26):
    y = 0.62 + (i / 26) * 1.3; rr = 0.56 * (1 - (y - 0.5) / 1.6) + 0.04; a = i * 1.7 + 1
    el(tl, TX + math.cos(a) * rr, y, TZ + math.sin(a) * rr, 0.018, 0.022, 0.018, (1, 1, 1), m='shine', seg=6, rings=4)
star5 = [(math.cos(math.radians(90 + i * 36)) * (0.1 if i % 2 == 0 else 0.045), math.sin(math.radians(90 + i * 36)) * (0.1 if i % 2 == 0 else 0.045)) for i in range(10)]
tl.prism(star5, -0.015, 0.015, (1, 1, 1), m='shine', M=T(*V(TX, 2.1, TZ)) @ XZ)
tl.obj('treeLights')

dc = B()
# Garderobe neben der Tür (Mantel, Schal, Mütze)
GX_ = 0.35
cy(dc, GX_, 0.02, 2.72, 0.2, 0.04, IRON, seg=12)
cy(dc, GX_, 0.95, 2.72, 0.025, 1.9, WOOD_D, seg=8)
for k in range(4):
    a = k * 1.5708 + 0.4
    tu(dc, [(GX_, 1.75, 2.72), (GX_ + math.cos(a) * 0.15, 1.82, 2.72 + math.sin(a) * 0.15), (GX_ + math.cos(a) * 0.17, 1.88, 2.72 + math.sin(a) * 0.17)], 0.012, WOOD_D, seg=4)
dc.lathe([(0.0, 1.78), (0.1, 1.74), (0.2, 1.3), (0.24, 0.95), (0.0, 0.95)][::-1], '#2f5f8e', seg=14, M=T(*V(GX_ + 0.08, 0, 2.62)), scale=(1, 0.6))
tu(dc, [(GX_ - 0.1, 1.8, 2.7), (GX_ - 0.12, 1.4, 2.64), (GX_ - 0.1, 1.1, 2.62)], 0.04, RED, seg=6)
dc.lathe([(0.12, 0.0), (0.11, 0.06), (0.07, 0.16), (0.0, 0.2)], '#2d6e4a', seg=12, M=T(*V(GX_, 1.9, 2.72)))
el(dc, GX_, 2.11, 2.72, 0.04, 0.04, 0.04, SNOW, seg=8, rings=5)
# Schirmständer
cy(dc, GX_ + 0.38, 0.25, 2.8, 0.1, 0.5, '#5a2a2a', seg=12, caps=False)
tu(dc, [(GX_ + 0.38, 0.3, 2.8), (GX_ + 0.4, 0.85, 2.82), (GX_ + 0.46, 0.9, 2.82)], 0.012, IRON, seg=4)
# Wanduhr an der rechten Wand
M = WALLS['right'][0] @ T(-0.9, 0, 2.15)
dc.cyl((0, -0.045, 0), 0.24, 0.07, WOOD_D, M=M, rot=R(90, 'X'), seg=20)
dc.cyl((0, -0.083, 0), 0.2, 0.012, '#f6efdc', M=M, rot=R(90, 'X'), seg=20)
for i in range(12):
    a = i / 12 * 6.283
    dc.box((math.sin(a) * 0.16, -0.092, math.cos(a) * 0.16), (0.012, 0.004, 0.03), IRON, rot=R(math.degrees(a), 'Y'), M=M)
dc.box((0, -0.095, 0.06), (0.016, 0.004, 0.13), IRON, M=M)
dc.box((0.05, -0.097, 0), (0.11, 0.004, 0.018), IRON, M=M)
# Bilder: Stern über der Bank, Café-Ansicht an der rechten Wand, Kaffeebohne
def frame(M, w, h, inner):
    dc.box((0, -0.025, 0), (w + 0.1, 0.05, h + 0.1), GOLD, ch=0.018, M=M)
    dc.box((0, -0.052, 0), (w, 0.01, h), inner, M=M)
M = WALLS['right'][0] @ T(1.1, 0, 1.75)    # rechte Wand: u = three z
frame(M, 0.6, 0.45, '#27356a')
dc.prism(star, -0.06, -0.055, '#f0d060', M=M @ T(0, 0, 0.04) @ XZ @ Matrix.Diagonal((3, 3, 1, 1)))
for k, (xx, hh) in enumerate(((-0.18, 0.1), (0.0, 0.14), (0.17, 0.08))):
    dc.box((xx, -0.06, -0.15 + hh / 2), (0.12, 0.004, hh), ['#6a3a2a', '#b9603f', '#4a3a5a'][k], M=M)
    dc.box((xx, -0.062, -0.15 + hh * 0.5), (0.03, 0.004, 0.03), '#ffcc66', M=M)
M = WALLS['right'][0] @ T(-2.2, 0, 1.75)
frame(M, 0.42, 0.55, '#f0e2c2')
for k in range(3):
    dc.ell((0, -0.06, -0.1 + k * 0.12), (0.05 - k * 0.012, 0.008, 0.04 - k * 0.01), [CHOC, CHOC_L, '#fbf4ea'][k], M=M, seg=10, rings=4)
dc.obj('deco')

# ---------- Hängelampen über den Tischen und dem Tresen, Girlanden ----------
lp = B()
shine = B()
for x, z, y in ((-1.4, 2.25, 2.05), (-2.6, -0.8, 2.0), (0.3, 0.5, 2.15), (2.8, 0.9, 2.1), (0.1, -1.6, 2.25), (2.2, -1.6, 2.25)):
    tu(lp, [(x, H, z), (x, y + 0.2, z)], 0.006, IRON, seg=4)
    lp.lathe([(0.2, 0.0), (0.16, 0.06), (0.06, 0.18), (0.03, 0.2)], '#e8d08a', seg=18, M=T(*V(x, y, z)))
    lp.lathe([(0.03, 0.196), (0.06, 0.176), (0.16, 0.056), (0.196, -0.004)], '#ffe2a8', seg=18, M=T(*V(x, y, z)))   # Innenseite (abwärts = Normalen zur Achse), hell angestrahlt
    shine.ell(V(x, y + 0.04, z), (0.06, 0.06, 0.06), (1, 1, 1), 'shine', seg=10, rings=6)
lp.obj('lampShades')
ga = B()


def garland(wall, u0, u1, z, nb):
    M = WALLS[wall][0]
    W = u1 - u0
    n = int(W / 0.12)
    pts = [(u0 + W * i / n, -0.12, z - 0.16 * abs(math.sin(i / n * nb * math.pi))) for i in range(n + 1)]
    for p in pts:
        ga.ell(p, (0.08, 0.06, 0.06), random.choice(["#2a6e48", "#37895a", "#1f5c3c"]), M=M, seg=5, rings=4)
    for i in range(1, n, 3):
        x, y, zz = pts[i]
        shine.ell((x, y - 0.05, zz - 0.04), (0.018, 0.018, 0.026), (1, 1, 1), 'shine', M=M, seg=6, rings=4)
    for k in range(nb + 1):
        u = u0 + W * k / nb
        ga.ell((u, -0.15, z), (0.035, 0.03, 0.035), RED, M=M, seg=8, rings=5)
        for sd in (-1, 1):
            ga.box((u + sd * 0.05, -0.15, z - 0.01), (0.08, 0.012, 0.06), RED, rot=R(sd * 20, 'Y'), M=M)
            ga.box((u + sd * 0.025, -0.15, z - 0.11), (0.035, 0.012, 0.16), RED, rot=R(-sd * 14, 'Y'), M=M)


garland('left', -Z + 0.3, Z - 0.3, 2.72, 5)
garland('right', -Z + 0.3, Z - 0.3, 2.72, 5)
garland('front', -X + 0.3, X - 0.3, 2.72, 6)
garland('back', -X + 0.3, X - 0.3, 2.85, 6)
ga.obj('garland')
# Sterne im Schaufenster (Papiersterne an Fäden)
M = WALLS['front'][0] @ T(1.4, 0, 1.72)
for k, (u, zz, s) in enumerate(((-0.6, 0.22, 0.9), (0.0, 0.34, 1.1), (0.62, 0.18, 0.8))):
    lp.tube([(u, -0.22, 0.72), (u, -0.22, zz + 0.1 * s)], 0.002, '#d8d0c0', M=M, seg=3)
    shine.prism([(px * s, pz * s) for px, pz in star5], -0.22, -0.2, (1, 0.85, 0.55), 'shine', M=M @ T(u, 0, zz) @ XZ)
lp.obj('lampHangers')
shine.obj('lamps')

room.obj('room')
night.obj('nightview')
ct.obj('counter')

report('cafe')
if os.environ.get('PREVIEW'):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.color_type = 'VERTEX'
    sc.display.shading.light = 'STUDIO'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.1, 0.1, 0.12)
    cd = bpy.data.cameras.new('c'); cd.lens = 18
    co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co); sc.camera = co
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'screenshots'))
    os.makedirs(out, exist_ok=True)
    for i, (cam, tgt) in enumerate(((V(1.6, 1.62, 2.4), V(0.5, 1.1, -1.5)), (V(-2.8, 1.6, 2.4), V(1.0, 1.0, -1.5)), (V(2.6, 1.7, -0.5), V(-2.5, 0.9, 0.5)))):
        co.location = Vector(cam)
        co.rotation_euler = (Vector(tgt) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
        hide = [o for o in bpy.data.objects if o.name == 'ceiling']
        for o in hide: o.hide_render = False
        sc.render.filepath = os.path.join(out, f'cafe-preview{i}.png')
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
export('cafe')
