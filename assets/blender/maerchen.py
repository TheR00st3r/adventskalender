"""Märchenstationen am Gletscherpfad (gletschermaerchen.js): Wichtelhaus im Baumstumpf (stumpf, tuer, fenster), alter Eulenbaum (eulenbaum), Runensteine (rune0..rune3, runensockel),
Wunschbrunnen (brunnen), Futterkrippe (raufe), schlafender Fuchs (fuchsKoerper, fuchsSchwanz, fuchsKopf, fuchsZu, fuchsAuf) und Laterne (laterne, laterneGlas);
am Weg Rastbank (wegbank, wegpfahl), Steinmännchen (steinmann0..2), Gipfelkreuz (gipfelkreuz) und die Wichtel (wichtel0..2, dazu Arm und wichtelFuss).
Aufruf: blender --background --python maerchen.py, danach node tools/optimize-models.mjs maerchen. Jede Station steht um den Ursprung, Vorderseite -Y (im Spiel zum Weg)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

reset(); B.soft = True; random.seed(24)
SNOW = '#eaf1ff'; WOOD = ['#6e4a2c', '#7a5433', '#634226', '#845c39']; DARKW = '#3c2818'; STONE = ['#7d8391', '#8b909c', '#6f7685', '#969aa4', '#7a7c86']; SHINGLE = ['#5d4030', '#6a4a37', '#523829', '#745340']
nv = lambda x, y, z: noise.noise(Vector((x, y, z)))
mix = lambda a, b, t: lerp3(C(a), C(b), max(0.0, min(1.0, t)))
sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a))))


def aussen(rows):
    """Punktreihen so herum drehen, dass die Haut nach außen zeigt (sonst blendet das Spiel sie aus)."""
    n = len(rows[0]); c = sum((Vector(p) for r in rows for p in r), Vector()) / (n * len(rows)); vol = 0
    for a, b in zip(rows, rows[1:]):
        for i in range(n): p, q, r = Vector(a[i]) - c, Vector(a[(i + 1) % n]) - c, Vector(b[(i + 1) % n]) - c; vol += p.dot(q.cross(r))
    return rows if vol > 0 else [r[::-1] for r in rows]


def heap(b, c, rx, ry, h, seed=0.0, n=40, m=7, droop=0.0, edge=None):
    """Schneehaube: runder Haufen mit unregelmäßigem Rand; droop = so weit hängt der Rand über die Kante herab, edge(a) = eigener Randradius."""
    rows = []
    for j in range(m + 1):
        t = j / m; row = []
        for i in range(n):
            a = 2 * math.pi * i / n; e = 1 + 0.12 * nv(math.cos(a) * 1.6 + seed, math.sin(a) * 1.6, seed) + 0.05 * nv(math.cos(a) * 5 + seed, math.sin(a) * 5, 3)
            r = max(0.03, math.cos(t * math.pi / 2) ** 0.7); z = h * math.sin(t * math.pi / 2) - (droop * (0.6 + 0.8 * abs(nv(math.cos(a) * 2.5, math.sin(a) * 2.5, seed + 7))) if j == 0 else 0)
            q = edge(a) / rx if edge else e
            row.append((c[0] + math.cos(a) * rx * r * q * (1.0 if j else 0.985), c[1] + math.sin(a) * ry * r * q * (1.0 if j else 0.985), c[2] + z + 0.02 * nv(math.cos(a) * r * 3 + seed, math.sin(a) * r * 3, 1)))
        rows.append(row)
    b.loft(rows, SNOW, noise=0)


def roof(b, w, d, z, pitch, rows=5):
    """Satteldach mit First entlang x: Schindelreihen auf beiden Seiten, Schneebrett mit weichen Rändern darauf, Firstbalken."""
    L = d / math.cos(math.radians(pitch))
    for s in (-1, 1):
        M = T(0, 0, z) @ (R(180, 'Z') if s > 0 else Matrix.Identity(4)) @ R(pitch, 'X')   # lokal: -Y läuft die Dachseite hinunter
        b.box((0, -L / 2, -0.03), (w, L, 0.03), '#4a3324', M=M)
        for r in range(rows):
            n = int(w / 0.15) + (r % 2); y = -L * (r + 0.62) / rows
            for i in range(n):
                ww = w / n; x = -w / 2 + ww * (i + 0.5); b.box((x, y, 0.012 + random.uniform(0, 0.008)), (ww * 0.93, L / rows * 1.35, 0.02), random.choice(SHINGLE), M=M, rot=R(-4, 'X'), noise=0.2)
        ys = [0.02, -0.02, -0.08] + [-L * (0.15 + 0.6 * k / 6) for k in range(7)] + [-L * 0.8, -L * 0.835]
        N_ = 22; top, bot = [], []
        for k, y in enumerate(ys):
            u = [(-0.5 + i / N_) for i in range(N_ + 1)]; edge = lambda q: 1 - max(0, (abs(q) - 0.44) / 0.06) ** 2
            wob = lambda q: 0.07 * L * nv(q * 5 + s * 3, 2, w)
            last = k == len(ys) - 1; f = min(1, k / 2) if s > 0 else 1
            top.append([(q * w * 1.03, y + (wob(q) if k > 5 else 0), (0.0 if last else 0.03 + 0.085 * max(0, edge(q)) ** 0.5 * (1 - 0.25 * sst(0.55, 0.8, -y / L)) + 0.03 * nv(q * 5, y * 4, s))) for q in u])
        vs = [p for r in top for p in r]; n1 = N_ + 1
        b.add(vs, [(k * n1 + i, (k + 1) * n1 + i, (k + 1) * n1 + i + 1, k * n1 + i + 1) for k in range(len(ys) - 1) for i in range(N_)], SNOW, smooth=True, M=M, noise=0)
    b.cyl((0, 0, z + 0.0), 0.035, w + 0.06, WOOD[2], rot=R(90, 'Y'))


# ---------- Wichtelhaus ----------
st = B(0.05); H = 1.3; RO = [(random.uniform(-0.2, 0.2) + a, random.uniform(0.75, 1.2)) for a in (-2.5, -0.75, 0.15, 1.1, 2.0, 3.0)]
def stump_r(a, z):
    d = lambda p: abs(math.atan2(math.sin(a - p), math.cos(a - p)))
    root = sum(k * math.exp(-(d(p) / 0.24) ** 2) for p, k in RO)
    r = 0.7 + 0.1 * math.exp(-max(0, z) / 0.3) + 0.05 * (z / H) ** 4 + root * 0.42 * math.exp(-max(0, z + 0.02) / 0.17) + 0.04 * nv(math.cos(a) * 1.3, math.sin(a) * 1.3, z * 0.9)
    bark = abs(nv(a * 5.2, z * 1.1, 2)) * 1.4 + 0.5 * abs(nv(a * 11, z * 2.4, 9))
    calm = 1 - 0.75 * math.exp(-(d(-math.pi / 2) / 0.3) ** 2) * (z < 0.85)   # an der Tür glatter
    return r + 0.075 * (bark - 0.45) * calm, bark
rows, cols = [], {}
for j in range(47):
    z = -0.3 + (H + 0.3) * j / 46; row = []
    for i in range(150):
        a = 2 * math.pi * i / 150; r, k = stump_r(a, z); p = (math.cos(a) * r, math.sin(a) * r, z + (0.05 * nv(a * 2, 0, 5) if j == 46 else 0)); cols[tuple(round(x, 5) for x in p)] = k; row.append(p)
    rows.append(row)
def bark_col(p):
    k = cols.get(tuple(round(x, 5) for x in p), 0.4); c = mix('#2b1c12', '#7b5638', 0.1 + k * 1.15); return mix(c, '#4c5a34', 0.45 * sst(0.1, 0.5, nv(p[0] * 2.2, p[1] * 2.2, p[2] * 2.2 + 4)) * sst(1.0, 0.1, p[2]))   # etwas Moos unten
st.loft(rows, bark_col, caps=False, noise=0)
top = rows[-1]; inn = [[(x * f, y * f, z_ - 0.02 - 0.03 * (1 - f)) for x, y, _ in top for z_ in (H,)] for f in (1.0, 0.9, 0.86, 0.6, 0.55, 0.3, 0.25, 0.01)]
st.loft(inn, lambda p: mix('#c79a63', '#8f6437', 0.5 + 0.5 * math.sin(math.hypot(p[0], p[1]) * 60)), caps=False, noise=0)
heap(st, (0, 0, H - 0.03), 1, 1, 0.27, 1.0, n=72, m=9, droop=0.12, edge=lambda a: max(stump_r(a + d, H)[0] for d in (-0.1, -0.05, 0, 0.05, 0.1)) + 0.045)
FY = -0.86   # Türebene vor dem Stamm
arch = lambda w, h, n=14: [(-w, 0), (-w, h - w)] + [(-w * math.cos(math.pi * i / n), h - w + w * math.sin(math.pi * i / n)) for i in range(1, n)] + [(w, h - w), (w, 0)]
st.prism(arch(0.27, 0.72), -0.02, 0.2, '#150d08', M=T(0, FY + 0.18, 0) @ XZ)   # dunkles Türloch
pts = [(x, FY - 0.03, z) for x, z in arch(0.275, 0.735, 10)]; pts[0] = (-0.275, FY - 0.03, -0.1); pts[-1] = (0.275, FY - 0.03, -0.1)
st.tube(pts, 0.045, '#8d6238', seg=9); st.tube([(x * 1.17, y + 0.05, z * 1.06) for x, y, z in pts], 0.06, '#5b3b22', seg=8)   # Türrahmen
for x, y, r in ((0.0, FY - 0.2, 0.2), (0.12, FY - 0.52, 0.17), (-0.05, FY - 0.83, 0.19)): st.ell((x, y, 0.0), (r, r * 0.72, 0.055), random.choice(STONE), seg=14, noise=0.2)   # Trittsteine
def on_wall(deg, z, out=0.0):   # Matrix einer Stelle auf dem Stamm: lokal x rechts, y hinein, z hoch
    a = math.radians(deg - 90); r = max(stump_r(a + d, z)[0] for d in (-0.12, 0, 0.12)) + out; return T(math.cos(a) * r, math.sin(a) * r, z) @ R(deg, 'Z')
WIN = [(-40, 0.84, 0.13), (38, 0.93, 0.1)]
gl = B(); gl.kind = 1.0
for deg, z, r in WIN:
    M = on_wall(deg, z); ring = [(math.cos(2 * math.pi * i / 20) * r, 0, math.sin(2 * math.pi * i / 20) * r) for i in range(20)]
    gl.add([(0, -0.012, 0)] + [(x, -0.012, q) for x, _, q in ring], [(0, 1 + i, 1 + (i + 1) % 20) for i in range(20)], '#ffc56a', 'glut', M=M)
    st.tube(ring, 0.03, '#8d6238', seg=8, cyclic=True, M=M); st.box((0, -0.02, 0), (0.018, 0.02, r * 2), '#5b3b22', M=M); st.box((0, -0.02, 0), (r * 2, 0.02, 0.018), '#5b3b22', M=M)
    st.box((0, -0.06, -r - 0.035), (r * 2.5, 0.12, 0.035), '#7a5433', ch=0.01, M=M); heap(st, tuple(M @ Vector((0, -0.07, -r - 0.02))), r * 1.15, 0.055, 0.045, deg, n=16, m=4)
# Schornstein aus Feldsteinen, schief
CM = T(0.3, 0.16, H - 0.02) @ R(7, 'Y')
for k in range(5):
    for i in range(6): a = i * 60 + k * 30; st.box((0, -0.085, 0.06 + k * 0.085), (0.095, 0.07, 0.08), random.choice(STONE), ch=0.03, rough=0.01, M=CM @ R(a, 'Z'), noise=0.2)
st.cyl((0, 0, 0.24), 0.075, 0.42, '#1a1412', M=CM); heap(st, tuple(CM @ Vector((0.06, 0.02, 0.44))), 0.09, 0.07, 0.05, 5, n=16, m=4)
def mushroom(b, x, y, s, col, lean=0.0):
    M = T(x, y, 0) @ R(lean, 'Y') @ Matrix.Diagonal((s, s, s, 1))
    b.lathe(curve([(0.05, -0.05), (0.062, 0.03), (0.042, 0.12), (0.045, 0.22)], 3), '#efe6d6', M=M); b.lathe([(0.04, 0.15), (0.1, 0.13), (0.046, 0.18)], '#e8ddc8', M=M)
    b.lathe([(0.03, 0.205), (0.15, 0.2)] + curve([(0.165, 0.215), (0.145, 0.275), (0.09, 0.325), (0, 0.345)], 3), col, M=M, seg=18)
    for k in range(9):
        a = k * 2.4; r = 0.05 + 0.103 * (k / 9) ** 0.7; z = spline([(0, 0.345), (0.09, 0.325), (0.145, 0.275), (0.165, 0.215)], r); b.ell((math.cos(a) * r, math.sin(a) * r, z), (0.017, 0.017, 0.012), '#fbf7ee', M=M)
    heap(b, (x + 0.02 * s, y, 0.33 * s), 0.085 * s, 0.08 * s, 0.035 * s, x, n=14, m=4)
for x, y, s, c, l in ((0.98, -0.42, 1.25, '#c22a22', 6), (1.14, -0.2, 0.8, '#c22a22', -8), (0.86, -0.72, 0.7, '#cf4a26', 4), (-0.98, -0.55, 0.95, '#c22a22', -6), (-1.12, -0.32, 0.6, '#cf4a26', 9)): mushroom(st, x, y, s, c, l)
st.obj('stumpf'); gl.obj('fenster')
dr = B(0.06); A = arch(0.235, 0.68, 14)
for k in range(5):   # Bretter: Türumriss in Streifen geschnitten
    x0, x1 = -0.235 + 0.094 * k, -0.235 + 0.094 * (k + 1) - 0.005
    zt = lambda x: 0.445 + math.sqrt(max(0, 0.235 ** 2 - x * x)); xs = [x0 + (x1 - x0) * i / 4 for i in range(5)]
    dr.prism([(x0, 0.02), (x1, 0.02)] + [(x, zt(x)) for x in reversed(xs)], 0, 0.035, ['#a23a28', '#96311f', '#ab4430', '#9c3524', '#a83f2c'][k], M=T(0, FY + 0.01, 0) @ XZ)
for z in (0.16, 0.47): dr.box((0.0, FY - 0.035, z), (0.4, 0.015, 0.035), '#2a2622')
dr.ell((0.16, FY - 0.055, 0.33), (0.025, 0.025, 0.025), '#e0b040', seg=10); dr.tube([(-0.04, FY - 0.04, 0.38), (0.0, FY - 0.04, 0.34), (0.04, FY - 0.04, 0.38), (0.02, FY - 0.04, 0.41), (0, FY - 0.04, 0.39), (-0.02, FY - 0.04, 0.41)], 0.007, '#f0dcb4', cyclic=True)
dr.obj('tuer', pivot=(-0.235, FY, 0))

# ---------- Eulenbaum ----------
tr = [limb('t', [(0, 0, -0.25, 0.42), (0.02, 0, 0.15, 0.3), (0.05, 0.03, 0.8, 0.235), (-0.04, 0.05, 1.5, 0.215), (0.0, 0, 2.15, 0.2), (0.08, 0.02, 2.75, 0.15), (0.02, 0.06, 3.25, 0.1), (-0.05, 0.02, 3.6, 0.045)], n=46, seg=16, rings=8)]
for a, l in ((0.4, 0.62), (1.7, 0.5), (2.7, 0.66), (3.9, 0.55), (5.2, 0.7)): tr.append(limb('w', [(0.12 * math.cos(a), 0.12 * math.sin(a), 0.32, 0.13), (0.36 * math.cos(a), 0.36 * math.sin(a), 0.07, 0.1), (l * math.cos(a + 0.25), l * math.sin(a + 0.25), -0.06, 0.06), ((l + 0.2) * math.cos(a + 0.3), (l + 0.2) * math.sin(a + 0.3), -0.16, 0.03)], n=16, seg=12, rings=7))
AST = [[(0, 0, 2.12, 0.13), (0.38, -0.04, 2.38, 0.1), (0.8, -0.1, 2.5, 0.082), (1.2, -0.12, 2.53, 0.062), (1.6, -0.08, 2.72, 0.035), (1.85, -0.02, 2.95, 0.014)], [(1.2, -0.12, 2.53, 0.05), (1.45, -0.28, 2.6, 0.032), (1.7, -0.42, 2.56, 0.012)],
       [(0, 0.03, 2.5, 0.11), (-0.4, 0.1, 2.85, 0.078), (-0.75, 0.05, 3.05, 0.055), (-1.0, -0.05, 3.4, 0.028), (-1.05, -0.1, 3.7, 0.012)], [(-0.55, 0.08, 2.94, 0.05), (-0.95, 0.2, 2.98, 0.032), (-1.3, 0.22, 3.12, 0.012)],
       [(0.05, 0.03, 2.9, 0.085), (0.3, 0.2, 3.3, 0.055), (0.42, 0.25, 3.75, 0.03), (0.38, 0.2, 4.05, 0.012)], [(0.33, 0.21, 3.4, 0.04), (0.62, 0.3, 3.62, 0.026), (0.85, 0.3, 3.9, 0.011)],
       [(-0.02, 0.04, 1.62, 0.1), (-0.3, -0.12, 1.86, 0.06), (-0.5, -0.2, 1.95, 0.045)], [(-0.02, 0.05, 3.1, 0.07), (-0.25, 0.25, 3.5, 0.04), (-0.3, 0.4, 3.85, 0.012)]]
rz = random.Random(5)
for k in list(AST):   # feine Zweige an den Ästen
    for i in range(1, len(k)):
        for _ in range(2):
            x, y, z, r = k[i]; r = min(r, 0.03) * 0.8; a = rz.uniform(0, 6.28); L = rz.uniform(0.25, 0.5); q = (x + math.cos(a) * L * 0.5, y + math.sin(a) * L * 0.5, z + L * 0.45)
            AST.append([(x, y, z, r), (*q, r * 0.7), (q[0] + math.cos(a + 0.5) * L * 0.4, q[1] + math.sin(a + 0.5) * L * 0.4, q[2] + L * rz.uniform(0.1, 0.6), 0.009)])
for k in AST: tr.append(limb('a', k, n=60 if len(k) > 4 else 34, seg=8, rings=5))
baum = join(tr, 'eulenbaum'); baum.data.materials.append(mat('paint'))
blend_smooth(baum, voxel=0.0125, smooth_iters=2, target_faces=32000, fill=0.04)
HOLE = Vector((-0.03, -0.17, 1.28))
for v in baum.data.vertices:   # Borke: senkrechte Furchen, am Stamm tief, an den Zweigen fein; Astloch
    p = v.co; a = math.atan2(p.y, p.x); near = sst(0.45, 0.2, math.hypot(p.x, p.y)); d = 0.032 * (abs(nv(p.x * 9, p.y * 9, p.z * 1.6)) * 2 - 0.6) * (0.25 + 0.75 * near)
    q = Vector(((p.x - HOLE.x) / 0.085, 0, (p.z - HOLE.z) / 0.13)); h = q.length
    if p.y < 0 and h < 1.7: d += 0.03 * math.exp(-((h - 1.15) / 0.22) ** 2) - 0.12 * sst(1.0, 0.6, h)
    v.co = p + v.normal * d
baum.data.update()
def baum_col(w, n):
    q = math.hypot((w.x - HOLE.x) / 0.085, (w.z - HOLE.z) / 0.13)
    if w.y < 0 and q < 0.95 and w.z < 2: return C('#120c08')
    if n.z > 0.52 + 0.14 * nv(w.x * 6, w.y * 6, w.z * 6) and (w.z > 1.7 or w.z < 0.2): return C(SNOW)
    return mix(mix('#3a2c22', '#80684f', 0.35 + 0.9 * abs(nv(w.x * 9, w.y * 9, w.z * 1.6))), '#56663c', 0.5 * sst(0.1, 0.45, nv(w.x * 2, w.y * 2 + 5, w.z * 1.5)) * sst(1.8, 0.4, w.z))
paint_world(baum, baum_col, noise=0.06)

# ---------- Runensteine ----------
for k, (w, d, h, lean) in enumerate(((0.62, 0.36, 1.55, 3), (0.7, 0.4, 1.25, -4), (0.56, 0.34, 1.85, 2), (0.66, 0.38, 1.4, 5))):
    b = B(0.0); vs, fs = round_box((w, d, h + 0.5), 0.1, 3, 14, 0.0, 0.0); sd = k * 11.3
    out = []
    for x, y, z in vs:
        t = max(0.0, min(1.0, (z + (h + 0.5) / 2) / (h + 0.5))); f = 1.12 - 0.34 * t ** 1.6; x += 0.05 * math.sin(t * 3 + k); q = Vector((x * f, y * (1.15 - 0.4 * t), z + h / 2 - 0.25 + (0.16 * (x / w) * (1 if k % 2 else -1) if t > 0.9 else 0)))
        q += noise.noise_vector(q * 2.1 + Vector((sd, 0, 0))) * 0.075 + noise.noise_vector(q * 6.5 + Vector((0, sd, 0))) * 0.022; ly = 0.012 * math.sin(q.z * 24 + 3 * nv(q.x * 2, q.y * 2, sd)); q.x *= 1 + ly; q.y *= 1 + ly
        out.append(q)
    M = R(lean, 'Y')
    b.add(out, fs, lambda p, s=sd: mix(mix('#4c5361', '#99a0ae', 0.5 + 0.55 * nv(p[0] * 1.8, p[1] * 1.8, p[2] * 5 + s) + 0.5 * nv(p[0] * 11, p[1] * 11, p[2] * 11)), '#5d6b48', 0.5 * sst(0.12, 0.42, nv(p[0] * 2.6 + s, p[1] * 2.6, p[2] * 2.2))), smooth=True, M=M)
    o = b.obj('rune%d' % k); hi = max((v.co for v in o.data.vertices), key=lambda v: v.z)
    s = B(); tops = [v.co for v in o.data.vertices if v.co.z > hi.z - 0.22]; cx = sum(v.x for v in tops) / len(tops); cy = sum(v.y for v in tops) / len(tops)
    from mathutils.bvhtree import BVHTree
    bv = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); rows_ = []
    for j in range(8):   # Schneehaube folgt der Oberseite
        t = 1 - j / 7; ring = []
        for i in range(28):
            a = 2 * math.pi * i / 28; e = 1 + 0.16 * nv(math.cos(a) * 1.5 + sd, math.sin(a) * 1.5, 2); x = cx + math.cos(a) * w * 0.33 * t * e; y = cy + math.sin(a) * d * 0.33 * t * e
            hit = bv.ray_cast(Vector((x, y, 9)), Vector((0, 0, -1)))[0]; z = hit.z if hit else hi.z - 0.3; z = max(z, hi.z - 0.2); ring.append((x, y, z + (0.075 * math.sqrt(max(0, 1 - t ** 3)) - (0.03 if j == 0 else -0.012))))
        rows_.append(ring)
    s.loft(aussen(rows_), SNOW, noise=0); s.obj('haube%d' % k); join([o, bpy.data.objects['haube%d' % k]], 'rune%d' % k)
so = B(0.1)
for r, z, n in ((0.42, 0.06, 9), (0.27, 0.22, 7)):
    for i in range(n): so.box((0, -r, z), (2 * math.pi * r / n * 0.95, 0.24, 0.17), random.choice(STONE), ch=0.045, rough=0.014, M=R(360 / n * i + z * 90, 'Z'), noise=0.25)
so.cyl((0, 0, 0.16), 0.3, 0.36, '#5b6170', seg=16); heap(so, (0.02, 0.03, 0.3), 0.3, 0.28, 0.06, 4, n=26, m=5)
so.obj('runensockel')

# ---------- Wunschbrunnen ----------
w = B(0.12)
w.lathe([(0.71, -0.2), (0.71, 0.74), (0.6, 0.74), (0.6, -0.2)], '#3b3f49', seg=26)
for k in range(4):
    for i in range(13): w.box((0, -0.69, 0.07 + k * 0.187), (0.33 * random.uniform(0.92, 1.0), 0.23, 0.18), random.choice(STONE), ch=0.05, rough=0.013, M=R(360 / 13 * (i + 0.5 * (k % 2)) + random.uniform(-1.5, 1.5), 'Z'), noise=0.28)
for i in range(10): w.box((0, -0.7, 0.8), (0.445, 0.34, 0.1), random.choice(STONE), ch=0.035, rough=0.01, M=R(36 * i + 8, 'Z'), noise=0.22)
for a0, a1, th in ((0.3, 2.9, 0.07), (3.6, 4.3, 0.05), (5.3, 6.1, 0.055)):   # Schnee auf dem Rand, in Bögen
    n = int((a1 - a0) / 0.11); rows_ = []
    for i in range(n + 1):
        t = i / n; a = a0 + (a1 - a0) * t; e = max(0.02, math.sin(math.pi * t)) ** 0.4; h = th * e * (1 + 0.3 * nv(a * 3, 1, th * 50)); hw = 0.135 * e
        rows_.append([(math.cos(a) * (0.7 + u * hw), math.sin(a) * (0.7 + u * hw), 0.845 + v * h) for u, v in ((1, -0.2), (0.9, 0.6), (0.45, 1), (0, 1.12), (-0.45, 1), (-0.9, 0.6), (-1, -0.2))])
    w.loft(aussen(rows_), SNOW, noise=0)
for s in (-1, 1):
    w.box((s * 0.86, 0, 0.9), (0.12, 0.13, 2.1), WOOD[1], ch=0.02); w.box((s * 0.86, 0, 0.12), (0.2, 0.24, 0.3), random.choice(STONE), ch=0.05, rough=0.012)
    for t in (-1, 1): w.tube([(s * 0.86, 0, 1.52), (s * 0.86, t * 0.4, 1.95)], 0.032, WOOD[2])
w.box((0, 0, 1.88), (1.9, 0.1, 0.1), WOOD[0], ch=0.02)
w.cyl((0, 0, 1.3), 0.075, 1.62, WOOD[3], rot=R(90, 'Y'), seg=14)
for i in range(9): w.tube([(-0.12 + i * 0.03, 0.09 * math.cos(q), 1.3 + 0.09 * math.sin(q)) for q in (2 * math.pi * j / 12 for j in range(12))], 0.014, '#b89a68', cyclic=True)
w.tube([(0.92, 0, 1.3), (1.04, 0, 1.3), (1.06, 0, 1.28), (1.06, -0.02, 1.1), (1.08, -0.02, 1.08), (1.22, -0.02, 1.08)], 0.017, '#2e2a28')
w.tube([(0.03, -0.09, 1.28), (0.03, -0.1, 1.16)], 0.012, '#b89a68')
w.lathe([(0, 0.86), (0.1, 0.86), (0.13, 1.06), (0.115, 1.06), (0.09, 0.9), (0, 0.9)], '#7a5433', M=T(0.03, -0.1, 0), seg=14); 
for z, r in ((0.9, 0.11), (1.03, 0.13)): w.tube([(0.03 + math.cos(2 * math.pi * i / 16) * r, -0.1 + math.sin(2 * math.pi * i / 16) * r, z) for i in range(16)], 0.009, '#2e2a28', cyclic=True)
w.tube([(-0.095, -0.1, 1.05), (-0.05, -0.1, 1.15), (0.03, -0.1, 1.18), (0.11, -0.1, 1.15), (0.155, -0.1, 1.05)], 0.008, '#2e2a28')
roof(w, 2.15, 0.62, 2.28, 38)
w.obj('brunnen')

# ---------- Futterkrippe ----------
f = B(0.12); HAY = ['#d9b65c', '#c79f47', '#e3c678', '#b98f3e', '#cdaa55']
for x in (-0.92, 0.92):
    for y in (-0.42, 0.42): f.box((x, y, 0.75), (0.1, 0.1, 1.9), random.choice(WOOD), ch=0.018)
    f.box((x, 0, 1.62), (0.08, 0.95, 0.09), WOOD[2], ch=0.015); f.box((x, 0, 0.5), (0.07, 0.92, 0.08), WOOD[0], ch=0.015)
for y in (-0.42, 0.42): f.box((0, y, 1.62), (2.0, 0.08, 0.09), WOOD[1], ch=0.015)
f.box((0, 0, 0.56), (1.86, 0.1, 0.09), WOOD[1], ch=0.015)
for s in (-1, 1):
    f.box((0, s * 0.36, 1.16), (1.86, 0.07, 0.07), WOOD[3], ch=0.015)
    for i in range(12): x = -0.82 + i * 0.149; f.tube([(x, s * 0.04, 0.58), (x, s * 0.36, 1.16)], 0.02, random.choice(WOOD), seg=6)
def hay(c, rad, n, L):
    for _ in range(7): f.ell([c[i] + rad[i] * random.uniform(-0.5, 0.5) * (1 if i == 0 else 0.35) for i in range(3)], [q * random.uniform(0.5, 0.72) for q in rad], random.choice(['#b8913f', '#a98236', '#c49d4a']), seg=14, rings=8)
    for _ in range(n):
        a = random.uniform(0, 2 * math.pi); q = random.uniform(-0.25, 1) ; r = math.sqrt(max(0, 1 - q * q)); p = Vector((c[0] + rad[0] * r * math.cos(a) * 0.97, c[1] + rad[1] * r * math.sin(a) * 0.97, c[2] + rad[2] * q * 0.97))
        d = Vector((random.gauss(0, 1), random.gauss(0, 0.8), random.gauss(-0.1, 0.5))).normalized(); f.tube([p - d * L * 0.5, p + Vector((0, 0, 0.02)), p + d * L * 0.5 + Vector((0, 0, -0.04))], 0.006, random.choice(HAY), seg=3, caps=False)
hay((0, 0, 1.0), (0.84, 0.27, 0.32), 300, 0.3); hay((0.1, -0.55, 0.02), (0.55, 0.22, 0.07), 90, 0.24)
roof(f, 2.35, 0.78, 2.12, 30)
f.obj('raufe')

# ---------- Laterne am Laternenbaum (Aufhängung im Ursprung) ----------
l = B(0.0); g = B(); IR = '#2b2320'
l.tube([(0, 0, 0), (0, 0, -0.1)], 0.005, IR); l.tube([(math.cos(2 * math.pi * i / 10) * 0.022, 0, -0.115 + math.sin(2 * math.pi * i / 10) * 0.022) for i in range(10)], 0.005, IR, cyclic=True)
l.lathe([(0.015, -0.135), (0.045, -0.15), (0.105, -0.2), (0.1, -0.21), (0, -0.2)], '#8c2a22', seg=8); l.lathe([(0, -0.4), (0.075, -0.4), (0.08, -0.385), (0, -0.375)], IR, seg=8); l.ell((0, 0, -0.41), (0.012, 0.012, 0.02), IR)
for i in range(6): a = math.pi / 3 * i; l.tube([(math.cos(a) * 0.088, math.sin(a) * 0.088, -0.205), (math.cos(a) * 0.07, math.sin(a) * 0.07, -0.385)], 0.006, IR, seg=4)
heap(l, (0, 0, -0.17), 0.085, 0.085, 0.05, 2, n=14, m=4)
g.cyl((0, 0, -0.295), 0.066, 0.17, '#ffd98a', 'glut', seg=10, r2=0.08, caps=False)
l.obj('laterne'); g.obj('laterneGlas')

# ---------- Schlafender Fuchs: eingerollt, Schnauze auf dem Schwanz (Blick nach vorn rechts) ----------
neutral = mat('fur'); OR = C('#c25f22'); ORD = C('#9c4417'); WH = C('#f3ebdf'); BK = C('#2a1b16'); eye_m = mat('eye', '#1b120d'); shine = mat('shine'); nose_m = mat('nose', '#17110f')
P = lambda a, r, z: (math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r * 0.86, z)
fur = lambda w: 0.5 + 0.5 * nv(w.x * 30, w.y * 30, w.z * 13)
kp = join([limb('k', [(*P(212, 0.23, 0.15), 0.1), (*P(182, 0.22, 0.165), 0.13), (*P(135, 0.21, 0.15), 0.128), (*P(80, 0.205, 0.145), 0.13), (*P(30, 0.205, 0.145), 0.135), (*P(-10, 0.2, 0.13), 0.13), (*P(-40, 0.2, 0.11), 0.095)], n=30),
           ellipsoid('h', (0.24, -0.035, 0.165), (0.125, 0.175, 0.16), rot=(0, 0, 0.25)), ellipsoid('s', P(172, 0.255, 0.155), (0.1, 0.115, 0.14), rot=(0, 0, -0.2)), ellipsoid('b', (0, 0.0, 0.08), (0.2, 0.17, 0.09)),   # Keule, Schulter, Bauch
           ellipsoid('kr', (-0.2, -0.115, 0.19), (0.12, 0.1, 0.085)),                                                                 # Halskrause unter dem Kopf
           limb('v', [(-0.22, -0.13, 0.05, 0.05), (-0.1, -0.24, 0.035, 0.035), (0.02, -0.28, 0.03, 0.034)], n=10, seg=14, rings=8)], 'fuchsKoerper')
blend_smooth(kp, voxel=0.007, smooth_iters=3, target_faces=8000, fill=0.01); kp.data.materials.append(neutral)
for v in kp.data.vertices: w = math.atan2(v.co.y, v.co.x); v.co += v.normal * 0.009 * nv(w * 5, math.hypot(v.co.x, v.co.y) * 32, v.co.z * 32)   # Strähnen in Wuchsrichtung
def koerper(q, n):
    if q.y < -0.2 and q.z < 0.085 and -0.16 < q.x < 0.08: return lerp3(BK, OR, 0.12 * fur(q))
    c = lerp3(OR, ORD, 0.55 * sst(0.2, 0.32, q.z) * (0.5 + 0.5 * fur(q))); c = lerp3(c, ORD, 0.8 * sst(0.1, 0.02, math.hypot(q.x, q.y) - 0.04) * sst(0.22, 0.12, q.z)); return lerp3(c, WH, 0.9 * sst(0.15, 0.1, math.hypot(q.x + 0.21, (q.y + 0.17) * 1.2, (q.z - 0.17) * 1.1)))   # Mulde dunkler, helle Halskrause
paint_world(kp, koerper, noise=0.06)
sw = join([limb('s', [(*P(-25, 0.3, 0.09), 0.045), (*P(-48, 0.4, 0.09), 0.08), (*P(-75, 0.43, 0.098), 0.102), (*P(-103, 0.435, 0.1), 0.106), (*P(-130, 0.425, 0.09), 0.09), (*P(-152, 0.425, 0.075), 0.055), (*P(-168, 0.44, 0.06), 0.012)], n=36)], 'fuchsSchwanz')
blend_smooth(sw, voxel=0.007, smooth_iters=3, target_faces=5200); sw.data.materials.append(neutral)
for v in sw.data.vertices: w = math.atan2(v.co.y / 0.86, v.co.x); v.co += v.normal * 0.016 * nv(w * 6, math.hypot(v.co.x, v.co.y / 0.86) * 30, v.co.z * 30)   # buschig: lange Strähnen
paint_world(sw, lambda q, n: WH if math.degrees(math.atan2(q.y / 0.86, q.x)) < -126 + 9 * nv(q.x * 20, q.y * 20, q.z * 20) else lerp3(OR, ORD, 0.7 * (1 - fur(q))), noise=0.08)
pivot_to(sw, P(-25, 0.3, 0.09))
EARS = [((s * 0.066, 0.02, 0.06), (s * 0.098, 0.03, 0.19), 0.054) for s in (-1, 1)]
kf = join([ellipsoid('s', (0, 0, 0), (0.113, 0.104, 0.093)), limb('m', [(0, -0.05, -0.014, 0.07, 0.05, 0.054), (0, -0.12, -0.027, 0.041, 0.04, 0.035), (0, -0.178, -0.031, 0.025, 0.025, 0.024)], n=12)] + [ellipsoid('k', (s * 0.07, 0.0, -0.033), (0.06, 0.06, 0.05)) for s in (-1, 1)] + [ear('e', *e, d=0.5) for e in EARS]
          + [tuft((s * 0.1, 0.015, z), (s, 0.5, dz), l, 0.028) for s in (-1, 1) for z, dz, l in ((-0.005, -0.35, 0.042), (-0.035, -0.75, 0.05), (-0.062, -1.3, 0.04))], 'fuchsKopf')
blend_smooth(kf, voxel=0.0045, smooth_iters=4, target_faces=5000, fill=0.018); kf.data.materials.append(neutral)
def kopf(q, n):
    if any(in_ear(q, *e) for e in EARS) and n.y < -0.2: return lerp3(WH, C('#c98f7c'), 0.5)
    if q.z > 0.1: return BK
    if q.z < -0.022 + 0.16 * max(0, abs(q.x) - 0.035) and q.y < 0.05: return WH
    return lerp3(OR, ORD, 0.5 * (1 - fur(q)))
paint_world(kf, kopf, noise=0.04)
no = ellipsoid('no', (0, -0.202, -0.022), (0.0175, 0.014, 0.0135), nose_m, seg=14, rings=10)
zu = []
for s in (-1, 1):   # geschlossene Lider: nach unten geschwungene Bögen
    q = [on_skin(kf, s * (0.026 + 0.034 * t), 0.017 - 0.013 * math.sin(math.pi * t) + 0.006 * t, 0.0005) for t in (i / 8 for i in range(9))]; zu.append(tube('z', [p for p in q if p], 0.0036, eye_m, taper=False, res=2))
zu = join(zu, 'fuchsZu'); au = []
for s in (-1, 1):
    p = on_skin(kf, s * 0.043, 0.018, -0.003); au.append(ellipsoid('a', p, (0.0135, 0.009, 0.0155), eye_m, seg=14, rings=10)); au.append(ellipsoid('g', (p[0] + 0.005, p[1] - 0.0085, p[2] + 0.006), (0.0045, 0.003, 0.005), shine, seg=8, rings=6))
au = join(au, 'fuchsAuf'); kf = join([kf, no], 'fuchsKopf')
KM = T(-0.225, -0.205, 0.285) @ R(47, 'Z') @ R(9, 'X')   # Kopf auf den Schwanz legen; Gelenk = Hinterkopf
for o in (kf, zu, au): o.data.transform(Matrix.Translation(o.location)); o.location = (0, 0, 0); o.data.transform(T(0, -0.06, 0)); o.matrix_world = KM; o['blended'] = True
# ---------- Am Weg: Rastbank mit Laternenpfahl, Steinmännchen, Gipfelkreuz ----------
b = B(0.12)
for x in (-0.68, 0.68):   # Seitenteile aus Rundholz, Lehne leicht nach hinten geneigt
    b.cyl((x, -0.17, 0.2), 0.055, 0.56, WOOD[2], seg=10, noise=0.2); b.tube([(x, 0.17, -0.08), (x, 0.19, 0.48), (x, 0.3, 1.04)], 0.052, WOOD[2], seg=10)
    b.box((x, 0.0, 0.42), (0.09, 0.5, 0.075), WOOD[0], ch=0.02); b.tube([(x, 0.225, 0.7), (x, 0.0, 0.715), (x, -0.22, 0.7)], 0.034, WOOD[1], seg=9); b.cyl((x, -0.17, 0.57), 0.032, 0.24, WOOD[1], seg=9)
for k, y in enumerate((-0.18, -0.02, 0.14)): b.box((0, y, 0.49), (1.72 + 0.03 * (k % 2), 0.145, 0.06), WOOD[k % 4], ch=0.018, rough=0.004, noise=0.16)
for k, z in enumerate((0.72, 0.93)): b.box((0, 0.225 + (z - 0.7) * 0.2, z), (1.76 - 0.05 * k, 0.045, 0.16), WOOD[(k + 1) % 4], ch=0.016, rough=0.004, rot=R(-11, 'X'), noise=0.16)
def snow_strip(b, x0, x1, y, z, hw, th, sd, M=None):   # Schneestreifen auf einem Balken, Enden und Kanten laufen rund aus
    n = max(6, int((x1 - x0) / 0.07)); rows = []
    for i in range(n + 1):
        t = i / n; e = max(0.02, math.sin(math.pi * t)) ** 0.35; w = hw * e * (1 + 0.18 * nv(t * 6, sd, 1)); h = th * e * (1 + 0.35 * nv(t * 5, sd, 4))
        rows.append([(x0 + (x1 - x0) * t, y + u * w, z + v * h - (0.012 if v < 0 else 0)) for u, v in ((-1, -0.3), (-0.95, 0.45), (-0.55, 0.92), (0, 1.0), (0.55, 0.92), (0.95, 0.45), (1, -0.3))])
    b.loft(aussen(rows), SNOW, noise=0, M=M)
snow_strip(b, -0.84, -0.3, -0.02, 0.52, 0.225, 0.075, 1); snow_strip(b, 0.42, 0.86, 0.0, 0.52, 0.21, 0.065, 5); snow_strip(b, -0.86, 0.3, 0.29, 1.01, 0.034, 0.05, 9); snow_strip(b, 0.38, 0.84, 0.29, 1.01, 0.032, 0.04, 11)
for x in (-0.68, 0.68): heap(b, (x, 0.1, 0.735), 0.045, 0.13, 0.035, x, n=16, m=4)
b.obj('wegbank')
b = B(0.1); b.tube([(1.3, 0.1, -0.2), (1.3, 0.1, 1.0), (1.29, 0.1, 2.28)], 0.052, WOOD[2], seg=10); b.tube([(1.3, 0.1, 2.12), (1.3, -0.12, 2.17), (1.3, -0.34, 2.15)], 0.028, WOOD[1], seg=8); b.tube([(1.3, 0.1, 1.82), (1.3, -0.16, 2.13)], 0.022, WOOD[1], seg=8)
heap(b, (1.29, 0.1, 2.26), 0.085, 0.085, 0.08, 3, n=18, m=5); b.obj('wegpfahl')

def stein(b, c, r, sx, sy, sz, col, sd, rot=0):   # flacher Feldstein, vom Wetter gerundet
    vs, fs = round_box((2 * r * sx, 2 * r * sy, 2 * r * sz), r * sz * 0.72, 3, 5, 0.0, 0.0); M = T(*c) @ R(rot, 'Z') @ R(6 * nv(sd, 1, 1), 'X'); out = []
    for p in vs: q = Vector(p); q *= 1 + 0.16 * nv(q.x * 3 / r * 0.3 + sd, q.y * 3 / r * 0.3, q.z * 2 / r * 0.3) + 0.05 * nv(q.x * 9 + sd, q.y * 9, q.z * 9); out.append(q)
    b.add(out, fs, lambda p, k=C(col): lerp3(lerp3(k, C('#4a505c'), 0.45 * (0.5 + 0.5 * nv(p[0] * 14 + sd, p[1] * 14, p[2] * 14))), C('#667354'), 0.4 * sst(0.15, 0.45, nv(p[0] * 6 + sd, p[1] * 6, p[2] * 5))), smooth=True, M=M)
for k in range(3):
    b = B(0.0); z = -0.03; r = 0.235; rs = random.Random(k + 3)
    for i in range(5):
        h = r * rs.uniform(0.4, 0.52); stein(b, (rs.uniform(-0.03, 0.03), rs.uniform(-0.03, 0.03), z + h), r, rs.uniform(1.0, 1.2), rs.uniform(0.85, 1.0), h / r, rs.choice(STONE), k * 7 + i, rs.uniform(0, 180)); z += h * 1.83; r *= rs.uniform(0.7, 0.8)
    stein(b, (0.3, -0.12, 0.03), 0.09, 1.2, 0.9, 0.6, STONE[k], k + 40, 30); stein(b, (-0.24, 0.2, 0.02), 0.07, 1.1, 1, 0.6, STONE[k + 1], k + 50, 80)
    heap(b, (0, 0, z - 0.02), r * 1.25, r * 1.1, 0.05, k, n=18, m=5); heap(b, (0.05, 0.12, -0.02), 0.4, 0.33, 0.07, k + 2, n=26, m=5); b.obj('steinmann%d' % k)

b = B(0.12)   # Gipfelkreuz: gezimmerte Balken, mit Seil gebunden, Schnee auf den Armen
b.box((0, 0, 1.75), (0.2, 0.2, 3.9), WOOD[0], ch=0.03, rough=0.006); b.box((0, -0.03, 2.75), (1.5, 0.17, 0.18), WOOD[1], ch=0.028, rough=0.006)
for s in (-1, 1):
    b.tube([(s * 0.42, 0, 2.7), (0, 0, 2.28)], 0.035, WOOD[2], seg=8)
    for i in range(5): d = (i - 2) * 0.034; b.tube([(s * -0.13 + d * 0.7, -0.135, 2.62 + d), (s * 0.13 + d * 0.7, -0.135, 2.88 + d)], 0.017, '#c2a674', seg=6)
snow_strip(b, -0.77, -0.12, -0.03, 2.835, 0.085, 0.075, 3); snow_strip(b, 0.12, 0.76, -0.03, 2.835, 0.085, 0.065, 8); heap(b, (0, 0, 3.69), 0.125, 0.125, 0.12, 2, n=22, m=6); b.obj('gipfelkreuz')

# ---------- Wichtel: Glockenmantel, Rauschebart, geknickte Zipfelmütze; Arm und Stiefel beweglich ----------
for k, (coat, coat2, hat, hat2) in enumerate((('#2f7040', '#235632', '#c62f28', '#9c201c'), ('#365f9c', '#28497b', '#dc5a24', '#b04218'), ('#94612e', '#744a20', '#b02063', '#861649'))):
    w = B(0.05); f = lambda a, z: 1 + 0.05 * math.cos(a * 7 + z * 9) * sst(0.2, 0.05, z)
    prof = [(0.035, 0.046), (0.088, 0.043), (0.093, 0.055), (0.086, 0.09), (0.077, 0.13), (0.064, 0.17), (0.045, 0.2), (0.02, 0.212)]
    w.loft([[(math.cos(2 * math.pi * i / 28) * r * f(2 * math.pi * i / 28, z), math.sin(2 * math.pi * i / 28) * r * f(2 * math.pi * i / 28, z) * 0.94, z) for i in range(28)] for r, z in prof], lambda p, c=coat, d=coat2: C(d if p[2] < 0.06 else c), noise=0.06)
    w.lathe([(0.0795, 0.108), (0.085, 0.112), (0.085, 0.124), (0.078, 0.128)], '#2b1c14', seg=28, scale=(1, 0.94)); w.box((0, -0.083, 0.118), (0.03, 0.01, 0.024), '#e2b43c', ch=0.003)
    w.ell((0, -0.004, 0.236), (0.056, 0.052, 0.052), '#efc3a0', seg=22, rings=14); w.ell((0, -0.062, 0.232), (0.0165, 0.017, 0.015), '#e88f78', seg=14)
    for s in (-1, 1):
        w.ell((s * 0.021, -0.0505, 0.2465), (0.0066, 0.005, 0.0085), '#1c1410', seg=10); w.ell((s * 0.034, -0.045, 0.228), (0.013, 0.009, 0.01), '#e9a088', seg=12); w.ell((s * 0.055, -0.004, 0.234), (0.012, 0.013, 0.017), '#eab994', seg=12)
        w.tube([(s * 0.004, -0.066, 0.222), (s * 0.022, -0.068, 0.219), (s * 0.042, -0.056, 0.226)], 0.0095, '#f4f0e8', seg=8)   # Schnurrbart
        w.tube([(s * 0.012, -0.054, 0.259), (s * 0.03, -0.05, 0.258)], 0.0055, '#f0ece2', seg=6)
    rows = []   # Bart: von Ohr zu Ohr, läuft spitz auf den Mantel zu, mit Strähnen
    for j in range(9):
        t = j / 8; z = 0.223 - 0.112 * t; hw = 0.054 * (1 - t) ** 0.6 + 0.004; y = -0.034 - 0.046 * t ** 0.8; row = []
        for i in range(18):
            a = 2 * math.pi * i / 18; g_ = 1 + 0.1 * math.sin(i * 2.6 + t * 5); row.append((math.cos(a) * hw * g_, y + math.sin(a) * 0.021 * (1 - 0.6 * t) * g_, z + 0.012 * math.cos(a * 2) * (1 - t)))
        rows.append(row)
    w.loft(aussen(rows), '#f3efe6', noise=0.05)
    bend = [(0, 0.0, 0.262, 0.0655), (0, 0.004, 0.285, 0.058), (0.002, 0.012, 0.325, 0.043), (0.008, 0.024, 0.365, 0.03), (0.024, 0.04, 0.4, 0.02), (0.05, 0.05, 0.412, 0.0125), (0.071, 0.052, 0.4, 0.008)]
    pts = [Vector(p) for p in resample([Vector(q[:3]) for q in bend], 15)]; rr = [spline([(i / 6, q[3]) for i, q in enumerate(bend)], i / 14) for i in range(15)]; rows = []
    for i, p in enumerate(pts):
        d = (pts[min(14, i + 1)] - pts[max(0, i - 1)]).normalized(); u = Vector((1, 0, 0)); u = (u - d * u.dot(d)).normalized(); v = d.cross(u); r = rr[i] * (1 + 0.05 * math.sin(i * 2.1)); rows.append([tuple(p + (u * math.cos(2 * math.pi * j / 20) + v * math.sin(2 * math.pi * j / 20)) * r) for j in range(20)])
    w.loft(aussen(rows), lambda p, c=hat, d=hat2: mix(c, d, 0.5 + 0.9 * nv(p[0] * 20, p[1] * 20, p[2] * 26)), noise=0.04); w.tube([(math.cos(2 * math.pi * i / 22) * 0.064, math.sin(2 * math.pi * i / 22) * 0.062, 0.264 + 0.003 * math.sin(i * 2.4)) for i in range(22)], 0.0125, '#f2f0ec', seg=8, cyclic=True); w.ell((0.074, 0.052, 0.394), (0.017, 0.017, 0.017), '#f6f3ee', seg=14)
    arm = lambda s: [(s * 0.058, 0, 0.19), (s * 0.075, -0.004, 0.155), (s * 0.083, -0.014, 0.12)]
    def armteil(b, s): b.tube(arm(s), 0.019, coat, seg=10); b.lathe([(0.017, 0.0), (0.0235, 0.003), (0.0235, 0.012), (0.017, 0.015)], '#f0ede8', M=T(s * 0.0825, -0.013, 0.112), seg=14); b.ell((s * 0.0845, -0.017, 0.1), (0.017, 0.019, 0.021), hat2, seg=14); b.ell((s * 0.072, -0.028, 0.104), (0.007, 0.009, 0.011), hat2, seg=10)
    armteil(w, -1); w.obj('wichtel%d' % k); a_ = B(0.05); armteil(a_, 1); a_.obj('wichtel%dArm' % k, pivot=(0.058, 0, 0.19))
f = B(0.05); f.tube([(0, 0, 0.075), (0, 0, 0.03)], 0.021, '#3b2618', seg=10); f.ell((0, -0.012, 0.018), (0.024, 0.038, 0.019), '#33200f', seg=14); f.lathe([(0.021, 0.05), (0.027, 0.054), (0.027, 0.064), (0.021, 0.068)], '#d9cbb4', seg=14); f.obj('wichtelFuss')

for n, k in (('stumpf', 0.45), ('raufe', 0.45), ('brunnen', 0.45), ('runensockel', 0.4), ('rune0', 0.5), ('rune1', 0.5), ('rune2', 0.5), ('rune3', 0.5), ('steinmann0', 0.25), ('steinmann1', 0.25), ('steinmann2', 0.25), ('wichtel0', 0.7), ('wichtel1', 0.7), ('wichtel2', 0.7)):   # Flächen sparen
    from bl import _decimate
    o = bpy.data.objects[n]; flat = [p.use_smooth for p in o.data.polygons]; _decimate(o, k)
report('maerchen'); export('maerchen')
