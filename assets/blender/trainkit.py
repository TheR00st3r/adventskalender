"""Gemeinsames für den PolarXpress (train.py, trainscenery.py): Materialien, modellierte Schrift, verglaste Wände und der Export.
Alles in Blender-Koordinaten (vorne = -Y, oben = Z); in three.js wird daraus vorne = +Z, oben = +Y, +X bleibt +X."""
import sys, os, json, struct, math, random
sys.path.insert(0, os.path.dirname(__file__))
from bakekit import *

WOOD, WOOD_D, WOOD_L = '#8a5a32', '#4e3019', '#b07a46'
RED, RED_D, GREEN, GREEN_D = '#8e1d26', '#661219', '#2d6e4a', '#1d4a34'
GOLD, BRASS, COPPER = '#e8b13a', '#c99432', '#c0703e'
BLACK, GRAPHITE, IRON, STEEL = '#1b1b22', '#33343d', '#2a2a33', '#9aa3b2'
CREAM, SNOW, ICING = '#f0e2c2', '#f4f8ff', '#fbf6ee'


def materials(names):
    """Materialien anlegen. Einseitig (wie three.js FrontSide), damit Vorschaubilder fehlende Rückseiten zeigen."""
    spec = {'paint': ('#ffffff', 0.9), 'interior': ('#ffffff', 0.85), 'window': ('#ffcf7a', 0.4), 'shine': ('#ffd98a', 0.3),
            'headlight': ('#fff3c4', 0.2), 'glass': ('#bfdcff', 0.1), 'fairy': ('#ffffff', 0.4), 'signal': ('#ff4a3a', 0.3)}
    for n in names:
        m = mat(n, *spec[n])
        m.use_backface_culling = True
        if n == 'glass':
            m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.13
            m.diffuse_color = (*C('#bfdcff'), 0.13)
            m.surface_render_method = 'BLENDED'


def text_mesh(s, size, depth, res=1, bold=0.0):
    """Schrift (Blenders eingebaute Schriftart) als Netz: Text in der XY-Ebene, mittig, nur die Vorderfläche bei z = depth
    (die schmalen Seitenwände wären bei 1-2 cm unsichtbar, kosten aber zwei Drittel der Dreiecke)."""
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = s; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.extrude = depth / 2; cu.resolution_u = res; cu.offset = bold * size
    o = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    vs = [(v.co.x, v.co.y, v.co.z + depth / 2) for v in me.vertices]
    fs = [list(p.vertices) for p in me.polygons if p.normal.z > 0.5]
    bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.curves.remove(cu)
    used = sorted({i for f in fs for i in f}); rm = {a: k for k, a in enumerate(used)}
    return [vs[i] for i in used], [[rm[i] for i in f] for f in fs]


def text(b, s, size, pos, col=GOLD, face='-y', depth=0.02, m='paint', maxw=None, res=1, bold=0.012):
    """Schriftzug auf eine senkrechte Fläche setzen; face = Blickrichtung der Schrift ('-y', '+y', '+x', '-x'), pos = Mitte auf der Fläche."""
    vs, fs = text_mesh(s, size, depth, res, bold)
    if maxw:
        w = max(v[0] for v in vs) - min(v[0] for v in vs)
        if w > maxw:
            k = maxw / w; vs = [(x * k, y * k, z) for x, y, z in vs]
    rot = {'-y': 0, '+x': 90, '+y': 180, '-x': -90}[face]
    return b.add(vs, fs, col, m, False, T(*pos) @ R(rot, 'Z') @ XZ)


def wall_cells(f0, f1, z0, z1, holes):
    """Rechteck [f0,f1]x[z0,z1] abzüglich der Löcher [(fa, fb, za, zb)] in möglichst breite Rechtecke zerlegen."""
    zs = sorted({z0, z1, *[z for h in holes for z in h[2:] if z0 < z < z1]})
    out = []
    for za, zb in zip(zs, zs[1:]):
        spans = [(f0, f1)]
        for fa, fb, ha, hb in holes:
            if zb <= ha + 1e-6 or za >= hb - 1e-6: continue
            nxt = []
            for p, q in spans:
                if q <= fa or p >= fb: nxt.append((p, q)); continue
                if p < fa - 1e-6: nxt.append((p, fa))
                if q > fb + 1e-6: nxt.append((fb, q))
            spans = nxt
        out += [(p, q, za, zb) for p, q in spans]
    return out


