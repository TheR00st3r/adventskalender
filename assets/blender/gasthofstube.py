"""Innenräume des Berggasthofs Gipfelgaudi (public/js/gasthof.js lädt sie erst in der Nähe). Unten: Schankraum mit Stammtisch, Theke und Nischen, Zirbenstube mit Kachelofen und Erker,
Jagerstüberl mit enger Stiege, Kuchl, Rodlerstube mit offenem Kamin. Oben: Flur mit Kammertüren, Matratzenlager unter der Dachschräge. Maße und Zierteile: gasthofbau.py.
Licht: Laternen, Kerzen und Feuer (K.licht) sowie die Verschattung von Ecken sind in die Vertexfarben gerechnet; das Spiel zeichnet die Stube ohne eigene Lichtquellen.
Farbe ist als Wurzel gespeichert (feinere Stufen im Dunkeln), der Shader in gasthof.js quadriert. Alpha = Faserrichtung: 1 ohne, 0,25 / 0,5 / 0,75 = entlang x / y / z (Blender-Achsen).
Knoten: eg_haupt, eg_quer, og (je Material 'stube' und 'glow'), seil (Glockenseil, Ursprung oben).
Aufruf: blender --background --python gasthofstube.py, danach node tools/optimize-models.mjs gasthofstube"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gasthofbau import *
from mathutils.bvhtree import BVHTree

reset(); random.seed(5)
Z1, Z2, DE = .04, .36, 2.85                           # Boden Schankraum, Boden der Stuben, Unterkante Decke
g = K(); g.fein = .45
PLAN = {'EG': [], 'OG': []}                           # Wände und Möbel [a0, a1, b0, b1, Art, Name] für die Kollision im Spiel (PLAN=<Datei> schreibt sie heraus)
def P_(s, a0, a1, b0, b1, art, name=''): PLAN[s].append([min(a0, a1), max(a0, a1), min(b0, b1), max(b0, b1), art, name])


def taefel(k, a, b, z0, z1, seite, sims=True, c1=ZIRBE, c2=ZIRBE2):
    """Täfelung vor einer Wand von a nach b, seite = Normale in den Raum; oben Sims mit Krügen"""
    a, b = Vector((*a, 0)), Vector((*b, 0)); d = b - a; ln = d.length; L = T(a.x, a.y) @ Matrix.Rotation(math.atan2(d.y, d.x), 4, 'Z'); s = seite; n = max(1, round(ln / .24)); y = lambda p, q: (min(p * s, q * s), max(p * s, q * s))
    for i in range(n): k.box(i * ln / n + .006, (i + 1) * ln / n - .006, *y(0, .03 + .006 * (i % 2)), z0, z1, c1 if i % 3 else c2, L=L)
    k.box(0, ln, *y(0, .055), z0, z0 + .14, ALT2, L=L)
    if sims:
        k.box(0, ln, *y(0, .15), z1, z1 + .04, ALT2, L=L)
        for i in range(int(ln / .42)): p = L @ Vector((.25 + i * .42 + q_.uniform(-.06, .06), s * .08, z1 + .04)); krug(k, p.x, p.y, p.z, [CREAM, '#5b7fa8', '#8a8f98', ROST, KACH][q_.randrange(5)], q_.uniform(.85, 1.25))


def bank(k, a0, a1, b0, b1, z, lehne=None, kis=RED):
    """Bank mit Kissen; lehne: 'a0','a1','b0','b1' = Seite der Rückenlehne"""
    k.box(a0, a1, b0, b1, z + .38, z + .44, ZIRBE2); k.box(a0 + .03, a1 - .03, b0 + .03, b1 - .03, z, z + .38, ALT2)
    if lehne: p = {'a0': (a0, a0 + .05, b0, b1), 'a1': (a1 - .05, a1, b0, b1), 'b0': (a0, a1, b0, b0 + .05), 'b1': (a0, a1, b1 - .05, b1)}[lehne]; k.box(*p, z + .44, z + .98, ZIRBE)
    la = a1 - a0 > b1 - b0; n = max(1, int((max(a1 - a0, b1 - b0)) / .62))
    for i in range(n):
        t = (i + .5) / n; x, y = (a0 + (a1 - a0) * t, (b0 + b1) / 2) if la else ((a0 + a1) / 2, b0 + (b1 - b0) * t)
        kissen(k, T(x, y, z + .44) @ RZ(q_.uniform(-7, 7)), kis if i % 2 else '#3a5f8f', .36)


def tafel_(k, x, y, w, t, z, rz=0):
    """grober Tisch mit Kerze, Krügen, Tischläufer"""
    L = T(x, y, z) @ RZ(rz); k.box(-w / 2, w / 2, -t / 2, t / 2, .7, .77, LWOOD, L=L); k.box(-w / 2 - .001, w / 2 + .001, -t * .17, t * .17, .771, .776, RED, L=L)
    for i in range(int(w / .16)): k.box(-w / 2 + .04 + i * .16, -w / 2 + .11 + i * .16, -t * .172, t * .172, .7765, .7785, CREAM, L=L)
    for q in (-1, 1): k.add([L @ Vector((q * (w / 2 - .3) + d * .05, e * (t / 2 - .08) * (1 if z_ == 0 else .45), z_)) for z_ in (0, .7) for d, e in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], ALT2)
    p = L @ Vector((0, 0, .78)); kerze(k, p.x, p.y, p.z, 7); [krug(k, *(L @ Vector((u * w, v * t, .77))), c) for u, v, c in ((-.3, .28, CREAM), (.24, -.3, '#5b7fa8'), (.36, .26, CREAM))]


def butzen(k, a, b, z0, z1, seite):
    """runde Butzenscheiben innen vor einem Fenster"""
    a, b = Vector((*a, 0)), Vector((*b, 0)); d = b - a; ln = d.length; L = T(a.x, a.y) @ Matrix.Rotation(math.atan2(d.y, d.x), 4, 'Z'); n, m = round(ln / .19), round((z1 - z0) / .19)
    for i in range(n):
        for j in range(m):
            x, z = (i + .5) * ln / n, z0 + (j + .5) * (z1 - z0) / m; vs = [L @ Vector((x + math.cos(t * .785) * .082, seite * .05, z + math.sin(t * .785) * .082)) for t in range(8)]; k.flach(vs, [list(range(8)), list(range(8))[::-1]], ('#6e4e1e', '#3c5230', '#5f3d1a')[(i * 2 + j) % 3], 1)
    [k.box(i * ln / n - .008, i * ln / n + .008, *sorted((seite * .04, seite * .06)), z0, z1, DARK, L=L) for i in range(n + 1)]; [k.box(0, ln, *sorted((seite * .04, seite * .06)), z0 + j * (z1 - z0) / m - .008, z0 + j * (z1 - z0) / m + .008, DARK, L=L) for j in range(m + 1)]

# ================= Außenwände von innen =================
def innenwand(L, ln, zf, z0, ops, t, col, schritt, nur=lambda u, v: True):
    gu = sorted({ln * i / round(ln / .4 + .5) for i in range(round(ln / .4 + .5) + 1)} | {q for o in ops for q in o[:2]}); gv = [q for o in ops for q in o[2:4]] if schritt > .4 else []      # gemeinsames Raster, sonst reißt das gebackene Licht an den Fugen
    for u0, u1, v0, v1 in felder(ln, zf, z0, ops, sorted({*(z for z in (z0 + schritt * i for i in range(1, 16)) if all(abs(z - q) > .05 for q in gv)), *gv})):
        us = [u0] + [q for q in gu if u0 + .03 < q < u1 - .03] + [u1]; n = len(us) - 1; m = 1
        fs = [(j * (n + 1) + i + 1, j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1) for j in range(m) for i in range(n) if nur((us[i] + us[i + 1]) / 2, (v0 + v1) / 2)]
        if fs: g.add([(u, t, v0 + (v1 - v0) * j / m) for j in range(m + 1) for u in us], fs, col if schritt > .4 else (ZIRBE2, '#a87545', '#b98350')[q_.randrange(3)], M=L, noise=None if schritt < .4 else 0, faser=1 if schritt < .4 else 0)
    if zf(0) != zf(ln / 2):                                                    # schräger Abschluss unter dem Dach
        n = round(ln / .4); g.add([(ln * i / n, t + .012, zf(ln * i / n) - d) for d in (.4, 0) for i in range(n + 1)], [(i + 1, i, n + 1 + i, n + 2 + i) for i in range(n)], ALT2, M=L, faser=1)
    for u0, u1, v0, v1, gl in ops:
        if not nur((u0 + u1) / 2, (v0 + v1) / 2): continue
        for a, b, c, d in ((u0 - .03, u0 + .07, v0, v1), (u1 - .07, u1 + .03, v0, v1), (u0 - .06, u1 + .06, v1 - .07, v1 + .06)) + (((u0 - .06, u1 + .06, v0 - .04, v0 + .05),) if gl else ()): g.box(a, b, t * .72, t + (.043 if d - c > .3 else .05 if c > v0 else .1), c, d, RAHMEN, L=L)
for (a, b, z0, zf, ops, art) in waende():
    L, ln = wandrahmen(a, b); nur = lambda u, v: True
    if a == (xe, -.12): nur = lambda u, v: -1.35 < xe + u < .95                                     # oben nur, wo man hinkommt: Gang zum Balkon, Stiegenkopf, Flurenden
    elif a == (H2, 11.12): nur = lambda u, v: H2 - u < -3
    elif a == (-H2, 11.12): nur = lambda u, v: 11.12 - u > 4.3
    if a[0] == 12 or zf(0) != zf(ln / 2): z = zf
    else: z = zf if zf(0) != ZE + .02 else (lambda u: zw(-.8) + .02)
    innenwand(L, ln, z, z0 and z0 - .06, ops, .3 if art == 'holz' else .35 if a[0] >= 9 and a[1] < 9.5 else .4, PUTZI, .3 if art == 'holz' else .42, nur)
for i in range(8):                                                             # Erker unten, Zirbenholz
    p, q = EV[(i + 1) % 8], EV[i]; m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); L, ln = wandrahmen(q, p)
    if not (m[0] > -8.9 and m[1] > .1): innenwand(L, ln, lambda u: DE, 0, [(.22, ln - .22, 1.25, 2.35, True)] if m[0] < -8.9 or m[1] < 0 else [], .16, ZIRBE, .3)


for a0, a1, b0, b1 in ((-9.02, -8.58, 1.6, 1.8), (-7.42, -7.2, -.32, .42)): g.box(a0, a1, b0, b1, 0, DE, ZIRBE2)      # Leibung zwischen Stube und Erker
g.box(8.5, 9.4, .1, 4.57, -.04, Z1 - .02, ALT2); g.box(8.5, 9.4, 5.93, 10.8, -.04, Z1 - .02, ALT2)      # Boden im Spalt zwischen Täfelung und Wand


# ================= Matratzenlager: Verkleidung unter dem Dach =================
def halb(b): return min(2, max(0, (6.75 - zw(b)) / .6)) if b < 4 else 0        # halbe Breite der Gaubenöffnung in der Tiefe b
def leiste(p, q, r, s, col):
    """schräges Deckenbrett aus vier Ecken, Sicht von unten, längs geteilt"""
    p, q, r, s = map(Vector, (p, q, r, s)); n = max(1, round((q - p).length / .45)); vs = [x for i in range(n + 1) for x in (p.lerp(q, i / n), s.lerp(r, i / n))]
    fs = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]; k_ = (vs[1] - vs[0]).cross(vs[2] - vs[0]); g.add(vs, fs if k_.z < 0 else [f[::-1] for f in fs], col, faser=1 if abs((q - p).x) > abs((q - p).y) else 2)
B_ = [-.8 + i * .3 for i in range(16)] + [4.0 + i * .3 for i in range(17)]
for b0, b1 in zip(B_, B_[1:]):
    h0, h1 = halb(b0), halb(b1); c = (ALT2, '#7d5433', '#74492c')[q_.randrange(3)]; z0, z1 = zw(b0) - .03, zw(b1) - .03; e = .006
    for a0, a1 in (((9.1, 9.1), (14 - h0, 14 - h1)), ((14 + h0, 14 + h1), (18.95, 18.95))) if h0 > 0 else (((9.1, 9.1), (18.95, 18.95)),): leiste((a0[0], b0 - .002, z0 + .02), (a1[0], b0 - .002, z0 + .02), (a1[1], b1 + .002, z1 + .02), (a0[1], b1 + .002, z1 + .02), DWOOD)      # geschlossene Lage hinter den Fugen
    if h0 > 0: leiste((9.2, b0 + e, z0), (14 - h0, b0 + e, z0), (14 - h1, b1 - e, z1), (9.2, b1 - e, z1), c); leiste((14 + h0, b0 + e, z0), (18.8, b0 + e, z0), (18.8, b1 - e, z1), (14 + h1, b1 - e, z1), c)
    else: leiste((9.2, b0 + e, z0), (18.8, b0 + e, z0), (18.8, b1 - e, z1), (9.2, b1 - e, z1), c)
for i in range(14):                                                            # Gaube
    a0, a1 = 12 + i * 4 / 14, 12 + (i + 1) * 4 / 14; leiste((a0 - .002, -.9, zd(a0) - .01), (a0 - .002, bd(zd(a0)) + .04, zd(a0) - .01), (a1 + .002, bd(zd(a1)) + .04, zd(a1) - .01), (a1 + .002, -.9, zd(a1) - .01), DWOOD); leiste((a0 + .006, -.8, zd(a0) - .03), (a0 + .006, bd(zd(a0)), zd(a0) - .03), (a1 - .006, bd(zd(a1)), zd(a1) - .03), (a1 - .006, -.8, zd(a1) - .03), (ALT2, '#7d5433', '#74492c')[i % 3])
for s in (-1, 1): P = [(14 + s * 1.99, -.8, zw(-.8)), (14 + s * 1.99, -.8, zd(12)), (14 + s * 1.99, bd(zd(12)), zd(12))]; g.add(P, [(2, 1, 0) if s < 0 else (0, 1, 2)], ZIRBE2, faser=2)
L, ln = wandrahmen((9.2, 8.8), (9.2, -.8)); innenwand(L, ln, lambda u: zw(8.8 - u), OGZ - .06, [(2.9, 4.1, OGZ + .02, 5.15, False)], 0, ZIRBE2, .3)
g.box(8.8, 9.19, 4.55, 4.72, OGZ, 5.4, ZIRBE2); g.box(8.8, 9.19, 5.9, 6.17, OGZ, 5.4, ZIRBE2); g.box(8.8, 9.19, 4.7, 5.92, 5.13, 5.4, ZIRBE2)
for a in (11.3, 16.5):                                                         # Kamine laufen durch das Lager
    for i in range(9):
        for j in range(3): vs, fs = round_box((.96, .31, .27), .045, 1, 1, 0, .015); g.add(vs, fs, (STONE, STONE2, '#a19d98')[(i + j) % 3], smooth=True, M=T(a, 7.98 + j * .32, OGZ + .14 + i * .27))


# ================= Einrichtung =================
def dielen(a0, a1, b0, b1, z, quer=False, col='#8a5a34', col2='#7a4c2b'):
    n = round(((a1 - a0) if quer else (b1 - b0)) / .26)
    for i in range(n): u0, u1 = i / n, (i + 1) / n; c = (col, col2, '#94623a')[q_.randrange(3)]; g.box(a0 + (a1 - a0) * u0 + .005, a0 + (a1 - a0) * u1 - .005, b0, b1, z - .04, z, c) if quer else g.box(a0, a1, b0 + (b1 - b0) * u0 + .005, b0 + (b1 - b0) * u1 - .005, z - .04, z, c)
    g.box(a0, a1, b0, b1, z - .07, z - .035, DARK)
# Böden, Decken
dielen(-2.2, 8.6, .4, 10.6, Z1); dielen(-8.6, -2.35, 6.7, 10.6, Z1, True); dielen(9.35, 14.2, 4.3, 8.65, Z1); dielen(8.6, 9.35, 4.55, 5.95, Z1)
g.box(-8.6, -2.35, .4, 6.55, 0, Z2 - .05, ALT); dielen(-8.6, -2.35, .4, 6.55, Z2, True, ZIRBE, ZIRBE2); er = [(EC[0] + (a - EC[0]) * .93, EC[1] + (b - EC[1]) * .93) for a, b in EV]; g.platte(er, lambda a, b: 0, .28, Z2 - .012, ZIRBE2, .45, 1); g.platte(er, lambda a, b: 0, DE + .012, DE + .1, ALT2, .45, 1)      # Erker: Boden und Decke etwas hinter denen der Stube, sonst flimmert die Überlappung
g.box(14.2, 18.65, -.65, 8.65, 0, Z2 - .05, ALT); g.box(9.35, 14.2, -.65, 4.15, 0, Z2 - .05, ALT); dielen(14.2, 18.65, -.65, 8.65, Z2, True, '#94623a', '#84552f'); dielen(9.35, 14.2, -.65, 4.15, Z2, False, '#94623a', '#84552f'); g.box(4.7, 8.6, .4, 4.15, .04, .17, ALT); dielen(4.7, 8.6, .4, 4.15, .22, False, '#94623a')
WR = {-8.82: -8.95, 18.8: 18.95, .18: .05, -.8: -.95, 8.8: 8.95, 10.82: 10.95}      # Unterboden bis in die Außenwände hinein, sonst sieht man am Dielenrand ins Freie; zwei Lagen, weil das Spiel oben das Erdgeschoss samt unterer Lage ausblendet
for a0, a1, b0, b1 in ((-8.82, 8.7, .18, 9.5), (-8.82, -7.3, 9.5, 10.82), (-3.3, 8.7, 9.5, 10.82), (8.7, 18.8, .1, 8.8), (9.15, 18.8, -.8, .1)): [g.box(*(WR.get(q, q) for q in (a0, a1, b0, b1)), z0, z1, ALT2) for z0, z1 in ((DE, OGZ - .07), (OGZ - .069, OGZ - .05))]; n = round((b1 - b0) / .3); [g.box(a0, a1, b0 + (b1 - b0) * i / n + .004, b0 + (b1 - b0) * (i + 1) / n - .004, OGZ - .05, OGZ, ('#8a5a34', '#7a4c2b')[i % 2]) for i in range(n)]; [g.box(a0, a1, b0 + (b1 - b0) * i / n - .01, b0 + (b1 - b0) * i / n + .01, DE - .012, DE, ALT) for i in range(1, n)]
for b in (1.5, 2.8, 4.1, 5.4, 7.6, 8.9): g.balken((-2.2, b, DE - .1), (8.7, b, DE - .1), .1, ALT, 7, .035)
g.balken((-2.3, 6.4, DE - .28), (8.7, 6.4, DE - .28), .15, ALT, 8, .05)
for b in (1.5, 3.0, 4.5, 6.0, 7.6, 8.9): g.balken((-8.7, b, DE - .08), (-2.3, b, DE - .08), .085, ALT, 5, .03)
for a in (10.4, 11.7, 13.0, 14.3, 15.6, 16.9, 18.1): g.balken((a, -.8, DE - .09), (a, 8.8, DE - .09), .09, ALT, 7, .035)
for a, b in ((1.1, 6.4), (4.75, 6.4), (4.75, .55), (4.75, 4.15)): g.balken((a, b, Z1), (a, b, DE - .2), .12, ALT, 5, .05); P_('EG', a - .13, a + .13, b - .13, b + .13, 'holz')
for a, s in ((1.1, 1), (1.1, -1), (4.75, 1), (4.75, -1)): g.balken((a, 6.4, 1.85), (a + s * .6, 6.4, DE - .42), .065, ALT, 2, .01)
# Trennwände
g.box(13.0, 14.2, 4.1, 4.32, 0, Z2 - .003, ALT2); g.box(13.0, 13.85, 4.3, 4.65, 0, .2, LWOOD); g.box(-2.37, -2.18, 7.3, 8.6, 0, Z1 + .005, ALT2); g.box(-2.37, -2.18, 2.0, 3.3, 0, Z2 + .003, ALT2)
for a0, a1, b0, b1 in ((9.15, 9.4, -.65, .1), (8.6, 9.4, .1, 4.55), (8.6, 9.4, 5.95, 8.65), (8.6, 8.97, 8.65, 10.7)): g.box(a0, a1, b0, b1, 0, DE, PUTZI)      # vor b = .1 ist a = 9 schon die Außenwand: dahinter bleiben, sonst flimmert es draußen
g.box(9.0, 9.4, 4.55, 5.95, -.05, Z1 - .03, ALT2)
def trenn(a0, a1, b0, b1, z0=0, z1=DE, col=PUTZI): g.box(a0, a1, b0, b1, z0, z1, col); z0 < 1.5 and P_('EG', a0, a1, b0, b1, 'wand')
trenn(-2.35, -2.2, .4, 2.0); trenn(-2.35, -2.2, 3.3, 4.6); trenn(-2.35, -2.2, 2.0, 3.3, 2.42); trenn(-2.35, -2.2, 6.2, 7.3); trenn(-2.35, -2.2, 8.6, 10.6); trenn(-2.35, -2.2, 7.3, 8.6, 2.2); trenn(-8.6, -2.35, 6.55, 6.7); trenn(9.35, 13.0, 4.15, 4.3); trenn(13.0, 14.2, 4.15, 4.3, 2.45); trenn(14.08, 14.2, 6.6, 8.65); trenn(14.08, 14.2, 4.3, 6.6, 2.5)
for a, b, z in ((-2.27, 2.0, Z2), (-2.27, 3.3, Z2), (-2.27, 7.3, Z1), (-2.27, 8.6, Z1), (14.14, 4.25, Z1), (14.14, 6.6, Z1)): g.balken((a, b, 0), (a, b, DE), .1, ALT, 4, .03)
for z, a in ((.18, -1.86),): g.box(-2.2, a, 2.0, 3.3, 0, z, LWOOD); g.box(13.8, 14.2, 4.35, 6.55, 0, .2, LWOOD)

# ================= Zirbenstube (3 Stufen höher als nötig wirkt sie nicht: Boden +0,36)
for a, b, s, z1 in (((-8.6, ye + .1), (-8.6, 6.55), -1, 1.62 + Z2 - .55), ((-8.6, 6.55), (-3.95, 6.55), -1, 2.0), ((-2.35, .4), (-2.35, 2.0), 1, 2.0), ((xe + .15, .4), (-2.35, .4), 1, 1.33 - .02)): taefel(g, a, b, Z2, z1 if z1 > 1.4 else 1.0, s, z1 > 1.6)
butzen(g, (-8.6, 3.55), (-8.6, 4.65), 1.35, 2.3, -1); [butzen(g, (c - .46, .4), (c + .46, .4), 1.06, 2.05, 1) for c in (-5.7, -3.3)]
bank(g, -8.52, -8.08, 3.2, 6.45, Z2, 'a0'); bank(g, -8.05, -5.3, 6.03, 6.47, Z2, 'b1'); tafel_(g, -6.75, 5.05, 1.9, .85, Z2); bank(g, -7.6, -5.9, 3.95, 4.27, Z2); P_('EG', -8.6, -8.08, 3.2, 6.55, 'bank'); P_('EG', -8.1, -5.3, 6.0, 6.55, 'bank'); P_('EG', -7.7, -5.8, 4.62, 5.48, 'tisch'); P_('EG', -7.6, -5.9, 3.95, 4.27, 'bank')
# Erkersitz
for i in (3, 4, 5):
    p, q = Vector((*EV[i], 0)), Vector((*EV[(i + 1) % 8], 0)); L = T(p.x, p.y) @ Matrix.Rotation(math.atan2(q.y - p.y, q.x - p.x), 4, 'Z'); ln = (q - p).length; g.box(.1, ln - .1, .2, .58, Z2, Z2 + .44, ZIRBE2, L=L); kissen(g, L @ T(ln / 2, .39, Z2 + .44), RED if i % 2 else '#3a5f8f', .34)
P_('EG', -10.2, -9.25, -1.2, 1.8, 'bank'); P_('EG', -10.2, -7.9, -1.2, -.62, 'bank'); g.rod((-8.35, .55, Z2), (-8.35, .55, Z2 + .68), .07, ALT2, 8); g.rod((-8.35, .55, Z2 + .68), (-8.35, .55, Z2 + .74), .46, LWOOD, 16); kerze(g, -8.35, .55, Z2 + .74, 12); krug(g, -8.1, .7, Z2 + .74); P_('EG', -8.75, -7.95, .15, .95, 'tisch', 'rund')
# Kachelofen
g.box(-3.95, -2.2, 4.6, 6.2, 0, .86, STONE); g.box(-3.82, -2.2, 4.72, 6.12, .86, 2.25, KACH); g.box(-3.92, -2.18, 4.62, 6.2, 2.25, 2.36, '#1f5a44'); g.box(-3.6, -2.5, 4.9, 5.95, 2.36, DE, PUTZ); P_('EG', -3.95, -2.2, 4.6, 6.2, 'ofen')
for j in range(4):
    for i in range(5): z = .9 + j * .335; g.box(-3.79 + i * .31, -3.52 + i * .31, 4.685, 4.72, z, z + .3, (KACH2, KACH, '#3c9370')[(i + j) % 3]); g.ball((-3.655 + i * .31, 4.68, z + .15), .045, MESS if (i + j) % 2 else KACH, n=6)
    for i in range(4): z = .9 + j * .335; g.box(-3.855, -3.82, 4.76 + i * .34, 5.06 + i * .34, z, z + .3, (KACH2, '#3c9370', KACH)[(i + j) % 3])
    for i in range(4): z = .9 + j * .335; (j > 0 or i not in (1, 2)) and g.box(-2.2, -2.165, 4.76 + i * .34, 5.06 + i * .34, z, z + .3, (KACH2, '#3c9370', KACH)[(i + j) % 3])
g.box(-2.2, -2.15, 5.08, 5.8, .5, 1.12, DARK); g.box(-2.15, -2.14, 5.16, 5.72, .58, 1.04, '#ff7a1a', 2.2); [g.box(-2.14, -2.12, 5.16, 5.72, z, z + .03, DARK) for z in (.7, .82, .94)]; g.licht((-1.7, 5.4, .8), 26, (1, .45, .15))
g.box(-4.4, -2.4, 4.2, 4.6, Z2 + .38, Z2 + .45, ZIRBE); g.box(-4.4, -3.95, 4.6, 6.2, Z2 + .38, Z2 + .45, ZIRBE); [g.box(a - .05, a + .05, b - .05, b + .05, Z2, Z2 + .38, ALT2) for a, b in ((-4.33, 4.27), (-2.5, 4.27), (-4.33, 6.1), (-3.5, 4.27))]; P_('EG', -4.4, -2.35, 4.2, 4.6, 'bank'); P_('EG', -4.4, -3.95, 4.6, 6.2, 'bank'); kissen(g, T(-3.0, 4.4, Z2 + .45), RED, .34); kissen(g, T(-3.7, 4.4, Z2 + .45), '#3a5f8f', .34)
# Herrgottswinkel, Geweih, Glocken
g.box(-8.52, -8.1, 6.02, 6.5, 2.02, 2.06, ALT2); hx, hy = -8.36, 6.36; L = T(hx, hy, 2.32) @ RZ(45); g.box(-.03, .03, -.02, .02, -.24, .28, ALT, L=L); g.box(-.17, .17, -.02, .02, .1, .16, ALT, L=L); [g.rod(L @ Vector((0, -.02, -.1)), L @ Vector((s * .3, -.03, .26 + .05 * i)), .025, '#3a7a4a', 5, .004) for s in (-1, 1) for i in range(2)]; kerze(g, -8.2, 6.25, 2.06, 5); g.ball((-8.42, 6.15, 2.13), .05, RED, 2.5, 6)
geweih(g, T(-4.9, 6.53, 2.28), .75); [glocke(g, -7.6 + i * .32, 3.0, 2.52 - .03 * (i % 2), .07 + .02 * (i % 3), (MESS, '#8f8f98')[i % 2]) for i in range(6)]
laternchen(g, -6.75, 5.05, 2.2, 30); laternchen(g, -5.0, 2.2, 2.43, 26)

# ================= Jagerstüberl mit enger Stiege
n = 14
for i in range(n): z = Z1 + (OGZ - Z1) * (i + 1) / n; a = -3.3 - i * 4.0 / n; g.box(a - 4.0 / n - .03, a, 9.55, 10.55, z - .06, z, LWOOD)
for b in (9.5, 10.55): g.add([(a, b + d, z) for d in (0, .06) for a, z in ((-3.2, 0), (-3.2, .3), (-7.3, OGZ), (-7.3, OGZ - .35))], [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], ALT)
g.balken((-3.25, 9.48, Z1), (-3.25, 9.48, 1.3), .06, ALT, 2, .01); g.balken((-3.25, 9.48, 1.15), (-6.6, 9.48, DE + .55), .045, ALT2, 4, .02); P_('EG', -7.3, -3.3, 9.5, 10.6, 'stiege'); P_('EG', -8.6, -7.35, 9.5, 10.6, 'holz')
g.rod((-6.4, 8.0, Z1), (-6.4, 8.0, Z1 + .78), .36, WOOD, 12); g.rod((-6.4, 8.0, Z1 + .78), (-6.4, 8.0, Z1 + .85), .52, LWOOD, 16); kerze(g, -6.4, 8.0, Z1 + .85, 10); krug(g, -6.15, 8.15, Z1 + .85); P_('EG', -6.95, -5.85, 7.45, 8.55, 'tisch', 'rund'); bank(g, -8.5, -8.05, 6.95, 9.1, Z1, 'a0', GREEN); P_('EG', -8.6, -8.05, 6.95, 9.1, 'bank'); bank(g, -7.2, -4.6, 6.75, 7.15, Z1, 'b0', GREEN); P_('EG', -7.2, -4.6, 6.7, 7.15, 'bank')
geweih(g, T(-5.9, 6.7, 2.05) @ RZ(180), .9); geweih(g, T(-3.6, 6.7, 2.1) @ RZ(180), .65); laternchen(g, -4.6, 8.3, 2.2, 28); altski(g, T(-8.56, 9.15, 1.95) @ RZ(90), 1.3); holzstoss(g, -8.55, -7.4, 9.7, 10.5, Z1, 1.4)

# ================= Schankraum: Theke, Buffet, Stammtisch, Nischen
g.box(1.5, 6.2, 7.6, 8.2, Z1, 1.05, ALT2); g.box(1.4, 6.3, 7.45, 8.28, 1.05, 1.14, LWOOD); g.box(1.5, 2.1, 8.2, 9.3, Z1, 1.05, ALT2); g.box(1.4, 2.2, 8.28, 9.38, 1.05, 1.14, LWOOD); [(g.box(a, a + .8, 7.56, 7.6, .2, .92, ZIRBE2), g.prism([(a + .4 + math.cos(i * 1.047) * .13, .56 + math.sin(i * 1.047) * .2) for i in range(6)], 7.54, 7.56, ROST)) for a in (1.62, 2.55, 3.48, 4.41, 5.3)]; P_('EG', 1.45, 6.25, 7.5, 8.25, 'theke'); P_('EG', 1.45, 2.15, 8.2, 9.35, 'theke')
g.box(.4, 7.0, 10.1, 10.6, Z1, .95, ALT); g.box(.35, 7.05, 10.05, 10.6, .95, 1.02, LWOOD); P_('EG', .35, 7.05, 10.05, 10.6, 'theke')
for z in (1.5, 1.95, 2.4): g.box(.5, 6.9, 10.32, 10.58, z - .04, z, ZIRBE2); [krug(g, .7 + i * .27, 10.44, z, [CREAM, '#5b7fa8', '#8a8f98', ROST, '#7dcf4a', CREAM][(i * 5 + int(z * 7)) % 6], 1.0 + .3 * (i % 3 == 0)) for i in range(23)]
for a in (1.0, 2.0, 3.0): g.rod((a, 9.98, 1.3), (a, 10.5, 1.3), .26, WOOD, 12); [g.rod((a, b, 1.3), (a, b + .05, 1.3), .275, DARK, 12) for b in (10.05, 10.35)]; g.rod((a, 9.9, 1.2), (a, 9.99, 1.2), .03, MESS, 6)
for i in range(12): krug(g, 1.9 + i * .33, 7.9, 2.24, (CREAM, '#8a8f98', '#5b7fa8')[i % 3], 1.1)
g.box(1.6, 6.1, 7.78, 8.02, 2.19, 2.23, ALT2); [g.rod((a, 7.9, 2.2), (a, 7.9, DE), .015, DARK, 4) for a in (1.8, 5.9)]; [krug(g, a, 7.75, 1.14, c) for a, c in ((2.6, CREAM), (2.9, CREAM), (4.9, ROST))]; kerze(g, 4.0, 7.85, 1.14, 10)
g.rod((5.6, 7.9, 1.14), (5.6, 7.9, 1.5), .14, MESS, 12); g.rod((5.6, 7.9, 1.5), (5.6, 7.9, 1.62), .14, MESS, 12, .04)
for a in (2.4, 3.4, 4.4): g.rod((a, 7.0, Z1), (a, 7.0, .72), .05, ALT2, 6); g.rod((a, 7.0, .72), (a, 7.0, .78), .19, LWOOD, 10); P_('EG', a - .18, a + .18, 6.82, 7.18, 'tisch', 'rund')
g.rod((2.55, 3.5, Z1), (2.55, 3.5, .72), .12, ALT2, 8); g.rod((2.55, 3.5, .72), (2.55, 3.5, .79), .78, LWOOD, 20); kerze(g, 2.55, 3.5, .79, 14); [krug(g, 2.55 + math.cos(t) * .5, 3.5 + math.sin(t) * .5, .79, c) for t, c in ((.4, CREAM), (2.2, '#5b7fa8'), (3.9, CREAM), (5.4, ROST))]; P_('EG', 1.77, 3.33, 2.72, 4.28, 'tisch', 'rund')
for t in (.2, 1.5, 2.8, 4.1, 5.3): x, y = 2.55 + math.cos(t) * 1.15, 3.5 + math.sin(t) * 1.15; [g.rod((x + u, y + v, Z1), (x + u * .6, y + v * .6, .46), .025, ALT2, 5) for u, v in ((.14, .14), (-.14, .14), (0, -.17))]; g.rod((x, y, .46), (x, y, .51), .19, ZIRBE2, 10); P_('EG', x - .17, x + .17, y - .17, y + .17, 'bank', 'rund')
g.box(1.9, 3.2, 3.47, 3.53, 1.98, 2.02, MESS); g.text('STAMMTISCH', T(2.55, 3.46, 2.12) @ AUF, .16, '#ffd98a', .008, 1); g.box(2.05, 3.05, 3.47, 3.5, 2.03, 2.24, ALT); [g.rod((a, 3.5, 2.02), (a, 3.5, DE), .01, DARK, 4) for a in (2.0, 3.1)]
for b0, b1 in ((.44, 2.2), (2.34, 4.12)): bank(g, 5.55, 8.55, b0, b0 + .42, .22, 'b0'); bank(g, 5.55, 8.55, b1 - .42, b1, .22, 'b1'); tafel_(g, 7.1, (b0 + b1) / 2, 2.5, .6, .22); P_('EG', 5.55, 8.6, b0, b0 + .42, 'bank'); P_('EG', 5.55, 8.6, b1 - .42, b1, 'bank'); P_('EG', 5.85, 8.35, (b0 + b1) / 2 - .3, (b0 + b1) / 2 + .3, 'tisch'); laternchen(g, 7.1, (b0 + b1) / 2, 2.02, 16)
g.box(5.5, 8.6, 2.2, 2.34, .22, 1.35, ZIRBE); g.box(5.45, 8.6, 2.17, 2.37, 1.72, 1.8, ALT2); [g.rod((5.65 + i * .2, 2.27, 1.35), (5.65 + i * .2, 2.27, 1.72), .028, ZIRBE2, 6) for i in range(15)]; P_('EG', 5.5, 8.6, 2.2, 2.34, 'wand')
g.box(5.5, 8.6, 4.12, 4.24, .04, 1.35, ZIRBE); g.box(5.45, 8.6, 4.08, 4.28, 1.72, 1.8, ALT2); [g.rod((5.65 + i * .2, 4.18, 1.35), (5.65 + i * .2, 4.18, 1.72), .028, ZIRBE2, 6) for i in range(15)]; P_('EG', 5.5, 8.6, 4.12, 4.24, 'wand')
[butzen(g, (c - .46, .4), (c + .46, .4), 1.06, 2.05, 1) for c in (2.3, 4.7, 7.2)]; taefel(g, (.6, .4), (4.6, .4), Z1, 1.0, 1, False); taefel(g, (-2.2, .4), (-2.2, 2.0), Z1, 1.9, -1, True, ZIRBE2, ALT2); taefel(g, (8.6, 6.05), (8.6, 10.55), Z1, 1.75, 1, True, ZIRBE2, ALT2)
geweih(g, T(8.5, 7.4, 2.25) @ RZ(-90), .7); [glocke(g, -1.4 + i * .42, 6.4, 2.3 - .04 * (i % 2), .08 + .025 * (i % 3), (MESS, '#8f8f98', '#a87432')[i % 3]) for i in range(5)]
laternchen(g, -.4, 3.6, 2.2, 34); laternchen(g, 3.3, 5.6, 2.15, 34); laternchen(g, 7.0, 7.2, 2.2, 26); laternchen(g, 3.6, 9.4, 2.2, 30); laternchen(g, .0, 8.6, 2.2, 22)
g.box(.75, 1.05, 10.55, 10.6, 1.2, 1.3, ALT)

# ================= Kuchl
g.box(10.2, 13.0, 6.15, 6.75, Z1, .88, ALT2); g.box(10.1, 13.1, 6.05, 6.85, .88, .97, LWOOD); P_('EG', 10.15, 13.05, 6.1, 6.8, 'theke'); g.box(10.5, 13.2, 8.0, 8.62, Z1, .86, DARK); g.box(10.45, 13.25, 7.95, 8.65, .86, .92, '#4a505e'); P_('EG', 10.45, 13.25, 7.95, 8.65, 'ofen')
for a in (10.7, 11.6, 12.5): g.box(a, a + .6, 7.96, 8.0, .3, .72, '#4a505e'); g.box(a + .08, a + .52, 7.94, 7.965, .36, .5, '#ff7a1a', 1.8 if a < 12 else .2); g.rod((a + .05, 7.93, .76), (a + .55, 7.93, .76), .015, MESS, 5)
g.rod((11.2, 8.3, .92), (11.2, 8.3, 1.0), .34, DARK, 16, .38); g.rod((11.2, 7.95, .98), (11.2, 7.5, 1.06), .025, DARK, 6); g.rod((12.3, 8.3, .92), (12.3, 8.3, 1.25), .22, '#b9742f', 14)
g.rod((10.4, 7.6, 2.3), (13.2, 7.6, 2.3), .02, DARK, 6); [(g.rod((10.6 + i * .42, 7.6, 2.06), (10.6 + i * .42, 7.6, 2.28), .008, DARK, 4), g.rod((10.6 + i * .42, 7.55, 1.92), (10.6 + i * .42, 7.62, 1.92), .1 + .025 * (i % 3), '#8f5423', 14)) for i in range(6)]; [g.rod((a, 7.6, 2.3), (a, 7.6, DE), .012, DARK, 4) for a in (10.5, 13.1)]
for i in range(5): g.rod((9.9, 6.9 + i * .3, DE - .15), (9.9, 6.9 + i * .3, DE - .5), .02, '#5f7a3a', 6, .09)
for i, c in enumerate(('#e8d3a0', '#d9a55a', CREAM)): g.ball((10.7 + i * .45, 6.45, 1.04), .11, c, n=8)
g.box(12.0, 12.8, 6.3, 6.6, .97, 1.0, ZIRBE); krug(g, 12.9, 6.5, .97, ROST, 1.3); taefel(g, (9.4, 6.05), (9.4, 8.6), Z1, 1.6, -1, True, PUTZ, '#ded3bb'); laternchen(g, 11.6, 7.2, 2.35, 34); laternchen(g, 12.0, 5.1, 2.25, 22)

# ================= Rodlerstube mit offenem Kamin, dahinter die Bärenhöhle
g.box(15.5, 17.5, 7.9, 8.65, Z2, 1.45, STONE); g.box(15.85, 17.15, 7.88, 7.95, Z2 + .12, 1.15, '#1c1210'); g.box(15.35, 17.65, 7.75, 8.65, 1.45, 1.56, ALT); g.box(15.9, 17.1, 8.1, 8.65, 1.56, DE, STONE); P_('EG', 15.4, 17.6, 7.8, 8.65, 'ofen')
for i in range(16): x = 15.52 + (i % 8) * .25; z = (Z2 + .02, 1.18)[i // 8]; (i % 8 in (0, 7) or i > 7) and g.box(x, x + .22, 7.86, 7.9, z, z + .24, (STONE2, '#a5a19c')[i % 2])
for i in range(3): g.rod((16.1, 8.05 - .12 * (i % 2), Z2 + .2 + .1 * (i // 2)), (16.9, 8.0 + .06 * i, Z2 + .2 + .1 * (i // 2)), .06, ALT, 7)
for i in range(5): x = 16.2 + i * .15; g.rod((x, 7.9 + .05 * (i % 2), Z2 + .22), (x + .03, 7.92, Z2 + .5 + .14 * (i % 3)), .1, ('#ff5a14', '#ffa02a')[i % 2], 6, .01, e=2.2)
g.licht((16.5, 7.45, Z2 + .55), 40, (1, .45, .16)); [krug(g, 15.7 + i * .4, 7.95, 1.56, (CREAM, '#8a8f98', ROST)[i % 3], 1.2) for i in range(5)]; geweih(g, T(16.5, 8.07, 2.05), 1.0)
tafel_(g, 16.7, 4.7, 2.6, .85, Z2, 90); bank(g, 15.65, 16.0, 3.5, 5.9, Z2); bank(g, 18.18, 18.62, 1.8, 6.6, Z2, 'a1'); P_('EG', 16.28, 17.12, 3.4, 6.0, 'tisch'); P_('EG', 15.65, 16.0, 3.5, 5.9, 'bank'); P_('EG', 18.15, 18.65, 1.8, 6.6, 'bank')
taefel(g, (18.65, -.6), (18.65, 8.6), Z2, 1.2, 1, False); taefel(g, (14.3, -.65), (18.6, -.65), Z2, 1.0, 1, False)
# an der Trennwand zur Kuchl: alte Ski und Rodel
altski(g, T(14.24, 7.6, 1.75) @ RZ(90), 1.9, OCKER); L = T(18.6, 3.95, 1.72) @ RZ(-90) @ RX(90) @ T(0, 0, .0); schlitten(g, T(18.62, 4.0, 1.75) @ RZ(90) @ RX(-90) @ RZ(90) @ T(0, 0, -.0), .8)
tafel_(g, 11.7, 1.5, 1.9, .8, Z2); bank(g, 9.45, 9.9, -.55, 3.9, Z2, 'a0', GREEN); bank(g, 9.95, 13.0, -.58, -.16, Z2, 'b0', GREEN); bank(g, 10.9, 12.5, 2.4, 2.75, Z2, None, GREEN); P_('EG', 9.4, 9.9, -.65, 3.9, 'bank'); P_('EG', 9.9, 13.0, -.65, -.16, 'bank'); P_('EG', 10.75, 12.65, 1.1, 1.9, 'tisch'); P_('EG', 10.9, 12.5, 2.4, 2.75, 'bank'); geweih(g, T(11.2, 4.14, 2.05), .8); [glocke(g, 9.9 + i * .3, 3.6, 2.5, .08, (MESS, '#8f8f98')[i % 2]) for i in range(4)]; laternchen(g, 11.7, 1.5, 2.2, 26); laternchen(g, 16.7, 4.7, 2.2, 32); laternchen(g, 16.2, .8, 2.43, 24); g.balken((14.2, -.6, DE - .28), (14.2, 4.2, DE - .28), .12, ALT, 5, .05); g.balken((14.2, .75, Z2), (14.2, .75, DE - .3), .1, ALT, 4, .04); P_('EG', 14.1, 14.3, .65, .85, 'holz')

# ================= Obergeschoss: Flur mit Kammertüren
def tw(a0, a1, b0, b1, z0=OGZ, z1=5.4): g.box(a0, a1, b0, b1, z0, z1, PUTZI); z0 < OGZ + .5 and P_('OG', a0, a1, b0, b1, 'wand')
tw(-8.8, -1.15, 4.45, 4.55); tw(.75, 8.8, 4.45, 4.55); tw(-7.2, 8.8, 6.15, 6.25); tw(-1.25, -1.15, .2, 4.45); tw(.75, .85, .2, 4.45); tw(-7.3, -7.2, 6.15, 9.5); g.box(-8.9, 8.9, 4.4, 6.3, 5.4, 5.5, ALT2); g.box(-1.3, .9, .1, 4.4, 5.4, 5.5, ALT2); g.box(-8.9, -2.9, 6.3, 10.9, 5.4, 5.5, ALT2); tw(-3.2, -3.1, 9.4, 10.85); g.box(-7.35, -3.25, 10.57, 10.95, OGZ - .1, OGZ, ALT2); tw(-7.2, -3.2, 9.4, 9.5); taefel(g, (-7.2, 9.5), (-3.2, 9.5), OGZ - .06, OGZ + 1.0, 1, False)      # Wand der Gästezimmer am Stiegenloch
for a, b, s in ((-5, 4.55, 1), (4.5, 4.55, 1), (-4, 6.15, -1), (2, 6.15, -1), (6.5, 6.15, -1)): g.box(a - .45, a + .45, min(b, b + s * .04), max(b, b + s * .04), OGZ, OGZ + 2.0, ALT); g.box(a - .36, a + .36, min(b, b + s * .06), max(b, b + s * .06), OGZ + .08, OGZ + 1.9, GREEN); g.ball((a + .28, b + s * .09, OGZ + 1.0), .035, MESS, n=6)
for a in (-6, -2.4, 3, 7.4): laternchen(g, a, 5.35, OGZ + 1.96, 11, OGZ + 2.4)
laternchen(g, -5.0, 8.6, OGZ + 1.8, 14, OGZ + 2.4); altski(g, T(.2, 6.12, OGZ + 1.35), 1.5, ROST)

# ================= Matratzenlager unter der Dachschräge
for a in (10.0, 11.95, 16.05, 18.0):
    for s in (-1, 1): p, q = (4 + s * 4.75, 4); g.balken((a, p, zw(p) - .1), (a, q, zw(4) - .12), .085, ALT, 4, .03)
    g.balken((a, 1.55, zw(1.55) - .12), (a, 6.45, zw(6.45) - .12), .085, ALT, 4, .04)
g.balken((ar_ := 9.2, 4, zw(4) - .2), (19, 4, zw(4) - .2), .11, ALT, 6, .04); g.box(12.0, 15.9, 6.5, 8.6, OGZ, OGZ + .28, ALT2); g.box(12.0, 15.9, 6.44, 6.52, OGZ, OGZ + .42, ZIRBE); P_('OG', 12.0, 15.9, 6.44, 8.8, 'bank')
for i in range(5):
    a = 12.06 + i * .77; c, c2 = ((RED, CREAM), ('#3a5f8f', CREAM), (GREEN, CREAM))[i % 3]; g.box(a, a + .71, 6.56, 8.55, OGZ + .28, OGZ + .42, CREAM); g.box(a - .01, a + .72, 6.54, 7.95, OGZ + .42, OGZ + .55, c); [g.box(a - .012, a + .722, 6.56 + j * .28, 6.66 + j * .28, OGZ + .42, OGZ + .553, c2) for j in range(5)]; [g.box(a + .06 + j * .24, a + .14 + j * .24, 6.535, 7.952, OGZ + .421, OGZ + .556, c2) for j in range(3)]; kissen(g, T(a + .355, 8.22, OGZ + .42) @ RZ(q_.uniform(-6, 6)), c, .42)
g.box(9.5, 10.6, 7.4, 8.1, OGZ, OGZ + .5, ALT2); g.box(9.45, 10.65, 7.35, 8.15, OGZ + .5, OGZ + .58, ZIRBE2); P_('OG', 9.45, 10.65, 7.35, 8.8, 'holz'); P_('OG', 10.75, 11.85, 7.75, 8.8, 'ofen'); P_('OG', 15.95, 17.05, 7.85, 8.8, 'ofen'); kerze(g, 9.8, 7.7, OGZ + .58, 9); g.box(12.3, 15.7, -.78, -.35, OGZ, OGZ + .4, ZIRBE2); [kissen(g, T(12.7 + i * .65, -.56, OGZ + .4), (RED, '#3a5f8f')[i % 2], .38) for i in range(5)]; P_('OG', 12.3, 15.7, -.8, -.35, 'bank')
laternchen(g, 14, 3.0, OGZ + 1.95, decke=zw(3.0) - .1, e= 40); laternchen(g, 10.6, 4.0, OGZ + 1.95, decke=zw(4.0) - .1, e= 22); laternchen(g, 17.4, 4.0, OGZ + 1.95, decke=zw(4.0) - .1, e= 22); schlitten(g, T(10.2, .2, OGZ) @ RZ(35), 1.0); P_('OG', 9.8, 10.6, -.3, .7, 'holz')
g.box(13.1, 14.9, 2.2, 3.8, OGZ, OGZ + .012, ROST); g.box(13.25, 14.75, 2.35, 3.65, OGZ + .012, OGZ + .018, OCKER)
# urige Zutaten: Vorhänge, Bilder, Geweihe, Ski, Rodel, Hopfen, Wagenradleuchte
for cs, b, z in (((-5.7, -3.3, 2.3, 4.7, 7.2), .44, 2.2), ((10.9, 13.2, 15.6, 17.6), -.6, 2.2)):
    for c in cs:
        g.rod((c - .75, b, z), (c + .75, b, z), .015, ALT, 5)
        for s in (-1, 1):
            for i in range(4): x = c + s * (.52 + .055 * i); g.box(x - .026, x + .026, b - .02, b + .02 + .015 * (i % 2), 1.12, z, (RED, CREAM)[i % 2])
        for i in range(14): x = c - .72 + i * .11; g.box(x, x + .1, b - .015, b + .025, z - .2 - .03 * (i % 2), z + .02, (RED, CREAM)[i % 2])
def bild_(L, w, h, col): g.box(-w / 2, w / 2, -.04, 0, -h / 2, h / 2, ALT, L=L); g.box(-w / 2 + .05, w / 2 - .05, -.045, -.04, -h / 2 + .05, h / 2 - .05, col, L=L); g.add([L @ Vector((x * w, -.05, z * h)) for x, z in ((-.4, -.3), (-.1, .22), (.05, -.02), (.2, .3), (.4, -.3))], [[0, 1, 2, 3, 4]], '#e9edf5'); g.box(-w * .4, w * .4, -.052, -.045, -h * .4, -h * .28, '#4d7a55', L=L)
for a, b, rz, w, h, z, c in ((8.6, 9.3, -90, .6, .45, 2.2, '#7fa6c4'), (-2.2, 1.2, 90, .55, .42, 2.25, '#c9a86a'), (-2.2, 9.6, 90, .7, .5, 1.75, '#7fa6c4'), (-2.35, 1.1, -90, .5, .4, 2.35, '#7fa6c4'), (10.0, 4.15, 0, .5, .4, 2.15, '#c9a86a'), (18.65, 7.6, -90, .7, .5, 1.75, '#7fa6c4'), (-6.2, 9.5, 180, .55, .42, 4.5, '#7fa6c4'), (-4.4, 9.5, 180, .6, .45, 4.5, '#c9a86a')): bild_(T(a, b, z) @ RZ(rz), w, h, c)
geweih(g, T(4.75, .67, 2.1) @ RZ(180), .55); geweih(g, T(1.1, 6.28, 1.72), .7); geweih(g, T(4.75, 6.28, 1.72), .7); geweih(g, T(18.6, 2.6, 2.1) @ RZ(-90), .8)
altski(g, T(-8.56, 2.55, 1.75) @ RZ(90), 1.7, OCKER)
schlitten(g, T(.9, 2.4, 2.3) @ RZ(90) @ RX(180) @ T(0, 0, -.12), .9); [g.rod((.9 + s * .35, 2.4, 2.3), (.9 + s * .35, 2.4, DE), .01, DARK, 4) for s in (-1, 1)]
for i in range(34): x = 1.45 + i * .143; z = 2.52 + .05 * math.sin(i * 1.9); g.rod((x, 6.2, z), (x + .1, 6.16 + .06 * (i % 2), z - .13), .05, ('#5f7a3a', '#7f9a4a')[i % 2], 5, .01)
g.ring((2.55, 1.6, 2.2), .55, .045, ALT, 24); [g.rod((2.55 - math.cos(t) * .55, 1.6 - math.sin(t) * .55, 2.2), (2.55 + math.cos(t) * .55, 1.6 + math.sin(t) * .55, 2.2), .03, ALT, 5) for t in (0, 1.05, 2.1)]; g.rod((2.55, 1.6, 2.2), (2.55, 1.6, DE), .02, DARK, 5); [kerze(g, 2.55 + math.cos(t) * .55, 1.6 + math.sin(t) * .55, 2.24) for t in (.5, 1.55, 2.6, 3.65, 4.7, 5.75)]; g.licht((2.55, 1.6, 2.05), 30, (1, .64, .32))
for i in range(7): x = 14.6 + i * .5; glocke(g, x, -.35, 2.35 - .04 * (i % 2), .07 + .02 * (i % 3), (MESS, '#8f8f98', '#a87432')[i % 3])
schlitten(g, T(17.6, .75, Z2) @ RZ(25), 1.35); P_('EG', 17.1, 18.2, -.1, 1.55, 'holz'); g.box(14.6, 16.6, .3, 2.5, Z2, Z2 + .012, ROST); g.box(14.75, 16.45, .45, 2.35, Z2 + .012, Z2 + .018, '#d9b87a')
g.text('STAMMTISCH', T(2.55, 3.51, 2.12) @ RZ(180) @ AUF, .16, '#ffd98a', .008, 1)
for a0, a1, b, s in ((-8.8, -5.5, 4.55, 1), (-4.5, -1.15, 4.55, 1), (.85, 4.0, 4.55, 1), (5.0, 8.8, 4.55, 1), (-7.2, -4.5, 6.15, -1), (-3.5, 1.5, 6.15, -1), (2.5, 6.0, 6.15, -1), (7.0, 8.8, 6.15, -1)): taefel(g, (a0, b), (a1, b), OGZ, OGZ + 1.0, s, False, ALT2, SCHI)
for i, a in enumerate((-7, -2.8, 2.4, 6.9)): bild_(T(a, 4.56, OGZ + 1.55) @ RZ(180), .5, .4, ('#7fa6c4', '#c9a86a')[i % 2])
for a in (-1, 4.2): geweih(g, T(a, 6.14, OGZ + 1.7), .7)
g.box(-8, 8, 5.0, 5.7, OGZ, OGZ + .012, ROST); [g.box(-8 + i * .8, -7.8 + i * .8, 5.05, 5.65, OGZ + .012, OGZ + .016, OCKER) for i in range(20)]

# ================= Licht einbacken =================
KRAFT, GRUND = float(os.environ.get('KRAFT', .085)), .12
def backen(k, teile):
    """teile = {Knoten: Bedingung(Mitte des Stücks)}. Jeder Punkt erhält Grundlicht (nach Verschattung) und alle Lampen mit freier Sicht; Leuchtendes bleibt, wie es ist."""
    alle = [(v0, f0, fa, *(k.stuecke[i + 1][:2] if i + 1 < len(k.stuecke) else (len(k.v), len(k.f)))) for i, (v0, f0, fa) in enumerate(k.stuecke)]; opak = []
    for v0, f0, fa, v1, f1 in alle:
        if k.mats[k.m[f0]] == 'glow': continue
        xs = [[p[c] for p in k.v[v0:v1]] for c in range(3)]
        if max(max(x) - min(x) for x in xs) > .16: opak += k.f[f0:f1]                               # Kleinkram wirft keinen Schatten
    baum = BVHTree.FromPolygons([tuple(p) for p in k.v], opak); strahl = baum.ray_cast; rs = random.Random(3)
    halb = []
    for i in range(16): z = math.sqrt((i + .5) / 16); a = i * 2.39996; r = math.sqrt(1 - z * z); halb.append(Vector((math.cos(a) * r, math.sin(a) * r, z)))
    netze = {n: ([], [], [], [], []) for n in teile}; zahl = 0
    for v0, f0, fa, v1, f1 in alle:
        mitte = sum((k.v[i] for i in range(v0, v1)), Vector()) / (v1 - v0); ziel = netze[next(n for n, ok in teile.items() if ok(mitte))]; V, Fs, Cs, Ms, _ = ziel; hell = k.mats[k.m[f0]] == 'glow'
        nah = [(p, c * KRAFT, f) for p, c, f in k.lampen if (p - mitte).length < 7.5 and (p.z > 3) == (mitte.z > 2.93)] if not hell else []
        nf = []
        for f in k.f[f0:f1]:
            n = Vector()
            for a, b in zip(f, f[1:] + f[:1] if isinstance(f, list) else tuple(f[1:]) + tuple(f[:1])): p, q = k.v[a], k.v[b]; n += p.cross(q)
            nf.append(n.normalized() if n.length > 1e-12 else Vector((0, 0, 1)))
        an = {}
        for i, f in enumerate(k.f[f0:f1]): [an.setdefault(v, []).append(nf[i]) for v in f]
        ix = {}
        for i, f in enumerate(k.f[f0:f1]):
            neu = []
            for v in f:
                n = nf[i]
                if hell: n = Vector((0, 0, 1))
                elif len(an[v]) > 1: n = sum((m for m in an[v] if m.dot(n) > .8), Vector()).normalized()
                key = (v, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if key not in ix:
                    ix[key] = len(V); V.append(k.v[v]); r, g_, b, al = k.c[v]
                    if hell: Cs.append((math.sqrt(r), math.sqrt(g_), math.sqrt(b), 1)); 
                    else:
                        o = k.v[v] + n * .015; o += (mitte - o) * .002; zahl += 1; frei = 0; u = n.orthogonal().normalized(); w = n.cross(u); dr = rs.random() * 6.28; c, s = math.cos(dr), math.sin(dr)
                        for h in halb:
                            x, y = h.x * c - h.y * s, h.x * s + h.y * c; t = strahl(o, u * x + w * y + n * h.z, 1.4)[3]; frei += 1 if t is None else min(1, t / 1.4) ** .7 * .9
                        ao = frei / 16; L = [GRUND * ao * q * (1 + .35 * n.z * -0) for q in (1.0, .74, .52)]
                        for p, kraft, fb in nah:
                            d = p - o; l = d.length; d /= max(l, .01); co = (n.dot(d) + .25) / 1.25       # leicht umgreifend, Holz und Stoff wirken weich
                            if co <= 0: continue
                            e = kraft * co / (l * l + .12) * max(0, 1 - (l / 7.5) ** 4)
                            if e < .0015: continue
                            if strahl(o, d, l - .16)[3] is not None: e *= .12
                            e *= .45 + .55 * ao; L = [q + e * z for q, z in zip(L, fb)]
                        m_ = max(L); f_ = 1 / (1 + m_ * .28); Cs.append((*(math.sqrt(max(0, a * q * f_)) for a, q in zip((r, g_, b), L)), .25 * fa if fa and .84 < al < .86 else 1.0))
                neu.append(ix[key])
            Fs.append(neu); Ms.append(k.mats[k.m[f0]] == 'glow')
    print('LICHT', zahl, 'Punkte,', len(k.lampen), 'Lampen')
    for n, (V, Fs, Cs, Ms, _) in netze.items(): anlegen(n, V, Fs, Cs, Ms)


def anlegen(name, V, Fs, Cs, Ms, pivot=(0, 0, 0)):
    me = bpy.data.meshes.new(name + 'Mesh'); pv = Vector(pivot); me.from_pydata([tuple(p - pv) for p in V], [], Fs); me.materials.append(mat('stube')); me.materials.append(mat('glow'))
    me.polygons.foreach_set('material_index', [int(m) for m in Ms]); me.polygons.foreach_set('use_smooth', [True] * len(Fs)); at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', [q for c in Cs for q in c]); me.color_attributes.active_color = at
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o['blended'] = True; o.location = pv; return o


backen(g, {'og': lambda p: p.z > 2.93, 'eg_quer': lambda p: p.x > 9.2, 'eg_haupt': lambda p: True})
s = K(); s.balken((-.6, 10.3, DE), (-.6, 10.3, 1.05), .02, OCKER, 6, .006); s.ball((-.6, 10.3, .98), .075, RED); s.balken((-.6, 10.3, .93), (-.6, 10.3, .72), .03, OCKER, 1, 0)
anlegen('seil', s.v, s.f, [(*(math.sqrt(q * .75) for q in c[:3]), 1) for c in s.c], [0] * len(s.f), (-.6, 10.3, DE))
if os.environ.get('PLAN'): json.dump({**PLAN, 'LAMPEN': [[round(q, 2) for q in p] for p, _, _ in g.lampen]}, open(os.environ['PLAN'], 'w'))
report('gasthofstube')
if os.environ.get('BLEND'): bpy.ops.wm.save_as_mainfile(filepath=os.environ['BLEND'])
os.makedirs(OUT, exist_ok=True); bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'gasthofstube.glb'), export_format='GLB', export_yup=True, export_apply=True, export_normals=False, export_cameras=False, export_lights=False, export_attributes=True, export_vertex_color='ACTIVE', use_selection=True)      # ohne Normalen: das Licht steckt in den Farben
