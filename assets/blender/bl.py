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


def tube(name, pts, radius, mat=None, taper=True):
    """Gekrümmte Röhre (z. B. Geweih) entlang der Punkte pts."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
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