def span_box(b, x0, x1, y0, y1, z0, z1, col, m='paint', **kw):
    """Quader über seine Grenzen statt Mitte/Größe."""
    return b.box(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), col, m, **kw)


def pane(b, pts, col=(1, 1, 1), m='glass'):
    """Scheibe von beiden Seiten sichtbar (zwei Vierecke)."""
    b.quad(*pts, col, m)
    return b.quad(*pts[::-1], col, m)


def root(name):
    return empty(name, (0, 0, 0))


def linked(src, name, parent):
    """Zweites Objekt mit demselben Netz (wird im GLB nur einmal gespeichert)."""
    o = src.copy(); o.name = name
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    return o


# ---------- runde, weiche Bausteine (Schleifen, Geschenke, Schneedächer, Tannengirlanden) ----------
SNOWB = '#e9f1ff'
def strip(b, pts, w, col, across=(0, 1, 0), th=0.012, m='paint'):
    """Stoffband (z. B. Schleifen): Mittellinie pts, Breite w längs across, von beiden Seiten sichtbar."""
    P = [Vector(p) for p in pts]; A = Vector(across).normalized(); vs, fs = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); n = t.cross(A).normalized() * th / 2
        vs += [tuple(p - A * w / 2 + n), tuple(p + A * w / 2 + n), tuple(p + A * w / 2 - n), tuple(p - A * w / 2 - n)]
    for i in range(len(P) - 1):
        a, c = i * 4, i * 4 + 4
        fs += [(a, a + 1, c + 1, c), (a + 1, a + 2, c + 2, c + 1), (a + 2, a + 3, c + 3, c + 2), (a + 3, a, c, c + 3)]
    return b.add(vs, fs, col, m, True)


def bow(b, c, s, col, turn=0, loops=1, tails=True):
    """Geschenkschleife: Schlaufen aus Stoffband, Knoten, zwei Enden; s = halbe Breite."""
    for k in range(loops):
        a = math.radians(turn + k * 180 / loops); ca, sa = math.cos(a), math.sin(a)
        for sg in (-1, 1):
            loop = curve([(0, 0.02), (0.45, 0.42), (0.92, 0.5), (1.0, 0.24), (0.6, 0.06), (0, 0.0)], 2)
            strip(b, [(c[0] + sg * u * s * ca, c[1] + sg * u * s * sa, c[2] + z * s) for u, z in loop], s * 0.42, col, (-sa, ca, 0), s * 0.05)
            if tails and k == 0:
                strip(b, [(c[0] + sg * u * s * ca + v * s * sa, c[1] + sg * u * s * sa - v * s * ca, c[2] + z * s) for u, v, z in curve([(0, 0, 0.05), (0.4, 0.25, 0.1), (0.75, 0.45, 0.02)], 2)], s * 0.32, col, (-sa, ca, 0), s * 0.05)
    b.ell((c[0], c[1], c[2] + s * 0.12), (s * 0.18, s * 0.18, s * 0.16), col, seg=8, rings=5)


PAPER = [('#c4262e', '#f6e2a0'), ('#2f6fb3', '#f4f1e8'), ('#e8b13a', '#a8222a'), ('#2d8a5a', '#f0c850'), ('#c2587a', '#fbf6ee'), ('#f4f1e8', '#c4262e'), ('#6a4fa8', '#f0c850')]


def gift(b, c, size, k=None, turn=0.0, schleife=True):
    """Geschenk mit runden Kanten, Kreuzband und Schleife. c = Mitte unten, k = Papier (PAPER)."""
    col, rib = PAPER[(random.randrange(len(PAPER)) if k is None else k) % len(PAPER)]; w, d, h = size; soft, B.soft = B.soft, True
    M = T(*c) @ R(turn, 'Z')
    b.box((0, 0, h / 2), (w, d, h), col, ch=min(0.05, h * 0.16), M=M); B.soft = soft
    q, e = min(w, d) * 0.17, 0.01
    b.box((0, 0, h / 2), (q, d + 2 * e, h + 2 * e), rib, M=M); b.box((0, 0, h / 2), (w + 2 * e, q, h + 2 * e), rib, M=M)
    if schleife: bow(b, (c[0], c[1], c[2] + h), min(w, d) * 0.36, rib, turn + 45)
    return b


