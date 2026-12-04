"""Christbaumschmuck zum Selberschmücken (Dorfplatz): Tisch und die Schmuckteile als eigene Objekte in public/models/decor.glb.
Tisch ('table', Ursprung Boden-Mitte, Vorderseite -Y, Platte 1,7 × 0,66 m in 0,81 m Höhe) und die Auslage (je Teil Ursprung unten in der Mitte):
'balls' (Schachtel Kugeln), 'lights' (aufgerollte Lichterkette), 'tinsel' (Lametta auf Pappkarte), 'top' (Christbaumspitze, stehend),
'canes' (Becher mit Zuckerstangen), 'gingers' (Teller mit Lebkuchenmännchen), 'pickle' (Weihnachtsgurke aus Glas), 'cushion' (Samtkissen dafür).
Einzelteile für den Baum (Ursprung = Aufhängepunkt oben): 'cane', 'ginger', 'pickle'; 'top' sitzt mit dem Hals auf der Baumspitze.
Farben über Materialien (keine Vertexfarben: am Baum werden die Teile per mergeStatic nach Materialfarbe verschmolzen); 'shine' = unbeleuchtet hell.
Aufruf: blender --background --python decor.py   (PREVIEW=1 rendert Vorschauen nach screenshots/)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
_mats = {}
def M(h, rough=0.7, name=None):
    k = name or (h, rough)
    if k not in _mats:
        _mats[k] = material(name or ('d' + h.lstrip('#') + ('' if rough == 0.7 else str(int(rough * 10)))), srgb(h), rough)
        _mats[k].diffuse_color = (*srgb(h), 1)
    return _mats[k]

def cube(name, loc, size, mat, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'NONE'
        bpy.ops.object.modifier_apply(modifier='b')
    o.name = name; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = False
    return o

def cyl(name, loc, r, depth, mat, rot=(0, 0, 0), verts=16):
    return cylinder(name, loc, r, depth, mat, rot=rot, verts=verts)

def ell(name, loc, scale, mat, rot=(0, 0, 0), seg=12, rings=8):
    return ellipsoid(name, loc, scale, mat, seg=seg, rings=rings, rot=rot)

def tor(name, loc, R, r, mat, rot=(0, 0, 0), ms=24, mn=6):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=ms, minor_segments=mn)
    o = bpy.context.object; o.name = name; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o

def curve_tube(name, pts, r, mat, cyclic=False, res=4, bev=2):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = bev; cu.resolution_u = res; cu.use_fill_caps = True
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for i, q in enumerate(pts): sp.points[i].co = (q[0], q[1], q[2], 1)
    sp.order_u = min(4, len(pts)); sp.use_endpoint_u = not cyclic; sp.use_cyclic_u = cyclic
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH')
    o = bpy.context.object; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o

items = []   # (id, objekt)

def finish(name, parts, origin='bottom'):
    """Teile verbinden; Ursprung: 'bottom' = Boden-Mitte, 'top' = oberster Punkt (Aufhängung), sonst Vektor."""
    o = join(parts, name)
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    vs = [v.co for v in o.data.vertices]
    cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2; cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2
    if origin == 'bottom': t = Vector((cx, cy, min(v.z for v in vs)))
    elif origin == 'top': t = Vector((cx, cy, max(v.z for v in vs)))
    else: t = Vector(origin)
    o.data.transform(Matrix.Translation(-t))
    o['blended'] = True   # Flächenzahl selbst bestimmt, nicht von export() ausdünnen lassen
    items.append((name, o))
    return o

WOOD, WOOD_D, WOOD_L = '#8a5a32', '#5e3a1c', '#b07a46'
RED, GOLD, WHITE, SNOW = '#b3242c', '#d9ab2c', '#f2efe6', '#f4f8ff'


# ---------- Tisch: Brettertisch auf zwei Böcken, rote Tischdecke mit weißer Borte, Schnee auf den Enden ----------
def table():
    W, D, H = 1.7, 0.66, 0.81
    p = []
    for i in range(5):   # Platte aus fünf Brettern mit feinen Fugen
        y = -D / 2 + (i + 0.5) * D / 5
        p.append(cube('plank', (0, y, H - 0.025), (W, D / 5 - 0.006, 0.05), M(WOOD if i % 2 else WOOD_L, 0.85), bevel=0.006))
    for s in (-1, 1):   # Böcke: zwei schräge Beine je Seite, Querriegel oben und unten
        x = s * (W / 2 - 0.2)
        for t in (-1, 1):
            p.append(cube('leg', (x, t * 0.2, (H - 0.05) / 2), (0.06, 0.06, H - 0.02), M(WOOD_D, 0.85), rot=(math.radians(-t * 13), 0, 0)))
        p.append(cube('cap', (x, 0, H - 0.07), (0.07, D - 0.08, 0.05), M(WOOD_D, 0.85)))
        p.append(cube('rung', (x, 0, 0.2), (0.05, 0.5, 0.04), M(WOOD_D, 0.85)))
    p.append(cube('stretch', (0, 0, 0.22), (W - 0.4, 0.05, 0.05), M(WOOD_D, 0.85)))
    # Tischdecke: Läufer längs über die Platte, hängt an beiden Enden herunter, mit weißer Borte
    cl, tr = M(RED, 0.9), M(WHITE, 0.9)
    RW = 0.44
    p.append(cube('cloth', (0, 0, H + 0.003), (W + 0.012, RW, 0.006), cl))
    for s in (-1, 1):
        p.append(cube('drape', (s * (W / 2 + 0.009), 0, H - 0.07), (0.006, RW, 0.15), cl))
        p.append(cube('trim', (s * (W / 2 + 0.013), 0, H - 0.13), (0.006, RW, 0.024), tr))
        p.append(cube('trimT', (0, s * (RW / 2 - 0.025), H + 0.0065), (W + 0.012, 0.018, 0.002), tr))
    # Schnee auf den freien Plattenecken und auf den Querriegeln
    for s in (-1, 1):
        for t in (-1, 1):
            p.append(ell('snow', (s * (W / 2 - 0.12), t * (D / 2 - 0.06), H + 0.004), (0.09, 0.045, 0.012), M(SNOW, 0.9), seg=10, rings=5))
        p.append(ell('snowR', (s * (W / 2 - 0.2), 0, 0.224), (0.026, 0.2, 0.01), M(SNOW, 0.9), seg=8, rings=4))
    return finish('table', p, origin=(0, 0, 0))   # Boden bei z=0 (Beinenden stecken minimal im Schnee), Tischdecke oben bei 0,816 m


# ---------- Schachtel mit Kugeln (6 Fächer) ----------
BALL_C = ['#c4262e', '#d9ab2c', '#2f6fb3', '#e9e4f0', '#c4262e', '#2e8a55']
def balls():
    bx = M('#c79a63', 0.9); p = []
    L, Wd, Hb, t = 0.25, 0.17, 0.055, 0.006
    p.append(cube('floor', (0, 0, t / 2), (L, Wd, t), bx))
    for s in (-1, 1):
        p.append(cube('wallL', (s * (L / 2 - t / 2), 0, Hb / 2), (t, Wd, Hb), bx))
        p.append(cube('wallW', (0, s * (Wd / 2 - t / 2), Hb / 2), (L, t, Hb), bx))
    p.append(cube('lid', (0, Wd / 2 + 0.035, 0.07), (L, 0.006, 0.12), M('#a8794a', 0.9), rot=(math.radians(-18), 0, 0)))   # offener Deckel hinten
    p.append(cube('band', (0, Wd / 2 + 0.03, 0.085), (L + 0.002, 0.008, 0.03), M(RED, 0.8), rot=(math.radians(-18), 0, 0)))
    for i in range(6):
        x = (i % 3 - 1) * 0.078; y = (i // 3 - 0.5) * 0.074
        p.append(ell('ball', (x, y, 0.047), (0.034, 0.034, 0.034), M(BALL_C[i], 0.2), seg=14, rings=9))
        p.append(cyl('capb', (x, y + 0.0, 0.083), 0.0095, 0.012, M(GOLD, 0.3), verts=8))
    return finish('balls', p)


# ---------- aufgerollte Lichterkette: dunkelgrünes Kabel, warmweiße Lämpchen ----------
def lights():
    wire, sock = M('#1f3b26', 0.6), M('#2a4a30', 0.6); p = []
    pts = []
    N = 48
    for i in range(N):   # flache Spirale: drei Windungen, leicht durcheinander
        a = i / N * 3 * 2 * math.pi; r = 0.085 - 0.012 * math.sin(a * 0.5) + 0.006 * math.sin(a * 3.1)
        pts.append((math.cos(a) * r, math.sin(a) * r * 0.92, 0.008 + 0.006 * (i / N) + 0.004 * math.sin(a * 2.3)))
    p.append(curve_tube('wire', pts, 0.0035, wire, res=2, bev=1))
    for i in range(2, N, 4):   # Lämpchen auf dem Kabel
        x, y, z = pts[i]; a = math.atan2(y, x)
        p.append(cyl('sock', (x, y, z + 0.006), 0.0055, 0.012, sock, verts=6))
        p.append(ell('bulb', (x + math.cos(a) * 0.004, y + math.sin(a) * 0.004, z + 0.017), (0.0065, 0.0065, 0.011), M('#ffd98a', 0.3, 'shine'), seg=8, rings=5))
    p.append(cube('plug', (0.11, -0.02, 0.01), (0.03, 0.018, 0.018), M('#e8e6df', 0.5)))
    return finish('lights', p)


# ---------- Lametta auf einer Pappkarte ----------
def tinsel():
    card, sil = M('#3c5a8c', 0.8), M('#dfe5ee', 0.15); p = []
    p.append(cube('card', (0, 0, 0.003), (0.1, 0.13, 0.006), card))
    p.append(cube('label', (0, 0.02, 0.0065), (0.07, 0.05, 0.001), M(GOLD, 0.4)))
    random.seed(11)
    for i in range(34):   # Fäden laufen unter der Karte durch und fächern nach vorn auf
        a = math.radians(-35 + 70 * i / 33 + random.uniform(-2, 2)); L = 0.16 + random.uniform(-0.02, 0.03)
        x0 = (i / 33 - 0.5) * 0.08
        p.append(cube('strand', (x0 + math.sin(a) * L / 2, -0.04 - math.cos(a) * L / 2, 0.0015 + random.uniform(0, 0.002)), (0.0028, L, 0.001), sil, rot=(0, 0, a)))
    return finish('tinsel', p)


# ---------- Christbaumspitze: rotes Glas mit Goldringen ----------
def top():
    rd, go = M('#c0182a', 0.12), M(GOLD, 0.25); p = []
    p.append(cyl('neck', (0, 0, 0.035), 0.017, 0.07, M('#d8dce2', 0.3), verts=12))
    p.append(tor('ring0', (0, 0, 0.072), 0.018, 0.004, go, ms=14, mn=4))
    p.append(ell('bulb', (0, 0, 0.115), (0.046, 0.046, 0.05), rd, seg=16, rings=10))
    p.append(tor('ring1', (0, 0, 0.115), 0.0465, 0.004, go, ms=20, mn=4))
    p.append(cone('spire', (0, 0, 0.245), 0.024, 0.0015, 0.2, rd, verts=12))
    p.append(ell('knob', (0, 0, 0.19), (0.022, 0.022, 0.024), rd, seg=12, rings=8))
    p.append(tor('ring2', (0, 0, 0.19), 0.0215, 0.003, go, ms=14, mn=4))
    o = finish('top', p, origin='bottom')
    for f in o.data.polygons: f.use_smooth = True
    return o


# ---------- Zuckerstange: rot-weiß gestreift (Material je Fläche nach Schraubenlinie) ----------
def cane_parts(loc=(0, 0, 0), rot=0.0, s=1.0):
    pts = [(0, 0, -0.12), (0, 0, -0.05), (0, 0, 0.0), (0.004, 0, 0.018), (0.02, 0, 0.028), (0.036, 0, 0.018), (0.04, 0, 0.004)]
    o = curve_tube('cane', [(x * s, y * s, z * s) for x, y, z in pts], 0.0065 * s, M(WHITE, 0.4), res=4, bev=2)
    o.data.materials.append(M(RED, 0.4))
    # Streifen: Flächenmitte -> Winkel ums Rohr + Weg entlang der Stange
    me = o.data
    for f in me.polygons:
        c = f.center
        if c.z < 0: ang, along = math.atan2(c.y, c.x), -c.z
        else: ang, along = math.atan2(c.y, c.z - 0.0), 0.12 + c.x
        f.material_index = 1 if (along / 0.024 * s ** -1 + ang / (2 * math.pi)) % 1 < 0.45 else 0
    o.rotation_euler = (0, 0, rot); o.location = loc
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
    return o

def cane():
    return finish('cane', [cane_parts()], origin='top')

def canes():
    mug, rim = M('#c4262e', 0.5), M(WHITE, 0.5); p = []
    p.append(cyl('mug', (0, 0, 0.045), 0.042, 0.09, mug, verts=18))
    p.append(tor('rim', (0, 0, 0.09), 0.041, 0.004, rim, ms=18, mn=4))
    p.append(cyl('dot', (0, -0.042, 0.05), 0.012, 0.002, rim, rot=(math.radians(90), 0, 0), verts=10))
    p.append(tor('handle', (0.05, 0, 0.05), 0.022, 0.006, mug, rot=(math.radians(90), 0, 0), ms=12, mn=5))
    for i, (x, y, r) in enumerate(((-0.012, -0.01, 0.3), (0.014, 0.006, 2.4), (-0.004, 0.016, 4.0), (0.01, -0.016, 5.4))):
        c = cane_parts((x, y, 0.17 + 0.01 * (i % 2)), r, 1.0)
        c.rotation_euler = (math.radians(6 * (i - 1.5)), 0, 0); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        p.append(c)
    return finish('canes', p)


# ---------- Lebkuchenmännchen: weicher Keks (verschmolzene Formen) mit Zuckerguss ----------
def ginger_parts(loc=(0, 0, 0), flat=False, rot=0.0):
    ck = M('#b5702f', 0.85)
    T = 0.007   # halbe Dicke
    base = [ell('head', (0, 0, 0.075), (0.021, T, 0.021), ck), ell('body', (0, 0, 0.04), (0.022, T, 0.028), ck),
            ell('armL', (-0.026, 0, 0.05), (0.018, T * 0.9, 0.009), ck, rot=(0, math.radians(-20), 0)), ell('armR', (0.026, 0, 0.05), (0.018, T * 0.9, 0.009), ck, rot=(0, math.radians(20), 0)),
            ell('legL', (-0.012, 0, 0.014), (0.01, T * 0.9, 0.02), ck, rot=(0, math.radians(-14), 0)), ell('legR', (0.012, 0, 0.014), (0.01, T * 0.9, 0.02), ck, rot=(0, math.radians(14), 0))]
    b = join(base, 'ginger_b'); b.data.transform(b.matrix_world); b.matrix_world = Matrix.Identity(4)
    blend_smooth(b, voxel=0.0024, smooth_iters=6, target_faces=520)
    d = b.modifiers.new('dec', 'DECIMATE'); d.ratio = 150 / max(150, len(b.data.polygons)); bpy.ops.object.modifier_apply(modifier='dec')   # am Baum hängen viele davon
    ic = M('#fbf6ee', 0.5)
    p = [b, ell('eyeL', (-0.007, -T, 0.079), (0.0028, 0.002, 0.0028), ic, seg=6, rings=4), ell('eyeR', (0.007, -T, 0.079), (0.0028, 0.002, 0.0028), ic, seg=6, rings=4),
         tor('smile', (0, -T + 0.0005, 0.071), 0.007, 0.0012, ic, rot=(math.radians(90), 0, 0), ms=10, mn=3)]
    for z in (0.05, 0.038, 0.026):
        p.append(ell('btn', (0, -T, z), (0.0033, 0.002, 0.0033), M(RED if z == 0.038 else '#2e8a55', 0.4), seg=6, rings=4))
    for s in (-1, 1):   # Zuckerguss-Wellen an Armen und Beinen
        p.append(cube('icA', (s * 0.034, -T, 0.052), (0.008, 0.002, 0.0022), ic, rot=(0, math.radians(s * 20), 0)))
        p.append(cube('icL', (s * 0.016, -T + 0.001, 0.006), (0.009, 0.002, 0.0022), ic, rot=(0, math.radians(-s * 14), 0)))
    p.append(ell('bow', (0, -T, 0.059), (0.008, 0.002, 0.0036), M(RED, 0.4), seg=8, rings=4))
    o = join(p, 'g'); o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    if flat: o.data.transform(Matrix.Rotation(math.radians(-90), 4, 'X')); o.data.transform(Matrix.Translation((0, 0, T)))
    o.data.transform(Matrix.Rotation(rot, 4, 'Z')); o.data.transform(Matrix.Translation(Vector(loc)))
    return o

def ginger():
    return finish('ginger', [ginger_parts()], origin='top')

def gingers():
    pl, rim = M('#f4f1ea', 0.4), M('#3a6fb0', 0.4); p = []
    p.append(cyl('plate', (0, 0, 0.006), 0.125, 0.012, pl, verts=24))
    p.append(tor('rim', (0, 0, 0.012), 0.115, 0.004, rim, ms=24, mn=4))
    for i in range(3):   # drei Männchen im Kreis, Füße zur Mitte
        a = math.radians(90 + i * 120); p.append(ginger_parts((math.cos(a) * 0.012, math.sin(a) * 0.012, 0.012 + i * 0.001), True, a - math.pi / 2))
    return finish('gingers', p)


# ---------- Weihnachtsgurke: grünes Glas, leicht gebogen, warzig genoppt, Goldkappe mit Öse (kein aufgesetztes Glanzlicht: stand bei der Krümmung seitlich ab) ----------
def pickle():
    gr = M('#4fa844', 0.15); p = []
    b = ell('body', (0, 0, -0.05), (0.017, 0.017, 0.046), gr, seg=24, rings=20)
    random.seed(5)
    bumps = [(random.uniform(0, 6.28), random.uniform(-0.038, 0.03)) for _ in range(34)]   # Warzen
    for v in b.data.vertices:   # Noppen, zum Stielende verjüngt, Krümmung relativ zum oberen Ende (Kappe bleibt bei x=0)
        a = math.atan2(v.co.y, v.co.x); z = v.co.z; t = (0.046 - z) / 0.092; k = 1.0   # t: 0 = oben (Stiel) … 1 = unten
        for ba, bz in bumps:
            d = math.hypot(((a - ba + math.pi) % (2 * math.pi) - math.pi) / 0.55, (z - bz) / 0.007)   # kleine, runde Warzen
            if d < 1: k += 0.16 * (1 - d * d) ** 2
        k *= 0.78 + 0.22 * min(1.0, t / 0.35)
        v.co.x *= k; v.co.y *= k
        v.co.x += 0.014 * t * t
    p.append(b)
    top = -0.05 + max(v.co.z for v in b.data.vertices)   # Spitze der Gurke (Kappe sitzt leicht eingesenkt darauf)
    p.append(cyl('cap', (0, 0, top + 0.0005), 0.0068, 0.009, M(GOLD, 0.25), verts=12))
    p.append(tor('loop', (0, 0, top + 0.0095), 0.0052, 0.0015, M(GOLD, 0.25), rot=(math.radians(90), 0, 0), ms=14, mn=5))
    return finish('pickle', p, origin='top')

def cushion():
    vel, go = M('#7a1630', 0.95), M(GOLD, 0.3); p = []
    c = cube('pad', (0, 0, 0.014), (0.13, 0.11, 0.028), vel, bevel=0.01)
    for f in c.data.polygons: f.use_smooth = True
    p.append(c)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(ell('tassel', (sx * 0.064, sy * 0.054, 0.012), (0.006, 0.006, 0.01), go, seg=6, rings=4))
    return finish('cushion', p)


for fn in (table, balls, lights, tinsel, top, cane, canes, ginger, gingers, pickle, cushion):
    fn()
for i, (n, o) in enumerate(items):
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('ITEM', n, tris, 'tris', tuple(round(x, 3) for x in o.dimensions), [m.name for m in o.data.materials])
    o.location = (0, 0, 0)
export('decor')

if os.environ.get('PREVIEW'):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.light = 'STUDIO'
    sc.render.resolution_x, sc.render.resolution_y = 1200, 700
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.16, 0.2, 0.34)
    cd = bpy.data.cameras.new('c'); cd.lens = 35
    co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co); sc.camera = co
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'screenshots'))
    os.makedirs(out, exist_ok=True)
    d = dict(items)
    # Auslage wie im Spiel auf dem Tisch
    lay = {'balls': (-0.66, 0.02, 0), 'lights': (-0.4, -0.04, 0), 'tinsel': (-0.17, 0.03, 0), 'top': (0.05, 0.0, 1), 'canes': (0.27, 0.04, 0), 'gingers': (0.48, -0.0, 0), 'cushion': (0.7, 0.02, 0)}
    for n, (x, y, lie) in lay.items():
        o = d[n]; o.location = (x, y, 0.816 + (0.047 if lie else 0)); o.rotation_euler = (0, math.radians(90), 0) if lie else (0, 0, 0)
    d['pickle'].location = (0.7, 0.02, 0.86); d['pickle'].rotation_euler = (0, math.radians(90), 0)
    d['cane'].location = (-0.3, 0.5, 1.2); d['ginger'].location = (-0.1, 0.5, 1.2)
    for i, (cam, tgt) in enumerate((((0.4, -1.9, 1.7), (0, 0, 0.75)), ((0.35, -0.75, 1.15), (0.25, 0, 0.83)), ((-0.6, -0.75, 1.15), (-0.45, 0, 0.83)))):
        co.location = cam; dv = Vector(tgt) - co.location
        co.rotation_euler = dv.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, f'decor-preview{i}.png'); bpy.ops.render.render(write_still=True)
