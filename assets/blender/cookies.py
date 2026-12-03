"""Plätzchen, Ausstecher, Verzierungen und Backwerkzeug für die Backstube -> public/models/cookies.glb.
Jedes Teil ist ein eigener Knoten im Ursprung (0,0,0); Ursprung = unten in der Mitte (Ausnahme 'rollingPin': Achsmitte).
Flache Teile liegen in der XY-Ebene; "oben" im Motiv (Sternspitze, Kopf) zeigt nach +Y (in three.js nach -Z, also vom Spieler weg).
Umfärben über die Materialfarbe: 'dough' (roh #ecd29a, gebacken #c8873c, verbrannt #3a2416), 'icing' (weiß/rot/grün).
Aufruf: blender --background --python cookies.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

reset()
random.seed(24)
mat('paint', '#ffffff', 0.8)
mat('dough', '#ecd29a', 0.9)
mat('icing', '#fbf8f2', 0.5)
mat('cutter', '#ffffff', 0.35)
mat('pearl', '#e9edf6', 0.25)

CT = 0.016   # Keksdicke
SHAPES = ('star', 'tree', 'heart', 'moon', 'ginger')


# ---------- Umrisse (größte Ausdehnung ca. 0,18 m, um die Mitte des Rahmens zentriert) ----------
def centered(pts, size=0.18):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    k = size / max(max(xs) - min(xs), max(ys) - min(ys))
    cx = (max(xs) + min(xs)) / 2; cy = (max(ys) + min(ys)) / 2
    return ccw([((x - cx) * k, (y - cy) * k) for x, y in pts])


def chamfer(poly, c=0.008):
    """Spitzen und Kerben leicht brechen (Abstand c vom Eckpunkt)."""
    out = []
    n = len(poly)
    for i in range(n):
        p, a, b = Vector(poly[i]), Vector(poly[i - 1]), Vector(poly[(i + 1) % n])
        for q in (a, b):
            out.append(tuple(p + (q - p).normalized() * min(c, (q - p).length * 0.35)))
    return out


def outline(name):
    if name == 'star':
        p = [(math.cos(math.radians(90 + i * 36)) * (1.0 if i % 2 == 0 else 0.5), math.sin(math.radians(90 + i * 36)) * (1.0 if i % 2 == 0 else 0.5)) for i in range(10)]
        return chamfer(centered(p))
    if name == 'tree':
        right = [(0.17, -0.12), (0.17, 0.12), (0.8, 0.12), (0.36, 0.55), (0.62, 0.55), (0.25, 0.98), (0.44, 0.98)]
        p = right + [(0.0, 1.55)] + [(-x, y) for x, y in reversed(right)]
        return chamfer(centered(p), 0.005)
    if name == 'heart':
        p = []
        for i in range(44):
            t = 2 * math.pi * i / 44
            p.append((16 * math.sin(t) ** 3, 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)))
        for _ in range(5):   # Herzspitze und Kerbe runden (sonst überschneidet sich der Rand beim Einziehen)
            p = [tuple((Vector(p[i - 1]) + 2 * Vector(p[i]) + Vector(p[(i + 1) % len(p)])) / 4) for i in range(len(p))]
        return centered(p)
    if name == 'moon':   # Kipferl: dicker Bogen, in der Mitte breit, Enden rund
        n = 18; A0, A1 = 35, 250
        def at(t, side):
            a = math.radians(A0 + (A1 - A0) * t); w = 0.11 + 0.19 * math.sin(math.pi * t)
            return (math.cos(a) * (0.75 + side * w), math.sin(a) * (0.75 + side * w))
        def cap_(t, a_from):
            a = math.radians(A0 + (A1 - A0) * t); c = Vector((math.cos(a), math.sin(a))) * 0.75
            return [tuple(c + Vector((math.cos(a + math.radians(a_from + k * 45)), math.sin(a + math.radians(a_from + k * 45)))) * 0.11) for k in (1, 2, 3)]
        p = [at(i / n, 1) for i in range(n + 1)] + cap_(1, 0) + [at(1 - i / n, -1) for i in range(n + 1)] + cap_(0, 180)
        return centered(p)
    # Lebkuchenmännchen: rechte Hälfte vorgeben, spiegeln, glätten
    half = [(0.17, -0.56), (0.34, -0.86), (0.55, -0.9), (0.62, -0.7), (0.4, -0.34), (0.32, -0.02), (0.38, 0.1), (0.72, 0.06),
            (0.86, 0.22), (0.72, 0.4), (0.3, 0.38), (0.19, 0.44), (0.32, 0.62), (0.28, 0.88)]
    p = [(0.0, -0.4)] + half + [(0.0, 0.98)] + [(-x, y) for x, y in reversed(half)]
    return centered(smooth_closed(p, 2))


OUT_ = {s: outline(s) for s in SHAPES}


def inside(pt, poly):
    x, y = pt; r = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            r = not r
    return r


def edge_dist(pt, poly):
    p = Vector(pt); best = 9.0
    for i in range(len(poly)):
        a, b = Vector(poly[i - 1]), Vector(poly[i]); d = b - a
        t = max(0.0, min(1.0, (p - a).dot(d) / max(1e-12, d.length_squared)))
        best = min(best, (p - a - d * t).length)
    return best


def scatter(poly, n, margin, gap):
    pts = []
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    for _ in range(4000):
        if len(pts) >= n: break
        q = (random.uniform(min(xs), max(xs)), random.uniform(min(ys), max(ys)))
        if inside(q, poly) and edge_dist(q, poly) > margin and all(math.dist(q, o) > gap for o in pts):
            pts.append(q)
    return pts


# ---------- Kekse ----------
def cookie_body(b, poly, z=0.0, t=CT, col=None, m='dough'):
    mid = inset(poly, 0.0022)
    rings = [(inset(poly, 0.0022), z), (poly, z + t * 0.25), (poly, z + t * 0.68), (mid, z + t * 0.94), (inset(poly, 0.0045), z + t)]
    def shade(p):   # Rand etwas dunkler: gebacken wirkt er gebräunt
        h = (p.z - z) / t
        k = 1.0 if h > 0.97 else (0.88 if h > 0.2 else 0.72)
        return (k, k * 0.97 if k < 1 else 1.0, k * 0.94 if k < 1 else 1.0)
    b.slabs(rings, col or shade, m)


for s in SHAPES:
    b = B()
    cookie_body(b, OUT_[s])
    b.obj('cookie_' + s)

# ---------- Ausstecher: Blechstreifen entlang des Umrisses mit umgebördelter Oberkante ----------
METAL = '#c9d0da'
CUTC = {'star': '#d8b04a', 'tree': '#6fae86', 'heart': '#d9787f', 'moon': '#8fa8d8', 'ginger': '#c98f62'}
for s in SHAPES:
    b = B()
    p = OUT_[s]; o = inset(p, -0.0022); i = inset(p, 0.0008); h = 0.036
    n = len(p)
    vs = [(x, y, 0) for x, y in o] + [(x, y, h) for x, y in o] + [(x, y, h) for x, y in i] + [(x, y, 0) for x, y in i]
    fs = []
    for r in range(4):
        r2 = (r + 1) % 4
        fs += [(r * n + k, r * n + (k + 1) % n, r2 * n + (k + 1) % n, r2 * n + k) for k in range(n)]
    b.add(vs, fs, METAL, 'cutter')
    b.tube([(x, y, h) for x, y in inset(p, -0.0008)], 0.0035, CUTC[s], 'cutter', seg=5, cyclic=True)
    b.obj('cutter_' + s)

# ---------- Zuckerguss-Verzierung je Form (liegt auf der Keksoberseite, Ursprung wie der Keks) ----------
def line(b, pts, r=0.0028, cyclic=False, m='icing', col=(1, 1, 1), z=CT + 0.0012):
    b.tube([(x, y, z) for x, y in pts], r, col, m, seg=5, cyclic=cyclic)


def dot(b, x, y, r=0.0055, m='icing', col=(1, 1, 1), z=CT):
    b.ell((x, y, z + r * 0.2), (r, r, r * 0.65), col, m, seg=8, rings=4)


for s in SHAPES:
    b = B(); p = OUT_[s]
    if s == 'ginger':
        for x in (-0.011, 0.011): dot(b, x, 0.058, 0.0045)
        line(b, [(-0.014, 0.045), (-0.007, 0.0395), (0.0, 0.038), (0.007, 0.0395), (0.014, 0.045)], 0.0022)
        for y in (0.008, -0.01, -0.028): dot(b, 0, y, 0.0052)
        W = [(0.0, 0.0), (0.004, 0.006), (-0.004, 0.012), (0.004, 0.018), (0.0, 0.024)]
        for sx in (-1, 1):   # Zickzack an Händen und Füßen
            line(b, [(sx * (0.054 + dx), 0.004 + dy) for dx, dy in W], 0.0022)
            line(b, [(sx * (0.025 + dy), -0.062 + dx * 1.2 + sx * 0 + dy * -0.4) for dx, dy in W], 0.0022)
        line(b, inset(p, 0.006), 0.0016, True)
    else:
        line(b, inset(p, {'star': 0.009, 'tree': 0.009, 'heart': 0.012, 'moon': 0.008}[s]), 0.0028, True)
        if s == 'star':
            dot(b, 0, -0.008, 0.01)
            for k in range(5):
                a = math.radians(90 + 72 * k); dot(b, math.cos(a) * 0.045, -0.008 + math.sin(a) * 0.045, 0.0048)
        if s == 'tree':
            ys = [p_[1] for p_ in p]; lo, hi = min(ys), max(ys)
            for f, w in ((0.24, 0.036), (0.46, 0.026), (0.68, 0.017)):
                y = lo + (hi - lo) * f
                line(b, [(-w, y + 0.008), (-w / 2, y - 0.004), (0, y + 0.003), (w / 2, y - 0.004), (w, y + 0.008)], 0.0024)
            dot(b, 0, hi - 0.034, 0.0065)
        if s == 'heart':
            line(b, [(x * 0.55, y * 0.55 + 0.006) for x, y in p], 0.0022, True)
        if s == 'moon':
            mids = scatter(inset(p, 0.016), 7, 0.004, 0.024)
            for x, y in mids: dot(b, x, y, 0.0045)
    b.obj('icing_' + s)

# ---------- Streusel je Form ----------
SPR = ['#e0323c', '#2f9e57', '#f4c22c', '#3f7fd0', '#f6f1e6', '#d95fa8']


def sprinkle_at(b, x, y, z, a, col, tilt=0.0):
    b.cyl((x, y, z), 0.0021, 0.011, col, seg=5, rot=R(math.degrees(a), 'Z') @ R(90 + tilt, 'Y'), smooth=False)


for s in SHAPES:
    b = B()
    for i, (x, y) in enumerate(scatter(OUT_[s], 36, 0.008, 0.012)):
        sprinkle_at(b, x, y, CT + 0.0017, random.uniform(0, 3.14), SPR[i % len(SPR)])
    b.obj('sprinkles_' + s)

# ---------- Einzelteile zum Verzieren ----------
b = B(); b.cyl((0, 0, 0.0025), 0.0025, 0.014, (1, 1, 1), 'icing', seg=6, rot=R(90, 'Y')); b.obj('sprinkle')
b = B(); b.ell((0, 0, 0.007), (0.007, 0.007, 0.007), (1, 1, 1), 'pearl', seg=10, rings=7); b.obj('pearl')


def hazelnut(b, c, k=1.0, rot=None):
    M = T(*c) @ (rot if rot is not None else Matrix.Identity(4))
    b.lathe([(0, 0), (0.008 * k, 0.001 * k), (0.0128 * k, 0.008 * k), (0.0125 * k, 0.015 * k), (0.008 * k, 0.022 * k), (0, 0.026 * k)],
            lambda p: C('#d9b184') if (M.inverted() @ p).z < 0.006 * k else C('#8e5526'), seg=8, M=M)


b = B(); hazelnut(b, (0, 0, 0)); b.obj('hazelnut')


# ---------- Schälchen und Spritzflaschen ----------
def dish(b, r, h, outer, inner, c=(0, 0, 0)):
    b.lathe([(0, 0), (r * 0.6, 0), (r * 0.92, h * 0.45), (r, h)], outer, seg=20, M=T(*c))
    b.lathe([(r, h), (r * 0.96, h + 0.004), (r * 0.9, h)], '#f7f2e8', seg=20, M=T(*c))
    b.lathe([(r * 0.9, h), (r * 0.8, h * 0.45), (r * 0.55, h * 0.18), (0, h * 0.15)], inner, seg=20, M=T(*c))


b = B(); dish(b, 0.07, 0.04, '#3f6fb0', '#e8e2d4')
b.ell((0, 0, 0.024), (0.056, 0.056, 0.012), '#f1e7d2', seg=14, rings=6)
for i in range(55):
    a = random.uniform(0, 6.28); r = 0.052 * math.sqrt(random.random())
    sprinkle_at(b, math.cos(a) * r, math.sin(a) * r, 0.026 + 0.012 * (1 - (r / 0.055) ** 2) + random.uniform(0, 0.004), random.uniform(0, 3.14), SPR[i % len(SPR)], random.uniform(-25, 25))
b.obj('bowlSprinkles')

b = B(); dish(b, 0.07, 0.04, '#7a3a8a', '#e8e2d4')
for ring, n, z in ((0.044, 16, 0.024), (0.029, 11, 0.03), (0.014, 6, 0.036), (0.0, 1, 0.041)):
    for i in range(n):
        a = 2 * math.pi * i / n + ring * 90
        b.ell((math.cos(a) * ring, math.sin(a) * ring, z), (0.0085, 0.0085, 0.0085), ['#eef1f8', '#e6d9a8', '#f0c8d4'][(i + n) % 3], seg=6, rings=4)
b.obj('bowlPearls')

b = B(); dish(b, 0.07, 0.04, '#8a5a32', '#c79a66')
for ring, n, z in ((0.042, 10, 0.014), (0.022, 6, 0.022), (0.0, 1, 0.032)):
    for i in range(n):
        a = 2 * math.pi * i / n + n
        hazelnut(b, (math.cos(a) * ring, math.sin(a) * ring, z), 1.0, R(random.uniform(-40, 40), 'X') @ R(random.uniform(-40, 40), 'Y'))
b.obj('bowlNuts')

for name, col, dark in (('icingWhite', '#f6f2ea', '#c9c4ba'), ('icingRed', '#d3303a', '#9c1f28'), ('icingGreen', '#2f9a58', '#1f6e3e')):
    b = B()
    b.lathe([(0, 0), (0.032, 0), (0.036, 0.008), (0.036, 0.095), (0.031, 0.11), (0.014, 0.124)], col, seg=16)
    b.lathe([(0.0365, 0.028), (0.0372, 0.032), (0.0372, 0.072), (0.0365, 0.076)], '#f3ead2', seg=16)
    b.ell((0, -0.0372, 0.052), (0.012, 0.002, 0.012), dark, seg=10, rings=5)
    b.cyl((0, 0, 0.131), 0.016, 0.016, dark, seg=12)
    b.cyl((0, 0, 0.154), 0.008, 0.032, col, seg=10, r2=0.0025)
    b.obj(name)

# ---------- Backblech (0,64 x 0,46 m, Boden oben bei z = 0,008) ----------
b = B()
TW, TD = 0.64, 0.46
STEEL, STEEL_D = '#5b606b', '#3e424b'
b.box((0, 0, 0.004), (TW - 0.03, TD - 0.03, 0.008), STEEL)
for sx in (-1, 1):
    b.box((sx * (TW / 2 - 0.012), 0, 0.014), (0.012, TD - 0.02, 0.028), STEEL_D, rot=R(sx * 20, 'Y'))
    b.box((sx * (TW / 2 + 0.006), 0, 0.027), (0.03, TD * 0.5, 0.007), STEEL_D, ch=0.002)
for sy in (-1, 1):
    b.box((0, sy * (TD / 2 - 0.012), 0.014), (TW - 0.02, 0.012, 0.028), STEEL_D, rot=R(-sy * 20, 'X'))
b.box((0, 0, 0.0083), (TW - 0.07, TD - 0.07, 0.0006), '#d9c9a4', noise=0.0)   # Backpapier
b.obj('tray')

# ---------- Nudelholz (Achse entlang X, Ursprung Achsmitte, Radius 0,042) ----------
b = B()
rotY = R(90, 'Y')
b.lathe([(0, -0.17), (0.036, -0.17), (0.042, -0.162), (0.042, 0.162), (0.036, 0.17), (0, 0.17)], lambda p: C('#d9a766') if math.atan2(p.z, p.y) % 0.9 < 0.45 else C('#cf9c5a'), seg=20, M=rotY)
for sx in (-1, 1):
    b.cyl((sx * 0.188, 0, 0), 0.014, 0.036, '#8a5a32', rot=rotY, seg=10)
    b.lathe([(0, -0.045), (0.019, -0.035), (0.022, 0.0), (0.019, 0.03), (0, 0.042)], '#b07a46', seg=12, M=T(sx * 0.245, 0, 0) @ R(sx * 90, 'Y'))
b.obj('rollingPin')

# ---------- Teig: Kugel und ausgerollte Platte (0,74 x 0,54 m, Oberseite z = 0,016) ----------
def dshade(p):
    k = 0.93 + 0.07 * min(1.0, p.z / 0.12) + 0.025 * math.sin(p.x * 61) * math.sin(p.y * 47)
    return (k, k, k)


b = B()
prof = [(0, 0), (0.08, 0.0), (0.108, 0.025), (0.11, 0.06), (0.09, 0.105), (0.05, 0.13), (0, 0.138)]
b.lathe(prof, dshade, 'dough', seg=24)
b.v = [p + Vector((0.006 * math.sin(p.y * 40 + p.z * 31), 0.006 * math.sin(p.x * 37 + p.z * 23), 0.004 * math.sin(p.x * 50) * (p.z > 0.01))) for p in b.v]
b.obj('doughBall')

b = B()
pts = []
for i in range(56):
    a = 2 * math.pi * i / 56; ca, sa = math.cos(a), math.sin(a)
    r = (abs(ca / 0.37) ** 3.4 + abs(sa / 0.27) ** 3.4) ** (-1 / 3.4) * (1 + 0.022 * math.sin(5 * a + 1) + 0.014 * math.sin(11 * a))
    pts.append((ca * r, sa * r))
b.slabs([(inset(pts, 0.004), 0.0), (pts, 0.005), (pts, 0.011), (inset(pts, 0.008), CT)], lambda p: (1, 1, 1) if p.z > 0.0155 else (0.9, 0.88, 0.84), 'dough')
b.obj('doughSheet')

# ---------- Mehlstreu (flach auf dem Tisch) ----------
b = B()
for k, (rx, ry, z) in enumerate(((0.19, 0.15, 0.0015), (0.1, 0.075, 0.004))):
    p = []
    for i in range(28):
        a = 2 * math.pi * i / 28; w = 1 + 0.16 * math.sin(3 * a + k) + 0.1 * math.sin(7 * a + 2)
        p.append((math.cos(a) * rx * w, math.sin(a) * ry * w))
    b.prism(p, 0, z, '#f8f5ee', bottom=False)
for i in range(40):
    a = random.uniform(0, 6.28); r = random.uniform(0.17, 0.27)
    b.box((math.cos(a) * r, math.sin(a) * r * 0.8, 0.001), (0.006, 0.006, 0.002), '#f4f0e6', rot=R(random.uniform(0, 90), 'Z'))
b.obj('flour')

# ---------- Rührschüssel mit Teig und Schneebesen daneben ----------
b = B()
b.lathe([(0, 0), (0.075, 0), (0.085, 0.01), (0.14, 0.055), (0.162, 0.125)], '#b8322e', seg=28)
b.lathe([(0.1425, 0.062), (0.1495, 0.08)], '#f4ead6', seg=28)
b.lathe([(0.162, 0.125), (0.163, 0.138), (0.153, 0.14), (0.148, 0.128)], '#f4ead6', seg=28)
b.lathe([(0.148, 0.128), (0.128, 0.065), (0.075, 0.024), (0, 0.022)], '#efe2c8', seg=28)
b.obj('bowl')
b = B(); b.ell((0, 0, 0.052), (0.115, 0.115, 0.032), dshade, 'dough', seg=20, rings=8)
b.obj('bowlDough')
b = B()
WIRE = '#c3cad3'
for k in range(4):
    a = math.pi * k / 4
    pts = []
    for i in range(15):
        t = math.pi * (i / 14) * 2
        w = math.sin(t) * 0.032 * (1 if i <= 14 else -1)
        u = (1 - math.cos(t)) / 2
        pts.append((-0.15 + 0.115 * u, math.cos(a) * w * 1.0, 0.033 + math.sin(a) * w))
    b.tube(pts, 0.0017, WIRE, seg=4)
b.tube([(-0.036, 0, 0.033), (0.02, 0, 0.026), (0.15, 0, 0.016)], [0.012, 0.013, 0.015], '#8a5a32', seg=8)
b.obj('whisk')


# ---------- Geschenktüte mit Plätzchen ----------
def mini_cookie(b, s, c, k, rot, col='#c8873c', ice=True):
    M = T(*c) @ rot @ Matrix.Diagonal((k, k, 1, 1))
    p = OUT_[s]
    b.slabs([(p, -0.006), (p, 0.006)], col, M=M, smooth=False)
    q = inset(p, 0.014 if s == 'heart' else 0.009)
    b.tube([(x, y, 0.007) for x, y in q[::2]], 0.003, '#fbf6ee', M=M, seg=4, cyclic=True)


b = B()
KRAFT, KRAFT_D = '#c79a63', '#a87c48'
def rect(w, d, wob=0.0):
    pts = []
    for (cx, cy, a0) in ((w, d, 0), (-w, d, 90), (-w, -d, 180), (w, -d, 270)):
        for k in range(3):
            a = math.radians(a0 + k * 45); pts.append((cx + math.cos(a) * 0.006, cy + math.sin(a) * 0.006))
    return pts
b.slabs([(rect(0.068, 0.038), 0.0), (rect(0.082, 0.048), 0.03), (rect(0.08, 0.046), 0.1), (rect(0.074, 0.036), 0.15)], KRAFT, smooth=False, top=False)
inner = rect(0.072, 0.034)
b.add([(x, y, 0.138) for x, y in inner], [list(range(len(inner)))], KRAFT_D)
for s, x, y, z, ry, rz in (('star', -0.035, 0.004, 0.172, -18, 0), ('heart', 0.034, -0.002, 0.168, 16, 0), ('tree', 0.002, 0.016, 0.19, 3, 0)):
    mini_cookie(b, s, (x, y, z), 0.52, R(ry, 'Y') @ R(90, 'X'))
# Banderole mit Anhänger und Schleife
b.slabs([(rect(0.0835, 0.0495), 0.055), (rect(0.0832, 0.0492), 0.085)], '#b3242c', smooth=False, top=False, bottom=False)
BOW = '#f2c24a'
for sx in (-1, 1):
    b.tube([(0, -0.058, 0.07), (sx * 0.028, -0.065, 0.1), (sx * 0.046, -0.065, 0.078), (sx * 0.024, -0.063, 0.062), (0, -0.059, 0.07)], 0.0048, BOW, seg=6)
    b.tube([(0, -0.059, 0.069), (sx * 0.016, -0.062, 0.046), (sx * 0.026, -0.06, 0.03)], 0.0045, BOW, seg=5)
b.ell((0, -0.061, 0.07), (0.009, 0.008, 0.009), BOW, seg=8, rings=5)
tag = [(-0.016, -0.022), (0.016, -0.022), (0.016, 0.01), (0, 0.024), (-0.016, 0.01)]
b.prism(tag, 0, 0.002, '#f6f0e0', M=T(0.052, -0.0575, 0.045) @ R(14, 'Y') @ XZ)
b.ell((0.052, -0.0605, 0.043), (0.006, 0.0015, 0.006), '#2e8a55', seg=8, rings=4)
b.obj('giftBag')

report('cookies')
export('cookies')
