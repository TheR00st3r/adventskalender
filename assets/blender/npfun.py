"""Nordpol, die Mitmach-Orte -> public/models/npfun.glb: Postamt (Häuschen mit Schalter), Pult mit dem Goldenen Buch, Packtisch der Wichtel.

Maße in three.js: Y oben, +Z vorne (Blender: vorne -Y, oben Z). Wurzelknoten:
  np_post – Ursprung Hausmitte am Boden, Schalter vorn (+Z). Knoten post_stamp (Stempel, eigenes Netz), post_letters (Ablage auf dem Schalter),
            post_lamp (Lichtschein). Der Wichtel steht drinnen bei z = -0,1 auf dem Podest (y = 0,35).
  np_book – Pult, Ursprung Boden, Buch nach vorn (+Z) geneigt. Knoten book_top.
  np_pack – Packtisch (2,6 x 1,2 m, Platte y = 0,9) mit Papierrollen, Bändern und Geschenkesack rechts. Knoten pack_center, pack_sack.
Aufruf: blender --background --python npfun.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from trainkit import *

reset()
random.seed(612)
materials(['paint', 'window', 'shine', 'fairy'])

PX = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # Umriss (y, z), Dicke längs X
REDW, CREAM_W, GREEN_W, SNOWB = '#a8282e', '#f3e6c8', '#2f6e4c', '#e9f1ff'
BULBS = ['#ff5a4a', '#ffd25a', '#5ad2ff', '#7dff8a', '#ff8ad8']


def planks(b, x0, x1, y0, y1, z0, z1, cols, w=0.3, along='x'):
    """Senkrechte Bretter mit schmalen Fugen."""
    lo, hi = (x0, x1) if along == 'x' else (y0, y1)
    n = max(1, int(round((hi - lo) / w))); s = (hi - lo) / n
    for i in range(n):
        a, e = lo + i * s + 0.008, lo + (i + 1) * s - 0.008
        if along == 'x': span_box(b, a, e, y0, y1, z0, z1, random.choice(cols), noise=0.06)
        else: span_box(b, x0, x1, a, e, z0, z1, random.choice(cols), noise=0.06)


def envelope(b, x, y, z, w=0.28, M=None, seal='#b3202a'):
    """Briefumschlag, flach liegend (Oberseite +Z)."""
    h = w * 0.66
    b.box((x, y, z), (w, h, 0.012), '#fbf4e2', M=M)
    for s in (-1, 1):
        b.box((x + s * w * 0.23, y + h * 0.2, z + 0.008), (w * 0.56, 0.008, 0.003), '#c9b88f', rot=R(-s * 33, 'Z'), M=M)
    b.cyl((x, y - 0.005, z + 0.012), w * 0.09, 0.008, seal, seg=10, M=M)


def post():
    p = root('np_post'); b = B()
    X, Y, EAV, RID = 1.75, 1.15, 2.55, 3.6
    reds = [REDW, '#b22f33', '#9e2329']
    # Fundament und Podest innen
    span_box(b, -X - 0.12, X + 0.12, -Y - 0.12, Y + 0.12, 0, 0.12, '#6d7280', noise=0.04)
    span_box(b, -X + 0.1, X - 0.1, -Y + 0.45, Y - 0.1, 0.12, 0.35, '#8a5a32', noise=0.04)
    # Rück- und Seitenwände, vorn unten die Theke
    planks(b, -X, X, Y - 0.12, Y, 0.12, EAV, reds)
    for s in (-1, 1):
        planks(b, s * X - 0.06, s * X + 0.06, -Y, Y, 0.12, EAV, reds, along='y')
    planks(b, -X, X, -Y, -Y + 0.1, 0.12, 0.84, [GREEN_W, '#2a6446', '#357a55'], w=0.28)
    span_box(b, -X - 0.12, X + 0.12, -Y - 0.28, -Y + 0.28, 0.84, 0.93, '#b07a46', ch=0.025)
    span_box(b, -X - 0.1, X + 0.1, -Y - 0.06, -Y + 0.02, 0.2, 0.28, CREAM_W)
    # Innenwand: helles Holz mit Postfächern
    planks(b, -X + 0.06, X - 0.06, Y - 0.15, Y - 0.13, 0.35, EAV, ['#c89a64', '#bf9058', '#d0a46e'], w=0.35)
    for k in range(5):
        x = -1.35 + k * 0.54
        span_box(b, x, x + 0.5, Y - 0.34, Y - 0.15, 1.0, 1.04, '#6a4326');
    for z in (1.38, 1.76):
        span_box(b, -1.38, 1.38, Y - 0.34, Y - 0.15, z, z + 0.035, '#6a4326')
    for k in range(6):
        x = -1.37 + k * 0.54
        span_box(b, x - 0.02, x + 0.02, Y - 0.34, Y - 0.15, 1.0, 2.12, '#6a4326')
    span_box(b, -1.38, 1.38, Y - 0.34, Y - 0.15, 2.1, 2.14, '#6a4326')
    for k in range(5):
        for j, z in enumerate((1.05, 1.42, 1.8)):
            if random.random() < 0.8:
                for i in range(random.randint(1, 4)):
                    b.box((-1.18 + k * 0.54 + i * 0.07, Y - 0.24, z + 0.13), (0.03, 0.17, 0.24 - i * 0.015), random.choice(['#fbf4e2', '#f3e6c8', '#eef4ff', '#f6d9d2']), rot=R(random.uniform(-10, 10), 'Y'))
    # Eckpfosten weiß-rot geringelt
    for sx in (-1, 1):
        for k in range(12):
            b.cyl((sx * (X + 0.02), -Y - 0.02, 0.12 + (k + 0.5) * (EAV - 0.12) / 12), 0.085, (EAV - 0.12) / 12, '#c4262e' if k % 2 else '#f6f4ee', seg=10)
    # Giebel und Dach mit Schnee
    for s in (-1, 1):
        b.prism([(-Y, EAV), (Y, EAV), (0, RID)], s * X - 0.06, s * X + 0.06, REDW, M=PX)
    over = 0.42; run = Y + over; a = math.atan2(RID - EAV, Y); L = run / math.cos(a)
    for s in (-1, 1):
        yc, zc = s * run / 2, RID - math.tan(a) * run / 2
        rot = R(math.degrees(-s * a), 'X')
        b.box((0, yc, zc + 0.06), (2 * X + 0.55, L, 0.1), '#5a3a2a', rot=rot)
    snow_roof(b, -X, X, Y, EAV + 0.03, RID + 0.03, over=0.36, th=0.34, seed=4, ny=20)
    fir_garland(b, [(-1.62, -Y - 0.32, 0.8), (-0.8, -Y - 0.34, 0.62), (0, -Y - 0.32, 0.8), (0.8, -Y - 0.34, 0.62), (1.62, -Y - 0.32, 0.8)], 0.075, 0.3, 6)
    for k in range(22):   # Eiszapfen vorn
        x = -X - 0.2 + k * (2 * X + 0.4) / 21
        h = random.uniform(0.07, 0.2)
        b.lathe([(0.0, -h), (0.022, 0.0)], '#d6ecff', seg=5, M=T(x, -run + 0.02, RID - math.tan(a) * run + 0.04))
    # Schild
    SZ = 2.5
    b.box((0, -run - 0.03, SZ), (2.35, 0.09, 0.62), GOLD, ch=0.03)
    b.box((0, -run - 0.07, SZ), (2.22, 0.06, 0.5), '#1d2a5a', ch=0.02)
    text(b, 'POSTAMT', 0.3, (0.12, -run - 0.105, SZ + 0.07), col='#ffd25a', maxw=1.6, bold=0.025)
    text(b, 'am Nordpol', 0.15, (0.12, -run - 0.105, SZ - 0.16), col='#fff3dc', maxw=1.5)
    envelope(b, 0, 0, 0, 0.34, M=T(-0.86, -run - 0.11, SZ) @ R(90, 'X'))
    # Lichterkette unter der Traufe
    n = 15
    pts = [(-X - 0.15 + k * (2 * X + 0.3) / (n - 1), -run + 0.1, 2.17 - 0.11 * math.sin(math.pi * (k % 5) / 5)) for k in range(n)]
    b.tube(pts, 0.012, '#1d2a1d', seg=3, caps=False)
    for k, q in enumerate(pts):
        b.ell((q[0], q[1], q[2] - 0.045), (0.035, 0.035, 0.048), BULBS[k % 5], m='fairy', seg=5, rings=3)
    # Auf der Theke: Stempelkissen, Briefwaage, Tintenfass, Klingel
    b.box((0.55, -Y - 0.06, 0.945), (0.26, 0.18, 0.035), '#2a2a33', ch=0.008)
    b.box((0.55, -Y - 0.06, 0.968), (0.2, 0.12, 0.012), '#7a1a22')
    b.cyl((1.25, -Y, 0.955), 0.13, 0.05, '#c99432', seg=14)
    b.cyl((1.25, -Y, 1.05), 0.025, 0.16, '#c99432', seg=8)
    b.cyl((1.25, -Y, 1.14), 0.14, 0.02, '#e8b13a', seg=16)
    envelope(b, 1.25, -Y, 1.165, 0.2)
    b.cyl((-1.35, -Y - 0.05, 0.99), 0.07, 0.12, '#1d2a5a', seg=10)
    b.tube([(-1.35, -Y - 0.05, 1.02), (-1.27, -Y - 0.03, 1.26), (-1.16, -Y, 1.4)], 0.012, '#f4f1e8', seg=4)
    b.ell((-1.2, -Y - 0.01, 1.34), (0.1, 0.012, 0.04), '#f4f1e8', seg=8, rings=4, rot=R(-52, 'Y'))
    b.lathe([(0.09, 0.0), (0.085, 0.02), (0.05, 0.075), (0.015, 0.09)], '#e8b13a', seg=14, M=T(-0.95, -Y - 0.08, 0.93))
    b.ell((-0.95, -Y - 0.08, 1.03), (0.02, 0.02, 0.02), '#c99432', seg=6, rings=4)
    # Postsäcke vor dem Haus, Briefe quellen heraus
    for (x, y, s) in ((-2.25, -0.75, 1.0), (-2.2, 0.0, 0.8)):
        b.ell((x, y, 0.3 * s), (0.34 * s, 0.32 * s, 0.34 * s), '#b08a5a', seg=12, rings=8, noise=0.04)
        b.lathe([(0.2 * s, 0.52 * s), (0.11 * s, 0.64 * s), (0.17 * s, 0.76 * s)], '#a07c4e', seg=10, M=T(x, y, 0))
        b.cyl((x, y, 0.64 * s), 0.13 * s, 0.045, '#c4262e', seg=10)
        for k in range(4):
            envelope(b, 0, 0, 0, 0.24 * s, M=T(x + random.uniform(-0.09, 0.09), y + random.uniform(-0.09, 0.09), 0.75 * s) @ R(random.uniform(-60, 60), 'Z') @ R(random.uniform(-70, 70), 'X'))
    envelope(b, 0, 0, 0, 0.26, M=T(-2.05, -1.2, 0.03) @ R(25, 'Z'))
    # roter Briefkasten rechts
    bx, by = 2.2, -0.8
    b.cyl((bx, by, 0.06), 0.3, 0.12, '#2a2a33', seg=16)
    b.cyl((bx, by, 0.62), 0.24, 1.0, '#b3202a', seg=18)
    b.ell((bx, by, 1.12), (0.27, 0.27, 0.17), '#c4262e', seg=18, rings=8)
    b.cyl((bx, by, 1.1), 0.27, 0.05, '#e8b13a', seg=18)
    b.box((bx, by - 0.235, 0.9), (0.22, 0.04, 0.035), '#1b1b22')
    b.box((bx, by - 0.24, 0.68), (0.2, 0.02, 0.14), '#fbf4e2')
    b.ell((bx, by, 1.31), (0.2, 0.2, 0.08), SNOWB, seg=12, rings=5)
    b.obj('np_post_body', parent=p)
    # Stempel (eigenes Netz, Ursprung unten Mitte)
    s = B()
    s.box((0.2, -Y - 0.06, 0.955), (0.15, 0.1, 0.045), '#7a5230', ch=0.012)
    s.cyl((0.2, -Y - 0.06, 1.02), 0.026, 0.09, '#8a5a32', seg=8)
    s.ell((0.2, -Y - 0.06, 1.085), (0.048, 0.048, 0.04), '#b07a46', seg=10, rings=6)
    s.obj('post_stamp', pivot=(0.2, -Y - 0.06, 0.93), parent=p)
    empty('post_letters', (-0.4, -Y - 0.04, 0.935), p)
    empty('post_lamp', (0, -run + 0.1, 2.0), p)


def book():
    p = root('np_book'); b = B()
    b.ell((0, 0, 0), (0.95, 0.8, 0.14), SNOWB, seg=18, rings=5)
    b.lathe([(0.34, 0.0), (0.34, 0.09), (0.2, 0.13), (0.11, 0.24), (0.09, 0.55), (0.14, 0.66), (0.1, 0.74), (0.12, 0.86)], '#6a4326', seg=14)
    for z in (0.12, 0.66):
        b.cyl((0, 0, z), 0.16 if z > 0.5 else 0.22, 0.025, GOLD, seg=14)
    M = T(0, 0, 0.98) @ R(30, 'X')          # Pultplatte nach vorn geneigt
    b.box((0, 0, 0), (1.0, 0.66, 0.07), '#7c4f2b', ch=0.02, M=M)
    b.box((0, -0.34, 0.05), (1.0, 0.05, 0.07), '#b07a46', ch=0.012, M=M)
    # Einband golden, Seiten leicht gewölbt, Schriftzeilen
    b.box((0, 0.005, 0.052), (0.92, 0.6, 0.035), '#c99432', ch=0.012, M=M)
    for s in (-1, 1):
        b.box((s * 0.218, 0.01, 0.087), (0.42, 0.54, 0.036), '#fdf6e4', ch=0.014, rot=R(s * 2.5, 'Y'), M=M)
        for k in range(8):
            w = random.uniform(0.22, 0.33)
            b.box((s * 0.218 - (0.33 - w) / 2, 0.2 - k * 0.055, 0.1095), (w, 0.011, 0.004), '#a8791f', M=M)
        for sy in (-1, 1):
            b.box((s * 0.43, sy * 0.275, 0.066), (0.08, 0.075, 0.045), GOLD, ch=0.012, M=M)
    b.box((0, 0.01, 0.1), (0.018, 0.54, 0.012), '#d9c08f', M=M)
    b.box((0.05, -0.14, 0.115), (0.04, 0.4, 0.006), '#b3202a', M=M)
    b.box((0.05, -0.4, 0.07), (0.04, 0.008, 0.14), '#b3202a', M=M)
    st = [(math.cos(math.radians(90 + i * 36)) * (0.05 if i % 2 == 0 else 0.022), math.sin(math.radians(90 + i * 36)) * (0.05 if i % 2 == 0 else 0.022)) for i in range(10)]
    b.prism(st, 0.106, 0.116, '#ffd25a', m='shine', M=M @ T(-0.218, 0.2, 0.005))
    # Tintenfass mit goldener Feder, zwei Kerzen, Stechpalme
    b.cyl((0.6, 0.1, 0.92), 0.012, 0.012, '#2a2a33', seg=6)
    b.box((0.52, 0.08, 0.86), (0.2, 0.14, 0.03), '#7c4f2b', ch=0.008)
    b.cyl((0.56, 0.08, 0.92), 0.055, 0.09, '#1d2a5a', seg=10)
    b.tube([(0.56, 0.08, 0.95), (0.62, 0.1, 1.2), (0.7, 0.13, 1.36)], 0.01, '#ffd25a', seg=4)
    b.ell((0.66, 0.115, 1.28), (0.1, 0.01, 0.036), '#ffd25a', seg=8, rings=4, rot=R(-60, 'Y'))
    b.box((-0.53, 0.08, 0.86), (0.2, 0.14, 0.03), '#7c4f2b', ch=0.008)
    for x, h in ((-0.57, 0.2), (-0.49, 0.13)):
        b.cyl((x, 0.08, 0.875 + h / 2), 0.025, h, '#fbf4e2', seg=8)
        b.ell((x, 0.08, 0.9 + h), (0.016, 0.016, 0.035), '#ffd25a', m='shine', seg=6, rings=5)
    for k in range(7):
        a = k / 7 * 6.283
        b.ell((math.cos(a) * 0.15, math.sin(a) * 0.15, 0.82), (0.1, 0.045, 0.014), '#1d5a3c', seg=8, rings=3, rot=R(math.degrees(a), 'Z'))
    for k in range(5):
        a = k / 5 * 6.283 + 0.4
        b.ell((math.cos(a) * 0.14, math.sin(a) * 0.14, 0.845), (0.026, 0.026, 0.026), '#c4262e', seg=6, rings=4)
    b.obj('np_book_body', parent=p)
    empty('book_top', (0, 0, 1.12), p)


def pack():
    p = root('np_pack'); b = B()
    # Tisch mit Tuch
    span_box(b, -1.3, 1.3, -0.6, 0.6, 0.8, 0.88, '#b07a46', ch=0.02, noise=0.03)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((sx * 1.17, sy * 0.47, 0.4), 0.065, 0.8, '#6a4326', seg=10)
    span_box(b, -1.2, 1.2, -0.5, 0.5, 0.24, 0.29, '#7a5230')
    span_box(b, -0.62, 0.62, -0.62, 0.4, 0.88, 0.9, '#2d6e4a', ch=0.006)
    for s in (-1, 1):
        span_box(b, s * 0.55 - 0.012, s * 0.55 + 0.012, -0.62, 0.4, 0.9, 0.903, GOLD)
    span_box(b, -0.62, 0.62, -0.625, -0.605, 0.66, 0.9, '#2d6e4a')
    for k in range(9):
        b.ell((-0.55 + k * 0.1375, -0.63, 0.655), (0.025, 0.012, 0.025), GOLD, seg=6, rings=4)
    # Papierrollen hinten im Gestell
    for s in (-1, 1):
        span_box(b, s * 1.24 - 0.03, s * 1.24 + 0.03, 0.46, 0.56, 0.88, 1.52, '#6a4326')
    for k, (z, col, dot) in enumerate(((1.04, '#b3202a', '#ffd25a'), (1.24, '#2d6e4a', '#f4f1e8'), (1.44, '#2f5fa8', '#d6ecff'))):
        b.cyl((0, 0.51, z), 0.012, 2.5, '#6a4326', seg=6, rot=R(90, 'Y'))
        b.cyl((-0.05 + k * 0.06, 0.51, z), 0.08, 2.05, col, seg=14, rot=R(90, 'Y'))
        for i in range(12):
            b.ell((-0.93 + i * 0.17 + k * 0.05, 0.431, z + (0.03 if i % 2 else -0.025)), (0.02, 0.008, 0.02), dot, seg=6, rings=4)
    # Bandspulen links, Schere, Anhänger, Schleifen
    for k, c in enumerate(('#ffd25a', '#f4f1e8', '#c4262e', '#2d8a5a')):
        x, y = -1.08 + (k % 2) * 0.22, -0.22 + (k // 2) * 0.28
        b.cyl((x, y, 0.89), 0.085, 0.016, '#7c4f2b', seg=14)
        b.cyl((x, y, 0.94), 0.072, 0.085, c, seg=14)
        b.cyl((x, y, 0.99), 0.085, 0.016, '#7c4f2b', seg=14)
        b.ell((x, y, 1.0), (0.02, 0.02, 0.012), '#2a2a33', seg=6, rings=4)
    for s in (-1, 1):
        b.box((0.9, -0.3, 0.893), (0.3, 0.024, 0.01), STEEL, rot=R(s * 14, 'Z'))
        b.tube([(0.74 + math.cos(a) * 0.04, -0.3 - s * 0.075 + math.sin(a) * 0.04, 0.895) for a in [2 * math.pi * i / 10 for i in range(10)]], 0.011, '#c4262e', seg=4, cyclic=True)
    for k in range(4):
        b.box((0.82 + k * 0.045, 0.1 + k * 0.03, 0.89 + k * 0.004), (0.2, 0.12, 0.004), '#fbf4e2', rot=R(-20 + k * 14, 'Z'))
    for (x, y, c) in ((1.12, -0.12, '#ffd25a'), (0.76, 0.22, '#c4262e')):
        for s in (-1, 1):
            b.ell((x + s * 0.05, y, 0.91), (0.052, 0.032, 0.024), c, seg=8, rings=4, rot=R(s * 20, 'Y'))
        b.ell((x, y, 0.915), (0.024, 0.024, 0.022), c, seg=6, rings=4)
    # unter dem Tisch: fertige Päckchen
    for k in range(6):
        s = random.uniform(0.22, 0.34)
        c = random.choice(['#b3202a', '#2f5fa8', GOLD, '#2d8a5a', '#c2587a'])
        x = -0.95 + k * 0.37
        b.box((x, random.uniform(-0.15, 0.2), 0.29 + s / 2), (s, s, s), c, ch=0.015)
    # Geschenkesack rechts neben dem Tisch (offen)
    sx = 1.85
    b.ell((sx, 0, 0.36), (0.44, 0.42, 0.4), '#8e1d26', seg=16, rings=10, noise=0.03)
    b.lathe([(0.36, 0.5), (0.3, 0.72), (0.38, 0.92)], '#8e1d26', seg=16, M=T(sx, 0, 0))
    b.lathe([(0.36, 0.92), (0.27, 0.74)], '#5a1016', seg=16, M=T(sx, 0, 0))
    b.tube([(sx + math.cos(a) * 0.385, math.sin(a) * 0.385, 0.92) for a in [2 * math.pi * i / 20 for i in range(20)]], 0.035, '#f4f1e8', seg=6, cyclic=True)
    b.tube([(sx + math.cos(a) * 0.31, math.sin(a) * 0.31, 0.72) for a in [2 * math.pi * i / 20 for i in range(20)]], 0.022, GOLD, seg=5, cyclic=True)
    for k in range(4):
        b.box((sx + random.uniform(-0.17, 0.17), random.uniform(-0.15, 0.15), 0.8), (0.2, 0.2, 0.2), ['#2f5fa8', GOLD, '#2d8a5a', '#c2587a'][k], ch=0.012, rot=R(random.uniform(0, 80), 'Z'))
    b.obj('np_pack_body', parent=p)
    empty('pack_center', (0, -0.1, 0.9), p)
    empty('pack_sack', (sx, 0, 0.95), p)


post(); book(); pack()
report('npfun')
export_q('npfun')
if os.environ.get('PREVIEW'):
    for n, x in (('np_post', -3.4), ('np_book', 0.2), ('np_pack', 3.4)):
        bpy.data.objects[n].location = (x, 0, 0)
    preview('npfun', cam=(0.2, -9.5, 3.8), target=(0, 0, 1.1), views=1, size=1000)