def sbox(b, *a, **k):
    """Quader mit echten Rundungen bzw. Polsterwölbung (nur wo man es sieht, sonst wird das Modell zu schwer)."""
    soft, B.soft = B.soft, True; b.box(*a, **k); B.soft = soft


def snow_roof(b, x0, x1, half, z0, z1, over=0.45, th=0.4, yc=0.0, nx=22, ny=26, seed=0):
    """Dicke, weiche Schneedecke auf einem Satteldach: hängt in ungleichen Wülsten über Traufe und Giebel."""
    dz = z1 - z0; hy = half + over * 0.86 + 0.1; hx = (x1 - x0) / 2 + over + 0.08; xc = (x0 + x1) / 2; vs, fs = [], []
    n = lambda x, y: noise.noise(Vector((x * 0.9 + seed * 7.3, y * 0.9, seed * 3.1)))
    for i in range(nx + 1):
        for j in range(ny + 1):
            u, v = -1 + 2 * i / nx, -1 + 2 * j / ny
            u = math.copysign(abs(u) ** 0.75, u); v = math.copysign(abs(v) ** 0.8, v) if abs(v) > 0.5 else v * 0.5 ** 0.8 / 0.5
            x, y = u * hx, v * hy
            edge = max(abs(u), abs(v)); wav = 1 + (0.05 * math.sin(x * 2.6 + seed) + 0.04 * math.sin(x * 5.1 + seed * 2)) * abs(v) ** 6 + 0.05 * math.sin(y * 3.3 + seed) * abs(u) ** 6
            t = th * (max(0.0, 1 - abs(u) ** 9) ** 0.5) * (max(0.0, 1 - abs(v) ** 9) ** 0.5) * (1 + 0.25 * n(x, y))
            z = z1 - dz / half * (math.sqrt(y * y + 0.06) - 0.12) + 0.17 + t - 0.2 * (edge >= 0.999) + 0.03 * n(x * 3, y * 3)
            vs.append((xc + x * (wav if abs(u) > 0.9 else 1), yc + y * wav, z))
    for i in range(nx):
        for j in range(ny):
            a = i * (ny + 1) + j; fs.append((a, a + ny + 1, a + ny + 2, a + 1))
    return b.add(vs, fs, SNOWB, smooth=True)


def fir_garland(b, pts, r=0.09, bulbs=0.35, seed=1):
    """Tannengirlande: buschiger Strang aus kurzen Zweigen, dazwischen Lämpchen."""
    rng = random.Random(seed); P = [Vector(p) for p in resample([tuple(p) for p in pts], max(6, int(sum((Vector(a) - Vector(c)).length for a, c in zip(pts, pts[1:])) / (r * 1.1))))]
    cols = ['#ff5a4a', '#ffd25a', '#5ad2ff', '#fff3c4']
    for i in range(len(P) - 1):
        t = (P[i + 1] - P[i]).normalized(); n = t.orthogonal().normalized()
        for k in range(5):
            d = Matrix.Rotation(k * 1.257 + i * 0.7, 3, t) @ n; e = P[i] + d * r * rng.uniform(1.1, 1.7) + t * r * 1.3; s = t.cross(d) * r * 0.55
            b.add([tuple(P[i] - s - t * r * 0.4), tuple(P[i] + s - t * r * 0.4), tuple(e)], [(0, 1, 2), (2, 1, 0)], rng.choice(['#1f5a3a', '#2a7048', '#174a30']))
    acc = 0
    for i in range(1, len(P)):
        acc += (P[i] - P[i - 1]).length
        if acc > bulbs: acc = 0; q = P[i]; b.ell((q.x, q.y - r * 0.9, q.z - r * 0.5), (0.034, 0.034, 0.045), rng.choice(cols), m='fairy', seg=6, rings=4)
    return b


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


