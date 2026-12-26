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
  np_cottage, np_cottage_2, np_cottage_3 – Wichtelhäuser (Blockhaus, rot mit Gaube, Fachwerk), Tür vorn (+Z), Knoten ct_smoke…
  np_throne   – Thron in der Werkstatt, Sitz nach vorn (+Z).   np_lamp – Laternenmast 3,2 m, Knoten lamp_glow.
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


def shutter(b, x, y, face, hw, z0, z1, zc, col):
    """Fensterladen (halbe Breite hw, 2 bis 7 cm vor der Wand y) mit ausgesägtem Herz bei zc: Ring aus Vierecken zwischen Herz und Rand,
    dazu die Sägekanten; hinter dem Ausschnitt eine dunkle Fläche."""
    def ray(a):   # Rand des Ladens in Richtung a
        c, s = math.cos(a), math.sin(a); k = min(hw / max(abs(c), 1e-9), ((z1 - zc) if s > 0 else (zc - z0)) / max(abs(s), 1e-9)); return c * k, s * k
    def heart(t):
        return 0.0052 * 16 * math.sin(t) ** 3, 0.0052 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + 0.01
    fine = sorted((math.atan2(w, u), u, w) for u, w in (heart(-2 * math.pi * i / 360) for i in range(360)))
    n = 28; angs = sorted([-math.pi + 2 * math.pi * (i + 0.5) / n for i in range(n)] + [math.pi / 2, -math.pi / 2] + [math.atan2(b_, a_) for a_ in (-hw, hw) for b_ in (z1 - zc, z0 - zc)])
    inner = [min(fine, key=lambda f: abs(f[0] - a))[1:] for a in angs]; outer = [ray(a) for a in angs]; n = len(angs)
    d0, d1 = y + face * 0.02, y + face * 0.07
    vs = [(x + u, d, zc + w) for d in (d1, d0) for pts in (inner, outer) for u, w in pts]   # vorn innen, vorn außen, hinten innen, hinten außen
    fs = []
    for i in range(n):
        j = (i + 1) % n
        fs += [(i, n + i, n + j, j), (n + i, 3 * n + i, 3 * n + j, n + j)]
    edge = [(i, (i + 1) % n, 2 * n + (i + 1) % n, 2 * n + i) for i in range(n)]
    turn = lambda f: f if face < 0 else tuple(reversed(f))
    b.add(vs, [turn(f) for f in fs], col, smooth=False)
    b.add(vs, [turn(f) for f in edge], '#c8604e', smooth=False)   # helles Holz an der Sägekante
    b.add([(x + u, y + face * 0.022, zc + w) for u, w in inner], [turn(tuple(range(n)))], '#120b10', smooth=False)


