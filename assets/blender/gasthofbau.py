"""Gemeinsames für den Berggasthof Gipfelgaudi (gasthof.py = außen, gasthofstube.py = innen): Maße, Dachflächen, Grundriss-Wände, Baukasten K und Zierteile.
Lokale Maße in Metern: a = quer (x), b = Tiefe (y, nach hinten positiv), z über dem Plateau; im Spiel x = 24 + a, z = -326,6 - b."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bakekit import *

WOOD, DWOOD, LWOOD, DARK, SNOW, STONE, STONE2, RED, GREEN, GOLD, CREAM, WARM = '#8a5a34', '#573722', '#b98350', '#2a2e3a', '#e8eefb', '#8f8c8a', '#75726f', '#b3262c', '#2f6b3a', '#d9a637', '#f0e2c6', '#ffc060'
PUTZ, PUTZI, ZIRBE, ZIRBE2, ALT, ALT2, SCHI, KACH, KACH2, MESS, OCKER, ROST = '#e9e0cc', '#d3bd94', '#c8935a', '#b57f49', '#5a3a22', '#6e4929', '#6b4c33', '#2f7a5c', '#46a37e', '#c9962f', '#c58a3a', '#a2503a'
RAHMEN, BLAU = '#4a2e1a', '#3a5f8f'
# ---------- Maße ----------
OGZ, OG, FI, ZE, TW = 3.0, 6.0, 10.6, 4.4, .625; TM = (FI - OG) / 9      # Boden oben, Traufe, First, Traufe Querbau, Neigungen
zm = lambda a: FI - abs(a) * TM                       # Dachfläche Haupthaus
zw = lambda b: ZE + (min(b, 8 - b) + 1) * TW          # Dachfläche Querbau, First bei b = 4
zd = lambda a: 6.75 - .6 * abs(a - 14)                # Zwerchhaus
bd = lambda z: (z - ZE) / TW - 1                      # Tiefe, in der das Querbaudach die Höhe z hat
H2, EC, ER = 9.12, (-8.7, .3), 1.6                    # Außenmaß oben; Erkerturm: Mitte, Umkreis
EV = [(EC[0] + ER * math.cos(math.pi / 8 + i * math.pi / 4), EC[1] + ER * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)]
xe = EC[0] + ER * math.cos(math.pi / 8); ye = EC[1] + ER * math.cos(math.pi / 8)      # wo die Wände am Erker enden
q_ = random.Random(11)
FV, FQ, FO = (-5.7, -3.3, 2.3, 4.7, 7.2), (10.9, 13.2, 15.6, 17.6), (-5.6, -3.2, 2.6, 5.0, 7.4)      # Fenstermitten: vorn unten, Querbau unten, vorn oben
RY = lambda a: R(a, 'Y'); RX = lambda a: R(a, 'X'); RZ = lambda a: R(a, 'Z')
SCHRIFT = os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'fonts', 'Inter.woff2')

def wandrahmen(a, b):
    """Rahmen einer Wand von a nach b: u entlang der Wand, y nach innen (Außenseite rechts der Laufrichtung)"""
    d = Vector((b[0] - a[0], b[1] - a[1])); return T(a[0], a[1]) @ Matrix.Rotation(math.atan2(d.y, d.x), 4, 'Z'), d.length

def zerteilt(P, schnitte):
    """Vieleck (x, y) an Geraden (Punkt, Normale) zerteilen: Punkte und Flächen"""
    bm = bmesh.new(); bm.faces.new([bm.verts.new((*p, 0)) for p in ccw(P)])
    for p, n in schnitte: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(*p, 0), plane_no=(*n, 0), dist=1e-5)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.connect_verts_concave(bm, faces=bm.faces); bm.verts.index_update()
    vs, fs = [(v.co.x, v.co.y) for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    return vs, [f if area2([vs[i] for i in f]) > 0 else f[::-1] for f in fs]

def raster(P, w):
    xs, ys = [p[0] for p in P], [p[1] for p in P]
    return [((min(xs) + i * w, 0), (1, 0)) for i in range(1, int((max(xs) - min(xs)) / w) + 1)] + [((0, min(ys) + i * w), (0, 1)) for i in range(1, int((max(ys) - min(ys)) / w) + 1)]

class K(B):
    """Baukasten: Quader mit gefasten Kanten, Stangen, Balken. e > 0 = leuchtet (Material 'glow'). fein = größte Kantenlänge (für gebackenes Licht)."""
    fein = 0

    def __init__(s): super().__init__(.1); s.stuecke, s.lampen = [], []

    def add(s, verts, faces, col, m='paint', smooth=False, M=None, noise=None, faser=0):
        s.stuecke.append((len(s.v), len(s.f), faser)); return super().add(verts, faces, col, m, smooth, M, noise)

    def licht(s, p, kraft, farbe=(1, .66, .36)): s.lampen.append((Vector(p), kraft, farbe))

    def flach(s, vs, fs, col, e=0, L=None, faser=0): return s.add(vs, fs, col, 'glow' if e else 'paint', M=L, noise=0 if e else None, faser=faser)

    def box(s, x0, x1, y0, y1, z0, z1, col, e=0, L=None, ch=None):
        lo, d = [x0, y0, z0], [x1 - x0, y1 - y0, z1 - z0]; mi, ma = min(d), max(d)
        if ma < 1e-4 or mi < 1e-5: return s
        ax = d.index(ma); u, v = (ax + 1) % 3, (ax + 2) % 3; n = max(1, math.ceil(ma / s.fein - .3)) if s.fein else 1
        if ch is None: ch = 0 if e or mi < .035 or ma < .12 else min(.016, mi * .16)
        breit = sorted(d)[1]; m = 'glow' if e else 'paint'; nz = 0 if e else None
        if ch <= 0 or (s.fein and breit > s.fein * 1.5):                     # glatter Quader, je Seite ein Raster
            seg = [max(1, math.ceil(q / s.fein - .3)) if s.fein else 1 for q in d]; vs, fs = [], []
            for a in range(3):
                p, q = (a + 1) % 3, (a + 2) % 3
                for sg in (0, 1):
                    o = len(vs)
                    for j in range(seg[q] + 1):
                        for i in range(seg[p] + 1):
                            c = [0, 0, 0]; c[a] = lo[a] + d[a] * sg; c[p] = lo[p] + d[p] * i / seg[p]; c[q] = lo[q] + d[q] * j / seg[q]; vs.append(c)
                    w = seg[p] + 1; F = [(o + j * w + i, o + j * w + i + 1, o + (j + 1) * w + i + 1, o + (j + 1) * w + i) for j in range(seg[q]) for i in range(seg[p])]; fs += F if sg else [f[::-1] for f in F]
            return s.add(vs, fs, col, m, M=L, noise=nz, faser=ax + 1)
        ring = lambda t, i: [(t, i, 0 + ch), (t, i, d[v] - ch), (t, i + ch, d[v]), (t, d[u] - i - ch, d[v]), (t, d[u] - i, d[v] - ch), (t, d[u] - i, ch), (t, d[u] - i - ch, 0), (t, i + ch, 0)]
        def innen(t): q = ring(t, ch); return [(t, min(max(y, ch), d[u] - ch), min(max(z, ch), d[v] - ch)) for t, y, z in q]
        rows = [innen(0)] + [ring(ch + (ma - 2 * ch) * i / n, 0) for i in range(n + 1)] + [innen(ma)]; vs = []
        for r in rows:
            for t, y, z in r: c = [0, 0, 0]; c[ax], c[u], c[v] = lo[ax] + t, lo[u] + y, lo[v] + z; vs.append(c)
        k = len(rows); fs = [(i * 8 + (j + 1) % 8, i * 8 + j, (i + 1) * 8 + j, (i + 1) * 8 + (j + 1) % 8) for i in range(k - 1) for j in range(8)]

        fs += [list(range(8)), [(k - 1) * 8 + j for j in range(7, -1, -1)]]
        return s.add(vs, fs, col, m, M=L, noise=nz, faser=ax + 1)

    def rod(s, a, b, r, col, n=8, r2=None, e=0, deckel=True):
        a, b = Vector(a), Vector(b); d = b - a; q = d.to_track_quat('Z', 'Y'); r2 = r if r2 is None else r2; m = 'glow' if e else 'paint'; nz = 0 if e else None
        k = max(1, math.ceil(d.length / s.fein - .3)) if s.fein else 1; fa = 1 + max(range(3), key=lambda i: abs(d[i])) if d.length > 3 * r else 0
        vs = [a + d * j / k + q @ Vector((math.cos((i + .5) / n * math.tau), math.sin((i + .5) / n * math.tau), 0)) * (r + (r2 - r) * j / k) for j in range(k + 1) for i in range(n)]
        s.add(vs, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(k) for i in range(n)], col, m, n > 5, noise=nz, faser=fa)
        if deckel: s.add(vs[:n], [list(range(n))[::-1]], col, m, noise=nz); r2 > .012 and s.add(vs[-n:], [list(range(n))], col, m, noise=nz)
        return s

    def prism(s, pts, y0, y1, col, e=0, L=None):
        """Vieleck in x/z, gezogen entlang y"""
        P = ccw(pts); n = len(P); vs = [(x, y, z) for y in (y0, y1) for x, z in P]
        return s.flach(vs, [list(range(n)), list(range(n, 2 * n))[::-1]] + [[(i + 1) % n, i, n + i, n + (i + 1) % n] for i in range(n)], col, e, L)

    def ball(s, c, r, col, e=0, n=8): return s.ell(c, (r, r, r), col, 'glow' if e else 'paint', n, max(4, n - 2), noise=0 if e else None)

    def ring(s, c, R_, r, col, n=24, e=0, k=8, L=None): return s.tube([(c[0] + math.cos(i / n * math.tau) * R_, c[1] + math.sin(i / n * math.tau) * R_, c[2]) for i in range(n)], r, col, 'glow' if e else 'paint', k, True, M=L)

    def platte(s, P, zf, d0, d1, col, w=0, faser=0):
        """Vieleck (a, b) auf der Dachfläche zf(a, b), senkrecht dick von d0 bis d1; w = Rasterweite"""
        P = ccw(P); vs, fs = zerteilt(P, raster(P, w) if w else []); n = len(vs)
        s.add([(a, b, zf(a, b) + d) for d in (d0, d1) for a, b in vs], [f[::-1] for f in fs] + [[n + i for i in f] for f in fs], col, faser=faser)
        n = len(P); return s.add([(a, b, zf(a, b) + d) for d in (d0, d1) for a, b in P], [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)], col)

    def balken(s, a, b, r, col=ALT, n=5, krumm=.05):
        """grob behauener, leicht krummer Balken mit gebrochenen Kanten"""
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); h = d.cross(Vector((0, 0, 1))); h = h.normalized() if h.length > .1 else Vector((1, 0, 0)); u = h.cross(d); ph = q_.random() * 6
        P = [a.lerp(b, i / n) + (h * math.sin(ph + i * 1.7) + u * math.cos(ph + i * 2.3) * .6) * krumm * (0 < i < n) for i in range(n + 1)]; W = [r * q_.uniform(.9, 1.08) for _ in P]
        vs = [p + h * math.cos(t) * w * 1.25 + u * math.sin(t) * w * 1.25 for p, w in zip(P, W) for t in [math.pi / 4 + j * math.pi / 2 + o for j in range(4) for o in (-.22, .22)]]
        return s.add(vs, [list(range(8)), list(range(n * 8, n * 8 + 8))[::-1]] + [[i * 8 + (j + 1) % 8, i * 8 + j, (i + 1) * 8 + j, (i + 1) * 8 + (j + 1) % 8] for i in range(n) for j in range(8)], col, faser=1 + max(range(3), key=lambda i: abs(d[i])))

    def text(s, t, M, size, col, tief=.012, e=0):
        c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = tief / 2; c.resolution_u = 3
        if os.path.exists(SCHRIFT): c.font = bpy.data.fonts.load(SCHRIFT, check_existing=True); c.offset = size * .012
        o = bpy.data.objects.new('t', c); me = o.to_mesh(); s.flach([v.co.copy() for v in me.vertices], [list(p.vertices) for p in me.polygons], col, e, M); o.to_mesh_clear(); bpy.data.objects.remove(o); return s

    def fertig(s, name, pivot=(0, 0, 0), winkel=35):
        o = s.obj(name, pivot); winkel and shade_angle(o, winkel); return o

AUF = R(90, 'X')          # Schrift aufrecht, Blick von -y

# ---------- Wände: dieselben Öffnungen außen und innen ----------
def waende():
    """(a, b, z0, Höhe über u, Öffnungen, Art) – Öffnung = (u0, u1, z0, z1, Fenster?), Art: putz, holz"""
    F = lambda c, o, w=1.05, v0=1.0, v1=2.1: (c - o - w / 2, c - o + w / 2, v0, v1, True)
    f = lambda z: (lambda u: z); D = OGZ + .02
    return [
        ((xe, 0), (9, 0), 0, f(OGZ), [F(c, xe) for c in FV] + [(-.9 - xe, .5 - xe, 0, 2.2, False)], 'putz'),
        ((9, 11), (-9, 11), 0, f(OGZ), [(1.0, 1.9, 1.1, 2.1, True)], 'putz'),
        ((-9, 11), (-9, ye), 0, f(OGZ), [(2.4, 3.3, 1.1, 2.1, True), (6.3, 7.5, 1.3, 2.35, True)], 'putz'),
        ((9, -1), (19, -1), 0, f(OGZ), [F(c, 9, .95) for c in FQ], 'putz'),
        ((19, -1), (19, 9), 0, f(OGZ), [(1.7, 2.7, 1.3, 2.3, True), (6.9, 7.9, 1.3, 2.3, True)], 'putz'),
        ((19, 9), (9, 9), 0, f(OGZ), [(6.2, 7.1, 1.25, 2.1, True), (8.6, 9.4, 1.25, 2.1, True)], 'putz'),
        ((xe, -.12), (H2, -.12), OGZ, f(OG), [F(c, xe, 1.0, 3.85, 5.1) for c in FO] + [(-.85 - xe, .45 - xe, D, 5.15, False)], 'holz'),
        ((H2, 11.12), (-H2, 11.12), OGZ, f(OG), [(3, 4, 3.85, 5, True), (12.6, 13.6, 3.85, 5, True)], 'holz'),
        ((-H2, 11.12), (-H2, ye), OGZ, f(OG), [(1.6, 2.5, 3.85, 5, True), (5.2, 6.4, D, 5.15, False)], 'holz'),
        ((12, -1.1), (16, -1.1), OGZ, lambda u: zd(12 + u), [(.35, 1.2, 3.75, 4.95, True), (1.5, 2.5, 3.5, 5.1, True), (2.8, 3.65, 3.75, 4.95, True)], 'holz'),
        ((19.1, -1.1), (19.1, 9.1), OGZ, lambda u: zw(u - 1.1), [(1.9, 2.9, 3.75, 4.85, True), (4.4, 5.6, D, 5.1, False), (7.2, 8.2, 3.75, 4.85, True)], 'holz'),
        ((9, -1.1), (12, -1.1), OGZ, f(ZE + .02), [], 'holz'), ((16, -1.1), (19.1, -1.1), OGZ, f(ZE + .02), [], 'holz'), ((19.1, 9.1), (9, 9.1), OGZ, f(ZE + .02), [], 'holz')]

def felder(ln, zf, z0, ops, stufen):
    """Wandfläche ohne Öffnungen in Felder (u0, u1, v0, v1) mit waagerechten Fugen auf den Höhen stufen"""
    out = []; hoch = max(zf(ln * i / 20) for i in range(21)); zs = [z for z in [z0, *stufen, hoch] if z0 <= z <= hoch]
    for v0, v1 in zip(zs, zs[1:]):
        if v1 - v0 < .02: continue
        zz = sorted({v0, v1, *(q for o in ops for q in o[2:4] if v0 + .02 < q < v1 - .02)})
        for w0, w1 in zip(zz, zz[1:]):
            m = (w0 + w1) / 2; us = [i * ln / 200 for i in range(201) if zf(i * ln / 200) > m]
            if not us: continue
            u, ende = us[0], us[-1]
            for o in sorted(o for o in ops if o[2] < m < o[3]):
                if o[0] - u > .02: out.append((u, o[0], w0, w1))
                u = max(u, o[1])
            if ende - u > .02: out.append((u, ende, w0, w1))
    return out

# ---------- Zierteile ----------
def schnitz(k, a0, a1, y, z, h=.95, L=None):
    """geschnitzte Brüstung in x-Richtung: ausgesägte Bretter mit Herz, Handlauf mit Schnee"""
    L = L or Matrix.Identity(4); n = max(1, round((a1 - a0) / .27)); w = (a1 - a0) / n
    for i in range(n):
        c = a0 + w * (i + .5); e = w * .46; P = [(e, 0), (e, .2), (e * .6, .25), (e * .45, .31), (e * .6, .37), (e, .42), (e, h * .62), (e * .6, h * .68), (e * .5, h * .74), (e * .6, h * .79), (e, h * .84), (e, h)]; P = P + [(-p, q) for p, q in P[::-1]]
        k.prism([(c + p, z + q) for p, q in P], y - .02, y + .02, LWOOD if i % 2 else WOOD, L=L)
        if i % 2: k.prism([(c, z + .47), (c + .035, z + .51), (c + .05, z + .545), (c + .04, z + .575), (c + .018, z + .578), (c, z + .555), (c - .018, z + .578), (c - .04, z + .575), (c - .05, z + .545), (c - .035, z + .51)], y - .03, y - .019, RED, L=L)
    k.box(a0, a1, y - .06, y + .06, z + h, z + h + .09, DWOOD, L=L); k.box(a0, a1, y - .05, y + .05, z - .06, z + .02, DWOOD, L=L); schneewulst(k, a0 + .02, a1 - .02, y, z + h + .085, .065, .08, L)

def schneewulst(k, a0, a1, y, z, r, h, L=None):
    """Schneehaube auf einer Leiste in x-Richtung, rund und leicht wellig"""
    n = max(2, round((a1 - a0) / .45)); q = [math.pi * i / 6 for i in range(7)]; rows = []
    for i in range(n + 1): x = a0 + (a1 - a0) * i / n; f = .45 if i in (0, n) else q_.uniform(.8, 1.15); rows.append([(x, y + math.cos(t) * r * (1 if f > .5 else .8), z + math.sin(t) * h * f) for t in q])
    m = 7; k.add([p for r_ in rows for p in r_], [(i * m + j + 1, i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1)[::-1] for i in range(n) for j in range(m - 1)] + [list(range(m)), [n * m + j for j in range(m - 1, -1, -1)]], SNOW, smooth=True, M=L, noise=0)

def geweih(k, L, s=1.0):
    P = [(-.13, .16), (.13, .16), (.15, -.02), (.08, -.17), (0, -.24), (-.08, -.17), (-.15, -.02)]; k.prism([(x * s, z * s) for x, z in P], -.04 * s, 0, ALT, L=L)
    for q in (-1, 1):
        P = [L @ (Vector(p) * s) for p in ((q * .04, -.05, .05), (q * .2, -.14, .24), (q * .36, -.18, .48), (q * .34, -.22, .78))]; k.tube(P, [.034 * s, .03 * s, .022 * s, .006 * s], '#d9c7a3', seg=6)
        for i, e in ((1, (q * .1, -.36, .42)), (2, (q * .56, -.3, .62)), (2, (q * .2, -.34, .66))): k.rod(P[i], L @ (Vector(e) * s), .02 * s, '#d9c7a3', 5, .005)

def glocke(k, x, y, z, r=.1, col=MESS):
    k.tube([(x, y, z), (x, y, z + .16)], .01, ALT2, seg=4); k.lathe([(0, 0), (r * .4, 0), (r * .55, -r * .25), (r * .62, -r * .9), (r * .8, -r * 1.3), (r, -r * 1.55), (r * .85, -r * 1.55), (r * .5, -r * .9), (0, -r * .4)][::-1], col, seg=10, M=T(x, y, z)); k.ball((x, y, z - r * 1.5), r * .2, DARK, n=6)

def krug(k, x, y, z, col=CREAM, s=1.0, w=None):
    r = .05 * s; h = .15 * s; k.lathe([(0, 0), (r * 1.05, 0), (r * 1.1, h * .12), (r * .95, h * .5), (r, h), (r * .82, h), (r * .8, h * .6), (0, h * .6)], col, seg=8, M=T(x, y, z)); w = q_.uniform(0, 6) if w is None else w
    c, n = math.cos(w), math.sin(w); k.tube([(x + c * r * f, y + n * r * f, z + h * g) for f, g in ((.95, .82), (1.75, .75), (1.8, .4), (1, .25))], .009 * s, col, seg=4, caps=False)

def kissen(k, L, col=RED, w=.42, dick=.12):
    """prall gestopftes Kissen, kariert, flach liegend"""
    inv = L.inverted(); C1, C2, C3 = C(CREAM), C(col), tuple((p + q) / 2 for p, q in zip(C(CREAM), C(col)))
    def karo(p): q = inv @ p; i, j = int((q.x / w + 1) * 5) % 2, int((q.y / w + 1) * 5) % 2; return C2 if i and j else C3 if i or j else C1
    B.pillow(k, (w, w, dick), karo, L @ T(0, 0, dick * .42), n=10)

def kerze(k, x, y, z, an=0):
    k.cyl((x, y, z + .008), .06, .016, MESS, seg=8); k.cyl((x, y, z + .08), .024, .13, CREAM, seg=7); k.lathe([(0, .145), (.016, .165), (.013, .19), (0, .235)], '#ffe2a0', 'glow', 6, T(x, y, z), noise=0)
    if an: k.licht((x, y, z + .3), an)

def laternchen(k, x, y, z, e=30, decke=2.85):
    k.rod((x, y, z + .4), (x, y, decke), .01, DARK, 4); k.lathe([(.135, .27), (.13, .3), (.05, .38), (.02, .42), (0, .42)], DARK, seg=8, M=T(x, y, z)); k.cyl((x, y, z - .01), .12, .03, DARK, seg=8); k.cyl((x, y, z + .14), .075, .25, '#ffd08a', 'glow', 8, noise=0)
    for i in range(4): c, s = math.cos(i * math.pi / 2 + .4) * .105, math.sin(i * math.pi / 2 + .4) * .105; k.rod((x + c, y + s, z), (x + c, y + s, z + .28), .009, DARK, 4)
    k.licht((x, y, z - .1), e)

def altski(k, L, l=1.9, col=OCKER):
    for q in (-1, 1):
        D = L @ RY(q * 14); y = -.02 - .02 * (q > 0); k.box(-.045, .045, y - .01, y + .008, -l / 2, l / 2, col, L=D, ch=.004); k.box(-.05, .05, y - .04, y, -.12, .1, ALT, L=D)
        P = [(-.045, y, l / 2), (.045, y, l / 2), (.04, y - .03, l / 2 + .1), (-.04, y - .03, l / 2 + .1), (.012, y - .12, l / 2 + .2), (-.012, y - .12, l / 2 + .2)]; k.add(P, [[0, 1, 2, 3], [3, 2, 4, 5], [3, 2, 1, 0], [5, 4, 2, 3]], col, M=D)

def schlitten(k, L, s=1.0):
    for q in (-1, 1): k.tube([L @ Vector((q * .2 * s, y * s, z * s)) for y, z in ((.47, .03), (0, .025), (-.45, .025), (-.62, .09), (-.68, .24))], .022 * s, ALT, seg=6); [k.rod(L @ Vector((q * .2 * s, p * s, .03)), L @ Vector((q * .2 * s, p * s, .24 * s)), .018 * s, ALT, 6) for p in (-.3, .3)]
    for i in range(4): k.box((-.24 + i * .125) * s, (-.14 + i * .125) * s, -.42 * s, .42 * s, .24 * s, .27 * s, ZIRBE, L=L, ch=.006)

def holzstoss(k, a0, a1, b0, b1, z, h):
    """gestapelte Scheite mit hellen Stirnseiten"""
    la = a1 - a0 > b1 - b0; n, m = int(max(a1 - a0, b1 - b0) / .24), int(h / .22)
    for i in range(n):
        for j in range(m):
            t = .12 + i * .24 + (j % 2) * .06; zz = z + .115 + j * .21; r = q_.uniform(.1, .12); v = q_.uniform(-.03, .03)
            p, q = ((a0 + t, b0 + v, zz), (a0 + t, b1 + v, zz)) if la else ((a0 + v, b0 + t, zz), (a1 + v, b0 + t, zz)); k.rod(p, q, r, (ALT2, SCHI, WOOD)[(i + 2 * j) % 3], 7, deckel=False)
            d = (Vector(q) - Vector(p)).normalized(); R_ = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            for w, f in ((p, -1), (q, 1)): k.lathe([(r, 0), (0, 0)] if f > 0 else [(0, 0), (r, 0)], (ZIRBE, LWOOD, '#d8ab74')[(i * 3 + j) % 3], seg=7, M=T(*w) @ R_, smooth=False)

def zapfen(k, a, b, n):
    a, b = Vector(a), Vector(b)
    for i in range(n): p = a.lerp(b, (i + q_.random() * .7) / n); k.rod(p + Vector((0, 0, .03)), p - Vector((0, 0, q_.uniform(.12, .5))), .035, '#bcd6f5', 5, .003, deckel=False)

# ---------- Wege, die das Spiel und das Modell gemeinsam haben ----------
RUTSCHE = [(12.62, -332.2, 3.02), (11.5, -331.6, 2.75), (10.5, -329.2, 2.1), (10.35, -325.6, 1.15), (10.7, -322.0, .42), (11.1, -319.0, .1), (11.2, -316.0, .02)]    # Spiel x, z, Höhe über dem Plateau

def rutschbahn(sub=6): return [Vector(p) for p in curve([(x - 24, -326.6 - z, h) for x, z, h in RUTSCHE], sub)]
