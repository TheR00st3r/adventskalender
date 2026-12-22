"""Figuren der lebenden Krippe (je eine GLB): baby, maria, josef, shepherd, shepherdess, angel.
Alles in Vertexfarben (Material „cloth“); „pupil“/„shine“ bleiben im Spiel unbeleuchtet. Bewegliche Knoten: head (mit eyes/shine,
im Spiel angehängt), beim Engel wingL/wingR und halo."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
import bl
from bl import *

SKIN = srgb('#f3c3a0'); PINK = srgb('#e98f8a'); LIP = srgb('#a8524c'); DARK = srgb('#17100e'); WHITE = srgb('#ffffff')
M = {}


def start():
    reset()
    M['cloth'] = material('cloth', (1, 1, 1))
    M['pupil'] = material('pupil', DARK, 0.3)
    M['shine'] = material('shine', WHITE, 0.2)


def P(o, col, noise=0.035, mat='cloth'):
    """Objekt einfärben (Farbe oder Funktion(w, n)) und Material setzen."""
    o.data.materials.clear(); o.data.materials.append(M[mat])
    bpy.context.view_layer.update()
    paint_world(o, col if callable(col) else (lambda w, n: col), noise=noise)
    return o


def node(name, parts):
    o = join(parts, name) if len(parts) > 1 else parts[0]
    o.name = name
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def turn(objs, pivot, mat):
    """Fertige Knoten (Ursprung noch bei 0) um pivot drehen, fest im Netz."""
    T = Matrix.Translation(Vector(pivot))
    for o in objs: o.data.transform(T @ mat.to_4x4() @ T.inverted())


def E(loc, scale, col, rot=(0, 0, 0), seg=20, rings=14, noise=0.035):
    return P(ellipsoid('e', loc, scale, seg=seg, rings=rings, rot=rot), col, noise)


def soft(parts, col, voxel, smooth, faces, noise=0.035):
    o = join(parts, 'soft')
    blend_smooth(o, voxel=voxel, smooth_iters=smooth, target_faces=faces)
    return P(o, col, noise)


def line(pts, r, col, taper=False, mat='cloth'):
    return P(tube('t', pts, r, taper=taper, res=8), col, 0, mat)


def sd(a, b, w):
    return max(0.0, 1.0 - abs(a - b) / w)


# ---------- Gewand: Ringe von unten nach oben, unten mit weichen Falten ----------
def robe(rows, col, folds=9, depth=0.07, fold_top=0.55, seg=64, hem=None, hem_h=0.045):
    """rows: [(z, rx, ry, y), ...]"""
    zs = [r[0] for r in rows]; z0, z1 = zs[0], zs[-1]
    kx = [(r[0], r[1]) for r in rows]; ky = [(r[0], r[2]) for r in rows]; ko = [(r[0], r[3]) for r in rows]
    n = 30; secs = []
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n
        k = max(0.0, 1.0 - (z - z0) / max(1e-6, fold_top - z0))
        ring = []
        for j in range(seg):
            a = 2 * math.pi * j / seg
            f = 1.0 + depth * k * (math.sin(a * folds) + 0.4 * math.sin(a * (folds * 2 + 1) + 1.3))
            ring.append((math.sin(a) * spline(kx, z) * f, spline(ko, z) - math.cos(a) * spline(ky, z) * f, z))
        secs.append(ring)
    o = loft('robe', secs, closed=True)

    def c(w, nn):
        base = col(w, nn) if callable(col) else col
        if nn.z < -0.9: return tuple(v * 0.8 for v in base)   # Boden (beim schwebenden Engel von unten zu sehen)
        if hem and w.z < z0 + hem_h: return hem
        a = math.atan2(w.x, -w.y)
        k = max(0.0, 1.0 - (w.z - z0) / max(1e-6, fold_top - z0))
        shade = 1.0 + 0.16 * k * math.sin(a * folds)
        return tuple(min(1.0, v * shade) for v in base)
    return P(o, c, 0.03)


def shell(rows, col, a0, a1, thick=0.022, seg=48, folds=7, depth=0.05):
    """Offener Umhang: Winkelbereich a0..a1 (Grad, 0 = vorne), rows wie bei robe (von unten nach oben)."""
    kx = [(r[0], r[1]) for r in rows]; ky = [(r[0], r[2]) for r in rows]; ko = [(r[0], r[3]) for r in rows]
    z0, z1 = rows[0][0], rows[-1][0]; n = 22; secs = []
    for i in range(n + 1):
        z = z0 + (z1 - z0) * i / n; k = 1.0 - i / n
        ring = []
        for j in range(seg + 1):
            a = math.radians(a0 + (a1 - a0) * j / seg)
            f = 1.0 + depth * k * math.sin(a * folds * 1.7)
            ring.append((math.sin(a) * spline(kx, z) * f, spline(ko, z) - math.cos(a) * spline(ky, z) * f, z))
        secs.append(ring)
    o = loft('shell', secs, closed=False)
    solidify(o, thick, 0.0)
    for p in o.data.polygons: p.use_smooth = True
    return P(o, col, 0.03)


def drape(c, R, length, col, hang=(), thick=0.02, waves=0, amp=0.0, seg=72, n=30, top=1.75):
    """Haare oder Schleier: Kuppel um den Kopf, die je Richtung unterschiedlich weit herabfällt.
    c Kopfmitte, R (rx, ry, rz), length: [(Grad von vorne, Bogenlänge ab Scheitel)], hang: [(z unter der Mitte (negativ nach unten, aufsteigend), Radius-Faktor)]."""
    c = Vector(c); secs = [[None] * seg for _ in range(n + 1)]
    for j in range(seg):
        deg = -180 + 360 * j / seg; a = math.radians(deg)
        path = []
        for i in range(25):
            th = top * i / 24
            path.append((math.sin(th) * math.sin(a) * R[0], -math.sin(th) * math.cos(a) * R[1], math.cos(th) * R[2]))
        zt = math.cos(top) * R[2]; rr = math.sin(top)
        for i in range(1, 25):
            z = zt - 0.9 * i / 24
            f = spline(list(hang), z) if hang else 1.0
            path.append((rr * f * math.sin(a) * R[0], -rr * f * math.cos(a) * R[1], z))
        d = [0.0]
        for i in range(1, len(path)): d.append(d[-1] + (Vector(path[i]) - Vector(path[i - 1])).length)
        want = spline(length, abs(deg))
        cut = [path[0]]
        for i in range(1, len(path)):
            if d[i] >= want:
                t = (want - d[i - 1]) / max(1e-9, d[i] - d[i - 1]); cut.append(tuple(Vector(path[i - 1]).lerp(Vector(path[i]), t))); break
            cut.append(path[i])
        pts = resample(cut, n + 1)
        for i, p in enumerate(pts):
            k = i / n
            w = 1.0 + amp * k * math.sin(a * waves + k * 5.0) if waves else 1.0
            secs[i][j] = (c.x + p[0] * w, c.y + p[1] * w, c.z + p[2])
    o = loft('drape', secs, closed=True, caps=(False, False))
    solidify(o, thick, 0.0)
    for p in o.data.polygons: p.use_smooth = True

    def cf(w, nn):
        base = col(w, nn) if callable(col) else col
        if waves:
            s = 1.0 + 0.22 * math.sin(math.atan2(w.x - c.x, -(w.y - c.y)) * waves + (c.z - w.z) * 26.0)
            return tuple(min(1.0, v * s) for v in base)
        return base
    return P(o, cf, 0.03)


def sleeve(pts, r0, r1, col, cuff=None, seg=20):
    path = [Vector(p) for p in resample(pts, 14)]; secs = []
    for i, p in enumerate(path):
        t = i / (len(path) - 1)
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        u = d.orthogonal().normalized() if not secs else (u - d * u.dot(d)).normalized()
        v = d.cross(u)
        r = r0 + (r1 - r0) * t
        secs.append([tuple(p + (u * math.cos(2 * math.pi * j / seg) + v * math.sin(2 * math.pi * j / seg)) * r) for j in range(seg)])
    o = loft('sleeve', secs, closed=True)
    for p in o.data.polygons: p.use_smooth = True
    end = path[-1]
    ax = (path[-1] - path[-3]).normalized()
    return P(join([o, P(ellipsoid('ko', path[0], (r0 * 1.02,) * 3, seg=16, rings=10), col, 0)], 'sleeve'), (lambda w, n: cuff if (cuff and (w - end).length < r1 * 2.2 and (w - end).dot(ax) > -r1 * 0.62) else col), 0.03)   # Kugel schließt die Schulter, Bündchen gerade abgesetzt


def hand(loc, s=1.0, rot=(0, 0, 0)):
    return E(loc, (0.045 * s, 0.043 * s, 0.056 * s), SKIN, rot=rot)


def head(c, r, brow, closed=False, happy=False, lashes=False):
    """Kopf mit Gesicht; gibt (Kopfteile, Augenteile, Glanzteile) zurück."""
    c = Vector(c); k = r / 0.19
    def at(x, y, z): return (c.x + x * k, c.y + y * k, c.z + z * k)
    skin = soft([ellipsoid('h', c, (r, r * 0.98, r * 1.02)), ellipsoid('n', at(0, -0.188, -0.022), (0.026 * k, 0.03 * k, 0.024 * k)),
                 ellipsoid('ch', at(0, -0.06, -0.075), (0.15 * k, 0.12 * k, 0.11 * k))],
                (lambda w, n: SKIN), 0.006, 6, 4200, noise=0.02)
    def tint(w, n):
        q = (w - c) / k
        t = max(sd(math.hypot(q.x - s * 0.105, q.z + 0.05), 0, 0.055) for s in (-1, 1)) if q.y < -0.09 else 0
        t = max(t, 0.55 * sd(math.hypot(q.x, q.z + 0.022), 0, 0.035) if q.y < -0.19 else 0)
        return lerp3(SKIN, PINK, min(1.0, t * 1.5))
    P(skin, tint, 0.015)
    parts = [skin]; eyes = []; shine = []

    def surf(x, z, off=0.002):
        p = ray_snap(skin, at(x, -0.5, z), (0, 1, 0), off)
        return p or at(x, -0.19, z)
    bl._bvh.clear()
    for s in (-1, 1):
        parts.append(line([surf(s * x, 0.082 + dz, 0.004) for x, dz in ((0.04, -0.002), (0.07, 0.012), (0.102, 0.0))], 0.0062 * k, brow))
        if closed:
            up = 1 if happy else -1
            eyes.append(line([surf(s * x, 0.024 + up * dz, 0.004) for x, dz in ((0.04, -0.006), (0.056, 0.008), (0.072, 0.012), (0.088, 0.008), (0.102, -0.006))], 0.0058 * k, DARK, mat='pupil'))
            if lashes: eyes.append(line([surf(s * 0.1, 0.018, 0.004), surf(s * 0.116, 0.006, 0.006)], 0.0042 * k, DARK, mat='pupil'))
        else:
            p = surf(s * 0.07, 0.022, -0.004)
            eyes.append(P(ellipsoid('ey', p, (0.022 * k, 0.012 * k, 0.028 * k), seg=16, rings=10), DARK, 0, 'pupil'))
            shine.append(P(ellipsoid('sh', (p[0] + 0.008 * k, p[1] - 0.012 * k, p[2] + 0.01 * k), (0.0068 * k, 0.004 * k, 0.0085 * k), seg=10, rings=8), WHITE, 0, 'shine'))
    parts.append(line([surf(x, -0.072 + dz, 0.003) for x, dz in ((-0.034, 0.008), (-0.017, -0.004), (0, -0.008), (0.017, -0.004), (0.034, 0.008))], 0.0056 * k, LIP))
    bl._bvh.clear()
    return parts, eyes, shine


def finish(name, body, hd, eyes, shine, neck, tilt=None, extra=(), cam=(0, -3.1, 1.2), target=(0, 0, 0.68)):
    nodes = [node('body', body), node('head', hd), node('eyes', eyes)] + ([node('shine', shine)] if shine else [])
    if tilt: turn(nodes[1:], neck, tilt)
    for o in nodes[1:]: pivot_to(o, neck)
    done(name, cam, target)


def done(name, cam, target):
    export(name, ao=0.55)
    if os.environ.get('PREVIEW'): preview(name, cam=cam, target=target, views=3)


def staff(x, y, h, crook=True):
    wood = srgb('#8a6236')
    parts = [P(rod('st', (x, y, 0.0), (x, y, h), 0.019, verts=10), wood, 0.08)]
    if crook: parts.append(line([(x, y, h - 0.01), (x - 0.005, y, h + 0.075), (x - 0.07, y, h + 0.115), (x - 0.14, y, h + 0.075), (x - 0.145, y, h - 0.005)], 0.019, wood))
    else: parts.append(E((x, y, h), (0.034, 0.034, 0.04), wood))
    return parts


# ---------- Maria (kniend, blauer Mantel mit Schleier, langes braunes Haar) ----------
def maria():
    start()
    ROSE = srgb('#b4495c'); BLUE = srgb('#3a68bd'); DEEP = srgb('#284b93'); GOLD = srgb('#e6c46a'); HAIR = srgb('#6b4025'); LINEN = srgb('#f4ecdb')
    body = [robe([(0.0, 0.355, 0.36, 0.05), (0.07, 0.34, 0.34, 0.05), (0.2, 0.27, 0.27, 0.035), (0.34, 0.2, 0.19, 0.01), (0.45, 0.158, 0.14, 0),
                  (0.58, 0.19, 0.155, 0), (0.68, 0.17, 0.13, 0), (0.74, 0.085, 0.08, 0), (0.8, 0.06, 0.06, 0)], ROSE, folds=10, fold_top=0.42, hem=GOLD, hem_h=0.025)]
    body.append(P(torus('belt', (0, 0, 0.455), 0.152, 0.016), GOLD))
    body[-1].scale = (1.02, 0.93, 1)
    body.append(shell([(0.02, 0.43, 0.43, 0.08), (0.14, 0.38, 0.38, 0.075), (0.32, 0.27, 0.27, 0.05), (0.5, 0.235, 0.205, 0.025), (0.65, 0.235, 0.18, 0.01), (0.74, 0.155, 0.135, 0.01)],
                      (lambda w, n: GOLD if w.z < 0.05 else BLUE), 52, 308, depth=0.07))
    for s in (-1, 1):
        body.append(sleeve([(s * 0.185, -0.01, 0.66), (s * 0.235, -0.07, 0.52), (s * 0.13, -0.19, 0.505), (s * 0.04, -0.235, 0.56)], 0.062, 0.058, BLUE, cuff=GOLD))
        body.append(hand((s * 0.021, -0.252, 0.6), 0.9, rot=(math.radians(18), math.radians(-s * 14), 0)))
    c = (0, -0.012, 0.935); r = 0.178
    hd, eyes, shine = head(c, r, srgb('#7a4c30'), closed=True, lashes=True)
    # Haar: Mittelscheitel, fällt in Wellen vor die Schultern
    hd.append(drape(c, (0.19, 0.188, 0.196), [(0, 0.155), (14, 0.17), (34, 0.215), (52, 0.31), (62, 0.52), (74, 0.58), (100, 0.46), (180, 0.4)],
                    HAIR, hang=[(-0.9, 1.0), (-0.3, 1.04), (-0.17, 0.93), (0.0, 1.0)], waves=15, amp=0.045, thick=0.016))
    locks = []
    for s in (-1, 1):
        locks.append(line([(s * 0.155, -0.095, 0.915), (s * 0.172, -0.115, 0.82), (s * 0.135, -0.145, 0.74), (s * 0.15, -0.172, 0.665), (s * 0.12, -0.178, 0.6)], 0.032, (lambda w, n: HAIR) and HAIR, taper=True))
        locks.append(line([(s * 0.172, -0.06, 0.9), (s * 0.195, -0.08, 0.8), (s * 0.175, -0.12, 0.715), (s * 0.19, -0.13, 0.65)], 0.024, srgb('#7d4c2c'), taper=True))
    body += locks
    veil_len = [(0, 0.105), (20, 0.125), (42, 0.2), (58, 0.33), (72, 0.58), (86, 0.74), (110, 0.8), (140, 0.88), (180, 0.92)]
    hang = [(-0.9, 1.5), (-0.4, 1.42), (-0.26, 1.28), (-0.15, 1.07), (0.0, 1.0)]
    hd.append(drape(c, (0.218, 0.218, 0.222), veil_len, BLUE, hang=hang, thick=0.015, waves=9, amp=0.018, seg=96))
    rim = []
    for d in range(-84, 85, 6):
        L = spline(veil_len, abs(d)); a = math.radians(d)
        th = min(1.75, L / 0.22); extra = max(0.0, L - 1.75 * 0.22)
        z = math.cos(th) * 0.222 - extra
        f = spline(hang, z) if extra > 0 else 1.0
        rr = math.sin(th) * f
        rim.append((c[0] + rr * math.sin(a) * 0.222, c[1] - rr * math.cos(a) * 0.222, c[2] + z))
    hd.append(line(rim, 0.012, LINEN))
    nodes_head = hd
    finish('maria', body, nodes_head, eyes, shine, (0, 0, 0.77), Matrix.Rotation(math.radians(13), 3, 'X'), cam=(-1.2, -2.5, 1.2), target=(0, 0, 0.55))


# ---------- Josef (stehend, brauner Rock, ockerfarbener Umhang, Bart und schulterlanges Haar, Wanderstab) ----------
def josef():
    start()
    BROWN = srgb('#7b5333'); OCHRE = srgb('#b8873f'); LEATHER = srgb('#3e2a1c'); HAIR = srgb('#54341f'); BEARD = srgb('#62402a'); LINEN = srgb('#e8dcc2')
    body = [robe([(0.015, 0.275, 0.25, 0), (0.15, 0.255, 0.23, 0), (0.4, 0.21, 0.18, 0), (0.56, 0.19, 0.16, 0), (0.78, 0.23, 0.175, 0), (0.9, 0.2, 0.15, 0), (0.97, 0.1, 0.09, 0), (1.02, 0.065, 0.065, 0)],
                 BROWN, folds=8, depth=0.055, fold_top=0.5, hem=LEATHER, hem_h=0.03)]
    body.append(P(torus('belt', (0, 0, 0.56), 0.186, 0.02), LEATHER)); body[-1].scale = (1.03, 0.88, 1)
    body.append(line([(0.06, -0.175, 0.55), (0.075, -0.2, 0.46), (0.065, -0.215, 0.36)], 0.014, LEATHER))
    body.append(shell([(0.1, 0.33, 0.31, 0.04), (0.35, 0.275, 0.25, 0.035), (0.6, 0.25, 0.21, 0.02), (0.82, 0.27, 0.205, 0.01), (0.93, 0.225, 0.175, 0.01), (1.0, 0.12, 0.11, 0.01)], OCHRE, 36, 324, depth=0.06))
    for s in (-1, 1): body.append(E((s * 0.115, -0.1, 0.035), (0.075, 0.12, 0.038), LEATHER))
    # Arme: rechts am Stab, links an der Brust
    body.append(sleeve([(0.215, 0, 0.88), (0.31, -0.03, 0.72), (0.335, -0.14, 0.66)], 0.068, 0.062, OCHRE, cuff=LINEN))
    body.append(hand((0.34, -0.175, 0.66), 1.1))
    body.append(sleeve([(-0.215, 0, 0.88), (-0.275, -0.05, 0.69), (-0.16, -0.17, 0.665), (-0.035, -0.19, 0.74)], 0.068, 0.062, OCHRE, cuff=LINEN))
    body.append(hand((-0.002, -0.2, 0.755), 1.05, rot=(0, math.radians(55), 0)))
    body += staff(0.345, -0.18, 1.34, crook=False)
    c = (0, -0.012, 1.15); r = 0.182
    hd, eyes, shine = head(c, r, HAIR)
    hd.append(drape(c, (0.197, 0.196, 0.202), [(0, 0.15), (30, 0.165), (55, 0.22), (70, 0.4), (88, 0.45), (120, 0.5), (180, 0.52)], HAIR, hang=[(-0.9, 1.05), (-0.2, 1.06), (-0.12, 0.97), (0, 1.0)], waves=13, amp=0.05, thick=0.02))
    beard = []
    for i in range(13):
        a = -1.35 + 2.7 * i / 12
        beard.append(ellipsoid('b', (math.sin(a) * 0.15, -0.012 - math.cos(a) * 0.135, 1.065 - 0.03 * math.cos(a)), (0.052, 0.045, 0.05)))
    for p, s_ in [((0, -0.14, 0.995), (0.085, 0.052, 0.07)), ((0.065, -0.135, 1.005), (0.055, 0.044, 0.055)), ((-0.065, -0.135, 1.005), (0.055, 0.044, 0.055)), ((0, -0.125, 0.95), (0.05, 0.038, 0.05))]:
        beard.append(ellipsoid('b', p, s_))
    hd.append(soft(beard, (lambda w, n: tuple(v * (1.0 + 0.2 * math.sin(w.x * 190 + w.z * 40)) for v in BEARD)), 0.006, 3, 3200))
    for s in (-1, 1): hd.append(line([(s * 0.004, -0.2, 1.1), (s * 0.04, -0.2, 1.098), (s * 0.075, -0.178, 1.072)], 0.016, BEARD, taper=True))
    hd.append(line([(-0.026, -0.2, 1.068), (0, -0.202, 1.062), (0.026, -0.2, 1.068)], 0.0055, LIP))
    finish('josef', body, hd, eyes, shine, (0, 0, 1.0), cam=(-1.3, -3.0, 1.35), target=(0, 0, 0.7))


# ---------- Hirte Jakob (Schaffellweste, Filzhut mit Krempe, Hirtenstab) ----------
def shepherd():
    start()
    RUST = srgb('#8f4a34'); GREEN = srgb('#3f6a4a'); FELT = srgb('#6a4b30'); LEATHER = srgb('#3a281a'); HAIR = srgb('#8a5a30'); WOOL = srgb('#ded3bd'); PANTS = srgb('#4a4038')
    body = [robe([(0.24, 0.245, 0.215, 0), (0.36, 0.22, 0.19, 0), (0.55, 0.185, 0.158, 0), (0.78, 0.215, 0.165, 0), (0.9, 0.185, 0.14, 0), (0.97, 0.095, 0.088, 0), (1.02, 0.065, 0.065, 0)], RUST, folds=8, depth=0.05, fold_top=0.52, hem=LEATHER, hem_h=0.03)]
    for s in (-1, 1):
        body.append(sleeve([(s * 0.1, 0, 0.32), (s * 0.105, -0.005, 0.08)], 0.075, 0.062, PANTS))
        body.append(soft([ellipsoid('bt', (s * 0.108, -0.04, 0.045), (0.085, 0.13, 0.055)), ellipsoid('bt2', (s * 0.106, -0.01, 0.1), (0.072, 0.085, 0.06))], LEATHER, 0.007, 5, 800))
    body.append(P(torus('belt', (0, 0, 0.56), 0.186, 0.022), LEATHER)); body[-1].scale = (1.04, 0.89, 1)
    puffs = []
    for iz in range(8):
        z = 0.58 + iz * 0.048
        rx = spline([(0.55, 0.195), (0.78, 0.225), (0.9, 0.192), (0.95, 0.14)], z); ry = rx * 0.77
        for j in range(30):
            deg = -180 + j * 12 + (iz % 2) * 6
            if abs(deg) < 28 + iz * 1.5: continue
            a = math.radians(deg)
            puffs.append(ellipsoid('p', (math.sin(a) * rx, -math.cos(a) * ry, z), (0.036, 0.036, 0.036), seg=10, rings=8))
    body.append(soft(puffs, (lambda w, n: tuple(v * (0.9 + 0.16 * math.sin(w.x * 83) * math.sin(w.z * 91 + w.y * 77)) for v in WOOL)), 0.008, 2, 5000))
    body.append(P(torus('collar', (0, 0, 0.965), 0.108, 0.042), GREEN))
    body.append(line([(0.05, -0.12, 0.95), (0.075, -0.165, 0.86), (0.065, -0.18, 0.75)], 0.032, GREEN, taper=True))
    body.append(sleeve([(0.21, 0, 0.88), (0.305, -0.03, 0.72), (0.335, -0.14, 0.67)], 0.066, 0.056, RUST, cuff=LEATHER))
    body.append(hand((0.34, -0.175, 0.67), 1.1))
    body.append(sleeve([(-0.21, 0, 0.88), (-0.29, -0.02, 0.7), (-0.29, -0.05, 0.55)], 0.066, 0.056, RUST, cuff=LEATHER))
    body.append(hand((-0.29, -0.058, 0.508), 1.1))
    body.append(soft([ellipsoid('bag', (-0.215, -0.03, 0.44), (0.07, 0.1, 0.085))], srgb('#9a7448'), 0.008, 4, 600))
    body.append(line([(-0.19, -0.075, 0.56), (-0.215, -0.07, 0.5)], 0.012, LEATHER))
    body += staff(0.345, -0.18, 1.3)
    c = (0, -0.012, 1.15); r = 0.182
    hd, eyes, shine = head(c, r, HAIR)
    hd.append(drape(c, (0.196, 0.194, 0.2), [(0, 0.17), (35, 0.18), (60, 0.24), (75, 0.36), (110, 0.4), (180, 0.43)], HAIR, hang=[(-0.9, 1.02), (0, 1.0)], waves=17, amp=0.06, thick=0.018))
    hat = [P(torus('brim', (0, -0.005, 1.272), 0.215, 0.05), FELT)]
    hat[0].scale = (1.0, 1.0, 0.34)
    crown = [(1.255, 0.19), (1.3, 0.178), (1.37, 0.15), (1.42, 0.115), (1.445, 0.05)]
    secs = [[(math.sin(2 * math.pi * j / 40) * rr, -0.005 - math.cos(2 * math.pi * j / 40) * rr, z) for j in range(40)] for z, rr in crown]
    hat.append(P(loft('crown', secs), FELT))
    hat.append(P(torus('band', (0, -0.005, 1.292), 0.18, 0.016), GREEN))
    turn_hat = Matrix.Rotation(math.radians(-9), 3, 'X')
    for o in hat:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    turn(hat, (0, 0, 1.27), turn_hat)
    hd += hat
    finish('shepherd', body, hd, eyes, shine, (0, 0, 1.0), cam=(-1.3, -3.0, 1.35), target=(0, 0, 0.72))


# ---------- Hirtin Hanna (salbeigrünes Kleid, Schultertuch, rotes Kopftuch, blonder Zopf, Laterne) ----------
def shepherdess():
    start()
    SAGE = srgb('#6f8a62'); MUSTARD = srgb('#cf9136'); RED = srgb('#b0463a'); HAIR = srgb('#d9ac58'); LINEN = srgb('#efe6d0'); LEATHER = srgb('#4a321f'); METAL = srgb('#2e2620'); GLOW = srgb('#ffd27a')
    body = [robe([(0.015, 0.285, 0.265, 0), (0.16, 0.255, 0.235, 0), (0.4, 0.19, 0.165, 0), (0.55, 0.163, 0.14, 0), (0.76, 0.2, 0.155, 0), (0.89, 0.175, 0.133, 0), (0.97, 0.09, 0.083, 0), (1.02, 0.063, 0.063, 0)], SAGE, folds=11, depth=0.065, fold_top=0.55, hem=LINEN, hem_h=0.035)]
    body.append(shell([(0.12, 0.262, 0.262, -0.008), (0.32, 0.222, 0.212, -0.006), (0.54, 0.176, 0.153, 0)], LINEN, -38, 38, thick=0.012, depth=0.02))
    body.append(P(torus('belt', (0, 0, 0.55), 0.166, 0.019), LEATHER)); body[-1].scale = (1.03, 0.89, 1)
    body.append(shell([(0.66, 0.265, 0.205, 0), (0.78, 0.245, 0.19, 0), (0.9, 0.21, 0.163, 0.003), (0.99, 0.11, 0.1, 0.003)], MUSTARD, 14, 346, thick=0.016, depth=0.07))
    body.append(E((0, -0.17, 0.82), (0.034, 0.024, 0.034), MUSTARD))
    for s in (-1, 1): body.append(E((s * 0.1, -0.11, 0.033), (0.07, 0.11, 0.036), LEATHER))
    body.append(sleeve([(0.195, 0, 0.87), (0.285, -0.06, 0.72), (0.27, -0.2, 0.72)], 0.06, 0.056, SAGE, cuff=LINEN))
    body.append(hand((0.265, -0.235, 0.72), 1.0))
    body.append(sleeve([(-0.195, 0, 0.87), (-0.27, -0.02, 0.7), (-0.28, -0.06, 0.55)], 0.06, 0.056, SAGE, cuff=LINEN))
    body.append(hand((-0.282, -0.068, 0.51), 1.0))
    # Laterne in der rechten Hand
    lx, ly = 0.265, -0.245
    body.append(line([(lx - 0.045, ly, 0.6), (lx - 0.035, ly, 0.68), (lx, ly, 0.7), (lx + 0.035, ly, 0.68), (lx + 0.045, ly, 0.6)], 0.007, METAL))
    body.append(E((lx, ly, 0.53), (0.042, 0.042, 0.062), GLOW, noise=0))
    for dz in (0.462, 0.598): body.append(P(cylinder('cap', (lx, ly, dz), 0.055, 0.022, verts=16), METAL))
    for a in range(4): body.append(P(rod('bar', (lx + 0.046 * math.cos(a * 1.571 + 0.78), ly + 0.046 * math.sin(a * 1.571 + 0.78), 0.46), (lx + 0.046 * math.cos(a * 1.571 + 0.78), ly + 0.046 * math.sin(a * 1.571 + 0.78), 0.6), 0.006), METAL))
    # Zopf über die linke Schulter
    path = resample([(-0.15, -0.02, 1.08), (-0.185, -0.09, 0.99), (-0.15, -0.165, 0.9), (-0.125, -0.192, 0.8), (-0.12, -0.19, 0.69)], 11)
    for i, p in enumerate(path[:-1]):
        k = 1.0 - i * 0.045
        for s in (-1, 1) if i % 2 else (1, -1):
            body.append(E((p[0] + s * 0.014, p[1], p[2] - (0.012 if s > 0 else -0.004)), (0.033 * k, 0.03 * k, 0.04 * k), HAIR, rot=(0, s * 0.6, 0), seg=12, rings=9, noise=0.06))
    body.append(P(torus('tie', (path[-1][0], path[-1][1], path[-1][2] + 0.01), 0.022, 0.011), RED))
    body.append(E((path[-1][0], path[-1][1], path[-1][2] - 0.03), (0.022, 0.02, 0.042), HAIR))
    c = (0, -0.012, 1.15); r = 0.18
    hd, eyes, shine = head(c, r, srgb('#b3873e'), lashes=True)
    hd.append(drape(c, (0.192, 0.19, 0.197), [(0, 0.15), (18, 0.17), (42, 0.22), (62, 0.33), (85, 0.37), (120, 0.4), (180, 0.43)], HAIR, hang=[(-0.9, 1.0), (0, 1.0)], waves=16, amp=0.035, thick=0.016))
    scarf_len = [(0, 0.095), (35, 0.12), (65, 0.2), (85, 0.31), (130, 0.4), (180, 0.47)]
    dots = lambda w, n: LINEN if (math.sin(w.x * 82) * math.sin(w.y * 82) * math.sin(w.z * 82)) > 0.62 else RED
    hd.append(drape(c, (0.207, 0.206, 0.212), scarf_len, dots, hang=[(-0.9, 0.98), (0, 1.0)], thick=0.016, seg=64, n=28))
    hd.append(E((0.02, 0.188, 1.075), (0.042, 0.032, 0.032), RED))
    for s in (-1, 1): hd.append(line([(0.02, 0.2, 1.065), (0.02 + s * 0.055, 0.215, 1.0), (0.02 + s * 0.075, 0.21, 0.955)], 0.024, RED, taper=True))
    finish('shepherdess', body, hd, eyes, shine, (0, 0, 1.0), cam=(-1.3, -3.0, 1.35), target=(0, 0, 0.7))


# ---------- Engel (weißes Gewand mit Goldsaum, goldene Locken, gefiederte Flügel) ----------
def angel():
    start()
    WHITEC = srgb('#f4f2fb'); SHADE = srgb('#cfd6f0'); GOLD = srgb('#f2c64e'); HAIR = srgb('#e9b64c')
    body = [robe([(-0.11, 0.012, 0.012, 0.075), (-0.075, 0.12, 0.1, 0.065), (-0.035, 0.2, 0.17, 0.048), (0.0, 0.245, 0.212, 0.032), (0.06, 0.215, 0.19, 0.02), (0.2, 0.14, 0.122, 0.005), (0.34, 0.098, 0.085, 0), (0.45, 0.118, 0.092, 0), (0.52, 0.075, 0.065, 0), (0.57, 0.04, 0.04, 0)], (lambda w, n: GOLD if -0.008 < w.z < 0.022 else WHITEC), folds=9, depth=0.1, fold_top=0.38)]   # unten läuft das Gewand zu einer Spitze aus (er schwebt)
    body.append(P(torus('belt', (0, 0, 0.345), 0.098, 0.012), GOLD)); body[-1].scale = (1.04, 0.92, 1)
    body.append(P(torus('collar', (0, 0, 0.527), 0.067, 0.011), GOLD))
    for s in (-1, 1):
        body.append(sleeve([(s * 0.1, 0, 0.48), (s * 0.19, -0.05, 0.4), (s * 0.255, -0.12, 0.43)], 0.036, 0.055, WHITEC, cuff=GOLD))
        body.append(hand((s * 0.272, -0.14, 0.445), 0.68, rot=(math.radians(25), math.radians(s * 35), 0)))
    c = (0, -0.008, 0.67); r = 0.128
    hd, eyes, shine = head(c, r, srgb('#b98a3a'), closed=True, happy=True)
    hd.append(drape(c, (0.138, 0.137, 0.143), [(0, 0.095), (28, 0.11), (50, 0.15), (68, 0.23), (84, 0.34), (130, 0.33), (180, 0.34)], HAIR, hang=[(-0.9, 1.1), (-0.15, 1.14), (-0.08, 1.02), (0, 1.04)], waves=11, amp=0.04, thick=0.014, seg=96))
    curls = []
    for i in range(18):
        a = math.radians(66 + (294 - 66) * i / 17)
        curls.append(E((math.sin(a) * 0.14, -0.008 - math.cos(a) * 0.138, 0.55 + 0.016 * math.sin(i * 2.4)), (0.034, 0.034, 0.036), HAIR, seg=10, rings=8, noise=0.1))
    body += curls
    nodes = [node('body', body), node('head', hd), node('eyes', eyes)]
    for o in nodes[1:]: pivot_to(o, (0, 0, 0.56))
    # Flügel: drei Reihen Federn, die sich fächerförmig vom Schulterblatt ausbreiten
    for s, nm in ((-1, 'wingL'), (1, 'wingR')):
        root_ = Vector((s * 0.05, 0.1, 0.45)); feathers = []
        for row, (cnt, length, wid, lift, col) in enumerate(((10, 0.36, 0.047, 0.0, WHITEC), (8, 0.25, 0.042, -0.012, srgb('#fbfaff')), (6, 0.15, 0.036, -0.022, WHITEC))):
            for i in range(cnt):
                t = i / (cnt - 1)
                start_ = root_ + Vector((s * 0.34 * t, 0.012 * row, 0.2 * math.sin(t * 2.2) - 0.02 * row))
                ang = math.radians(-78 + 112 * t)
                d = Vector((s * math.cos(ang), 0, math.sin(ang)))
                L = length * (0.72 + 0.45 * t)
                mid = start_ + d * (L * 0.46)
                e = ellipsoid('f', (0, 0, 0), (L * 0.54, 0.008, wid), seg=14, rings=8)
                e.rotation_euler = d.to_track_quat('X', 'Z').to_euler()
                e.location = mid + Vector((0, lift + 0.004 * (i % 2), 0))
                feathers.append(P(e, (lambda col, st, L: (lambda w, n: lerp3(col, SHADE, min(1.0, max(0.0, (w - st).length / L - 0.45) * 1.4))))(col, start_, L), 0.02))
        feathers.append(line([tuple(root_), tuple(root_ + Vector((s * 0.12, -0.01, 0.13))), tuple(root_ + Vector((s * 0.25, -0.01, 0.2))), tuple(root_ + Vector((s * 0.36, -0.005, 0.19)))], 0.028, WHITEC, taper=True))
        w = node(nm, feathers); pivot_to(w, tuple(root_))
    h = P(torus('halo', (0, 0.0, 0.862), 0.098, 0.012, rot=(math.radians(14), 0, 0)), GOLD, 0)
    node('halo', [h])
    done('angel', (-0.9, -2.2, 0.8), (0, 0, 0.45))


# ---------- Das Kind (gewickelt, auf einem Tuch; Kopf links, Gesicht nach oben vorne) ----------
def baby():
    start()
    LINEN = srgb('#efe4c9'); WRAP = srgb('#f7f1e4'); FOLD = srgb('#d9c8a4'); BAND = srgb('#c9a05a'); HAIR = srgb('#a8713f')
    # Tuch im Stroh, die Ränder leicht gewellt
    secs = []
    for i in range(17):
        x = -0.31 + 0.62 * i / 16
        half = 0.165 * math.sqrt(max(0.05, 1 - ((x - 0.0) / 0.33) ** 2))
        secs.append([(x, -half + 2 * half * j / 16, -0.062 + 0.062 * (abs(j - 8) / 8) ** 2.2 + 0.006 * math.sin(i * 1.7 + j * 1.1)) for j in range(17)])
    sheet = loft('sheet', secs, closed=False); solidify(sheet, 0.012, 0.0)
    for p in sheet.data.polygons: p.use_smooth = True
    body = [P(sheet, srgb('#d9c29a'), 0.04)]
    body.append(soft([ellipsoid('pl', (-0.17, 0.02, -0.035), (0.125, 0.12, 0.045))], LINEN, 0.008, 5, 700))
    # Wickel
    prof = [(-0.095, 0.03), (-0.075, 0.082), (-0.03, 0.101), (0.04, 0.095), (0.12, 0.074), (0.19, 0.058), (0.235, 0.044), (0.26, 0.012)]
    secs = []
    for i in range(29):
        x = -0.095 + 0.355 * i / 28
        rr = spline(prof, x)
        secs.append([(x, math.sin(2 * math.pi * j / 36) * rr, 0.005 + math.cos(2 * math.pi * j / 36) * rr * 0.82) for j in range(36)])
    wrap = loft('wrap', secs)
    for p in wrap.data.polygons: p.use_smooth = True

    def folds(w, n):
        a = math.atan2(w.y, w.z)
        v = (w.x * 17 + a * 0.55) % 1.0
        return lerp3(WRAP, FOLD, 0.8 * max(0.0, math.cos(2 * math.pi * v)) ** 3)   # weicher Übergang: die Farbkante würde sonst das Netz zerschneiden
    body.append(P(wrap, folds, 0.012))
    for x0, slant in ((0.045, 0.022), (0.135, -0.018)):
        pts = []
        for j in range(25):
            a = 2 * math.pi * j / 24; x = x0 + slant * math.sin(a); rr = spline(prof, x) + 0.003
            pts.append((x, math.sin(a) * rr, 0.005 + math.cos(a) * rr * 0.82))
        body.append(line(pts, 0.0075, BAND))
    # umgeschlagener Kragen am Kinn
    pts = []
    for j in range(17):
        a = -1.9 + 3.8 * j / 16
        pts.append((-0.062 + 0.035 * math.cos(a), math.sin(a) * 0.09, 0.012 + math.cos(a) * 0.078))
    body.append(line(pts, 0.016, LINEN))
    # Händchen
    body.append(E((-0.012, -0.055, 0.082), (0.026, 0.024, 0.019), SKIN, rot=(0.5, 0, -0.5)))
    body.append(E((-0.036, -0.05, 0.083), (0.012, 0.01, 0.01), SKIN))
    body.append(E((0.022, -0.062, 0.062), (0.044, 0.024, 0.022), WRAP, rot=(0, 0.45, -0.25)))
    # Kopf: erst aufrecht (Blick nach -Y), dann hingelegt
    c = (0, 0, 0); r = 0.1
    hd, eyes, shine = head(c, r, srgb('#c19468'), closed=True)
    hd.append(drape(c, (0.105, 0.104, 0.108), [(0, 0.045), (60, 0.062), (90, 0.12), (180, 0.185)], HAIR, waves=13, amp=0.03, thick=0.006))
    hd.append(line([(0.0, -0.062, 0.087), (0.012, -0.088, 0.093), (0.03, -0.092, 0.075), (0.018, -0.096, 0.064)], 0.0085, HAIR, taper=True))
    for s in (-1, 1): hd.append(E((s * 0.099, 0.004, -0.012), (0.016, 0.014, 0.024), SKIN))
    nodes = [node('head', hd), node('eyes', eyes)]
    f = Vector((0.04, -0.62, 0.78)).normalized(); up = Vector((-1, 0, 0.2)); up = (up - f * up.dot(f)).normalized()
    yax = -f; xax = yax.cross(up)
    R = Matrix((xax, yax, up)).transposed()
    pos = Vector((-0.162, -0.004, 0.036))
    for o in nodes: o.data.transform(Matrix.Translation(pos) @ R.to_4x4())
    node('body', body)
    done('baby', (-0.2, -0.95, 0.65), (0, 0, 0.0))


only = os.environ.get('ONLY', 'baby,maria,josef,shepherd,shepherdess,angel').split(',')
for fn in (baby, maria, josef, shepherd, shepherdess, angel):
    if fn.__name__ in only: fn()