def wreath(b, c, r, seed=3):
    """Türkranz (Ebene x/z, schaut nach -Y) mit Beeren und roter Schleife."""
    fir_garland(b, [(c[0] + math.cos(a) * r, c[1], c[2] + math.sin(a) * r) for a in [2 * math.pi * i / 16 for i in range(17)]], r * 0.27, 9, seed)
    for i in range(7):
        a = 0.5 + i * 0.9; b.ell((c[0] + math.cos(a) * r, c[1] - r * 0.3, c[2] + math.sin(a) * r), (r * 0.1,) * 3, RED, seg=6, rings=4)
    for s in (-1, 1): strip(b, [(c[0] + s * u * r, c[1] - r * 0.36, c[2] - r + z * r) for u, z in curve([(0, 0), (0.35, 0.3), (0.62, 0.12), (0.3, -0.1), (0, 0)], 3)], r * 0.2, '#c4262e', (0, 1, 0), 0.01)


def swirl(b, c, r, turns, r0, col, start=0.0, flip=1, plane='x', n=26):
    """Goldene Schnecke (Spirale) als Röhre, die nach innen dünner wird; plane 'x' = Ebene y/z, 'y' = Ebene x/z."""
    pts = []
    for i in range(n + 1):
        t = i / n; a = start + flip * t * turns * 2 * math.pi; q = r * (1 - 0.86 * t); u, w = math.cos(a) * q, math.sin(a) * q
        pts.append((c[0], c[1] + u, c[2] + w) if plane == 'x' else (c[0] + u, c[1], c[2] + w))
    b.tube(pts, r0, col, seg=6); b.ell(pts[-1], (r0 * 1.7,) * 3, col, seg=8, rings=5)
    return pts[0]


def quantize_normals(path):
    """Normalen von 3x float auf 3x int8 (KHR_mesh_quantization, kann der GLTFLoader von Haus aus) und Vertexfarben auf 8 Bit:
    spart rund ein Drittel der Datei."""
    d = open(path, 'rb').read()
    jl = struct.unpack_from('<I', d, 12)[0]
    j = json.loads(d[20:20 + jl]); blob = d[28 + jl:]
    normals = {p['attributes']['NORMAL'] for me in j['meshes'] for p in me['primitives'] if 'NORMAL' in p['attributes']}
    views = [blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in j['bufferViews']]
    for ai in normals:
        a = j['accessors'][ai]; vi = a['bufferView']
        assert a['componentType'] == 5126 and not a.get('byteOffset') and 'byteStride' not in j['bufferViews'][vi]
        vals = struct.unpack('<%df' % (a['count'] * 3), views[vi][:a['count'] * 12])
        out = bytearray()
        for i in range(a['count']):
            out += struct.pack('<3bx', *(max(-127, min(127, round(vals[i * 3 + k] * 127))) for k in range(3)))
        views[vi] = bytes(out)
        a['componentType'] = 5120; a['normalized'] = True
        j['bufferViews'][vi]['byteStride'] = 4
    colors = {p['attributes']['COLOR_0'] for me in j['meshes'] for p in me['primitives'] if 'COLOR_0' in p['attributes']}
    for ai in colors:     # Farben von 16 auf 8 Bit
        a = j['accessors'][ai]; vi = a['bufferView']
        if a['componentType'] != 5123 or a['type'] != 'VEC4': continue
        vals = struct.unpack('<%dH' % (a['count'] * 4), views[vi][:a['count'] * 8])
        views[vi] = bytes(min(255, round(x / 257)) for x in vals)
        a['componentType'] = 5121; a.pop('min', None); a.pop('max', None)
    new = bytearray()
    for v, data in zip(j['bufferViews'], views):
        while len(new) % 4: new += b'\0'
        v['byteOffset'] = len(new); v['byteLength'] = len(data); new += data
    while len(new) % 4: new += b'\0'
    j['buffers'][0]['byteLength'] = len(new)
    for k in ('extensionsUsed', 'extensionsRequired'):
        j[k] = sorted(set(j.get(k, [])) | {'KHR_mesh_quantization'})
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(new)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(new), b'BIN\0') + bytes(new))


def export_q(name):
    export(name)
    path = os.path.join(OUT, name + '.glb')
    quantize_normals(path)
    tris = {}
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        top = o
        while top.parent: top = top.parent
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        tris[top.name] = tris.get(top.name, 0) + n
    print('TRIS', name, tris)
    print('QUANT', path, os.path.getsize(path), 'bytes')
