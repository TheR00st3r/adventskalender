"""Hilfsfunktionen zum Modellieren der Figuren in Blender (headless).
Aufruf:  blender --background --python owl.py
Konvention: Figur schaut nach -Y (Blender), Z ist oben. Der glTF-Export macht daraus +Z vorne / Y oben (wie in three.js).
Bewegliche Teile werden als eigene Objekte exportiert, deren Ursprung im Gelenk liegt (Name = Teilname)."""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'models'))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(7)


def material(name, rgb, rough=0.95):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def _finish(o, mat, name):
    o.name = name
    if mat is not None:
        o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def ellipsoid(name, loc, scale, mat=None, seg=40, rings=22, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(o, mat, name)


def cone(name, loc, r1, r2, depth, mat=None, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    return _finish(bpy.context.object, mat, name)


def cylinder(name, loc, r, depth, mat=None, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    return _finish(bpy.context.object, mat, name)


def torus(name, loc, R, r, mat=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=40, minor_segments=14)
    return _finish(bpy.context.object, mat, name)


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    return o


# Flächenbudget: Die Figuren sind im Spiel meist 3-40 m entfernt (ein paar Dutzend Pixel hoch). Mit sehr vielen winzigen Dreiecken
# rechnet die Grafikkarte ineffizient (Überschattung); die weiche Schattierung trägt die Form ohnehin. Per Umgebungsvariable FACE_SCALE änderbar (1.0 = altes Detail).
FACE_SCALE = float(os.environ.get('FACE_SCALE', '0.4'))


def blend_smooth(o, voxel=0.012, smooth_iters=12, target_faces=6000):
    """Alle überlappenden Teile zu EINER weich verlaufenden Oberfläche verschmelzen (Voxel-Remesh), glätten, auf Zielgröße reduzieren."""
    target_faces = max(250, int(target_faces * FACE_SCALE))
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('remesh', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = voxel
    m.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier='remesh')
    s = o.modifiers.new('smooth', 'SMOOTH')
    s.factor = 0.6
    s.iterations = smooth_iters
    bpy.ops.object.modifier_apply(modifier='smooth')
    n = len(o.data.polygons)
    if n > target_faces:
        d = o.modifiers.new('dec', 'DECIMATE')
        d.ratio = target_faces / n
        bpy.ops.object.modifier_apply(modifier='dec')
    for p in o.data.polygons:
        p.use_smooth = True
    o['blended'] = True   # schon auf Zielgröße gebracht (siehe shrink_parts)
    return o


def shrink_parts(ratio):
    """Die übrigen Einzelteile (Kugeln/Ringe mit je ~1.500 Dreiecken für Augen, Mützenränder, Stiefel ...) beim Export ausdünnen."""
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or o.get('blended') or len(o.data.polygons) < 300:
            continue
        bpy.context.view_layer.objects.active = o
        d = o.modifiers.new('dec', 'DECIMATE')
        d.ratio = max(0.2, ratio)
        bpy.ops.object.modifier_apply(modifier='dec')
        for p in o.data.polygons:
            p.use_smooth = True


def paint(o, fn, mult_noise=0.0):
    """Vertexfarben: fn(co_local, normal) -> (r, g, b) in linearem Farbraum."""
    me = o.data
    attr = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        r, g, b = fn(v.co, v.normal)
        if mult_noise:
            k = 1.0 + (random.random() - 0.5) * mult_noise
            r, g, b = r * k, g * k, b * k
        attr.data[i].color = (r, g, b, 1.0)
    me.color_attributes.active_color = attr


def set_pivot(o, pivot):
    """Ursprung des Objekts ins Gelenk legen, Geometrie bleibt an ihrem Platz."""
    p = Vector(pivot)
    o.data.transform(Matrix.Translation(-p))
    o.location = p


def export(name):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.glb')
    shrink_parts(min(1.0, FACE_SCALE * 1.2))
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True,
                              export_cameras=False, export_lights=False, export_materials='EXPORT',
                              export_attributes=True, export_vertex_color='ACTIVE', use_selection=True)
    print('EXPORT', path, os.path.getsize(path), 'bytes')


def srgb(h):
    """#rrggbb -> linearer RGB-Tupel (Blender rechnet linear)."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def preview(name, cam=(0, -2.4, 0.9), target=(0, 0, 0.55), views=1, size=720):
    """Schnelle Vorschau (Workbench, Vertexfarben) nach screenshots/<name>-preview.png – nur zur Kontrolle."""
    import math as _m
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.color_type = 'VERTEX'
    sc.display.shading.light = 'STUDIO'
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.16, 0.2, 0.34)
    cam_d = bpy.data.cameras.new('c'); cam_d.lens = 60
    co = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(co); sc.camera = co
    out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'screenshots'))
    os.makedirs(out, exist_ok=True)
    for i in range(views):
        a = _m.radians(i * 120 + (0 if views == 1 else 25))
        c = Vector(cam)
        c = Vector((c.x * _m.cos(a) - c.y * _m.sin(a), c.x * _m.sin(a) + c.y * _m.cos(a), c.z))
        co.location = c
        d = Vector(target) - c
        co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(out, f'{name}-preview{i}.png')
        bpy.ops.render.render(write_still=True)


def pivot_to(o, p):
    """Ursprung ins Gelenk p legen (Weltkoordinaten); Geometrie bleibt an ihrem Platz. Gilt für Objekte, deren Ursprung noch an ihrer Erzeugungsposition liegt."""
    p = Vector(p)
    o.data.transform(Matrix.Translation(o.location - p))
    o.location = p


def paint_world(o, fn, noise=0.0):
    """Vertexfarben mit Weltkoordinaten: fn(world_co, world_normal) -> (r, g, b) linear."""
    me = o.data
    attr = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    mw = o.matrix_world
    for i, v in enumerate(me.vertices):
        r, g, b = fn(mw @ v.co, (mw.to_3x3() @ v.normal))
        if noise:
            k = 1.0 + (random.random() - 0.5) * noise
            r, g, b = r * k, g * k, b * k
        attr.data[i].color = (r, g, b, 1.0)
    me.color_attributes.active_color = attr


def lerp3(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def tube(name, pts, radius, mat=None, taper=True, res=12):
    """Gekrümmte Röhre (z. B. Geweih) entlang der Punkte pts."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (p[0], p[1], p[2], 1)
        if taper:
            sp.points[i].radius = 1.0 - 0.75 * (i / max(1, len(pts) - 1))
    sp.order_u = min(4, len(pts))
    sp.use_endpoint_u = True
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.object
    if mat is not None:
        o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


# ---- Saubere Grundformen statt Voxel-Blobs: Querschnitte verbinden (Loft), Schale, Fase, Subdivision ----

def loft(name, sections, mat=None, closed=True, caps=(True, True), crease_pts=(), crease_secs=(), crease=1.0):
    """Querschnitte (gleich viele Punkte) der Reihe nach zu einer Quad-Fläche verbinden. closed = Querschnitt ist ein Ring,
    caps = Anfangs-/Endquerschnitt als Fläche schließen. crease_pts: Punkt-Indizes, deren Längskanten für Subdivision scharf bleiben,
    (auch als dict {Index: Schärfe 0..1}), crease_secs: Querschnitts-Indizes, deren Ringkanten scharf bleiben."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in s] for s in sections]
    K = len(sections[0]); J = K if closed else K - 1
    for i in range(len(rows) - 1):
        for j in range(J):
            bm.faces.new((rows[i][j], rows[i][(j + 1) % K], rows[i + 1][(j + 1) % K], rows[i + 1][j]))
    if closed and caps[0]: bm.faces.new(list(reversed(rows[0])))
    if closed and caps[1]: bm.faces.new(rows[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if crease_pts or crease_secs:
        cl = bm.edges.layers.float.get('crease_edge') or bm.edges.layers.float.new('crease_edge')
        bm.verts.index_update()
        for e in bm.edges:
            a, b = e.verts
            ia, ib = a.index // K, b.index // K; ja, jb = a.index % K, b.index % K
            if ja == jb and ja in crease_pts: e[cl] = crease_pts[ja] if isinstance(crease_pts, dict) else crease
            elif ia == ib and ia in crease_secs: e[cl] = crease
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    return _finish(o, mat, name)


def _mod(o, typ, **kw):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new(typ.lower(), typ)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def subsurf(o, levels=2):
    """Catmull-Clark-Glättung anwenden (Crease-Kanten aus loft bleiben scharf)."""
    return _mod(o, 'SUBSURF', levels=levels, render_levels=levels)


def solidify(o, thick, offset=-1.0):
    """Fläche zur Schale mit Wandstärke machen (offset -1: nach innen, gegen die Normalen)."""
    return _mod(o, 'SOLIDIFY', thickness=thick, offset=offset, use_even_offset=True)


def bevel(o, width, segments=3, angle=35):
    """Kanten ab angle Grad weich abrunden."""
    return _mod(o, 'BEVEL', width=width, segments=segments, limit_method='ANGLE', angle_limit=math.radians(angle))


def shade_angle(o, deg=40):
    """Glatt schattieren, Kanten über deg Grad bleiben scharf (wird als Normalen-Split exportiert)."""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))
    return o


def rbox(name, loc, size, mat=None, bev=0.02, seg=3):
    """Quader (size = volle Kantenlängen) mit abgerundeten Kanten."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o = _finish(o, mat, name)
    if bev: bevel(o, bev, seg, 30)
    return shade_angle(o, 50)


def resample(pts, n):
    """Polylinie gleichmäßig nach Bogenlänge auf n Punkte verteilen."""
    pts = [Vector(p) for p in pts]; d = [0.0]
    for i in range(1, len(pts)): d.append(d[-1] + (pts[i] - pts[i - 1]).length)
    out = []
    for k in range(n):
        s = d[-1] * k / (n - 1); i = 1
        while i < len(d) - 1 and d[i] < s: i += 1
        t = (s - d[i - 1]) / max(1e-9, d[i] - d[i - 1]); out.append(tuple(pts[i - 1].lerp(pts[i], t)))
    return out


def spline(knots, x):
    """Glatte Kurve (Catmull-Rom) durch Stützstellen [(x, y), ...] (x aufsteigend), außerhalb konstant."""
    if x <= knots[0][0]: return knots[0][1]
    if x >= knots[-1][0]: return knots[-1][1]
    i = 0
    while knots[i + 1][0] < x: i += 1
    p0 = knots[max(0, i - 1)][1]; p1 = knots[i][1]; p2 = knots[i + 1][1]; p3 = knots[min(len(knots) - 1, i + 2)][1]
    t = (x - knots[i][0]) / (knots[i + 1][0] - knots[i][0])
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


_bvh = {}
def ray_snap(o, org, d, off=0.0):
    """Punkt auf der Oberfläche von o: Strahl von org in Richtung d, um off nach außen versetzt (für Zierteile auf Wänden).
    Der Suchbaum wird je Objekt zwischengespeichert – o danach nicht mehr verformen."""
    from mathutils.bvhtree import BVHTree
    if o.name not in _bvh: _bvh[o.name] = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    mw = o.matrix_world; d = Vector(d).normalized()
    loc, nor, _, _ = _bvh[o.name].ray_cast(mw.inverted() @ Vector(org), mw.inverted().to_3x3() @ d)
    return tuple(mw @ loc - d * off) if loc else None


def paint_faces(o, fn, noise=0.0):
    """Vertexfarben je Fläche (Ecken-Domäne): fn(world_center, world_normal, face_index) -> (r, g, b) linear. Farbgrenzen bleiben scharf
    an Kanten; vor subsurf angewendet, erben die Teilflächen die Farbe ihrer Grobfläche (Lackierung folgt den Loft-Bändern).
    Exporter teilt Punkte nur an Farbgrenzen – noise daher nur sparsam (jede Fläche eigene Farbe = alle Punkte doppelt)."""
    me = o.data
    if me.color_attributes.get('Col'): me.color_attributes.remove(me.color_attributes['Col'])
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    mw = o.matrix_world; m3 = mw.to_3x3()
    for p in me.polygons:
        r, g, b = fn(mw @ p.center, m3 @ p.normal, p.index)
        if noise:
            k = 1.0 + (random.random() - 0.5) * noise
            r, g, b = r * k, g * k, b * k
        for li in p.loop_indices: attr.data[li].color = (r, g, b, 1.0)
    me.color_attributes.active_color = attr


def rod(name, a, b, r, mat=None, verts=8):
    """Gerade Stange (Zylinder) von Punkt a nach b."""
    a, b = Vector(a), Vector(b); d = b - a
    o = cylinder(name, tuple((a + b) / 2), r, d.length, mat, verts=verts)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return o
