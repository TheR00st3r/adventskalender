"""Berggasthof Gipfelgaudi auf dem Gipfelplateau, von außen (public/js/gasthof.js). Haupthaus mit Lüftlmalerei, Balkon, Laube und Dachreiter, Erkerturm, Querbau mit Zwerchhaus,
Söller West mit Reifenrutsche, Söller Ost mit Fernrohr. Maße und Zierteile: gasthofbau.py, Innenräume: gasthofstube.py.
Knoten: haus, rutsche, fern (einfache Fernstufe), schein (Lichtschein auf den Wänden, additiv), glocke (Ursprung im Drehpunkt), fernrohr (Ursprung im Drehpunkt), reifen,
Türflügel t_<vorn|balkon|west|ost>_<l|r> mit Ursprung im Band (öffnen nach innen: l um +y, r um -y).
Materialien: paint (Vertexfarben), glow (leuchtet, Vertexfarben), pane_a / pane_o = Scheiben unten / oben von außen, pane_i = von innen, schein.
Aufruf: blender --background --python gasthof.py, danach node tools/optimize-models.mjs gasthof"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gasthofbau import *

reset(); random.seed(7)
k = K(); BRAUN = ('#8a5a34', '#7d5130', '#94633b', '#84552f')
PC = C(PUTZ)
def putzton(p):
    """Putz: unten etwas dunkler und feucht, fleckig"""
    n = noise.noise(p * .9) * .05 + noise.noise(p * 3.1) * .03; f = (1 + n) * (.82 + .18 * min(1, max(0, p.z - .3) / .9)); return tuple(q * f for q in PC)


def fenster(L, u0, u1, v0, v1, t, oben, glas=True):
    """Rahmen, Flügel, Sprossen, Sims mit Schnee und Scheiben"""
    for a, b, c, d in ((u0 - .03, u0 + .07, v0, v1), (u1 - .07, u1 + .03, v0, v1), (u0 - .06, u1 + .06, v1 - .07, v1 + .06)): k.box(a, b, -.05, t * .72, c, d, RAHMEN, L=L)
    if not glas: k.box(u0, u1, -.12, t + .005, v0 - .03, v0 + (.045 if v0 < 1 else .02), ALT2, L=L); return      # unten knapp über den Terrassendielen
    k.box(u0 - .08, u1 + .08, -.15, t * .72, v0 - .04, v0 + .05, RAHMEN, L=L); schneewulst(k, u0 - .06, u1 + .06, -.09, v0 + .045, .06, .07, L); a0, a1, b0, b1, y = u0 + .07, u1 - .07, v0 + .05, v1 - .07, t * .42
    m = (a0 + a1) / 2; q = b0 + (b1 - b0) * .62
    for a, b, c, d in ((a0, a0 + .045, b0, b1), (a1 - .045, a1, b0, b1), (m - .035, m + .035, b0, b1), (a0, a1, b0, b0 + .045), (a0, a1, b1 - .045, b1), (a0, a1, q - .018, q + .018)): k.box(a, b, y - .03, y + .03, c, d, CREAM, L=L, ch=.006)
    P = [(a0, y, b0), (a1, y, b0), (a1, y, b1), (a0, y, b1)]; W = [L @ Vector(p) for p in P]; mi = (W[0] + W[2]) / 2
    warm = lambda p: tuple(x * (1.12 - .5 * abs((p - mi).z)) for x in C('#ffb95a'))
    n = 3; g = [L @ Vector((a0 + (a1 - a0) * i / n, y, b0 + (b1 - b0) * j / n)) for j in range(n + 1) for i in range(n + 1)]
    k.add(g, [(j * 4 + i, j * 4 + i + 1, j * 4 + i + 5, j * 4 + i + 4) for j in range(n) for i in range(n)], warm, 'pane_o' if oben else 'pane_a', noise=0); k.add(W, [(3, 2, 1, 0)], '#2c3f78', 'pane_i', noise=0)


def laden(L, c, v0, v1, w=.44):
    """Fensterladen mit Herz"""
    n = 3
    for i in range(n): k.box(c - w / 2 + i * w / n, c - w / 2 + (i + 1) * w / n - .008, -.075, -.04, v0, v1, GREEN, L=L)
    for z in (v0 + .12, v1 - .18): k.box(c - w / 2 + .02, c + w / 2 - .02, -.1, -.07, z, z + .07, '#285c32', L=L)
    z = (v0 + v1) / 2 - .06; k.prism([(c + x * 1.5, z + y * 1.5) for x, y in ((0, 0), (.035, .04), (.05, .075), (.04, .105), (.018, .108), (0, .085), (-.018, .108), (-.04, .105), (-.05, .075), (-.035, .04))], -.085, -.07, CREAM, L=L)


def malerei(L, c, z0, z1, w):
    """Lüftlmalerei um ein Fenster: Ockerband, Voluten, Giebelbogen mit Blüte; flach auf dem Putz"""
    y = -.004
    for x0, x1, a, b in ((c - w / 2 - .22, c - w / 2 - .07, z0 - .16, z1 + .08), (c + w / 2 + .07, c + w / 2 + .22, z0 - .16, z1 + .08), (c - w / 2 - .22, c + w / 2 + .22, z0 - .3, z0 - .16)): k.box(x0, x1, y - .008, y, a, b, OCKER, L=L, ch=0); k.box(x0 + .03, x1 - .03, y - .011, y - .007, a + .03, b - .03, '#e2bd78', L=L, ch=0)
    def bogen(r0, r1, col, d): k.prism([(c + math.cos(t * math.pi / 16) * r1 * (w / 2 + .22), z1 + .08 + math.sin(t * math.pi / 16) * r1 * .4) for t in range(17)] + [(c + math.cos(t * math.pi / 16) * r0 * (w / 2 + .22), z1 + .08 + math.sin(t * math.pi / 16) * r0 * .4) for t in range(16, -1, -1)], y - d, y, col, L=L)
    bogen(.72, 1.0, ROST, .012); bogen(.45, .62, OCKER, .01)
    for i in range(6): a = i * math.pi / 3; k.prism([(c + math.cos(a) * .065 + math.cos(j * math.pi / 4) * .042, z1 + .19 + math.sin(a) * .065 + math.sin(j * math.pi / 4) * .042) for j in range(8)], y - .016, y, '#3f6f8f', L=L)
    k.prism([(c + math.cos(j * math.pi / 4) * .035, z1 + .19 + math.sin(j * math.pi / 4) * .035) for j in range(8)], y - .02, y, '#e2bd78', L=L)
    for s in (-1, 1):
        for r, col, d in ((.12, ROST, .014), (.075, '#e2bd78', .017), (.035, ROST, .02)): k.prism([(c + s * (w / 2 + .145) + math.cos(i * math.pi / 6) * r, z0 - .23 + math.sin(i * math.pi / 6) * r) for i in range(12)], y - d, y, col, L=L)


def tuer(name, L, u0, u1, v0, v1, y=.12):
    """zweiflügelige Tür: Bretter, Kassette, Fensterchen, Beschlag"""
    w = (u1 - u0) / 2 - .075
    for s, h in (('l', u0 + .07), ('r', u1 - .07)):
        d = K(); f = 1 if s == 'l' else -1; D = L @ T(h, y, 0) @ Matrix.Diagonal((f, 1, 1, 1)); z0, z1 = v0 + .02, v1 - .08; n = 4
        for i in range(n): d.box(w * i / n, w * (i + 1) / n - .006, -.02, .02, z0, z1, GREEN if i % 2 else '#2a6235', L=D)
        d.box(-.012, w + .003, -.008, .008, z0, z1 + .008, '#1d4227', L=D)                 # Rückwand: keine Schlitze zwischen den Brettern
        if f > 0: [d.box(w - .03, w + .03, *sorted((sg * .02, sg * .03)), z0, z1, '#2a6235', L=D) for sg in (-1, 1)]      # Schlagleiste über dem Mittelspalt
        for sg in (-1, 1):
            for z in (z0 + .08, z0 + .82, z1 - .16): d.box(.02, w - .02, *sorted((sg * .02, sg * .042)), z, z + .1, DWOOD, L=D)
            d.box(.1, w - .1, *sorted((sg * .02, sg * .034)), z1 - .72, z1 - .28, RAHMEN, L=D); d.box(.14, w - .14, *sorted((sg * .03, sg * .038)), z1 - .68, z1 - .32, WARM, 1, L=D)
            d.box(w / 2 - .012, w / 2 + .012, *sorted((sg * .03, sg * .046)), z1 - .7, z1 - .3, RAHMEN, L=D); d.ball(D @ Vector((w - .07, sg * .07, v0 + 1.02)), .028, MESS); d.box(0, w * .7, *sorted((sg * .04, sg * .05)), z0 + .11, z0 + .15, DARK, L=D)
        if f < 0: d.f = [q[::-1] for q in d.f]
        d.fertig(f't_{name}_{s}', L @ Vector((h, y, v0)))


# ================= Sockel und Wände =================
for x0, x1, y0, y1 in ((-9.12, 9.12, -.12, 11.12), (9, 19.12, -1.12, 9.12)): k.box(x0, x1, y0, y1, -1.4, .0, STONE2)
ANSCHLUSS = [((9, 0), (9, -1), 0, lambda u: OGZ, [], 'putz'), ((9, 9), (9, 11), 0, lambda u: OGZ, [], 'putz'), ((9.02, -.12), (9.02, -1.1), OGZ, lambda u: ZE + .5 - u * .5, [], 'holz'), ((H2, 9.1), (H2, 11.12), OGZ, lambda u: OG, [], 'holz')]
for (a, b, z0, zf, ops, art) in waende() + ANSCHLUSS:
    L, ln = wandrahmen(a, b); holz = art == 'holz'; hoch = max(zf(ln * i / 20) for i in range(21)); schritt = .3 if holz else .6
    for u0, u1, v0, v1 in felder(ln, zf, z0, ops, [z0 + schritt * i for i in range(1, 16)]):
        if holz:                                                             # Balkenlagen mit Fugen
            c = BRAUN[q_.randrange(4)]; f = .03 if v1 - v0 > .1 else .008
            k.add([(u, y, v) for v, y in ((v0, .028), (v0 + f, 0), (v1 - f, 0), (v1, .028)) for u in (u0, u1)], [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6)], c, M=L, faser=1)
        else:
            n = max(1, round((u1 - u0) / .7)); k.kind = .9; k.add([(u0 + (u1 - u0) * i / n, 0, v) for v in (v0, v1) for i in range(n + 1)], [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], putzton, smooth=True, M=L, noise=0); k.kind = None
    if zf(0) != zf(ln / 2):                                    # schräger Abschluss: Wand bis unter das Dach
        n = 24; P = [(ln * i / n, zf(ln * i / n)) for i in range(n + 1)]; k.add([(u, .01, v - d) for d in (.55, 0) for u, v in P], [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], BRAUN[1], M=L)
    for u0, u1, v0, v1, gl in ops:
        fenster(L, u0, u1, v0, v1, .3 if holz else .4, holz, gl)
        if not gl: tuer({(xe, 0): 'vorn', (xe, -.12): 'balkon', (-H2, 11.12): 'west', (19.1, -1.1): 'ost'}[a], L, u0, u1, v0, v1)
        elif holz and a[0] != 12 and a[0] != 19.1: [laden(L, c, v0 - .02, v1 + .02) for c in (u0 - .3, u1 + .3)]
        elif not holz and a[1] < 0 or a == (xe, 0): malerei(L, (u0 + u1) / 2, v0, v1, u1 - u0)
for a, b in ((9.0, -1.0), (19, -1), (19, 9), (-9, 11), (9, 11)):                # gemalte Eckquader
    for i in range(7):
        w = .34 if i % 2 else .22; sa, sb = (1 if a > 0 else -1), (-1 if b < 5 else 1)
        if a == 9 and b == -1: sa = -1
        k.box(*sorted((a - sa * w, a + sa * .012)), *sorted((b + sb * .001, b + sb * .012)), .1 + i * .415, .1 + i * .415 + .38, '#cfa765' if i % 2 else '#d9b77c', ch=0)
        k.box(*sorted((a + sa * .001, a + sa * .012)), *sorted((b - sb * w, b + sb * .012)), .1 + i * .415, .1 + i * .415 + .38, '#cfa765' if i % 2 else '#d9b77c', ch=0)
def sockel(a, b, luecken=()):
    """Bruchsteine vor dem Wandfuß"""
    L, ln = wandrahmen(a, b); x = 0
    while x < ln - .15:
        w = min(q_.uniform(.35, .72), ln - x)
        if not any(p < x + w - .05 and x + .05 < q for p, q in luecken):
            h = q_.uniform(.4, .56); vs, fs = round_box((w - .03, .13, h), .045, 1, 1, 0, .02); k.add(vs, fs, (STONE, STONE2, '#a19d98', '#85817c')[q_.randrange(4)], smooth=True, M=L @ T(x + w / 2, -.02, h / 2 - .02), noise=.2)
        x += w
sockel((xe, 0), (9, 0), [(-.95 - xe, .55 - xe)]); sockel((9, -1), (19, -1)); sockel((19, -1), (19, 9)); sockel((19, 9), (9, 9)); sockel((9, 11), (-9, 11)); sockel((-9, 11), (-9, ye))
k.box(-1.15, .75, -.42, .02, -.2, -.015, STONE)      # Trittstein: bleibt unter den Terrassendielen, sonst flackert es; k.box(-H2, H2, -.16, -.02, OGZ - .13, OGZ + .03, ALT2); k.box(9, 19.2, -1.16, -1.0, OGZ - .13, OGZ + .03, ALT2); k.box(19.0, 19.16, -1.1, 9.1, OGZ - .13, OGZ + .03, ALT2); k.box(9, 19.2, 9.0, 9.16, OGZ - .13, OGZ + .03, ALT2); k.box(-H2, H2, 11.02, 11.16, OGZ - .13, OGZ + .03, ALT2); k.box(-9.16, -9.02, 1.8, 11.1, OGZ - .13, OGZ + .03, ALT2)
for j in range(9):                                                             # Schindelschirm an der Westwand, vor den Balken
    z0 = OGZ + .16 + j * .3
    for i in range(29):
        b = ye + .1 + i * .31 + (j % 2) * .15
        if b > 10.8 or (4.4 < b + .15 < 6.25 and z0 < 5.2) or (7.95 < b + .15 < 10.15 and 3.5 < z0 + .1 < 5.15): continue
        x = -H2; k.add([(x - .015, b + .29, z0 + .36), (x - .015, b, z0 + .36), (x - .055, b, z0 + .08), (x - .055, b + .08, z0 + .02), (x - .055, b + .21, z0 + .02), (x - .055, b + .29, z0 + .08), (x, b, z0 + .08), (x, b + .08, z0 + .02), (x, b + .21, z0 + .02), (x, b + .29, z0 + .08)], [(0, 1, 2, 3, 4, 5), (3, 2, 6, 7), (4, 3, 7, 8), (5, 4, 8, 9)], (SCHI, '#7d5b3e', '#5f422c', '#74553c')[q_.randrange(4)], noise=.25, faser=3)
# ---------- Hauptgiebel mit Laube ----------
for y, s in ((-.12, 1), (11.12, -1)):
    for i in range(16):
        z0, z1 = OG + .3 * i, min(FI - .02, OG + .3 * (i + 1)); w0, w1 = (FI - z0) / TM, (FI - z1) / TM; f = .03; P = [(z0, w0, .028), (z0 + f, w0, 0), (z1 - f, w1, 0), (z1, w1, .028)]
        k.add([(x * w, y + s * d, z) for z, w, d in P for x in (-s, s)], [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6)], BRAUN[q_.randrange(4)], faser=1)
k.box(-H2, H2, -.22, -.1, OG - .1, OG + .1, ALT2); GB = OG + .35; k.box(-4.3, 4.3, -1.24, -.12, GB - .16, GB, LWOOD); schnitz(k, -4.3, 4.3, -1.2, GB)
for s in (-1, 1): k.box(s * 4.3 - .05, s * 4.3 + .05, -1.2, -.12, GB + .85, GB + .97, DWOOD); [k.box(s * 4.3 - .02, s * 4.3 + .02, -1.1 + i * .27, -.92 + i * .27, GB, GB + .85, WOOD) for i in range(4)]
for a in (-3.6, -1.2, 1.2, 3.6): k.box(a - .08, a + .08, -1.2, -.1, GB - .36, GB - .15, ALT2)
for c in (-3.0, 0, 3.0):
    w, h = (.55, 1.95) if c == 0 else (.45, 1.15); z0 = GB + (.02 if c == 0 else .75); fenster(T(0, -.19), c - w, c + w, z0, z0 + h, .1, True); [laden(T(0, -.12), c + s * (w + .28), z0, z0 + h) for s in (-1, 1)]
k.prism([(math.cos(i * math.pi / 12) * .44, 9.35 + math.sin(i * math.pi / 12) * .44) for i in range(24)], -.2, -.12, RAHMEN); k.prism([(math.sin(i * math.pi / 5) * (.34 if i % 2 == 0 else .15), 9.35 + math.cos(i * math.pi / 5) * (.34 if i % 2 == 0 else .15)) for i in range(10)], -.23, -.2, '#ffd23d', 1)
for s in (-1, 1): k.balken((s * 5.6, -.18, OG + .1), (s * 3.9, -.18, zm(3.9) - .25), .09, ALT2, 3, .02)
geweih(k, T(0, -.2, 8.62), 1.0)
for a, b0, b1 in ((-H2, -.12, 11.12), (H2, -.12, 11.12), (19.1, -1.1, 9.1)):    # Vorstöße der Balken an den Ecken
    for b, s in ((b0, -1), (b1, 1)):
        for i in range(10 if a < 19 else 5):
            z = OGZ + .3 * i + .02
            if (a == H2 and (b0 < 0 and s < 0 or z < 5.5)) or (a == -H2 and s < 0): continue
            k.box(a - .14, a + .14, *sorted((b, b + s * .16)), z, z + .26, BRAUN[i % 4], ch=.03) if i % 2 else k.box(*sorted((a, a + (1 if a > 0 else -1) * .16)), b - .14, b + .14, z, z + .26, BRAUN[i % 4], ch=.03)

# ================= Dächer mit weichem Schnee =================
U = 10.5; ar = (FI - zw(4)) / TM; bu = (zm(U) - ZE) / TW - 1; b2, bf = bd(zd(12)), bd(6.75)
fm, fq, fd = (lambda a, b: zm(a)), (lambda a, b: zw(b)), (lambda a, b: zd(a))
def dach(P, zf, frei, h=.34):
    """Dachhaut aus Brettern und Schindeln, darauf runde, leicht wellige Schneedecke; frei = Kanten (Nummern), an denen der Schnee rund ausläuft"""
    k.platte(P, zf, .0, .05, ALT2); k.platte(P, zf, .05, .2, SCHI); n = len(P); K_ = []; ce = sum((Vector(p) for p in P), Vector((0, 0))) / n
    for i in frei:
        p, q = Vector(P[i]), Vector(P[(i + 1) % n]); d = (q - p).normalized(); m = Vector((-d.y, d.x)); m = -m if area2(P) < 0 else m; K_.append((p, q, m))
    def rand(x, y):
        r = 9
        for p, q, m in K_: w = Vector((x, y)); t = max(0, min(1, (w - p).dot(q - p) / (q - p).length_squared)); r = min(r, (w - p.lerp(q, t)).length)
        return r
    vs, fs = zerteilt(P, raster(P, 1.05) + [(p + m * d, m) for p, q, m in K_ for d in (.05, .15, .34)])
    def hoehe(x, y): r = min(1, rand(x, y) / .34); return .2 + h * (.3 + .7 * math.sqrt(max(0, 1 - (1 - r) ** 2))) + r * .07 * noise.noise(Vector((x * .5, y * .5, 3))) + r * .03 * noise.noise(Vector((x * 1.4, y * 1.4, 8)))
    k.add([(x, y, zf(x, y) + hoehe(x, y)) for x, y in vs], fs, SNOW, smooth=True, noise=0)
    for p, q, m in K_:
        l = (q - p).length; c = max(2, round(l / .5)); W = [p + (q - p) * i / c for i in range(c + 1)]; f = 1 if area2(P) > 0 else -1
        R_ = [[(w.x - m.x * o * g(i), w.y - m.y * o * g(i), zf(w.x, w.y) + .2 + z) for i, w in enumerate(W)] for g in [lambda i: .75 + .5 * noise.noise(Vector((p.x + i * .7, p.y, 5)))] for z, o in ((h * .3, 0), (h * .2, .07), (.02, .1), (-.03, .05), (0, 0))]
        k.add([p_ for r in R_ for p_ in r], [((j + 1) * (c + 1) + i, (j + 1) * (c + 1) + i + 1, j * (c + 1) + i + 1, j * (c + 1) + i)[::f] for j in range(4) for i in range(c)], SNOW, smooth=True, noise=0)
dach([(0, -2.1), (-U, -2.1), (-U, 12), (0, 12)], fm, (0, 1, 2)); dach([(0, -2.1), (U, -2.1), (U, bu), (ar, 4), (U, 8 - bu), (U, 12), (0, 12)], fm, (0, 1, 4, 5))
dach([(9.2, -1.9), (9.2, bu), (U, bu), (ar, 4), (20.1, 4), (20.1, -1.9), (16, -1.9), (16, b2), (14, bf), (12, b2), (12, -1.9)], fq, (4, 5, 10)); dach([(ar, 4), (U, 8 - bu), (9.2, 8 - bu), (9.2, 9.9), (20.1, 9.9), (20.1, 4)], fq, (3, 4))
ZL = [(14, -1.9), (14, bf), (11.4, bd(zd(11.4))), (11.4, -1.9)]; dach(ZL, fd, (2, 3)); dach([(28 - a, b) for a, b in ZL], fd, (2, 3))
def ortgang(a0, z0, a1, z1, y, n):
    """Windbrett mit Zacken"""
    for i in range(n): p, q = i / n, (i + 1) / n; x0, x1, h0, h1 = a0 + (a1 - a0) * p, a0 + (a1 - a0) * q, z0 + (z1 - z0) * p, z0 + (z1 - z0) * q; xm, hm = (x0 + x1) / 2, (h0 + h1) / 2; k.prism([(x0, h0 + .2), (x1, h1 + .2), (x1, h1 - .05), (xm + (x1 - x0) * .25, hm - .16), (xm, hm - .24), (xm - (x1 - x0) * .25, hm - .16), (x0, h0 - .05)], y - .03, y + .03, LWOOD if i % 2 else '#ad7a49')
for s in (-1, 1): ortgang(0, FI, s * U, zm(U), -2.13, 24); ortgang(14, 6.75, 14 + s * 2.6, zd(16.6), -1.93, 8); ortgang(0, FI, s * U, zm(U), 12.03, 24)
for i in range(16): b = 9.86 - i * .74; b > -1.8 and (k.balken((-H2, b, zm(H2) - .1), (-U + .1, b, zm(U) - .07), .07, ALT2, 1, 0))           # Sparrenköpfe
for b in (8.6, 9.4, 10.2, 11, 11.7): k.balken((H2, b, zm(H2) - .1), (U - .1, b, zm(U) - .07), .07, ALT2, 1, 0)
for a in [16.4 + i * .7 for i in range(6)]: k.balken((a, -1.0, zw(-1.0) - .1), (a, -1.82, zw(-1.82) - .07), .07, ALT2, 1, 0)
for a in [9.8 + i * .75 for i in range(14)]: k.balken((a, 9.0, zw(9.0) - .1), (a, 9.82, zw(9.82) - .07), .07, ALT2, 1, 0)
for s in (-1, 1):
    for a in (3, 6, 8.7): k.balken((s * a, -2.05, zm(a) - .13), (s * a, .1, zm(a) - .13), .1, ALT2, 2, 0); k.balken((s * a, 11, zm(a) - .13), (s * a, 11.95, zm(a) - .13), .1, ALT2, 2, 0)
for b in (1, 4, 7): k.balken((19, b, zw(b) - .13), (20.05, b, zw(b) - .13), .1, ALT2, 1, 0)
for a in (12, 16): k.flach([(a + d, b, z) for d in (-.1, .1) for b, z in ((-1.1, ZE - .1), (-1.1, zd(12)), (b2 + .1, zd(12)))], [[0, 1, 2], [5, 4, 3], [0, 2, 5, 3], [1, 4, 5, 2], [0, 3, 4, 1]], WOOD)
for b in (-1.9, 9.9): zapfen(k, (9.4 if b > 0 else 16.7, b, zw(b)), (20, b, zw(b)), 26 if b > 0 else 12)
zapfen(k, (-U, -2, zm(U)), (-U, 11.9, zm(U)), 44); zapfen(k, (U, 8.6, zm(U)), (U, 11.9, zm(U)), 11)

# ================= Balkone =================
def bretter(a0, a1, b0, b1, z, laengs=True):
    """Dielenboden mit Fugen"""
    n = round(((b1 - b0) if laengs else (a1 - a0)) / .27)
    for i in range(n): p, q = i / n, (i + 1) / n; c = (LWOOD, '#ad7a49', '#a87545')[q_.randrange(3)]; k.box(a0, a1, b0 + (b1 - b0) * p + .005, b0 + (b1 - b0) * q - .005, z - .07, z, c) if laengs else k.box(a0 + (a1 - a0) * p + .005, a0 + (a1 - a0) * q - .005, b0, b1, z - .07, z, c)
def kasten(a0, a1, y, z):
    """Blumenkasten mit Tannengrün, Beeren und Lichtern"""
    k.box(a0, a1, y - .24, y - .03, z, z + .18, DWOOD); n = max(2, int((a1 - a0) / .13)); schneewulst(k, a0 + .03, a1 - .03, y - .13, z + .15, .09, .06)
    for i in range(n):
        x = a0 + (i + .5) * (a1 - a0) / n; k.rod((x, y - .14, z + .14), (x + q_.uniform(-.07, .07), y - .2 - .06 * (i % 3), z + .3 + .1 * (i % 2)), .075, ('#1f5c3c', '#2a6e48', '#18492f')[i % 3], 6, .004, deckel=False)
        k.ball((x, y - .27, z + .16 + .07 * (i % 3)), .03, RED if i % 3 else '#ffd98a', 0 if i % 3 else 1, 6)
bretter(-6.95, 8.8, -1.45, -.1, OGZ + .035); k.box(-6.95, 8.8, -1.45, -1.33, OGZ - .16, OGZ + .0, ALT2); schnitz(k, -6.95, 8.8, -1.4, OGZ + .04); [kasten(a, a + 1.9, -1.43, OGZ + .72) for a in (-6.2, -3.4, 1.6, 4.2, 6.7)]
for a in (-6.9, 8.75): schnitz(k, .1, 1.3, 0, OGZ + .04, L=T(a, 0) @ RZ(-90))
for a in (-6.7, -4.5, -1.3, .9, 3.5, 6.0, 8.5):                                # geschnitzte Konsolen
    P = [(0, OGZ - .06), (1.35, OGZ - .06), (1.35, OGZ - .2), (1.2, OGZ - .27), (.95, OGZ - .25), (.62, OGZ - .36), (.45, OGZ - .55), (.3, OGZ - .62), (.14, OGZ - .9), (0, OGZ - .9)]; k.prism([(p, q) for p, q in P], -.08, .08, ALT2, L=T(a, 0) @ RZ(-90))
bretter(12, 16, -2.15, -1.1, OGZ + .04); schnitz(k, 12, 16, -2.1, OGZ + .04, .85); kasten(12.1, 15.9, -2.13, OGZ + .62); [k.balken((a, -2.0, OGZ - .1), (a, -1.0, OGZ - .85), .08, ALT2, 2, .01) for a in (12.3, 14, 15.7)]; [schnitz(k, 1.1, 2.08, 0, OGZ + .04, .85, T(a, 0) @ RZ(-90)) for a in (12.02, 15.98)]

# ================= Erkerturm =================
def achteck(r, z0, z1, col, r1=None, **kw): k.rod((*EC, z0), (*EC, z1), r, col, 8, r1, **kw)
for i in range(8):
    p, q = EV[(i + 1) % 8], EV[i]; m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); aus = not (m[0] > -8.9 and m[1] > .1); L, ln = wandrahmen(q, p); fe = aus and (m[0] < -8.9 or m[1] < 0)      # Umlauf so, dass außen rechts liegt
    for z0, z1, op, holz in ((0, OGZ, (.22, ln - .22, 1.25, 2.35, True), 0), (OGZ, 7.35, (.24, ln - .24, 3.85, 5.0, True), 1)):
        if not aus and not holz: continue
        ops = [op] if fe else []
        for u0, u1, v0, v1 in felder(ln, lambda u: z1, z0, ops, [z0 + .3 * j for j in range(1, 16)]):
            if holz: f = .03 if v1 - v0 > .1 else .008; k.add([(u, y, v) for v, y in ((v0, .02), (v0 + f, 0), (v1 - f, 0), (v1, .02)) for u in (u0, u1)], [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6)], BRAUN[q_.randrange(4)], M=L, faser=1)
            else: k.kind = .9; k.add([(u0, 0, v0), (u1, 0, v0), (u1, 0, v1), (u0, 0, v1)], [(0, 1, 2, 3)], putzton, M=L, noise=0); k.kind = None
        for o in ops: fenster(L, *o[:4], .16, bool(holz))
    if aus:
        k.box(.06, ln - .06, -.035, .0, 3.12, 3.66, ROST, L=L); k.box(.14, ln - .14, -.05, -.03, 3.2, 3.58, OCKER, L=L); m = ln / 2; k.prism([(m + math.cos(j * math.pi / 4) * (.14 if j % 2 else .07), 3.39 + math.sin(j * math.pi / 4) * (.14 if j % 2 else .07)) for j in range(8)], -.06, -.045, CREAM, L=L)
    fenster(L @ T(0, -.06), .28, ln - .28, 6.62, 7.12, .1, True)
achteck(ER + .06, -.6, .26, STONE); [(k.box(-7.38, -7.22, -.31, .02, z0, z1, c), k.box(-9.31, -9.0, 1.62, 1.78, z0, z1, c)) for z0, z1, c in ((0, OGZ, PUTZ), (OGZ, OG, WOOD))]; achteck(ER + .1, OGZ - .1, OGZ + .1, ALT2); achteck(ER + .1, 7.3, 7.42, ALT2)
achteck(2.1, 7.4, 9.0, SCHI, 1.0); achteck(1.0, 9.0, 11.3, SCHI, .04)
def haube(prof):
    vs = [(EC[0] + math.cos(math.pi / 8 + (i + j * .5) * math.pi / 8) * r, EC[1] + math.sin(math.pi / 8 + (i + j * .5) * math.pi / 8) * r, z) for j, (r, z) in enumerate([(r, z) for r, z in prof]) for i in range(16)]
    k.add(vs, [f for j in range(len(prof) - 1) for i in range(16) for f in ((j * 16 + i, j * 16 + (i + 1) % 16, (j + 1) * 16 + i), (j * 16 + (i + 1) % 16, (j + 1) * 16 + (i + 1) % 16, (j + 1) * 16 + i))], SNOW, smooth=True, noise=0)
haube([(1.76, 7.86), (1.8, 7.95), (1.72, 8.08), (1.45, 8.4), (1.12, 9.0), (.86, 9.55), (.58, 10.2), (.3, 10.8), (.06, 11.35)])
k.rod((*EC, 11.2), (*EC, 12.1), .03, MESS, 6); k.ball((*EC, 11.75), .12, MESS); k.prism([(EC[0] + x, z) for x, z in ((-.28, 12.02), (.1, 12.0), (.2, 11.92), (.34, 12.0), (.46, 12.16), (.3, 12.12), (.1, 12.2), (-.05, 12.36), (-.12, 12.2), (-.22, 12.14))], EC[1] - .015, EC[1] + .015, MESS)
zapfen(k, (EC[0] - 1.6, EC[1] - 1.1, 7.42), (EC[0] + 1.2, EC[1] - 1.75, 7.42), 8)

# ================= Dachreiter, Kamine =================
G0 = (0, 1.65, FI + 1.72); k.box(-.75, .75, .9, 2.4, FI - .5, FI + .75, WOOD); [k.box(a - .08, a + .08, b - .08, b + .08, FI + .75, FI + 1.95, DWOOD) for a in (-.65, .65) for b in (1.0, 2.3)]; k.box(-.82, .82, .83, 2.47, FI + .7, FI + .82, LWOOD); schneewulst(k, -.8, .8, .9, FI + .81, .07, .07); k.box(-.7, .7, 1.59, 1.71, FI + 1.74, FI + 1.86, DWOOD)
k.rod((0, 1.65, FI + 1.93), (0, 1.65, FI + 2.5), 1.28, '#8a2f2c', 4, .82); k.rod((0, 1.65, FI + 2.5), (0, 1.65, FI + 3.7), .82, '#8a2f2c', 4, .03)
k.add([(math.cos(math.pi / 4 + i * math.pi / 4) * r * (1 if i % 2 == 0 else .74), 1.65 + math.sin(math.pi / 4 + i * math.pi / 4) * r * (1 if i % 2 == 0 else .74), FI + z) for r, z in ((1.2, 2.06), (1.16, 2.18), (.86, 2.55), (.45, 3.1), (.03, 3.78)) for i in range(8)], [(j * 8 + i, j * 8 + (i + 1) % 8, (j + 1) * 8 + (i + 1) % 8, (j + 1) * 8 + i) for j in range(4) for i in range(8)], SNOW, smooth=True, noise=0); k.ball((0, 1.65, FI + 3.88), .15, '#ffd23d', 1)
gl = K(); gl.lathe([(0, -.05), (.12, -.05), (.16, -.12), (.18, -.32), (.24, -.44), (.33, -.52), (.3, -.52), (.19, -.42), (0, -.12)][::-1], GOLD, seg=20, M=T(*G0)); gl.rod(G0, (0, 1.65, FI + 1.24), .02, DARK, 6); gl.ball((0, 1.65, FI + 1.2), .06, DARK); gl.fertig('glocke', G0, 40)
KAMINE = ((-3.05, 5.4, 6.2, FI + .5), (11.3, 8.3, OGZ + 2, 7.7), (16.5, 8.4, OGZ + 2, 7.5))
for a, b, z0, z1 in KAMINE:
    n = round((z1 - z0) / .3)
    for i in range(n):
        for j in range(3): vs, fs = round_box((1.0 if j == 1 else .98, .32, .29), .05, 1, 1, 0, .02); k.add(vs, fs, (STONE, STONE2, '#a19d98')[(i + j) % 3], smooth=True, M=T(a, b - .33 + j * .33, z0 + .15 + i * (z1 - z0) / n), noise=.2)
    k.box(a - .58, a + .58, b - .58, b + .58, z1, z1 + .12, STONE2); vs, fs = round_box((1.12, 1.12, .24), .1, 2, 2, .02); k.add(vs, fs, SNOW, smooth=True, M=T(a, b, z1 + .22), noise=0)

# ================= Söller West (Rutsche) und Ost (Fernrohr) =================
for a0, a1, b0, b1 in ((-11.4, -9.12, 3.0, 8.2), (19.13, 22.4, 1.0, 6.5)):
    f = -1 if a0 < 0 else 1; au = a0 if a0 < 0 else a1; bretter(a0, a1, b0, b1, OGZ, False); k.box(au - .06, au + .06, b0, b1, OGZ - .22, OGZ - .04, ALT2); k.box(a0, a1, b0, b0 + .14, OGZ - .22, OGZ - .06, ALT2); k.box(a0, a1, b1 - .14, b1, OGZ - .22, OGZ - .06, ALT2)
    for b in (b0 + .15, (b0 + b1) / 2, b1 - .15):
        x = au - .15 * f; k.balken((x, b, -.4), (x, b, OGZ - .16), .11, ALT2, 3, .03); k.balken((x, b, 1.9), (x - .95 * f, b, OGZ - .2), .07, ALT2, 2, .01); vs, fs = round_box((.42, .42, .3), .08, 1, 1, 0, .03); k.add(vs, fs, STONE, smooth=True, M=T(x, b, .02))
    for b in (b0 + .3, b1 - .3): k.balken((au - .15 * f, b + (.7 if b < 4.5 else -.7), OGZ - .2), (au - .15 * f, b, 2.0), .06, ALT2, 1, 0)
schnitz(k, -11.4, -9.15, 3.05, OGZ); schnitz(k, -11.4, -9.15, 8.15, OGZ); schnitz(k, 3.0, 4.95, 0, OGZ, L=T(-11.35, 0) @ RZ(90)); schnitz(k, 6.25, 8.2, 0, OGZ, L=T(-11.35, 0) @ RZ(90)); schnitz(k, 19.15, 22.4, 1.055, OGZ); schnitz(k, 19.15, 22.4, 6.445, OGZ); schnitz(k, 1.0, 6.5, 0, OGZ, L=T(22.335, 0) @ RZ(90))
for b in (4.95, 6.25): k.box(-11.45, -11.25, b - .1, b + .1, OGZ, OGZ + 1.25, DWOOD); k.ball((-11.35, b, OGZ + 1.32), .1, GOLD)

# ================= Schild, Bilder, Kleinkram =================
k.box(-2.9, 2.5, -1.62, -1.52, 2.3, 2.88, '#3a2414'); k.box(-2.98, 2.58, -1.6, -1.5, 2.23, 2.96, GOLD); k.text('Berggasthof Gipfelgaudi', T(-.2, -1.63, 2.6) @ AUF, .4, '#ffe9b8', .02, 1); [k.tube([(a, -1.45, 2.96), (a, -1.5, 3.05)], .02, DARK) for a in (-2.4, 2.0)]
L = T(19.0, 4.15, 1.75) @ RZ(90)
def kreis(r, y, col): k.prism([(math.cos(i * math.pi / 20) * r, math.sin(i * math.pi / 20) * r) for i in range(40)], y - .01, y, col, L=L)
kreis(1.14, 0, ROST); kreis(1.03, -.008, OCKER); kreis(.92, -.016, '#7fa6c4'); k.prism([(-.86, -.22), (-.55, .2), (-.4, .42), (-.27, .22), (-.12, .08), (.05, .34), (.22, .55), (.4, .3), (.62, .1), (.86, -.22)], -.034, -.025, '#e9edf5', L=L); k.prism([(-.86, -.24), (.86, -.24), (.78, -.46), (.55, -.72), (.2, -.89), (-.2, -.89), (-.55, -.72), (-.78, -.46)], -.04, -.025, '#4d7a55', L=L)
for x in (-.5, .1, .48): [k.prism([(x - .15 + j * .03, -.4 + j * .16), (x + .15 - j * .03, -.4 + j * .16), (x, -.16 + j * .16)], -.055, -.038, '#1f5c3c', L=L) for j in range(3)]
k.prism([(.5 + math.cos(i * math.pi / 8) * .12, .56 + math.sin(i * math.pi / 8) * .12) for i in range(16)], -.036, -.025, '#ffd98a', L=L)
holzstoss(k, 15.0, 18.8, -1.62, -1.12, .02, 1.0); holzstoss(k, -9.75, -9.2, 6.2, 10.6, .02, 1.6); k.box(-9.9, -9.13, 6.1, 10.7, 1.6, 1.66, SCHI, L=T(0, 0)); schneewulst(k, 6.12, 10.68, 0, 1.65, .34, .13, T(-9.52, 0) @ RZ(90)); schneewulst(k, 15.0, 18.8, -1.36, 1.0, .26, .1)
k.box(9.6, 11.9, -1.55, -1.14, .37, .43, LWOOD); k.box(9.6, 11.9, -1.16, -1.1, .55, .9, LWOOD); [k.box(a - .05, a + .05, -1.5, -1.12, 0, .37, ALT2) for a in (9.9, 11.6)]
for a in (12.5, 12.95): k.lathe([(0, 0), (.15, 0), (.165, .04), (.165, .46), (.1, .62), (.1, .7), (.125, .72), (.125, .76), (0, .78)], '#9aa3b4', seg=14, M=T(a, -1.4, 0)); [k.tube([(a + s * .1, -1.4, .66), (a + s * .19, -1.4, .62), (a + s * .16, -1.4, .48)], .014, '#7d8698') for s in (-1, 1)]
schlitten(k, T(14.1, -1.5, .0) @ RZ(80))
def kette(P, n, durch, farben=('#ffd98a',), r=.045):
    for a, b in zip(P, P[1:]):
        a, b = Vector(a), Vector(b); Q = [a.lerp(b, i / n) - Vector((0, 0, math.sin(math.pi * i / n) * durch)) for i in range(n + 1)]; k.tube(Q, .009, DARK, seg=3, caps=False)
        for i in range(n): k.ball(Q[i] - Vector((0, 0, .06)), r, farben[i % len(farben)], 1, 6)
kette([(-U, -2.2, zm(U) - .3), (0, -2.2, FI - .28), (U, -2.2, zm(U) - .3)], 26, .03); kette([(16.7, -2.0, 3.75), (20.1, -2.0, 3.75)], 10, .03); kette([(11.3, -2.0, 4.95), (14, -2.0, 6.45), (16.7, -2.0, 4.95)], 10, .03); kette([(22.4, 1.05, 4.0), (22.4, 6.45, 4.0)], 12, .06); kette([(-11.4, 3.05, 4.0), (-11.4, 4.95, 4.2)], 6, .05)
LAMPEN = ((-6.8, -.3, 2.4), (-1.15, -.3, 2.05), (.75, -.3, 2.05), (6.0, -.3, 2.4), (12.05, -1.3, 2.4), (16.6, -1.3, 2.4), (19.4, 3.0, 4.75), (-9.4, 4.3, 4.75), (-1.15, -.4, 4.75), (.75, -.4, 4.75))       # Wandlaternen
for a, b, z in LAMPEN:
    w = (-9.02 if a < -9.2 else 19.1 if a > 19 else a), (b if abs(a) > 9.2 and (a > 19 or a < -9.2) else (-1 if a > 9 else -.12 if z > 3 else 0)); k.tube([(w[0], w[1], z + .1), ((a + w[0]) / 2, (b + w[1]) / 2, z + .32), (a, b, z + .3)], .015, DARK, seg=5)
    k.lathe([(.12, .22), (.1, .26), (.03, .32), (0, .33)], DARK, seg=6, M=T(a, b, z), smooth=False); k.cyl((a, b, z + .1), .07, .2, '#ffd08a', 'glow', 6, noise=0); k.cyl((a, b, z - .02), .085, .03, DARK, seg=6)
haus = k.fertig('haus')

# ================= Lichtschein auf den Wänden (additiv) =================
s = K()
def schein(L, rx, rz, kraft=.35, oben=1.0, farbe='#ff9a3c'):
    n, m = 20, 4; vs = [(0, 0, 0)]; cs = [kraft]
    for j in range(1, m + 1):
        for i in range(n): t = i / n * math.tau; f = j / m; vs.append((math.cos(t) * rx * f, 0, math.sin(t) * rz * f * (oben if math.sin(t) > 0 else 1))); cs.append(kraft * (1 - f) ** 1.7)
    P = [L @ Vector(v) for v in vs]; co = C(farbe); ix = {tuple(p): c for p, c in zip(P, cs)}
    s.add(P, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + j * n + i, 1 + (j + 1) * n + i, 1 + (j + 1) * n + (i + 1) % n, 1 + j * n + (i + 1) % n) for j in range(m - 1) for i in range(n)], lambda p: tuple(q * ix.get(tuple(p), 0) for q in co), 'schein', noise=0)
V = lambda a, z, b=0: T(a, b - .032, z)   # vor der Malerei (bis 2,4 cm), sonst flackert beides
for a in (-6.8, 6.0): schein(V(a, 2.3), 1.7, 2.0, .5, .3)
schein(V(-.2, 1.9), 1.5, 1.8, .5, .5)
for a in (12.05, 16.6): schein(V(a, 2.3, -1), 1.9, 2.1, .5, .3)
schein(V(-.2, 4.8, -.14), 2.4, 1.8, .4, .6); schein(V(-4.4, 4.4, -.14), 1.9, 1.3, .25); schein(V(5, 4.4, -.14), 2.6, 1.3, .25); schein(V(0, 7.6, -.14), 3.2, 1.6, .35); schein(V(14, 4.7, -1.13), 1.7, 1.2, .35); schein(T(19.14, 3.4, 4.6) @ RZ(90), 2.0, 1.5, .5); schein(T(-9.2, 5.0, 4.6) @ RZ(-90), 2.0, 1.5, .45)
for x, y, z, r in ((-6.8, -.9, .035, 1.6), (6.0, -.9, .035, 1.6), (12.05, -2.0, .035, 1.7), (16.6, -2.3, .035, 1.6)): schein(T(x, y, z) @ R(90, 'X'), r, r, .28)
s.fertig('schein', winkel=0)

# ================= Fernrohr =================
FP = (21.5, 1.75, OGZ + 1.33); d = K(); D = T(21.5, 1.75, OGZ)
for t in (.5, 2.6, 4.7): d.rod(D @ Vector((math.cos(t) * .38, math.sin(t) * .38, 0)), D @ Vector((0, 0, 1.2)), .028, ALT2, 8); d.ball(D @ Vector((math.cos(t) * .38, math.sin(t) * .38, .03)), .04, MESS)
d.cyl((21.5, 1.75, OGZ + 1.24), .05, .14, DARK); d.ring((21.5, 1.75, OGZ + .55), .22, .012, MESS, 12); d.fertig('fernrohrfuss', D.translation)
d = K(); d.lathe([(0, -.36), (.045, -.36), (.055, -.34), (.05, -.3), (.05, .02), (.062, .03), (.062, .06), (.07, .07), (.075, .42), (.09, .44), (.095, .62), (.105, .64), (.105, .67), (.085, .67), (.08, .62), (0, .62)], MESS, seg=18, M=T(*FP) @ R(90, 'X')); d.lathe([(0, .625), (.08, .625)], '#9fc4e8', seg=14, M=T(*FP) @ R(90, 'X'), smooth=False); [d.lathe([(r, z), (r + .006, z + .01), (r, z + .02)], DARK, seg=16, M=T(*FP) @ R(90, 'X')) for r, z in ((.052, -.2), (.072, .2))]; d.fertig('fernrohr', FP, 40)

# ================= Reifenrutsche: Holztrog mit Schnee, Auslauf mit Schneewall =================
P = rutschbahn(); r = K(); N_ = len(P); rows = []; schnee = []; HB = .78
for i, p in enumerate(P):
    t = P[min(N_ - 1, i + 1)] - P[max(0, i - 1)]; n = Vector((-t.y, t.x, 0)).normalized(); e = min(1, (N_ - 1 - i) / 8 + .12); at = lambda q, h: p + n * q * HB + Vector((0, 0, h))
    rows.append([at(q, h) for q, h in ((-1.14, .5 * e), (-1.0, .5 * e), (-.95, -.02), (.95, -.02), (1.0, .5 * e), (1.14, .5 * e), (1.14, -.14), (-1.14, -.14))]); schnee.append([at(q, h + .012 * noise.noise(p * 2 + Vector((q, 0, 0)))) for q, h in ((-.99, .4 * e), (-.9, .22 * e), (-.7, .09), (-.4, .045), (0, .035), (.4, .045), (.7, .09), (.9, .22 * e), (.99, .4 * e))])
    if i % 5 == 2 and p.z > .45:
        for q in (-.95, .95): w = p + n * q * HB; r.balken((w.x, w.y, -.5), (w.x, w.y, p.z - .1), .08, ALT2, 2, .01)
        if p.z > 1: a, b = p - n * .74, p + n * .74; r.balken((a.x, a.y, .2), (b.x, b.y, p.z - .25), .05, ALT2, 1, 0)
        r.box(-.95, .95, -.07, .07, -.24, -.12, ALT2, L=T(*p) @ Matrix.Rotation(math.atan2(n.y, n.x), 4, 'Z'))
for i in range(N_ - 1):                                                        # Bretterwände: je Abschnitt ein eigener Ton
    a, b = rows[i], rows[i + 1]; r.add(a + b, [(j, 8 + j, 8 + (j + 1) % 8, (j + 1) % 8) for j in range(8)], (ALT2, WOOD, SCHI)[i % 3], noise=.15, faser=2)
r.add(rows[0], [tuple(range(8))], ALT2); r.loft([q[::-1] for q in schnee], '#d6e4ff', closed=False, noise=0)
for q in (-1.07, 1.07):                                                        # Schnee auf den Rändern
    Q = [[p + Vector((0, 0, 0)) for p in (a[0].lerp(a[1], .1), a[0].lerp(a[1], .5) + Vector((0, 0, .07)), a[0].lerp(a[1], .9))] if q < 0 else [a[4].lerp(a[5], .1), a[4].lerp(a[5], .5) + Vector((0, 0, .07)), a[4].lerp(a[5], .9)] for a in rows]; r.loft(Q, SNOW, closed=False, noise=0)
AX, ay = -12.8, lambda z: -326.6 - z
r.add([(AX + q * 1.45, ay(z), .035 + .01 * (abs(q) < .9) if z > -316.4 else -.7) for z in (-316.7, -316.3, -315, -314, -313, -312.2, -311.4) for q in (-1, -.5, 0, .5, 1)], [(j * 5 + i, j * 5 + i + 1, (j + 1) * 5 + i + 1, (j + 1) * 5 + i)[::-1] for j in range(6) for i in range(4)], '#d6e4ff', smooth=True, noise=0)
W = [(AX - 1.75, ay(-316.4)), (AX - 1.8, ay(-314.5))] + [(AX - math.cos(math.pi * i / 8) * 1.8, ay(-312.5) - math.sin(math.pi * i / 8) * 1.7) for i in range(9)] + [(AX + 1.8, ay(-314.5)), (AX + 1.75, ay(-316.4))]; W = curve(W, 3); rows = []
for i, w in enumerate(W):
    a, b = Vector(W[max(0, i - 1)]), Vector(W[min(len(W) - 1, i + 1)]); n = Vector((-(b - a).y, (b - a).x)).normalized(); f = min(1, .25 + min(i, len(W) - 1 - i) / 7) * (1 + .22 * noise.noise(Vector((*w, 2)))); rows.append([Vector((w[0] + n.x * q * .6 * f, w[1] + n.y * q * .6 * f, h * f - .03 if h >= 0 else h)) for q, h in ((-1.35, -.8), (-1, 0), (-.82, .2), (-.5, .42), (0, .56), (.5, .42), (.82, .2), (1, 0), (1.35, -.8))])      # Fuß weit nach unten: das Gelände fällt hier ab
r.loft([q[::-1] for q in rows], SNOW, closed=False, noise=0); [r.add(q, [list(range(9)), list(range(9))[::-1]], SNOW, noise=0) for q in (rows[0], rows[-1])]; r.fertig('rutsche', winkel=50)
REIF = ('#ff7a2a', '#ffd23d', '#e5484d', '#3dd6ff')
def reifen(z, col, name=None, c=(-10.8, 7.6)):
    t = K(); o = Vector((c[0], c[1], z)); t.ring(o, .36, .15, col, 26, k=10); [t.tube([o + Vector((math.cos(a) * .2, math.sin(a) * .2, .1)), o + Vector((math.cos(a) * .36, math.sin(a) * .36, .165)), o + Vector((math.cos(a) * .52, math.sin(a) * .52, .1))], .022, CREAM, seg=6) for a in (0, 1.57, 3.14, 4.71)]; t.cyl(o + Vector((0, 0, -.09)), .3, .04, DARK, seg=14); return t
st = K()
for i in range(3): t = reifen(OGZ + .15 + i * .29, REIF[i]); o = len(st.v); st.v += t.v; st.c += t.c; st.s += t.s; st.f += [[q + o for q in f] for f in t.f]; st.m += t.m; st.mats = t.mats
st.fertig('reifenstapel'); reifen(OGZ + .15, REIF[3], c=(-10.9, 5.6)).fertig('reifen', (-10.9, 5.6, OGZ))

# ================= Fernstufe =================
f = K(); EX = K()
def fw(a, b, z0, z1, col, fen=(), v=(1.0, 2.1), w=1.05):
    L, ln = wandrahmen(a, b); f.add([(0, 0, z0), (ln, 0, z0), (ln, 0, z1), (0, 0, z1)], [(0, 1, 2, 3)], col, M=L, noise=0)
    for c in fen: f.add([(c - w / 2, -.03, v[0]), (c + w / 2, -.03, v[0]), (c + w / 2, -.03, v[1]), (c - w / 2, -.03, v[1])], [(0, 1, 2, 3)], '#ffb95a', 'glow', M=L, noise=0)
fw((9, 0), (9, -1), -.5, OGZ, PUTZ); fw((9, -.12), (9, -1.1), OGZ, ZE, WOOD); fw((-9, 0), (9, 0), -.5, OGZ, PUTZ, [c + 9 for c in FV] + [8.8]); fw((9, -1), (19, -1), -.5, OGZ, PUTZ, [c - 9 for c in FQ]); fw((19, -1), (19, 9), -.5, OGZ, PUTZ, [2.2, 7.4], (1.3, 2.3)); fw((19, 9), (9, 9), -.5, OGZ, PUTZ); fw((9, 11), (-9, 11), -.5, OGZ, PUTZ); fw((-9, 11), (-9, 0), -.5, OGZ, PUTZ); fw((9, 9), (9, 11), -.5, OGZ, PUTZ)
fw((-H2, -.12), (H2, -.12), OGZ, OG, WOOD, [c + H2 for c in FO] + [H2 - .2], (3.85, 5.1)); fw((H2, -.12), (H2, 11.12), OGZ, OG, WOOD); fw((H2, 11.12), (-H2, 11.12), OGZ, OG, WOOD, [3.5, 13.1], (3.85, 5)); fw((-H2, 11.12), (-H2, -.12), OGZ, OG, SCHI, [5.8], (3.05, 5.1)); fw((9, -1.1), (19.1, -1.1), OGZ, ZE, WOOD); fw((19.1, 9.1), (9, 9.1), OGZ, ZE, WOOD); fw((19.1, -1.1), (19.1, 9.1), OGZ, ZE, WOOD, [2.4, 5, 7.7], (3.6, 4.8))
for y, d in ((-.12, 1), (11.12, -1)): f.add([(-d * H2, y, OG), (d * H2, y, OG), (0, y, FI)], [(0, 1, 2)], WOOD, noise=0)
f.add([(19.1, -1.1, ZE), (19.1, 9.1, ZE), (19.1, 4, zw(4))], [(0, 1, 2)], WOOD, noise=0); f.add([(12, -1.1, OGZ), (16, -1.1, OGZ), (16, -1.1, zd(16)), (14, -1.1, zd(14)), (12, -1.1, zd(12))], [(0, 1, 2, 3, 4)], WOOD, noise=0)
for c, w, z0, z1, y in ((-3, .45, 7.1, 8.25, -.16), (0, .55, 6.4, 8.3, -.16), (3, .45, 7.1, 8.25, -.16), (12.8, .4, 3.8, 4.9, -1.14), (14, .5, 3.5, 5, -1.14), (15.2, .4, 3.8, 4.9, -1.14)): f.add([(c - w, y, z0), (c + w, y, z0), (c + w, y, z1), (c - w, y, z1)], [(0, 1, 2, 3)], '#ffb95a', 'glow', noise=0)
for Q, zf in (([(0, -2.1), (-U, -2.1), (-U, 12), (0, 12)], fm), ([(0, -2.1), (U, -2.1), (U, 12), (0, 12)], fm), ([(ar, -1.9), (ar, 4), (20.1, 4), (20.1, -1.9)], fq), ([(ar, 4), (ar, 9.9), (20.1, 9.9), (20.1, 4)], fq), (ZL, fd), ([(28 - a, b) for a, b in ZL], fd)): f.platte(Q, zf, 0, .2, SCHI); f.platte(Q, zf, .2, .5, SNOW)
for a0, a1, y0, y1, z in ((-6.95, 8.8, -1.45, -.1, OGZ), (12, 16, -2.15, -1.1, OGZ), (-4.3, 4.3, -1.25, -.12, GB), (-11.4, -9.12, 3, 8.2, OGZ), (19.13, 22.4, 1, 6.5, OGZ)): f.box(a0, a1, y0, y1, z - .12, z + .92, WOOD, ch=0); f.box(a0, a1, y0, y1, z + .92, z + 1.05, SNOW, ch=0)
f.rod((*EC, -.5), (*EC, OGZ), ER, PUTZ, 8, deckel=False); f.rod((*EC, OGZ), (*EC, 7.4), ER, WOOD, 8, deckel=False); f.rod((*EC, 4.0), (*EC, 4.9), ER + .03, '#ffb95a', 8, e=1, deckel=False); f.rod((*EC, 7.4), (*EC, 9), 2.1, SCHI, 8, 1); f.rod((*EC, 7.9), (*EC, 9.05), 1.76, SNOW, 8, 1.1, deckel=False); f.rod((*EC, 9.05), (*EC, 11.4), 1.1, SNOW, 8, .04, deckel=False)
f.box(-.75, .75, .9, 2.4, FI - .5, FI + .8, WOOD, ch=0); f.rod((0, 1.65, FI + .8), (0, 1.65, FI + 1.95), .9, DWOOD, 4); f.rod((0, 1.65, FI + 1.95), (0, 1.65, FI + 3.75), 1.25, SNOW, 4, .03); f.ball((0, 1.65, FI + 3.88), .15, '#ffd23d', 1, 5)
for a, b, z0, z1 in KAMINE: f.box(a - .5, a + .5, b - .5, b + .5, z0, z1, STONE, ch=0); f.box(a - .55, a + .55, b - .55, b + .55, z1, z1 + .3, SNOW, ch=0)
for A, B_, n in (((-U, -2.2, zm(U) - .3), (0, -2.2, FI - .28), 16), ((0, -2.2, FI - .28), (U, -2.2, zm(U) - .3), 16)): [f.ball(Vector(A).lerp(Vector(B_), (i + .5) / n), .06, '#ffd98a', 1, 4) for i in range(n)]
rows = [[a[0], a[1], a[4], a[5]] for a in [[p + Vector((0, 0, 0)) for p in q] for q in [[P[i] + Vector((-.85, 0, .4)), P[i] + Vector((-.8, 0, .4)), 0 and 0 or P[i], P[i], P[i] + Vector((.8, 0, .4)), P[i] + Vector((.85, 0, .4))] for i in range(0, N_, 6)]]]
f.loft([[p + Vector((0, 0, h)) for p, h in zip(r_, (-.4, 0, 0, -.4))] for r_ in rows], ALT2, closed=True); f.fertig('fern')

report('gasthof')
if os.environ.get('BLEND'): bpy.ops.wm.save_as_mainfile(filepath=os.environ['BLEND'])
export('gasthof')