def station_house(b, st, D, H):
    """Bahnhofsgebäude am Westende, hinter dem Bahnsteig: Steinsockel auf Bahnsteighöhe, Fachwerkfarben, Rundbogentür mit Kranz,
    Sprossenfenster mit Läden und Blumenkästen, Quergiebel mit Uhr, Dachreiter mit Stern, Schornsteine, Lichterketten."""
    hx0, hx1, hy0, hy1, E, F = -19.4, -11.3, D + 0.35, D + 5.0, 3.5, 5.5
    xd, ym, half = -14.6, (hy0 + hy1) / 2, (hy1 - hy0) / 2      # xd: Tür (dort geht man in den Warteraum, northpole.js HUT)
    STONE = ['#8d93a6', '#7f8598', '#9aa0b2']
    WALL, WAIN, SHUT = [GREEN_W, '#2a6446', '#347a54'], [REDW, REDW_D, '#b23038'], '#9c222a'
    # Sockel aus Steinen, oben bündig mit dem Bahnsteig
    span_box(b, hx0 - 0.15, hx1 + 0.15, D + 0.2, hy1 + 0.15, 0, H - 0.02, '#6f7488', noise=0.05)
    x = hx0 - 0.15
    while x < hx1 + 0.1:
        w = min(random.uniform(0.4, 0.75), hx1 + 0.15 - x)
        span_box(b, x + 0.015, x + w - 0.015, D + 0.17, D + 0.24, 0.02, H - 0.04, random.choice(STONE), ch=0.03, noise=0.08)
        x += w
    # Wände: unten rote Vertäfelung, darüber grüne Bretter
    for z0, z1, cols in ((H, H + 0.85, WAIN), (H + 0.85, E, WALL)):
        boards_x(b, hx0, hx1, z0, z1, hy0, 0.14, cols, w=0.27)
        boards_x(b, hx0, hx1, z0, z1, hy1 - 0.14, 0.14, cols)
        boards_y(b, hy0, hy1, z0, z1, hx0, 0.14, cols)
        boards_y(b, hy0, hy1, z0, z1, hx1, 0.14, cols)
    # helle Gesimse und Eckpfosten
    for z0, z1 in ((H + 0.82, H + 0.92), (E - 0.14, E)):
        span_box(b, hx0 - 0.05, hx1 + 0.05, hy0 - 0.05, hy0, z0, z1, CREAM_W)
        span_box(b, hx0 - 0.05, hx1 + 0.05, hy1, hy1 + 0.05, z0, z1, CREAM_W)
        for x in (hx0, hx1):
            span_box(b, x - 0.05, x + 0.05, hy0, hy1, z0, z1, CREAM_W)
    for x in (hx0, hx1):
        for y in (hy0, hy1):
            span_box(b, x - 0.1, x + 0.1, y - 0.1, y + 0.1, H, E, CREAM_W, ch=0.02)

    def window(cx, y, face, w=1.15, zc=H + 1.75, h=1.25):
        """Sprossenfenster; face -1 = zum Bahnsteig, +1 = Rückseite."""
        def lay(x0, x1, d0, d1, z0, z1, col, m='paint', **kw):   # d = Abstand vor der Wandfläche
            span_box(b, x0, x1, y + face * d0, y + face * d1, z0, z1, col, m, **kw)
        z0, z1 = zc - h / 2, zc + h / 2
        lay(cx - w / 2 - 0.09, cx + w / 2 + 0.09, 0.0, 0.03, z0 - 0.09, z1 + 0.09, CREAM_W)
        lay(cx - w / 2, cx + w / 2, 0.03, 0.05, z0, z1, '#ffcf7a', 'window')
        lay(cx - 0.025, cx + 0.025, 0.05, 0.07, z0, z1, CREAM_W)
        for z in (z0 + h * 0.36, z0 + h * 0.68):
            lay(cx - w / 2, cx + w / 2, 0.05, 0.07, z - 0.022, z + 0.022, CREAM_W)
        for s_ in (-1, 1):   # Fensterläden mit ausgesägtem Herz und Leisten
            x = cx + s_ * (w / 2 + 0.34)
            shutter(b, x, y, face, 0.22, z0 - 0.04, z1 + 0.04, zc, SHUT)
            for z in (z0 + 0.16, z1 - 0.16):
                lay(x - 0.22, x + 0.22, 0.07, 0.085, z - 0.035, z + 0.035, REDW_D)
        # Blumenkasten mit Tannengrün, roten Beeren und Schnee
        lay(cx - w / 2 - 0.1, cx + w / 2 + 0.1, 0.0, 0.24, z0 - 0.3, z0 - 0.1, '#5a3420', ch=0.02)
        for i in range(7):
            x = cx - w / 2 + w * i / 6
            b.ell((x, y + face * 0.14, z0 - 0.08), (0.12, 0.11, 0.09), random.choice(['#1f5c3a', '#2a7048']), seg=6, rings=4)
            if i % 2:
                b.ell((x + 0.04, y + face * 0.22, z0 - 0.05), (0.035, 0.035, 0.035), '#e0323c', seg=6, rings=4)
        lay(cx - w / 2 - 0.1, cx + w / 2 + 0.1, 0.02, 0.2, z0 - 0.04, z0 - 0.01, SNOWB)

    for cx in (-17.6, -12.55):
        window(cx, hy0, -1, w=0.95)
    for cx in (-17.4, -13.3):
        window(cx, hy1, 1)

    # Rundbogentür (doppelflügelig) mit Rahmen, Bogenfenster, Griffen und Kranz
    def arch(y, r, zs, col, m='paint', d=0.02):
        pts = [(math.cos(math.pi * i / 14) * r, math.sin(math.pi * i / 14) * r) for i in range(15)]
        vs = [(xd + px_, y, zs + pz) for px_, pz in pts] + [(xd + px_, y + d, zs + pz) for px_, pz in pts]
        n = len(pts)
        fs = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, i + 1 + n, i + 1) for i in range(n - 1)] + [(0, n - 1, 2 * n - 1, n)]
        b.add(vs, fs, col, m)
    zs = H + 2.05
    span_box(b, xd - 0.86, xd + 0.86, hy0 - 0.04, hy0, H, zs, CREAM_W)
    arch(hy0 - 0.04, 0.86, zs, CREAM_W, d=0.04)
    for s_ in (-1, 1):
        x0, x1 = sorted((xd + s_ * 0.012, xd + s_ * 0.72))
        span_box(b, x0, x1, hy0 - 0.09, hy0 - 0.04, H, zs, '#8e2a26', noise=0.04, ch=0.012)
        for z0, z1 in ((H + 0.16, H + 0.86), (H + 1.02, H + 1.9)):
            span_box(b, x0 + 0.1, x1 - 0.1, hy0 - 0.11, hy0 - 0.09, z0, z1, '#a8362e', ch=0.012)
        b.ell((xd + s_ * 0.12, hy0 - 0.14, H + 0.96), (0.045, 0.045, 0.045), GOLD, seg=8, rings=5)
    arch(hy0 - 0.075, 0.72, zs, '#ffcf7a', 'window', d=0.035)
    for a in (45, 90, 135):
        b.box((xd + math.cos(math.radians(a)) * 0.36, hy0 - 0.085, zs + math.sin(math.radians(a)) * 0.36), (0.72, 0.02, 0.035), CREAM_W, rot=R(-a, 'Y'))
    span_box(b, xd - 0.76, xd + 0.76, hy0 - 0.11, hy0 - 0.04, zs - 0.03, zs + 0.03, CREAM_W)
    ring = [(xd + math.cos(i * math.pi / 8) * 0.27, hy0 - 0.13, H + 1.62 + math.sin(i * math.pi / 8) * 0.27) for i in range(17)]
    b.tube(ring, 0.075, '#1f5c3a', seg=6, caps=False)
    for i in range(0, 16, 3):
        b.ell((ring[i][0], hy0 - 0.21, ring[i][2]), (0.035, 0.035, 0.035), '#e0323c', seg=6, rings=4)
    for s_ in (-1, 1):
        b.box((xd + s_ * 0.09, hy0 - 0.22, H + 1.35), (0.17, 0.04, 0.09), '#d8242e', rot=R(s_ * 25, 'Y'))
    # Laternen neben der Tür, Schild BAHNHOF darüber
    for s_ in (-1, 1):
        x = xd + s_ * 1.12
        span_box(b, x - 0.03, x + 0.03, hy0 - 0.2, hy0, H + 1.82, H + 1.87, IRON)
        lantern(b, x, hy0 - 0.2, H + 1.42, 1.1)
    sy = hy0 - 0.86   # das Schild hängt vor der Dachkante samt ihrem Schneewulst, sonst verdeckt er es
    for s_ in (-1, 1): span_box(b, xd + s_ * 1.0 - 0.025, xd + s_ * 1.0 + 0.025, sy + 0.05, hy0, E - 0.52, E - 0.47, IRON)   # Tragarme zur Wand
    span_box(b, xd - 1.3, xd + 1.3, sy, sy + 0.08, E - 0.57, E - 0.05, GOLD, ch=0.03)
    span_box(b, xd - 1.23, xd + 1.23, sy - 0.02, sy + 0.04, E - 0.51, E - 0.11, '#1d2a5a', ch=0.02)
    text(b, 'BAHNHOF', 0.32, (xd, sy - 0.025, E - 0.31), col='#ffd25a', face='-y', maxw=2.2, bold=0.014)

    # Seitengiebel und Dach
    for gx0, gx1 in ((hx0 - 0.02, hx0 + 0.14), (hx1 - 0.14, hx1 + 0.02)):
        gb = B(); gable(gb, gx0, gx1, half, E, F, GREEN_W)
        b.add(gb.v, gb.f, GREEN_W, M=T(0, ym, 0))
    for x, f in ((hx0 - 0.04, -1), (hx1 + 0.04, 1)):   # Rundfenster im Giebel
        b.cyl((x, ym, E + 0.75), 0.42, 0.04, CREAM_W, seg=16, rot=R(90, 'Y'))
        b.cyl((x + f * 0.025, ym, E + 0.75), 0.33, 0.02, '#ffcf7a', m='window', seg=16, rot=R(90, 'Y'))
        span_box(b, x + f * 0.03, x + f * 0.05, ym - 0.025, ym + 0.025, E + 0.42, E + 1.08, CREAM_W)
        span_box(b, x + f * 0.03, x + f * 0.05, ym - 0.33, ym + 0.33, E + 0.725, E + 0.775, CREAM_W)
    roof(b, hx0, hx1, half, E, F, over=0.4, snow=0.03, icicles=18, yc=ym); snow_roof(b, hx0, hx1, half, E, F, th=0.42, yc=ym, nx=34, seed=5)
    # Giebelwand zur Dorfseite: zwei Fenster mit Läden und Schneebrett, dazwischen ein großer Kranz, darunter eine Schütte mit Schlitten
    gx = hx1 + 0.13   # vor der Außenhaut des begehbaren Warteraums (waitingroom.js)
    for cy in (ym - 1.25, ym + 1.25):
        zc = H + 1.75
        b.box((gx + 0.03, cy, zc), (0.05, 1.18, 1.38), CREAM_W); b.box((gx + 0.06, cy, zc), (0.03, 1.0, 1.2), '#ffcf7a', m='window'); b.box((gx + 0.08, cy, zc), (0.03, 0.05, 1.2), CREAM_W)
        for z in (zc - 0.17, zc + 0.23): b.box((gx + 0.08, cy, z), (0.03, 1.0, 0.045), CREAM_W)
        for s_ in (-1, 1): b.box((gx + 0.05, cy + s_ * 0.78, zc), (0.06, 0.36, 1.32), SHUT, ch=0.015)
        b.box((gx + 0.16, cy, zc - 0.78), (0.3, 1.24, 0.12), '#5a3420', ch=0.03); b.ell((gx + 0.16, cy, zc - 0.7), (0.15, 0.58, 0.07), SNOWB, seg=12, rings=5)
    kr = B(); wreath(kr, (0, 0, 0), 0.4, 8); b.add(kr.v, kr.f, '#2a7048', M=T(gx + 0.19, ym, H + 1.95) @ R(90, 'Z'))
    for s_ in (-1, 1): strip(b, [(gx + 0.27, ym + s_ * u, H + 1.55 + z) for u, z in curve([(0, 0), (0.14, 0.13), (0.27, 0.05), (0.12, -0.05), (0, 0)], 3)], 0.09, '#c4262e', (1, 0, 0), 0.01)
    b.ell((gx + 0.29, ym, H + 1.55), (0.05, 0.05, 0.05), '#a01c24', seg=8, rings=5)
    # Quergiebel über der Tür mit Bahnhofsuhr (eigenes Objekt: längs Y gedreht)
    gb = B()
    gable(gb, 0.0, 0.14, 1.45, E, E + 1.35, REDW)
    roof(gb, 0.3, 1.5, 1.45, E, E + 1.35, over=0.3, th=0.16, snow=0.2)
    o = gb.obj('np_station_gable', parent=st)
    o.location = (xd, hy0 - 0.04, 0.02); o.rotation_euler = (0, 0, math.pi / 2)
    cz, cy = E + 0.58, hy0 - 0.08
    b.cyl((xd, cy, cz), 0.46, 0.07, GOLD, seg=24, rot=R(90, 'X'))
    b.cyl((xd, cy - 0.04, cz), 0.39, 0.02, '#d9d2c0', seg=24, rot=R(90, 'X'))
    for i in range(12):
        a = math.radians(i * 30)
        b.box((xd + math.sin(a) * 0.32, cy - 0.055, cz + math.cos(a) * 0.32), (0.025, 0.01, 0.08 if i % 3 == 0 else 0.045), IRON, rot=R(i * 30, 'Y'))
    for a, ln, w in ((-60, 0.2, 0.045), (60, 0.3, 0.03)):   # zehn nach zehn
        b.box((xd + math.sin(math.radians(a)) * ln / 2, cy - 0.065, cz + math.cos(math.radians(a)) * ln / 2), (w, 0.01, ln), IRON, rot=R(a, 'Y'))
    # Dachreiter mit Stern
    tx, tz = (hx0 + hx1) / 2 - 0.4, F
    span_box(b, tx - 0.5, tx + 0.5, ym - 0.5, ym + 0.5, tz - 0.1, tz + 0.95, REDW, ch=0.03)
    for dy in (-0.51, 0.51):
        span_box(b, tx - 0.22, tx + 0.22, ym + dy - 0.015, ym + dy + 0.015, tz + 0.35, tz + 0.75, '#ffcf7a', 'window')
    span_box(b, tx - 0.62, tx + 0.62, ym - 0.62, ym + 0.62, tz + 0.93, tz + 1.05, CREAM_W)
    b.cyl((tx, ym, tz + 1.55), 0.86, 1.0, '#2a6446', seg=4, r2=0.02, smooth=False, rot=R(45, 'Z'))
    b.cyl((tx, ym, tz + 2.15), 0.025, 0.3, GOLD, seg=6)
    pts = star(0.26, 0.11)
    n = len(pts)
    vs = [(tx + px_, ym - 0.03, tz + 2.5 + pz) for px_, pz in pts] + [(tx + px_, ym + 0.03, tz + 2.5 + pz) for px_, pz in pts]
    b.add(vs, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], '#ffd25a', 'shine')
    # Schornsteine
    for x, y in ((hx0 + 1.0, ym + 1.0), (hx1 - 1.0, ym + 1.0)):
        span_box(b, x - 0.24, x + 0.24, y - 0.24, y + 0.24, E + 0.6, F + 0.45, '#8a4636', noise=0.1)
        span_box(b, x - 0.3, x + 0.3, y - 0.3, y + 0.3, F + 0.45, F + 0.57, SNOWB, ch=0.04)
    # Lichterkette unter der Traufe, Tannen in Kübeln neben dem Eingang
    ey = hy0 - 0.8   # vor dem Schneewulst der Traufe
    fairy_line(b, [(hx0 - 0.3, ey, E - 0.02), (-17.8, ey, E - 0.3), (-16.3, ey, E - 0.05)], 14)
    fairy_line(b, [(-12.9, ey, E - 0.05), (-12.0, ey, E - 0.3), (hx1 + 0.3, ey, E - 0.02)], 12)
    for x in (hx0 + 0.45, hx1 - 0.45):
        y = D - 0.1
        b.cyl((x, y, H + 0.18), 0.19, 0.36, '#7a3a2a', seg=8, r2=0.26)
        b.cyl((x, y, H + 0.365), 0.235, 0.02, SNOWB, seg=8)
        fir(b, x, y, H + 0.3, 1.3)


