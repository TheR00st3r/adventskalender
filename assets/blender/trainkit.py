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
