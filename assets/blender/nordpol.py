"""Nordpol (Finale des PolarXpress) -> public/models/nordpol.glb: Bahnhof „Nordpol“, Weihnachtswerkstatt (begehbare Halle mit Förderband,
Werkbänken, Spielzeugmaschine), der Nordpol selbst (rot-weiß gestreifter Pfahl mit Wegweisern), großer Weihnachtsbaum, Wichtelhaus,
Laterne, Schlitten des Weihnachtsmanns (leerer Sitz), Spielzeug fürs Förderband, Futterkrippe und das silberne Glöckchen.

Maße in three.js: Y oben, +Z vorne, +X bleibt +X (Blender: vorne -Y, oben Z). Wurzelknoten (eindeutige Namen):
  np_station  – Ursprung Bahnsteigkante (Gleisseite) Mitte am Boden; Bahnsteig x -16..12, z -4..0 (three), Oberkante y = 0,35,
                Gleismitte bei z = +1,8. Knoten st_lamp_1..3 (Lichtschein).
  np_workshop – Ursprung Hallenmitte am Boden, Tor (8 m breit) vorn (+Z). Halle x ±11, z ±6,5, Traufe 5,5, First 9.
                Knoten ws_smoke (Schornstein), ws_light_1..3 (Lampen innen), ws_belt (Förderband-Oberkante, Anfang/Ende in x ±8).
  np_pole     – Ursprung Boden; Knoten pole_top (Goldkugel).
  np_tree     – Ursprung Boden, 11 m hoch; Material 'fairy' = Lichter, Knoten tree_star.
  np_cottage  – Wichtelhaus, Tür vorn (+Z).   np_lamp – Laternenmast 3,2 m, Knoten lamp_glow.
  np_sleigh   – Schlitten, Fahrtrichtung +Z, Knoten sl_seat (Sitzfläche Mitte), sl_reins (Deichselspitze).
  np_trough   – Futterkrippe mit Heu.   toy_teddy, toy_train, toy_drum, toy_box, toy_horse – Spielzeug (Ursprung unten Mitte).
  np_bell     – silbernes Glöckchen (Ursprung Öse oben), Material 'silver'.
Materialien: 'paint' (Vertexfarben), 'window' (warm leuchtend), 'shine' (immer hell), 'fairy' (Lichterkette), 'silver'.
Aufruf: blender --background --python nordpol.py   (PREVIEW=1 für Vorschaubilder)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from trainkit import *

reset()
random.seed(2412)
materials(['paint', 'window', 'shine', 'fairy'])
mat('silver', '#e4eaf2', 0.25)

PX = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # Umriss (y, z), Dicke längs X: prism(poly, x0, x1, M=PX)
REDW, REDW_D, CREAM_W, ROOF, ROOF_D = '#a8282e', '#7e1a20', '#f3e6c8', '#5a3a2a', '#3e281c'
GREEN_W, SNOWB = '#2f6e4c', '#e9f1ff'


def circle(n, r, cx=0.0, cy=0.0):
    return [(cx + math.cos(2 * math.pi * i / n) * r, cy + math.sin(2 * math.pi * i / n) * r) for i in range(n)]


def star(r, ri, n=5):
    return [(math.cos(math.radians(90 + i * 180 / n)) * (r if i % 2 == 0 else ri), math.sin(math.radians(90 + i * 180 / n)) * (r if i % 2 == 0 else ri)) for i in range(2 * n)]


def seam_depth(d):
    """(Versatz, Dicke) des Fugenbretts in einer d dicken Bretterwand. Es darf mit keiner Brettfläche in einer Ebene liegen, sonst flimmert
    die Wand: bei dünner Verkleidung liegt es mittig (beide Seiten zurückgesetzt), bei dicken Wänden 3 cm hinter der Vorderfläche."""
    return (d / 2, d / 3) if d < 0.05 else (d / 2 + 0.01, d - 0.04)


def boards_x(b, x0, x1, z0, z1, y, d, cols, w=0.32, seam='#3a1610'):
    """Senkrechte Bretter einer Wand längs X (Vorderfläche bei y, Dicke d nach +Y)."""
    n = max(1, int(round((x1 - x0) / w))); ww = (x1 - x0) / n
    for i in range(n):
        b.box((x0 + ww * (i + 0.5), y + d / 2, (z0 + z1) / 2), (ww - 0.025, d, z1 - z0), random.choice(cols), noise=0.05)
    off, t = seam_depth(d)
    b.box(((x0 + x1) / 2, y + off, (z0 + z1) / 2), (x1 - x0 - 0.004, t, z1 - z0 - 0.004), seam)   # Fugen dahinter


def boards_y(b, y0, y1, z0, z1, x, d, cols, w=0.32, seam='#3a1610'):
    """Senkrechte Bretter einer Wand längs Y (Außenfläche bei x, Dicke d nach innen = -sign(x))."""
    n = max(1, int(round((y1 - y0) / w))); ww = (y1 - y0) / n; s = -1 if x > 0 else 1
    for i in range(n):
        b.box((x + s * d / 2, y0 + ww * (i + 0.5), (z0 + z1) / 2), (d, ww - 0.025, z1 - z0), random.choice(cols), noise=0.05)
    off, t = seam_depth(d)
    b.box((x + s * off, (y0 + y1) / 2, (z0 + z1) / 2), (t, y1 - y0 - 0.004, z1 - z0 - 0.004), seam)


def gable(b, x0, x1, half, z0, z1, col):
    """Dreieckiger Giebel zwischen x0 und x1 (Dicke), Breite ±half in Y, von z0 (Traufe) bis z1 (First)."""
    vs = [(x0, -half, z0), (x0, half, z0), (x0, 0, z1), (x1, -half, z0), (x1, half, z0), (x1, 0, z1)]
    fs = [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
    b.add(vs, fs, col, noise=0.04)


def roof(b, x0, x1, half, z0, z1, over=0.7, th=0.28, snow=0.32, under=ROOF_D, icicles=0, yc=0.0):
    """Satteldach längs X: zwei Platten vom First (yc, z1) zur Traufe (yc ± half, z0), je um over überstehend, Schneehaube obenauf."""
    dz = z1 - z0; Ls = math.hypot(half, dz); L = Ls + over; ang = math.degrees(math.atan2(dz, half)); xc = (x0 + x1) / 2
    for s in (-1, 1):
        k = (L / 2) / Ls
        M = T(xc, yc + s * half * k, z1 - dz * k) @ R(-s * ang, 'X')   # lokal +Y längs der Schräge, +Z nach außen
        b.box((0, 0, 0), (x1 - x0 + 2 * over, L, th), under, M=M, noise=0.05)
        b.box((0, 0, th / 2 + snow / 2 - 0.02), (x1 - x0 + 2 * over + 0.12, L + 0.1, snow), SNOWB, M=M, ch=0.08)
        for i in range(icicles):
            x = x0 - over + (x1 - x0 + 2 * over) * (i + random.uniform(0.2, 0.8)) / icicles
            e = M @ Vector((x - xc, s * (L / 2 - 0.08), -th / 2))
            ln = random.uniform(0.12, 0.35)
            b.cyl((e.x, e.y, e.z - ln / 2), 0.003, ln, '#d6ecff', seg=4, r2=0.035, caps=False)
    b.cyl((xc, yc, z1 + th * 0.55), 0.2, x1 - x0 + 2 * over, SNOWB, seg=8, rot=R(90, 'Y'))   # Schneewulst auf dem First


def lantern(b, x, y, z, s=1.0):
    """Kleine Laterne (Glas leuchtet), Unterkante bei z."""
    b.box((x, y, z + 0.02 * s), (0.22 * s, 0.22 * s, 0.04 * s), IRON)
    b.box((x, y, z + 0.17 * s), (0.17 * s, 0.17 * s, 0.26 * s), '#ffcf7a', m='shine')
    for dx in (-1, 1):
        for dy in (-1, 1):
            b.box((x + dx * 0.095 * s, y + dy * 0.095 * s, z + 0.17 * s), (0.03 * s, 0.03 * s, 0.3 * s), IRON)
    b.cyl((x, y, z + 0.36 * s), 0.16 * s, 0.12 * s, IRON, seg=4, r2=0.02 * s, smooth=False, rot=R(45, 'Z'))
    b.cyl((x, y, z + 0.38 * s), 0.12 * s, 0.05 * s, SNOW, seg=8, r2=0.03, smooth=True)


def fairy_line(b, pts, n, r=0.045):
    """Lichterkette: Kabel und bunte Lämpchen (Material 'fairy', Farbe als Vertexfarbe)."""
    P = [Vector(p) for p in pts]
    L = [0.0]
    for i in range(1, len(P)): L.append(L[-1] + (P[i] - P[i - 1]).length)
    cols = ['#ff5a4a', '#ffd25a', '#5ad2ff', '#7dff8a', '#ff8ad8']
    for k in range(n):
        s = L[-1] * (k + 0.5) / n; i = 1
        while i < len(L) - 1 and L[i] < s: i += 1
        t = (s - L[i - 1]) / max(1e-6, L[i] - L[i - 1]); q = P[i - 1].lerp(P[i], t)
        b.ell((q.x, q.y, q.z - 0.04), (r, r, r * 1.3), cols[k % len(cols)], m='fairy', seg=5, rings=3)
    b.tube([tuple(p) for p in P], 0.012, '#1d2a1d', seg=3, caps=False)


# =====================================================================================================================
#  Bahnhof Nordpol: Bahnsteig, Dach, Schild, Häuschen
# =====================================================================================================================
def station():
    st = root('np_station')
    b = B()
    X0, X1, D, H = -16, 12, 4.0, 0.35
    # Bahnsteig: Bohlen, Kante mit weißer Linie, verschneite Ränder
    span_box(b, X0, X1, 0.0, D, 0, H - 0.06, '#7d828f', noise=0.03)
    n = int((X1 - X0) / 0.34)
    for i in range(n):
        x = X0 + (X1 - X0) * (i + 0.5) / n
        b.box((x, D / 2, H - 0.03), ((X1 - X0) / n - 0.02, D, 0.06), random.choice(['#8a5a32', '#7c4f2b', '#94643a', '#835530']), noise=0.06)
    span_box(b, X0, X1, 0.12, 0.26, H, H + 0.006, '#f4f1e8')
    for x0, x1 in ((X0 - 0.3, X1 + 0.3),):
        span_box(b, x0, x1, D - 0.15, D + 0.25, H - 0.05, H + 0.07, SNOW, ch=0.05)
    for x in (X0, X1):
        b.ell((x, D / 2, H - 0.05), (0.5, D / 2 + 0.25, 0.22), SNOW, seg=10, rings=5)
    # Stufen zur Dorfseite (Mitte)
    for k, (y0, y1, z) in enumerate(((D, D + 0.45, 0.23), (D + 0.45, D + 0.9, 0.12))):
        span_box(b, -3.2, 3.2, y0, y1, 0, z, '#8a5a32', noise=0.05)
        span_box(b, -3.2, 3.2, y0 + 0.02, y1 - 0.02, z, z + 0.04, SNOW)
    # Bahnsteigdach: Pfosten, Pultdach mit Schnee und Lichterkette
    for x in (-10, -4, 2, 8):
        b.cyl((x, D - 0.5, H + 1.65), 0.09, 3.3, '#5a3420', seg=8)
        b.box((x, D - 0.9, H + 3.0), (0.12, 0.8, 0.12), '#5a3420', rot=R(-35, 'X'))
    span_box(b, -11, 9, 0.3, D + 0.1, H + 3.25, H + 3.4, '#6b3b22', noise=0.04)
    span_box(b, -11.1, 9.1, 0.25, D + 0.15, H + 3.4, H + 3.62, SNOWB, ch=0.08)
    span_box(b, -11, 9, 0.28, 0.36, H + 2.95, H + 3.25, REDW)   # Stirnbrett
    for x in range(-10, 9, 2):
        b.box((x + 0.5, 0.3, H + 3.17), (0.6, 0.06, 0.06), GOLD)
    fairy_line(b, [(-10.8, 0.25, H + 2.95), (-6, 0.22, H + 2.7), (-1, 0.22, H + 2.95), (4, 0.22, H + 2.7), (8.8, 0.25, H + 2.95)], 26)
    # Schild NORDPOL unter dem Dach (zum Gleis) und auf der Rückseite (zum Dorfplatz)
    b.box((-1, 0.55, H + 2.45), (5.2, 0.12, 0.95), '#1d2a5a', ch=0.04)
    b.box((-1, 0.55, H + 2.45), (5.4, 0.08, 1.1), GOLD, ch=0.03)
    for x in (-3.3, 1.3):
        b.cyl((x, 0.55, H + 3.0), 0.02, 0.32, IRON, seg=4)
    text(b, 'NORDPOL', 0.62, (-1, 0.48, H + 2.45), col='#ffd25a', face='-y', maxw=4.6, bold=0.02)
    text(b, 'NORDPOL', 0.62, (-1, 0.62, H + 2.45), col='#ffd25a', face='+y', maxw=4.6, bold=0.02)
    # Häuschen am Westende (hinter dem Bahnsteig): Fahrkarten- und Postschalter
    hx0, hx1, hy0, hy1 = -15.6, -11.2, D + 0.4, D + 4.0
    boards_x(b, hx0, hx1, 0, 2.7, hy0, 0.12, [GREEN_W, '#2a6446', '#347a54'])
    boards_x(b, hx0, hx1, 0, 2.7, hy1 - 0.12, 0.12, [GREEN_W, '#2a6446'])
    boards_y(b, hy0, hy1, 0, 2.7, hx0, 0.12, [GREEN_W, '#2a6446'])
    boards_y(b, hy0, hy1, 0, 2.7, hx1, 0.12, [GREEN_W, '#2a6446'])
    b.box(((hx0 + hx1) / 2 + 0.6, hy0 - 0.02, 1.45), (1.3, 0.05, 0.9), '#ffcf7a', m='window')
    b.box(((hx0 + hx1) / 2 + 0.6, hy0 - 0.05, 1.45), (1.45, 0.04, 0.08), CREAM_W)
    b.box(((hx0 + hx1) / 2 - 1.2, hy0 - 0.02, 1.0), (0.85, 0.05, 1.95), '#5a3420')
    b.box(((hx0 + hx1) / 2 - 1.2, hy0 - 0.04, 1.0), (0.95, 0.04, 2.05), CREAM_W)
    for gx0, gx1 in ((hx0 - 0.02, hx0 + 0.12), (hx1 - 0.12, hx1 + 0.02)):
        gb = B(); gable(gb, gx0, gx1, (hy1 - hy0) / 2, 2.7, 3.9, GREEN_W)
        b.add(gb.v, gb.f, GREEN_W, M=T(0, (hy0 + hy1) / 2, 0))
    roof(b, hx0, hx1, (hy1 - hy0) / 2, 2.7, 3.9, over=0.4, icicles=8, yc=(hy0 + hy1) / 2)
    b.cyl((hx0 + 0.9, (hy0 + hy1) / 2 + 0.8, 3.9), 0.22, 1.4, '#7a3a2a', seg=6, smooth=False)
    # Bänke, Gepäck, Geschenke
    for x in (-7.0, 4.5):
        span_box(b, x - 0.9, x + 0.9, D - 1.1, D - 0.7, H + 0.42, H + 0.48, '#8a5a32')
        span_box(b, x - 0.9, x + 0.9, D - 0.72, D - 0.66, H + 0.48, H + 0.95, '#8a5a32')
        for dx in (-0.8, 0.8):
            span_box(b, x + dx - 0.04, x + dx + 0.04, D - 1.05, D - 0.7, H, H + 0.42, IRON)
    for i, (x, y, s, c) in enumerate(((10.2, 2.6, 0.5, RED), (10.8, 3.2, 0.38, '#2f6fb3'), (10.4, 3.3, 0.3, GOLD), (-13.6, 1.3, 0.45, '#2d8a5a'))):
        b.box((x, y, H + s / 2), (s, s, s), c, ch=0.02, rot=R(random.uniform(-20, 20), 'Z'))
        b.box((x, y, H + s / 2), (s + 0.01, s * 0.18, s + 0.01), CREAM_W, rot=R(0, 'Z'))
    b.ell((11.2, 1.6, H + 0.32), (0.32, 0.3, 0.36), '#b08a5a', seg=10, rings=6)   # Postsack
    b.ell((11.2, 1.6, H + 0.7), (0.08, 0.08, 0.06), '#8a6a3a', seg=6, rings=4)
    o = b.obj('np_station_body', parent=st)
    # Laternen am Bahnsteig
    lb = B()
    for i, x in enumerate((-13.0, -1.0, 10.0)):
        lb.cyl((x, D - 0.4, H + 1.2), 0.06, 2.4, IRON, seg=8)
        lb.box((x, D - 0.4, H + 2.42), (0.5, 0.06, 0.06), IRON)
        lantern(lb, x, D - 0.4, H + 2.45, 1.2)
        empty('st_lamp_%d' % (i + 1), (x, D - 0.4, H + 2.66), st)
    lb.obj('np_station_lamps', parent=st)


# =====================================================================================================================
#  Weihnachtswerkstatt: Halle mit großem Tor, innen Förderband, Spielzeugmaschine, Werkbänke, Regale
# =====================================================================================================================
def workshop():
    ws = root('np_workshop')
    b = B()
    X, Y, EAV, RID, TH = 11.0, 6.5, 5.5, 9.0, 0.35
    GX, GZ = 4.0, 4.6
    reds = [REDW, '#b22f33', '#9e2329', '#a92c30']
    # Fundament
    span_box(b, -X - 0.15, X + 0.15, -Y - 0.15, Y + 0.15, 0, 0.3, '#6d7280', noise=0.04)
    # Vorderwand (Blender -Y): Tor und zwei Fenster ausgespart
    holes = [(-GX, GX, 0.3, GZ), (-9.2, -6.2, 1.9, 3.7), (6.2, 9.2, 1.9, 3.7)]
    for f0, f1, z0, z1 in wall_cells(-X, X, 0.3, EAV, holes):
        boards_x(b, f0, f1, z0, z1, -Y, TH, reds)
    # Torbogen (halbrund über dem Tor) als Füllung, Torrahmen weiß
    arc = [(-GX, GZ)] + [(-GX * math.cos(math.pi * i / 12), GZ + 0.9 * math.sin(math.pi * i / 12)) for i in range(1, 12)] + [(GX, GZ)]
    for (xa, za), (xb, zb) in zip(arc, arc[1:]):
        b.add([(xa, -Y - 0.02, za), (xb, -Y - 0.02, zb), (xb, -Y - 0.02, EAV), (xa, -Y - 0.02, EAV)], [(0, 1, 2, 3)], CREAM_W)
    for s in (-1, 1):
        span_box(b, s * GX - 0.2, s * GX + 0.2, -Y - 0.08, -Y + TH + 0.05, 0.3, GZ, CREAM_W, noise=0.02)
    b.tube([(-GX - 0.1, -Y - 0.06, GZ)] + [(-(GX + 0.1) * math.cos(math.pi * i / 16), -Y - 0.06, GZ + 1.0 * math.sin(math.pi * i / 16)) for i in range(1, 16)] + [(GX + 0.1, -Y - 0.06, GZ)], 0.13, CREAM_W, seg=6)
    # offene Torflügel (nach außen aufgeklappt)
    for s in (-1, 1):
        x0 = s * GX
        M = T(x0, -Y - 0.1, 0.3) @ R(s * -100, 'Z')
        for k in range(6):
            b.box((s * (k + 0.5) * GX / 6 * 0.98, 0, GZ / 2), (GX / 6 - 0.04, 0.1, GZ - 0.1), random.choice([GREEN_W, '#2a6446']), M=M, noise=0.04)
        b.box((s * GX / 2, -0.07, GZ * 0.3), (GX * 0.95, 0.06, 0.14), CREAM_W, M=M)
        b.box((s * GX / 2, -0.07, GZ * 0.75), (GX * 0.95, 0.06, 0.14), CREAM_W, M=M)
        b.ell((s * GX * 0.5, -0.12, GZ * 0.55), (0.45, 0.06, 0.45), '#1d4f36', M=M, seg=10, rings=4)   # Kranz
        b.ell((s * GX * 0.5, -0.15, GZ * 0.4), (0.12, 0.05, 0.1), RED, M=M, seg=6, rings=4)
    # Fenster vorn (leuchtend, mit Sprossen und Rahmen)
    for x0, x1 in ((-9.2, -6.2), (6.2, 9.2)):
        span_box(b, x0, x1, -Y + 0.12, -Y + 0.16, 1.9, 3.7, '#ffcf7a', m='window')
        span_box(b, x0 - 0.12, x1 + 0.12, -Y - 0.06, -Y + 0.02, 1.78, 1.9, CREAM_W)
        span_box(b, x0 - 0.12, x1 + 0.12, -Y - 0.06, -Y + 0.02, 3.7, 3.82, CREAM_W)
        span_box(b, x0 - 0.12, x0, -Y - 0.06, -Y + 0.02, 1.9, 3.7, CREAM_W); span_box(b, x1, x1 + 0.12, -Y - 0.06, -Y + 0.02, 1.9, 3.7, CREAM_W)
        span_box(b, (x0 + x1) / 2 - 0.04, (x0 + x1) / 2 + 0.04, -Y + 0.08, -Y + 0.12, 1.9, 3.7, CREAM_W)
        span_box(b, x0, x1, -Y + 0.08, -Y + 0.12, 2.76, 2.84, CREAM_W)
        span_box(b, x0 - 0.2, x1 + 0.2, -Y - 0.35, -Y + 0.02, 1.62, 1.78, CREAM_W)
        span_box(b, x0 - 0.18, x1 + 0.18, -Y - 0.34, -Y - 0.02, 1.78, 1.92, SNOW, ch=0.04)
    # Rückwand, Seitenwände mit Fenstern, Giebel
    for f0, f1, z0, z1 in wall_cells(-X, X, 0.3, EAV, [(-7, -4, 2.2, 4.0), (4, 7, 2.2, 4.0)]):
        boards_x(b, f0, f1, z0, z1, Y - TH, TH, reds)
    for x0, x1 in ((-7, -4), (4, 7)):
        span_box(b, x0, x1, Y - TH / 2 - 0.02, Y - TH / 2 + 0.02, 2.2, 4.0, '#ffcf7a', m='window')
    for s in (-1, 1):
        for f0, f1, z0, z1 in wall_cells(-Y, Y, 0.3, EAV, [(-2.0, 2.0, 2.0, 3.8)]):
            boards_y(b, f0, f1, z0, z1, s * X, TH, reds)
        span_box(b, s * X - 0.2, s * X + 0.2, -2.0, 2.0, 2.0, 3.8, '#ffcf7a', m='window')
        gable(b, s * X - (TH if s > 0 else 0), s * X + (0 if s > 0 else TH), Y, EAV, RID, REDW)
        b.ell((s * (X + 0.05), 0, 7.0), (0.06, 0.9, 0.9), CREAM_W, seg=12, rings=6)   # Rundfenster im Giebel (Rahmen)
        b.ell((s * (X + 0.08), 0, 7.0), (0.05, 0.7, 0.7), '#ffcf7a', m='window', seg=12, rings=6)
    # Ecken weiß
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * X, sy * Y, EAV / 2), (0.5, 0.5, EAV), CREAM_W, noise=0.02)
    roof(b, -X, X, Y, EAV, RID, over=0.8, th=0.3, snow=0.38, icicles=26)
    # Schornstein
    b.box((6.5, 2.4, RID + 0.2), (1.1, 1.1, 3.4), '#8c3a2c', noise=0.05)
    b.box((6.5, 2.4, RID + 1.95), (1.35, 1.35, 0.25), '#6d7280')
    b.box((6.5, 2.4, RID + 2.12), (1.3, 1.3, 0.12), SNOW, ch=0.05)
    empty('ws_smoke', (6.5, 2.4, RID + 2.3), ws)
    # Schild über dem Tor: steht auf der Traufe vor dem Dach
    SZ = EAV + 1.3
    b.box((0, -Y - 0.35, SZ), (8.6, 0.18, 1.5), GREEN_W, ch=0.06)
    b.box((0, -Y - 0.3, SZ), (8.9, 0.14, 1.72), GOLD, ch=0.05)
    for x in (-3.6, 3.6):
        b.box((x, -Y - 0.2, SZ - 0.9), (0.14, 0.14, 0.9), '#5a3420')
    text(b, 'WERKSTATT', 0.72, (0, -Y - 0.45, SZ + 0.2), col='#ffd25a', face='-y', maxw=7.8, bold=0.02)
    text(b, 'des Weihnachtsmanns', 0.36, (0, -Y - 0.45, SZ - 0.45), col='#fff3dc', face='-y', maxw=7.4, bold=0.01)
    fairy_line(b, [(-X - 0.8, -Y - 1.15, EAV - 0.1)] + [(-X - 0.8 + (2 * X + 1.6) * k / 10, -Y - 1.1, EAV - 0.1 - (0.35 if k % 2 else 0)) for k in range(1, 10)] + [(X + 0.8, -Y - 1.15, EAV - 0.1)], 60)
    o = b.obj('np_workshop_shell', parent=ws)

    # ---------- innen ----------
    ib = B()
    # Dielenboden
    n = 44
    for i in range(n):
        x = -X + TH + (2 * X - 2 * TH) * (i + 0.5) / n
        ib.box((x, 0, 0.32), ((2 * X - 2 * TH) / n - 0.02, 2 * Y - 2 * TH, 0.04), random.choice(['#a77a4a', '#9a6e40', '#b08452', '#966a3c']), noise=0.05)
    # Innenverkleidung: helles Holz (Rückwand, Seitenwände, Vorderwand), Fenster ausgespart
    LIN = ['#c89a64', '#bf9058', '#d0a46e']
    for f0, f1, z0, z1 in wall_cells(-X + TH, X - TH, 0.34, EAV, [(-7, -4, 2.2, 4.0), (4, 7, 2.2, 4.0)]):
        boards_x(ib, f0, f1, z0, z1, Y - TH - 0.03, 0.03, LIN, w=0.7, seam='#7a5230')
    for f0, f1, z0, z1 in wall_cells(-X + TH, X - TH, 0.34, EAV, [(-GX - 0.2, GX + 0.2, 0.3, GZ), (-9.2, -6.2, 1.9, 3.7), (6.2, 9.2, 1.9, 3.7)]):
        boards_x(ib, f0, f1, z0, z1, -Y + TH, 0.03, LIN, w=0.7, seam='#7a5230')
    for s in (-1, 1):
        for f0, f1, z0, z1 in wall_cells(-Y + TH, Y - TH, 0.34, EAV, [(-2.0, 2.0, 2.0, 3.8)]):
            boards_y(ib, f0, f1, z0, z1, s * (X - TH), 0.03, LIN, w=0.7, seam='#7a5230')
    # Deckenbalken und Pfosten
    for x in (-7.3, -3.6, 0, 3.6, 7.3):
        span_box(ib, x - 0.15, x + 0.15, -Y + TH, Y - TH, EAV - 0.3, EAV, '#5a3420', noise=0.05)
    span_box(ib, -X + TH, X - TH, -0.15, 0.15, RID - 0.6, RID - 0.3, '#5a3420')
    # Förderband an der Rückwand (Blender y = +3.5 -> three z = -3.5), Oberkante 0.95
    BY, BZ = 3.4, 0.95
    span_box(ib, -8.2, 8.2, BY - 0.5, BY + 0.5, BZ - 0.1, BZ - 0.02, '#2a2a33')
    span_box(ib, -8.2, 8.2, BY - 0.48, BY + 0.48, BZ - 0.02, BZ, '#3a3d48')
    for s in (-1, 1):
        span_box(ib, -8.3, 8.3, BY + s * 0.52 - 0.04, BY + s * 0.52 + 0.04, BZ - 0.15, BZ + 0.12, GOLD)
    for x in range(-8, 9):
        ib.cyl((x, BY, BZ - 0.16), 0.08, 0.98, STEEL, seg=8, rot=R(90, 'X'))
    for x in (-7.8, -4, 0, 4, 7.8):
        for s in (-1, 1):
            span_box(ib, x - 0.06, x + 0.06, BY + s * 0.42 - 0.06, BY + s * 0.42 + 0.06, 0.3, BZ - 0.1, '#5a3420')
    empty('ws_belt', (-8.0, BY, BZ), ws)
    # Spielzeugmaschine am Westende: Kasten, Trichter, Zahnräder, Lämpchen, Rohr
    MX = -9.4
    ib.box((MX, BY - 0.2, 1.5), (1.8, 1.8, 2.4), '#2f6fb3', ch=0.08, noise=0.03)
    ib.box((MX, BY - 0.2, 2.75), (1.9, 1.9, 0.12), GOLD, ch=0.03)
    ib.lathe([(0.25, 2.8), (0.9, 3.7), (0.95, 3.75), (0.3, 2.85)], '#c0703e', seg=12, M=T(MX, BY - 0.2, 0))
    for (y, z, r, c) in ((BY - 1.12, 1.9, 0.45, RED), (BY - 1.12, 1.15, 0.3, GOLD), (BY - 1.12, 2.35, 0.22, '#2d8a5a')):
        g = 10
        poly = [(math.cos(2 * math.pi * k / (2 * g)) * (r if k % 2 else r * 0.82), math.sin(2 * math.pi * k / (2 * g)) * (r if k % 2 else r * 0.82)) for k in range(2 * g)]
        ib.prism(poly, -0.06, 0.06, c, M=T(MX + 0.3 * (1 if r < 0.4 else -1) * 0.5, y, z) @ R(90, 'X'))
        ib.cyl((MX + 0.3 * (1 if r < 0.4 else -1) * 0.5, y - 0.07, z), r * 0.22, 0.06, STEEL, seg=8, rot=R(90, 'X'))
    for k, c in enumerate(('#ff5a4a', '#ffd25a', '#7dff8a')):
        ib.ell((MX + 0.55, BY - 1.12, 0.6 + k * 0.25), (0.06, 0.04, 0.06), c, m='shine', seg=6, rings=4)
    ib.box((MX + 0.95, BY, BZ + 0.25), (0.5, 0.7, 0.4), '#2f6fb3', ch=0.05)   # Ausgabe aufs Band
    ib.cyl((MX - 0.5, BY + 0.4, 3.6), 0.14, 1.8, STEEL, seg=8)
    # Geschenke-Kiste am Ostende
    span_box(ib, 8.4, 10.3, BY - 1.0, BY + 1.0, 0.3, 1.0, '#8a5a32', noise=0.05)
    span_box(ib, 8.5, 10.2, BY - 0.9, BY + 0.9, 1.0, 1.02, '#3a2414')
    for k in range(9):
        s = random.uniform(0.25, 0.45)
        ib.box((random.uniform(8.8, 9.9), random.uniform(BY - 0.6, BY + 0.6), 1.0 + s / 2 - 0.1), (s, s, s), random.choice([RED, '#2f6fb3', GOLD, '#2d8a5a', '#c2587a']), ch=0.02, rot=R(random.uniform(0, 90), 'Z'))
    # Werkbänke (je Seite zwei), mit Werkzeug und Spielzeugteilen
    for (cx, cy) in ((-8.2, 0.2), (-8.2, -2.8), (8.2, 0.2), (8.2, -2.8)):
        span_box(ib, cx - 1.2, cx + 1.2, cy - 0.5, cy + 0.5, 0.86, 0.96, '#b08452', noise=0.05)
        for dx in (-1.1, 1.1):
            for dy in (-0.42, 0.42):
                span_box(ib, cx + dx - 0.05, cx + dx + 0.05, cy + dy - 0.05, cy + dy + 0.05, 0.3, 0.86, '#6a4326')
        span_box(ib, cx - 1.15, cx + 1.15, cy - 0.45, cy + 0.45, 0.45, 0.5, '#7a5230')
        ib.box((cx - 0.6, cy + 0.1, 1.0), (0.3, 0.05, 0.04), '#5a3420', rot=R(20, 'Z'))       # Hammerstiel
        ib.box((cx - 0.48, cy + 0.15, 1.0), (0.05, 0.12, 0.06), STEEL, rot=R(20, 'Z'))
        for k in range(3):
            ib.cyl((cx + 0.3 + k * 0.18, cy - 0.2, 1.01), 0.06, 0.1, random.choice(['#ff5a4a', '#5ad2ff', '#ffd25a']), seg=8)   # Farbtöpfe
        ib.box((cx + 0.7, cy + 0.2, 1.02), (0.3, 0.2, 0.12), '#c0703e', ch=0.02)
        ib.ell((cx - 0.1, cy + 0.25, 1.02), (0.12, 0.12, 0.06), RED, seg=8, rings=4)
    # Regale an der Rückwand über dem Band, voller Spielzeug; Wunschzettel an der Wand
    for z in (2.1, 3.1):
        span_box(ib, -7.8, 7.8, Y - TH - 0.45, Y - TH, z, z + 0.06, '#8a5a32')
        x = -7.6
        while x < 7.4:
            w = random.uniform(0.25, 0.5)
            if abs(x + w / 2 - 5.5) < 1.6 or abs(x + w / 2 + 5.5) < 1.6:
                x += w + 0.1; continue
            c = random.choice([RED, '#2f6fb3', GOLD, '#2d8a5a', '#c2587a', '#c0703e', '#f4f1e8'])
            if random.random() < 0.5: ib.box((x + w / 2, Y - TH - 0.22, z + 0.06 + w * 0.4), (w, 0.3, w * 0.8), c, ch=0.02)
            else: ib.cyl((x + w / 2, Y - TH - 0.22, z + 0.06 + w * 0.35), w * 0.4, w * 0.7, c, seg=8)
            x += w + 0.08
    for k in range(18):
        x = random.uniform(-3.5, 3.5); z = random.uniform(2.4, 4.6)
        ib.box((x, Y - TH - 0.04 - k * 0.0006, z), (0.32, 0.01, 0.42), random.choice(['#fffdf4', '#f6efdc', '#eef4ff']), rot=R(random.uniform(-12, 12), 'Y'))
    ib.box((0, Y - TH - 0.045, 5.0), (2.6, 0.02, 0.36), '#1d4f36')   # Band „Wunschzettel“
    text(ib, 'Wunschzettel', 0.24, (0, Y - TH - 0.056, 5.0), col='#ffd25a', face='-y', maxw=2.4)
    # Hängelampen
    for i, x in enumerate((-5.5, 0, 5.5)):
        ib.cyl((x, 0, EAV - 0.6), 0.015, 1.0, IRON, seg=4)
        ib.lathe([(0.02, EAV - 1.1), (0.45, EAV - 1.35), (0.5, EAV - 1.4)], '#2d6e4a', seg=12, M=T(x, 0, 0))
        ib.ell((x, 0, EAV - 1.42), (0.16, 0.16, 0.1), '#fff3c4', m='shine', seg=8, rings=4)
        empty('ws_light_%d' % (i + 1), (x, 0, EAV - 1.5), ws)
    # großer Geschenkesack neben dem Tor (innen)
    ib.ell((2.6 - 9.0, -4.6, 0.9), (0.8, 0.7, 0.75), '#b08a5a', seg=12, rings=8)
    for k in range(4):
        ib.box((2.6 - 9.0 + random.uniform(-0.3, 0.3), -4.6 + random.uniform(-0.2, 0.2), 1.6 + k * 0.05), (0.3, 0.3, 0.3), random.choice([RED, GOLD, '#2f6fb3']), ch=0.02, rot=R(random.uniform(0, 90), 'Z'))
    ib.obj('np_workshop_inside', parent=ws)


# =====================================================================================================================
#  Nordpol: gestreifter Pfahl mit Goldkugel, Wegweiser, Schneehügel
# =====================================================================================================================
def pole():
    pl = root('np_pole')
    b = B()
    b.ell((0, 0, 0), (1.9, 1.9, 0.45), SNOWB, seg=16, rings=6)
    b.cyl((0, 0, 0.55), 0.42, 0.5, '#6d7280', seg=12)
    b.cyl((0, 0, 0.84), 0.48, 0.1, GOLD, seg=14)

    def stripe(p):
        a = math.atan2(p.y, p.x) / (2 * math.pi)
        return C(RED) if ((a + p.z * 0.45) % 1.0) < 0.5 else C('#f6f4ee')
    # Pfahl als Drehkörper mit vielen Ringen, Farbe als Spirale
    prof = [(0.17, 0.85 + 4.4 * i / 40) for i in range(41)]
    b.lathe(prof, stripe, seg=20, smooth=True)
    b.cyl((0, 0, 5.28), 0.2, 0.08, GOLD, seg=14)
    b.ell((0, 0, 5.62), (0.34, 0.34, 0.34), '#ffd25a', m='shine', seg=16, rings=10)
    empty('pole_top', (0, 0, 5.62), pl)
    # Wegweiser (three: Werkstatt -Z = Blender +Y, Rentiere +X, Zug +Z = Blender -Y, Dorf schräg)
    arms = [('Werkstatt', 90, 3.4, '#2d6e4a'), ('Rentiere', 0, 3.0, '#8e1d26'), ('Zum Zug', -90, 2.6, '#1d2a5a'), ('Dorf 3000 km', 215, 3.75, '#5a3420')]
    L = 1.75
    for label, ang, z, col in arms:
        M = R(ang, 'Z')
        poly = [(0.15, -0.17), (L - 0.25, -0.17), (L, 0), (L - 0.25, 0.17), (0.15, 0.17)]
        b.prism(poly, -0.045, 0.045, col, M=M @ T(0, 0, z) @ XZ)          # Brett in der (x, z)-Ebene, Dicke längs Y
        vs, fs = text_mesh(label, 0.2, 0.01, 1, 0.01)
        w = max(v[0] for v in vs) - min(v[0] for v in vs); k = min(1.0, (L - 0.55) / w)
        vs = [(x * k, y * k, zz) for x, y, zz in vs]
        cx = 0.15 + (L - 0.4) / 2
        b.add(vs, fs, '#fff3dc', M=M @ T(cx, -0.047, z) @ XZ)                 # lesbar von -Y
        b.add(vs, fs, '#fff3dc', M=M @ T(cx, 0.047, z) @ R(180, 'Z') @ XZ)    # lesbar von +Y
    b.cyl((0, 0, 4.15), 0.2, 0.06, GOLD, seg=12)
    b.obj('np_pole_body', parent=pl)


# =====================================================================================================================
#  Großer Weihnachtsbaum mit Lichtern, Kugeln, Stern
# =====================================================================================================================
def tree():
    tr = root('np_tree')
    b = B()
    b.cyl((0, 0, 0.6), 0.35, 1.2, '#5a3a22', seg=8)
    b.ell((0, 0, 0), (2.2, 2.2, 0.35), SNOWB, seg=16, rings=5)
    tiers = [(3.6, 2.4, 1.0), (3.2, 2.3, 2.5), (2.75, 2.2, 3.9), (2.3, 2.1, 5.25), (1.85, 2.0, 6.5), (1.4, 1.9, 7.7), (0.95, 1.8, 8.8)]
    fl = B()
    for k, (r, h, z) in enumerate(tiers):
        seg = 18

        def col(p, z=z, h=h):
            t = (p.z - z) / h
            if t > 0.05 and random.random() < 0.35: return C(SNOWB)
            return C('#1d5a3c') if t > 0.2 else C('#123f2a')
        # Etage mit gewelltem Rand
        prof = []
        rows = [(0.0, z + h)]
        ring = []
        for j in range(seg):
            a = 2 * math.pi * j / seg; rr = r * (1.0 + 0.09 * math.sin(a * 6 + k))
            ring.append((math.cos(a) * rr, math.sin(a) * rr, z - 0.25 * (1 if j % 2 else 0.4)))
        inner = [(x * 0.55, y * 0.55, z + 0.15) for x, y, _ in ring]
        vs = [(0, 0, z + h)] + ring + inner
        fs = [(0, 1 + (j + 1) % seg, 1 + j) for j in range(seg)] + [(1 + j, 1 + (j + 1) % seg, 1 + seg + (j + 1) % seg, 1 + seg + j) for j in range(seg)]
        b.add(vs, [list(reversed(f)) for f in fs], col, smooth=False)
        # Schnee auf den Zweigspitzen
        for j in range(0, seg, 2):
            x, y, zz = ring[j]
            b.ell((x * 0.93, y * 0.93, zz + 0.12), (0.32, 0.32, 0.1), SNOWB, seg=6, rings=3)
        # Kugeln und Lichter
        for j in range(seg):
            a = 2 * math.pi * (j + 0.5) / seg; rr = r * 0.88
            if j % 3 == 0:
                b.ell((math.cos(a) * rr, math.sin(a) * rr, z - 0.05), (0.17, 0.17, 0.17), random.choice([RED, GOLD, '#2f6fb3', '#c0c8d8', '#c2587a']), seg=7, rings=5)
        n = 10 + k * 0  # Lichterkette in Girlande
        pts = []
        for j in range(17):
            a = 2 * math.pi * j / 16 + k * 0.7; rr = r * (0.62 + 0.25 * (j % 2 == 0)) * 0.98
            pts.append((math.cos(a) * rr * 0.92, math.sin(a) * rr * 0.92, z + h * 0.25 - 0.18 * math.sin(math.pi * (j % 4) / 4)))
        cols = ['#ffd25a', '#ff5a4a', '#5ad2ff', '#fff3c4', '#7dff8a']
        for j, p in enumerate(pts[:-1]):
            fl.ell(p, (0.07, 0.07, 0.09), cols[(j + k) % len(cols)], m='fairy', seg=5, rings=3)
    b.obj('np_tree_body', parent=tr)
    fl.obj('np_tree_lights', parent=tr)
    sb = B()
    sb.prism(star(0.75, 0.32), -0.09, 0.09, '#ffd25a', m='shine', M=T(0, 0, 11.05) @ XZ)
    sb.cyl((0, 0, 10.4), 0.06, 0.5, GOLD, seg=6)
    sb.obj('np_tree_star', parent=tr)
    empty('tree_star', (0, 0, 11.05), tr)


# =====================================================================================================================
#  Wichtelhaus
# =====================================================================================================================
def cottage():
    ct = root('np_cottage')
    b = B()
    W, D, H = 2.3, 2.0, 2.4
    span_box(b, -W - 0.1, W + 0.1, -D - 0.1, D + 0.1, 0, 0.25, '#7d828f')
    logs = ['#8a5a32', '#7c4f2b', '#94643a']
    for i in range(9):
        z = 0.25 + i * (H - 0.25) / 9 + (H - 0.25) / 18
        for s in (-1, 1):
            b.cyl((0, s * D, z), 0.13, 2 * W + 0.4, random.choice(logs), seg=7, rot=R(90, 'Y'))
            b.cyl((s * W, 0, z + 0.06), 0.13, 2 * D + 0.4, random.choice(logs), seg=7, rot=R(90, 'X'))
    span_box(b, -W + 0.05, W - 0.05, -D + 0.05, D - 0.05, 0.25, H, '#6a4326')
    gable(b, -W - 0.05, -W + 0.1, D, H, H + 1.9, '#7c4f2b'); gable(b, W - 0.1, W + 0.05, D, H, H + 1.9, '#7c4f2b')
    roof(b, -W, W, D + 0.1, H, H + 1.9, over=0.45, th=0.2, snow=0.42, under='#7a2a24', icicles=10)
    # Tür (rund oben) und Fenster
    door = [(-0.45, 0.25)] + [(-0.45 * math.cos(math.pi * i / 10), 1.45 + 0.45 * math.sin(math.pi * i / 10)) for i in range(11)] + [(0.45, 0.25)]
    b.prism(door, D + 0.1, D + 0.18, '#2d6e4a', M=XZ)
    b.ell((0.3, -D - 0.2, 0.95), (0.05, 0.04, 0.05), GOLD, seg=6, rings=4)
    for x in (-1.45, 1.45):
        span_box(b, x - 0.45, x + 0.45, -D - 0.16, -D - 0.12, 0.95, 1.75, '#ffcf7a', m='window')
        span_box(b, x - 0.04, x + 0.04, -D - 0.2, -D - 0.16, 0.95, 1.75, CREAM_W)
        span_box(b, x - 0.45, x + 0.45, -D - 0.2, -D - 0.16, 1.32, 1.38, CREAM_W)
        span_box(b, x - 0.55, x + 0.55, -D - 0.4, -D - 0.12, 0.85, 0.95, '#5a3420')
        for k in range(3):
            b.ell((x - 0.3 + k * 0.3, -D - 0.3, 1.0), (0.1, 0.1, 0.1), random.choice([RED, '#ffd25a', '#c2587a']), seg=6, rings=4)
    b.box((1.2, 0.6, H + 1.6), (0.5, 0.5, 1.6), '#8c3a2c', noise=0.05)
    b.box((1.2, 0.6, H + 2.45), (0.62, 0.62, 0.12), SNOW, ch=0.04)
    fairy_line(b, [(-W - 0.4, -D - 0.6, H - 0.05), (-1, -D - 0.6, H - 0.3), (0, -D - 0.6, H - 0.08), (1, -D - 0.6, H - 0.3), (W + 0.4, -D - 0.6, H - 0.05)], 14, 0.04)
    b.obj('np_cottage_body', parent=ct)
    empty('ct_smoke', (1.2, 0.6, H + 2.6), ct)


def lamp():
    lp = root('np_lamp')
    b = B()
    b.cyl((0, 0, 0.15), 0.16, 0.3, IRON, seg=8)
    b.cyl((0, 0, 1.7), 0.06, 2.9, IRON, seg=8, r2=0.045)
    for z in (0.45, 3.0):
        b.cyl((0, 0, z), 0.09, 0.06, GOLD, seg=8)
    lantern(b, 0, 0, 3.1, 1.5)
    b.obj('np_lamp_body', parent=lp)
    empty('lamp_glow', (0, 0, 3.4), lp)


# =====================================================================================================================
#  Schlitten des Weihnachtsmanns (leerer Sitz, Geschenkesack), Fahrtrichtung -Y (three +Z)
# =====================================================================================================================
def sleigh():
    sl = root('np_sleigh')
    b = B()
    # Kufen mit Schnecke vorn, Stützen
    for s in (-1, 1):
        x = s * 0.72
        pts = [(x, 1.7, 0.18), (x, 1.2, 0.1), (x, 0, 0.08), (x, -1.2, 0.08), (x, -1.75, 0.16), (x, -2.05, 0.42), (x, -2.05, 0.7), (x, -1.85, 0.82), (x, -1.68, 0.68)]
        b.tube(resample([tuple(p) for p in pts], 26), 0.055, GOLD, seg=6)
        for y in (-1.0, 0.0, 1.0):
            b.cyl((x * 0.92, y, 0.32), 0.04, 0.42, GOLD, seg=6)
    # Korb: Seitenwände als Umriss (y, z), Boden, Lehne
    side = [(1.6, 0.5), (-1.3, 0.5), (-1.6, 0.68), (-1.75, 1.05), (-1.55, 1.15), (-1.2, 0.95), (-0.3, 0.98), (0.4, 1.3), (1.0, 1.75), (1.55, 1.85), (1.75, 1.6), (1.7, 1.0)]
    for s in (-1, 1):
        b.prism(side, s * 0.72 - 0.07, s * 0.72 + 0.07, RED, M=PX)
        b.tube([(s * 0.8, y, z + 0.02) for y, z in side[:-1]], 0.04, GOLD, seg=5, caps=False)
        b.ell((s * 0.8, -1.6, 1.1), (0.08, 0.16, 0.16), GOLD, seg=8, rings=5)
    span_box(b, -0.7, 0.7, -1.5, 1.65, 0.48, 0.58, REDW_D)
    span_box(b, -0.7, 0.7, -1.62, -1.5, 0.5, 1.0, RED)
    span_box(b, -0.7, 0.7, 1.55, 1.68, 0.55, 1.75, RED)
    span_box(b, -0.66, 0.66, 0.15, 0.95, 0.58, 0.95, '#2d6e4a')            # Sitzbank (grüner Samt)
    span_box(b, -0.66, 0.66, 0.85, 1.05, 0.95, 1.55, '#2d6e4a')            # Lehne
    span_box(b, -0.7, 0.7, -1.55, -1.25, 0.58, 0.8, '#3a1610')             # Fußraum vorn
    empty('sl_seat', (0, 0.5, 0.95), sl)
    # Geschenkesack hinten auf der Ladefläche
    b.ell((0, 1.3, 1.3), (0.6, 0.45, 0.55), '#b08a5a', seg=12, rings=8)
    b.ell((0, 1.3, 1.85), (0.22, 0.2, 0.12), '#9a7448', seg=8, rings=4)
    for (x, y, z, s, c) in ((-0.25, 1.15, 1.95, 0.3, RED), (0.22, 1.35, 2.0, 0.26, '#2f6fb3'), (0.0, 1.45, 2.1, 0.22, GOLD)):
        b.box((x, y, z), (s, s, s), c, ch=0.02, rot=R(random.uniform(-30, 30), 'Z') @ R(15, 'X'))
        b.box((x, y, z), (s + 0.01, s * 0.2, s + 0.01), '#f4f1e8', rot=R(random.uniform(-30, 30), 'Z') @ R(15, 'X'))
    # Deichsel nach vorn zu den Rentieren
    b.cyl((0, -2.6, 0.55), 0.05, 2.0, '#5a3420', seg=6, rot=R(90, 'X'))
    empty('sl_reins', (0, -3.6, 0.55), sl)
    b.obj('np_sleigh_body', parent=sl)


def trough():
    tg = root('np_trough')
    b = B()
    for s in (-1, 1):
        b.box((s * 0.9, 0, 0.3), (0.1, 0.6, 0.6), '#5a3420')
    b.prism([(-1.0, 0.65), (1.0, 0.65), (0.7, 0.3), (-0.7, 0.3)], -0.35, 0.35, '#8a5a32', M=XZ)
    for k in range(40):
        a = random.uniform(-0.75, 0.75)
        b.box((a, random.uniform(-0.25, 0.25), 0.68 + random.uniform(0, 0.12)), (0.4, 0.03, 0.03), random.choice(['#d8b860', '#c8a850', '#e0c470']), rot=R(random.uniform(0, 180), 'Z') @ R(random.uniform(-20, 20), 'Y'))
    b.ell((0, 0, 0.72), (0.8, 0.28, 0.12), '#cfae58', seg=10, rings=4)
    b.obj('np_trough_body', parent=tg)


# =====================================================================================================================
#  Spielzeug fürs Förderband (Ursprung unten Mitte, ~0,3-0,45 m)
# =====================================================================================================================
def toys():
    # Teddy
    t = root('toy_teddy'); b = B()
    BR_ = '#a86a3a'
    b.ell((0, 0, 0.14), (0.12, 0.1, 0.14), BR_, seg=10, rings=6)
    b.ell((0, -0.02, 0.32), (0.09, 0.085, 0.085), BR_, seg=10, rings=6)
    for s in (-1, 1):
        b.ell((s * 0.07, 0.0, 0.39), (0.035, 0.025, 0.035), BR_, seg=6, rings=4)
        b.ell((s * 0.12, -0.02, 0.17), (0.035, 0.035, 0.07), BR_, seg=6, rings=4)
        b.ell((s * 0.07, -0.05, 0.04), (0.04, 0.06, 0.04), BR_, seg=6, rings=4)
        b.ell((s * 0.03, -0.08, 0.34), (0.012, 0.01, 0.012), '#1b1b22', seg=6, rings=4)
    b.ell((0, -0.085, 0.3), (0.035, 0.03, 0.028), '#e0b080', seg=6, rings=4)
    b.ell((0, -0.06, 0.24), (0.06, 0.03, 0.025), RED, seg=6, rings=4)
    b.obj('toy_teddy_m', parent=t)
    # Holzeisenbahn
    t = root('toy_train'); b = B()
    b.box((0, 0.04, 0.09), (0.16, 0.24, 0.1), RED, ch=0.01)
    b.box((0, 0.1, 0.18), (0.15, 0.1, 0.12), '#2f6fb3', ch=0.01)
    b.cyl((0, -0.06, 0.15), 0.05, 0.14, '#2d8a5a', seg=10, rot=R(90, 'X'))
    b.cyl((0, -0.1, 0.22), 0.025, 0.08, '#1b1b22', seg=8)
    for y in (-0.06, 0.1):
        for s in (-1, 1):
            b.cyl((s * 0.085, y, 0.04), 0.04, 0.02, GOLD, seg=10, rot=R(90, 'Y'))
    b.obj('toy_train_m', parent=t)
    # Trommel
    t = root('toy_drum'); b = B()
    b.cyl((0, 0, 0.11), 0.12, 0.2, RED, seg=14)
    for z in (0.02, 0.2):
        b.cyl((0, 0, z), 0.125, 0.025, GOLD, seg=14)
    b.cyl((0, 0, 0.215), 0.115, 0.01, '#f4f1e8', seg=14)
    for k in range(6):
        a = k * math.pi / 3
        b.box((math.cos(a) * 0.121, math.sin(a) * 0.121, 0.11), (0.012, 0.012, 0.19), '#f4f1e8', rot=R(math.degrees(a), 'Z') @ R(30 if k % 2 else -30, 'X'))
    b.obj('toy_drum_m', parent=t)
    # Geschenk
    t = root('toy_box'); b = B()
    b.box((0, 0, 0.12), (0.24, 0.24, 0.24), '#2f6fb3', ch=0.012)
    b.box((0, 0, 0.12), (0.245, 0.05, 0.245), GOLD); b.box((0, 0, 0.12), (0.05, 0.245, 0.245), GOLD)
    for s in (-1, 1):
        b.ell((s * 0.04, 0, 0.26), (0.05, 0.02, 0.035), GOLD, seg=6, rings=4, rot=R(s * 30, 'Y'))
    b.obj('toy_box_m', parent=t)
    # Schaukelpferd
    t = root('toy_horse'); b = B()
    b.tube(resample([(0.07 * s, y, 0.03 + 0.05 * (y / 0.2) ** 2) for s in (1,) for y in (-0.2, -0.1, 0, 0.1, 0.2)], 8), 0.012, RED, seg=4)
    b.tube(resample([(-0.07, y, 0.03 + 0.05 * (y / 0.2) ** 2) for y in (-0.2, -0.1, 0, 0.1, 0.2)], 8), 0.012, RED, seg=4)
    for y in (-0.1, 0.1):
        for s in (-1, 1):
            b.cyl((s * 0.05, y, 0.1), 0.012, 0.13, '#f4f1e8', seg=5)
    b.ell((0, 0, 0.19), (0.06, 0.13, 0.055), '#f4f1e8', seg=10, rings=6)
    b.ell((0, -0.15, 0.28), (0.04, 0.07, 0.045), '#f4f1e8', seg=8, rings=5, rot=R(-40, 'X'))
    b.ell((0, -0.12, 0.3), (0.015, 0.06, 0.05), RED, seg=6, rings=4, rot=R(-40, 'X'))
    b.ell((0, 0.14, 0.2), (0.015, 0.05, 0.03), RED, seg=6, rings=4)
    b.obj('toy_horse_m', parent=t)


# =====================================================================================================================
#  Silbernes Glöckchen mit roter Schleife (Ursprung an der Öse oben)
# =====================================================================================================================
def bell():
    bl = root('np_bell'); b = B()
    outer = [(0.0, -0.005), (0.018, -0.008), (0.03, -0.02), (0.038, -0.04), (0.045, -0.07), (0.06, -0.095), (0.075, -0.11), (0.074, -0.116)]
    inner = [(0.06, -0.112), (0.045, -0.1), (0.035, -0.075), (0.028, -0.04), (0.012, -0.02), (0.0, -0.018)]
    b.lathe(list(reversed(inner)) + list(reversed(outer)), '#e8eef6', m='silver', seg=20)   # innen abwärts, außen aufwärts: Normalen zeigen richtig
    b.tube([(math.cos(a) * 0.075, math.sin(a) * 0.075, -0.113) for a in [2 * math.pi * i / 20 for i in range(20)]], 0.005, '#f6f8fc', m='silver', seg=4, cyclic=True)
    b.ell((0, 0, -0.105), (0.018, 0.018, 0.018), '#b8c0cc', m='silver', seg=8, rings=5)
    b.tube([(0, 0, -0.105), (0, 0, -0.07)], 0.004, '#9aa3b2', seg=4)
    b.tube([(math.cos(a) * 0.012, 0, 0.004 + math.sin(a) * 0.012) for a in [math.pi * i / 6 for i in range(-1, 8)]], 0.0035, '#e8eef6', m='silver', seg=4)
    # Schleife
    for s in (-1, 1):
        b.ell((s * 0.028, -0.008, -0.012), (0.026, 0.008, 0.014), RED, seg=8, rings=4, rot=R(s * 25, 'Y'))
        b.box((s * 0.016, -0.009, -0.045), (0.01, 0.004, 0.04), RED, rot=R(s * 18, 'Y'))
    b.ell((0, -0.01, -0.012), (0.009, 0.008, 0.009), REDW_D, seg=6, rings=4)
    b.obj('np_bell_m', parent=bl)


station(); workshop(); pole(); tree(); cottage(); lamp(); sleigh(); trough(); toys(); bell()
report('nordpol')
export_q('nordpol')
if os.environ.get('PREVIEW'):   # nur Vorschau: Teile nebeneinander stellen (nach dem Export)
    spots = {'np_workshop': (0, 0), 'np_station': (0, -16), 'np_pole': (-16, -8), 'np_tree': (-22, 4), 'np_cottage': (18, -6), 'np_lamp': (-13, -12),
             'np_sleigh': (16, -14), 'np_trough': (20, -18), 'toy_teddy': (-6, -24), 'toy_train': (-5.4, -24), 'toy_drum': (-4.8, -24), 'toy_box': (-4.2, -24), 'toy_horse': (-3.6, -24), 'np_bell': (-2.8, -24)}
    for n, (x, y) in spots.items():
        bpy.data.objects[n].location = (x, y, 0)
    which = os.environ.get('PREVIEW')
    if which == 'toys':
        preview('nordpol-toys', cam=(-4.4, -26.2, 0.9), target=(-4.4, -24, 0.12), views=1, size=700)
    elif which == 'inside':
        preview('nordpol-inside', cam=(0, -9, 3.0), target=(0, 3, 1.2), views=1, size=900)
    else:
        preview('nordpol', cam=(30, -52, 22), target=(0, -6, 3), views=1, size=1000)