# =====================================================================================================================
#  Bahnhof Nordpol: Bahnsteig, Dach, Schild, Häuschen
# =====================================================================================================================
def station():
    st = root('np_station')
    b = B()
    X0, X1, D, H = -26, 12, 4.0, 0.35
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
    vs, fs = [], []   # Schnee auf dem Bahnsteigdach: weiche Decke mit ungleicher Kante
    for i in range(61):
        for j in range(13):
            u, v = -1 + i / 30, -1 + j / 6; e = max(0, 1 - abs(u) ** 30) ** 0.5 * max(0, 1 - abs(v) ** 8) ** 0.5; x = -1 + u * 10.2; k = 1 + 0.04 * math.sin(x * 1.9) + 0.03 * math.sin(x * 4.3)
            vs.append((x, 2.2 + v * 2.12 * k, H + 3.36 + e * (0.34 + 0.09 * noise.noise(Vector((x * 0.5, v * 1.5, 2)))) - 0.12 * (abs(v) > 0.99)))
    for i in range(60):
        for j in range(12): a = i * 13 + j; fs.append((a, a + 13, a + 14, a + 1))
    b.add(vs, fs, SNOWB, smooth=True)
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
    station_house(b, st, D, H)
    # Bänke, Gepäck, Geschenke
    for x in (-20.0, -7.0, 4.5):
        span_box(b, x - 0.9, x + 0.9, D - 1.1, D - 0.7, H + 0.42, H + 0.48, '#8a5a32')
        span_box(b, x - 0.9, x + 0.9, D - 0.72, D - 0.66, H + 0.48, H + 0.95, '#8a5a32')
        for dx in (-0.8, 0.8):
            span_box(b, x + dx - 0.04, x + dx + 0.04, D - 1.05, D - 0.7, H, H + 0.42, IRON)
    for i, (x, y, s, c) in enumerate(((10.2, 2.6, 0.5, RED), (10.8, 3.2, 0.38, '#2f6fb3'), (10.4, 3.3, 0.3, GOLD), (-13.6, 1.3, 0.45, '#2d8a5a'))):
        gift(b, (x, y, H), (s, s * 0.9, s * 0.85), i, random.uniform(-20, 20))
    b.ell((11.2, 1.6, H + 0.32), (0.32, 0.3, 0.36), '#b08a5a', seg=10, rings=6)   # Postsack
    b.ell((11.2, 1.6, H + 0.7), (0.08, 0.08, 0.06), '#8a6a3a', seg=6, rings=4)
    o = b.obj('np_station_body', parent=st)
    # Laternen am Bahnsteig
    lb = B()
    for i, x in enumerate((-13.0, -1.0, 10.0, -23.0)):
        lb.cyl((x, D - 0.4, H + 1.2), 0.06, 2.4, IRON, seg=8)
        lb.box((x, D - 0.4, H + 2.42), (0.5, 0.06, 0.06), IRON)
        lantern(lb, x, D - 0.4, H + 2.45, 1.2)
        empty('st_lamp_%d' % (i + 1), (x, D - 0.4, H + 2.66), st)
    lb.obj('np_station_lamps', parent=st)


