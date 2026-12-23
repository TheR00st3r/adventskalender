"""Die Stube im eigenen Blockhaus -> public/models/blockstube.glb. Raum 7 x 6 x 3 m (die Blockwände, Fensteröffnungen und die Tür liefert das Außenmodell blockhaus.py), Dielen, Balkendecke, Steinkamin mit
Strümpfen, Sofa davor, Tischchen, Flickenteppich, Katze im Korb, Christbaum, Bett mit Flickendecke, Küchenecke mit Herd und Kessel,
Fensterplatz, Bücherregal, Grammophon, Garderobe. Vorne (Eingang) -Y, Kamin an der Rückwand +Y, Ursprung Bodenmitte.
Bewegliche/leuchtende Knoten: 'exitDoor', 'cat', 'catHead', 'mugs', 'bretle_0'…'bretle_4', 'kettle', 'record', 'treeLights', 'candles', 'embers', 'view'.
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
mat('sky', '#ffffff', 1.0)
mat('ember', '#ff7a30', 0.6)

LOG = ['#b07a48', '#a36e3e', '#bd8753', '#996639']
WOOD, WOOD_D, WOOD_L, CREAM, SNOW, IRON = '#8a5a32', '#4e3019', '#b98a55', '#f0e2c2', '#f4f8ff', '#2e2c34'
STONE = ['#9a968f', '#87837e', '#aaa49a', '#7a7772', '#968b80']
RED, RED_D, GREEN, GOLD = '#a8303a', '#7e222b', '#2f6e52', '#e8b84a'
X, Y, H = 3.5, 3.0, 3.0
DX, DW, DH = 0.0, 1.0, 2.1

# Materialart im Alpha der Vertexfarbe: cabin.js malt danach die Oberfläche (0,85 Holz, 0,9 Stein, 0,55 Stoff, 0,1 Metall und 1,0 Helles kommen aus bakekit.grain_k)
RUG, GLAZE, LEAF, WICKER, FUR_K, STONE_K = 0.62, 0.45, 0.35, 0.27, 0.2, 0.9
KINDS = {**dict.fromkeys(('#215c3a', '#2a6e48', '#37895a', '#1f5c3c', '#2d7a4a', '#246640', '#143d28'), LEAF), **dict.fromkeys(('#e0353a', '#d8303a', '#b8333a'), GLAZE), **dict.fromkeys(('#8a6a3a', '#9a7842', '#6b4e28'), WICKER),
         **dict.fromkeys(('#5f5a55', '#1c1210', '#2a1c16'), STONE_K), **dict.fromkeys(('#a8733f', '#e0c090'), FUR_K), '#9a7420': 0.1, '#f6d478': 0.1, '#18161c': GLAZE, '#b9742f': 0.7}
B.soft = True   # man steht nah davor: Rundungen statt Fasen
room = B(noise=0.03); room.kinds = KINDS
YZ = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # Kissen (liegt in x/y, Dicke z) aufstellen: Oberseite nach +X
UPR = R(-90, 'X') @ R(180, 'Z')                                        # ebenso, Oberseite nach +Y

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
room.box((0, 0, -0.0125), (2 * X + 0.34, 2 * Y + 0.34, 0.015), '#7d5230')   # Randstreifen unter den Wandstämmen, damit zwischen Dielen und Wand nichts durchscheint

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
for sx in (-1, 1):
    for sy in (-1, 1):
        room.box((sx * (X - 0.02), sy * (Y - 0.02), H / 2), (0.2, 0.2, H), WOOD_D, ch=0.04)

# Fußleisten an allen vier Wänden (verdecken die Fuge zwischen Dielen und Stämmen)
for sx in (-1, 1):
    room.box((sx * (X - 0.09), 0, 0.07), (0.2, 2 * Y, 0.14), '#5a381e', ch=0.01)
    room.box((0, sx * (Y - 0.09), 0.07), (2 * X, 0.2, 0.14), '#5a381e', ch=0.01)

# ---------- Dachschräge statt flacher Decke (Dach: blockhaus.py; Raum bis zum First offen, die Galerie hinten liegt auf LOFT) ----------
LOFT = 2.65                      # Oberkante Galerieboden
ZRS = 5.685                      # First (Dachoberfläche) in Raumhöhe: ZR - FR (0,27: Sockel plus Dielen) aus blockhaus.py
SLP = 0.645                      # Dachneigung
ANG = math.degrees(math.atan(SLP))
SK_S0, SK_S1, SK_Y0, SK_Y1 = 1.5, 2.9, 1.05, 2.85   # Dachfenster (wie in blockhaus.py)
def roofz(x): return ZRS - 0.12 - SLP * abs(x)   # Unterkante der Dachhaut


for sg in (-1, 1):
    Mx = T(0, 0, ZRS) @ R(sg * ANG, 'Y')
    n_b = 16
    for i in range(n_b):   # Deckenbretter längs zum First
        w = 4.35 / n_b
        col = random.choice(['#c08a55', '#b98150', '#c9965f', '#ad7a4a'])
        for ya, yb in (((-3.1, SK_Y0), (SK_Y1, 3.1)) if sg > 0 and i in (5, 6, 7, 8, 9) else ((-3.1, 3.1),)):   # Dachfenster rechts über dem Bett ausgespart
            room.box((0, 0, 0), (w - 0.012, yb - ya, 0.04), col, M=Mx @ T(sg * (0.15 + (i + 0.5) * w), (ya + yb) / 2, -0.14))
    for yy in (-2.7, -1.8, -0.9, 0.0, 0.9, 2.95):   # Sparren (zwischen 0,9 und 2,95 liegt das Dachfenster)
        room.box((0, 0, 0), (4.5, 0.1, 0.1), '#8a5a32', ch=0.02, M=Mx @ T(sg * 2.3, yy, -0.2))
room.tube([(0, -3.05, ZRS - 0.3), (0, 3.05, ZRS - 0.3)], 0.08, '#8a5a32', seg=8)   # Firstpfette
Mr = T(0, 0, ZRS) @ R(ANG, 'Y')
for x0_, x1_, y0_, y1_ in ((SK_S0, SK_S0 + 0.04, SK_Y0, SK_Y1), (SK_S1 - 0.04, SK_S1, SK_Y0, SK_Y1), (SK_S0 + 0.04, SK_S1 - 0.04, SK_Y0, SK_Y0 + 0.04), (SK_S0 + 0.04, SK_S1 - 0.04, SK_Y1 - 0.04, SK_Y1)):   # Laibung und Sprossen
    room.box((0, 0, 0), (x1_ - x0_, y1_ - y0_, 0.11), '#d8b07a', M=Mr @ T((x0_ + x1_) / 2, (y0_ + y1_) / 2, -0.115))
for yy in (-2.7, -0.9, 0.9, 2.95):   # Kehlbalken
    room.box((0, yy, 4.45), (3.5, 0.12, 0.14), '#8a5a32', ch=0.03)
# Giebelseiten innen verbrettern (das runde Giebelfenster bleibt frei)
for sy in (-1, 1):
    room.box((0, sy * (Y + 0.02), 3.2), (2 * X, 0.16, 0.22), '#8a5a32', ch=0.02)   # Balken über der Fuge zwischen Blockwand und Brettern
    n_g = 26
    for i in range(n_g):
        xa, xb = -X + 2 * X * i / n_g, -X + 2 * X * (i + 1) / n_g
        col = random.choice(['#c9965f', '#bd8a55', '#d3a068'])
        k = 8 if xb > -0.45 and xa < 0.45 else 1
        for j in range(k):
            sa, sb = xa + (xb - xa) * j / k, xa + (xb - xa) * (j + 1) / k
            far = 0 if sa < 0 < sb else min(abs(sa), abs(sb)); h = math.sqrt(0.09 - far * far) if far < 0.3 and sy < 0 else None
            for z0, z1 in ([(3.2, None)] if h is None else [(3.2, 4.1 - h), (4.1 + h, None)]):
                ta, tb = (z1, z1) if z1 is not None else (roofz(sa) - 0.02, roofz(sb) - 0.02)
                if min(ta, tb) - z0 < 0.02: continue
                room.prism([(sa - 0.003, z0), (sb + 0.003, z0), (sb + 0.003, tb), (sa - 0.003, ta)], -sy * (Y + 0.06) - 0.02, -sy * (Y + 0.06) + 0.02, col, M=XZ)
    if sy < 0: room.tube([(-0.33 * math.cos(i / 24 * 6.283), sy * (Y + 0.04), 4.1 + 0.33 * math.sin(i / 24 * 6.283)) for i in range(24)], 0.05, CREAM, seg=6, cyclic=True)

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
            room.box((x + w / 2, y + depth / 2 - random.uniform(0, 0.025), z0 + (r + 0.5) * h), (w - 0.012, depth, h - 0.012), random.choice(STONE), ch=0.05, rough=0.011, keep=lambda p: p[1] < 0.02)
            x += w


FY = 2.42          # Vorderkante Kamin
for sx in (-1, 1):
    room.box((sx * 0.85, (FY + 0.06 + Y) / 2, 0.68), (0.4, Y - FY - 0.06, 1.36), '#5f5a55')
    stonework(sx * 0.85 - 0.22, sx * 0.85 + 0.22, 0.14, 1.34, FY, 0.14)
room.box((0, (FY + 0.06 + Y) / 2, 1.2), (1.3, Y - FY - 0.06, 0.32), '#5f5a55')
for i in range(7):   # flacher Bogen aus Keilsteinen
    x = -0.57 + i * 0.19
    zz = 1.1 + 0.07 * (1 - (x / 0.6) ** 2)
    room.box((x, FY + 0.06, (zz + 1.34) / 2), (0.182, 0.14, 1.345 - zz), random.choice(STONE), ch=0.045, rough=0.009)
room.box((0, Y - 0.03, 0.62), (1.32, 0.08, 1.05), '#1c1210')                       # verrußte Rückwand
for sx in (-1, 1):
    room.box((sx * 0.64, (FY + 0.12 + Y) / 2, 0.62), (0.05, Y - FY - 0.12, 1.0), '#2a1c16')
room.box((0, FY - 0.08, 0.06), (2.4, 0.66, 0.13), '#8a847c', ch=0.04, rough=0.012)              # Herdplatte
room.box((0, (FY + Y) / 2, 0.135), (1.3, Y - FY, 0.03), '#2a1c16')
# Rost, Scheite
for x in (-0.38, -0.13, 0.13, 0.38):
    room.box((x, FY + 0.28, 0.19), (0.03, 0.4, 0.025), IRON)
for (p, q, r) in [((-0.42, FY + 0.2, 0.25), (0.42, FY + 0.34, 0.27), 0.07), ((-0.4, FY + 0.38, 0.26), (0.4, FY + 0.2, 0.34), 0.065), ((-0.3, FY + 0.28, 0.37), (0.34, FY + 0.34, 0.39), 0.055)]:
    room.tube([p, q], r, '#4a2e1a', seg=14)
emb = B()
for i in range(30):
    emb.ell((random.uniform(-0.45, 0.45), FY + random.uniform(0.14, 0.44), 0.185 + random.uniform(0, 0.03)), (random.uniform(0.03, 0.07), 0.035, 0.02), (1, 1, 1), 'ember', seg=6, rings=4)
emb.obj('embers')
empty('fireAnchor', (0, FY + 0.27, 0.27))
# Rauchfang und Sims
room.box((0, Y - 0.17, 2.22), (1.5, 0.34, 1.6), '#5f5a55')
stonework(-0.76, 0.76, 1.48, 3.0, Y - 0.42, 0.12)
room.box((0, Y - 0.17, 4.05), (1.5, 0.34, 2.1), '#5f5a55')   # Schacht durch die Galerie bis unters Dach
stonework(-0.76, 0.76, 3.0, 5.0, Y - 0.42, 0.12)
room.box((0, FY + 0.18, 1.42), (2.4, 0.58, 0.12), '#6b4224', ch=0.035)
for sx in (-1, 1):
    room.box((sx * 0.98, FY - 0.02, 1.27), (0.1, 0.16, 0.2), WOOD_D, ch=0.03)
MY = FY - 0.06
# Tannengirlande auf dem Sims
gar = [(-1.18 + 2.36 * i / 40, MY - 0.03, 1.44 - 0.09 * abs(math.sin(i * math.pi / 10))) for i in range(41)]
room.tube(gar, 0.024, '#215c3a', seg=6)
for i in range(0, 41):
    x, y, z = gar[i]
    for d in ((1, -0.6, 0.5), (-1, -0.6, -0.5), (0.3, -1, -0.6)): room.needles((x, y - 0.01, z), d, 0.075, 16)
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
    for o in (1.0, 0.2, -0.7): room.needles((math.cos(a) * 0.2, Y - 0.46, 2.2 + math.sin(a) * 0.2), (o * math.cos(a) - math.sin(a), -0.6, o * math.sin(a) + math.cos(a)), 0.075, 15)
room.tube([(math.cos(i / 24 * 6.283) * 0.2, Y - 0.46, 2.2 + math.sin(i / 24 * 6.283) * 0.2) for i in range(24)], 0.03, '#215c3a', seg=6, cyclic=True)
for i in range(9):
    a = i / 9 * 6.283 + 0.2
    room.ell((math.cos(a) * 0.2, Y - 0.52, 2.2 + math.sin(a) * 0.2), (0.026, 0.026, 0.026), '#e0353a' if i % 3 else GOLD, seg=8, rings=5)
for s in (-1, 1):
    room.tube([(0, Y - 0.54, 2.0), (s * 0.12, Y - 0.53, 2.06), (s * 0.11, Y - 0.53, 1.94), (0, Y - 0.54, 2.0), (s * 0.08, Y - 0.53, 1.82)], 0.026, '#d8303a', seg=5)
def along(way, M, fn):
    """Farbe je Ring einer Röhre: fn(Nummer des nächsten Punkts der Mittellinie); so laufen Streifen gerade ringsum."""
    mid = [M @ Vector(p[:3]) for p in way]
    return lambda p: fn(min(range(len(mid)), key=lambda i: (mid[i] - p).length_squared), p)


# zwei Strümpfe: gestrickter Schlauch mit Ferse und Spitze in Creme, dicker Umschlag
for x, col, s in ((-0.86, RED, 1), (0.86, GREEN, -1)):
    y = FY - 0.15; M = T(x, y, 0) @ Matrix.Diagonal((1, 0.62, 1, 1)); base, tip = C(col), C(CREAM)
    way = curve([(0, 0, 1.28, 0.08), (0, 0, 1.15, 0.077), (0, 0, 1.03, 0.078), (-s * 0.022, 0, 0.955, 0.083), (-s * 0.085, 0, 0.915, 0.076), (-s * 0.155, 0, 0.905, 0.066), (-s * 0.205, 0, 0.907, 0.046), (-s * 0.226, 0, 0.91, 0.012)], 10)
    room.kind = 0.55
    room.tube([p[:3] for p in way], [p[3] for p in way], along(way, M, lambda i, p: tip if -way[i][0] * s > 0.15 or ((p.x - x) * s > 0.028 and p.z < 0.975) or 1.085 < way[i][2] < 1.112 or 1.14 < way[i][2] < 1.158 else base), seg=14, M=M)
    room.kind = None
    room.lathe([(0.07, 1.225), (0.098, 1.23), (0.108, 1.25), (0.108, 1.285), (0.098, 1.305), (0.07, 1.31), (0.05, 1.29)], SNOW, seg=16, M=M)
    room.tube([(x + 0.07, y, 1.3), (x + 0.075, y + 0.02, 1.345), (x + 0.07, FY - 0.1, 1.37)], 0.006, GOLD, seg=4)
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
room.kind = RUG
for r, z, col in ((1.62, 0.004, '#7e2a30'), (1.45, 0.006, '#d9c39a'), (1.3, 0.008, '#2f5c4a'), (1.05, 0.01, '#a8403a'), (0.82, 0.012, '#e2d2ac'), (0.6, 0.014, '#8e3036'), (0.34, 0.016, '#c9a45e')):
    room.cyl((0, 0.55, z / 2), r, z, col, seg=48, smooth=False)
room.kind = None

# ---------- Sofa (Blick zum Kamin) ----------
SY = -0.38
for sx in (-1, 1):
    for sy in (-1, 1):
        room.cyl((sx * 1.12, SY + sy * 0.36, 0.07), 0.045, 0.14, WOOD_D, seg=8)
room.box((0, SY, 0.25), (2.42, 0.9, 0.22), RED_D, ch=0.07)
for sx in (-1, 1):
    room.box((sx * 0.52, SY + 0.05, 0.43), (1.03, 0.78, 0.18), RED, ch=0.08, puff=0.028)
    room.box((sx * 0.52, SY - 0.25, 0.75), (1.02, 0.25, 0.5), RED, ch=0.115, puff=0.045, rot=R(8, 'X'))
    room.box((sx * 1.18, SY, 0.44), (0.27, 0.92, 0.46), RED_D, ch=0.09)
    room.lathe([(0, -0.47), (0.09, -0.47), (0.125, -0.455), (0.147, -0.425), (0.152, -0.38), (0.148, 0), (0.152, 0.38), (0.147, 0.425), (0.125, 0.455), (0.09, 0.47), (0, 0.47)], RED, seg=20, M=T(sx * 1.19, SY, 0.69) @ R(90, 'X'))
    for sy in (-1, 1): room.ell((sx * 1.19, SY + sy * 0.472, 0.69), (0.022, 0.01, 0.022), GOLD, seg=10, rings=6)   # Zierknopf auf der Rolle
room.box((0, SY - 0.38, 0.6), (2.2, 0.17, 0.72), RED_D, ch=0.08)
heart = [(0.16 * math.sin(t) ** 3, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) * 0.01) for t in (2 * math.pi * i / 36 for i in range(36))]
for x, tilt, col, hcol in ((-0.84, 13, CREAM, RED), (0.82, -11, '#3d7a5e', CREAM)):
    room.kind = 0.55
    room.pillow((0.44, 0.42, 0.19), col, T(x, SY - 0.03, 0.7) @ R(tilt, 'Y') @ R(14, 'X') @ UPR, [(px * 0.72, pz * 0.72) for px, pz in heart], hcol)
    room.kind = None


# karierte Wolldecke, über die rechte Armrolle geworfen: eine Stoffbahn von der Sitzfläche über die Rolle, außen mit Falten und Fransen
def plaid(p):
    w = math.atan2(p.z - 0.69, p.x - 1.19); w += 6.2832 if w < -1.6 else 0
    u, v = (0.69 - p.z if p.x > 1.3 and p.z < 0.69 else -w * 0.16) + 9.0, p.y + 9.0
    return C(CREAM) if u % 0.17 < 0.026 or v % 0.17 < 0.026 else C(RED) if 0.08 < u % 0.17 < 0.105 or 0.08 < v % 0.17 < 0.105 else C('#2f6e52')


def throw(r):
    rows = [[(1.19 + math.cos(a) * r, y, 0.69 + math.sin(a) * r) for y in ys] for a in (math.radians(205 - 205 * i / 26) for i in range(27))]
    return rows + [[(1.19 + r + 0.05 * t * t + 0.017 * t * math.sin(y * 34 + 1), y + 0.02 * t * math.sin(y * 9), 0.69 - 0.34 * t) for y in ys] for t in ((i + 1) / 22 for i in range(22))]


ys = [SY + 0.36 - 0.64 * i / 48 for i in range(49)]; room.kind = 0.55
room.loft(throw(0.166), plaid, closed=False, noise=0); room.loft([r[::-1] for r in throw(0.158)], plaid, closed=False, noise=0)
for x, y, z in throw(0.162)[-1][::2]: room.tube([(x, y, z + 0.005), (x + random.uniform(-0.004, 0.006), y + random.uniform(-0.006, 0.006), z - 0.05)], 0.0035, CREAM, seg=4)
room.kind = None
empty('sofaAnchor', (0, SY - 0.02, 1.2))

# ---------- Tischchen mit Keksteller; Becher für zwei ----------
TY = 0.82
room.box((0, TY, 0.39), (1.02, 0.54, 0.07), '#8a5a32', ch=0.025)
room.box((0, TY, 0.17), (0.84, 0.4, 0.035), WOOD_D, ch=0.012)
for sx in (-1, 1):
    for sy in (-1, 1):
        room.cyl((sx * 0.43, TY + sy * 0.2, 0.19), 0.035, 0.36, WOOD_D, seg=8, r2=0.045)
room.box((0, TY, 0.427), (0.34, 0.5, 0.006), CREAM)
PX, PY_, PZ = 0.31, TY + 0.02, 0.43   # Keksteller: flacher Teller mit Rand, die Bretle liegen einzeln darauf (cabin.js isst sie von oben weg)
room.kind = GLAZE
room.lathe([(0, 0), (0.09, 0), (0.158, 0.018), (0.154, 0.023), (0.092, 0.008), (0, 0.008)], '#3f6f8f', seg=24, M=T(PX, PY_, PZ))
room.kind = None


def bretle(i, poly, at, icing, turn, top=None):
    b = B()
    ring = lambda d, z: ([(p[0], p[1]) for p in (inset(ccw(poly), d) if d else ccw(poly))], z)
    M = T(PX + at[0], PY_ + at[1], PZ + at[2]) @ R(turn, 'Z') @ R(at[3], 'X')
    b.slabs([ring(0.002, 0), ring(0, 0.004), ring(0, 0.009), ring(0.003, 0.012)], '#c8873c' if i % 2 else '#d9a055', M=M)
    b.slabs([ring(0.0055, 0.0115), ring(0.0065, 0.0145), ring(0.009, 0.0155)], icing, M=M)
    for x, y, c in top or ():
        b.ell((x, y, 0.016), (0.0042, 0.0042, 0.003), c, seg=6, rings=4, M=M)
    b.obj(f'bretle_{i}', pivot=(PX + at[0], PY_ + at[1], PZ + at[2] + 0.008))


ringp = lambda r, n, k=1.0: [(math.cos(a * 6.2832 / n) * r * (1 if a % 2 == 0 else k), math.sin(a * 6.2832 / n) * r * (1 if a % 2 == 0 else k)) for a in range(n)]
hs = list(heart)
for _ in range(2):   # Kerbe und Spitze runden, sonst überschneidet sich der Guss beim Einziehen
    hs = [tuple((hs[i - 1][k] + 2 * hs[i][k] + hs[(i + 1) % len(hs)][k]) / 4 for k in (0, 1)) for i in range(len(hs))]
hx_ = [p[0] for p in hs]; hy_ = [p[1] for p in hs]; hk = 0.088 / (max(hx_) - min(hx_))
heartp = [((x - (max(hx_) + min(hx_)) / 2) * hk, (y - (max(hy_) + min(hy_)) / 2) * hk) for x, y in hs]
treep = [(0.008, -0.05), (0.008, -0.034), (0.042, -0.034), (0.02, -0.004), (0.031, -0.004), (0.0, 0.052), (-0.031, -0.004), (-0.02, -0.004), (-0.042, -0.034), (-0.008, -0.034), (-0.008, -0.05)]
bretle(0, treep, (0.062, 0.05, 0.009, 0), '#3aa35a', -35, [(0, 0.03, SNOW), (0.012, -0.008, '#ffd24a'), (-0.013, -0.02, '#e0444c')])
bretle(1, ringp(0.043, 24), (-0.066, 0.044, 0.009, 0), '#5a2e18', 10, [(x * 0.02, y * 0.02, CREAM) for x, y in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))])
bretle(2, heartp, (0.055, -0.058, 0.009, 0), '#c4262e', 25, [(0, 0.004, SNOW)])
bretle(3, ringp(0.043, 24), (-0.055, -0.056, 0.009, 0), '#ddd6c8', 0, [(math.cos(a * 1.047) * 0.022, math.sin(a * 1.047) * 0.022, ('#e0444c', '#3aa35a', '#ffd24a')[a % 3]) for a in range(6)])
bretle(4, ringp(0.054, 10, 0.55), (0.0, 0.0, 0.027, 4), '#ddd6c8', 18)
candle(-0.34, TY + 0.06, 0.42, 0.14, 0.045, '#c4262e')
room.cyl((-0.34, TY + 0.06, 0.43), 0.08, 0.018, GOLD, seg=14)
mg = B(); mg.kind = GLAZE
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
FUR, FUR_L = '#1d1b1f', '#292529'   # schwarze Katze
cat = B(); cat.kind = FUR_K
cat.ell((KX + 0.02, KY + 0.03, 0.24), (0.24, 0.18, 0.13), FUR, seg=18, rings=12, noise=0)
cat.ell((KX + 0.11, KY + 0.02, 0.23), (0.15, 0.17, 0.125), FUR, seg=16, rings=10, noise=0)
tail = [(KX + 0.22, KY + 0.06, 0.2), (KX + 0.24, KY - 0.08, 0.18), (KX + 0.12, KY - 0.19, 0.17), (KX - 0.04, KY - 0.21, 0.17), (KX - 0.15, KY - 0.17, 0.18)]
cat.tube(tail, [0.055, 0.052, 0.046, 0.04, 0.032], FUR, seg=9)
cat.ell((tail[-1][0] - 0.02, tail[-1][1] + 0.01, 0.182), (0.042, 0.036, 0.034), FUR_L, seg=10, rings=6)
for dy in (-0.05, 0.05):
    cat.ell((KX - 0.17, KY - 0.04 + dy, 0.17), (0.075, 0.038, 0.032), FUR_L, seg=10, rings=6)
cat.obj('cat', pivot=(KX, KY, 0.12))
hd = B(); hd.kind = FUR_K
hx, hy, hz = KX - 0.19, KY - 0.03, 0.27
hd.ell((hx, hy, hz), (0.112, 0.12, 0.1), FUR, seg=20, rings=14, noise=0)
hd.ell((hx - 0.082, hy - 0.025, hz - 0.03), (0.042, 0.037, 0.03), FUR_L, seg=10, rings=7)
hd.ell((hx - 0.082, hy + 0.025, hz - 0.03), (0.042, 0.037, 0.03), FUR_L, seg=10, rings=7)
hd.ell((hx - 0.122, hy, hz - 0.012), (0.012, 0.017, 0.01), '#0c0b0d', seg=8, rings=5)
for s in (-1, 1):
    hd.tube([(hx - 0.1 + abs(k - 2) * 0.004, hy + s * (0.028 + k * 0.013), hz + 0.025 - (2 - abs(k - 2)) * 0.007) for k in range(5)], 0.0035, '#5a4a3c', seg=4)   # geschlossene Augen
    ear = Vector((hx + 0.01, hy + s * 0.07, hz + 0.075))
    hd.lathe([(0.05, -0.01), (0.043, 0.02), (0.026, 0.06), (0.01, 0.088), (0, 0.093)], FUR, seg=9, M=T(*ear) @ R(-s * 20, 'X'))
    hd.lathe([(0.03, 0), (0.018, 0.04), (0, 0.066)], '#4a3733', seg=7, M=T(ear.x - 0.022, ear.y, ear.z + 0.008) @ R(-s * 20, 'X'))
    for k in (-1, 0, 1):
        hd.tube([(hx - 0.105, hy + s * 0.045, hz - 0.028 + k * 0.007), (hx - 0.12, hy + s * 0.125, hz - 0.035 + k * 0.024)], 0.0016, SNOW, seg=3)
headO = hd.obj('catHead', pivot=(hx + 0.06, hy, hz - 0.05))
ey = B()   # offene, bernsteingelbe Augen: cabin.js zeigt sie nur beim Kraulen
for s in (-1, 1):
    ey.kind = GLAZE; ey.ell((hx - 0.093, hy + s * 0.052, hz + 0.025), (0.014, 0.021, 0.018), '#d8b445', seg=14, rings=9, rot=R(-s * 28, 'Z'), noise=0)
    ey.ell((hx - 0.104, hy + s * 0.054, hz + 0.025), (0.006, 0.0065, 0.0135), '#0a0a0c', seg=10, rings=7, rot=R(-s * 28, 'Z'), noise=0)
    ey.kind = 1.0; ey.ell((hx - 0.109, hy + s * 0.05, hz + 0.033), (0.003, 0.004, 0.004), SNOW, noise=0)
ey.obj('catEyes', pivot=(hx - 0.1, hy, hz + 0.025), parent=headO)
empty('catAnchor', (KX, KY, 0.45))

# ---------- Christbaum mit Geschenken ----------
BX, BY = -2.72, 2.22
TREE0 = len(room.v)
B.soft = False; room_main, room = room, B(noise=0.03); room.kinds = KINDS   # Baum samt Geschenken als eigenes Netz 'tree': die Hütte zeigt ihn erst, wenn der Nutzer einen Baum gefällt hat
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
def tree_to(p): p.x += 5.42; p.y -= 4.02   # rechte vordere Ecke, hoch unterm offenen Dach (wo vorher die Küche stand)
for p in lights.v: tree_to(p)
lights.obj('treeLights')
for (x, y, w, d, h, col, band, rz) in [(-2.2, 1.95, 0.34, 0.28, 0.2, '#3a6fd4', GOLD, 15), (-2.75, 1.52, 0.3, 0.3, 0.27, GOLD, RED, -20), (-2.34, 1.5, 0.22, 0.2, 0.14, RED, CREAM, 35), (-3.17, 1.62, 0.24, 0.24, 0.19, '#2f7d5a', CREAM, 8)]:
    M = T(x, y, 0) @ R(rz, 'Z')
    room.box((0, 0, h / 2), (w, d, h), col, ch=0.012, M=M)
    room.box((0, 0, h / 2), (w + 0.008, 0.045, h + 0.008), band, M=M)
    room.box((0, 0, h / 2), (0.045, d + 0.008, h + 0.008), band, M=M)
    for s in (-1, 1):
        room.tube([(0, 0, h + 0.008), (s * 0.075, 0, h + 0.07), (s * 0.085, 0, h + 0.02), (0, 0, h + 0.012)], 0.011, band, seg=5, M=M)
for p in room.v: tree_to(p)
room.obj('tree')
room = room_main; B.soft = True

# ---------- Bett mit Flickendecke (rechts hinten) ----------
BED0 = len(room.v)
x0, x1, y0, y1 = 2.14, 3.44, 0.88, 2.9
cx = (x0 + x1) / 2
for x in (x0 + 0.05, x1 - 0.05):
    room.cyl((x, y1, 0.5), 0.06, 1.0, WOOD_D, seg=10); room.ell((x, y1, 1.03), (0.08, 0.08, 0.08), WOOD, seg=10, rings=7)
    room.cyl((x, y0, 0.42), 0.06, 0.84, WOOD_D, seg=10); room.ell((x, y0, 0.87), (0.08, 0.08, 0.08), WOOD, seg=10, rings=7)
room.box((cx, y1, 0.78), (x1 - x0 - 0.12, 0.07, 0.42), WOOD, ch=0.025)
room.prism([(px * 0.85, pz * 0.85) for px, pz in heart], 0, 0.014, '#a8303a', M=T(cx, y0 + 0.05, 0.58) @ XZ)   # Herz im Fußteil
room.box((cx, y0, 0.56), (x1 - x0 - 0.12, 0.07, 0.4), WOOD, ch=0.025)
room.box((cx, (y0 + y1) / 2, 0.3), (x1 - x0 - 0.08, y1 - y0 - 0.04, 0.2), WOOD_D, ch=0.02)
room.box((cx, (y0 + y1) / 2, 0.47), (x1 - x0 - 0.14, y1 - y0 - 0.1, 0.18), CREAM, ch=0.06, smooth=True)
nx, ny = 6, 8
qx0, qx1, qy0, qy1 = x0 + 0.03, x1 - 0.03, y0 + 0.07, y1 - 0.56
PATCH = ['#a8303a', '#2f6e52', '#e8d9b8', '#3a5f9c', '#c9a45e', '#8e3036']
for i in range(nx):
    for j in range(ny):
        w, d = (qx1 - qx0) / nx, (qy1 - qy0) / ny
        room.box((qx0 + (i + 0.5) * w, qy0 + (j + 0.5) * d, 0.575 + 0.012 * math.sin(math.pi * (i + 0.5) / nx)), (w + 0.002, d + 0.002, 0.055), PATCH[(i * 3 + j * 5 + (i * j) % 3) % len(PATCH)], ch=0.024, puff=0.016, keep=lambda p: p[2] > -0.01)
for i in range(nx):
    w = (qx1 - qx0) / nx
    room.box((x0 + 0.015, y0 + 0.2 + i * 0.24, 0.45), (0.035, 0.235, 0.22), PATCH[(i * 2 + 1) % len(PATCH)], ch=0.016, puff=0.01)
room.box((cx, qy1 + 0.04, 0.605), (qx1 - qx0 + 0.02, 0.13, 0.055), SNOW, ch=0.025)
for sx in (-1, 1):
    room.pillow((0.6, 0.42, 0.22), SNOW if sx < 0 else '#f6efe0', T(cx + sx * 0.3, y1 - 0.26, 0.67) @ R(12, 'X'))
# Teddy auf dem Bett
tx, ty, tz = x0 + 0.3, y0 + 0.7, 0.74   # am Fußende neben dem Rand, nicht auf dem Kissen (dort liegt man)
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

for p in room.v[BED0:]:   # das Bett steht quer auf der Galerie: Kopf links, Fuß zum Dachfenster rechts
    dx, dy = p.x - 2.79, p.y - 1.89; p.x, p.y = 1.84 - dy, 2.05 + dx; p.z += LOFT

# ---------- Küchenecke (rechts vorn): Herd, Kessel, Arbeitsplatte, Regal ----------
KX0 = 2.88
KY = 3.2   # Küche wandert vom Eingang nach hinten rechts, an den Kamin
KITCHEN0 = len(room.v)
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
for p in emb2.v: p.y += KY
emb2.obj('stoveGlow')
for z in (0.36, 0.46, 0.56):
    room.box((2.822, sy_, z), (0.01, 0.31, 0.017), IRON)
room.box((2.82, sy_ + 0.25, 0.5), (0.03, 0.03, 0.1), GOLD, ch=0.008)
room.tube([(3.33, sy_ + 0.24, 0.84), (3.33, sy_ + 0.24, 3.45)], 0.075, IRON, seg=12)   # Ofenrohr durch die Galerie bis unters Dach
for z in (1.35, 2.3):
    room.tube([(3.33, sy_ + 0.24, z - 0.03), (3.33, sy_ + 0.24, z + 0.03)], 0.088, '#45424c', seg=12)
kt = B(); kt.kinds = KINDS
kx_, ky_ = 3.03, sy_ - 0.12
kt.lathe([(0, 0)] + curve([(0.11, 0), (0.15, 0.06), (0.14, 0.14), (0.085, 0.19), (0, 0.195)], 3), '#b8333a', seg=20, M=T(kx_, ky_, 0.84))
kt.ell((kx_, ky_, 1.05), (0.028, 0.028, 0.024), IRON, seg=10, rings=6)
kt.tube([(kx_ - 0.12, ky_, 0.92), (kx_ - 0.19, ky_, 0.96), (kx_ - 0.23, ky_, 1.04)], [0.032, 0.022, 0.017], '#b8333a', seg=8)
kt.tube([(kx_, ky_ - 0.11, 0.97), (kx_, ky_ - 0.08, 1.12), (kx_, ky_, 1.15), (kx_, ky_ + 0.08, 1.12), (kx_, ky_ + 0.11, 0.97)], 0.014, IRON, seg=6)
for k in range(9):
    a = 2.2 + k * 0.5
    kt.ell((kx_ + math.cos(a) * 0.141, ky_ + math.sin(a) * 0.141, 0.935 + (k % 2) * 0.025), (0.017, 0.017, 0.017), CREAM, seg=6, rings=4)
for p in kt.v: p.y += KY
kt.obj('kettle', pivot=(kx_, ky_ + KY, 0.84))
empty('kettleAnchor', (kx_ - 0.25, ky_ + KY, 1.07))
# Dinge auf der Arbeitsplatte
room.kinds = {**KINDS, **dict.fromkeys((RED, RED_D, GREEN, CREAM, '#e8ecf4', '#3a5f9c', '#3d7a5e', '#e8d9b8', '#cfe3ea'), GLAZE)}   # Becher und Dosen sind glasiert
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
    room.lathe([(0, 0), (0.044, 0), (0.052, 0.01), (0.056, 0.055), (0.054, 0.108), (0.051, 0.112), (0.047, 0.108), (0.047, 0.02), (0, 0.016)], col, seg=16, M=T(3.27, y, 1.574))
    room.tube([(3.218, y + 0.012, 1.595), (3.186, y + 0.014, 1.602), (3.178, y + 0.014, 1.632), (3.19, y + 0.013, 1.66), (3.22, y + 0.012, 1.664)], 0.0085, col, seg=6)
for i, (col, hh) in enumerate(((GOLD, 0.2), (RED_D, 0.15), ('#3d7a5e', 0.24), ('#e8d9b8', 0.17))):
    y = -2.35 + i * 0.27
    room.cyl((3.3, y, 1.975 + hh / 2), 0.085, hh, col, seg=14); room.cyl((3.3, y, 1.985 + hh), 0.09, 0.025, WOOD_D, seg=14)

for p in room.v[KITCHEN0:]: p.y += KY
room.kinds = KINDS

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
    for s in (-1, 1):
        room.box((s * (w / 2 + 0.04), 0.07, 0), (0.1, 0.2, h + 0.18), CREAM, ch=0.015, M=M)
        room.box((0, 0.07, s * (h / 2 + 0.04)), (w + 0.18, 0.2, 0.1), CREAM, ch=0.015, M=M)
    # Laibung: Holzfutter zwischen Innen- und Außenrahmen; darin ein Flügelrahmen mit Kreuz mittig in der Wandstärke
    for s in (-1, 1):
        room.box((s * (w / 2 + 0.01), -0.14, 0), (0.035, 0.32, h + 0.04), WOOD_L, ch=0.008, M=M)
        room.box((0, -0.14, s * (h / 2 + 0.01)), (w + 0.04, 0.32, 0.035), WOOD_L, ch=0.008, M=M)
        room.box((s * (w / 2 - 0.035), -0.12, 0), (0.05, 0.045, h), CREAM, M=M)
        room.box((0, -0.12, s * (h / 2 - 0.035)), (w, 0.045, 0.05), CREAM, M=M)
    room.box((0, -0.12, 0), (0.035, 0.04, h - 0.04), CREAM, M=M)
    room.box((0, -0.12, 0.02), (w - 0.04, 0.04, 0.035), CREAM, M=M)
    room.box((0, 0.17, -h / 2 - 0.08), (w + 0.32, 0.26, 0.065), WOOD_L, ch=0.015, M=M)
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
empty('windowAnchor', (-X + 0.06, 0.3, 1.57))
candle(-X + 0.2, -0.12, 1.0, 0.12, 0.028, RED)
room.cyl((-X + 0.2, 0.72, 1.06), 0.055, 0.09, '#a8503a', seg=10, r2=0.07)
for k in range(3):
    room.cyl((-X + 0.2, 0.72, 1.15 + k * 0.065), 0.085 - k * 0.022, 0.1, '#1f5c3c', seg=9, r2=0.004)
    for a in range(9): room.needles((-X + 0.2 + math.cos(a * 0.698 + k) * (0.055 - k * 0.014), 0.72 + math.sin(a * 0.698 + k) * (0.055 - k * 0.014), 1.13 + k * 0.065), (math.cos(a * 0.698 + k), math.sin(a * 0.698 + k), -0.2), 0.035, 9, w=0.0028, spread=0.5)
# Sitzbank darunter
room.box((-X + 0.25, 0.3, 0.21), (0.44, 1.5, 0.4), '#7d5836', ch=0.025)
room.box((-X + 0.26, 0.3, 0.47), (0.46, 1.48, 0.12), '#2f6e52', ch=0.055, puff=0.015)
for y, col in ((-0.22, CREAM), (0.82, RED)):
    room.kind = 0.55; room.pillow((0.38, 0.36, 0.17), col, T(-X + 0.17, y, 0.7) @ R(-11, 'Y') @ YZ); room.kind = None

# ---------- Bücherregal (jetzt links hinten, wo der Baum stand) ----------
SHELF0 = len(room.v)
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

for p in room.v[SHELF0:]: p.y += 4.56

# ---------- Grammophon auf Tischchen ----------
gx, gy = -3.1, -1.15
room.cyl((gx, gy, 0.66), 0.32, 0.05, WOOD, seg=22)
room.cyl((gx, gy, 0.34), 0.045, 0.62, WOOD_D, seg=10)
for k in range(3):
    a = k * 2.094 + 0.4
    room.tube([(gx, gy, 0.14), (gx + math.cos(a) * 0.24, gy + math.sin(a) * 0.24, 0.02)], 0.028, WOOD_D, seg=7)
room.box((gx, gy, 0.76), (0.36, 0.38, 0.15), '#6b3a24', ch=0.025)
room.box((gx, gy, 0.76), (0.375, 0.395, 0.025), GOLD, ch=0.006)
rec = B(); rec.kinds = KINDS
rec.cyl((gx, gy, 0.845), 0.155, 0.012, '#18161c', seg=28)
rec.cyl((gx, gy, 0.853), 0.055, 0.006, RED, seg=18)
rec.box((gx + 0.03, gy, 0.857), (0.018, 0.018, 0.004), CREAM)
rec.obj('record', pivot=(gx, gy, 0.845))
neck = [(gx - 0.13, gy + 0.12, 0.83), (gx - 0.15, gy + 0.14, 1.04), (gx - 0.06, gy + 0.08, 1.15), (gx + 0.03, gy + 0.01, 1.19)]
room.tube(neck, [0.022, 0.026, 0.036, 0.048], GOLD, seg=9)
HM = T(gx + 0.03, gy + 0.01, 1.19) @ R(-38, 'Z') @ R(72, 'Y')
room.lathe(curve([(0.048, 0), (0.065, 0.09), (0.11, 0.17), (0.19, 0.23), (0.23, 0.245)], 4), GOLD, seg=26, M=HM)
room.lathe(curve([(0.226, 0.243), (0.18, 0.222), (0.1, 0.16), (0.055, 0.085), (0.03, 0.0)], 4), '#9a7420', seg=26, M=HM)
room.tube([tuple(HM @ Vector((math.cos(i / 20 * 6.283) * 0.23, math.sin(i / 20 * 6.283) * 0.23, 0.245))) for i in range(20)], 0.011, '#f6d478', seg=5, cyclic=True)
empty('hornAnchor', tuple(HM @ Vector((0, 0, 0.3))))

# ---------- Eingang: Tür, Rahmen, Matte, Garderobe mit zwei Mänteln ----------
for sx in (-1, 1):
    room.box((DX + sx * (DW / 2 + 0.07), -Y + 0.07, DH / 2), (0.13, 0.2, DH + 0.02), WOOD_D, ch=0.025)
room.box((DX, -Y + 0.07, DH + 0.09), (DW + 0.4, 0.24, 0.17), WOOD_D, ch=0.03)
# Türlaibung: Holzfutter zwischen Innenrahmen und Türblatt, sonst sieht man in die abgesägten Balkenenden
for sx in (-1, 1):
    room.box((DX + sx * 0.545, -Y - 0.11, 1.0), (0.06, 0.26, 2.0), WOOD_D, ch=0.008)   # Maße bewusst nicht bündig mit den Schnittflächen der Außenwand (sonst flackert es)
room.box((DX, -Y - 0.11, 2.02), (1.16, 0.26, 0.13), WOOD_D, ch=0.008)
room.kind = RUG
room.box((DX, -Y + 0.5, 0.012), (1.0, 0.55, 0.022), '#7a2e2e', ch=0.008)
room.box((DX, -Y + 0.5, 0.027), (0.82, 0.38, 0.01), '#b98d55', ch=0.004)
room.kind = None
room.box((1.5, -Y + 0.07, 1.72), (1.1, 0.05, 0.13), WOOD_D, ch=0.015)
for x in (1.08, 1.5, 1.92):
    room.tube([(x, -Y + 0.09, 1.72), (x, -Y + 0.19, 1.72), (x, -Y + 0.2, 1.76)], 0.016, IRON, seg=5)
COAT = curve([(0.82, 0.2, 0.095), (0.85, 0.215, 0.105), (1.05, 0.197, 0.1), (1.3, 0.172, 0.09), (1.5, 0.166, 0.085), (1.63, 0.158, 0.075), (1.69, 0.125, 0.066), (1.73, 0.075, 0.056), (1.755, 0.05, 0.045)], 4)   # Höhe, halbe Breite, halbe Tiefe
for x, col in ((1.08, RED), (1.92, GREEN)):   # zwei Mäntel mit Ärmeln, Falten zum Saum hin, Pelzkragen und Pelzsaum
    y = -Y + 0.2; fall = lambda z: 0.075 * min(1, max(0, (1.45 - z) / 0.6))
    ring = lambda z, w, d, g=0.0: [(x + math.cos(a) * (w + g) * (1 + fall(z) * math.sin(a * 9 + x)), y + math.sin(a) * (d + g) * (1 + 1.8 * fall(z) * math.sin(a * 9 + x)), z) for a in (6.2832 * i / 72 for i in range(72))]
    room.loft([ring(*q) for q in COAT], col)
    front = lambda z: y + next(q[2] for q in COAT if q[0] >= z - 1e-6) * (1 + 1.8 * fall(z) * math.sin(math.pi / 2 * 9 + x))
    room.tube([(x, front(z) + 0.002, z) for z in (0.84 + 0.04 * i for i in range(21))], 0.017, SNOW, seg=8)
    for z in (1.5, 1.32, 1.14): room.ell((x + 0.05, front(z) + 0.004, z), (0.017, 0.01, 0.017), GOLD, seg=10, rings=6)
    room.tube(ring(0.835, 0.205, 0.1), 0.026, SNOW, seg=8, cyclic=True)
    room.tube([(x + math.cos(a) * 0.092, y + math.sin(a) * 0.07, 1.7 - 0.03 * math.sin(a)) for a in (6.2832 * i / 28 for i in range(28))], 0.03, SNOW, seg=8, cyclic=True)
    for s in (-1, 1):
        room.tube([(x + s * 0.115, y + 0.005, 1.65), (x + s * 0.17, y + 0.02, 1.55), (x + s * 0.2, y + 0.035, 1.36), (x + s * 0.205, y + 0.045, 1.17)], [0.05, 0.057, 0.052, 0.053], col, seg=12)
        room.lathe([(0.045, 0), (0.062, 0.006), (0.068, 0.025), (0.062, 0.046), (0.045, 0.052)], SNOW, seg=12, M=T(x + s * 0.205, y + 0.045, 1.13))
# Strickschal über dem mittleren Haken: zwei Bahnen mit Streifen und Fransen
room.kind = 0.55
for dx, z1, w in ((-0.045, 0.95, 0.066), (0.05, 1.12, 0.062)):
    M = T(1.5 + dx, -Y + 0.19 + (0.02 if dx > 0 else 0), 0) @ Matrix.Diagonal((1, 0.3, 1, 1)); m = int((1.72 - z1) / 0.0125)
    way = [(0.012 * math.sin(k * 0.13) - dx * 0.75 * max(0, 1 - k / 14) ** 2, 0.05 * math.sin(k * 0.2), 1.74 - 0.0125 * k) for k in range(m + 1)]
    room.tube(way, [w * (0.72 + 0.28 * min(1, k / 12)) for k in range(m + 1)], along(way, M, lambda i, p: C('#d8303b') if i // 6 % 2 else C(CREAM)), seg=12, M=M, noise=0)
    for k in range(9): room.tube([(-w + w * k / 4, 0, z1 + 0.03), (-w + w * k / 4 + random.uniform(-0.008, 0.008), 0.01, z1 - 0.045)], 0.005, CREAM, seg=4, M=M)
room.kind = None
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
frame(1.62, Y - 0.07, 1.9, 0.4, 0.42)
room.prism([(px * 0.95, pz * 0.95) for px, pz in heart], 0, 0.014, '#e0424c', M=T(1.62, Y - 0.1, 1.92) @ XZ)

# ---------- Radleuchter mit Kerzen, Lichterkette an den Balken ----------
LX, LY, LZ = 0.0, -0.9, 2.5
room.tube([(LX + math.cos(i / 24 * 6.283) * 0.46, LY + math.sin(i / 24 * 6.283) * 0.46, LZ) for i in range(24)], 0.035, WOOD_D, seg=7, cyclic=True)
for k in range(3):
    a = k * 2.094 + 0.3
    room.tube([(LX + math.cos(a) * 0.46, LY + math.sin(a) * 0.46, LZ), (LX, LY, 2.8)], 0.008, IRON, seg=4)
room.tube([(LX, LY, 2.8), (LX, LY, 4.38)], 0.012, IRON, seg=5)
for k in range(6):
    a = k * 1.047
    candle(LX + math.cos(a) * 0.46, LY + math.sin(a) * 0.46, LZ + 0.03, 0.1, 0.026)
for i in range(30):
    a = i / 30 * 6.283
    for o, h in ((0.8, 0.1), (-0.5, -0.2), (0.3, -0.8)): room.needles((LX + math.cos(a) * 0.47, LY + math.sin(a) * 0.47, LZ - 0.025), (o * math.cos(a) - math.sin(a), o * math.sin(a) + math.cos(a), h), 0.08, 15)
for y in (-1.9, -2.7):   # Lichterketten von Wand zu Wand
    wire = [(-X + 0.15 + (2 * X - 0.3) * i / 56, y - 0.115, H - 0.12 - 0.5 * math.sin(i * math.pi / 56) - 0.05 * abs(math.sin(i * math.pi / 8))) for i in range(57)]
    room.tube(wire, 0.005, '#1f3b26', seg=3, caps=False)
    for i in range(2, 56, 3):
        x, yy, z = wire[i]
        candles.ell((x, yy - 0.008, z - 0.024), (0.018, 0.018, 0.027), (1, 1, 1), 'shine', seg=6, rings=4)
# ---------- Galerie (Boden auf LOFT) über der hinteren Hälfte mit steiler Treppe links ----------
GY0 = 0.3                          # Vorderkante der Galerie
SX0, SX1, SYB = -2.1, -1.4, -1.5   # Treppe: x von-bis, Fuß; sie steigt nach hinten (+Y) bis zur Galeriekante
NS = 12; RISE = LOFT / NS; RUN = (GY0 - SYB) / NS
RH = 0.92                          # Geländerhöhe
nb = 14
for i in range(nb):   # Dielen quer
    w = (Y + 0.05 - GY0) / nb
    room.box((0, GY0 + (i + 0.5) * w, LOFT - 0.05), (2 * X - 0.1, w - 0.01, 0.1), random.choice(['#b07a48', '#a36e3e', '#bd8753', '#996639']))
for yy in (GY0 + 0.1, 1.5, 2.6):   # Balken unter dem Boden (der hinterste endet am Kaminschacht)
    for xa, xb in (((-X + 0.15, X - 0.15),) if yy < 2.4 else ((-X + 0.15, -0.78), (0.78, X - 0.15))):
        room.box(((xa + xb) / 2, yy, LOFT - 0.2), (xb - xa, 0.16, 0.2), '#8a5a32', ch=0.03)
for xa, xb in ((-X + 0.05, SX0), (SX1, X - 0.05)):   # Stirnbrett, an der Treppe offen
    room.box(((xa + xb) / 2, GY0 - 0.04, LOFT - 0.17), (xb - xa, 0.07, 0.34), WOOD_D, ch=0.02)
    xs = [xa + 0.1 + k * 0.5 for k in range(int((xb - xa - 0.2) / 0.5) + 2) if xa + 0.1 + k * 0.5 <= xb - 0.1] + [xb - 0.1]
    room.tube([(xa + 0.05, GY0 - 0.04, LOFT + RH), (xb - 0.05, GY0 - 0.04, LOFT + RH)], 0.032, WOOD_L, seg=7)
    room.tube([(xa + 0.05, GY0 - 0.04, LOFT + 0.45), (xb - 0.05, GY0 - 0.04, LOFT + 0.45)], 0.02, WOOD, seg=6)
    for x in xs: room.cyl((x, GY0 - 0.04, LOFT + RH / 2), 0.04, RH, WOOD, seg=7)
    for k in range(int((xb - xa) / 0.14)):
        room.cyl((xa + 0.07 + k * 0.14, GY0 - 0.04, LOFT + RH / 2), 0.011, RH, WOOD_L, seg=5)
# Treppe: massive Stufen mit Trittbrett, seitlich Wangen und Handläufe
for i in range(NS):
    top = (i + 1) * RISE; ya = SYB + i * RUN
    room.box(((SX0 + SX1) / 2, ya + RUN / 2 - 0.02, top - 0.03), (SX1 - SX0 - 0.04, RUN + 0.1, 0.05), WOOD_L, ch=0.015)
TH = math.degrees(math.atan2(LOFT, GY0 - SYB))
for sx in (SX0 + 0.025, SX1 - 0.025):
    room.box((sx, (SYB + GY0) / 2, LOFT / 2 + 0.12), (0.05, math.hypot(GY0 - SYB, LOFT) + 0.2, 0.34), WOOD, ch=0.012, rot=R(TH, 'X'))
    for k in (0, 4, 8, 12):
        yk = SYB + k * RUN; zk = k * RISE
        room.cyl((sx, yk, zk + RH / 2), 0.035, RH, WOOD, seg=7)
    room.tube([(sx, SYB, RH), (sx, GY0, LOFT + RH)], 0.03, WOOD_L, seg=7)
    room.tube([(sx, SYB, RH * 0.5), (sx, GY0, LOFT + RH * 0.5)], 0.016, WOOD, seg=6)

# Galerie: Teppich, Sitzsack, Truhe mit Laterne (das Bett oben steht schon)
room.kind = RUG
room.box((-0.45, 1.75, LOFT + 0.008), (2.3, 1.6, 0.016), '#7a2e2e', ch=0.006)
room.box((-0.45, 1.75, LOFT + 0.012), (2.0, 1.3, 0.012), '#b98d55', ch=0.004)
room.kind = None
SIT0 = len(room.v)
room.ell((-0.8, 1.55, LOFT + 0.26), (0.46, 0.44, 0.27), '#3a5f9c', seg=14, rings=8)
room.ell((-0.55, 1.2, LOFT + 0.14), (0.2, 0.15, 0.06), '#e8d9b8', seg=10, rings=6)
for p in room.v[SIT0:]: p.x -= 1.75; p.y -= 0.2   # Sitzsack an die niedrige Dachseite, nicht mitten in den Weg
TR0 = len(room.v)
room.box((-1.55, 2.72, LOFT + 0.2), (0.95, 0.46, 0.4), WOOD_D, ch=0.025)
room.box((-1.55, 2.72, LOFT + 0.42), (0.99, 0.5, 0.05), WOOD, ch=0.02)
for x in (-1.85, -1.25): room.box((x, 2.72, LOFT + 0.2), (0.05, 0.48, 0.42), GOLD, ch=0.01)
room.cyl((-1.55, 2.72, LOFT + 0.58), 0.075, 0.2, '#ffd98a', 'shine', seg=8)
room.cyl((-1.55, 2.72, LOFT + 0.7), 0.1, 0.03, IRON, seg=8); room.cyl((-1.55, 2.72, LOFT + 0.46), 0.1, 0.03, IRON, seg=8)
for p in room.v[TR0:]: p.x -= 1.0; p.y -= 0.35   # Truhe ebenso

# Nachttische links und rechts am Kopfende des Bettes
for ny, nd in ((1.18, 0.34), (2.85, 0.3)):
    room.box((1.1, ny, LOFT + 0.26), (0.4, nd, 0.5), WOOD, ch=0.02)
    room.box((1.1, ny, LOFT + 0.53), (0.45, nd + 0.04, 0.04), WOOD_D, ch=0.012)
    room.box((0.895, ny, LOFT + 0.36), (0.012, nd - 0.1, 0.2), WOOD_L, ch=0.004); room.ell((0.885, ny, LOFT + 0.36), (0.02, 0.02, 0.02), GOLD, seg=8, rings=5)
candle(1.1, 1.18, LOFT + 0.55, 0.14)
room.cyl((1.1, 2.85, LOFT + 0.64), 0.05, 0.16, '#ffd98a', 'shine', seg=8); room.cyl((1.1, 2.85, LOFT + 0.56), 0.065, 0.03, IRON, seg=8)
room.box((1.18, 2.82, LOFT + 0.565), (0.17, 0.12, 0.03), RED, ch=0.006)

# Lesesessel mit Stehlampe in der linken hinteren Ecke neben dem Regal (unter der Galerie)
CHAIR0 = len(room.v)
for sy in (-1, 1):
    room.box((3.0, 1.9 + sy * 0.42, 0.42), (0.82, 0.14, 0.44), '#7a2e2e', ch=0.055)
    room.lathe([(0, -0.42), (0.05, -0.42), (0.082, -0.4), (0.094, -0.36), (0.094, 0.36), (0.082, 0.4), (0.05, 0.42), (0, 0.42)], '#a8303a', seg=14, M=T(2.99, 1.9 + sy * 0.425, 0.66) @ R(90, 'Y'))
room.box((3.02, 1.9, 0.2), (0.82, 0.82, 0.3), '#7a2e2e', ch=0.06)
room.box((2.95, 1.9, 0.43), (0.66, 0.7, 0.19), '#a8303a', ch=0.085, puff=0.03)
room.box((3.36, 1.9, 0.74), (0.2, 0.82, 0.86), '#7a2e2e', ch=0.095)
room.box((3.25, 1.9, 0.78), (0.17, 0.66, 0.6), '#a8303a', ch=0.08, puff=0.03, rot=R(6, 'Y'))
for x, y in ((2.7, 1.6), (2.7, 2.2), (3.3, 1.6), (3.3, 2.2)): room.cyl((x, y, 0.025), 0.03, 0.05, WOOD_D, seg=6)
room.pillow((0.38, 0.36, 0.16), '#2f6e52', T(3.09, 1.76, 0.7) @ R(14, 'Y') @ R(172, 'Z') @ YZ)
for p in room.v[CHAIR0:]:   # um 90° drehen (Blick nach vorn, Rücken zur Rückwand) und in die Ecke setzen
    dx, dy = p.x - 3.02, p.y - 1.9; rx, ry = -dy, dx; p.x, p.y = -2.6 + rx * math.cos(0.44) - ry * math.sin(0.44), 2.45 + rx * math.sin(0.44) + ry * math.cos(0.44)   # und etwa 25° zum Raum gedreht
room.cyl((-2.0, 2.8, 0.03), 0.14, 0.06, IRON, seg=12); room.cyl((-2.0, 2.8, 0.78), 0.016, 1.5, IRON, seg=6)
room.cyl((-2.0, 2.8, 1.62), 0.17, 0.26, '#ffd98a', 'shine', seg=12, r2=0.1)
room.kind = RUG
room.box((-2.5, 2.15, 0.008), (1.3, 1.5, 0.014), '#2f6e52', ch=0.005)
room.kind = None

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
    for i, (c, t) in enumerate([((0.1, -2.65, 1.65), (0, 1.5, 1.0)), ((-2.2, -2.0, 1.75), (1.8, 1.0, 0.8)), ((2.1, -0.2, 1.7), (-2.5, -0.9, 0.9)), ((-0.6, 1.9, 1.7), (0.6, -2.4, 0.9)), ((-1.9, 0.9, LOFT + 1.6), (1.8, 2.2, LOFT + 0.7)), ((0.3, -2.7, 1.8), (0.0, 1.6, 3.4)), ((2.0, 1.2, LOFT + 1.6), (-1.8, 2.4, LOFT + 0.3))]):
        co.location = Vector(c); co.rotation_euler = (Vector(t) - Vector(c)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, f'blockstube-preview{i}.png'); bpy.ops.render.render(write_still=True)
