"""Die Stube im eigenen Blockhaus -> public/models/blockstube.glb. Raum 7 x 6 x 3 m: Blockwände, Dielen, Balkendecke, Steinkamin mit
Strümpfen, Sofa davor, Tischchen, Flickenteppich, Katze im Korb, Christbaum, Bett mit Flickendecke, Küchenecke mit Herd und Kessel,
Fensterplatz, Bücherregal, Grammophon, Garderobe. Vorne (Eingang) -Y, Kamin an der Rückwand +Y, Ursprung Bodenmitte.
Bewegliche/leuchtende Knoten: 'exitDoor', 'cat', 'catHead', 'mugs', 'kettle', 'record', 'treeLights', 'candles', 'embers', 'view'.
Anker: 'spawn', 'exitAnchor', 'fireAnchor', 'mugAnchor', 'kettleAnchor', 'catAnchor', 'windowAnchor', 'sofaAnchor', 'hornAnchor'.
Aufruf: blender --background --python blockstube.py   (PREVIEW=1 rendert Vorschaubilder)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

reset()
random.seed(33)
mat('paint', '#ffffff', 0.9)
mat('nightview', '#ffffff', 1.0)
mat('shine', '#ffd98a', 0.3)
mat('ember', '#ff7a30', 0.6)

LOG = ['#b07a48', '#a36e3e', '#bd8753', '#996639']
WOOD, WOOD_D, WOOD_L, CREAM, SNOW, IRON = '#8a5a32', '#4e3019', '#b98a55', '#f0e2c2', '#f4f8ff', '#2e2c34'
STONE = ['#9a968f', '#87837e', '#aaa49a', '#7a7772', '#968b80']
RED, RED_D, GREEN, GOLD = '#a8303a', '#7e222b', '#2f6e52', '#e8b84a'
X, Y, H = 3.5, 3.0, 3.0
DX, DW, DH = 0.0, 1.0, 2.1

room = B(noise=0.03)

# ---------- Dielen ----------
n = 22
for i in range(n):
    x0 = -X + 2 * X * i / n; w = 2 * X / n
    y = -Y
    while y < Y - 0.01:
        L = random.uniform(1.3, 2.6)
        if Y - y - L < 0.5: L = Y - y
        room.box((x0 + w / 2, y + L / 2, -0.03), (w - 0.012, L - 0.012, 0.06), random.choice(['#8f6038', '#855830', '#9a693f', '#7d5230']))
        y += L
room.box((0, 0, -0.08), (2 * X, 2 * Y, 0.03), '#3a2414')

# ---------- Blockwände (Rundstämme mit heller Fuge) ----------
LR, LS = 0.15, 0.255


def wall(a, b, z0, holes, off):
    """Stämme von a nach b (x/y), holes = [(s0, s1, z0, z1)] entlang der Wand ab a."""
    a, b = Vector((a[0], a[1], 0)), Vector((b[0], b[1], 0)); L = (b - a).length; d = (b - a) / L
    z = z0 + off
    while z < H + 0.05:
        sp = [(0.0, L)]
        for h0, h1, hz0, hz1 in holes:
            if z + LR * 0.6 <= hz0 or z - LR * 0.6 >= hz1: continue
            nxt = []
            for p, q in sp:
                if q <= h0 or p >= h1: nxt.append((p, q)); continue
                if p < h0: nxt.append((p, h0))
                if q > h1: nxt.append((h1, q))
            sp = nxt
        col = random.choice(LOG)
        for p, q in sp:
            if q - p < 0.04: continue
            P, Q = a + d * p, a + d * q
            room.tube([(P.x, P.y, z), (Q.x, Q.y, z)], LR, col, seg=10, caps=True, noise=0.02)
        z += LS


# Rückwand (+Y), Vorderwand (-Y), links (-X), rechts (+X); Stammachsen 0.1 außerhalb der Wandfläche
O = 0.09
wall((-X, Y + O), (X, Y + O), 0.0, [], 0.12)
wall((-X, -Y - O), (X, -Y - O), 0.0, [(X + DX - DW / 2 - 0.05, X + DX + DW / 2 + 0.05, 0, DH + 0.05), (X - 2.3, X - 1.4, 1.15, 2.0)], 0.12)
wall((-X - O, -Y), (-X - O, Y), 0.0, [(Y - 0.35, Y + 0.95, 1.05, 2.1)], 0.25)
wall((X + O, -Y), (X + O, Y), 0.0, [], 0.25)
for sx in (-1, 1):
    room.box((sx * (X + 0.27), 0, H / 2), (0.06, 2 * Y + 0.5, H + 0.1), '#d6c3a0')
    room.box((0, sx * (Y + 0.27), H / 2), (2 * X + 0.5, 0.06, H + 0.1), '#d6c3a0')
    for sy in (-1, 1):
        room.box((sx * (X - 0.02), sy * (Y - 0.02), H / 2), (0.2, 0.2, H), WOOD_D, ch=0.04)

# ---------- Decke mit Balken ----------
room.box((0, 0, H + 0.12), (2 * X + 0.4, 2 * Y + 0.4, 0.06), '#7a5232')
for i in range(15):
    x = -X + (i + 0.5) * 2 * X / 15
    room.box((x, 0, H + 0.075), (2 * X / 15 - 0.025, 2 * Y, 0.035), random.choice(['#946640', '#8a5e39', '#9e6e46']))
for y in (-1.55, 0.2, 1.95):
    room.box((0, y, H - 0.06), (2 * X, 0.2, 0.22), WOOD_D, ch=0.035)

# ---------- Kamin ----------


def stonework(x0, x1, z0, z1, y, depth, rows=None):
    """Steine auf einer nach -Y gerichteten Fläche."""
    rows = rows or max(1, int(round((z1 - z0) / 0.2)))
    h = (z1 - z0) / rows
    for r in range(rows):
        x = x0
        while x < x1 - 0.02:
            w = min(x1 - x, random.uniform(0.18, 0.36))
            if x1 - x - w < 0.12: w = x1 - x
            room.box((x + w / 2, y + depth / 2 - random.uniform(0, 0.025), z0 + (r + 0.5) * h), (w - 0.022, depth, h - 0.022), random.choice(STONE), ch=0.035)
            x += w


FY = 2.42          # Vorderkante Kamin
for sx in (-1, 1):
    room.box((sx * 0.85, (FY + 0.06 + Y) / 2, 0.68), (0.4, Y - FY - 0.06, 1.36), '#5f5a55')
    stonework(sx * 0.85 - 0.22, sx * 0.85 + 0.22, 0.14, 1.34, FY, 0.14)
room.box((0, (FY + 0.06 + Y) / 2, 1.2), (1.3, Y - FY - 0.06, 0.32), '#5f5a55')
for i in range(7):   # flacher Bogen aus Keilsteinen
    x = -0.57 + i * 0.19
    zz = 1.1 + 0.07 * (1 - (x / 0.6) ** 2)
    room.box((x, FY + 0.06, (zz + 1.34) / 2), (0.172, 0.14, 1.34 - zz), random.choice(STONE), ch=0.03)
room.box((0, Y - 0.03, 0.62), (1.32, 0.08, 1.05), '#1c1210')                       # verrußte Rückwand
for sx in (-1, 1):
    room.box((sx * 0.64, (FY + 0.12 + Y) / 2, 0.62), (0.05, Y - FY - 0.12, 1.0), '#2a1c16')
room.box((0, FY - 0.08, 0.06), (2.4, 0.66, 0.13), '#8a847c', ch=0.035)              # Herdplatte
room.box((0, (FY + Y) / 2, 0.135), (1.3, Y - FY, 0.03), '#2a1c16')
# Rost, Scheite
for x in (-0.38, -0.13, 0.13, 0.38):
    room.box((x, FY + 0.28, 0.19), (0.03, 0.4, 0.025), IRON)
for (p, q, r) in [((-0.42, FY + 0.2, 0.25), (0.42, FY + 0.34, 0.27), 0.07), ((-0.4, FY + 0.38, 0.26), (0.4, FY + 0.2, 0.34), 0.065), ((-0.3, FY + 0.28, 0.37), (0.34, FY + 0.34, 0.39), 0.055)]:
    room.tube([p, q], r, '#4a2e1a', seg=9)
emb = B()
for i in range(30):
    emb.ell((random.uniform(-0.45, 0.45), FY + random.uniform(0.14, 0.44), 0.185 + random.uniform(0, 0.03)), (random.uniform(0.03, 0.07), 0.035, 0.02), (1, 1, 1), 'ember', seg=6, rings=4)
emb.obj('embers')
empty('fireAnchor', (0, FY + 0.27, 0.27))
# Rauchfang und Sims
room.box((0, Y - 0.17, 2.22), (1.5, 0.34, 1.6), '#5f5a55')
stonework(-0.76, 0.76, 1.48, 3.0, Y - 0.42, 0.12)
room.box((0, FY + 0.18, 1.42), (2.4, 0.58, 0.12), '#6b4224', ch=0.035)
for sx in (-1, 1):
    room.box((sx * 0.98, FY - 0.02, 1.27), (0.1, 0.16, 0.2), WOOD_D, ch=0.03)
MY = FY - 0.06
# Tannengirlande auf dem Sims
gar = [(-1.18 + 2.36 * i / 40, MY - 0.03, 1.44 - 0.09 * abs(math.sin(i * math.pi / 10))) for i in range(41)]
room.tube(gar, 0.035, '#215c3a', seg=6)
for i in range(0, 41):
    x, y, z = gar[i]
    room.ell((x + random.uniform(-0.03, 0.03), y - 0.015, z + random.uniform(-0.035, 0.015)), (0.055, 0.04, 0.038), random.choice(['#2a6e48', '#37895a', '#1f5c3c']), seg=6, rings=4)
    if i % 5 == 2: room.ell((x, y - 0.065, z - 0.02), (0.026, 0.026, 0.026), '#e0353a' if i % 10 == 2 else GOLD, seg=8, rings=5)
candles = B()
for i in range(3, 41, 5):
    x, y, z = gar[i]
    candles.ell((x + 0.04, y - 0.055, z - 0.03), (0.017, 0.017, 0.022), (1, 1, 1), 'shine', seg=6, rings=4)


def candle(x, y, z, h, r=0.032, col=CREAM):
    room.cyl((x, y, z + h / 2), r, h, col, seg=10)
    candles.ell((x, y, z + h + 0.04), (0.016, 0.016, 0.038), (1, 1, 1), 'shine', seg=6, rings=5)


for x, h in ((-0.95, 0.2), (-0.84, 0.13), (0.84, 0.15), (0.96, 0.23)):
    room.cyl((x, FY + 0.18, 1.49), 0.05, 0.02, GOLD, seg=12); candle(x, FY + 0.18, 1.49, h)
# Uhr in der Mitte
room.box((0, FY + 0.2, 1.64), (0.34, 0.14, 0.3), WOOD_D, ch=0.045)
room.cyl((0, FY + 0.2, 1.8), 0.17, 0.138, WOOD_D, seg=20, rot=R(90, 'X'))
room.cyl((0, FY + 0.12, 1.74), 0.12, 0.02, CREAM, seg=20, rot=R(90, 'X'))
for a, L in ((0.0, 0.085), (-1.9, 0.06)):
    room.box((0, 0, 0), (0.012, 0.008, L), IRON, M=T(0, FY + 0.105, 1.74) @ Matrix.Rotation(a, 4, 'Y') @ T(0, 0, L / 2))
# Kranz am Rauchfang
for i in range(34):
    a = i / 34 * 6.283
    room.ell((math.cos(a) * 0.3 + random.uniform(-0.03, 0.03), Y - 0.45 - random.uniform(0, 0.02), 2.38 + math.sin(a) * 0.3 + random.uniform(-0.03, 0.03)), (0.08, 0.05, 0.08), random.choice(['#2d7a4a', '#37895a', '#246640']), seg=7, rings=4)
for i in range(9):
    a = i / 9 * 6.283 + 0.2
    room.ell((math.cos(a) * 0.3, Y - 0.52, 2.38 + math.sin(a) * 0.3), (0.03, 0.03, 0.03), '#e0353a' if i % 3 else GOLD, seg=8, rings=5)
for s in (-1, 1):
    room.tube([(0, Y - 0.54, 2.08), (s * 0.15, Y - 0.53, 2.15), (s * 0.14, Y - 0.53, 2.01), (0, Y - 0.54, 2.08), (s * 0.1, Y - 0.53, 1.88)], 0.026, '#d8303a', seg=5)
# zwei Strümpfe
for x, col, s in ((-0.86, RED, 1), (0.86, GREEN, -1)):
    y = FY - 0.15
    room.box((x, y, 1.1), (0.17, 0.07, 0.3), col, ch=0.03)
    room.box((x - s * 0.07, y, 0.93), (0.28, 0.075, 0.13), col, ch=0.045)
    room.box((x, y - 0.002, 1.26), (0.2, 0.085, 0.085), SNOW, ch=0.03)
    room.box((x - s * 0.185, y - 0.001, 0.93), (0.07, 0.08, 0.1), CREAM, ch=0.03)
    for k in range(3):
        room.ell((x - 0.04 + k * 0.04, y - 0.04, 1.14 - (k % 2) * 0.07), (0.016, 0.008, 0.016), CREAM, seg=6, rings=4)
    room.tube([(x + 0.07, y, 1.3), (x + 0.07, FY - 0.1, 1.37)], 0.006, GOLD, seg=4)
# Schürhaken und Holzkorb
room.cyl((1.28, FY + 0.05, 0.16), 0.09, 0.05, IRON, seg=10)
for k in (-1, 0, 1):
    room.tube([(1.28 + k * 0.045, FY + 0.05, 0.16), (1.28 + k * 0.055, FY + 0.07, 0.82)], 0.011, IRON, seg=5)
    room.ell((1.28 + k * 0.057, FY + 0.07, 0.84), (0.024, 0.024, 0.024), GOLD, seg=7, rings=4)
room.cyl((-1.45, 2.68, 0.19), 0.24, 0.38, '#8a6a3a', seg=14, r2=0.28)
for k in (0.07, 0.19, 0.32):
    room.tube([(-1.45 + math.cos(i / 16 * 6.283) * (0.245 + k * 0.1), 2.68 + math.sin(i / 16 * 6.283) * (0.245 + k * 0.1), k) for i in range(16)], 0.016, '#6b4e28', seg=4, cyclic=True)
for dx, dy, tz in ((-0.1, 0, 0.62), (0.08, 0.06, 0.58), (0.0, -0.1, 0.66), (0.1, -0.06, 0.54), (-0.05, 0.1, 0.55)):
    room.tube([(-1.45 + dx * 0.5, 2.68 + dy * 0.5, 0.25), (-1.45 + dx * 1.5, 2.68 + dy * 1.5, tz)], 0.065, '#6b4526', seg=8)
    room.ell((-1.45 + dx * 1.52, 2.68 + dy * 1.52, tz + 0.005), (0.055, 0.055, 0.016), '#c99a63', seg=8, rings=4)

# ---------- Teppich ----------
for r, z, col in ((1.62, 0.004, '#7e2a30'), (1.45, 0.006, '#d9c39a'), (1.3, 0.008, '#2f5c4a'), (1.05, 0.01, '#a8403a'), (0.82, 0.012, '#e2d2ac'), (0.6, 0.014, '#8e3036'), (0.34, 0.016, '#c9a45e')):
    room.cyl((0, 0.55, z / 2), r, z, col, seg=48, smooth=False)

# ---------- Sofa (Blick zum Kamin) ----------
SY = -0.38
for sx in (-1, 1):
    for sy in (-1, 1):
        room.cyl((sx * 1.12, SY + sy * 0.36, 0.07), 0.045, 0.14, WOOD_D, seg=8)
room.box((0, SY, 0.25), (2.42, 0.9, 0.22), RED_D, ch=0.07)
for sx in (-1, 1):
    room.box((sx * 0.52, SY + 0.05, 0.43), (1.02, 0.76, 0.17), RED, ch=0.075, smooth=True)
    room.box((sx * 0.52, SY - 0.27, 0.74), (1.0, 0.24, 0.48), RED, ch=0.11, smooth=True, rot=R(8, 'X'))
    room.box((sx * 1.18, SY, 0.46), (0.26, 0.9, 0.46), RED_D, ch=0.1, smooth=True)
    room.cyl((sx * 1.19, SY, 0.69), 0.145, 0.9, RED, seg=14, rot=R(90, 'X'))
room.box((0, SY - 0.38, 0.6), (2.2, 0.16, 0.7), RED_D, ch=0.07)
heart = [(0.16 * math.sin(t) ** 3, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) * 0.01) for t in (2 * math.pi * i / 24 for i in range(24))]
for x, tilt, col, hcol in ((-0.86, 13, CREAM, RED), (0.84, -11, '#3d7a5e', CREAM)):
    M = T(x, SY - 0.08, 0.68) @ R(tilt, 'Y') @ R(10, 'X')
    room.box((0, 0, 0), (0.38, 0.13, 0.36), col, ch=0.06, smooth=True, M=M)
    room.prism([(px * 0.8, pz * 0.8) for px, pz in heart], 0, 0.012, hcol, M=M @ T(0, 0.066, 0.01) @ R(90, 'X'))
# karierte Wolldecke über der rechten Armlehne
def plaid(cx, cy, cz, sx, sy, sz, M=None):
    room.box((cx, cy, cz), (sx, sy, sz), '#2f6e52', ch=0.02, M=M)
    for k in (-0.3, 0.1, 0.35):
        room.box((cx + k * sx, cy, cz), (0.035, sy + 0.006, sz + 0.006), CREAM, M=M)
    for k in (-0.28, 0.22):
        room.box((cx, cy + k * sy, cz), (sx + 0.007, 0.035, sz + 0.007), RED, M=M)


plaid(1.19, SY + 0.05, 0.845, 0.36, 0.62, 0.035)
plaid(1.37, SY + 0.05, 0.6, 0.035, 0.62, 0.46)
empty('sofaAnchor', (0, SY - 0.02, 1.2))

# ---------- Tischchen mit Keksteller; Becher für zwei ----------
TY = 0.82
room.box((0, TY, 0.39), (1.02, 0.54, 0.07), '#8a5a32', ch=0.025)
room.box((0, TY, 0.17), (0.84, 0.4, 0.035), WOOD_D, ch=0.012)
for sx in (-1, 1):
    for sy in (-1, 1):
        room.cyl((sx * 0.43, TY + sy * 0.2, 0.19), 0.035, 0.36, WOOD_D, seg=8, r2=0.045)
room.box((0, TY, 0.427), (0.34, 0.5, 0.006), CREAM)
room.cyl((0.31, TY + 0.02, 0.44), 0.14, 0.018, '#e8ecf4', seg=18)
for i, (dx, dy) in enumerate(((0, 0), (0.07, 0.04), (-0.06, 0.05), (-0.02, -0.065), (0.06, -0.05))):
    room.cyl((0.31 + dx, TY + 0.02 + dy, 0.458 + (i == 0) * 0.014), 0.045, 0.018, '#c8873c' if i % 2 else '#d9a055', seg=9)
    room.ell((0.31 + dx, TY + 0.02 + dy, 0.47 + (i == 0) * 0.014), (0.014, 0.014, 0.007), '#c4262e' if i % 2 else SNOW, seg=6, rings=4)
candle(-0.34, TY + 0.06, 0.42, 0.14, 0.045, '#c4262e')
room.cyl((-0.34, TY + 0.06, 0.43), 0.08, 0.018, GOLD, seg=14)
mg = B()
for x, col, ha in ((-0.1, RED, -1), (0.08, '#f3ead8', 1)):
    y = TY - 0.07 - (x > 0) * 0.03
    mg.lathe([(0, 0), (0.05, 0), (0.058, 0.115), (0.049, 0.115), (0.045, 0.1)], col, seg=16, M=T(x, y, 0.425))
    mg.cyl((x, y, 0.527), 0.048, 0.008, '#5a2e18', seg=14)
    for k in range(4):
        mg.ell((x + math.cos(k * 1.7) * 0.02, y + math.sin(k * 1.7) * 0.02, 0.536), (0.016, 0.016, 0.011), SNOW, seg=7, rings=4)
    mg.tube([(x + ha * (0.05 + 0.035 * math.sin(math.pi * k / 6)), y, 0.45 + 0.065 * k / 6) for k in range(7)], 0.009, col, seg=5)
    mg.prism([(px * 0.17, pz * 0.17) for px, pz in heart], 0, 0.004, CREAM if col == RED else RED, M=T(x, y - 0.058, 0.482) @ XZ)
mg.obj('mugs')
empty('mugAnchor', (0, TY - 0.09, 0.56))

# ---------- Katze im Korb ----------
KX, KY = 1.62, 2.45
room.cyl((KX, KY, 0.04), 0.36, 0.08, '#8a6a3a', seg=22)
room.tube([(KX + math.cos(i / 24 * 6.283) * 0.34, KY + math.sin(i / 24 * 6.283) * 0.34, 0.13) for i in range(24)], 0.07, '#9a7842', seg=8, cyclic=True)
room.tube([(KX + math.cos(i / 24 * 6.283) * 0.36, KY + math.sin(i / 24 * 6.283) * 0.36, 0.2) for i in range(24)], 0.022, '#6b4e28', seg=5, cyclic=True)
room.ell((KX, KY, 0.1), (0.3, 0.3, 0.06), '#3d6a9c', seg=18, rings=8)
FUR, FUR_D, FUR_L = '#dd8f3e', '#b86a24', '#f6e6cc'
cat = B()
cat.ell((KX + 0.02, KY + 0.03, 0.24), (0.24, 0.18, 0.13), FUR, seg=18, rings=12, noise=0)
cat.ell((KX + 0.11, KY + 0.02, 0.23), (0.15, 0.17, 0.125), FUR, seg=16, rings=10, noise=0)
for k in range(4):
    x = KX - 0.1 + k * 0.075
    h = 0.13 * math.sqrt(max(0.1, 1 - ((x - KX - 0.02) / 0.25) ** 2))
    cat.tube([(x, KY + 0.03 + math.cos(t) * 0.175 * (h / 0.13), 0.24 + math.sin(t) * h) for t in (0.35 + i * 0.4 for i in range(7))], [0.004, 0.012, 0.016, 0.016, 0.014, 0.01, 0.004], FUR_D, seg=5)
tail = [(KX + 0.22, KY + 0.06, 0.2), (KX + 0.24, KY - 0.08, 0.18), (KX + 0.12, KY - 0.19, 0.17), (KX - 0.04, KY - 0.21, 0.17), (KX - 0.15, KY - 0.17, 0.18)]
cat.tube(tail, [0.055, 0.052, 0.046, 0.04, 0.032], FUR, seg=9)
cat.ell((tail[-1][0] - 0.02, tail[-1][1] + 0.01, 0.182), (0.042, 0.036, 0.034), FUR_L, seg=10, rings=6)
for dy in (-0.05, 0.05):
    cat.ell((KX - 0.17, KY - 0.04 + dy, 0.17), (0.075, 0.038, 0.032), FUR_L, seg=10, rings=6)
cat.obj('cat', pivot=(KX, KY, 0.12))
hd = B()
hx, hy, hz = KX - 0.19, KY - 0.03, 0.27
hd.ell((hx, hy, hz), (0.112, 0.12, 0.1), FUR, seg=20, rings=14, noise=0)
hd.ell((hx - 0.082, hy - 0.025, hz - 0.03), (0.042, 0.037, 0.03), FUR_L, seg=10, rings=7)
hd.ell((hx - 0.082, hy + 0.025, hz - 0.03), (0.042, 0.037, 0.03), FUR_L, seg=10, rings=7)
hd.ell((hx - 0.122, hy, hz - 0.012), (0.012, 0.017, 0.01), '#d9707a', seg=8, rings=5)
for s in (-1, 1):
    hd.tube([(hx - 0.1 + abs(k - 2) * 0.004, hy + s * (0.028 + k * 0.013), hz + 0.025 - (2 - abs(k - 2)) * 0.007) for k in range(5)], 0.0045, '#3a2416', seg=4)   # geschlossene Augen
    ear = Vector((hx + 0.01, hy + s * 0.07, hz + 0.075))
    hd.lathe([(0.045, 0), (0.022, 0.05), (0, 0.085)], FUR, seg=9, M=T(*ear) @ R(-s * 20, 'X'))
    hd.lathe([(0.026, 0), (0, 0.055)], '#e8a0a0', seg=7, M=T(ear.x - 0.022, ear.y, ear.z + 0.008) @ R(-s * 20, 'X'))
    for k in (-1, 0, 1):
        hd.tube([(hx - 0.105, hy + s * 0.045, hz - 0.028 + k * 0.007), (hx - 0.12, hy + s * 0.125, hz - 0.035 + k * 0.024)], 0.0016, SNOW, seg=3)
hd.obj('catHead', pivot=(hx + 0.06, hy, hz - 0.05))
empty('catAnchor', (KX, KY, 0.45))

# ---------- Christbaum mit Geschenken ----------
BX, BY = -2.72, 2.22
room.cyl((BX, BY, 0.17), 0.2, 0.34, RED, seg=14, r2=0.24)
room.tube([(BX + math.cos(i / 16 * 6.283) * 0.235, BY + math.sin(i / 16 * 6.283) * 0.235, 0.31) for i in range(16)], 0.016, GOLD, seg=5, cyclic=True)
tiers = [(0.4, 0.68, 0.55), (0.8, 0.57, 0.52), (1.17, 0.46, 0.48), (1.52, 0.34, 0.44), (1.84, 0.23, 0.4)]
lights = B(); wire_pts = []
for z, r, h in tiers:
    seg = 22
    rim = [(BX + math.cos(i / seg * 6.283) * r * (1.0 if i % 2 else 0.82), BY + math.sin(i / seg * 6.283) * r * (1.0 if i % 2 else 0.82), z + (0.0 if i % 2 else 0.07)) for i in range(seg)]
    top = (BX, BY, z + h)
    room.add(rim + [top], [(i, (i + 1) % seg, seg) for i in range(seg)], '#1f5c3c', noise=0.14)
    room.add(rim + [(BX, BY, z + 0.12)], [((i + 1) % seg, i, seg) for i in range(seg)], '#143d28')
    for k in range(int(r * 15)):
        a = k / int(r * 15) * 6.283 + z * 3
        t = random.uniform(0.18, 0.5)
        rr = r * (1 - t) * 0.95 + 0.012
        p = (BX + math.cos(a) * rr, BY + math.sin(a) * rr, z + t * h + 0.035)
        if k % 2: room.ell(p, (0.036, 0.036, 0.036), random.choice(['#d8303a', GOLD, '#4a78d0', '#e8ecf4']), seg=10, rings=6)
        else: lights.ell((p[0], p[1], p[2] + 0.03), (0.02, 0.02, 0.027), (1, 1, 1), 'shine', seg=6, rings=4)
    for k in range(7):
        a = k / 7 * 6.283 + z * 5
        lights.ell((BX + math.cos(a) * r * 0.9, BY + math.sin(a) * r * 0.9, z + 0.1), (0.018, 0.018, 0.024), (1, 1, 1), 'shine', seg=6, rings=4)
star = [((0.15 if i % 2 == 0 else 0.065) * math.sin(i * math.pi / 5), (0.15 if i % 2 == 0 else 0.065) * math.cos(i * math.pi / 5)) for i in range(10)]
lights.prism(star, -0.02, 0.02, (1, 1, 1), 'shine', M=T(BX, BY, 2.36) @ R(30, 'Z') @ XZ)
lights.obj('treeLights')
for (x, y, w, d, h, col, band, rz) in [(-2.2, 1.95, 0.34, 0.28, 0.2, '#3a6fd4', GOLD, 15), (-2.75, 1.52, 0.3, 0.3, 0.27, GOLD, RED, -20), (-2.34, 1.5, 0.22, 0.2, 0.14, RED, CREAM, 35), (-3.17, 1.62, 0.24, 0.24, 0.19, '#2f7d5a', CREAM, 8)]:
    M = T(x, y, 0) @ R(rz, 'Z')
    room.box((0, 0, h / 2), (w, d, h), col, ch=0.012, M=M)
    room.box((0, 0, h / 2), (w + 0.008, 0.045, h + 0.008), band, M=M)
    room.box((0, 0, h / 2), (0.045, d + 0.008, h + 0.008), band, M=M)
    for s in (-1, 1):
        room.tube([(0, 0, h + 0.008), (s * 0.075, 0, h + 0.07), (s * 0.085, 0, h + 0.02), (0, 0, h + 0.012)], 0.011, band, seg=5, M=M)

# ---------- Bett mit Flickendecke (rechts hinten) ----------
x0, x1, y0, y1 = 2.14, 3.44, 0.88, 2.9
cx = (x0 + x1) / 2
for x in (x0 + 0.05, x1 - 0.05):
    room.cyl((x, y1, 0.65), 0.06, 1.3, WOOD_D, seg=10); room.ell((x, y1, 1.33), (0.08, 0.08, 0.08), WOOD, seg=10, rings=7)
    room.cyl((x, y0, 0.42), 0.06, 0.84, WOOD_D, seg=10); room.ell((x, y0, 0.87), (0.08, 0.08, 0.08), WOOD, seg=10, rings=7)
room.box((cx, y1, 0.88), (x1 - x0 - 0.12, 0.07, 0.62), WOOD, ch=0.025)
room.prism([(px * 0.85, pz * 0.85) for px, pz in heart], 0, 0.014, WOOD_D, M=T(cx, y1 - 0.042, 0.98) @ XZ)
room.box((cx, y0, 0.55), (x1 - x0 - 0.12, 0.07, 0.34), WOOD, ch=0.025)
room.box((cx, (y0 + y1) / 2, 0.3), (x1 - x0 - 0.08, y1 - y0 - 0.04, 0.2), WOOD_D, ch=0.02)
room.box((cx, (y0 + y1) / 2, 0.47), (x1 - x0 - 0.14, y1 - y0 - 0.1, 0.18), CREAM, ch=0.06, smooth=True)
nx, ny = 6, 8
qx0, qx1, qy0, qy1 = x0 + 0.03, x1 - 0.03, y0 + 0.07, y1 - 0.56
PATCH = ['#a8303a', '#2f6e52', '#e8d9b8', '#3a5f9c', '#c9a45e', '#8e3036']
for i in range(nx):
    for j in range(ny):
        w, d = (qx1 - qx0) / nx, (qy1 - qy0) / ny
        room.box((qx0 + (i + 0.5) * w, qy0 + (j + 0.5) * d, 0.575 + 0.012 * math.sin(math.pi * (i + 0.5) / nx)), (w + 0.002, d + 0.002, 0.055), PATCH[(i * 3 + j * 5 + (i * j) % 3) % len(PATCH)], ch=0.016)
for i in range(nx):
    w = (qx1 - qx0) / nx
    room.box((x0 + 0.015, y0 + 0.2 + i * 0.24, 0.45), (0.035, 0.235, 0.22), PATCH[(i * 2 + 1) % len(PATCH)], ch=0.01)
room.box((cx, qy1 + 0.04, 0.605), (qx1 - qx0 + 0.02, 0.13, 0.055), SNOW, ch=0.025)
for sx in (-1, 1):
    room.box((cx + sx * 0.3, y1 - 0.25, 0.66), (0.5, 0.34, 0.17), SNOW if sx < 0 else '#f6efe0', ch=0.075, smooth=True, rot=R(-10, 'X'))
# Teddy auf dem Bett
tx, ty, tz = cx, y1 - 0.48, 0.74
room.ell((tx, ty, tz), (0.1, 0.085, 0.12), '#a8733f', seg=14, rings=10)
room.ell((tx, ty - 0.02, tz + 0.17), (0.085, 0.08, 0.078), '#a8733f', seg=14, rings=10)
room.ell((tx, ty - 0.095, tz + 0.15), (0.036, 0.025, 0.028), '#e0c090', seg=10, rings=6)
room.ell((tx, ty - 0.12, tz + 0.158), (0.012, 0.01, 0.009), IRON, seg=6, rings=4)
for s in (-1, 1):
    room.ell((tx + s * 0.06, ty - 0.01, tz + 0.245), (0.032, 0.022, 0.032), '#a8733f', seg=10, rings=6)
    room.ell((tx + s * 0.03, ty - 0.092, tz + 0.19), (0.009, 0.007, 0.009), IRON, seg=6, rings=4)
    room.ell((tx + s * 0.1, ty - 0.05, tz + 0.01), (0.038, 0.07, 0.04), '#a8733f', seg=10, rings=6)
    room.ell((tx + s * 0.075, ty - 0.1, tz - 0.08), (0.045, 0.075, 0.042), '#a8733f', seg=10, rings=6)
room.tube([(tx + math.cos(i / 14 * 6.283) * 0.062, ty - 0.012 + math.sin(i / 14 * 6.283) * 0.062, tz + 0.105) for i in range(14)], 0.016, RED, seg=5, cyclic=True)

# ---------- Küchenecke (rechts vorn): Herd, Kessel, Arbeitsplatte, Regal ----------
KX0 = 2.88
room.box(((KX0 + X) / 2 - 0.02, -2.0, 0.42), (X - KX0 - 0.04, 0.9, 0.84), '#7d5836', ch=0.02)
for y in (-2.22, -1.78):
    room.box((KX0 - 0.002, y, 0.42), (0.025, 0.38, 0.62), WOOD_L, ch=0.012)
    room.ell((KX0 - 0.025, y + (0.12 if y < -2 else -0.12), 0.5), (0.022, 0.022, 0.022), GOLD, seg=8, rings=5)
room.box(((KX0 + X) / 2 - 0.04, -2.0, 0.875), (X - KX0 + 0.02, 0.96, 0.07), WOOD_D, ch=0.02)
# gusseiserner Herd
sy_ = -1.05
room.box((3.15, sy_, 0.45), (0.58, 0.76, 0.66), IRON, ch=0.04)
for sx in (-1, 1):
    for sy in (-1, 1):
        room.cyl((3.15 + sx * 0.22, sy_ + sy * 0.3, 0.07), 0.035, 0.14, IRON, seg=8)
room.box((3.14, sy_, 0.81), (0.66, 0.84, 0.06), '#45424c', ch=0.018)
room.box((2.85, sy_, 0.46), (0.025, 0.42, 0.32), '#45424c', ch=0.012)
emb2 = B()
emb2.box((2.832, sy_, 0.46), (0.012, 0.3, 0.2), (1, 1, 1), 'ember', ch=0.004)
emb2.obj('stoveGlow')
for z in (0.36, 0.46, 0.56):
    room.box((2.822, sy_, z), (0.01, 0.31, 0.017), IRON)
room.box((2.82, sy_ + 0.25, 0.5), (0.03, 0.03, 0.1), GOLD, ch=0.008)
room.tube([(3.33, sy_ + 0.24, 0.84), (3.33, sy_ + 0.24, 3.05)], 0.075, IRON, seg=12)
for z in (1.35, 2.3):
    room.tube([(3.33, sy_ + 0.24, z - 0.03), (3.33, sy_ + 0.24, z + 0.03)], 0.088, '#45424c', seg=12)
kt = B()
kx_, ky_ = 3.03, sy_ - 0.12
kt.lathe([(0, 0), (0.11, 0), (0.15, 0.06), (0.14, 0.14), (0.085, 0.19), (0, 0.195)], '#b8333a', seg=20, M=T(kx_, ky_, 0.84))
kt.ell((kx_, ky_, 1.05), (0.028, 0.028, 0.024), IRON, seg=10, rings=6)
kt.tube([(kx_ - 0.12, ky_, 0.92), (kx_ - 0.19, ky_, 0.96), (kx_ - 0.23, ky_, 1.04)], [0.032, 0.022, 0.017], '#b8333a', seg=8)
kt.tube([(kx_, ky_ - 0.11, 0.97), (kx_, ky_ - 0.08, 1.12), (kx_, ky_, 1.15), (kx_, ky_ + 0.08, 1.12), (kx_, ky_ + 0.11, 0.97)], 0.014, IRON, seg=6)
for k in range(9):
    a = 2.2 + k * 0.5
    kt.ell((kx_ + math.cos(a) * 0.147, ky_ + math.sin(a) * 0.147, 0.935 + (k % 2) * 0.025), (0.017, 0.017, 0.017), CREAM, seg=6, rings=4)
kt.obj('kettle', pivot=(kx_, ky_, 0.84))
empty('kettleAnchor', (kx_ - 0.25, ky_, 1.07))
# Dinge auf der Arbeitsplatte
room.cyl((3.18, -1.72, 1.0), 0.085, 0.2, '#6b3a24', seg=14); room.cyl((3.18, -1.72, 1.11), 0.092, 0.03, GOLD, seg=14)
room.box((3.09, -1.72, 1.0), (0.012, 0.09, 0.08), CREAM)
room.cyl((3.2, -2.35, 0.99), 0.075, 0.17, '#cfe3ea', seg=14); room.cyl((3.2, -2.35, 1.09), 0.08, 0.03, RED, seg=14)
for k in range(6):
    room.ell((3.2 + math.cos(k) * 0.03, -2.35 + math.sin(k) * 0.03, 0.95 + k * 0.017), (0.036, 0.036, 0.022), SNOW if k % 2 else '#f0b8c0', seg=7, rings=4)
room.box((3.1, -2.05, 0.93), (0.32, 0.24, 0.035), WOOD_L, ch=0.012)
room.ell((3.1, -2.05, 0.985), (0.12, 0.075, 0.055), '#b9742f', seg=14, rings=8)
# Wandregale mit Bechern und Dosen
for z in (1.55, 1.95):
    room.box((3.3, -1.95, z), (0.3, 1.1, 0.045), WOOD_D, ch=0.012)
    for sy in (-2.4, -1.5):
        room.box((3.38, sy, z - 0.1), (0.14, 0.035, 0.17), WOOD_D, ch=0.01)
for i, col in enumerate(['#e8ecf4', RED, GREEN, '#3a5f9c', CREAM]):
    y = -2.42 + i * 0.23
    room.cyl((3.27, y, 1.63), 0.055, 0.11, col, seg=12)
    room.tube([(3.215, y, 1.595), (3.19, y, 1.63), (3.215, y, 1.665)], 0.01, col, seg=5)
for i, (col, hh) in enumerate(((GOLD, 0.2), (RED_D, 0.15), ('#3d7a5e', 0.24), ('#e8d9b8', 0.17))):
    y = -2.35 + i * 0.27
    room.cyl((3.3, y, 1.975 + hh / 2), 0.085, hh, col, seg=14); room.cyl((3.3, y, 1.985 + hh), 0.09, 0.025, WOOD_D, seg=14)

# ---------- Fensterplatz links mit Nachtblick ----------
view = B()


def night(cx, cz, w, h, M, moon=True, seed=3):
    """Nachtblick in lokalen Koordinaten (x quer, z hoch, +y zum Raum): Himmel mit Verlauf, Berge, verschneite Hügel, Tannen, Mond, Sterne."""
    rnd = random.Random(seed)
    def sky(z):
        t = (z + h / 2) / h
        return lerp3(C('#5a6fae'), C('#131c44'), min(1, max(0, t)))
    nz = 6
    for j in range(nz):
        za, zb = -h / 2 + h * j / nz, -h / 2 + h * (j + 1) / nz
        view.add([(-w / 2, 0, za), (-w / 2, 0, zb), (w / 2, 0, zb), (w / 2, 0, za)], [(0, 1, 2, 3)], lambda p, za=za, zb=zb: sky(zb) if False else sky((za + zb) / 2), 'nightview', M=M, noise=0)
    def layer(y, base, amp, col, n=14, ph=0.0):
        pts = [(-w / 2 + w * i / n, -h / 2 + base + amp * abs(math.sin(i * 0.9 + ph)) + rnd.uniform(-0.015, 0.015)) for i in range(n + 1)]
        for (a, za), (b, zb) in zip(pts, pts[1:]):
            view.add([(a, y, -h / 2), (a, y, za), (b, y, zb), (b, y, -h / 2)], [(0, 1, 2, 3)], col, 'nightview', M=M, noise=0)
    layer(0.002, h * 0.34, h * 0.22, '#384a7e', 12, 1.0)
    layer(0.004, h * 0.22, h * 0.07, '#8ea6d6', 10, 2.3)
    layer(0.008, h * 0.08, h * 0.06, '#c3d3f2', 8, 0.4)
    for k in range(int(w * 6)):
        x = -w / 2 + 0.07 + (w - 0.14) * (k + rnd.uniform(0.1, 0.9)) / int(w * 6); s = rnd.uniform(0.12, 0.22)
        z = -h / 2 + h * rnd.uniform(0.12, 0.22)
        for i in range(3):
            zz = z + i * s * 0.34; ww = s * (0.34 - i * 0.07)
            view.add([(x - ww, 0.012 + i * 0.001, zz), (x, 0.012 + i * 0.001, zz + s * 0.55), (x + ww, 0.012 + i * 0.001, zz)], [(0, 1, 2)], '#1d2f55', 'nightview', M=M, noise=0)
    if moon:
        pts = [(w * 0.22 + math.cos(i / 20 * 6.283) * h * 0.1, 0.003, h * 0.26 + math.sin(i / 20 * 6.283) * h * 0.1) for i in range(20)]
        view.add(pts, [list(range(19, -1, -1))], '#f4efd0', 'nightview', M=M, noise=0)
    for k in range(16):
        x, z, s = rnd.uniform(-w / 2 + 0.03, w / 2 - 0.03), rnd.uniform(h * 0.08, h / 2 - 0.03), rnd.uniform(0.005, 0.01)
        view.add([(x - s, 0.003, z), (x, 0.003, z + s), (x + s, 0.003, z), (x, 0.003, z - s)], [(0, 1, 2, 3)], '#ffffff', 'nightview', M=M, noise=0)


def window(M, w, h, curtain=True, seed=3):
    """Fenster in lokalen Koordinaten: Wandfläche bei y = 0, +y zeigt in den Raum."""
    night(0, 0, w, h, M @ T(0, -0.02, 0), seed=seed)
    for s in (-1, 1):
        room.box((s * (w / 2 + 0.04), 0.07, 0), (0.1, 0.2, h + 0.18), CREAM, ch=0.015, M=M)
        room.box((0, 0.07, s * (h / 2 + 0.04)), (w + 0.18, 0.2, 0.1), CREAM, ch=0.015, M=M)
    room.box((0, 0.025, 0), (0.04, 0.035, h), CREAM, M=M)
    room.box((0, 0.025, 0.04), (w, 0.035, 0.04), CREAM, M=M)
    room.box((0, 0.17, -h / 2 - 0.08), (w + 0.32, 0.26, 0.065), WOOD_L, ch=0.015, M=M)
    for s in (-1, 1):   # Schnee in den Ecken der Scheibe
        for k in range(3):
            room.ell((s * (w / 2 - 0.05 - k * 0.07), 0.0, -h / 2 + 0.03 - k * 0.006), (0.075, 0.015, 0.05 - k * 0.012), SNOW, seg=8, rings=4, M=M)
    if curtain:
        room.tube([(-w / 2 - 0.34, 0.2, h / 2 + 0.19), (w / 2 + 0.34, 0.2, h / 2 + 0.19)], 0.018, GOLD, seg=6, M=M)
        for s in (-1, 1):
            room.ell((s * (w / 2 + 0.35), 0.2, h / 2 + 0.19), (0.035, 0.035, 0.035), GOLD, seg=8, rings=5, M=M)
            for k in range(4):
                xt = s * (w / 2 + 0.07 + k * 0.065); xm = s * (w / 2 + 0.2 + (k - 1.5) * 0.028)
                room.tube([(xt, 0.2, h / 2 + 0.19), (xm, 0.19 + (k % 2) * 0.03, -h * 0.12), (xt, 0.18 + (k % 2) * 0.025, -h / 2 - 0.22)], [0.042, 0.034, 0.05], RED if k % 2 else RED_D, seg=8, M=M)
            room.tube([(s * (w / 2 + 0.1), 0.22, -h * 0.12), (s * (w / 2 + 0.2), 0.25, -h * 0.14), (s * (w / 2 + 0.31), 0.22, -h * 0.12)], 0.02, GOLD, seg=6, M=M)


WIN = T(-X, 0.3, 1.57) @ R(-90, 'Z')
window(WIN, 1.24, 0.95, True, 5)
window(T(-1.85, -Y, 1.57) @ Matrix.Identity(4), 0.82, 0.75, True, 11)
view.obj('view')
empty('windowAnchor', (-X + 0.06, 0.3, 1.57))
candle(-X + 0.2, -0.12, 1.0, 0.12, 0.028, RED)
room.cyl((-X + 0.2, 0.72, 1.06), 0.055, 0.09, '#a8503a', seg=10, r2=0.07)
for k in range(3):
    room.cyl((-X + 0.2, 0.72, 1.15 + k * 0.065), 0.085 - k * 0.022, 0.1, '#1f5c3c', seg=9, r2=0.004)
# Sitzbank darunter
room.box((-X + 0.25, 0.3, 0.21), (0.44, 1.5, 0.4), '#7d5836', ch=0.025)
room.box((-X + 0.26, 0.3, 0.47), (0.46, 1.48, 0.12), '#2f6e52', ch=0.05, smooth=True)
for y, col in ((-0.22, CREAM), (0.82, RED)):
    room.box((-X + 0.16, y, 0.68), (0.13, 0.33, 0.31), col, ch=0.06, smooth=True, rot=R(-9, 'Y'))

# ---------- Bücherregal (links vorn) ----------
rx, ry0, ry1 = -X + 0.2, -2.78, -1.78
for y in (ry0, ry1):
    room.box((rx, y, 0.98), (0.34, 0.06, 1.96), WOOD_D, ch=0.012)
for z in (0.06, 0.52, 0.99, 1.46, 1.93):
    room.box((rx, (ry0 + ry1) / 2, z), (0.34, ry1 - ry0, 0.045), WOOD_D, ch=0.01)
for z in (0.085, 0.545, 1.015, 1.485):
    y = ry0 + 0.06
    while y < ry1 - 0.12:
        w = random.uniform(0.035, 0.07); h = random.uniform(0.24, 0.37)
        lean = random.random() < 0.1
        room.box((rx + 0.02, y + w / 2 + (0.03 if lean else 0), z + h / 2), (0.24, w - 0.006, h), random.choice(['#a8303a', '#2f6e52', '#3a5f9c', '#c9a45e', '#6b3a64', '#e8d9b8']), ch=0.007, rot=R(-11, 'X') if lean else None)
        y += w + (0.08 if lean else 0)
        if random.random() < 0.07: y += 0.1
room.ell((rx, -2.5, 2.06), (0.1, 0.1, 0.1), '#d8303a', seg=14, rings=10); room.ell((rx, -2.05, 2.03), (0.085, 0.085, 0.07), '#e8ecf4', seg=12, rings=8)
candle(rx, -2.27, 1.955, 0.16)

# ---------- Grammophon auf Tischchen ----------
gx, gy = -3.1, -1.15
room.cyl((gx, gy, 0.66), 0.32, 0.05, WOOD, seg=22)
room.cyl((gx, gy, 0.34), 0.045, 0.62, WOOD_D, seg=10)
for k in range(3):
    a = k * 2.094 + 0.4
    room.tube([(gx, gy, 0.14), (gx + math.cos(a) * 0.24, gy + math.sin(a) * 0.24, 0.02)], 0.028, WOOD_D, seg=7)
room.box((gx, gy, 0.76), (0.36, 0.38, 0.15), '#6b3a24', ch=0.025)
room.box((gx, gy, 0.76), (0.375, 0.395, 0.025), GOLD, ch=0.006)
rec = B()
rec.cyl((gx, gy, 0.845), 0.155, 0.012, '#18161c', seg=28)
rec.cyl((gx, gy, 0.853), 0.055, 0.006, RED, seg=18)
rec.box((gx + 0.03, gy, 0.857), (0.018, 0.018, 0.004), CREAM)
rec.obj('record', pivot=(gx, gy, 0.845))
neck = [(gx - 0.13, gy + 0.12, 0.83), (gx - 0.15, gy + 0.14, 1.04), (gx - 0.06, gy + 0.08, 1.15), (gx + 0.03, gy + 0.01, 1.19)]
room.tube(neck, [0.022, 0.026, 0.036, 0.048], GOLD, seg=9)
HM = T(gx + 0.03, gy + 0.01, 1.19) @ R(-38, 'Z') @ R(72, 'Y')
room.lathe([(0.048, 0), (0.065, 0.09), (0.11, 0.17), (0.19, 0.23), (0.23, 0.245)], GOLD, seg=20, M=HM)
room.lathe([(0.226, 0.243), (0.18, 0.222), (0.1, 0.16), (0.055, 0.085), (0.03, 0.0)], '#9a7420', seg=20, M=HM)
room.tube([tuple(HM @ Vector((math.cos(i / 20 * 6.283) * 0.23, math.sin(i / 20 * 6.283) * 0.23, 0.245))) for i in range(20)], 0.011, '#f6d478', seg=5, cyclic=True)
empty('hornAnchor', tuple(HM @ Vector((0, 0, 0.3))))

# ---------- Eingang: Tür, Rahmen, Matte, Garderobe mit zwei Mänteln ----------
for sx in (-1, 1):
    room.box((DX + sx * (DW / 2 + 0.07), -Y + 0.07, DH / 2), (0.13, 0.2, DH + 0.02), WOOD_D, ch=0.025)
room.box((DX, -Y + 0.07, DH + 0.09), (DW + 0.4, 0.24, 0.17), WOOD_D, ch=0.03)
room.box((DX, -Y - 0.2, DH / 2), (DW + 0.1, 0.05, DH), '#101a38')
door = B(noise=0.03)
for i in range(5):
    door.box((DX - DW / 2 + (i + 0.5) * DW / 5, -Y + 0.01, DH / 2), (DW / 5 - 0.008, 0.07, DH - 0.02), ['#a5703f', '#98653a'][i % 2], ch=0.014)
for z in (0.4, 1.7):
    door.box((DX - 0.1, -Y + 0.052, z), (DW - 0.24, 0.016, 0.07), IRON, ch=0.006)
door.ell((DX + DW / 2 - 0.13, -Y + 0.08, 1.0), (0.045, 0.045, 0.045), GOLD, seg=10, rings=7)
for i in range(20):
    a = i / 20 * 6.283
    door.ell((DX + math.cos(a) * 0.17, -Y + 0.075, 1.52 + math.sin(a) * 0.17), (0.055, 0.035, 0.055), random.choice(['#2d7a4a', '#37895a', '#246640']), seg=7, rings=4)
for i in range(6):
    a = i / 6 * 6.283
    door.ell((DX + math.cos(a) * 0.17, -Y + 0.11, 1.52 + math.sin(a) * 0.17), (0.024, 0.024, 0.024), '#e0353a', seg=7, rings=4)
door.obj('exitDoor', pivot=(DX - DW / 2, -Y + 0.01, 0))
room.box((DX, -Y + 0.5, 0.012), (1.0, 0.55, 0.022), '#7a2e2e', ch=0.008)
room.box((DX, -Y + 0.5, 0.027), (0.82, 0.38, 0.01), '#b98d55', ch=0.004)
room.box((1.5, -Y + 0.07, 1.72), (1.1, 0.05, 0.13), WOOD_D, ch=0.015)
for x in (1.08, 1.5, 1.92):
    room.tube([(x, -Y + 0.09, 1.72), (x, -Y + 0.19, 1.72), (x, -Y + 0.2, 1.76)], 0.016, IRON, seg=5)
for x, col in ((1.08, RED), (1.92, GREEN)):
    room.lathe([(0.0, 1.76), (0.07, 1.72), (0.15, 1.6), (0.17, 1.3), (0.22, 0.82), (0.0, 0.82)][::-1], col, seg=16, M=T(x, -Y + 0.2, 0), scale=(1, 0.55))
    room.box((x, -Y + 0.32, 1.28), (0.025, 0.012, 0.72), CREAM)
    for z in (1.45, 1.25, 1.05):
        room.ell((x + 0.045, -Y + 0.315, z), (0.016, 0.012, 0.016), GOLD, seg=6, rings=4)
for i in range(6):
    room.box((1.5, -Y + 0.17 + 0.002 * (i % 2), 1.62 - i * 0.13), (0.17, 0.045, 0.128), '#d8303a' if i % 2 else CREAM, ch=0.012)
for x, col, s in ((1.05, '#5a3a28', 1.0), (1.22, '#5a3a28', 1.0), (1.8, '#8c2f38', 0.85), (1.96, '#8c2f38', 0.85)):
    room.cyl((x, -Y + 0.3, 0.12 * s), 0.065 * s, 0.22 * s, col, seg=10)
    room.ell((x, -Y + 0.39, 0.05 * s), (0.068 * s, 0.115 * s, 0.052 * s), col, seg=10, rings=6)
    room.cyl((x, -Y + 0.3, 0.235 * s), 0.075 * s, 0.045 * s, CREAM, seg=10)

# ---------- Bilder an den Wänden ----------


def frame(x, y, z, w, h):
    room.box((x, y, z), (w + 0.1, 0.05, h + 0.1), GOLD, ch=0.018)
    room.box((x, y - 0.022, z), (w, 0.02, h), '#27356a')
    room.box((x, y - 0.03, z - h * 0.32), (w, 0.012, h * 0.34), '#cdd9f2')


# links vom Kamin: zwei Schneemänner Arm in Arm
fx, fy, fz = -1.68, Y - 0.07, 1.82
frame(fx, fy, fz, 0.62, 0.46)
for s, col in ((-1, RED), (1, GREEN)):
    x = fx + s * 0.11
    room.ell((x, fy - 0.045, fz - 0.1), (0.095, 0.016, 0.085), SNOW, seg=14, rings=8)
    room.ell((x, fy - 0.05, fz + 0.025), (0.065, 0.016, 0.062), SNOW, seg=12, rings=8)
    room.box((x, fy - 0.062, fz - 0.03), (0.115, 0.012, 0.026), col)
    room.box((x, fy - 0.058, fz + 0.095), (0.09, 0.012, 0.022), col); room.box((x, fy - 0.058, fz + 0.125), (0.055, 0.012, 0.045), col)
    for k in (-1, 1):
        room.ell((x + k * 0.022, fy - 0.068, fz + 0.04), (0.007, 0.005, 0.007), IRON, seg=6, rings=4)
    room.ell((x - s * 0.012, fy - 0.072, fz + 0.015), (0.018, 0.008, 0.006), '#e8842a', seg=6, rings=4)
room.prism([(px * 0.27, pz * 0.27) for px, pz in heart], 0, 0.01, '#e0424c', M=T(fx, fy - 0.045, fz + 0.18) @ XZ)
# rechts vom Kamin: großes Herz
frame(1.62, Y - 0.07, 2.06, 0.4, 0.42)
room.prism([(px * 0.95, pz * 0.95) for px, pz in heart], 0, 0.014, '#e0424c', M=T(1.62, Y - 0.1, 2.08) @ XZ)

# ---------- Radleuchter mit Kerzen, Lichterkette an den Balken ----------
LX, LY, LZ = 0.0, 0.55, 2.55
room.tube([(LX + math.cos(i / 24 * 6.283) * 0.46, LY + math.sin(i / 24 * 6.283) * 0.46, LZ) for i in range(24)], 0.035, WOOD_D, seg=7, cyclic=True)
for k in range(3):
    a = k * 2.094 + 0.3
    room.tube([(LX + math.cos(a) * 0.46, LY + math.sin(a) * 0.46, LZ), (LX, LY, 2.9)], 0.008, IRON, seg=4)
room.tube([(LX, LY, 2.9), (LX, LY, H + 0.06)], 0.012, IRON, seg=5)
for k in range(6):
    a = k * 1.047
    candle(LX + math.cos(a) * 0.46, LY + math.sin(a) * 0.46, LZ + 0.03, 0.1, 0.026)
for i in range(30):
    a = i / 30 * 6.283
    room.ell((LX + math.cos(a) * 0.47, LY + math.sin(a) * 0.47, LZ - 0.035 + random.uniform(-0.01, 0.01)), (0.06, 0.06, 0.035), random.choice(['#2a6e48', '#37895a', '#1f5c3c']), seg=6, rings=4)
for y in (-1.55, 1.95):
    wire = [(-X + 0.15 + (2 * X - 0.3) * i / 56, y - 0.115, H - 0.17 - 0.09 * abs(math.sin(i * math.pi / 8))) for i in range(57)]
    room.tube(wire, 0.005, '#1f3b26', seg=3, caps=False)
    for i in range(2, 56, 3):
        x, yy, z = wire[i]
        candles.ell((x, yy - 0.008, z - 0.024), (0.018, 0.018, 0.027), (1, 1, 1), 'shine', seg=6, rings=4)
candles.obj('candles')

room.obj('room')
empty('spawn', (0, -2.0, 0)); empty('exitAnchor', (0, -2.6, 0))
report('blockstube')
export('blockstube')
if os.environ.get('PREVIEW'):
    sc = bpy.context.scene
    for name in ('room',):
        pass
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'VERTEX'; sc.display.shading.light = 'STUDIO'
    sc.display.shading.show_backface_culling = True
    sc.render.resolution_x, sc.render.resolution_y = 1100, 760
    cam_d = bpy.data.cameras.new('c'); cam_d.lens = 19
    co = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(co); sc.camera = co
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'screenshots'))
    for i, (c, t) in enumerate([((0.1, -2.65, 1.65), (0, 1.5, 1.0)), ((-2.2, -2.0, 1.75), (1.8, 1.0, 0.8)), ((2.1, -0.2, 1.7), (-2.5, -0.9, 0.9)), ((-0.6, 1.9, 1.7), (0.6, -2.4, 0.9))]):
        co.location = Vector(c); co.rotation_euler = (Vector(t) - Vector(c)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, f'blockstube-preview{i}.png'); bpy.ops.render.render(write_still=True)
