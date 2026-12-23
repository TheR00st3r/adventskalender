"""Steinbock am Gletscherpfad: Rumpf mit Beinen (rumpf), Hals (hals, Gelenk in der Schulter), Kopf (kopf, Gelenk im Genick) mit gesicht, iris, shine
und den gebogenen Hörnern (horn, Gelenk am Ansatz: beim Kitz verkleinert); dazu der verschneite Fels (fels, Einheitsgröße, Standfläche bei z = 0,62)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *
from mathutils import noise as N

reset()
neutral = material('fur', (1, 1, 1)); pupil = material('pupil', srgb('#14100c'), 0.3); shine = material('shine', srgb('#ffffff'), 0.2); iris_m = material('iris', srgb('#c98f35'), 0.3)
horn_m = material('horn', (1, 1, 1), 0.6); stone = material('stein', (1, 1, 1))
COAT = srgb('#95795a'); DEEP = srgb('#5f4a36'); CREAM = srgb('#dccbab'); HOOF = srgb('#2a211b')
def cl(x): return max(0.0, min(1.0, x))
def nv(w, k): return N.noise(Vector((w.x * k, w.y * k, w.z * k)))

def body_col(w, n):
    if w.z < 0.075: return HOOF
    c = lerp3(COAT, DEEP, 0.25 * (0.5 + nv(w, 9)))
    leg = lerp3(DEEP, CREAM, 0.75 * cl((w.z - 0.1) * 1.2) * cl(n.y * 2)); k = cl((0.68 - w.z + 0.05 * nv(w, 14)) * 4.5)   # dunkle Läufe, hinten hell, nach oben auslaufend
    if k >= 1: return leg
    c = lerp3(c, DEEP, 0.85 * cl((n.z - 0.82) * 9) * cl(1 - (abs(w.x) - 0.02) * 30))                             # Aalstrich
    c = lerp3(c, DEEP, 0.7 * cl(1 - abs(w.z - 0.72 - 0.02 * math.sin(w.y * 9)) * 16) * cl((0.36 - abs(w.y)) * 9))  # Flankenband
    return lerp3(lerp3(c, CREAM, 0.9 * cl((-n.z - 0.35) * 3) * cl((w.z - 0.55) * 20)), leg, k)

P = [limb('t', [(0, -0.5, 0.88, 0.13, 0.09, 0.17), (0, -0.36, 0.865, 0.2, 0.14, 0.255), (0, -0.05, 0.84, 0.22, 0.18, 0.25), (0, 0.24, 0.86, 0.21, 0.16, 0.245), (0, 0.43, 0.875, 0.165, 0.12, 0.2), (0, 0.54, 0.88, 0.08, 0.06, 0.11)], n=20),
     ellipsoid('wi', (0, -0.3, 1.04), (0.09, 0.2, 0.1)), limb('sw', [(0, 0.54, 0.98, 0.035), (0, 0.61, 0.99, 0.03), (0, 0.66, 0.94, 0.012)], n=6)]
for s in (-1, 1):
    P += [ellipsoid('sh', (s * 0.125, -0.33, 0.8), (0.09, 0.14, 0.2)), ellipsoid('ha', (s * 0.125, 0.33, 0.82), (0.095, 0.17, 0.2)),
          limb('v', [(s * 0.14, -0.35, 0.72, 0.075, 0.095, 0.08), (s * 0.14, -0.35, 0.52, 0.056, 0.064, 0.06), (s * 0.14, -0.365, 0.37, 0.05, 0.054, 0.05), (s * 0.14, -0.35, 0.2, 0.037), (s * 0.14, -0.36, 0.08, 0.047, 0.054, 0.04)], n=34, seg=16, rings=10),
          limb('h', [(s * 0.145, 0.35, 0.74, 0.085, 0.13, 0.1), (s * 0.145, 0.3, 0.56, 0.064, 0.085, 0.07), (s * 0.145, 0.4, 0.38, 0.045, 0.052, 0.05), (s * 0.145, 0.385, 0.2, 0.037), (s * 0.145, 0.365, 0.08, 0.047, 0.054, 0.04)], n=34, seg=16, rings=10)]
    for y in (-0.36, 0.365): P += [limb('hu', [(s * 0.142 + d * 0.022, y - 0.005, 0.06, 0.027, 0.045, 0.03), (s * 0.142 + d * 0.028, y - 0.025, 0.022, 0.029, 0.052, 0.022)], n=5, seg=12, rings=8) for d in (-1, 1)]
body = join(P, 'rumpf'); blend_smooth(body, voxel=0.0085, smooth_iters=3, target_faces=11500, fill=0.03); body.data.materials.append(neutral); paint_world(body, body_col, noise=0.05)

def neck_col(w, n): return lerp3(lerp3(COAT, DEEP, 0.3 * (0.5 + nv(w, 9))), CREAM, 0.7 * cl(-n.y * 1.6 - 0.35) * cl((0.13 - abs(w.x)) * 14))
neck = join([limb('n', [(0, -0.37, 0.92, 0.11, 0.11, 0.12), (0, -0.48, 1.05, 0.13, 0.135, 0.14), (0, -0.6, 1.2, 0.108, 0.115, 0.115), (0, -0.7, 1.33, 0.085)], n=14)]
            + [tuft((x, -0.6 + z * 0.2, 1.02 + z), (x * 2, -0.35, -1), 0.07, 0.045) for x, z in ((0, 0), (0.06, 0.03), (-0.06, 0.03), (0, 0.11), (0.05, 0.13), (-0.05, 0.13))], 'hals')   # Mähne vorn
blend_smooth(neck, voxel=0.0085, smooth_iters=3, target_faces=3200, fill=0.02); neck.data.materials.append(neutral); paint_world(neck, neck_col, noise=0.05)

EARS = [((s * 0.08, -0.7, 1.4), (s * 0.21, -0.68, 1.425), 0.036) for s in (-1, 1)]
def head_col(w, n):
    if n.y < -0.15 and abs(w.x) > 0.1 and any(in_ear(w, *e) for e in EARS): return srgb('#cfa58f')
    if w.z < 1.185 and w.y > -0.97: return DEEP                                                                  # Bart
    c = lerp3(COAT, DEEP, 0.75 * cl((0.032 - abs(w.x)) * 60) * cl((-w.y - 0.76) * 20) * cl(n.z * 3))            # dunkler Nasenrücken
    return lerp3(c, CREAM, 0.85 * cl((-w.y - 0.915) * 25 + (1.23 - w.z) * 12))
head = join([ellipsoid('s', (0, -0.74, 1.37), (0.096, 0.115, 0.1)), limb('m', [(0, -0.79, 1.345, 0.082, 0.07, 0.082), (0, -0.89, 1.285, 0.062, 0.06, 0.062), (0, -0.965, 1.245, 0.056, 0.042, 0.05)], n=12),
             limb('b', [(0, -0.88, 1.21, 0.028, 0.03, 0.03), (0, -0.885, 1.14, 0.024, 0.024, 0.03), (0, -0.87, 1.06, 0.007)], n=10)] + [ear('e', *e, d=0.4) for e in EARS], 'kopf')
blend_smooth(head, voxel=0.0052, smooth_iters=3, target_faces=5000, fill=0.016); head.data.materials.append(neutral)
eye = [on_skin(head, s * 0.068, 1.388, -0.006) for s in (-1, 1)]; nos = [on_skin(head, s * 0.022, 1.262, 0.0) for s in (-1, 1)]
mo = mouth(head, [(0, 1.222), (0.014, 1.215), (0.032, 1.222)], 0.0028, pupil)
paint_world(head, head_col, noise=0.04)
face = join([ellipsoid('p', (p[0] + (0.003 if p[0] > 0 else -0.003), p[1] - 0.0115, p[2]), (0.0135, 0.007, 0.0085), pupil, seg=14, rings=10) for p in eye] + [ellipsoid('n', p, (0.011, 0.007, 0.008), pupil, seg=10, rings=8) for p in nos] + mo, 'gesicht')
iris = join([ellipsoid('i', p, (0.021, 0.0165, 0.021), seg=16, rings=12) for p in eye], 'iris'); iris.data.materials.append(iris_m)
sh = join([ellipsoid('g', (p[0] + 0.006, p[1] - 0.0165, p[2] + 0.008), (0.005, 0.003, 0.005), seg=8, rings=6) for p in eye], 'shine'); sh.data.materials.append(shine)

T = []
for s in (-1, 1):   # Hörner: im Bogen nach hinten, vorn mit Wülsten
    pts = [(s * 0.042, -0.765, 1.44), (s * 0.062, -0.765, 1.62), (s * 0.1, -0.68, 1.8), (s * 0.15, -0.51, 1.92), (s * 0.2, -0.3, 1.94), (s * 0.23, -0.13, 1.87)]
    T.append(tube('h', pts, 0.043, taper=True, res=10))
    q = resample([Vector((spline([(j, k[0]) for j, k in enumerate(pts)], u), spline([(j, k[1]) for j, k in enumerate(pts)], u), spline([(j, k[2]) for j, k in enumerate(pts)], u))) for u in [i * 5 / 60 for i in range(61)]], 15)
    for i in range(1, 12):
        d = (Vector(q[i + 1]) - Vector(q[i - 1])).normalized(); f = Vector((0, -d.z, d.y)).normalized() * (1 if d.z > -0.2 else 1); r = 0.041 * (1 - i / 15)
        o = ellipsoid('w', (0, 0, 0), (r * 1.06, r * 0.98, 0.012), seg=14, rings=8); m = Matrix((d.cross(f), f, d)).transposed().to_4x4(); o.data.transform(Matrix.Translation(Vector(q[i]) + f * r * 0.12) @ m); T.append(o)
horn = join(T, 'horn'); horn.data.materials.clear(); horn.data.materials.append(horn_m); paint_world(horn, lambda w, n: lerp3(srgb('#6d5a45'), srgb('#c0aa86'), cl((w.z - 1.42) * 1.6) * 0.8 + 0.2 * (0.5 + nv(w, 40))), noise=0.06)

pivot_to(neck, (0, -0.42, 0.98))
for o in (head, face, iris, sh): pivot_to(o, (0, -0.68, 1.33))
pivot_to(horn, (0, -0.765, 1.42))

# ---- Fels: kantige Stufen, Schnee auf allem, was flach liegt ----
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1); fels = bpy.context.object; fels.name = 'fels'
for v in fels.data.vertices:
    d = v.co.normalized(); r = 1 + 0.2 * N.noise(d * 1.7 + Vector((3, 1, 7))) + 0.09 * N.noise(d * 4.1); p = Vector((d.x * r * 1.12, d.y * r, d.z * r * 0.95))
    e = N.cell(Vector((math.atan2(d.y, d.x) * 1.6, p.z * 1.5, 2))); k = 1 - 0.1 * e * (1 - abs(d.z)); p.x *= k; p.y *= k               # Platten
    st = 0.24; q = p.z / st; f = q - math.floor(q); p.z = (math.floor(q) + (f ** 3 / (f ** 3 + (1 - f) ** 3))) * st * 0.6 + p.z * 0.4        # Stufen
    if d.z < 0: w = 1 / max(0.3, math.hypot(d.x, d.y)); p.x *= w; p.y *= w; p.z *= 1.7                              # unten breit und tief: am Hang schaut keine Unterseite heraus
    p.z = min(p.z, 0.62 + 0.012 * N.noise(d * 9)); v.co = p
fels['blended'] = True; _m = fels.modifiers.new('d', 'DECIMATE'); _m.ratio = 0.14; bpy.context.view_layer.objects.active = fels; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.shade_flat(); fels.data.materials.append(stone)
R1 = srgb('#6f7788'); R2 = srgb('#4d5464'); SNOW = srgb('#eef3ff')
paint_faces(fels, lambda w, n, i: SNOW if n.z > 0.72 and w.z > 0.05 else lerp3(R1, R2, cl(0.5 + nv(w, 3) - n.z * 0.4)), noise=0.05)

export('ibex', ao=0.0)