# =====================================================================================================================
#  Weihnachtswerkstatt: Halle mit großem Tor, innen Förderband, Spielzeugmaschine, Werkbänke, Regale
# =====================================================================================================================
def workshop():
    """Werkstatt unter der Glaskuppel (die Kuppel selbst: npdome.py): runder Dielenboden, freie Rückwand mit Galerie,
    Förderband, Werkbänke, Regale und die große Spielzeugmaschine."""
    ws = root('np_workshop')
    X, Y, EAV, TH = 11.0, 6.5, 5.5, 0.35
    # ---------- innen ----------
    ib = B()
    # Dielenboden: runde Scheibe unter der Kuppel (Kuppelmitte liegt bei Blender y = +1)
    FR, FY, x = 13.05, 1.0, -13.05
    while x < FR - 0.05:
        xm = min(x + 0.5, FR); half = math.sqrt(max(0.0, FR * FR - max(abs(x), abs(xm)) ** 2))
        if half > 0.2: ib.box(((x + xm) / 2, FY, 0.32), (xm - x - 0.02, 2 * half, 0.04), random.choice(['#a77a4a', '#9a6e40', '#b08452', '#966a3c']), noise=0.05)
        x = xm
    for i in range(72):                      # Sockelrand
        a0, a1 = 2 * math.pi * i / 72, 2 * math.pi * (i + 1) / 72
        ib.tube([(FR * math.cos(a0), FY + FR * math.sin(a0), 0.2), (FR * math.cos(a1), FY + FR * math.sin(a1), 0.2)], 0.17, '#6d7280', seg=5, caps=False)
    for k, (r, c) in enumerate(((3.4, '#f0e2c2'), (3.28, '#8e1d26'), (2.92, '#e8b13a'), (2.84, '#1f5a3e'), (2.4, '#e8b13a'), (2.32, '#a8282e'))):   # runder Teppich vorn in der Mitte
        ib.cyl((0, -2.2, 0.342 + k * 0.003), r, 0.003, c, seg=40)
    for i in range(72): ib.box((math.cos(i * math.pi / 36) * 3.47, -2.2 + math.sin(i * math.pi / 36) * 3.47, 0.343), (0.16, 0.035, 0.006), '#f0e2c2', rot=R(i * 5, 'Z'))   # Fransen
    ib.prism(star(1.75, 0.8, 8), 0.360, 0.362, '#e8b13a', M=T(0, -2.2, 0)); ib.prism(star(1.45, 0.62, 8), 0.362, 0.365, '#f0e2c2', M=T(0, -2.2, 0)); ib.cyl((0, -2.2, 0.366), 0.42, 0.003, '#a8282e', seg=20)
    for i in range(12):
        a = 2 * math.pi * (i + 0.5) / 12
        for q in range(3): ib.box((math.cos(a) * 2.62, -2.2 + math.sin(a) * 2.62, 0.3565), (0.3, 0.035, 0.003), '#f0e2c2', rot=R(q * 60 + math.degrees(a), 'Z'))
    # freie Rückwand mit Galerie
    LIN = ['#c89a64', '#bf9058', '#d0a46e']
    BW = 9.6
    boards_x(ib, -BW, BW, 0.34, 4.5, Y - TH - 0.03, 0.25, LIN, w=0.7, seam='#7a5230')
    span_box(ib, -BW - 0.15, BW + 0.15, Y - TH - 0.75, Y - TH + 0.4, 4.5, 4.66, '#8a5a32', noise=0.05)
    for k in range(25):
        x = -BW + k * 2 * BW / 24
        span_box(ib, x - 0.05, x + 0.05, Y - TH - 0.72, Y - TH - 0.62, 4.66, 5.4, '#e8b13a' if k % 4 == 0 else '#f3e6c8')
    span_box(ib, -BW - 0.1, BW + 0.1, Y - TH - 0.75, Y - TH - 0.59, 5.4, 5.52, '#a8282e')
    for x in (-BW, -BW / 2, 0, BW / 2, BW):
        span_box(ib, x - 0.16, x + 0.16, Y - TH - 0.2, Y - TH + 0.36, 0.34, 4.5, '#5a3420', noise=0.05)
    x = -9.0
    while x < 9.0:                           # Päckchen auf der Galerie
        w = random.uniform(0.35, 0.7)
        gift(ib, (x + w / 2, Y - TH - 0.15, 4.66), (w, 0.5, w * 0.9), turn=random.uniform(-9, 9))
        x += w + random.uniform(0.15, 0.9)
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
        gift(ib, (random.uniform(8.8, 9.9), random.uniform(BY - 0.6, BY + 0.6), 0.9), (s, s, s), turn=random.uniform(0, 90))
    # Werkbänke (je Seite zwei): dicke Platte, gedrechselte Beine, Schraubstock, Farbtöpfe, Hobelspäne, halbfertiges Spielzeug, Lampe
    for q, (cx, cy) in enumerate(((-8.2, 0.2), (-8.2, -2.8), (8.2, 0.2), (8.2, -2.8))):
        sd = -1 if cx < 0 else 1
        sbox(ib, (cx, cy, 0.9), (2.5, 1.06, 0.12), '#b08452', ch=0.04, rough=0.006); ib.box((cx, cy, 0.8), (2.2, 0.84, 0.12), '#8a5a32', ch=0.02)
        for dx in (-1.0, 1.0):
            for dy in (-0.36, 0.36): ib.lathe([(0, 0.34), (0.07, 0.34), (0.085, 0.4), (0.05, 0.47), (0.075, 0.6), (0.05, 0.72), (0.075, 0.76), (0.075, 0.8)], '#6a4326', seg=9, M=T(cx + dx, cy + dy, 0))
        ib.box((cx, cy, 0.5), (2.1, 0.8, 0.05), '#7a5230', ch=0.015)
        gift(ib, (cx - 0.6, cy, 0.525), (0.34, 0.3, 0.2), q); gift(ib, (cx + 0.55, cy + 0.05, 0.525), (0.42, 0.34, 0.18), q + 2, 12)
        ib.cyl((cx - 0.55, cy + 0.12, 0.985), 0.022, 0.34, '#8a5a32', seg=8, rot=R(90, 'Y') @ R(20, 'X')); ib.box((cx - 0.4, cy + 0.16, 0.995), (0.07, 0.17, 0.07), STEEL, ch=0.015, rot=R(20, 'Z'))       # Hammer
        for k in range(4):   # Farbtöpfe mit Pinsel
            c = ('#ff5a4a', '#5ad2ff', '#ffd25a', '#7dd88a')[k]; px, py = cx + 0.22 + k * 0.17, cy + 0.3 - 0.05 * (k % 2)
            ib.cyl((px, py, 1.02), 0.065, 0.12, '#dfe3ea', seg=10); ib.cyl((px, py, 1.081), 0.056, 0.006, c, seg=10); ib.box((px, py, 1.03), (0.12, 0.134, 0.04), c, ch=0.01)
        ib.cyl((cx + 0.41, cy + 0.27, 1.16), 0.01, 0.26, '#c89a64', seg=5, rot=R(18, 'Y')); ib.ell((cx + 0.36, cy + 0.27, 1.05), (0.016, 0.016, 0.04), '#5a3a22', seg=5, rings=4)
        ib.box((cx + sd * 1.12, cy - 0.32, 1.02), (0.2, 0.26, 0.13), '#55606e', ch=0.03); ib.cyl((cx + sd * 1.12, cy - 0.5, 1.02), 0.018, 0.22, STEEL, seg=6, rot=R(90, 'X')); ib.cyl((cx + sd * 1.12, cy - 0.6, 1.02), 0.012, 0.2, STEEL, seg=5)   # Schraubstock
        for k in range(9): ib.tube([(cx - 0.05 + random.uniform(-0.4, 0.4) + math.cos(a) * 0.03, cy - 0.22 + (k % 5) * 0.045 + a * 0.006, 0.985 + math.sin(a) * 0.026) for a in [i * 1.05 for i in range(6)]], 0.006, '#e0b880', seg=4, caps=False)   # Hobelspäne
        if q % 2 == 0:      # Holzlokomotive im Bau
            ib.box((cx + 0.1, cy - 0.14, 1.04), (0.42, 0.18, 0.06), '#c4262e', ch=0.02); ib.cyl((cx + 0.04, cy - 0.14, 1.13), 0.075, 0.26, '#2f6fb3', seg=12, rot=R(90, 'Y')); ib.box((cx + 0.24, cy - 0.14, 1.16), (0.13, 0.17, 0.2), '#e8b13a', ch=0.02); ib.cyl((cx - 0.04, cy - 0.14, 1.23), 0.028, 0.09, '#2a2a33', seg=8)
            for wx in (-0.04, 0.12, 0.26):
                for wy in (-0.24, -0.04): ib.cyl((cx + wx, cy + wy, 1.005), 0.05, 0.03, '#2a2a33', seg=10, rot=R(90, 'X'))
        else:               # Nussknacker trocknet
            ib.cyl((cx + 0.02, cy - 0.12, 1.06), 0.07, 0.16, '#1b1b22', seg=10); ib.cyl((cx + 0.02, cy - 0.12, 1.22), 0.085, 0.18, '#c4262e', seg=10); ib.cyl((cx + 0.02, cy - 0.12, 1.36), 0.062, 0.11, '#f0c8a0', seg=10); ib.cyl((cx + 0.02, cy - 0.12, 1.49), 0.07, 0.15, '#1b1b22', seg=10); ib.cyl((cx + 0.02, cy - 0.12, 1.425), 0.074, 0.02, GOLD, seg=10); ib.box((cx + 0.02, cy - 0.185, 1.325), (0.07, 0.03, 0.05), '#fbf8f0', ch=0.01)
        ib.tube(curve([(cx - 1.08, cy + 0.38, 0.96), (cx - 1.08, cy + 0.38, 1.5), (cx - 0.98, cy + 0.3, 1.72), (cx - 0.78, cy + 0.14, 1.66)], 4), 0.018, IRON, seg=6)   # Arbeitslampe
        ib.lathe([(0.03, 1.68), (0.09, 1.63), (0.17, 1.5), (0.18, 1.49), (0.1, 1.6)], '#2d6e4a', seg=14, M=T(cx - 0.76, cy + 0.12, 0)); ib.ell((cx - 0.76, cy + 0.12, 1.54), (0.07, 0.07, 0.06), '#fff3c4', m='shine', seg=8, rings=5)
        for dx in (-0.5, 0.55):   # Hocker mit Kissen
            hx, hy = cx + dx, cy - 0.86
            for a in (0.8, 2.4, 3.9, 5.5): ib.cyl((hx + math.cos(a) * 0.14, hy + math.sin(a) * 0.14, 0.5), 0.022, 0.34, '#6a4326', seg=6)
            ib.cyl((hx, hy, 0.68), 0.2, 0.05, '#8a5a32', seg=14); ib.ell((hx, hy, 0.72), (0.185, 0.185, 0.05), ('#c4262e', '#2d8a5a')[q % 2], seg=12, rings=5)
    # Regale an der Rückwand über dem Band, voller Spielzeug; Wunschzettel an der Wand
    shelf_rng, n_toy = random.Random(41), 0
    for z in (2.1, 3.1):
        span_box(ib, -7.8, 7.8, Y - TH - 0.45, Y - TH, z, z + 0.06, '#8a5a32')
        x = -7.6
        while x < 7.4:
            w = random.uniform(0.25, 0.5)
            if abs(x + w / 2 - 5.5) < 1.6 or abs(x + w / 2 + 5.5) < 1.6:
                x += w + 0.1; continue
            c = random.choice([RED, '#2f6fb3', GOLD, '#2d8a5a', '#c2587a', '#c0703e', '#f4f1e8'])
            as_box = random.random() < 0.5
            if shelf_rng.random() < 0.42:   # Lücke: hier steht echtes Spielzeug (die Anker ws_toy_<Art>_<n> setzt northpole.js); eigener Zufall, damit der Rest des Modells gleich bleibt
                empty('ws_toy_%s_%d' % (shelf_rng.choice(('teddy', 'train', 'drum', 'box', 'horse')), n_toy), (x + w / 2, Y - TH - 0.22, z + 0.06), ws); n_toy += 1
            elif as_box: ib.box((x + w / 2, Y - TH - 0.22, z + 0.06 + w * 0.4), (w, 0.3, w * 0.8), c, ch=0.02)
            else: ib.cyl((x + w / 2, Y - TH - 0.22, z + 0.06 + w * 0.35), w * 0.4, w * 0.7, c, seg=8)
            x += w + 0.08
    for k in range(18):
        x = random.uniform(-3.5, 3.5); z = random.uniform(2.4, 3.75)
        ib.box((x, Y - TH - 0.04 - k * 0.0006, z), (0.32, 0.01, 0.42), random.choice(['#fffdf4', '#f6efdc', '#eef4ff']), rot=R(random.uniform(-12, 12), 'Y'))
    ib.box((0, Y - TH - 0.27, 4.0), (3.0, 0.07, 0.56), GOLD, ch=0.03); ib.box((0, Y - TH - 0.3, 4.0), (2.86, 0.05, 0.44), '#1d4f36', ch=0.015)   # Schild „Wunschzettel“ vor dem Pfosten
    text(ib, 'Wunschzettel', 0.3, (0, Y - TH - 0.327, 4.0), col='#ffd25a', face='-y', maxw=2.5)
    for x in (-1.2, 1.2): ib.cyl((x, Y - TH - 0.27, 4.4), 0.014, 0.3, IRON, seg=5)
    # Tannengirlande am Geländer, rote Schleifen an den Pfosten
    for k in range(4):
        x0 = -BW + k * BW / 2; fir_garland(ib, [(x0 + BW / 2 * i / 8, Y - TH - 0.78, 5.42 - 0.42 * math.sin(math.pi * i / 8)) for i in range(9)], 0.11, 0.42, 20 + k)
    for x in (-BW, -BW / 2, 0, BW / 2, BW):
        for s in (-1, 1): strip(ib, [(x + s * u * 0.36, Y - TH - 0.84, 5.42 + z * 0.36) for u, z in curve([(0, 0.02), (0.5, 0.45), (0.95, 0.4), (0.85, 0.05), (0, 0)], 2)], 0.12, '#c4262e', (0, 1, 0), 0.015); strip(ib, [(x + s * u, Y - TH - 0.85, 5.42 - z) for u, z in ((0, 0), (0.1, 0.22), (0.13, 0.5))], 0.1, '#c4262e', (1, 0, 0), 0.015)
        ib.ell((x, Y - TH - 0.88, 5.44), (0.07, 0.06, 0.07), '#a01c24', seg=8, rings=5)
    # Hängelampen
    for i, x in enumerate((-5.5, 0, 5.5)):
        ib.cyl((x, 0, EAV + 1.2), 0.015, 4.8, IRON, seg=4)
        ib.lathe([(0.02, EAV - 1.1), (0.45, EAV - 1.35), (0.5, EAV - 1.4)], '#2d6e4a', seg=12, M=T(x, 0, 0))
        ib.ell((x, 0, EAV - 1.42), (0.16, 0.16, 0.1), '#fff3c4', m='shine', seg=8, rings=4)
        empty('ws_light_%d' % (i + 1), (x, 0, EAV - 1.5), ws)
    # großer Geschenkesack neben dem Tor (innen)
    vs, fs, n = [], [], 30
    for r, z in ((0.55, 0.34), (0.8, 0.55), (0.86, 0.95), (0.74, 1.35), (0.56, 1.6), (0.52, 1.68), (0.66, 1.88), (0.6, 1.9), (0.44, 1.66)):
        for j in range(n): a = 2 * math.pi * j / n; f = 1 + 0.045 * math.sin(a * 8) * z; vs.append((-6.4 + math.cos(a) * r * f, -4.6 + math.sin(a) * r * f * 0.9, z))
    for i in range(8):
        for j in range(n): fs.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    ib.add(vs, fs, '#b08a5a', smooth=True); ib.tube([(-6.4 + math.cos(a) * 0.56, -4.6 + math.sin(a) * 0.5, 1.68) for a in [2 * math.pi * i / 20 for i in range(20)]], 0.03, '#c4262e', seg=6, cyclic=True)
    for k, (dx, dy, dz) in enumerate(((-0.22, -0.1, 0), (0.24, -0.12, 0.02), (0.02, 0.2, 0.06), (0, -0.05, 0.28))): gift(ib, (-6.4 + dx, -4.6 + dy, 1.62 + dz), (0.36, 0.34, 0.3), k, k * 27)
    for cx, cy in ((-10.6, 3.4), (10.8, 2.2), (-8.6, 8.4), (8.9, 8.0), (11.3, -1.6), (-11.4, -1.0)):   # Geschenkestapel
        z = 0.34
        for k in range(3):
            w = 1.1 - k * 0.27
            gift(ib, (cx + random.uniform(-0.15, 0.15), cy + random.uniform(-0.15, 0.15), z), (w, w * 0.9, w * 0.8), turn=random.uniform(0, 45), schleife=k == 2)
            z += w * 0.8
    # große Spielzeugmaschine hinter der Rückwand: Kessel, Rohre, Trichter
    MY = 8.6
    ib.cyl((0, MY, 3.3), 1.9, 6.0, '#2f6fb3', seg=20)
    for z in (1.2, 3.4, 5.6):
        ib.cyl((0, MY, z), 2.02, 0.22, GOLD, seg=20)
    ib.ell((0, MY, 6.3), (1.9, 1.9, 0.9), '#c0703e', seg=20, rings=8)
    ib.lathe([(0.35, 6.9), (0.45, 7.5), (1.25, 8.2), (1.3, 8.35), (0.4, 7.55)], '#d9a12e', seg=16, M=T(0, MY, 0))
    for s in (-1, 1):
        ib.cyl((s * 4.3, MY - 0.4, 2.6), 1.05, 4.6, '#a8282e', seg=16)
        for z in (1.6, 3.6):
            ib.cyl((s * 4.3, MY - 0.4, z), 1.12, 0.18, GOLD, seg=16)
        ib.ell((s * 4.3, MY - 0.4, 4.9), (1.05, 1.05, 0.55), '#c0703e', seg=16, rings=6)
        ib.tube([(s * 4.3, MY - 0.4, 5.3), (s * 4.3, MY - 0.4, 6.3), (s * 3.2, MY - 0.2, 6.8), (s * 1.7, MY, 6.3)], 0.24, '#c0703e', seg=8)
        ib.tube([(s * 5.3, MY - 0.4, 1.4), (s * 6.8, MY - 0.6, 1.4), (s * 7.2, MY - 1.1, 2.4), (s * 7.2, MY - 1.7, 3.2)], 0.3, '#9aa3b2', seg=8)
    pipe = [(2.6, MY - 1.2, 0.4), (2.6, MY - 1.5, 3.0), (2.6, MY - 1.7, 5.6), (2.1, MY - 1.2, 6.4), (1.2, MY - 0.8, 6.6)]   # Zuckerstangen-Rohr
    for k, (a, c) in enumerate(zip(pipe, pipe[1:])):
        for j in range(5):
            p0 = tuple(a[i] + (c[i] - a[i]) * j / 5 for i in range(3)); p1 = tuple(a[i] + (c[i] - a[i]) * (j + 1) / 5 for i in range(3))
            ib.tube([p0, p1], 0.22, '#c4262e' if (k * 5 + j) % 2 else '#f6f2ea', seg=8)
    for k, c in enumerate(('#ff5a4a', '#ffd25a', '#7dff8a', '#5ad2ff', '#ff8ad8')):
        ib.ell((-0.8 + k * 0.4, MY - 1.9, 5.9), (0.13, 0.09, 0.13), c, m='fairy', seg=8, rings=5)
    ib.ell((0, MY - 1.88, 5.1), (0.5, 0.08, 0.5), '#f4f1e8', seg=16, rings=6)      # Druckanzeige
    ib.box((0.14, MY - 1.97, 5.22), (0.06, 0.03, 0.42), '#c4262e', rot=R(-48, 'Y'))
    for i, (gx, gz, gr, col) in enumerate(((-2.35, 5.75, 0.95, '#e8b13a'), (-3.55, 6.65, 0.6, '#c4262e'), (2.5, 5.9, 0.8, '#2d8a5a'))):   # Zahnräder (drehen sich)
        g = B(); n = 12
        poly = [(math.cos(2 * math.pi * k / (4 * n)) * (gr if k % 4 < 2 else gr * 0.8), math.sin(2 * math.pi * k / (4 * n)) * (gr if k % 4 < 2 else gr * 0.8)) for k in range(4 * n)]
        gy = MY - 2.05 - i * 0.03
        g.prism(poly, -0.09, 0.09, col, M=T(gx, gy, gz) @ R(90, 'X'))
        g.cyl((gx, gy - 0.13, gz), gr * 0.22, 0.1, STEEL, seg=10, rot=R(90, 'X'))
        for a in (0, 60, 120):
            g.box((gx, gy - 0.1, gz), (gr * 1.2, 0.04, 0.09), STEEL, rot=R(a, 'Y'))
        g.obj('ws_gear_%d' % (i + 1), pivot=(gx, gy, gz), parent=ws)
    ib.obj('np_workshop_inside', parent=ws)
    empty('ws_belt', (-8.0, BY, BZ), ws)


