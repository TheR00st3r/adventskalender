"""PolarXpress-Strecke -> public/models/station.glb (Dorfbahnhof) und public/models/trackside.glb (Viadukt, Tunnel, Wölfe,
Signal, Streckenlaterne). Maße in three.js: Y oben, +Z vorne, +X bleibt +X (Blender: vorne -Y, oben Z).

station.glb: Ursprung am Boden in der Mitte der Bahnsteigkante. Bahnsteig längs X, Gleis auf der +Z-Seite (Gleismitte bei z = +1,8,
Schienenoberkante 0,2 über Boden), Bahnsteigoberkante y = 1,0. Grundfläche x = ±7, z = -7 .. 0.
Eigener Knoten 'billboard' (Werbetafel hinter dem Bahnsteig, Mitte x 2,3 / z -4,45) mit leeren Tafelflächen 4,8 x 2,0 m (y 1,5 .. 3,5);
'billboard_text_front' (Blick +Z, Bahnsteig) und 'billboard_text_back' (Blick -Z, Dorf) sind die Mitten für die Textebenen des Spiels.
trackside.glb: Wurzelknoten 'viaduct', 'tunnel' (Ursprung Gleismitte, y = 0 Schienenoberkante), 'wolf', 'wolfHowl', 'signal',
'lantern' (Ursprung am Boden).
Aufruf: blender --background --python trainscenery.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from trainkit import *
import bakekit

STONE, STONE_D, STONE_L, MORTAR = '#8a8f9c', '#656a78', '#a6abb8', '#bfae9a'
PX = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # Umriss (y, z), Dicke längs X: prism(poly, x0, x1, M=PX)


def circle(n, r, cx=0.0, cz=0.0):
    return [(cx + math.cos(2 * math.pi * i / n) * r, cz + math.sin(2 * math.pi * i / n) * r) for i in range(n)]


def star(r, ri):
    return [(math.cos(math.radians(90 + i * 36)) * (r if i % 2 == 0 else ri), math.sin(math.radians(90 + i * 36)) * (r if i % 2 == 0 else ri)) for i in range(10)]


def fir(b, x, y, z, h, snow=True, seg=8):
    """Tanne wie im Dorf: gezackte Astetagen, darauf eine unregelmäßige Schneedecke, die auf den Zweigspitzen weiter herabreicht (kein Ring)."""
    b.cyl((x, y, z + h * 0.08), h * 0.05, h * 0.18, '#5a3a22', seg=5)
    n = seg * 2
    for k in range(3):
        r = h * (0.32 - 0.068 * k)
        top = z + h * (0.46 + 0.22 * k)
        drop = h * 0.32
        turn = k * 1.9 + x * 3.1 + y * 1.7     # jede Etage und jeder Baum anders verdreht, ohne Zufall zu verbrauchen
        def ring(reach):    # Punkte in Anteilen reach[i] der Kante, von der Spitze aus gemessen
            out = []
            for i in range(n):
                a = turn + 2 * math.pi * i / n
                tip = 1.0 if i % 2 == 0 else 0.74    # Zweigspitze / dazwischen
                f = reach[i]
                out.append((x + math.cos(a) * r * tip * f, y + math.sin(a) * r * tip * f, top - drop * f * (1.12 if i % 2 == 0 else 0.9)))
            return out
        edge = ring([1.0] * n)
        under = (x, y, top - drop * 0.72)
        b.add([(x, y, top)] + edge + [under], [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)] + [[n + 1, 1 + (i + 1) % n, 1 + i] for i in range(n)], '#1d4f36', 'paint', False)
        if snow:
            reach = [(0.74 if i % 2 == 0 else 0.42) + 0.1 * math.sin(i * 2.3 + turn) for i in range(n)]
            lift = h * 0.014
            cap = [(px, py, pz + lift) for px, py, pz in ring(reach)]
            b.add([(x, y, top + lift * 1.6)] + cap, [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)], SNOW, 'paint', False)


# =====================================================================================================================
#  Bahnhof
# =====================================================================================================================
def station():
    reset()
    bakekit._mats.clear()
    random.seed(31)
    materials(['paint', 'window', 'shine', 'fairy'])
    b, win, lt = B(), B(), B()
    PH, PW, PD = 1.0, 5.6, 3.4      # Bahnsteighöhe, halbe Länge, Tiefe
    WX = -25.6                      # Westende: bis hinter den Schlafwagen (public/js/train.js: DECK)

    # ---------- Bahnsteig: Steinsockel, Dielen, Kante ----------
    span_box(b, WX + 0.05, PW - 0.05, 0.1, PD - 0.02, 0.0, PH - 0.1, MORTAR)
    for org, u, w in (((WX + 0.05, 0.1, 0.0), (1, 0, 0), PW - WX - 0.1), ((PW - 0.05, PD - 0.02, 0.0), (-1, 0, 0), PW - WX - 0.1)):
        u_ = Vector(u); n = u_.cross(Vector((0, 0, 1)))
        for r in range(3):
            s = -0.3 * (r % 2)
            while s < w:
                a, e = max(0.0, s), min(w, s + 0.62); s += 0.62
                if e - a < 0.1: continue
                p = lambda q, z: tuple(Vector(org) + u_ * q + n * 0.006 + Vector((0, 0, z)))
                za, zb = 0.02 + r * 0.29, 0.02 + (r + 1) * 0.29 - 0.03
                b.quad(p(a + 0.015, za), p(e - 0.015, za), p(e - 0.015, zb), p(a + 0.015, zb), random.choice([STONE, STONE_D, '#7a7f8c']))
    npl = 78
    for i in range(npl):
        x0, x1 = WX + (PW - WX) * i / npl, WX + (PW - WX) * (i + 1) / npl
        span_box(b, x0 + 0.006, x1 - 0.006, 0.28, PD, PH - 0.1, PH, random.choice(['#8f6038', '#9a6a3e', '#825632']))
    span_box(b, WX, PW, 0.28, PD - 0.04, PH - 0.1, PH - 0.03, '#2e1d10')
    for i in range(39):    # Steinerne Bahnsteigkante
        x0, x1 = WX + (PW - WX) * i / 39, WX + (PW - WX) * (i + 1) / 39
        b.box(((x0 + x1) / 2, 0.15, PH - 0.06), (x1 - x0 - 0.012, 0.3, 0.12), STONE_L, ch=0.015)
    span_box(b, WX, PW, 0.2, 0.27, PH - 0.01, PH + 0.004, GOLD)    # Sicherheitslinie
    for i in range(66):
        x = WX + 0.25 + i * (PW - WX - 0.5) / 65
        b.cyl((x, -0.005, PH - 0.17 - random.random() * 0.05), 0.002, 0.1 + random.random() * 0.1, '#d6ecff', seg=4, r2=0.025, caps=False)
    # Treppen an beiden Enden (4 Stufen à 0,2 hoch, 0,35 tief)
    for s in (-1, 1):
        for i in range(4):
            end = PW if s > 0 else -WX
            xa, xb = end + 0.35 * i, end + 0.35 * (i + 1)
            h = PH - 0.2 * (i + 1)
            span_box(b, s * xa, s * xb, 0.3, 2.4, 0.0, h - 0.05, STONE_D)
            span_box(b, s * xa, s * (xb + 0.02), 0.28, 2.42, h - 0.06, h, STONE_L)
        for y in (0.34, 2.36):
            end = PW if s > 0 else -WX
            b.tube([(s * (end - 0.05), y, PH), (s * (end - 0.05), y, PH + 0.9), (s * (end + 1.33), y, 1.12), (s * (end + 1.33), y, 0.2)], 0.035, IRON, seg=5)
    # Schneehaufen am Boden und auf dem Bahnsteigrand
    for x, y, rx, ry, rz in ((-26.1, 3.0, 0.75, 0.6, 0.35), (6.0, 3.1, 0.85, 0.65, 0.4), (-6.5, 4.6, 0.45, 0.8, 0.3), (6.4, 4.0, 0.5, 0.7, 0.22), (0.5, 3.9, 1.0, 0.5, 0.35),
                             (2.4, 3.85, 0.8, 0.45, 0.25), (-26.2, 0.1, 0.5, 0.25, 0.14), (6.1, 0.1, 0.55, 0.25, 0.14)):
        b.ell((x, y, 0.0), (rx, ry, rz), SNOW, seg=9, rings=5)
    for x in (-4.9, -3.6, -2.1, 1.0, 2.2, 3.5, 4.6):
        b.ell((x, 3.28 if x > -0.5 else 2.82, PH), (0.35 + random.random() * 0.2, 0.13, 0.07), SNOW, seg=8, rings=4)

    # ---------- Stationshaus ----------
    HX0, HX1, HY0, HY1, HZ1 = -5.2, -1.0, 3.0, 6.2, 3.65
    WALL, TRIM = '#b4553c', CREAM
    span_box(b, HX0 - 0.06, HX1 + 0.06, 3.38, HY1 + 0.06, 0.0, PH, STONE)
    span_box(b, HX0, HX1, HY0, HY1, PH, HZ1, WALL)
    bricks(b, (HX0, HY0, PH), (1, 0, 0), HX1 - HX0, PH, 1.75, bw=0.3, bh=0.15, holes=[(2.5, 3.6, 0, 3.4)])
    # Seiten und Rückwand: Ziegelsockel wie vorne, darüber ringsum senkrechte Bretter mit Fugen (Zufallsfolge bleibt, damit sich sonst nichts ändert)
    state = random.getstate()
    faces = (((HX0, HY0), (1, 0, 0), HX1 - HX0), ((HX1, HY0), (0, 1, 0), HY1 - HY0), ((HX1, HY1), (-1, 0, 0), HX1 - HX0), ((HX0, HY1), (0, -1, 0), HY1 - HY0))
    for i, (org, u, w) in enumerate(faces):
        if i: bricks(b, (*org, PH), u, w, PH, 1.75, bw=0.3, bh=0.15)
        u_ = Vector(u); out = u_.cross(Vector((0, 0, 1)))
        n = int(round(w / 0.2))
        for k in range(n):
            p = lambda q, z, lift: tuple(Vector((org[0], org[1], 0)) + u_ * q + out * lift + Vector((0, 0, z)))
            q0, q1, za, zb = w * k / n, w * (k + 1) / n, 1.82, HZ1 - 0.11
            b.quad(p(q0 + 0.012, za, 0.006), p(q1, za, 0.006), p(q1, zb, 0.006), p(q0 + 0.012, zb, 0.006), ['#b4553c', '#a44a34', '#c0644a', '#ad503a'][(k * 7 + i) % 4])
            b.quad(p(q0, za, 0.004), p(q0 + 0.012, za, 0.004), p(q0 + 0.012, zb, 0.004), p(q0, zb, 0.004), '#5e2a20')
    # Sockel: Bruchsteinquader auf den sichtbaren Seiten (vorher eine glatte Fläche)
    BX0, BX1, BY0, BY1 = HX0 - 0.06, HX1 + 0.06, 3.38, HY1 + 0.06
    for org, u, w in (((BX1, BY0), (0, 1, 0), BY1 - BY0), ((BX1, BY1), (-1, 0, 0), BX1 - BX0), ((BX0, BY1), (0, -1, 0), BY1 - BY0)):
        u_ = Vector(u); out = u_.cross(Vector((0, 0, 1)))
        for r in range(4):
            s = -0.25 * (r % 2)
            while s < w:
                sw = random.uniform(0.42, 0.68); q0, q1 = max(0.0, s), min(w, s + sw); s += sw
                if q1 - q0 < 0.08: continue
                p = lambda q, z: tuple(Vector((org[0], org[1], 0)) + u_ * q + out * 0.012 + Vector((0, 0, z)))
                za, zb = 0.02 + r * PH / 4, (r + 1) * PH / 4 - 0.02
                b.quad(p(q0 + 0.02, za), p(q1 - 0.02, za), p(q1 - 0.02, zb), p(q0 + 0.02, zb), random.choice([STONE_L, STONE_D, '#9298a6', '#747a88']))
    random.setstate(state)
    for x in (HX0, HX1):
        for y in (HY0, HY1):
            b.box((x, y, (PH + HZ1) / 2), (0.16, 0.16, HZ1 - PH), WOOD_D, ch=0.025)
    for z in (1.78, HZ1 - 0.06):
        for y in (HY0, HY1):
            if y == HY0 and z < 2:
                for xa, xb in ((HX0, -2.72), (-1.6, HX1)):
                    span_box(b, xa, xb, y - 0.035, y + 0.035, z - 0.05, z + 0.05, TRIM)
            else:
                span_box(b, HX0, HX1, y - 0.035, y + 0.035, z - 0.05, z + 0.05, TRIM)
        for x in (HX0, HX1):
            span_box(b, x - 0.035, x + 0.035, HY0, HY1, z - 0.05, z + 0.05, TRIM)

    def window(c, rot, w=0.8, h=0.95):
        M = T(*c) @ R(rot, 'Z')
        win.box((0, 0, 0), (w, 0.012, h), (1, 0.97, 0.9), 'window', M=M @ T(0, -0.012, 0))
        for s in (-1, 1):
            b.box((0, 0, 0), (0.08, 0.08, h + 0.14), TRIM, M=M @ T(s * (w / 2 + 0.035), -0.03, 0))
            b.box((0, 0, 0), (w + 0.14, 0.08, 0.08), TRIM, M=M @ T(0, -0.03, s * (h / 2 + 0.035)))
            b.box((0, 0, 0), (0.24, 0.05, h + 0.08), GREEN, ch=0.012, M=M @ T(s * (w / 2 + 0.21), -0.04, 0))
            b.prism(star(0.06, 0.027), 0, 0.012, CREAM, M=M @ T(s * (w / 2 + 0.21), -0.067, 0.15) @ XZ, bottom=False)
        b.box((0, 0, 0), (0.035, 0.035, h), TRIM, M=M @ T(0, -0.032, 0))
        b.box((0, 0, 0), (w, 0.035, 0.035), TRIM, M=M @ T(0, -0.032, 0.08))
        b.box((0, 0, 0), (w + 0.26, 0.2, 0.07), WOOD, ch=0.015, M=M @ T(0, -0.09, -h / 2 - 0.09))
        b.box((0, 0, 0), (w + 0.2, 0.18, 0.06), SNOW, ch=0.028, M=M @ T(0, -0.09, -h / 2 - 0.03))

    window((-4.15, HY0, 2.25), 0)
    window((HX0, 4.6, 2.35), -90)
    window((HX1, 4.6, 2.35), 90)
    window((-4.1, HY1, 2.35), 180)
    window((-2.1, HY1, 2.35), 180)
    # Tür mit Glasfenster
    DX = -2.16
    for s in (-1, 1):
        b.box((DX + s * 0.54, HY0 - 0.04, PH + 1.08), (0.11, 0.1, 2.16), TRIM, ch=0.015)
    b.box((DX, HY0 - 0.045, PH + 2.2), (1.24, 0.12, 0.12), TRIM, ch=0.02)
    for i in range(5):
        b.box((DX - 0.48 + (i + 0.5) * 0.192, HY0 - 0.02, PH + 1.07), (0.184, 0.04, 2.12), ['#2f6e52', '#296048'][i % 2], ch=0.008)
    circ = circle(16, 0.22)
    win.prism(circ, 0, 0.008, (1, 0.97, 0.9), 'window', M=T(DX, HY0 - 0.04, PH + 1.55) @ XZ, bottom=False)
    b.tube([(DX + x * 1.08, HY0 - 0.055, PH + 1.55 + z * 1.08) for x, z in circ], 0.028, TRIM, seg=5, cyclic=True)
    b.tube([(DX + x, HY0 - 0.08, PH + 0.85 + z) for x, z in circle(14, 0.16)], 0.045, '#2d7a4a', seg=5, cyclic=True)
    for i in range(6):
        a = i * 1.047 + 0.3
        b.ell((DX + math.cos(a) * 0.16, HY0 - 0.125, PH + 0.85 + math.sin(a) * 0.16), (0.025, 0.025, 0.025), '#d8303a', seg=6, rings=4)
    b.ell((DX + 0.35, HY0 - 0.07, PH + 1.1), (0.04, 0.04, 0.04), GOLD, seg=8, rings=5)
    # Schalterschild
    b.box((-3.25, HY0 - 0.04, 2.45), (0.55, 0.04, 0.32), '#26332c', ch=0.008)
    text(b, 'Fahrkarten', 0.11, (-3.25, HY0 - 0.062, 2.45), ICING, '-y', depth=0.004, maxw=0.5)
    # Giebel (links/rechts), Dach mit First längs X
    YM, ZR, OH = (HY0 + HY1) / 2, 5.15, 0.25
    for x0, x1 in ((HX0, HX0 + 0.1), (HX1 - 0.1, HX1)):
        b.prism([(HY0, HZ1), (HY1, HZ1), (YM, ZR - 0.08)], x0, x1, '#d8c39a', M=PX)
    for x, s in ((HX0, -1), (HX1, 1)):
        win.prism(circle(14, 0.24), 0, 0.01, (1, 0.97, 0.9), 'window', M=T(x + s * 0.004, YM, 4.05) @ R(90 * s, 'Z') @ XZ, bottom=False)
        b.tube([(x + s * 0.025, YM + y, 4.05 + z) for y, z in circle(14, 0.26)], 0.035, TRIM, seg=5, cyclic=True)
    slope = (ZR - HZ1) / (HY1 - YM)
    RX0, RX1 = HX0 - 0.3, HX1 + 0.3
    for s in (-1, 1):
        ye = YM + s * ((HY1 - HY0) / 2 + OH)
        ze = ZR - ((HY1 - HY0) / 2 + OH) * slope
        poly = [(YM, ZR), (ye, ze), (ye, ze - 0.1), (YM, ZR - 0.1)]
        b.prism(poly, RX0, RX1, '#6b3a24', M=PX)
        # Schneedecke mit welliger Unterkante
        n = 18
        rows = []
        for i in range(n + 1):
            x = RX0 + 0.04 + (RX1 - RX0 - 0.08) * i / n
            L = 0.8 + 0.1 * math.sin(i * 1.4 + s) + random.uniform(-0.05, 0.05)
            P = lambda t, h, x=x: (x, YM + (ye - YM) * t, ZR + (ze - ZR) * t + h)
            edge = 0.45 if i in (0, n) else 1.0
            rows.append([P(0, 0.005), P(0, 0.13 * edge), P(L * 0.45, 0.14 * edge), P(L * 0.9, 0.11 * edge), P(L, 0.006)])
        m = len(rows[0])
        vs = [p for r in rows for p in r]
        fs = []
        for i in range(n):
            for j in range(m - 1):
                a = i * m + j; q = (a, a + m, a + m + 1, a + 1)
                fs.append(q[::-1] if s < 0 else q)
        b.add(vs, fs, SNOW, smooth=True)
        for i, row in ((0, rows[0]), (n, rows[-1])):
            order = list(range(m))
            if (i == 0) == (s < 0): order = order[::-1]
            b.add(row, [order], SNOW)
        for i in range(16):
            x = RX0 + 0.15 + (RX1 - RX0 - 0.3) * i / 15
            ln = 0.08 + random.random() * 0.14
            b.cyl((x, ye - s * 0.02, ze - 0.1 - ln / 2), 0.002, ln, '#d6ecff', seg=4, r2=0.022, caps=False)
        for x in (RX0, RX1):
            b.tube([(x, YM, ZR - 0.04), (x, ye, ze - 0.04)], 0.06, TRIM, seg=4, smooth=False)
    b.tube([(RX0, YM, ZR + 0.12), (RX1, YM, ZR + 0.12)], 0.1, SNOW, seg=7)
    for x in (RX0, RX1):
        b.prism(star(0.2, 0.09), -0.025, 0.025, GOLD, M=T(x, YM, ZR + 0.38) @ R(90, 'Z') @ XZ)
    # Schornstein
    b.box((-4.4, 5.35, 4.8), (0.45, 0.45, 1.1), '#9a4632', ch=0.02)
    b.box((-4.4, 5.35, 5.38), (0.56, 0.56, 0.1), STONE, ch=0.02)
    b.box((-4.4, 5.35, 5.46), (0.5, 0.5, 0.08), SNOW, ch=0.035)
    empty('smoke_station', (-4.4, 5.35, 5.6))
    # Giebelschild vorne über der Tür und großes Schild an der Rückseite
    b.box((-3.1, HY1 + 0.06, 3.25), (2.6, 0.08, 0.46), GREEN_D, ch=0.03)
    text(b, 'PolarXpress', 0.38, (-3.1, HY1 + 0.103, 3.25), GOLD, '+y', maxw=2.4, bold=0.015)
    b.box((-4.15, HY0 - 0.05, 2.99), (1.2, 0.06, 0.26), GREEN_D, ch=0.02)
    text(b, 'BAHNHOF', 0.19, (-4.15, HY0 - 0.083, 2.99), GOLD, '-y', maxw=1.05)

    # ---------- Bahnsteigdach auf Pfosten ----------
    CX0, CX1, CYF, CYB, CZE, CZR, CYM = -0.5, 5.55, 0.35, 3.65, 3.72, 4.45, 2.0
    # Der vordere Pfosten am +X-Ende steht nach hinten versetzt (y 2,4 statt 1,35: in der Flucht des Handlaufs), damit der Treppenaufgang frei bleibt.
    # Hinten fehlt der mittlere Pfosten: dort steht dahinter die Werbetafel (der Längsbalken trägt über 5,4 m, die äußeren Pfosten fluchten mit der Tafel).
    for x, y in ((-0.15, 1.35), (2.65, 1.35), (5.25, 2.4), (-0.15, 3.15), (5.25, 3.15)):
        b.box((x, y, PH + 0.1), (0.24, 0.24, 0.2), STONE_D, ch=0.03)
        b.box((x, y, (PH + 3.65) / 2), (0.14, 0.14, 3.65 - PH), WOOD, ch=0.02)
        for s in (-1, 1):
            b.tube([(x, y, 3.0), (x + s * 0.45, y, 3.62)], 0.04, WOOD_D, seg=4, smooth=False)
        for k in range(3):    # rot-weiße Schleifenbänder
            b.cyl((x, y, 1.75 + k * 0.5), 0.108, 0.07, '#c8242c', seg=4, rot=R(45, 'Z'), smooth=False, caps=False)
    for x in (-0.15, 2.65, 5.25):
        b.box((x, (1.35 + 3.15) / 2, 3.58), (0.1, 1.8 + 0.2, 0.12), WOOD_D)
    b.tube([(5.25, 2.4, 2.6), (5.25, 1.4, 3.55)], 0.045, WOOD_D, seg=4, smooth=False)    # Strebe zur vorderen Dachecke
    for y in (1.35, 3.15):
        span_box(b, CX0 + 0.1, CX1 - 0.1, y - 0.07, y + 0.07, 3.6, 3.76, WOOD_D)
    for y_e, s in ((CYF, -1), (CYB, 1)):
        ze = CZE
        poly = [(CYM, CZR), (y_e, ze), (y_e, ze - 0.09), (CYM, CZR - 0.09)]
        b.prism(poly, CX0, CX1, '#7a4a2a', M=PX)
        for i in range(1, 16):     # Brettfugen
            x = CX0 + (CX1 - CX0) * i / 16
            b.tube([(x, CYM, CZR - 0.095), (x, y_e, ze - 0.095)], 0.012, '#4e2c18', seg=3, smooth=False, caps=False)
        n = 22
        rows = []
        for i in range(n + 1):
            x = CX0 + 0.04 + (CX1 - CX0 - 0.08) * i / n
            L = 0.82 + 0.1 * math.sin(i * 1.1 + s * 2) + random.uniform(-0.05, 0.05)
            P = lambda t, h, x=x: (x, CYM + (y_e - CYM) * t, CZR + (ze - CZR) * t + h)
            edge = 0.45 if i in (0, n) else 1.0
            rows.append([P(0, 0.005), P(0, 0.12 * edge), P(L * 0.45, 0.13 * edge), P(L * 0.9, 0.1 * edge), P(L, 0.006)])
        m = len(rows[0])
        vs = [p for r in rows for p in r]
        fs = []
        for i in range(n):
            for j in range(m - 1):
                a = i * m + j; q = (a, a + m, a + m + 1, a + 1)
                fs.append(q[::-1] if s < 0 else q)
        b.add(vs, fs, SNOW, smooth=True)
        for i, row in ((0, rows[0]), (n, rows[-1])):
            order = list(range(m))
            if (i == 0) == (s < 0): order = order[::-1]
            b.add(row, [order], SNOW)
        span_box(b, CX0, CX1, y_e - 0.03, y_e + 0.03, ze - 0.2, ze - 0.02, GREEN)
        for i in range(int((CX1 - CX0) / 0.25)):     # gezackte Zierleiste
            x = CX0 + 0.125 + i * 0.25
            b.prism([(-0.11, 0), (0, -0.13), (0.11, 0)], -0.015, 0.015, CREAM, M=T(x, y_e, ze - 0.2) @ XZ)
    b.tube([(CX0, CYM, CZR + 0.1), (CX1, CYM, CZR + 0.1)], 0.09, SNOW, seg=7)
    for x in (CX0 + 0.08, CX1 - 0.08):
        b.prism([(CYF + 0.1, CZE - 0.07), (CYB - 0.1, CZE - 0.07), (CYM, CZR - 0.09)], x - 0.025, x + 0.025, '#a8743f', M=PX)
    # Großes Schild an der Gleisseite
    SX, SZ = 2.6, 3.28
    b.box((SX, CYF + 0.02, SZ), (3.5, 0.08, 0.54), GREEN_D, ch=0.03)
    for z in (SZ - 0.28, SZ + 0.28):
        span_box(b, SX - 1.78, SX + 1.78, CYF - 0.04, CYF + 0.08, z - 0.025, z + 0.025, GOLD)
    for s, face, y in ((-1, '-y', CYF - 0.022), (1, '+y', CYF + 0.062)):
        text(b, 'PolarXpress', 0.45, (SX, y, SZ), GOLD, face, maxw=2.8, bold=0.018)
        for k in (-1, 1):
            b.prism(star(0.13, 0.058), 0, 0.012, GOLD, M=T(SX + k * 1.55, y, SZ) @ R(0 if s < 0 else 180, 'Z') @ XZ, bottom=False)
    for x in (SX - 1.5, SX + 1.5):
        b.tube([(x, CYF + 0.02, SZ + 0.28), (x, CYF + 0.02, CZE - 0.05)], 0.018, IRON, seg=4)

    # ---------- Girlanden mit Lichtern ----------
    LIGHTS = ['#ffd27a', '#ff4a3a', '#5ae07a', '#5ab4ff', '#ffd27a']

    def garland(x0, x1, y, z, swags, drop=0.16):
        n = swags * 8
        pts = [(x0 + (x1 - x0) * i / n, y, z - drop * math.sin(math.pi * ((i / n * swags) % 1.0))) for i in range(n + 1)]
        b.tube(pts, 0.04, '#1c4a30', seg=4)
        for i in range(1, n, 2):
            x, yy, zz = pts[i]
            lt.ell((x, yy - 0.05, zz - 0.04), (0.028, 0.028, 0.04), C(LIGHTS[(i // 2) % 5]), 'fairy', seg=6, rings=3)
        for i in range(0, n + 1, 8):
            x, yy, zz = pts[i]
            b.ell((x, yy - 0.03, zz), (0.065, 0.05, 0.065), '#c8242c', seg=6, rings=4)

    garland(-0.15, 5.25, 1.28, 3.52, 4)
    garland(HX0 - 0.2, HX1 + 0.2, HY0 - OH + 0.02, ZR - ((HY1 - HY0) / 2 + OH) * slope - 0.14, 4, 0.13)
    garland(HX0 - 0.1, HX1 + 0.1, HY1 + 0.12, 3.62, 4, 0.1)

    # ---------- Laternen ----------
    def lantern(x, y, z):
        b.cyl((x, y, z + 0.17), 0.14, 0.07, IRON, seg=6, r2=0.03, smooth=False)
        b.box((x, y, z + 0.215), (0.12, 0.12, 0.04), SNOW, ch=0.018)
        b.cyl((x, y, z - 0.16), 0.08, 0.04, IRON, seg=6, smooth=False)
        lt.cyl((x, y, z), 0.085, 0.27, (1, 1, 1), 'shine', seg=6, r2=0.11, smooth=False)
        for i in range(4):
            a = i * 1.5708 + 0.785
            b.tube([(x + math.cos(a) * 0.087, y + math.sin(a) * 0.087, z - 0.14), (x + math.cos(a) * 0.113, y + math.sin(a) * 0.113, z + 0.14)], 0.011, IRON, seg=3)

    lamps = []
    for x, y in ((-25.35, 0.65), (-9.5, 3.05), (-18.0, 3.05)):     # Standlaternen (Westende und hinten am Rand: der Gang bleibt frei)
        b.cyl((x, y, PH + 0.1), 0.13, 0.2, IRON, seg=8, r2=0.07)
        b.cyl((x, y, PH + 1.15), 0.045, 2.0, IRON, seg=6)
        b.tube([(x - 0.18, y, PH + 1.9), (x + 0.18, y, PH + 1.9)], 0.018, IRON, seg=4)
        lantern(x, y, PH + 2.32)
        lamps.append((x, y, PH + 2.32))
    for x in (1.25, 3.95):                         # unter dem Dach
        b.tube([(x, CYM, CZR - 0.1), (x, CYM, 3.55)], 0.012, IRON, seg=4)
        lantern(x, CYM, 3.33)
        lamps.append((x, CYM, 3.33))
    for i, p in enumerate(lamps):
        empty(f'lamp_{i + 1}', p)

    # ---------- Bahnhofsuhr ----------
    UX, UY, UZ = 5.0, 0.62, 3.15     # hängt am Dach (kein Mast im Treppenaufgang)
    for s in (-1, 1):
        b.tube([(UX + s * 0.2, UY, UZ + 0.3), (UX + s * 0.2, UY, 3.78)], 0.018, IRON, seg=5)
    b.cyl((UX, UY, UZ), 0.38, 0.2, GREEN_D, rot=R(90, 'X'), seg=20)
    for s in (-1, 1):
        y = UY + s * 0.101
        b.cyl((UX, y, UZ), 0.31, 0.012, '#f8f2df', rot=R(90, 'X'), seg=20)
        b.tube([(UX + x, y + s * 0.008, UZ + z) for x, z in circle(20, 0.33)], 0.028, GOLD, seg=5, cyclic=True)
        for i in range(12):
            a = i / 12 * 6.283
            b.box((UX + math.sin(a) * 0.255, y + s * 0.01, UZ + math.cos(a) * 0.255), (0.018, 0.006, 0.06 if i % 3 == 0 else 0.035), IRON, rot=R(math.degrees(a), 'Y'))
    b.box((UX, UY, UZ + 0.43), (0.34, 0.22, 0.09), SNOW, ch=0.04)
    # Rückseite: feste Zeiger auf 5 vor 12; Vorderseite: bewegliche Zeiger
    b.box((UX, UY + 0.118, UZ + 0.08), (0.028, 0.006, 0.17), IRON)
    b.box((UX + 0.06, UY + 0.122, UZ + 0.105), (0.018, 0.006, 0.25), IRON, rot=R(30, 'Y'))
    for name, ln, w, dy in (('clock_hour', 0.18, 0.032, 0.118), ('clock_minute', 0.27, 0.02, 0.126)):
        h = B()
        h.box((UX, UY - dy, UZ + ln / 2 - 0.03), (w, 0.006, ln), IRON)
        h.ell((UX, UY - dy - 0.004, UZ), (0.025, 0.01, 0.025), GOLD, seg=8, rings=4)
        h.obj(name, pivot=(UX, UY - dy, UZ))

    # ---------- Bänke, Gepäck, Postsack, Bäumchen, Schlitten ----------
    def bench(x, y):
        for k in range(3):
            span_box(b, x - 0.75, x + 0.75, y - 0.22 + k * 0.15, y - 0.09 + k * 0.15, PH + 0.43, PH + 0.48, WOOD_L)
        for k in range(3):
            span_box(b, x - 0.75, x + 0.75, y + 0.23 + k * 0.025, y + 0.27 + k * 0.025, PH + 0.56 + k * 0.15, PH + 0.68 + k * 0.15, WOOD_L)
        for s in (-1, 1):
            bx = x + s * 0.7
            b.tube([(bx, y - 0.2, PH), (bx, y - 0.2, PH + 0.65), (bx, y + 0.22, PH + 0.65)], 0.028, IRON, seg=4)
            b.tube([(bx, y + 0.18, PH), (bx, y + 0.22, PH + 0.45), (bx, y + 0.3, PH + 1.0)], 0.028, IRON, seg=4)

    for x in (-12.5, -21.0):                        # Bänke auf dem verlängerten Stück
        bench(x, 2.85)
    for i, x in enumerate((1.25, 3.95)):
        bench(x, 2.85)
        e = empty(f'bench_seat_{i + 1}', (x, 2.8, PH + 0.48))

    def case(x, y, z, sx, sy, sz, col, rot=0):
        M = T(x, y, z) @ R(rot, 'Z')
        b.box((0, 0, sz / 2), (sx, sy, sz), col, ch=0.03, M=M)
        for k in (-1, 1):
            b.box((k * sx * 0.28, 0, sz / 2), (0.06, sy + 0.012, sz + 0.012), '#4e2c18', M=M)
        b.tube([(-0.08, 0, sz), (-0.06, 0, sz + 0.06), (0.06, 0, sz + 0.06), (0.08, 0, sz)], 0.016, IRON, M=M, seg=4)

    case(-0.55, 2.35, PH, 0.7, 0.4, 0.45, '#8a5a32', 12)
    case(-0.55, 2.35, PH + 0.45, 0.55, 0.34, 0.3, '#2f5e9a', -8)
    case(-0.45, 1.9, PH, 0.45, 0.28, 0.34, '#9a2a30', 40)
    for x, y, s, col, rib in ((5.2, 2.78, 0.42, '#c8242c', GOLD), (4.86, 2.62, 0.28, '#2d6e4a', '#c8242c'), (5.21, 2.8, 0.25, '#f0e2c2', '#c8242c')):
        z = PH + (0.42 if col == '#f0e2c2' else 0)
        b.box((x, y, z + s / 2), (s, s, s), col, ch=0.02)
        b.box((x, y, z + s / 2), (s + 0.008, 0.05, s + 0.008), rib)
        b.box((x, y, z + s / 2), (0.05, s + 0.008, s + 0.01), rib)
    b.lathe([(0, 0), (0.2, 0), (0.27, 0.14), (0.23, 0.42), (0.1, 0.53), (0.13, 0.62), (0, 0.58)], '#b89a68', seg=10, M=T(2.6, 2.75, PH))
    for x, y, h in ((-0.78, 3.12, 1.25), (-5.38, 2.55, 1.35)):
        b.cyl((x, y, PH + 0.14), 0.15, 0.28, '#a8503a', seg=8, r2=0.19)
        fir(b, x, y, PH + 0.22, h)
        for i in range(10):
            a = i * 2.4; k = i / 10; r = h * (0.27 - 0.2 * k)
            lt.ell((x + math.cos(a) * r, y + math.sin(a) * r, PH + 0.22 + h * (0.24 + 0.55 * k)), (0.028, 0.028, 0.028), C(LIGHTS[i % 5]), 'fairy', seg=6, rings=3)
    for x, y, h in ((11.7, 5.3, 2.6), (11.5, 7.4, 2.0), (-6.25, 6.1, 2.3), (-0.8, 7.0, 1.7)):   # x 6 .. 10,5 bleibt frei: dort läuft der Weg vom Dorf (ways.js)
        fir(b, x, y, 0.0, h)

    for i, (x, y) in enumerate(((-4.2, 1.2), (-2.4, 1.0), (0.9, 0.95), (3.4, 1.05))):
        empty(f'wait_spot_{i + 1}', (x, y, PH))
    empty('platform_edge', (0, 0, PH))
    empty('station_door', (DX, HY0 - 0.5, PH))
    empty('steps_bottom_left', (-27.2, 1.35, 0))
    empty('steps_bottom_right', (7.2, 1.35, 0))

    b.obj('station')
    win.obj('station_windows')
    lt.obj('station_lights')
    billboard()
    report('station')
    export_q('station')


def billboard():
    """Große Werbetafel hinter dem Bahnsteig, beidseitig. Die Schrift zeichnet das Spiel auf die leeren Flächen."""
    BX, BY = 2.3, 4.45             # Mitte (Blender: y = -three.z)
    W, H, Z0 = 4.8, 2.0, 1.5       # sichtbare Fläche und ihre Unterkante
    ZC, ZT, FR = Z0 + H / 2, Z0 + H, 0.18
    root_ = empty('billboard', (BX, BY, 0))
    b, lt = B(), B()
    b.box((BX, BY, ZC), (W + 0.02, 0.1, H + 0.02), '#16244e')
    for z in (Z0 - FR / 2, ZT + FR / 2):
        b.box((BX, BY, z), (W + 2 * FR, 0.2, FR), RED, ch=0.03)
    for s in (-1, 1):
        b.box((BX + s * (W / 2 + FR / 2), BY, ZC), (FR, 0.2, H), RED, ch=0.03)
    for side in (-1, 1):           # goldene Innenkante
        y = BY + side * 0.075
        for z in (Z0 + 0.015, ZT - 0.015):
            b.box((BX, y, z), (W, 0.05, 0.03), GOLD)
        for s in (-1, 1):
            b.box((BX + s * (W / 2 - 0.015), y, ZC), (0.03, 0.05, H - 0.06), GOLD)
        for sx in (-1, 1):
            for z in (Z0 - FR / 2, ZT + FR / 2):
                b.prism(star(0.15, 0.065), 0, 0.03, GOLD, M=T(BX + sx * (W / 2 + FR / 2), BY + side * 0.1, z) @ R(0 if side < 0 else 180, 'Z') @ XZ, bottom=False)
        # Lichterkette rundum
        bulbs = [(BX - W / 2 + W * (i + 0.5) / 18, z) for i in range(18) for z in (Z0 - FR / 2, ZT + FR / 2)]
        bulbs += [(BX + s * (W / 2 + FR / 2), Z0 + H * (i + 0.5) / 7) for i in range(7) for s in (-1, 1)]
        for i, (x, z) in enumerate(bulbs):
            lt.ell((x, BY + side * 0.115, z), (0.045, 0.035, 0.045), C(['#ffd27a', '#ff4a3a', '#ffd27a', '#5ae07a'][i % 4]), 'fairy', seg=6, rings=4)
    # Pfosten mit rot-weißen Ringen auf Steinsockeln
    for s in (-1, 1):
        x = BX + s * (W / 2 - 0.1)
        b.box((x, BY, 0.12), (0.38, 0.38, 0.24), STONE_D, ch=0.04)
        n = 8
        h = (Z0 - FR - 0.2) / n
        for k in range(n):
            b.cyl((x, BY, 0.2 + h * (k + 0.5)), 0.08, h, '#c8242c' if k % 2 == 0 else '#f2ede0', seg=8, caps=False)
        b.box((x + s * 0.12, BY, 0.26), (0.36, 0.34, 0.1), SNOW, ch=0.045)
    # Bogen mit Stern obenauf, Schnee und Tannengirlande
    TOP = ZT + FR
    arc = [(BX - 1.2 * math.cos(math.pi * i / 16), TOP + 0.5 * math.sin(math.pi * i / 16)) for i in range(17)]
    b.prism(arc, -(BY + 0.05), -(BY - 0.05), GREEN_D, M=XZ)
    b.tube([(x, BY, z) for x, z in arc], 0.06, GOLD, seg=6)
    for side in (-1, 1):
        b.prism(star(0.2, 0.09), 0, 0.04, GOLD, M=T(BX, BY + side * 0.052, TOP + 0.2) @ R(0 if side < 0 else 180, 'Z') @ XZ, bottom=False)
    b.prism(star(0.27, 0.12), -0.04, 0.04, GOLD, M=T(BX, BY, TOP + 0.76) @ XZ)
    for s in (-1, 1):
        x0, x1 = sorted((BX + s * 1.2, BX + s * (W / 2 + FR)))
        pts = [(x0 + (x1 - x0) * i / 12, BY, TOP + 0.03 + 0.05 * abs(math.sin(math.pi * i / 4))) for i in range(13)]
        b.tube(pts, 0.07, '#1c4a30', seg=5)
        for i in range(2, 12, 4):
            b.ell((pts[i][0], BY, pts[i][2] + 0.07), (0.07, 0.07, 0.07), '#c8242c', seg=7, rings=5)
        b.box(((x0 + x1) / 2, BY, TOP + 0.005), (x1 - x0, 0.24, 0.05), SNOW, ch=0.022)
    for i in range(20):    # Eiszapfen
        x = BX - W / 2 + W * (i + 0.5) / 20
        ln = 0.08 + 0.05 * (i % 3)
        b.cyl((x, BY, Z0 - FR - ln / 2), 0.002, ln, '#d6ecff', seg=4, r2=0.022, caps=False)
    b.obj('billboard_mesh', pivot=(BX, BY, 0), parent=root_)
    lt.obj('billboard_lights', pivot=(BX, BY, 0), parent=root_)
    empty('billboard_text_front', (BX, BY - 0.062, ZC), parent=root_)
    e = empty('billboard_text_back', (BX, BY + 0.062, ZC), parent=root_)
    e.rotation_euler = (0, 0, math.pi)


# =====================================================================================================================
#  Streckenrand
# =====================================================================================================================
def viaduct():
    """Wiederholbares Stück, 8 m lang (halbe Pfeiler an beiden Enden), Deck 5 m über dem Boden."""
    root_ = root('viaduct')
    b = B()
    L, DECK, GROUND, BASE = 4.0, -0.2, -5.2, -6.6
    ROUT, SPRING = 3.2, -4.2
    X = 1.9
    arc = [(-ROUT * math.cos(math.pi * i / 20), SPRING + ROUT * math.sin(math.pi * i / 20)) for i in range(21)]
    poly = [(-L, BASE), (-ROUT, BASE)] + arc + [(ROUT, BASE), (L, BASE), (L, -0.55), (-L, -0.55)]

    def stone(p):
        k = 0.82 + 0.18 * max(0.0, min(1.0, (p.z - GROUND) / 4))
        c = C('#7f8493')
        return (c[0] * k, c[1] * k, c[2] * k)

    b.prism(poly, -X, X, stone, M=PX)
    # Quader auf den Sichtflächen
    for s in (-1, 1):
        z, row = GROUND, 0
        while z < -0.62:
            zb = min(-0.57, z + 0.42)
            y = -L + (0.35 if row % 2 else 0)
            while y < L - 0.05:
                a, e = y + 0.02, min(L, y + 0.7) - 0.02
                y += 0.7
                if e - a < 0.15: continue
                inside = any(math.hypot(q, max(0.0, w - SPRING)) < ROUT + 0.5 for q in (a, (a + e) / 2, e) for w in (z, zb))
                if inside: continue
                pts = [(s * (X + 0.008), a, z + 0.02), (s * (X + 0.008), e, z + 0.02), (s * (X + 0.008), e, zb - 0.02), (s * (X + 0.008), a, zb - 0.02)]
                b.quad(*(pts if s > 0 else pts[::-1]), random.choice(['#8f94a3', '#6f7483', '#9a9fac']))
            z, row = z + 0.42, row + 1
        for i in range(17):    # Bogensteine
            a = math.pi * (i + 0.5) / 17
            r = ROUT + 0.2
            b.box((s * (X + 0.01), -r * math.cos(a), SPRING + r * math.sin(a)), (0.12, 0.5, 0.4), ['#b3b8c4', '#9ba0ae'][i % 2], ch=0.03, rot=R(90 - math.degrees(a), 'X'))
        # Pfeilervorlagen
        for e in (-1, 1):
            span_box(b, s * X, s * (X + 0.18), e * (L - 0.55), e * L, BASE, -1.1, '#767b8a')
            span_box(b, s * X, s * (X + 0.24), e * (L - 0.62), e * L, -1.1, -0.92, '#a6abb8')
            b.box((s * (X + 0.13), e * (L - 0.3), -0.9), (0.28, 0.6, 0.09), SNOW, ch=0.035)
        # Gesims, Brüstung, Schnee
        span_box(b, s * 1.7, s * 2.28, -L, L, -0.55, -0.34, '#a6abb8')
        span_box(b, s * 1.92, s * 2.17, -L, L, -0.34, 0.28, '#7a7f8e')
        for i in range(8):
            span_box(b, s * 1.89, s * 2.2, -L + i + 0.01, -L + i + 0.99, 0.28, 0.4, '#a6abb8')
        b.box((s * 2.045, 0, 0.43), (0.27, 2 * L, 0.09), SNOW, ch=0.04)
        for i in range(14):
            y = -L + 0.3 + i * (2 * L - 0.6) / 13
            ln = 0.1 + random.random() * 0.22
            b.cyl((s * 2.25, y, -0.55 - ln / 2), 0.002, ln, '#d6ecff', seg=4, r2=0.03, caps=False)
    span_box(b, -1.92, 1.92, -L, L, -0.55, DECK - 0.02, '#5e6270')
    b.quad((-1.92, -L, DECK), (1.92, -L, DECK), (1.92, L, DECK), (-1.92, L, DECK), '#c3cde4')    # verschneites Deck
    b.obj('viaduct_mesh', parent=root_)
    empty('viaduct_deck', (0, 0, DECK), parent=root_)


def tunnel(rock=True):
    """Durchfahrbarer Felsberg, 9 m lang, Portal an beiden Enden. Ursprung: vordere Portalfläche, Gleismitte, y = 0 Schienenoberkante.
    rock=False: nur das Mauerwerk samt Tannen und Findlingen (Knoten 'portal'), ohne Fels – im Dorf baut train.js den Berg in einem Stück."""
    name = 'tunnel' if rock else 'portal'
    root_ = root(name)
    LEN, HW, SPR, G = 9.0, 2.25, 2.7, -0.25
    inner = [(-HW, G), (-HW, 1.2), (-HW, SPR)] + [(-HW * math.cos(math.pi * i / 12), SPR + HW * math.sin(math.pi * i / 12)) for i in range(1, 12)] + [(HW, SPR), (HW, 1.2), (HW, G)]
    n = len(inner)
    d = [0.0]
    for i in range(1, n): d.append(d[-1] + math.dist(inner[i - 1], inner[i]))
    angs = [math.pi * (1 - x / d[-1]) for x in d]
    ys = [0.0, 0.6, 2.0, 3.4, 5.0, 6.5, 8.4, LEN]
    sizes = [(4.9, 7.2), (5.9, 8.0), (6.4, 8.9), (6.9, 9.6), (6.6, 9.0), (6.5, 9.2), (5.7, 8.0), (4.9, 7.1)]
    bm = bmesh.new()
    outer, inn, mid_f, mid_b = [], [], [], []
    for j, (y, (w, h)) in enumerate(zip(ys, sizes)):
        ro = []
        for i, a in enumerate(angs):
            k = 1 + random.uniform(-0.11, 0.11) if 0 < i < n - 1 else 1
            x = math.cos(a) * w * k
            z = G - 0.3 + math.sin(a) ** 0.75 * h * k if 0 < i < n - 1 else G - 0.3
            if i in (0, n - 1): x = math.copysign(w * 1.05, x)
            yy = y + (random.uniform(-0.3, 0.3) if 0 < j < len(ys) - 1 else 0)
            ro.append(bm.verts.new((x, yy, z)))
        outer.append(ro)
        inn.append([bm.verts.new((x, y, z)) for x, z in inner])
    for store, j, sgn in ((mid_f, 0, 1), (mid_b, len(ys) - 1, -1)):     # Felsring auf den Stirnseiten
        for i in range(n):
            a, o = inn[j][i].co, outer[j][i].co
            p = a.lerp(o, 0.45)
            p.y += sgn * random.uniform(-0.1, 0.3)
            if i in (0, n - 1): p.z = G - 0.3
            store.append(bm.verts.new(p))
    for j in range(len(ys) - 1):
        for i in range(n - 1):
            for ring in (outer, inn):
                bm.faces.new((ring[j][i], ring[j][i + 1], ring[j + 1][i + 1], ring[j + 1][i]))
        for i in (0, n - 1):   # Sohle
            bm.faces.new((outer[j][i], outer[j + 1][i], inn[j + 1][i], inn[j][i]))
    for mid, j in ((mid_f, 0), (mid_b, len(ys) - 1)):
        for i in range(n - 1):
            bm.faces.new((inn[j][i], inn[j][i + 1], mid[i + 1], mid[i]))
            bm.faces.new((mid[i], mid[i + 1], outer[j][i + 1], outer[j][i]))
        for i in (0, n - 1):
            bm.faces.new((inn[j][i], mid[i], outer[j][i]))
    inner_set = {v for r in inn for v in r}
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    b = B()
    for f in (bm.faces if rock else []):
        pts = [tuple(v.co) for v in f.verts]
        c = f.calc_center_median()
        if all(v in inner_set for v in f.verts):
            depth = min(c.y, LEN - c.y) / (LEN / 2)
            col = lerp3(C('#3c3a44'), C('#0a0a10'), min(1.0, depth * 1.6))
        elif f.normal.z > 0.5 and c.z > 2.0:
            col = C(random.choice([SNOW, '#e4ecfb', '#f4f8ff']))
        else:
            col = C(random.choice(['#59606f', '#4a505e', '#676e7e', '#525866']))
        b.add(pts, [(0, 1, 2)], col)
    bm.free()
    # Gemauerte Portale
    for y, s in (((0.0, -1), (LEN, 1)) if rock else ((0.0, -1),)):
        yy = y + s * 0.12
        for i in range(15):
            a = math.pi * (i + 0.5) / 15
            r = HW + 0.3
            key = i == 7
            b.box((-r * math.cos(a), yy + s * (0.06 if key else 0), SPR + r * math.sin(a)), (0.55 if not key else 0.62, 0.5, 0.58 if not key else 0.82),
                  ['#a6abb8', '#8d92a0'][i % 2] if not key else '#c2c7d2', ch=0.05, rot=R(math.degrees(a) - 90, 'Y'))
        for sx in (-1, 1):
            for k in range(6):
                b.box((sx * (HW + 0.3 + 0.04 * (k % 2)), yy, G + 0.25 + k * 0.49), (0.6, 0.5, 0.46), ['#a6abb8', '#8d92a0'][(k + (sx > 0)) % 2], ch=0.05)
            b.box((sx * (HW + 0.32), yy, SPR + 0.18), (0.78, 0.6, 0.16), '#c2c7d2', ch=0.04)
        b.prism(star(0.3, 0.13), -0.04, 0.04, GOLD, M=T(0, y + s * 0.46, SPR + HW + 0.3) @ XZ)
        for i in range(2, 13):   # Schnee auf dem Bogen
            a = math.pi * i / 14
            r = HW + 0.66
            b.ell((-r * math.cos(a), yy, SPR + r * math.sin(a)), (0.3, 0.3, 0.13), SNOW, seg=7, rings=4, rot=R(math.degrees(a) - 90, 'Y'))
        for i in range(13):      # Eiszapfen im Bogen
            x = -1.5 + i * 0.25
            z = SPR + math.sqrt(HW * HW - x * x)
            ln = 0.12 + random.random() * (0.25 if abs(x) > 0.7 else 0.1)
            b.cyl((x, y + s * 0.18, z - ln / 2 + 0.03), 0.002, ln, '#d6ecff', seg=4, r2=0.045, caps=False)
        # Laterne am Portal
        for sx in (-1, 1):
            lx, ly = sx * (HW + 0.3), y + s * 0.5
            b.box((lx, ly - s * 0.1, 2.35), (0.08, 0.24, 0.08), IRON)
            b.ell((lx, ly, 2.17), (0.1, 0.1, 0.14), (1, 1, 1), 'shine', seg=8, rings=5)
            b.cyl((lx, ly, 2.33), 0.15, 0.08, IRON, seg=6, r2=0.03, smooth=False)
    for x, y, z, h in ((-3.1, 2.6, 6.3, 2.0), (2.4, 4.4, 7.4, 2.4), (3.9, 2.0, 5.2, 1.6), (-2.0, 6.4, 7.2, 1.9), (-4.6, 5.0, 4.3, 1.7), (4.6, 6.8, 4.1, 1.5), (0.2, 2.0, 7.9, 1.3)):
        fir(b, x, y, z, h, seg=7)
    for sx in (-1, 1):    # Felsbrocken am Fuß
        for y in ((-0.3, LEN + 0.3) if rock else (-0.3,)):
            for k in range(3):
                b.ell((sx * (3.4 + k * 0.7), y + random.uniform(-0.2, 0.2), G), (0.6 - k * 0.1, 0.5, 0.5 - k * 0.08), '#545b69', seg=6, rings=4, smooth=False)
                b.ell((sx * (3.4 + k * 0.7), y, G + 0.42 - k * 0.07), (0.38 - k * 0.07, 0.32, 0.14), SNOW, seg=6, rings=4)
    b.obj(name + '_mesh', parent=root_)
    empty(name + '_end', (0, LEN, 0), parent=root_)


FUR, FUR_D, FUR_L = '#6f7585', '#474b58', '#c9ccd6'


def fur(p_light_below):
    def f(p):
        return C(FUR_L) if p.z < p_light_below(p) else C(FUR)
    return f


def wolf_head(b, base, tip, mouth_open=0.0):
    """Kopf von base (Genick) nach tip (Nase)."""
    base, tip = Vector(base), Vector(tip)
    d = (tip - base).normalized()
    side = Vector((1, 0, 0))
    up = side.cross(d).normalized()
    if up.z < -0.1 or (abs(up.z) <= 0.1 and up.y < 0): up = -up
    L = (tip - base).length
    P = lambda a, u=0.0, s=0.0: tuple(base + d * (L * a) + up * u + side * s)
    b.tube([P(-0.05), P(0.18), P(0.42)], [0.11, 0.145, 0.105], FUR, seg=7, smooth=False)
    b.tube([P(0.36, 0.0), P(0.68, -0.005), P(0.97, -0.008)], [0.082, 0.058, 0.038], FUR_L if mouth_open else FUR, seg=6, smooth=False)
    b.tube([P(0.45, 0.04), P(0.95, 0.02)], [0.035, 0.022], FUR_D, seg=5, smooth=False)
    b.ell(P(1.0, 0.012), (0.034, 0.034, 0.03), '#15151b', seg=6, rings=4)
    jaw = -0.06 - mouth_open
    b.tube([P(0.36, -0.05), P(0.85, jaw)], [0.05, 0.022], FUR_L, seg=5, smooth=False)
    for s in (-1, 1):
        b.ell(P(0.4, 0.06, s * 0.082), (0.022, 0.022, 0.022), (1, 1, 1), 'shine', seg=6, rings=4)
        b.tube([P(0.12, 0.09, s * 0.08), P(0.02, 0.25, s * 0.11)], [0.058, 0.004], FUR_D, seg=4, smooth=False)
        b.tube([P(0.18, -0.02, s * 0.1), P(0.05, -0.05, s * 0.17)], [0.06, 0.006], FUR_L, seg=4, smooth=False)


def wolves():
    r = root('wolf')
    b = B()
    col = lambda p: C(FUR_L if p.z < 0.6 else FUR_D if p.z > 0.8 else FUR)     # heller Bauch, dunkler Rücken
    b.tube([(0, 0.52, 0.66), (0, 0.38, 0.68), (0, 0.08, 0.66), (0, -0.22, 0.7), (0, -0.4, 0.72)], [0.1, 0.19, 0.19, 0.23, 0.13], col, seg=8, smooth=False)
    b.tube([(0, -0.28, 0.74), (0, -0.45, 0.88), (0, -0.54, 0.96)], [0.17, 0.12, 0.1], col, seg=7, smooth=False)
    wolf_head(b, (0, -0.52, 0.99), (0, -0.95, 0.92))
    for s in (-1, 1):
        x = s * 0.13
        b.tube([(x, -0.25, 0.68), (x, -0.22, 0.4), (x, -0.27, 0.1), (x, -0.29, 0.035)], [0.1, 0.055, 0.04, 0.04], col, seg=6, smooth=False)
        b.tube([(x, 0.34, 0.68), (x * 1.1, 0.3, 0.44), (x * 1.05, 0.5, 0.24), (x, 0.45, 0.035)], [0.12, 0.08, 0.042, 0.038], col, seg=6, smooth=False)
        for y in (-0.32, 0.42):
            b.ell((x, y, 0.035), (0.055, 0.075, 0.035), FUR_L, seg=6, rings=4, smooth=False)
    b.tube([(0, 0.48, 0.72), (0, 0.68, 0.66), (0, 0.84, 0.5), (0, 0.94, 0.34)], [0.06, 0.11, 0.1, 0.01], FUR_D, seg=7, smooth=False)
    b.obj('wolf_mesh', parent=r)

    r = root('wolfHowl')
    b = B()
    col = fur(lambda p: 0.75 if p.y < -0.18 else 0.1)
    b.tube([(0, 0.34, 0.12), (0, 0.27, 0.27), (0, 0.06, 0.45), (0, -0.1, 0.68), (0, -0.15, 0.85)], [0.12, 0.22, 0.18, 0.2, 0.13], col, seg=8, smooth=False)
    b.tube([(0, -0.12, 0.76), (0, -0.19, 0.99), (0, -0.2, 1.1)], [0.17, 0.11, 0.1], col, seg=7, smooth=False)
    wolf_head(b, (0, -0.19, 1.1), (0, -0.4, 1.48), mouth_open=0.05)
    for s in (-1, 1):
        x = s * 0.12
        b.tube([(x, -0.17, 0.66), (x, -0.24, 0.38), (x, -0.27, 0.035)], [0.09, 0.052, 0.04], col, seg=6, smooth=False)
        b.ell((x, -0.3, 0.035), (0.055, 0.08, 0.035), FUR_L, seg=6, rings=4, smooth=False)
        b.ell((s * 0.17, 0.24, 0.23), (0.1, 0.2, 0.22), FUR, seg=7, rings=5, smooth=False, rot=R(-35, 'X'))
        b.tube([(s * 0.2, 0.3, 0.1), (s * 0.19, 0.0, 0.045)], [0.065, 0.04], FUR, seg=6, smooth=False)
        b.ell((s * 0.19, -0.04, 0.035), (0.055, 0.08, 0.035), FUR_L, seg=6, rings=4, smooth=False)
    b.tube([(0, 0.4, 0.16), (0.2, 0.5, 0.09), (0.4, 0.33, 0.07), (0.42, 0.06, 0.05)], [0.07, 0.1, 0.085, 0.01], FUR_D, seg=7, smooth=False)
    b.obj('wolfHowl_mesh', parent=r)


def signals():
    r = root('signal')
    b = B()
    b.box((0, 0, 0.12), (0.45, 0.45, 0.24), STONE, ch=0.04)
    b.box((0, 0, 0.27), (0.4, 0.4, 0.06), SNOW, ch=0.028)
    for k in range(11):
        b.cyl((0, 0, 0.45 + k * 0.28), 0.07 - k * 0.002, 0.28, '#c8242c' if k % 2 else '#f2ede0', seg=8, caps=False)
    b.ell((0, 0, 3.5), (0.09, 0.09, 0.11), GOLD, seg=8, rings=5)
    b.box((0, 0, 3.4), (0.17, 0.17, 0.05), SNOW, ch=0.022)
    b.box((0, 0, 2.62), (0.24, 0.2, 0.3), IRON, ch=0.04)
    b.box((0, 0, 2.8), (0.28, 0.24, 0.06), SNOW, ch=0.027)
    b.tube([(x, -0.11, 2.62 + z) for x, z in circle(12, 0.095)], 0.02, IRON, seg=4, cyclic=True)
    for k in range(7):
        b.tube([(-0.09, 0.1, 0.55 + k * 0.3), (0.09, 0.1, 0.55 + k * 0.3)], 0.012, IRON, seg=4)
    for s in (-1, 1):
        b.tube([(s * 0.09, 0.1, 0.3), (s * 0.09, 0.1, 2.45)], 0.014, IRON, seg=4)
    b.obj('signal_mesh', parent=r)
    lp = B()
    lp.ell((0, -0.105, 2.62), (0.082, 0.035, 0.082), (1, 1, 1), 'signal', seg=10, rings=6)
    lp.obj('signalLamp', pivot=(0, -0.11, 2.62), parent=r)
    a = B()
    PZ = 3.1
    a.cyl((0, -0.1, PZ), 0.075, 0.06, IRON, rot=R(90, 'X'), seg=10)
    a.box((0.55, -0.11, PZ), (1.0, 0.04, 0.17), '#c8242c')
    for y in (-0.135, -0.085):
        a.box((0.82, y, PZ), (0.1, 0.006, 0.17), '#f4f0e6')
    a.cyl((1.08, -0.11, PZ), 0.14, 0.04, '#c8242c', rot=R(90, 'X'), seg=12)
    a.cyl((1.08, -0.135, PZ), 0.07, 0.006, '#f4f0e6', rot=R(90, 'X'), seg=10)
    a.box((0.55, -0.11, PZ + 0.11), (0.9, 0.06, 0.05), SNOW, ch=0.022)
    a.box((-0.17, -0.11, PZ), (0.26, 0.04, 0.07), IRON)
    a.cyl((-0.3, -0.11, PZ), 0.09, 0.05, IRON, rot=R(90, 'X'), seg=10)
    a.obj('signalArm', pivot=(0, -0.1, PZ), parent=r)

    r = root('lantern')
    b = B()
    b.cyl((0, 0, 0.08), 0.18, 0.16, STONE_D, seg=8, r2=0.12)
    b.cyl((0, 0, 0.55), 0.045, 0.85, IRON, seg=6)
    b.cyl((0, 0, 0.98), 0.12, 0.05, IRON, seg=6, smooth=False)
    b.cyl((0, 0, 1.13), 0.1, 0.25, (1, 1, 1), 'shine', seg=6, r2=0.13, smooth=False)
    for i in range(6):
        a_ = i * 1.0472
        b.tube([(math.cos(a_) * 0.103, math.sin(a_) * 0.103, 1.0), (math.cos(a_) * 0.133, math.sin(a_) * 0.133, 1.26)], 0.012, IRON, seg=3)
    b.cyl((0, 0, 1.32), 0.19, 0.12, IRON, seg=6, r2=0.03, smooth=False)
    b.ell((0, 0, 1.37), (0.13, 0.13, 0.06), SNOW, seg=8, rings=4)
    b.tube([(x, 0, 0.82 + z) for x, z in circle(8, 0.07)], 0.025, '#2d7a4a', seg=4, cyclic=True)
    b.ell((0, -0.07, 0.76), (0.04, 0.03, 0.035), '#c8242c', seg=6, rings=4)
    b.obj('lantern_mesh', parent=r)
    empty('lantern_light', (0, 0, 1.13), parent=r)


def trackside():
    reset()
    bakekit._mats.clear()
    random.seed(77)
    materials(['paint', 'shine', 'signal'])
    viaduct()
    tunnel()
    wolves()
    signals()
    tunnel(rock=False)   # zuletzt, damit sich die Zufallsfolge der übrigen Modelle nicht verschiebt
    report('trackside')
    export_q('trackside')


station()
trackside()
