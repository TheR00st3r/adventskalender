"""Transfer-Gondel vom Gipfel zum Turmfuß der Skisprungschanze (public/js/gondel.js): Kabine mit zwei Schiebetüren, Laufwerk, Gehänge, zwei Stützen, zwei Stationen.
Maße in Metern, Fahrtrichtung -Y (im Spiel +z), Z oben.
Kabine: Ursprung = Seil, Boden 4,0 m darunter, Türseite +X. Eigene Objekte: kabine, tuer_l / tuer_r (schieben entlang Y auf), gehaenge (Ursprung im Drehbolzen:
pendelt mit der Kabine um X), laufwerk (neigt sich mit dem Seil), rolle (Ursprung in der Achse, dreht um X; das Spiel setzt vier davon ins Laufwerk). stuetze_13 / stuetze_12: Ursprung am Boden, Zahl = Seilhöhe.
station: Ursprung am Boden mittig, Ausfahrt nach -Y, zwei Spuren x = ±1,7, dazwischen der Mittelsteig, hinten das Deck; station_tal ist dieselbe Station gespiegelt
(Häuschen auf der Schanzenseite). seilrad: Ursprung in der Achse,
auf Seilhöhe bei y = 1,9 der Station, dreht im Spiel um Z. Schilder beschriftet das Spiel.
Aufruf: blender --background --python gondel.py, danach node tools/optimize-models.mjs gondel"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bakekit import *

reset()
RED, DRED, CREAM, GOLD, GREEN, WOOD, DWOOD, STEEL, DARK, SNOW, SEAT, ROOF = (
    '#b3262c', '#7d161d', '#f1e6cf', '#d9a637', '#1f5a41', '#8a5a34', '#5b3820', '#98a1b5', '#363c4d', '#f2f6fd', '#7a2a30', '#a82f2c')
WARM, GLASS, BLUE = '#ffc978', '#a9cfe6', '#2a3a6e'
mat('shine', WARM); mat('glass', '#ffffff', 0.1)
MATS = ('paint', 'glass', 'shine')


class Teil(B):
    """Baukasten mit Quadern, Stangen und Ringen; mat: 0 = Lack (Vertexfarbe), 1 = Glas, 2 = leuchtet"""
    def flat(s, verts, faces, col, mat=0): return s.add(verts, faces, col, MATS[mat])

    def box(s, c, d, col, mat=0, rot=None):
        x, y, z = (k / 2 for k in d); P = [(-x, -y), (x, -y), (x, y), (-x, y)]
        M = T(*c) @ (Matrix.Identity(4) if rot is None else __import__('mathutils').Euler(rot).to_matrix().to_4x4())
        return s.flat([M @ Vector((a, b, h)) for h in (-z, z) for a, b in P], [[3, 2, 1, 0], [4, 5, 6, 7]] + [[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4)], col, mat)

    def rod(s, a, b, r, col, n=8, r2=None, mat=0):
        a, b = Vector(a), Vector(b); q = (b - a).to_track_quat('Z', 'Y'); r2 = r if r2 is None else r2
        vs = [p + q @ Vector((math.cos(k / n * math.tau) * w, math.sin(k / n * math.tau) * w, 0)) for p, w in ((a, r), (b, r2)) for k in range(n)]
        return s.flat(vs, [list(range(n))[::-1], list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)], col, mat)

    def beam(s, a, b, w, col): return s.rod(a, b, w * 0.7071, col, 4)

    def ring(s, c, R, r, col, axis='Z', n=20, k=6):
        A = {'Z': lambda a: (math.cos(a), math.sin(a), 0, 0, 0, 1), 'Y': lambda a: (math.cos(a), 0, math.sin(a), 0, 1, 0)}[axis]; vs = []
        for i in range(n):
            e = A(i / n * math.tau)
            for j in range(k): t = j / k * math.tau; vs.append([c[q] + e[q] * (R + r * math.cos(t)) + e[q + 3] * r * math.sin(t) for q in range(3)])
        fs = [[i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k] for i in range(n) for j in range(k)]
        return s.flat(vs, [f[::-1] for f in fs] if axis == 'Y' else fs, col)

    def blob(s, c, r, col, mat=0):
        """Oktaeder: Birnchen, Beeren"""
        vs = [(c[0] + a * r, c[1] + b * r, c[2] + h * r) for a, b, h in ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))]
        return s.flat(vs, [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]], col, mat)

    def star(s, c, R, d=0.1):
        pts = [((R if i % 2 == 0 else R * 0.42) * math.sin(i * math.pi / 5), (R if i % 2 == 0 else R * 0.42) * math.cos(i * math.pi / 5)) for i in range(10)]
        return s.flat([(c[0] + a, c[1], c[2] + b) for a, b in pts] + [(c[0], c[1] - d, c[2]), (c[0], c[1] + d, c[2])], [[(i + 1) % 10, i, 10] for i in range(10)] + [[i, (i + 1) % 10, 11] for i in range(10)], WARM, 2)

    def fertig(s, name, pivot=(0, 0, 0), smooth=0):
        o = s.obj(name, pivot)
        if smooth: shade_angle(o, smooth)
        return o


# ================= Kabine =================
BO, LEN, WID, RAD = -4.0, 2.6, 1.9, 0.34      # Boden unter dem Seil, Länge, Breite, Eckradius
Z0, ZF, ZT, ZD = BO - 0.16, BO + 0.95, BO + 1.98, BO + 2.16   # Unterkante, Fensterbrüstung, Fensteroberkante, Dachansatz
DOOR = 0.56                                   # halbe Türöffnung


def plan(off, extra=True):
    """Grundriss gegen den Uhrzeigersinn: (x, y, Art der Kante ab hier). off = nach außen versetzt. Arten: tuer, fenster, pfosten"""
    hx, hy, r, out = WID / 2, LEN / 2, RAD, []
    def arc(cx, cy, a0):
        for k in range(5): a = math.radians(a0 + 22.5 * k); out.append([cx + math.cos(a) * (r + off), cy + math.sin(a) * (r + off), 'pfosten'])
    out += [[hx + off, -DOOR, 'tuer'], [hx + off, DOOR, 'pfosten'], [hx + off, DOOR + 0.08, 'fenster']]
    arc(hx - r, hy - r, 0)
    out[-1][2] = 'fenster'                                            # Stirnseite hinten: ein breites Fenster
    arc(-(hx - r), hy - r, 90)
    out[-1][2] = 'fenster'; out += [[-hx - off, 0.05, 'pfosten'], [-hx - off, -0.05, 'fenster']]
    arc(-(hx - r), -(hy - r), 180); out[-1][2] = 'fenster'
    arc(hx - r, -(hy - r), 270); out[-1][2] = 'fenster'; out += [[hx + off, -DOOR - 0.08, 'pfosten']]
    return out


def band(t, z0, z1, o0, o1, col, sorte=('tuer', 'fenster', 'pfosten'), mat=0, innen=False):
    A, B = plan(o0), plan(o1); n = len(A)
    vs = [(a[0], a[1], z0) for a in A] + [(b[0], b[1], z1) for b in B]
    fs = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n) if A[i][2] in sorte]
    t.flat(vs, [f[::-1] for f in fs] if innen else fs, col, mat)


def flaeche(t, z, off, col, oben=True):
    A = plan(off); f = list(range(len(A))); t.flat([(a[0], a[1], z) for a in A], [f if oben else f[::-1]], col)


k = Teil(); W = 0.05; ohne = ('fenster', 'pfosten')
flaeche(k, Z0, -0.1, DARK, False); band(k, Z0, BO - 0.04, -0.1, 0.0, DARK)                       # Unterschale
band(k, BO - 0.04, BO + 0.04, 0.0, 0.03, GOLD); band(k, BO + 0.04, BO + 0.05, 0.03, 0.0, GOLD)  # Zierleiste unten (läuft unter der Tür als Schwelle durch)
band(k, BO + 0.05, ZF - 0.05, 0.0, 0.0, RED, ohne)
band(k, ZF - 0.05, ZF - 0.05, 0.0, 0.03, GOLD, ohne); band(k, ZF - 0.05, ZF + 0.02, 0.03, 0.03, GOLD, ohne); band(k, ZF + 0.02, ZF + 0.02, 0.03, -W, GOLD, ohne)
band(k, ZF + 0.02, ZT, 0.0, 0.0, CREAM, ('pfosten',)); band(k, ZF + 0.02, ZT, -W, -W, CREAM, ('pfosten',), innen=True)
band(k, ZF + 0.02, ZT, -0.02, -0.02, GLASS, ('fenster',), 1)
band(k, ZT, ZT, -W, 0.0, CREAM); band(k, ZT, ZD, 0.0, 0.0, CREAM); band(k, ZT, ZD, -W, -W, CREAM, innen=True)   # Fenstersturz
band(k, BO + 0.02, ZF + 0.02, -W, -W, WOOD, ohne, innen=True); flaeche(k, BO + 0.05, -W, DWOOD)                 # Täfelung, Boden
for s in (-1, 1):                                                                               # Leibungen der Türöffnung und Pfostenflanken
    k.box((WID / 2 - W / 2, s * (DOOR - 0.003), (BO + 0.05 + ZT) / 2), (W + 0.012, 0.016, ZT - BO - 0.06), CREAM)   # steht rundum etwas vor, sonst läge sie in Wand und Täfelung
k.box((WID / 2 - W / 2 + 0.003, 0, BO + 0.013), (W + 0.012, 2 * DOOR - 0.03, 0.066), STEEL)            # Trittschwelle: schließt die Lücke zwischen Boden und Zierleiste
flaeche(k, ZD - 0.02, -W, CREAM, False)                                                          # Decke
# Dach: Traufe, gewölbt, darauf Schnee
band(k, ZD, ZD, 0.0, 0.1, GREEN); band(k, ZD, ZD + 0.07, 0.1, 0.1, GREEN); band(k, ZD + 0.07, ZD + 0.17, 0.1, -0.12, GREEN); flaeche(k, ZD + 0.17, -0.12, GREEN)
band(k, ZD + 0.1, ZD + 0.17, 0.03, 0.0, SNOW); band(k, ZD + 0.17, ZD + 0.26, 0.0, -0.18, SNOW); flaeche(k, ZD + 0.26, -0.18, SNOW)
# Bänke an den Stirnseiten, Haltestange, Deckenlampe
for s in (-1, 1):
    k.box((0, s * 0.98, BO + 0.42), (1.36, 0.4, 0.07), SEAT); k.box((0, s * 0.98, BO + 0.22), (1.2, 0.3, 0.34), DWOOD)
k.rod((-0.62, -0.75, BO + 1.93), (-0.62, 0.75, BO + 1.93), 0.018, GOLD, 6)
k.box((0, 0, ZD - 0.06), (0.26, 0.26, 0.07), WARM, 2)
# Lichterkette unter der Traufe, Kränze an beiden Stirnseiten
P = plan(0.075)
for i in range(len(P)):
    a, b = P[i], P[(i + 1) % len(P)]; L = math.hypot(b[0] - a[0], b[1] - a[1]); m = max(1, round(L / 0.24))
    if L < 0.1: m = 1 if i % 2 else 0
    for j in range(m): t = (j + 0.5) / m; k.blob((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ZD - 0.05), 0.032, WARM, 2)
for s in (-1, 1):
    y = s * (LEN / 2 + 0.05); k.ring((0, y, BO + 0.5), 0.2, 0.055, GREEN, 'Y', 14, 5)
    for i in range(5): a = i / 5 * math.tau + 0.3; k.blob((math.cos(a) * 0.2, y + s * 0.05, BO + 0.5 + math.sin(a) * 0.2), 0.026, RED)
    for q in (-1, 1): k.box((q * 0.07, y + s * 0.05, BO + 0.32), (0.13, 0.04, 0.09), GOLD, rot=(0, q * 0.45, 0))
kabine = k.fertig('kabine', smooth=35)

# Türen: zwei Schiebeblätter außen vor der Wand, Ursprung in der Mitte der Unterkante; öffnen mit +/- 0,56 m entlang Y
tueren = []
for s, n in ((-1, 'tuer_l'), (1, 'tuer_r')):
    t = Teil(); x, y0, w, h0, h1 = WID / 2 + 0.055, s * (DOOR + 0.045) / 2, DOOR + 0.045, BO + 0.06, ZT + 0.03; d = 0.04
    t.box((x, y0, (h0 + ZF) / 2), (d, w, ZF - h0), RED); t.box((x, y0, ZF + 0.02), (d + 0.02, w, 0.05), GOLD)
    for q in (-1, 1): t.box((x, y0 + q * (w / 2 - 0.035), (ZF + h1) / 2 + 0.02), (d, 0.07, h1 - ZF - 0.04), CREAM)
    t.box((x, y0, h1 - 0.04), (d, w, 0.08), CREAM); t.flat([(x, y0 - w / 2 + 0.07, ZF + 0.04), (x, y0 + w / 2 - 0.07, ZF + 0.04), (x, y0 + w / 2 - 0.07, h1 - 0.08), (x, y0 - w / 2 + 0.07, h1 - 0.08)], [[0, 1, 2, 3]], GLASS, 1)
    t.box((x + 0.035, s * 0.07, BO + 1.05), (0.03, 0.03, 0.24), GOLD)
    tueren.append(t.fertig(n, (x, y0, h0)))

# Laufwerk: Träger außen neben dem Seil (Türseite +X zeigt zur Stütze, deshalb -X), vier Rollen auf dem Seil
l = Teil(); RZ = 0.14
l.box((-0.12, 0, RZ + 0.02), (0.07, 1.7, 0.16), DARK)
for y in (-0.7, -0.26, 0.26, 0.7): l.rod((-0.1, y, RZ), (0.072, y, RZ), 0.03, DARK, 6)               # Achsen
l.box((-0.12, 0, RZ + 0.12), (0.11, 1.74, 0.05), SNOW)
laufwerk = l.fertig('laufwerk', smooth=40)
# Rolle: Laufrille für das Seil (halbe Dicke 3,2 cm), Speichenfelder, damit man die Drehung sieht
r = Teil()
r.rod((-0.03, 0, 0), (0.03, 0, 0), 0.107, STEEL, 16)
for s in (-1, 1):
    r.rod((s * 0.028, 0, 0), (s * 0.052, 0, 0), 0.107, DARK, 16, 0.125); r.rod((s * 0.05, 0, 0), (s * 0.058, 0, 0), 0.1, STEEL, 16); r.rod((s * 0.05, 0, 0), (s * 0.066, 0, 0), 0.036, GOLD, 8)
    for i in range(3): a = i / 3 * math.tau; r.rod((s * 0.05, math.cos(a) * 0.066, math.sin(a) * 0.066), (s * 0.062, math.cos(a) * 0.066, math.sin(a) * 0.066), 0.02, DRED, 6)
rolle = r.fertig('rolle', smooth=40)
# Gehänge: Bolzen im Laufwerk, Arm außen am Seilschuh vorbei, unten zurück zur Kabinenmitte
g = Teil(); PIN = (0, 0, RZ); AX = -0.27; ZK = ZD + 0.2
g.rod((-0.14, 0, RZ), (AX - 0.05, 0, RZ), 0.05, GOLD, 10); g.beam((AX, 0, RZ + 0.07), (AX, 0, -0.92), 0.11, STEEL); g.beam((AX, 0, -0.88), (0, 0, -1.22), 0.11, STEEL); g.beam((0, 0, -1.2), (0, 0, -1.36), 0.11, STEEL)
g.beam((0, -0.62, -1.36), (0, 0.62, -1.36), 0.1, STEEL)
for y in (-0.56, 0.56): g.beam((0, y, -1.36), (0, y, ZK), 0.08, STEEL); g.box((0, y, ZK + 0.02), (0.2, 0.16, 0.05), DARK)
g.box((0, 0, -1.29), (0.12, 1.26, 0.04), SNOW)
gehaenge = g.fertig('gehaenge', PIN)
KAB = [kabine, *tueren, laufwerk, gehaenge]

# ================= Stützen (HM = Seilhöhe über dem Boden) =================
SPUR = 1.7
def mast(HM):
    m = Teil()
    m.rod((0, 0, -0.8), (0, 0, 0.3), 0.62, STEEL, 12, 0.55); m.rod((0, 0, 0.3), (0, 0, HM - 0.1), 0.33, STEEL, 12, 0.21); m.rod((0, 0, 0.3), (0, 0, 0.42), 0.56, SNOW, 12, 0.36)
    for z in (1.6, 2.1): m.rod((0, 0, z), (0, 0, z + 0.25), 0.34 - 0.012 * z, RED, 12, 0.336 - 0.012 * z)
    m.box((0, 0, HM - 0.42), (2 * SPUR + 0.1, 0.26, 0.22), STEEL); m.box((0, 0, HM - 0.28), (2 * SPUR - 0.5, 0.3, 0.07), SNOW)
    for s in (-1, 1):
        m.beam((s * 0.18, 0, HM - 1.3), (s * 1.15, 0, HM - 0.5), 0.12, STEEL)
        m.box((s * SPUR, 0, HM - 0.2), (0.1, 0.5, 0.26), DARK); m.box((s * SPUR, 0, HM - 0.06), (0.1, 1.5, 0.07), DARK)   # Seilschuh
        m.rod((s * 0.95, 0, HM - 0.53), (s * 0.95, 0, HM - 0.75), 0.012, DARK, 4); m.box((s * 0.95, 0, HM - 0.87), (0.17, 0.17, 0.24), WARM, 2); m.rod((s * 0.95, 0, HM - 0.75), (s * 0.95, 0, HM - 0.62), 0.16, DARK, 6, 0.02)   # Laterne
    for i in range(int((HM - 1.7) / 0.45)): m.box((0, 0.36 - 0.009 * i, 0.8 + i * 0.45), (0.36, 0.05, 0.035), DARK)                 # Steigeisen
    m.rod((0, 0, HM - 0.1), (0, 0, HM + 0.3), 0.03, GOLD, 6); m.star((0, 0, HM + 0.75), 0.5)
    return m.fertig(f'stuetze_{HM}', smooth=40)
MAST = {h: mast(h) for h in (12, 13)}
# ================= Station =================
st = Teil(); DK = 0.3; HB, HL, HE = 3.05, 3.5, 5.5      # Deckhöhe, halbe Breite/Länge zwischen den Pfosten, Traufbalken
def boden(x0, x1, y0, y1):
    st.box(((x0 + x1) / 2, (y0 + y1) / 2, DK - 0.2), (x1 - x0, y1 - y0, 0.4), DWOOD); n = max(1, round((y1 - y0) / 0.42))
    for i in range(n): a = y0 + (y1 - y0) * (i + 0.5) / n; st.box(((x0 + x1) / 2, a, DK + 0.012), (x1 - x0, (y1 - y0) / n - 0.035, 0.05), WOOD)
boden(-0.66, 0.66, -3.0, 1.75); boden(-HB - 0.2, HB + 0.2, 1.75, 4.6)
for s in (-1, 1):
    for y in (-HL, HL): st.box((s * HB, y, HE / 2 - 1.2), (0.26, 0.26, HE + 2.4), DWOOD); st.beam((s * HB, y - math.copysign(0.1, y), HE - 1.1), (s * HB, y - math.copysign(1.0, y), HE - 0.1), 0.13, WOOD)
    st.box((s * HB, 0, HE + 0.1), (0.24, 2 * HL + 1.0, 0.24), DWOOD)
RH, OV, YO, HK = 7.3, 0.62, HL + 0.75, 6.4      # HK: vorn liegt der Querbalken höher, das Seil steigt dort steil an
st.box((0, HL, HE + 0.1), (2 * HB, 0.22, 0.24), DWOOD)                                                              # First, Dachüberstand
sl = (RH - HE - 0.2) / HB; X = HB + OV; ZE = RH - sl * X
def dach(z, d, x, y, col, c2):
    a = [(-x, ZE + z + sl * (X - x)), (0, RH + z), (x, ZE + z + sl * (X - x))]; b = [(p, q + d) for p, q in a]
    vs = [(p, yy, q) for yy in (-y, y) for p, q in a + b]
    st.flat(vs, [[0, 1, 7, 6], [1, 2, 8, 7]], c2); st.flat(vs, [[3, 9, 10, 4], [4, 10, 11, 5], [0, 6, 9, 3], [2, 5, 11, 8], [0, 3, 4, 1], [1, 4, 5, 2], [6, 7, 10, 9], [7, 8, 11, 10]], col)
dach(0, 0.14, X, YO, ROOF, DWOOD); dach(0.14, 0.2, X - 0.1, YO - 0.1, SNOW, SNOW)
for y, r in ((-HL - 0.02, False), (HL + 0.02, True)):                                              # Giebel verbrettert
    zz = HE + 0.22 if r else HK; w = (RH - 0.02 - zz) / sl; f = [(-w, y, zz), (w, y, zz), (0, y, RH - 0.02)]; st.flat(f, [[0, 1, 2]], WOOD); st.flat(f, [[2, 1, 0]], WOOD)
st.star((0, -YO - 0.08, RH + 0.1), 0.42)
st.rod((0, 1.9, 4.46), (0, 1.9, HE + 0.9), 0.13, STEEL, 10); st.box((0, 1.9, HE + 0.62), (2.0, 0.2, 0.2), DWOOD)   # feste Achse des Seilrads, von oben gehalten (das Rad selbst: seilrad)
for s in (-1, 1): st.box((s * 0.685, 0, DK + 0.034), (0.05, 1.08, 0.022), STEEL)      # Trittbleche: schließen den Spalt zwischen Steg und Kabine
for s in (-1, 1): st.beam((s * 1.0, 1.9, HE + 0.62), (s * HB, 1.9, HE + 0.15), 0.14, DWOOD)
# Schild vorn (Schrift im Spiel als Canvas), Lichterketten an beiden Traufen
for y in (-HL + 0.02, -2.6): st.box((0, y, HK), (2 * (RH - HK) / sl - 0.1, 0.2, 0.18), DWOOD)
st.box((0, -HL - 0.16, HK - 0.42), (2.0, 0.08, 0.5), BLUE); st.box((0, -HL - 0.14, HK - 0.42), (2.12, 0.06, 0.62), GOLD)
for s in (-1, 1): st.box((s * 0.8, -HL - 0.1, HK - 0.06), (0.05, 0.05, 0.3), DARK)
for s in (-1, 1):
    for i in range(22): y = -YO + 0.15 + i * (2 * YO - 0.3) / 21; st.blob((s * (X - 0.04), y, ZE - 0.08 - 0.05 * abs(math.sin(i * 0.95))), 0.05, WARM, 2)
# Geländer: Mittelsteig vorn, hintere Ecken; Häuschen hinten links
def gel(a, b):
    n = max(1, round(math.dist(a, b) / 1.3))
    for i in range(n + 1): p = [a[q] + (b[q] - a[q]) * i / n for q in (0, 1)]; st.box((*p, DK + 0.5), (0.08, 0.08, 1.0), DWOOD)
    for z in (0.55, 1.0): st.beam((*a, DK + z), (*b, DK + z), 0.06, WOOD)
gel((-0.6, -2.94), (0.6, -2.94)); gel((-0.6, -2.94), (-0.6, -1.5)); gel((0.6, -2.94), (0.6, -1.5)); gel((HB + 0.1, 1.85), (HB + 0.1, 4.5)); gel((0.75, 1.85), (HB + 0.1, 1.85)); gel((-HB - 0.1, 1.85), (-0.75, 1.85))
hx, hy = -2.35, 3.45
st.box((hx, hy, DK + 1.12), (1.55, 1.7, 2.2), WOOD); st.box((hx, hy, DK + 2.28), (1.85, 2.0, 0.12), ROOF); st.box((hx, hy, DK + 2.42), (1.75, 1.9, 0.16), SNOW)
for i in range(1, 6): st.box((hx, hy, DK + 0.02 + i * 0.36), (1.58, 1.73, 0.03), DWOOD)
st.box((hx + 0.79, hy - 0.2, DK + 1.45), (0.03, 0.95, 0.75), WARM, 2); st.box((hx + 0.8, hy - 0.2, DK + 1.03), (0.12, 1.1, 0.06), CREAM); st.box((hx + 0.8, hy - 0.2, DK + 1.45), (0.05, 0.05, 0.78), CREAM); st.box((hx + 0.8, hy - 0.2, DK + 1.86), (0.06, 1.1, 0.06), CREAM)
for y in (-2.6, -0.4): st.rod((0, y, HK if y < -1 else HE + 0.1), (0, y, 3.62), 0.012, DARK, 4); st.box((0, y, 3.48), (0.2, 0.2, 0.28), WARM, 2); st.rod((0, y, 3.62), (0, y, 3.8), 0.19, DARK, 6, 0.03)
st.box((0, -0.4, HE + 0.1), (2 * HB, 0.12, 0.14), DWOOD)   # trägt die Laterne vor dem Seilrad (das reicht bis y 0,1)
for x, y in ((-0.5, -2.9), (0.5, -2.9), (-0.5, -0.9), (0.5, -0.9), (-1.6, 4.4), (0, 4.4), (1.6, 4.4), (-3.1, 4.4), (3.1, 4.4), (-1.6, 1.9), (0, 1.9), (1.6, 1.9)): st.box((x, y, -1.15), (0.2, 0.2, 2.5), DWOOD)   # Pfähle bis in den Hang

# Seilrad: Kranz mit Rille (Seil liegt bei Radius 1,7), sechs Speichen, Nabe; helle Felder am Kranz machen die Drehung sichtbar
rad = Teil(); RC = (0, 1.9, 4.3); PR = [(1.56, -0.09), (1.79, -0.09), (1.79, -0.06), (1.667, -0.033), (1.667, 0.033), (1.79, 0.06), (1.79, 0.09), (1.56, 0.09)]; NR = 48
for i in range(NR):
    vs = [(RC[0] + math.cos(a) * p, RC[1] + math.sin(a) * p, RC[2] + q) for a in (i / NR * math.tau, (i + 1) / NR * math.tau) for p, q in PR]; m = len(PR)
    rad.flat(vs, [[j, m + j, m + (j + 1) % m, (j + 1) % m][::-1] for j in range(m)], CREAM if i % 8 < 2 else RED)
for i in range(6): a = (i + 0.125) * math.pi / 3; rad.rod((RC[0] + math.cos(a) * 0.12, RC[1] + math.sin(a) * 0.12, RC[2]), (RC[0] + math.cos(a) * 1.6, RC[1] + math.sin(a) * 1.6, RC[2]), 0.055, STEEL, 6)
rad.rod((0, 1.9, 4.14), (0, 1.9, 4.455), 0.24, DARK, 14); rad.rod((0, 1.9, 4.1), (0, 1.9, 4.142), 0.15, GOLD, 14)
for i in range(6): a = i * math.pi / 3; rad.rod((math.cos(a) * 0.19, 1.9 + math.sin(a) * 0.19, 4.115), (math.cos(a) * 0.19, 1.9 + math.sin(a) * 0.19, 4.142), 0.026, STEEL, 6)
seilrad = rad.fertig('seilrad', RC, 30)

# Schild auch hinten: dort kommt man an
st.box((0, YO - 0.12, HE - 0.32), (2.4, 0.08, 0.56), BLUE); st.box((0, YO - 0.15, HE - 0.32), (2.54, 0.06, 0.7), GOLD)
for s in (-1, 1): st.box((s * 0.95, HL + 0.33, HE + 0.1), (0.06, 0.78, 0.06), DARK); st.box((s * 0.95, YO - 0.2, HE - 0.02), (0.05, 0.05, 0.3), DARK)
station = st.fertig('station', smooth=30)
tal = Teil(); tal.v = [Vector((-p.x, p.y, p.z)) for p in st.v]; tal.f = [f[::-1] for f in st.f]; tal.c, tal.s, tal.m, tal.mats = st.c, st.s, st.m, st.mats
tal.fertig('station_tal', smooth=30)

report('gondel')
if os.environ.get('PREVIEW'): preview('gondel', cam=(9, -12, 6), target=(0, 0, 1))
export('gondel')