# =====================================================================================================================
#  Nordpol: gestreifter Pfahl mit Goldkugel, Wegweiser, Schneehügel
# =====================================================================================================================
def pole():
    pl = root('np_pole')
    b = B()
    b.ell((0, 0, 0), (1.9, 1.9, 0.45), SNOWB, seg=16, rings=6)
    b.cyl((0, 0, 0.55), 0.42, 0.5, '#6d7280', seg=12)
    b.cyl((0, 0, 0.84), 0.48, 0.1, GOLD, seg=14)

    # Pfahl mit Spirale: je Farbband eigene, verdrehte Flächen, damit die Farbkanten scharf sind
    N, M, R0 = 32, 80, 0.17
    for k in range(N):
        vs, fs = [], []
        for i in range(M + 1):
            z = 0.85 + 4.4 * i / M
            for j in (0, 1):
                a = 2 * math.pi * ((k + j) / N - z * 0.45)
                vs.append((R0 * math.cos(a), R0 * math.sin(a), z))
        for i in range(M):
            fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        b.add(vs, fs, RED if k < N // 2 else '#f6f4ee', smooth=True)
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
#  Großer Weihnachtsbaum: buschige, hängende Zweige mit Schnee, Kugeln, Goldgirlande, Lichterkette und Päckchen am Fuß
# =====================================================================================================================
def tree():
    tr = root('np_tree'); b, fl = B(), B(); rng = random.Random(77)
    b.cyl((0, 0, 0.6), 0.36, 1.3, '#5a3a22', seg=12, r2=0.3)
    b.lathe([(3.3, -0.05), (3.0, 0.08), (2.2, 0.2), (1.2, 0.3), (0, 0.34)][::1], SNOWB, seg=30)
    N_T, RB, Z0, Z1 = 15, 3.55, 1.35, 10.5
    rad = lambda z: RB * (1 - (z - Z0) / (Z1 - Z0 + 0.25)) ** 0.92 + 0.12
    b.lathe([(0.3, Z0 - 0.3), (rad(Z0) * 0.62, Z0 - 0.1), (rad(4) * 0.6, 4), (rad(7) * 0.6, 7), (0.05, Z1 + 0.1)], '#0f3a26', seg=16)   # dunkler Kern
    G = ['#1d5a3c', '#236847', '#2a7350', '#1a5236']
    for k in range(N_T):
        z = Z0 + (Z1 - Z0) * (k / (N_T - 1)) ** 0.93; r = rad(z); n = max(6, int(round(5 + r * 4.4))); L0 = r * 0.25
        for j in range(n):
            a = 2 * math.pi * (j + 0.5 * (k % 2)) / n + rng.uniform(-0.07, 0.07); rr = r * rng.uniform(0.9, 1.08); ca, sa = math.cos(a), math.sin(a); g = rng.choice(G)
            wid = min(0.52, math.pi * r / n * 1.25); drop = 0.26 * rr ** 0.8 + 0.1
            def at(t, s, up=0.0):   # t längs des Zweigs, s quer (-1..1)
                q = L0 + (rr - L0) * t; zz = z + 0.3 * r ** 0.5 * (1 - t) - drop * t ** 1.6 + 0.1 * t ** 5 + up - abs(s) * wid * 0.42
                w = s * wid * (0.5 + 1.1 * t - 1.35 * t * t * t); return (ca * q - sa * w, sa * q + ca * w, zz)
            S = 9; top, fs, low = [], [], []
            for i in range(S + 1):
                t = i / S; ser = 1.12 if i % 2 else 0.52
                top += [at(t, -ser), at(t, 0, 0.05), at(t, ser)]
            for i in range(S):
                o = i * 3; fs += [(o, o + 3, o + 4, o + 1), (o + 1, o + 4, o + 5, o + 2)]
            hi = lambda p, z=z, g=g: tuple(c * (0.72 + 0.5 * min(1, max(0, (p.z - z + 0.75) / 0.95))) for c in C(g))
            b.add(top, fs, hi, smooth=True); b.add([(x, y, zz - 0.02) for x, y, zz in top], [f[::-1] for f in fs], '#123f2a', smooth=True)
            # Schnee liegt auf der Zweigmitte und der Spitze
            if rng.random() < 0.86:
                s0, s1 = rng.uniform(0.12, 0.4), rng.uniform(0.86, 0.97); sn, sf = [], []
                for i in range(6):
                    t = s0 + (s1 - s0) * i / 5; ww = 0.5 * math.sin(math.pi * min(1, 0.12 + i / 5 * 0.8)) ** 0.6 * rng.uniform(0.8, 1.15); hh = 0.13 if 0 < i < 5 else 0.05
                    sn += [at(t, -ww, 0.05), at(t, -ww * 0.45, hh), at(t, ww * 0.45, hh), at(t, ww, 0.05)]
                for i in range(5):
                    o = i * 4; sf += [(o + q, o + 4 + q, o + 5 + q, o + 1 + q) for q in range(3)]
                b.add(sn, sf, SNOWB, smooth=True)
            if (j + k) % 3 == 0 and k < N_T - 1:   # Kugeln hängen an den Zweigspitzen
                p = at(0.93, 0); s = 0.15 if k < 9 else 0.11; c = rng.choice(['#c4262e', '#e8b13a', '#c4262e', '#2f6fb3', '#dfe5f0', '#c2587a'])
                b.ell((p[0], p[1], p[2] - s * 1.25), (s, s, s), c, seg=9, rings=6); b.cyl((p[0], p[1], p[2] - s * 0.22), s * 0.3, s * 0.3, GOLD, seg=6)
    cols = ['#ffd25a', '#ff5a4a', '#fff3c4', '#5ad2ff', '#fff3c4', '#7dff8a']; NL, turns = 170, 9
    for i in range(NL):   # Lichterkette in Spiralen
        t = (i + 0.5) / NL; z = Z0 + 0.1 + (Z1 - Z0) * (1 - (1 - t) ** 1.35) * 0.98; a = t * turns * 2 * math.pi; r = rad(z) * 0.9 + 0.05
        fl.ell((math.cos(a) * r, math.sin(a) * r, z - 0.02 - 0.1 * r ** 0.5 + 0.05 * math.sin(i * 2.4)), (0.055, 0.055, 0.075), cols[i % 6], m='fairy', seg=5, rings=4)
    for q in range(5):    # Goldgirlande, in Bögen gelegt
        z = 1.9 + q * 1.75; pts = []
        for i in range(49):
            a = 2 * math.pi * i / 48 + q; zz = z - 0.2 * abs(math.sin(a * 4)); pts.append((math.cos(a) * rad(zz + 0.45) * 0.93, math.sin(a) * rad(zz + 0.45) * 0.93, zz))
        b.tube(pts, 0.035, GOLD, seg=5)
    for i, (a, r, w, d, h) in enumerate([(-1.9, 2.95, 0.75, 0.6, 0.55), (-1.45, 3.05, 0.5, 0.5, 0.42), (-1.05, 2.9, 0.62, 0.62, 0.72), (-0.6, 3.05, 0.55, 0.42, 0.36), (-2.4, 3.05, 0.5, 0.7, 0.4), (-0.15, 2.95, 0.7, 0.55, 0.5), (0.4, 3.0, 0.5, 0.5, 0.5), (3.6, 3.0, 0.6, 0.5, 0.45)]):
        gift(b, (math.cos(a) * r, math.sin(a) * r, 0.03), (w, d, h), i, math.degrees(a) + 90 + rng.uniform(-25, 25))
    b.obj('np_tree_body', parent=tr); fl.obj('np_tree_lights', parent=tr)
    sb = B(); st = star(0.78, 0.33)   # Stern mit erhabener Mitte
    for s in (-1, 1): sb.add([(0, s * 0.2, 11.05)] + [(x, 0, 11.05 + y) for x, y in st], [((0, 1 + i, 1 + (i + 1) % 10) if s < 0 else (0, 1 + (i + 1) % 10, 1 + i)) for i in range(10)], '#ffd25a', m='shine')
    sb.cyl((0, 0, 10.45), 0.06, 0.6, GOLD, seg=8); sb.obj('np_tree_star', parent=tr)
    empty('tree_star', (0, 0, 11.05), tr)


# =====================================================================================================================
#  Wichtelhäuser: drei Sorten (Blockhaus mit Holzstapel, rotes Haus mit Gaube, Fachwerk mit Zuckerstangen-Vordach)
#  Fenster immer bei x = ±1,45, z = 0,95..1,75 (das Fenstermuster in northpole.js rechnet damit)
# =====================================================================================================================
COTTAGES = ('np_cottage', 'np_cottage_2', 'np_cottage_3')


def cottage(name='np_cottage', sort=0):
    ct = root(name); b = B(); W, D, H = 2.3, 2.0, 2.4; F = -D - 0.12; RG = H + (1.9, 2.25, 2.05)[sort]; rng = random.Random(40 + sort)
    for i in range(26):   # Sockel aus runden Feldsteinen
        a = 2 * math.pi * i / 26; c, s = math.cos(a), math.sin(a); k = 1 / max(abs(c) / (W + 0.1), abs(s) / (D + 0.1))
        b.ell((c * k, s * k, 0.1), (0.34, 0.3, 0.2), rng.choice(['#7d828f', '#6d7280', '#8b909c']), seg=8, rings=6)
    span_box(b, -W + 0.05, W - 0.05, -D + 0.05, D - 0.05, 0.05, H, '#6a4326')
    if sort == 0:
        logs = ['#8a5a32', '#7c4f2b', '#94643a']
        for i in range(9):
            z = 0.25 + i * (H - 0.25) / 9 + (H - 0.25) / 18
            for s in (-1, 1):
                b.cyl((0, s * D, z), 0.135, 2 * W + 0.4, rng.choice(logs), seg=8, rot=R(90, 'Y')); b.cyl((s * W, 0, z + 0.06), 0.135, 2 * D + 0.4, rng.choice(logs), seg=9, rot=R(90, 'X'))
        gcol = '#7c4f2b'
    else:
        paint = ['#a5302c', '#b03a34', '#9a2a28'] if sort == 1 else ['#efe0c0', '#f4e8cc', '#e9d8b4']; trim = '#f3e6c8' if sort == 1 else '#5a3420'; gcol = paint[0]
        boards_x(b, -W, W, 0.2, H, -D - 0.06, 0.12, paint, w=0.3, seam='#5e1a18' if sort == 1 else '#b9a47c')
        boards_x(b, -W, W, 0.2, H, D - 0.06, 0.12, paint, w=0.3, seam='#5e1a18' if sort == 1 else '#b9a47c')
        for s in (-1, 1): boards_y(b, -D, D, 0.2, H, s * (W + 0.06), 0.12, paint, w=0.3, seam='#5e1a18' if sort == 1 else '#b9a47c')
        for x in (-W, W):
            for y in (-D, D): b.box((x, y, (H + 0.2) / 2), (0.22, 0.22, H - 0.1), trim, ch=0.03)
        for y in (-D - 0.07, D + 0.07): b.box((0, y, H - 0.06), (2 * W + 0.3, 0.08, 0.16), trim, ch=0.03)
        if sort == 2:   # Fachwerkstreben
            for x, r in ((-2.08, 0), (2.08, 0), (-0.75, 18), (0.75, -18)): b.box((x, F + 0.03, 1.3), (0.12, 0.06, 2.1), trim, ch=0.025, rot=R(r, 'Y'))
            b.box((0, F + 0.03, 1.95), (2 * W, 0.06, 0.12), trim, ch=0.025)
    for x0, x1 in ((-W - 0.05, -W + 0.1), (W - 0.1, W + 0.05)): gable(b, x0, x1, D, H, RG, gcol)
    for s in (-1, 1):   # rundes Giebelfenster und Giebelbretter mit Schnitzkante
        b.cyl((s * (W + 0.07), 0, H + 0.75), 0.36, 0.08, CREAM_W, seg=16, rot=R(90, 'Y')); b.cyl((s * (W + 0.1), 0, H + 0.75), 0.27, 0.08, '#ffc870', m='shine', seg=16, rot=R(90, 'Y'))
        for r in (0, 90): b.box((s * (W + 0.15), 0, H + 0.75), (0.03, 0.05, 0.56), CREAM_W, rot=R(r, 'X'))
    dz = RG - H; ang = math.degrees(math.atan2(dz, D + 0.1)); L = math.hypot(D + 0.1, dz) + 0.32
    for s in (-1, 1):
        k = L / 2 / math.hypot(D + 0.1, dz); b.box((0, s * (D + 0.1) * k, RG - dz * k), (2 * W + 0.9, L, 0.16), ('#7a2a24', '#4a3226', '#3f5a4a')[sort], ch=0.04, rot=R(-s * ang, 'X'))
        for x in (-W - 0.47, W + 0.47):   # Ortgang
            b.box((x, s * (D + 0.1) * k, RG - dz * k), (0.07, L, 0.26), CREAM_W if sort else '#8a5a32', ch=0.025, rot=R(-s * ang, 'X'))
    snow_roof(b, -W, W, D + 0.1, H + 0.02, RG + 0.06, th=0.42, seed=sort + 1)
    ey, ez = -(D + 0.1) - 0.36, H - dz / (D + 0.1) * 0.36
    for i in range(15):
        x = -W - 0.35 + (2 * W + 0.7) * (i + rng.uniform(0.2, 0.8)) / 15; ln = rng.uniform(0.12, 0.42); b.cyl((x, ey, ez - ln / 2 + 0.02), 0.004, ln, '#cfe6ff', seg=5, r2=0.04, caps=False)
    # Tür: rund, mit Bohlen, Bändern, Kranz, Stufe und Laterne
    dcol = ('#2d6e4a', '#e8b13a', '#a8222a')[sort]
    arch = lambda r, y0, z0=0.2, zc=1.42: [(-r, z0)] + [(-r * math.cos(math.pi * i / 14), zc + r * math.sin(math.pi * i / 14)) for i in range(15)] + [(r, z0)]
    b.prism(arch(0.62, 0), D + 0.1, D + 0.2, '#8d929e' if sort == 0 else CREAM_W, M=XZ); b.prism(arch(0.5, 0), D + 0.2, D + 0.25, dcol, M=XZ)
    for x in (-0.3, -0.1, 0.1, 0.3): b.box((x, F - 0.14, 0.95), (0.018, 0.012, 1.4), '#1c2a22')
    for z in (0.55, 1.25): b.box((-0.18, F - 0.14, z), (0.56, 0.02, 0.06), IRON, ch=0.01)
    b.ell((0.36, F - 0.18, 0.92), (0.05, 0.05, 0.05), GOLD, seg=8, rings=6); wreath(b, (0, F - 0.26, 1.5), 0.24, 5 + sort)   # ganz vor dem Türblatt: die Zweige stehen 11 cm nach allen Seiten ab
    sbox(b, (0, F - 0.42, 0.08), (1.5, 0.62, 0.17), '#7d828f', ch=0.05, rough=0.02); b.ell((-0.5, F - 0.45, 0.17), (0.32, 0.25, 0.06), SNOWB, seg=10, rings=5)
    b.box((0.78, F - 0.1, 1.72), (0.05, 0.24, 0.05), IRON); lantern(b, 0.78, F - 0.2, 1.36, 0.8)
    for x in (-1.45, 1.45):
        sh = ('#a8222a', '#2f6e4c', '#2f5f8f')[sort]
        span_box(b, x - 0.45, x + 0.45, -D - 0.2, -D - 0.13, 0.95, 1.75, '#ffcf7a', m='window')
        for (cx, cz, sx, sz) in ((x, 1.79, 1.06, 0.09), (x - 0.49, 1.35, 0.08, 0.9), (x + 0.49, 1.35, 0.08, 0.9), (x, 1.35, 0.045, 0.8), (x, 1.4, 0.9, 0.045)): b.box((cx, -D - 0.2, cz), (sx, 0.09, sz), CREAM_W, ch=0.015)
        for s in (-1, 1):
            cx = x + s * 0.68; b.box((cx, -D - 0.19, 1.35), (0.27, 0.05, 0.86), sh, ch=0.02)
            for z in (1.12, 1.58): b.box((cx, -D - 0.225, z), (0.19, 0.02, 0.3), tuple(c * 0.72 for c in C(sh)), ch=0.0)
        b.box((x, -D - 0.33, 0.86), (1.12, 0.3, 0.16), '#6a4326', ch=0.04); b.ell((x, -D - 0.33, 0.96), (0.52, 0.15, 0.06), SNOWB, seg=12, rings=5)
        for k in range(5): b.ell((x - 0.4 + k * 0.2, -D - 0.4, 0.99), (0.055, 0.055, 0.055), rng.choice([RED, '#c4262e', '#e8b13a']), seg=7, rings=5)
        fir_garland(b, [(x - 0.5, -D - 0.44, 0.93), (x, -D - 0.47, 0.88), (x + 0.5, -D - 0.44, 0.93)], 0.07, 9, sort + 9)
    # Schornstein aus Bruchsteinen
    cx, cy = 1.2, 0.6
    for r in range(7):
        for (dx, dy) in ((-0.14, -0.14), (0.14, -0.14), (-0.14, 0.14), (0.14, 0.14)):
            b.box((cx + dx, cy + dy, H + 0.95 + r * 0.22), (0.31, 0.31, 0.24), rng.choice(['#8c4a3c', '#7d4034', '#95564a', '#84828a']), ch=0.05, rot=R(rng.uniform(-6, 6), 'Z'))
    b.box((cx, cy, H + 2.46), (0.74, 0.74, 0.1), '#6d7280', ch=0.03); b.lathe([(0.42, H + 2.48), (0.44, H + 2.55), (0.33, H + 2.68), (0.2, H + 2.66)], SNOWB, seg=16, M=T(cx, cy, 0))
    if sort == 0:     # Holzstapel an der Wand, Hackklotz mit Axt
        for r in range(6):
            for k in range(8 - r % 2):
                y = -1.45 + k * 0.3 + 0.15 * (r % 2); b.cyl((W + 0.42, y, 0.17 + r * 0.25), 0.145, 0.62, '#7c4f2b', seg=9, rot=R(90, 'Y')); b.cyl((W + 0.735, y, 0.17 + r * 0.25), 0.115, 0.01, '#d2a468', seg=9, rot=R(90, 'Y'))
        b.ell((W + 0.42, -0.35, 1.62), (0.42, 1.35, 0.17), SNOWB, seg=14, rings=6)
    elif sort == 1:   # Gaube mit Fenster und Schneehaube
        y0 = -1.72; b.box((0, -0.95, H + 1.0), (1.3, 1.5, 1.6), '#b03a34', ch=0.03); b.box((0, y0 + 0.0, H + 1.25), (0.86, 0.1, 0.78), CREAM_W, ch=0.03); b.box((0, y0 - 0.04, H + 1.25), (0.68, 0.08, 0.6), '#ffc870', m='shine')
        b.box((0, y0 - 0.09, H + 1.25), (0.05, 0.03, 0.6), CREAM_W); b.box((0, y0 - 0.09, H + 1.25), (0.68, 0.03, 0.05), CREAM_W)
        gable_y = [(-0.68, H + 1.78), (0.68, H + 1.78), (0, H + 2.3)]; b.prism(gable_y, 0.2, 1.7, '#b03a34', M=XZ)
        vs, fs = [], []   # Schneehaube quer zum Hauptdach
        for i in range(13):
            for j in range(9):
                u, v = -1 + i / 6, j / 8; e = max(0, 1 - abs(u) ** 8) ** 0.5 * min(1, v * 5) ** 0.5; vs.append((u * 0.95, y0 - 0.22 + v * 1.9, H + 2.33 - 0.66 * abs(u) ** 1.15 + 0.24 * e))
        for i in range(12):
            for j in range(8): a = i * 9 + j; fs.append((a, a + 9, a + 10, a + 1))
        b.add(vs, fs, SNOWB, smooth=True)
        for i in range(3): b.cyl((W + 0.5, -0.9 + i * 0.62, 0.42), 0.27, 0.78, '#8a5a32', seg=12); [b.cyl((W + 0.5, -0.9 + i * 0.62, z), 0.285, 0.05, IRON, seg=12) for z in (0.2, 0.62)]; b.ell((W + 0.5, -0.9 + i * 0.62, 0.82), (0.27, 0.27, 0.1), SNOWB, seg=10, rings=5)
    else:             # Vordach auf Zuckerstangen-Pfosten
        for s in (-1, 1):
            for k in range(12): b.cyl((s * 0.82, F - 0.72, 0.1 + k * 0.17), 0.075, 0.172, '#c4262e' if k % 2 else '#f6f2ea', seg=10, caps=False)
            b.ell((s * 0.82, F - 0.72, 0.03), (0.24, 0.24, 0.1), SNOWB, seg=10, rings=5)
        vs, fs = [], []
        for i in range(15):
            for j in range(8):
                u, v = -1 + i / 7, j / 7; e = max(0, 1 - abs(u) ** 8) ** 0.5 * max(0, 1 - (2 * v - 1) ** 8) ** 0.5; vs.append((u * 1.12, F - 0.98 + v * 1.0, 2.62 - 0.5 * abs(u) ** 1.2 + 0.2 * e))
        for i in range(14):
            for j in range(7): a = i * 8 + j; fs.append((a, a + 8, a + 9, a + 1))
        b.add(vs, fs, SNOWB, smooth=True)
        for s in (-1, 1): b.box((s * 0.5, F - 0.48, 2.33), (1.24, 0.92, 0.07), '#3f5a4a', ch=0.02, rot=R(s * 25, 'Y'))
        b.ell((0, F - 0.92, 2.28), (0.13, 0.06, 0.13), GOLD, seg=10, rings=6)
        fir_garland(b, [(-0.82, F - 0.8, 2.08), (0, F - 0.84, 1.98), (0.82, F - 0.8, 2.08)], 0.08, 0.3, 4)
    fairy_line(b, [(-W - 0.4, ey - 0.06, ez), (-1.3, ey - 0.06, ez - 0.2), (0, ey - 0.06, ez - 0.02), (1.3, ey - 0.06, ez - 0.2), (W + 0.4, ey - 0.06, ez)], 16, 0.045)
    b.obj(name + '_body', parent=ct); empty('ct_smoke' if not sort else 'ct_smoke_%d' % sort, (cx, cy, H + 2.7), ct)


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
#  Schlitten des Weihnachtsmanns: geschwungener Korb mit Goldrand und Schnecken, roter Samt, Geschenkesack; Fahrtrichtung -Y (three +Z)
# =====================================================================================================================
SGREEN, SGREEN_D = '#1f7d46', '#145230'   # Schlitten wie in der Serie: grün mit Gold


def sleigh():
    sl = root('np_sleigh'); b = B(); ip = lambda kn, y: spline([(k, v) for k, v in kn], y)
    TOP = [(-1.85, 1.2), (-1.6, 1.04), (-1.25, 0.94), (-0.7, 0.92), (-0.1, 0.98), (0.4, 1.22), (0.9, 1.66), (1.35, 1.98), (1.7, 2.05)]
    BOT = [(-1.85, 0.82), (-1.6, 0.62), (-1.25, 0.51), (-0.7, 0.47), (-0.1, 0.45), (0.4, 0.45), (0.9, 0.46), (1.35, 0.54), (1.7, 0.78)]
    HW = [(-1.85, 0.42), (-1.6, 0.56), (-1.25, 0.67), (-0.7, 0.75), (-0.1, 0.78), (0.4, 0.8), (0.9, 0.8), (1.35, 0.76), (1.7, 0.68)]
    NY, NZ = 28, 8; Y = [-1.85 + 3.55 * i / NY for i in range(NY + 1)]
    pt = lambda y, t, off=0.0: ((ip(HW, y) - off) * (0.7 + 0.42 * math.sin(math.pi * (0.12 + 0.6 * t))), y, ip(BOT, y) + (ip(TOP, y) - ip(BOT, y)) * t)
    for s in (-1, 1):
        for off, col in ((0, SGREEN), (0.07, '#8e1d26')):
            vs = [(s * pt(y, j / NZ, off)[0], y, pt(y, j / NZ, off)[2]) for y in Y for j in range(NZ + 1)]; out = (s > 0) == (off == 0)
            fs = [(a, a + NZ + 1, a + NZ + 2, a + 1) if out else (a, a + 1, a + NZ + 2, a + NZ + 1) for i in range(NY) for j in range(NZ) for a in (i * (NZ + 1) + j,)]
            b.add(vs, fs, col, smooth=True)
        b.tube([(s * (pt(y, 1)[0] - 0.035), y, pt(y, 1)[2]) for y in Y], 0.055, GOLD, seg=8)
        b.tube([(s * (pt(y, 0.02)[0]), y, pt(y, 0.02)[2]) for y in Y], 0.04, GOLD, seg=8)
        b.tube([(s * (pt(y, 0.72)[0] + 0.012), y, pt(y, 0.72)[2]) for y in [-1.2 + 2.65 * i / 18 for i in range(19)]], 0.016, GOLD, seg=5)
        # Schnecke vorn, Schnörkel auf der Seite
        x = s * (pt(-1.85, 1)[0] - 0.035); swirl(b, (x, -1.85 - 0.02, 1.2 - 0.2), 0.2, 1.4, 0.05, GOLD, start=math.pi / 2, flip=1)
        for (cy, cz, r, st, fl_) in ((0.75, 1.02, 0.2, 0.3, 1), (0.28, 0.86, 0.13, 2.6, -1), (1.25, 1.3, 0.17, 2.4, 1)):
            swirl(b, (s * (pt(cy, 0.55)[0] + 0.02), cy, cz), r, 1.3, 0.022, GOLD, start=st, flip=fl_)
        for i in range(5): b.ell((s * (pt(-1.0 + i * 0.3, 0.42)[0] + 0.012), -1.0 + i * 0.3, pt(-1.0 + i * 0.3, 0.42)[2]), (0.02, 0.035, 0.035), GOLD, seg=8, rings=5)
        # Kufe: weite Schnecke vorn, geschwungene Stützen
        rx = s * 0.66; pts = curve([(rx, 1.95, 0.3), (rx, 1.7, 0.13), (rx, 1.1, 0.07), (rx, 0, 0.06), (rx, -1.2, 0.07), (rx, -1.85, 0.16), (rx, -2.25, 0.46), (rx, -2.3, 0.86), (rx, -2.05, 1.08), (rx, -1.82, 0.95), (rx, -1.84, 0.74), (rx, -2.0, 0.7)], 5)
        b.tube(pts, 0.055, GOLD, seg=8); b.ell((rx, -2.0, 0.7), (0.08, 0.09, 0.09), GOLD, seg=10, rings=6); b.ell((rx, 1.95, 0.3), (0.075,) * 3, GOLD, seg=10, rings=6)
        for y in (-1.15, -0.1, 1.0): b.tube(curve([(rx, y - 0.16, 0.07), (rx, y - 0.02, 0.24), (rx * 1.0, y + 0.02, 0.36), (rx * 0.9, y - 0.08, 0.5)], 4), 0.035, GOLD, seg=6); b.tube(curve([(rx, y + 0.18, 0.07), (rx, y + 0.04, 0.24), (rx * 0.9, y + 0.08, 0.48)], 4), 0.028, GOLD, seg=6)
        lantern(b, s * (pt(-1.5, 1)[0] - 0.035), -1.5, pt(-1.5, 1)[2] + 0.03, 0.8)
    for y in (-0.1, 1.0): b.cyl((0, y, 0.38), 0.04, 1.3, GOLD, seg=8, rot=R(90, 'Y'))
    # Bug, Boden, Rückwand: mitgewölbt
    def panel(y, col, face, inset_=0.0):
        n = 8; vs = [(u * pt(y, j / n)[0] * (1 - inset_), y - face * -0.12 * (1 - u * u), pt(y, j / n)[2] + (0.14 * (1 - u * u) if j == n else 0)) for j in range(n + 1) for u in [-1 + i / 4 for i in range(9)]]
        fs = [(a, a + 1, a + 10, a + 9) if face < 0 else (a, a + 9, a + 10, a + 1) for j in range(n) for i in range(8) for a in (j * 9 + i,)]; b.add(vs, fs, col, smooth=True)
    panel(-1.85, SGREEN, -1); panel(-1.8, '#8e1d26', 1, 0.05); panel(1.7, SGREEN, 1); panel(1.64, '#8e1d26', -1, 0.05)
    b.tube([(u * pt(1.7, 1)[0], 1.7 + 0.12 * (1 - u * u), pt(1.7, 1)[2] + 0.14 * (1 - u * u)) for u in [-1 + i / 8 for i in range(17)]], 0.055, GOLD, seg=8)
    b.tube([(u * pt(-1.85, 1)[0], -1.85 - 0.12 * (1 - u * u), pt(-1.85, 1)[2] + 0.14 * (1 - u * u)) for u in [-1 + i / 8 for i in range(17)]], 0.05, GOLD, seg=8)
    b.prism(star(0.24, 0.1), 0, 0.04, GOLD, M=T(0, 1.88, 1.5) @ R(180, 'Z') @ XZ); b.prism(star(0.17, 0.07), 0, 0.03, GOLD, M=T(0, -1.97, 1.02) @ XZ)
    vs = [(s * pt(y, 0)[0], y, pt(y, 0)[2]) for y in Y for s in (-1, 1)]; b.add(vs, [f for i in range(NY) for f in ((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2), (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))], SGREEN_D)
    span_box(b, -0.6, 0.6, -1.4, 0.2, 0.5, 0.56, '#6a4326')
    # Sitzbank aus gepolstertem Samt, Lehne mit Knöpfen, weißer Pelz an der Kante
    b.box((0, 0.52, 0.72), (1.36, 0.82, 0.3), '#7a1820', ch=0.05); sbox(b, (0, 0.5, 0.88), (1.34, 0.84, 0.2), '#b3242e', ch=0.08, puff=0.05)
    for x in (-0.34, 0.34): sbox(b, (x, 0.96, 1.36), (0.68, 0.2, 0.86), '#b3242e', ch=0.08, puff=0.06, rot=R(-10, 'X'))
    for x in (-0.5, -0.17, 0.17, 0.5):
        for z in (1.2, 1.5): b.ell((x, 0.84 + (z - 1.36) * 0.17, z), (0.026, 0.02, 0.026), GOLD, seg=6, rings=4)
    for i in range(12): b.ell((-0.62 + i * 0.113, 1.03, 1.81 + 0.02 * (i % 2)), (0.09, 0.11, 0.08), '#fbf8f0', seg=8, rings=5)
    empty('sl_seat', (0, 0.5, 0.95), sl)
    # Geschenkesack mit Falten, oben offen; Päckchen schauen heraus
    vs, fs, n = [], [], 28; prof = [(0.3, 0.5), (0.46, 0.7), (0.5, 1.1), (0.46, 1.5), (0.36, 1.82), (0.31, 1.95), (0.4, 2.12), (0.36, 2.14), (0.26, 1.98)]
    for r, z in prof:
        for j in range(n): a = 2 * math.pi * j / n; f = 1 + 0.05 * math.sin(a * 7) * (0.5 + z * 0.4); vs.append((math.cos(a) * r * f * 1.25, 1.36 + math.sin(a) * r * f * 0.62, z))
    for i in range(len(prof) - 1):
        for j in range(n): fs.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    b.add(vs, fs, '#a87c4c', smooth=True); b.tube([(math.cos(a) * 0.4, 1.36 + math.sin(a) * 0.2, 1.95) for a in [2 * math.pi * i / 20 for i in range(20)]], 0.024, GOLD, seg=6, cyclic=True)
    for i, (x, y, z, w, k, r) in enumerate(((-0.24, 1.34, 1.98, 0.3, 0, 20), (0.2, 1.4, 1.98, 0.34, 1, -25), (0.0, 1.32, 2.18, 0.26, 2, 50))): gift(b, (x, y, z), (w, w * 0.8, w * 0.9), k, r)
    b.cyl((0, -2.75, 0.55), 0.045, 1.7, '#5a3420', seg=8, rot=R(90, 'X')); b.ell((0, -3.6, 0.55), (0.07,) * 3, GOLD, seg=8, rings=6)
    empty('sl_reins', (0, -3.6, 0.55), sl)
    b.obj('np_sleigh_body', parent=sl)


# =====================================================================================================================
#  Thron des Weihnachtsmanns: geschnitzter Lehnstuhl mit Samtpolstern, Pelz, Goldschnecken und Fußbank; Sitzfläche bei 0,62
# =====================================================================================================================
def throne():
    th = root('np_throne'); b = B(); WD, WL, V, VD = '#7a2418', '#93301e', '#b3202a', '#8e1620'
    b.box((0, 0.02, 0.07), (1.86, 1.5, 0.14), WD, ch=0.05); b.box((0, 0.02, 0.145), (1.7, 1.34, 0.03), GOLD, ch=0.012); b.box((0, 0.02, 0.165), (1.62, 1.26, 0.03), VD, ch=0.012)
    for s in (-1, 1):
        for y in (-0.44, 0.44): b.lathe([(0.0, 0.17), (0.1, 0.17), (0.12, 0.21), (0.07, 0.27), (0.1, 0.35), (0.075, 0.43), (0.1, 0.46), (0.0, 0.46)], WL, seg=12, M=T(s * 0.58, y, 0))
        # Pfosten der Lehne, gedrechselt, mit Kugel
        b.lathe([(0, 0.4), (0.1, 0.4), (0.105, 0.95), (0.08, 1.0), (0.12, 1.06), (0.085, 1.14), (0.1, 1.6), (0.085, 2.1), (0.12, 2.16), (0.08, 2.22), (0.06, 2.28), (0.13, 2.4), (0.09, 2.53), (0.03, 2.6), (0, 2.62)], WD, seg=14, M=T(s * 0.68, 0.5, 0))
        b.ell((s * 0.68, 0.5, 2.42), (0.125,) * 3, GOLD, seg=14, rings=9)
        for z in (1.03, 2.14): b.tube([(s * 0.68 + math.cos(a) * 0.115, 0.5 + math.sin(a) * 0.115, z) for a in [2 * math.pi * i / 14 for i in range(14)]], 0.018, GOLD, seg=5, cyclic=True)
        # Armlehne: geschwungen, vorn eingerollt, mit Polster
        b.tube(curve([(s * 0.68, 0.44, 1.08), (s * 0.7, 0.1, 1.02), (s * 0.72, -0.3, 1.04), (s * 0.72, -0.56, 1.0), (s * 0.72, -0.62, 0.88), (s * 0.72, -0.52, 0.82)], 5), 0.085, WL, seg=10)
        sbox(b, (s * 0.7, 0.02, 1.1), (0.2, 0.62, 0.1), V, ch=0.045, puff=0.02); b.cyl((s * 0.72, -0.54, 0.92), 0.05, 0.22, GOLD, seg=12, rot=R(90, 'Y'))
        b.tube(curve([(s * 0.7, -0.46, 0.5), (s * 0.74, -0.4, 0.64), (s * 0.69, -0.42, 0.78), (s * 0.72, -0.5, 0.88)], 5), 0.06, WD, seg=8)
    b.box((0, 0, 0.5), (1.34, 1.1, 0.14), WL, ch=0.05); b.tube([(-0.66, -0.56, 0.5), (0.66, -0.56, 0.5)], 0.022, GOLD, seg=6)
    sbox(b, (0, -0.04, 0.6), (1.12, 0.96, 0.16), V, ch=0.07, puff=0.05)
    # Lehne: gewölbter Umriss, innen gepolstert mit Knöpfen
    out = [(-0.62, 0.55), (0.62, 0.55), (0.62, 2.1), (0.56, 2.22), (0.4, 2.3), (0.26, 2.5), (0, 2.62), (-0.26, 2.5), (-0.4, 2.3), (-0.56, 2.22), (-0.62, 2.1)]
    b.prism(out, -0.58, -0.44, WD, M=XZ); b.tube([(x, 0.43, z) for x, z in out[2:]], 0.035, GOLD, seg=7)
    sbox(b, (0, 0.4, 1.45), (1.0, 0.16, 1.42), V, ch=0.07, puff=0.07)
    for r in range(4):
        for k in range(3 if r % 2 else 4): b.ell(((k - (1 if r % 2 else 1.5)) * 0.25, 0.262 + 0.02 * abs(r - 1.5), 0.98 + r * 0.31), (0.03, 0.02, 0.03), GOLD, seg=8, rings=5)
    for s in (-1, 1): swirl(b, (s * 0.24, 0.41, 2.32), 0.12, 1.3, 0.022, GOLD, start=math.pi / 2, flip=s, plane='y')
    b.prism(star(0.15, 0.065), 0, 0.05, GOLD, M=T(0, 0.43, 2.44) @ XZ); b.ell((0, 0.5, 2.72), (0.1, 0.1, 0.12), GOLD, seg=12, rings=8)
    for i in range(13):   # weißer Pelz über der Lehne
        a = math.pi * i / 12; b.ell((math.cos(a) * 0.5, 0.36, 2.02 + math.sin(a) * 0.18), (0.1, 0.1, 0.085), '#fbf8f0', seg=8, rings=6)
    b.box((0, -1.02, 0.17), (0.86, 0.42, 0.14), WL, ch=0.05); sbox(b, (0, -1.02, 0.28), (0.8, 0.38, 0.14), V, ch=0.06, puff=0.03)   # Fußbank
    for sx in (-0.34, 0.34):
        for sy in (-1.16, -0.88): b.ell((sx, sy, 0.06), (0.06,) * 3, GOLD, seg=8, rings=6)
    b.obj('np_throne_body', parent=th)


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


station(); workshop(); pole(); tree(); lamp(); sleigh(); throne(); trough(); toys(); bell()
for i, n in enumerate(COTTAGES): cottage(n, i)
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
        preview('nordpol-inside', cam=(0, -19, 8.0), target=(0, 4, 2.6), views=1, size=1100)
    else:
        preview('nordpol', cam=(30, -52, 22), target=(0, -6, 3), views=1, size=1000)
