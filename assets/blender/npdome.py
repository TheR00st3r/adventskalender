"""Nordpol, die große Anlage -> public/models/npdome.glb: Werkstattkuppel aus Glas (Gitter, Schneehaube, Schüssel),
Haus des Weihnachtsmanns mit drei Zwiebeltürmen, Ende der Rutsche und das Riesengeschenk.

Maße in three.js: Y oben, +Z vorne (Blender: vorne -Y, oben Z). Wurzelknoten:
  np_dome       – Gitter und Eingangsbogen, Ursprung Kuppelmitte am Boden, Eingang vorn. Die Scheiben selbst baut northpole.js (R = 13,5, H = 10).
  np_domecap    – Schneehaube mit Eiszapfen (gleicher Ursprung).
  np_dish       – gestreifte Schüssel mit roten Kugeln, Ursprung am Fuß.
  np_santahouse – Haus mit drei goldenen Zwiebeltürmen; Knoten sh_smoke, sh_slide (Beginn der Rutsche).
  np_slidehouse – orangefarbener Kasten mit Treppe, in dem die Rutsche endet; Knoten slide_end.
  np_biggift    – Riesengeschenk mit Schneedeckel.
Aufruf: blender --background --python npdome.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from trainkit import *

reset()
random.seed(2412)
materials(['paint', 'window', 'shine', 'fairy'])

RD, HD = 13.5, 10.0                       # Kuppel: Radius am Boden, Höhe
LILAC, LILAC_L, SNOWB, ICE_C = '#9b84d6', '#c4b4ee', '#eef5ff', '#cfe6ff'
BULBS = ['#ff5a4a', '#ffd25a', '#5ad2ff', '#7dff8a', '#ff8ad8']
GX, GZ = 3.5, 4.7                         # Eingang: halbe Breite, Scheitelhöhe


def surf(a, z, off=0.0):
    """Punkt auf der Kuppel; a = Winkel (-90° = vorne), z = Höhe."""
    k = max(0.0, 1.0 - (z / HD) ** 2)
    r = RD * math.sqrt(k) + off
    return (r * math.cos(a), r * math.sin(a), z)


def doorway(p):
    return p[1] < 0 and p[2] < GZ + 0.15 and abs(p[0]) < GX + 0.15


def rib(b, a0, z0, a1, z1, r, col, off=0.05, n=10):
    """Strebe auf der Kuppelfläche von (a0, z0) nach (a1, z1); im Eingang ausgespart."""
    run = []
    for i in range(n + 1):
        t = i / n
        p = surf(a0 + (a1 - a0) * t, z0 + (z1 - z0) * t, off)
        if doorway(p):
            if len(run) > 1: b.tube(run, r, col, seg=5)
            run = []
        else: run.append(p)
    if len(run) > 1: b.tube(run, r, col, seg=5)


def dome():
    d = root('np_dome'); b = B()
    N_ = 16; st = 2 * math.pi / N_
    off0 = -math.pi / 2 + st / 2          # vorne liegt ein Feld mittig vor dem Eingang
    ZR, ZT = 4.6, 7.35
    # Ringe: Sockel, Mitte (doppelt), oben unter dem Schnee
    for z, r, col in ((0.42, 0.2, LILAC), (ZR, 0.17, LILAC), (ZR + 0.34, 0.07, LILAC_L), (ZT, 0.13, LILAC)):
        for i in range(N_):
            a = off0 + i * st
            rib(b, a, z, a + st, z, r, col, n=8)
    for i in range(N_):
        a = off0 + i * st; m = a + st / 2
        # unten: Rauten (außen kräftig, innen fein)
        for k, r, col in ((0.40, 0.12, LILAC), (0.26, 0.055, LILAC_L)):
            zc, hz = 2.45, 2.1 * k / 0.40
            rib(b, m - st * k, zc, m, zc + hz, r, col); rib(b, m, zc + hz, m + st * k, zc, r, col)
            rib(b, m + st * k, zc, m, zc - hz, r, col); rib(b, m, zc - hz, m - st * k, zc, r, col)
        # oben: Zickzack (nach unten zeigende Dreiecke)
        rib(b, a, ZT, m, ZR + 0.36, 0.12, LILAC); rib(b, m, ZR + 0.36, a + st, ZT, 0.12, LILAC)
        rib(b, a + st * 0.17, ZT, m, ZR + 1.05, 0.055, LILAC_L); rib(b, m, ZR + 1.05, a + st * 0.83, ZT, 0.055, LILAC_L)
        # Punkte zwischen den Dreiecken, Knoten an den Rauten
        p = surf(a, 5.75, 0.08)
        if not doorway(p): b.ell(p, (0.24, 0.24, 0.24), LILAC_L, seg=8, rings=5)
        p = surf(a, 2.45, 0.08)
        if not doorway(p):
            b.ell(p, (0.16, 0.16, 0.16), '#ffd25a', m='fairy', seg=6, rings=4)
            rib(b, a, 0.42, a, 2.45, 0.05, LILAC_L); rib(b, a, 2.45, a, ZR, 0.05, LILAC_L)
    # Schneewall am Sockel
    a0, NS, NP = math.asin((GX + 0.55) / 13.6), 150, 9      # durchgehende Wehe von Türseite zu Türseite, außen flach auslaufend
    vs, fs = [], []
    for i in range(NS + 1):
        a = -math.pi / 2 + a0 + (2 * math.pi - 2 * a0) * i / NS
        end = math.sin(min(1, min(i, NS - i) / 5) * math.pi / 2)
        h = (0.62 + 0.13 * math.sin(a * 5 + 1) + 0.09 * math.sin(a * 11 + 2) + 0.05 * math.sin(a * 23)) * end
        w = 1.75 + 0.3 * math.sin(a * 7) + 0.18 * math.sin(a * 13 + 1)
        for j in range(NP + 1):
            t = j / NP
            r = 13.05 + w * t
            vs.append((math.cos(a) * r, math.sin(a) * r, -0.04 + h * (0.5 + 0.5 * math.cos(math.pi * max(0, t - 0.12) / 0.88)) * (0.75 + 0.25 * min(1, t / 0.12))))
    for i in range(NS):
        for j in range(NP):
            k = i * (NP + 1) + j
            fs.append((k, k + 1, k + NP + 2, k + NP + 1))
    b.add(vs, fs, SNOWB, smooth=True)
    # Eingang: kurzer Windfang mit Bogen in Zuckerstangen-Streifen
    YF, YB = -14.15, -12.2
    SZ_ = 2.7
    arc = [(-GX, 0.3), (-GX, SZ_)] + [(-GX * math.cos(math.pi * i / 20), SZ_ + (GZ - SZ_) * math.sin(math.pi * i / 20)) for i in range(1, 20)] + [(GX, SZ_), (GX, 0.3)]
    pts = []
    for (xa, za), (xb, zb) in zip(arc, arc[1:]):
        n = max(1, int(math.hypot(xb - xa, zb - za) / 0.36))
        pts += [(xa + (xb - xa) * k / n, za + (zb - za) * k / n) for k in range(n)]
    pts.append(arc[-1])
    for y, r in ((YF, 0.3), (-13.1, 0.2)):
        for i, ((xa, za), (xb, zb)) in enumerate(zip(pts, pts[1:])):
            b.tube([(xa, y, za), (xb, y, zb)], r, '#c4262e' if i % 2 else '#f6f2ea', seg=10, caps=True)
    # Dach des Windfangs (Schnee) und Seitenwangen
    top = [(x * 1.06, z + 0.28) for x, z in arc[1:-1]]
    for (xa, za), (xb, zb) in zip(top, top[1:]):
        b.quad((xa, YF, za), (xb, YF, zb), (xb, YB, zb), (xa, YB, za), SNOWB)
        b.quad((xa, YB, za - 0.24), (xb, YB, zb - 0.24), (xb, YF, zb - 0.24), (xa, YF, za - 0.24), '#7b6bb0')
        b.quad((xa, YF, za - 0.24), (xb, YF, zb - 0.24), (xb, YF, zb), (xa, YF, za), SNOWB)
    for s in (-1, 1):
        span_box(b, s * (GX + 0.12) - 0.16, s * (GX + 0.12) + 0.16, YF + 0.1, -12.6, 0.3, SZ_, '#7b6bb0', noise=0.04)
        b.ell((s * (GX + 0.35), YF, 0.35), (0.55, 0.55, 0.5), SNOWB, seg=10, rings=6)
        lx = s * (GX + 0.05)
        b.box((lx, YF - 0.36, 2.55), (0.3, 0.3, 0.42), '#2a2a33', ch=0.03)
        b.ell((lx, YF - 0.5, 2.55), (0.12, 0.06, 0.15), '#fff0b8', m='shine', seg=8, rings=5)
        empty('dome_lamp_%d' % (1 if s < 0 else 2), (lx, YF - 0.55, 2.55), d)
    # Lichterkette am Bogen
    for i in range(0, len(pts), 2):
        x, z = pts[i]
        b.ell((x * 0.9, YF - 0.12, max(0.5, z - 0.28)), (0.075, 0.075, 0.075), BULBS[i % 5], m='fairy', seg=6, rings=4)
    # Schild über dem Eingang
    SY, SH = YF - 0.05, GZ + 1.05
    b.box((0, SY + 0.12, SH), (6.9, 0.16, 1.32), '#e8b13a', ch=0.05)
    b.box((0, SY, SH), (6.6, 0.16, 1.08), '#1d4a34', ch=0.04)
    for s in (-1, 1):
        b.tube([(s * 2.4, SY + 0.15, SH - 0.6), (s * 2.4, SY + 0.15, GZ + 0.15)], 0.09, '#6a4326', seg=6)
        b.ell((s * 3.5, SY, SH), (0.26, 0.2, 0.26), '#c4262e', seg=10, rings=6)
    text(b, 'WERKSTATT', 0.72, (0, SY - 0.1, SH + 0.02), col='#ffd25a', face='-y', maxw=6.0, bold=0.02)
    for i in range(14):
        b.ell((-3.3 + i * 0.51, SY + 0.05, SH + 0.7 + 0.06 * math.sin(i * 2.1)), (0.34, 0.2, 0.17), SNOWB, seg=8, rings=4)
    b.obj('np_dome_frame', parent=d)


def cap():
    c = root('np_domecap'); b = B()
    NA, NT = 72, 7

    def edge(a):
        return 7.45 + 0.3 * math.sin(3 * a + 0.6) + 0.22 * math.sin(7 * a + 2.1) - 0.55 * max(0, math.sin(11 * a)) ** 6

    rows = []
    for k in range(NT + 1):
        t = k / NT
        row = []
        for i in range(NA):
            a = 2 * math.pi * i / NA
            e = edge(a)
            z = e + (HD - e) * math.sin(t * math.pi / 2) ** 0.9
            off = 0.5 + 0.12 * math.sin(5 * a + k) * (1 - t)
            p = surf(a, min(z, HD - 0.001), off * (1 - t ** 3))
            row.append((p[0], p[1], p[2] + 0.2 + 0.55 * t ** 2 + 0.1 * math.sin(9 * a + k * 2.3) * (1 - t)))
        rows.append(row)
    lip = [surf(2 * math.pi * i / NA, edge(2 * math.pi * i / NA) - 0.16, 0.1) for i in range(NA)]
    rows = [lip] + rows
    vs = [p for r in rows for p in r]
    fs = []
    for k in range(len(rows) - 1):
        for i in range(NA):
            j = (i + 1) % NA
            fs.append((k * NA + i, k * NA + j, (k + 1) * NA + j, (k + 1) * NA + i))
    b.add(vs, fs, SNOWB, smooth=True)
    inner = []                               # Unterseite (von innen gesehen): dicht auf dem Glas, damit nichts zu schweben scheint
    for k, row in enumerate(rows):
        for i, p in enumerate(row):
            a = 2 * math.pi * i / NA
            inner.append(surf(a, min(p[2] - 0.2, HD - 0.001) if k else p[2], 0.02) if k < len(rows) - 1 else (0.0, 0.0, HD + 0.02))
    b.add(inner, [f[::-1] for f in fs], '#c9d6f2', smooth=True)
    b.ell((0, 0, HD + 0.55), (3.0, 3.0, 0.55), SNOWB, seg=20, rings=8)
    for i in range(90):
        a = random.uniform(0, 2 * math.pi)
        e = edge(a)
        p = surf(a, e - 0.12, 0.34)
        h = random.uniform(0.25, 0.85)
        b.cyl((p[0], p[1], p[2] - h / 2 + 0.05), 0.008, h, ICE_C, seg=5, r2=random.uniform(0.06, 0.11), caps=False)
    for i in range(14):                      # Schneepolster auf der Haube
        a, z = random.uniform(0, 6.283), random.uniform(8.1, 9.6)
        p = surf(a, z, 0.2)
        b.ell((p[0], p[1], p[2] + 0.35), (random.uniform(0.6, 1.2), random.uniform(0.6, 1.2), random.uniform(0.3, 0.5)), SNOWB, seg=10, rings=5, noise=0.02)
    b.obj('np_domecap_m', parent=c)


def dish():
    d = root('np_dish'); b = B()
    R_, DEEP, ZR = 3.0, 1.35, 2.0
    n = 16
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        col = '#f6b81e' if i % 2 else '#e8641c'
        p0, p1 = (R_ * math.cos(a0), R_ * math.sin(a0), ZR), (R_ * math.cos(a1), R_ * math.sin(a1), ZR)
        b.add([(0, 0, ZR - DEEP), p1, p0], [(0, 2, 1)], col, m='fairy')
        b.add([(0, 0, ZR - 0.05), p0, p1], [(0, 1, 2)], '#d99a14' if i % 2 else '#e6ab1c', m='fairy')
    b.tube([(R_ * math.cos(2 * math.pi * i / 32), R_ * math.sin(2 * math.pi * i / 32), ZR) for i in range(32)], 0.12, '#c9501a', cyclic=True, seg=6)
    TIP = (-2.3, 0, ZR + 2.2)
    for i in range(8):
        a = 2 * math.pi * i / 8 + 0.2
        p = (R_ * 0.86 * math.cos(a), R_ * 0.86 * math.sin(a), ZR + 0.14)
        b.ell(p, (0.25, 0.25, 0.25), '#e0302a', m='fairy', seg=10, rings=6)
        if i % 2 == 0: b.tube([p, TIP], 0.022, '#3a3d48', seg=4)
    b.tube([(-1.2, 0, ZR), TIP], 0.07, '#5a3420', seg=6)
    b.ell(TIP, (0.34, 0.34, 0.34), '#ff3a2a', m='shine', seg=12, rings=8)
    empty('dish_tip', TIP, d)
    b.cyl((0, 0, 0.45), 0.55, 1.0, '#8a5a32', seg=12)
    b.cyl((0, 0, 0.9), 0.3, 0.5, '#6d7280', seg=10)
    b.obj('np_dish_m', parent=d)


def gold_lathe(b, prof, x, y, z, s, seg=28):
    """Zwiebelturm-Haube: gerippt, eigenes Licht als weicher Goldverlauf, damit sie auch nachts golden leuchtet."""
    cols = [C(c) for c in ('#f9cf4a', '#f0b52c', '#d9961c', '#b87614')]
    ks = [[(i, p[c]) for i, p in enumerate(prof)] for c in (0, 1)]; fine = [(spline(ks[0], i / 2), spline(ks[1], i / 2)) for i in range(2 * len(prof) - 1)]
    rows = [[(x + r * s * f * math.cos(a), y + r * s * f * math.sin(a), z + h * s) for i in range(seg) for a in (2 * math.pi * i / seg,) for f in (1.0 if i % 2 else 0.95,)] for r, h in fine]

    def shade(p):
        a = math.atan2(p.y - y, p.x - x); t = (math.cos(a + 2.4) + 1) * 1.4999; k = int(t); rip = 1.0 if round(a / (2 * math.pi) * seg) % 2 else 0.8
        return tuple((u + (v - u) * (t - k)) * rip for u, v in zip(cols[k][:3], cols[min(3, k + 1)][:3]))
    for k in range(len(rows) - 1):
        for i in range(seg):
            j = (i + 1) % seg
            b.add([rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i]], [(0, 1, 2, 3)], shade, m='fairy')


def tower(b, x, y, z0, z1, r, s):
    b.cyl((x, y, (z0 + z1) / 2), r, z1 - z0, '#b8321f', seg=10, smooth=False)
    for z, g in ((z1 - 0.12, 0.2), (z1 - (z1 - z0) * 0.45, 0.1)):
        b.cyl((x, y, z), r + g, 0.22, '#d9a12e', m='fairy', seg=10, smooth=False)
    for a in (-math.pi / 2, -math.pi / 2 + 0.75, -math.pi / 2 - 0.75):
        M = T(x + math.cos(a) * (r + 0.02), y + math.sin(a) * (r + 0.02), z1 - 0.85) @ R(math.degrees(a) + 90, 'Z')
        b.box((0, 0, 0), (0.42, 0.08, 0.8), '#ffcf7a', m='window', M=M)
        b.box((0, -0.02, 0.48), (0.6, 0.1, 0.14), '#d9a12e', m='fairy', M=M)
    gold_lathe(b, [(0.92, 0.0), (1.28, 0.28), (1.5, 0.75), (1.44, 1.2), (1.08, 1.7), (0.58, 2.1), (0.26, 2.45), (0.1, 2.9), (0.02, 3.15)], x, y, z1, s)
    top = z1 + 3.1 * s
    b.cyl((x, y, top + 0.4), 0.05, 0.9, '#d9a12e', m='fairy', seg=6)
    b.ell((x, y, top + 0.9), (0.18, 0.18, 0.18), '#fff0b8', m='shine', seg=8, rings=5)


def window(b, x, y, z, w=0.8, h=1.0):
    b.box((x, y, z), (w, 0.1, h), '#ffcf7a', m='window')
    for dz, ww in ((h / 2 + 0.07, w + 0.34), (-h / 2 - 0.06, w + 0.2)):
        b.box((x, y - 0.06, z + dz), (ww, 0.12, 0.14), '#d9a12e', m='fairy')
    for s in (-1, 1):
        b.box((x + s * (w / 2 + 0.1), y - 0.04, z), (0.16, 0.1, h), '#c58a22', m='fairy')
    b.box((x, y - 0.05, z), (0.07, 0.04, h), '#7a2416')
    b.box((x, y - 0.1, z - h / 2 - 0.2), (w + 0.3, 0.24, 0.16), SNOWB, ch=0.05)


def wing_front(b, x0, x1, y0, y1, eav, rid):
    """Flügel mit Giebel nach vorn (First längs Y)."""
    xm = (x0 + x1) / 2
    span_box(b, x0, x1, y0, y1, 0, eav, '#b8321f', noise=0.05)
    for y in (y0, y1):
        b.add([(x0, y, eav), (x1, y, eav), (xm, y, rid)], [(0, 1, 2) if y == y0 else (2, 1, 0)], '#a92c1c')
    for s, xe in ((-1, x0), (1, x1)):
        a, c = (xe + s * 0.6, eav - 0.3), (xm, rid + 0.15)
        q = [(a[0], y0 - 0.6, a[1]), (c[0], y0 - 0.6, c[1]), (c[0], y1 + 0.3, c[1]), (a[0], y1 + 0.3, a[1])]
        up = [(px, py, pz + 0.55) for px, py, pz in q]
        b.quad(*(up if s < 0 else up[::-1]), SNOWB)
        b.quad(*(q[::-1] if s < 0 else q), '#6a1c12')
        b.quad(q[0], q[1], up[1], up[0], SNOWB) if s < 0 else b.quad(up[0], up[1], q[1], q[0], SNOWB)
        b.quad(up[3], up[0], q[0], q[3], SNOWB) if s < 0 else b.quad(q[3], q[0], up[0], up[3], SNOWB)
        b.tube([(a[0], y0 - 0.62, a[1] + 0.1), (c[0], y0 - 0.62, c[1] + 0.1)], 0.13, '#d9a12e', m='fairy', seg=5)
    window(b, xm, y0 - 0.05, eav + (rid - eav) * 0.36, 0.7, 0.75)


def wing_side(b, x0, x1, y0, y1, eav, rid):
    """Flügel mit First längs X."""
    ym = (y0 + y1) / 2
    span_box(b, x0, x1, y0, y1, 0, eav, '#b03020', noise=0.05)
    for x in (x0, x1):
        b.add([(x, y0, eav), (x, y1, eav), (x, ym, rid)], [(2, 1, 0) if x == x0 else (0, 1, 2)], '#a92c1c')
    for s, ye in ((-1, y0), (1, y1)):
        a, c = (ye + s * 0.6, eav - 0.3), (ym, rid + 0.1)
        q = [(x0 - 0.35, a[0], a[1]), (x1 + 0.35, a[0], a[1]), (x1 + 0.35, c[0], c[1]), (x0 - 0.35, c[0], c[1])]
        up = [(px, py, pz + 0.5) for px, py, pz in q]
        b.quad(*(up if s < 0 else up[::-1]), SNOWB)
        b.quad(*(q[::-1] if s < 0 else q), '#6a1c12')
        b.quad(q[0], q[1], up[1], up[0], SNOWB) if s < 0 else b.quad(up[0], up[1], q[1], q[0], SNOWB)


def santahouse():
    h = root('np_santahouse'); b = B()
    span_box(b, -12.4, 12.4, -4.0, 3.6, -1.2, 0.35, '#6d7280', noise=0.05)
    wing_front(b, -12, -4.6, -4.4, 3.2, 4.4, 7.4)
    wing_side(b, -4.6, 5.0, -2.4, 3.0, 3.8, 6.2)
    wing_front(b, 5.0, 11.6, -3.6, 3.0, 4.0, 6.5)
    for x in (-11.0, -9.6, -7.0, -5.6):
        window(b, x, -4.45, 1.9)
    for x in (-3.4, -1.9, 1.7, 3.2):
        window(b, x, -2.45, 1.9, 0.7, 0.95)
    for x in (6.2, 10.4):
        window(b, x, -3.65, 1.9)
    for x, y in ((-8.3, -4.45), (8.3, -3.65), (-0.1, -2.45)):          # Türen mit goldenem Bogen
        b.box((x, y, 1.25), (1.15, 0.12, 1.9), '#2f6e4c')
        b.tube([(x - 0.72, y - 0.08, 0.35), (x - 0.72, y - 0.08, 2.1), (x - 0.4, y - 0.08, 2.5), (x, y - 0.08, 2.65), (x + 0.4, y - 0.08, 2.5), (x + 0.72, y - 0.08, 2.1), (x + 0.72, y - 0.08, 0.35)], 0.11, '#d9a12e', m='fairy', seg=6)
        b.ell((x, y - 0.12, 1.75), (0.3, 0.06, 0.3), '#1d4f36', seg=10, rings=5)
        b.ell((x, y - 0.15, 1.55), (0.1, 0.05, 0.09), '#e0302a', m='fairy', seg=6, rings=4)
    # goldene Girlanden unter den Traufen
    for x0, x1, y, z in ((-12, -4.6, -4.5, 3.9), (-4.6, 5.0, -2.5, 3.4), (5.0, 11.6, -3.7, 3.55)):
        n = max(3, int((x1 - x0) / 1.5))
        pts = []
        for k in range(n * 4 + 1):
            t = k / 4
            pts.append((x0 + (x1 - x0) * k / (n * 4), y, z - 0.34 * math.sin((t % 1) * math.pi)))
        b.tube(pts, 0.07, '#d9a12e', m='fairy', seg=5)
    tower(b, -8.3, 0.2, 5.8, 10.6, 1.35, 1.25)
    tower(b, -0.3, 0.8, 5.0, 9.0, 1.05, 1.0)
    tower(b, 7.6, 0.5, 5.0, 8.5, 0.95, 0.92)
    for x, y, z in ((-3.0, -0.8, 6.3), (2.8, -0.8, 6.3)):             # Gauben
        b.ell((x, y - 0.6, z - 0.75), (0.5, 0.35, 0.55), '#b8321f', seg=10, rings=6)
        b.ell((x, y - 0.93, z - 0.75), (0.28, 0.07, 0.3), '#ffcf7a', m='window', seg=10, rings=5)
        b.ell((x, y - 0.6, z - 0.28), (0.62, 0.5, 0.24), SNOWB, seg=10, rings=5)
    b.box((10.2, 1.0, 6.8), (0.9, 0.9, 2.2), '#8c3a2c', noise=0.05)
    b.box((10.2, 1.0, 7.95), (1.15, 1.15, 0.22), SNOWB, ch=0.06)
    empty('sh_smoke', (10.2, 1.0, 8.2), h)
    empty('sh_slide', (11.7, -2.0, 1.2), h)
    b.obj('np_santahouse_m', parent=h)


def slidehouse():
    """Kasten am Ende der Rutsche: oranges Paket mit goldgesäumtem Band, Schneehaube und Stufen; Ursprung und Rutschenende wie zuvor."""
    s = root('np_slidehouse'); b = B(); OR, RIB = '#e87a1e', '#c4262e'; rng = random.Random(12)
    st = [(math.cos(math.radians(90 + i * 36)) * (1 if i % 2 == 0 else 0.45), math.sin(math.radians(90 + i * 36)) * (1 if i % 2 == 0 else 0.45)) for i in range(10)]
    sbox(b, (0, 0, 0.78), (3.8, 2.8, 1.56), OR, ch=0.1, puff=0.04)
    for w, col, e in ((0.52, '#e9c46a', 0.0), (0.42, RIB, 0.02)):
        sbox(b, (0, 0, 0.72), (3.9 + e, 2.9 + e, w * 0.75), col, ch=0.05); sbox(b, (-0.62, 0, 0.78), (w, 2.9 + e, 1.58), col, ch=0.05)
    for fc, half, y in ((0, 1.9, 1.43), (180, 1.9, 1.43), (90, 1.4, 1.93), (270, 1.4, 1.93)):
        for r, z in enumerate((0.28, 1.2)):
            for k in range(7):
                x = -half + 0.3 + (k + 0.5 * r) * 0.6
                if x < half - 0.15 and not (fc % 180 == 0 and abs(x + (0.62 if fc == 0 else -0.62)) < 0.4): b.prism([(p * 0.12, q * 0.12) for p, q in st], 0, 0.03, '#ffd25a' if (k + r) % 2 else '#fff3dc', M=R(fc, 'Z') @ T(x, -y, z) @ R(rng.uniform(-20, 20), 'Y') @ XZ)
    vs, fs = [], []   # weiche Schneehaube
    for i in range(25):
        for j in range(19):
            u, v = -1 + i / 12, -1 + j / 9; e = max(0, 1 - abs(u) ** 8) ** 0.5 * max(0, 1 - abs(v) ** 8) ** 0.5; x, y = u * 2.06, v * 1.56
            vs.append((x * (1 + 0.03 * math.sin(y * 5)), y * (1 + 0.04 * math.sin(x * 4.4)), 1.5 + e * (0.27 + 0.05 * math.sin(x * 2.3 + y * 1.7)) - 0.1 * (max(abs(u), abs(v)) > 0.99)))
    for i in range(24):
        for j in range(18): a = i * 19 + j; fs.append((a, a + 19, a + 20, a + 1))
    b.add(vs, fs, SNOWB, smooth=True)
    for k in range(3):
        y = -1.55 - 0.42 * (2.5 - k); h = 0.42 * (k + 1)
        sbox(b, (1.1, y, h / 2), (1.16, 0.44, h), '#f0a032', ch=0.05); sbox(b, (1.1, y, h + 0.03), (1.12, 0.4, 0.1), SNOWB, ch=0.045)
        for s_ in (-1, 1): b.cyl((1.1 + s_ * 0.62, y, h + 0.35), 0.03, 0.74, '#f6f2ea' if k % 2 else '#c4262e', seg=8)
    for s_ in (-1, 1): b.tube([(1.1 + s_ * 0.62, -1.55 - 0.42 * 2.7, 0.42 + 0.68), (1.1 + s_ * 0.62, -1.55 - 0.42 * 0.3, 1.26 + 0.74)], 0.035, GOLD, seg=7)
    fir_garland(b, [(-1.95 + i * 0.24, -1.56, 1.42 - 0.12 * abs(math.sin(i * math.pi / 5))) for i in range(11)], 0.075, 0.26, 7)
    empty('slide_end', (-0.5, 0.1, 1.95), s)
    b.obj('np_slidehouse_m', parent=s)


def biggift():
    """Riesengeschenk: gelbes Papier mit orangen Sternen, rotes Band mit Goldkante, runder Deckel, große Schleife, Schneehaube."""
    g = root('np_biggift'); b = B(); YEL, ORG, RIB = '#f4b51c', '#e8861c', '#cf2f22'; rng = random.Random(9)
    st = [(math.cos(math.radians(90 + i * 36)) * (1 if i % 2 == 0 else 0.45), math.sin(math.radians(90 + i * 36)) * (1 if i % 2 == 0 else 0.45)) for i in range(10)]
    sbox(b, (0, 0, 1.12), (3.5, 3.0, 2.24), YEL, ch=0.12, puff=0.05)
    for fc, half, y in ((0, 1.75, 1.53), (180, 1.75, 1.53), (90, 1.5, 1.78), (270, 1.5, 1.78)):   # Papiermuster auf allen vier Seiten
        for r in range(4):
            for k in range(7):
                x = -half + 0.32 + (k + 0.5 * (r % 2)) * 0.56; z = 0.3 + r * 0.54
                if x > half - 0.2 or abs(x) < 0.42 or abs(z - 1.12) < 0.3: continue
                s = 0.13 if (k + r) % 2 else 0.085; b.prism([(p * s, q * s) for p, q in st], 0, 0.03, ORG if (k + r) % 2 else '#fff3dc', M=R(fc, 'Z') @ T(x, -y - 0.01, z) @ R(rng.uniform(-20, 20), 'Y') @ XZ)
    for w, col, e in ((0.62, '#e9c46a', 0.0), (0.5, RIB, 0.02)):   # Band mit Goldkante
        sbox(b, (0, 0, 1.13), (w, 3.12 + e, 2.26), col, ch=0.06); sbox(b, (0, 0, 1.12), (3.62 + e, 3.12 + e, w * 0.82), col, ch=0.06)
    sbox(b, (0, 0, 2.42), (3.8, 3.3, 0.4), ORG, ch=0.1); sbox(b, (0, 0, 2.43), (0.62, 3.36, 0.42), '#e9c46a', ch=0.05); sbox(b, (0, 0, 2.43), (0.5, 3.39, 0.43), RIB, ch=0.05)
    vs, fs, NG = [], [], 72                   # Schneekante: hängt rundum in weichen Bögen über den Deckel
    for i in range(NG):
        a = 2 * math.pi * i / NG; c, s = math.cos(a), math.sin(a); x, y = math.copysign(abs(c) ** 0.3, c), math.copysign(abs(s) ** 0.3, s); d = 0.13 + 0.09 * math.sin(a * 6 + 1) + 0.05 * math.sin(a * 13)
        for o, z in ((-1.2, 2.9), (-0.7, 2.93), (-0.25, 2.9), (-0.02, 2.84), (0.1, 2.74), (0.13, 2.62), (0.09, 2.62 - d), (-0.08, 2.6 - d)): vs.append((x * (1.88 + o), y * (1.63 + o), z + 0.05 * math.sin(x * 5 + o * 3) * math.cos(y * 4)))
    for i in range(NG):
        for j in range(7): k, n = i * 8 + j, ((i + 1) % NG) * 8 + j; fs.append((k, k + 1, n + 1, n))
    b.add(vs, fs, SNOWB, smooth=True); b.ell((0, 0, 2.86), (0.95, 0.75, 0.14), SNOWB, seg=14, rings=6)
    bow(b, (0, 0, 2.92), 1.15, RIB, 0, 2); bow(b, (0, 0, 2.97), 0.75, '#e9c46a', 45, 1, False)
    for x, y, r in ((-0.55, 0.5, 0.3), (0.75, -0.35, 0.26)): b.ell((x, y, 3.0), (r, r * 0.8, r * 0.3), SNOWB, seg=10, rings=6)
    b.obj('np_biggift_m', parent=g)


dome(); cap(); dish(); santahouse(); slidehouse(); biggift()
report('npdome')
export_q('npdome')
if os.environ.get('PREVIEW'):   # nur Vorschau (nach dem Export)
    spots = {'np_dome': (0, 0), 'np_domecap': (0, 0), 'np_santahouse': (-26, 20), 'np_slidehouse': (-17, -8), 'np_biggift': (16, -13)}
    for n, (x, y) in spots.items():
        bpy.data.objects[n].location = (x, y, 0)
    bpy.data.objects['np_dish'].location = (-3.5, -1, 9.6)
    preview('npdome', cam=(6, -62, 24), target=(-6, 2, 4), views=1, size=1200)
