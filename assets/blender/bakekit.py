"""Baukasten für die Backstube (bakery.py, backstube.py, cookies.py): viele kleine Teile in EINEM Netz sammeln.
Farben als Vertexfarben (Material 'paint' weiß), damit jedes Objekt nur einen Zeichenaufruf braucht; eigene Materialnamen nur für
Teile, die das Spiel umfärbt oder leuchten lässt. Rundungen richten sich nach FACE_SCALE (0.4 = Standard).
Alle Koordinaten in Blender-Weltkoordinaten (vorne = -Y, oben = Z)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
from bl import *
import bmesh
from mathutils import noise

_mats = {}


def C(h):
    return srgb(h) if isinstance(h, str) else h


def mat(name, h='#ffffff', rough=0.85):
    if name not in _mats:
        m = material(name, C(h), rough)
        m.diffuse_color = (*C(h), 1)
        _mats[name] = m
    return _mats[name]


def N(n, lo=5):
    """Segmentzahl passend zu FACE_SCALE."""
    return max(lo, int(round(n * math.sqrt(FACE_SCALE / 0.4))))


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(deg, axis):
    return Matrix.Rotation(math.radians(deg), 4, axis)


XZ = R(90, 'X')   # Umriss in (x, z) zeichnen: lokal (x, y, z) -> Welt (x, -z, y), Dicke läuft nach -Y (vorne)


def area2(poly):
    return sum(poly[i - 1][0] * poly[i][1] - poly[i][0] * poly[i - 1][1] for i in range(len(poly)))


def ccw(poly):
    return list(poly) if area2(poly) > 0 else list(reversed(poly))


def inset(poly, d):
    """Umriss (CCW) um d nach innen versetzen (für kleine d, z. B. gerundete Keksränder)."""
    n = len(poly); out = []
    for i in range(n):
        a, b, c = Vector(poly[i - 1]), Vector(poly[i]), Vector(poly[(i + 1) % n])
        e1 = (b - a).normalized(); e2 = (c - b).normalized()
        n1 = Vector((-e1.y, e1.x)); n2 = Vector((-e2.y, e2.x))
        m = (n1 + n2)
        if m.length < 1e-6: m = n1.copy()
        m.normalize()
        k = d / max(0.45, m.dot(n1))
        out.append(tuple(b + m * k))
    return out


def smooth_closed(pts, sub=4):
    """Geschlossene Catmull-Rom-Kurve durch die Punkte."""
    n = len(pts); out = []
    for i in range(n):
        p0, p1, p2, p3 = (Vector(pts[(i + k - 1) % n]) for k in range(4))
        for s in range(sub):
            t = s / sub
            q = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
            out.append(tuple(q))
    return out


def grain_k(h):
    """Kornstärke 0..1 aus der Farbe (Vertex-Alpha; opake Materialien ignorieren Alpha, detail.js liest es als Bump-Stärke):
    Schnee/Creme 1,0, Stein und Putz 0,9, Holz 0,85, Stoff/Lack 0,55, Metall (Messing, Eisen, dunkle Graus) 0,1. Unbekannt (Funktionsfarben) 0,7."""
    if not isinstance(h, str): return 0.7
    import colorsys
    r, g, b = (int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4))
    hu, s, v = colorsys.rgb_to_hsv(r, g, b); hu *= 360
    if s < 0.2 and v > 0.85: return 1.0                               # Schnee, Creme, Zuckerguss
    if s < 0.2: return 0.1 if v < 0.4 else 0.9                       # Eisen/Graphit vs. Stein
    if 30 <= hu <= 55 and s > 0.6 and v > 0.7: return 0.1             # Gold, Messing
    if 10 <= hu <= 50 and 0.25 <= s <= 0.85 and 0.2 <= v <= 0.85: return 0.85   # Holz
    return 0.55                                                       # Stoff, Lack, Farbe


def curve(pts, sub=4):
    """Offene Catmull-Rom-Kurve durch die Punkte (beliebig viele Werte je Punkt, z. B. Ort und Radius)."""
    P = [tuple(p) for p in pts]; out = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for s in range(sub):
            t = s / sub
            out.append(tuple(0.5 * (2 * q + (-p + r) * t + (2 * p - 5 * q + 4 * r - u) * t * t + (-p + 3 * q - 3 * r + u) * t ** 3) for p, q, r, u in zip(a, b, c, d)))
    return out + [P[-1]]


def round_box(size, r, k=2, n=1, puff=0.0, rough=0.0):
    """Quader mit wirklich runden Kanten (Radius r, k Stufen je 45°), n Teile je Fläche. puff: Flächen wölben sich um so viel nach außen (Polster), rough: unregelmäßig (Bruchstein)."""
    h = [s / 2 for s in size]; r = min(r, *(x * 0.98 for x in h)); inn = [x - r for x in h]
    arc = [r * math.tan(math.radians(45) * j / k) for j in range(1, k + 1)]
    ax = [[-i - a for a in reversed(arc)] + [-i + 2 * i * j / n for j in range(n + 1)] + [i + a for a in arc] for i in inn]
    vs, ix, fs = [], {}, []; sd = Vector((random.uniform(-50, 50), random.uniform(-50, 50), random.uniform(-50, 50))) if rough else None
    def vert(p):
        key = tuple(round(x, 5) for x in p)
        if key not in ix:
            q = Vector([max(-i, min(i, x)) for x, i in zip(p, inn)]); o = q + (Vector(p) - q).normalized() * r; ix[key] = len(vs)
            if puff:
                t = [o[a] / h[a] for a in range(3)]
                o = Vector([o[a] + puff * t[a] * (1 - t[(a + 1) % 3] ** 2) * (1 - t[(a + 2) % 3] ** 2) for a in range(3)])
            if rough: o += noise.noise_vector(o * 7 + sd) * rough + noise.noise_vector(o * 19 + sd) * rough * 0.35
            vs.append(tuple(o))
        return ix[key]
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for sg in (-1, 1):
            def at(i, j): p = [0, 0, 0]; p[a] = sg * h[a]; p[u] = ax[u][i]; p[v] = ax[v][j]; return vert(p)
            for i in range(len(ax[u]) - 1):
                for j in range(len(ax[v]) - 1):
                    q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; fs.append(q if sg > 0 else q[::-1])
    return vs, fs


class B:
    soft = False                           # weich (B.soft = True für ein ganzes Skript): echte Rundungen statt Fasen, mehr Segmente, geschwungene Röhren

    def __init__(self, noise=0.0):
        self.v, self.f, self.c, self.s, self.m = [], [], [], [], []
        self.mats = []
        self.noise = noise
        self.kind, self.kinds = None, {}   # Materialart im Alpha selbst bestimmen: für alles Folgende bzw. je Farbe (sonst grain_k)

    # ---- Grundbaustein ----
    def add(self, verts, faces, col, m='paint', smooth=False, M=None, noise=None):
        if m not in self.mats:
            self.mats.append(m)
        mi = self.mats.index(m)
        base = len(self.v)
        vs = [Vector(p) for p in verts]
        if M is not None:
            vs = [M @ p for p in vs]
        nz = self.noise if noise is None else noise
        gk = (self.kind or (1.0 if callable(col) else self.kinds.get(col) or grain_k(col))) if m in ('paint', 'interior') else 1.0   # Alpha nur bei opaken Sammelmaterialien (Glas/Fenster nutzen Alpha wirklich)
        k = 1.0 + (random.random() - 0.5) * nz if nz else 1.0
        for p in vs:
            r, g, b = col(p) if callable(col) else C(col)
            self.v.append(p); self.c.append((r * k, g * k, b * k, gk))
        for fc in faces:
            self.f.append([base + i for i in fc]); self.s.append(smooth); self.m.append(mi)
        return self

    def quad(self, a, b, c, d, col, m='paint', **kw):
        """Ein Viereck, Normale nach der Rechte-Hand-Regel (a→b→c gegen den Uhrzeigersinn von vorne gesehen)."""
        return self.add([a, b, c, d], [(0, 1, 2, 3)], col, m, **kw)

    def box(self, c, size, col, m='paint', ch=0.0, rot=None, noise=None, smooth=False, M=None, puff=0.0, rough=0.0, keep=None):
        """keep(p): nur Flächen behalten, die eine solche Ecke haben (was in anderem steckt, sieht niemand); nur für weiche Quader."""
        sx, sy, sz = (s / 2 for s in size)
        M = (M if M is not None else Matrix.Identity(4)) @ T(*c) @ (rot if rot is not None else Matrix.Identity(4))
        if self.soft and (ch >= 0.03 or puff or rough):
            vs, fs = round_box(size, ch, 3 if ch >= 0.055 else 2, (5 if max(size) > 0.3 else 2) if puff else 2 if rough else 1, puff, rough)
            if keep: fs = [f for f in fs if any(keep(vs[i]) for i in f)]
            return self.add(vs, fs, col, m, True, M, noise)
        if ch > 0:
            ch = min(ch, sx * 0.9, sy * 0.9, sz * 0.9)
            bm = bmesh.new()
            for ix in (-1, 1):
                for iy in (-1, 1):
                    for iz in (-1, 1):
                        bm.verts.new((ix * sx, iy * (sy - ch), iz * (sz - ch)))
                        bm.verts.new((ix * (sx - ch), iy * sy, iz * (sz - ch)))
                        bm.verts.new((ix * (sx - ch), iy * (sy - ch), iz * sz))
            bmesh.ops.convex_hull(bm, input=bm.verts)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
            bm.verts.index_update()
            vs = [tuple(v.co) for v in bm.verts]
            fs = [[v.index for v in f.verts] for f in bm.faces]
            bm.free()
            return self.add(vs, fs, col, m, smooth, M, noise)
        vs = [(x, y, z) for z in (-sz, sz) for y in (-sy, sy) for x in (-sx, sx)]
        fs = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
        return self.add(vs, fs, col, m, smooth, M, noise)

    def lathe(self, prof, col, m='paint', seg=16, M=None, smooth=True, noise=None, scale=(1, 1)):
        """Drehkörper um Z: prof = [(r, z)]; aufwärts = Normalen nach außen, abwärts = zur Achse (Innenwand von Schalen)."""
        seg = N(seg * (1.7 if self.soft else 1), 10 if self.soft else 6)
        vs, rows = [], []
        for r, z in prof:
            if r < 1e-6:
                rows.append([len(vs)] * seg); vs.append((0, 0, z))
            else:
                rows.append(list(range(len(vs), len(vs) + seg)))
                vs += [(math.cos(2 * math.pi * j / seg) * r * scale[0], math.sin(2 * math.pi * j / seg) * r * scale[1], z) for j in range(seg)]
        fs = []
        for i in range(len(rows) - 1):
            for j in range(seg):
                q = [rows[i][j], rows[i][(j + 1) % seg], rows[i + 1][(j + 1) % seg], rows[i + 1][j]]
                u = []
                for x in q:
                    if x not in u: u.append(x)
                if len(u) >= 3: fs.append(u)
        return self.add(vs, fs, col, m, smooth, M, noise)

    def cyl(self, c, r, h, col, m='paint', seg=12, r2=None, M=None, rot=None, smooth=True, noise=None, caps=True):
        """Zylinder/Kegelstumpf, c = Mitte; Achse Z (rot dreht um die Mitte)."""
        r2 = r if r2 is None else r2
        Mx = T(*c) @ (rot if rot is not None else Matrix.Identity(4))
        if M is not None: Mx = M @ Mx
        e = min(0.02, h * 0.3, r * 0.3, r2 * 0.3)
        if self.soft and smooth and caps and r >= 0.02:   # Kante gerundet statt messerscharf
            q = [(e * (1 - math.cos(a)), e * (1 - math.sin(a))) for a in (math.radians(90 * i / 3) for i in range(4))]   # (nach innen, nach unten) von der Seite zum Deckel
            return self.lathe([(0, -h / 2), (r - e * 1.6, -h / 2)] + [(r - x, -h / 2 + z) for x, z in reversed(q)] + [(r2 - x, h / 2 - z) for x, z in q] + [(r2 - e * 1.6, h / 2), (0, h / 2)], col, m, seg, Mx, True, noise)
        if smooth:   # Mantel und Deckel getrennt, damit die Kante scharf bleibt
            self.lathe([(r, -h / 2), (r2, h / 2)], col, m, seg, Mx, True, noise)
            if caps:
                if r > 1e-6: self.lathe([(0, -h / 2), (r, -h / 2)], col, m, seg, Mx, False, noise)
                if r2 > 1e-6: self.lathe([(r2, h / 2), (0, h / 2)], col, m, seg, Mx, False, noise)
            return self
        prof = ([(0, -h / 2)] if caps else []) + [(r, -h / 2), (r2, h / 2)] + ([(0, h / 2)] if caps else [])
        return self.lathe(prof, col, m, seg, Mx, False, noise)

    def ell(self, c, radii, col, m='paint', seg=12, rings=8, M=None, rot=None, noise=None, smooth=True):
        if max(radii) < 0.035:   # Knöpfe, Beeren, Lämpchen: grob genügt
            seg, rings = min(seg, 6), min(rings, 4)
        rings = N(rings * (1.6 if self.soft else 1), 4)
        Mx = T(*c) @ (rot if rot is not None else Matrix.Identity(4)) @ Matrix.Diagonal((*radii, 1))
        if M is not None: Mx = M @ Mx
        prof = [(math.sin(math.pi * i / rings), -math.cos(math.pi * i / rings)) for i in range(rings + 1)]
        prof[-1] = (0, 1)
        if callable(col):
            return self.lathe(prof, col, m, seg, Mx, smooth, noise)
        return self.lathe(prof, col, m, seg, Mx, smooth, noise)

    def prism(self, poly, z0, z1, col, m='paint', M=None, noise=None, smooth_side=False, bottom=True):
        """Umriss poly [(x, y)] von z0 bis z1 hochziehen (konkave Umrisse erlaubt)."""
        p = ccw(poly); n = len(p)
        vs = [(x, y, z0) for x, y in p] + [(x, y, z1) for x, y in p]
        caps = [list(range(n, 2 * n))] + ([list(range(n - 1, -1, -1))] if bottom else [])
        self.add(vs, caps, col, m, False, M, noise)
        sides = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self.add(vs, sides, col, m, smooth_side, M, noise)

    def slabs(self, rings, col, m='paint', M=None, noise=None, smooth=True, top=True, bottom=True):
        """Gestapelte Umrisse [(poly, z), …] (gleich viele Punkte, CCW) verbinden, z. B. gerundeter Keks."""
        n = len(rings[0][0])
        vs = [(x, y, z) for p, z in rings for x, y in p]
        fs = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(len(rings) - 1) for i in range(n)]
        self.add(vs, fs, col, m, smooth, M, noise)
        if top:
            self.add([(x, y, rings[-1][1]) for x, y in rings[-1][0]], [list(range(n))], col, m, False, M, noise)
        if bottom:
            self.add([(x, y, rings[0][1]) for x, y in rings[0][0]], [list(range(n - 1, -1, -1))], col, m, False, M, noise)
        return self

    def tube(self, pts, r, col, m='paint', seg=6, cyclic=False, M=None, noise=None, smooth=True, caps=True):
        """Röhre entlang pts; r = Zahl oder Liste je Punkt."""
        rr0 = max(r) if isinstance(r, (list, tuple)) else r
        if self.soft and rr0 >= 0.006:
            seg = max(6, seg * 1.6)
            if 3 <= len(pts) <= 7 and not cyclic:   # wenige Stützpunkte: geschwungen statt geknickt
                c = curve([(*p, q) for p, q in zip(pts, r if isinstance(r, (list, tuple)) else [r] * len(pts))]); pts, r = [p[:3] for p in c], [p[3] for p in c]
            elif cyclic and len(pts) <= 24: pts = smooth_closed(pts, 2)
        if rr0 < 0.012: seg = min(seg, 6 if self.soft else 4)   # dünne Drähte und Spritzlinien
        seg = N(seg, 3)
        P = [Vector(p) for p in pts]; n = len(P)
        rr = r if isinstance(r, (list, tuple)) else [r] * n
        tang = []
        for i in range(n):
            a = P[(i - 1) % n] if (cyclic or i > 0) else P[i]
            b = P[(i + 1) % n] if (cyclic or i < n - 1) else P[i]
            tang.append((b - a).normalized())
        nrm = tang[0].orthogonal().normalized()
        vs = []
        for i in range(n):
            nrm = (nrm - tang[i] * nrm.dot(tang[i])).normalized()
            bi = tang[i].cross(nrm)
            for j in range(seg):
                a = 2 * math.pi * j / seg
                vs.append(tuple(P[i] + (nrm * math.cos(a) + bi * math.sin(a)) * rr[i]))
        fs = []
        for i in range(n if cyclic else n - 1):
            k = (i + 1) % n
            for j in range(seg):
                fs.append((i * seg + j, i * seg + (j + 1) % seg, k * seg + (j + 1) % seg, k * seg + j))
        self.add(vs, fs, col, m, smooth, M, noise)
        if caps and not cyclic:
            self.add(vs[:seg], [list(range(seg - 1, -1, -1))], col, m, False, M, noise)
            self.add(vs[-seg:], [list(range(seg))], col, m, False, M, noise)
        return self

    # ---- Weiches und Gewachsenes ----
    def pillow(self, size, col, M, motif=None, mcol=None, n=14):
        """Sofakissen in der Ebene x/y (Dicke z): prall in der Mitte, dünne Naht, leicht gezipfelte Ecken. motif: Umriss [(x, y)] als Aufnäher auf der Oberseite."""
        sx, sy, sz = (s / 2 for s in size)
        def z(u, v): return sz * max(0.0, (1 - abs(u) ** 2.6) * (1 - abs(v) ** 2.6)) ** 0.5
        def pt(u, v, s): return (sx * u * (1 - 0.1 * (1 - v * v)), sy * v * (1 - 0.1 * (1 - u * u)), s * z(u, v))
        g = [math.sin(math.pi / 2 * (-1 + 2 * i / n)) for i in range(n + 1)]   # zum Rand hin dichter
        for s in (1, -1):
            vs = [pt(u, v, s) for v in g for u in g]; w = n + 1
            fs = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(n) for i in range(n)]
            self.add(vs, fs if s > 0 else [f[::-1] for f in fs], col, smooth=True, M=M)
        if motif:
            p = ccw(motif); m = len(p); vs = [(0, 0, z(0, 0) + 0.004)]
            for k in (0.35, 0.7, 0.93, 1.0): vs += [(x * k, y * k, z(x * k / sx * 1.06, y * k / sy * 1.06) + (0.004 if k < 0.99 else -0.004)) for x, y in p]
            fs = [(0, 1 + i, 1 + (i + 1) % m) for i in range(m)] + [(1 + k * m + i, 1 + (k + 1) * m + i, 1 + (k + 1) * m + (i + 1) % m, 1 + k * m + (i + 1) % m) for k in range(3) for i in range(m)]
            self.add(vs, fs, mcol, smooth=True, M=M)
        return self

    def loft(self, rows, col, M=None, closed=True, caps=True, noise=None):
        """Glatte Haut über gleich lange Punktreihen; closed: jede Reihe ist ein Ring, sonst eine offene Bahn (Tuch)."""
        n = len(rows[0]); vs = [p for r in rows for p in r]; e = n if closed else n - 1
        self.add(vs, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rows) - 1) for i in range(e)], col, smooth=True, M=M, noise=noise)
        if closed and caps:
            self.add(rows[0], [list(range(n - 1, -1, -1))], col, M=M, noise=noise); self.add(rows[-1], [list(range(n))], col, M=M, noise=noise)
        return self

    def needles(self, p, d, length=0.06, count=30, cols=('#2a6e48', '#37895a', '#1f5c3c'), spread=0.9, w=0.0045):
        """Büschel Tannennadeln um p, bevorzugt in Richtung d (Länge 1): schlanke dreiseitige Spitzen."""
        p, d = Vector(p), Vector(d)
        for _ in range(count):
            a = (d + Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))) * spread).normalized(); L = length * random.uniform(0.65, 1.1)
            u = a.orthogonal().normalized(); v = a.cross(u); q = p + Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1))) * length * 0.35
            self.add([q + (u * math.cos(t) + v * math.sin(t)) * w for t in (0, 2.094, 4.189)] + [q + a * L], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], random.choice(cols), smooth=True, noise=0.35)
        return self

    # ---- Objekt erzeugen ----
    def obj(self, name, pivot=(0, 0, 0), parent=None):
        """Netz anlegen; Ursprung = pivot (Weltkoordinaten), Geometrie bleibt an ihrem Platz."""
        pv = Vector(pivot)
        me = bpy.data.meshes.new(name + 'Mesh')
        me.from_pydata([tuple(p - pv) for p in self.v], [], self.f)
        for mn in self.mats:
            me.materials.append(mat(mn))
        for i, p in enumerate(me.polygons):
            p.material_index = self.m[i]; p.use_smooth = self.s[i]
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, col in enumerate(self.c):
            attr.data[i].color = col
        me.color_attributes.active_color = attr
        me.update()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        o['blended'] = True   # Flächenzahl selbst bestimmt, nicht von export() ausdünnen lassen
        _place(o, pv, parent)
        return o


def _place(o, pv, parent):
    if parent is not None:
        o.parent = parent
        o.location = Vector(pv) - world_loc(parent)
    else:
        o.location = pv


def world_loc(o):
    p = Vector((0, 0, 0))
    while o is not None:
        p += o.location; o = o.parent
    return p


def empty(name, loc, parent=None):
    """Ankerpunkt (leerer Knoten)."""
    o = bpy.data.objects.new(name, None); o.empty_display_size = 0.1
    bpy.context.scene.collection.objects.link(o)
    _place(o, Vector(loc), parent)
    return o


BRICKS = ['#a8432f', '#b5503a', '#963a29', '#bd6044', '#8c3a2c']


def bricks(b, org, u, width, z0, z1, bw=0.26, bh=0.125, holes=()):
    """Ziegel als einzelne Flächen knapp vor der Wand: org = untere linke Ecke (von außen gesehen), u = Richtung nach rechts.
    holes: [(s0, s1, z0, z1)] ausgesparte Bereiche entlang u."""
    u = Vector(u); n = u.cross(Vector((0, 0, 1)))
    org = Vector(org) + n * 0.006
    rows = int(round((z1 - z0) / bh)); h = (z1 - z0) / rows
    for r in range(rows):
        za, zb = z0 + r * h + 0.006, z0 + (r + 1) * h - 0.006
        s = -(r % 2) * bw / 2
        while s < width - 0.02:
            a, e = max(0.0, s + 0.006), min(width, s + bw - 0.006)
            s += bw
            spans = [(a, e)]
            for h0, h1, hz0, hz1 in holes:
                if zb <= hz0 or za >= hz1: continue
                nxt = []
                for p, q in spans:
                    if q <= h0 or p >= h1: nxt.append((p, q)); continue
                    if p < h0: nxt.append((p, h0))
                    if q > h1: nxt.append((h1, q))
                spans = nxt
            for p, q in spans:
                if q - p < 0.03: continue
                P = lambda x, z: tuple(org + u * x + Vector((0, 0, z - org.z)))
                col = random.choice(BRICKS)
                b.quad(P(p, za), P(q, za), P(q, zb), P(p, zb), col)


def report(tag):
    bpy.context.view_layer.update()
    for o in sorted(bpy.data.objects, key=lambda o: o.name):
        w = world_loc(o)
        if o.type != 'MESH':
            print('NODE', tag, o.name, 'EMPTY origin', tuple(round(x, 3) for x in w), 'parent', o.parent.name if o.parent else '-')
            continue
        vs = [v.co for v in o.data.vertices]
        lo = tuple(round(min(v[i] for v in vs), 3) for i in range(3)); hi = tuple(round(max(v[i] for v in vs), 3) for i in range(3))
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        print('NODE', tag, o.name, 'origin', tuple(round(x, 3) for x in w), 'local', lo, hi, 'tris', tris,
              'mats', [m.name for m in o.data.materials], 'parent', o.parent.name if o.parent else '-')
