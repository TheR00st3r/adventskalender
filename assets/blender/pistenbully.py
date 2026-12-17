"""Pistenbully (angelehnt an die Pistenraupe PistenBully 600) für den Skihang. Aufbau wie beim Original: KEINE Motorhaube vorn – die große
Kabine sitzt weit vorn direkt hinter dem Schild, mit gewölbten, nach hinten geneigten Panoramascheiben (Material 'glass', im Spiel durchsichtig),
schwarzen Säulen und abgerundetem rotem Dach mit einer Reihe runder Arbeitsscheinwerfer ('shine' = unbeleuchtet hell) und Rundumleuchte
(eigenes Objekt 'beacon', blinkt im Spiel). Die Motorabdeckung liegt HINTER der Kabine und fällt flach nach hinten ab (Lüftungsgitter,
Schriftzug „PistenBully“, Auspuff, Seilwinde mit Ausleger). Sehr breite Ketten mit Alu-Stegen ragen seitlich weit über den Aufbau hinaus, darin Laufräder mit
Reifen, vorn das Antriebsrad. Vorn das breite, mehrteilige Räumschild mit angewinkelten Seitenflügeln und Stahlschneide an Hydraulikarmen
(eigenes Objekt 'blade', Ursprung im Drehpunkt = heb- und senkbar), hinten die breite rote Fräse mit Seitenfinishern und Kammmatte
(eigenes Objekt 'tiller', Ursprung im Gelenk). Schaut nach -Y, Ursprung am Boden mittig zwischen den Ketten. Länge ca. 7,7 m,
Breite (Schild) 4,9 m, Ketten 4,3 m, Dach 3,0 m. Fahrerauge ca. 2,45 m hoch bei y = -0,8.
Aufruf: blender --background --python pistenbully.py   (PREVIEW=1: Vorschaubilder nach screenshots/)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
RED = srgb('#d0101b'); DRED = srgb('#8e0e16'); BLACK = srgb('#17181c'); RUBBER = srgb('#222428'); STEEL = srgb('#6f7782'); ALU = srgb('#c6ccd4')
WHITE = srgb('#f2f3f5'); GLASS = srgb('#8fbfdc'); SEAT = srgb('#2e3340')
body_m = material('body', RED, 0.45); dred_m = material('trim', DRED, 0.6); dark_m = material('dark', BLACK, 0.7)
track_m = material('track', RUBBER, 0.95); steel_m = material('steel', STEEL, 0.45); alu_m = material('chrome', ALU, 0.3)
white_m = material('stripe', WHITE, 0.5); glass_m = material('glass', GLASS, 0.1); shine_m = material('shine', srgb('#fff4cc'), 0.2)
tail_m = material('tail', srgb('#ff2a2a'), 0.3); seat_m = material('seat', SEAT, 0.9)

def box(name, loc, size, mat, bev=0.02):
    return rbox(name, loc, size, mat, bev, 2) if bev else rbox(name, loc, size, mat, 0)
def rot_apply(o, rot):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    o.rotation_euler = rot; bpy.ops.object.transform_apply(location=False, rotation=True, scale=False); return o
def rr_plan(y0, y1, hx, r, n=6):
    """abgerundetes Rechteck im Grundriss (x, y), gegen den Uhrzeigersinn, r = Eckradius."""
    pts = []
    for (cx, cy, a0) in ((hx - r, y1 - r, 0), (-(hx - r), y1 - r, 90), (-(hx - r), y0 + r, 180), (hx - r, y0 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n); pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts

# ---- Ketten: sehr breit (1,15 m), weit außen; Band um Antriebsrad (vorn, höher) und Leitrad, Alu-Stege quer ----
TW, TT, XC = 1.15, 0.1, 1.55
FRONT, REAR = ((-2.05, 0.62), 0.46), ((2.2, 0.5), 0.48)
def hull2(pts):
    pts = sorted(set(pts)); lo, up = [], []
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]
def track_loop(n):
    pts = []
    for (c, r) in (FRONT, REAR):
        for k in range(48):
            a = 2 * math.pi * k / 48; pts.append((round(c[0] + r * math.cos(a), 5), round(c[1] + r * math.sin(a), 5)))
    pts += [(-1.55, 0.0), (2.2, 0.0)]
    h = hull2(pts); h.append(h[0])
    return resample([(p[0], p[1], 0) for p in h], n + 1)[:-1]
LOOP = track_loop(84)
LC = (sum(p[0] for p in LOOP) / len(LOOP), sum(p[1] for p in LOOP) / len(LOOP))
def normal_at(i):
    K = len(LOOP); p, a, b = LOOP[i], LOOP[i - 1], LOOP[(i + 1) % K]; ty, tz = b[0] - a[0], b[1] - a[1]; L = math.hypot(ty, tz) or 1
    ny, nz = tz / L, -ty / L
    if ny * (p[0] - LC[0]) + nz * (p[1] - LC[1]) < 0: ny, nz = -ny, -nz
    return ny, nz
def band(xc):
    me = bpy.data.meshes.new('band'); bm = bmesh.new(); K = len(LOOP); rows = []
    for i, p in enumerate(LOOP):
        ny, nz = normal_at(i); o, q = (p[0], p[1]), (p[0] - ny * TT, p[1] - nz * TT)
        rows.append([bm.verts.new((xc + sx * TW / 2, yz[0], yz[1])) for sx, yz in ((-1, o), (1, o), (1, q), (-1, q))])
    for i in range(K):
        A, B = rows[i], rows[(i + 1) % K]
        for j in range(4): bm.faces.new((A[j], A[(j + 1) % 4], B[(j + 1) % 4], B[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('band', me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(track_m)
    return o
tracks = []
for sx in (-1, 1):
    xc = sx * XC
    tracks.append(band(xc))
    # die Alu-Stege zeichnet das Spiel selbst (public/js/pistenbully.js), damit die Ketten umlaufen
    # Laufräder mit Reifen (je zwei nebeneinander), Felgen silbern; vorn das Antriebsrad mit Zähnen, hinten das Leitrad
    for (y, z, r) in ((-1.25, 0.4, 0.36), (-0.4, 0.4, 0.36), (0.45, 0.4, 0.36), (1.3, 0.4, 0.36)):
        for dx in (-0.27, 0.27):
            tracks.append(cylinder('tyre', (xc + dx, y, z), r, 0.46, track_m, rot=(0, math.radians(90), 0), verts=22))
        tracks.append(cylinder('rim', (xc + sx * (TW / 2 - 0.02), y, z), r * 0.58, 0.04, alu_m, rot=(0, math.radians(90), 0), verts=16))
    for (c, r) in (FRONT, REAR):
        tracks.append(cylinder('sprocket', (xc, c[0], c[1]), r - 0.08, TW - 0.06, steel_m, rot=(0, math.radians(90), 0), verts=22))
        tracks.append(cylinder('hub', (xc + sx * (TW / 2 - 0.01), c[0], c[1]), 0.17, 0.05, dark_m, rot=(0, math.radians(90), 0), verts=14))
    for k in range(10):   # Zähne am Antriebsrad
        a = 2 * math.pi * k / 10; c, r = FRONT
        tracks.append(box('tooth', (xc + sx * (TW / 2 - 0.035), c[0] + math.cos(a) * (r - 0.1), c[1] + math.sin(a) * (r - 0.1)), (0.04, 0.1, 0.1), alu_m, 0))
    tracks.append(box('frame', (xc, 0.05, 0.62), (0.2, 3.9, 0.16), dark_m, 0.01))
    tracks.append(box('flap', (xc, 2.5, 1.0), (TW + 0.05, 0.03, 0.4), dark_m, 0.01))   # Schmutzfänger hinten
for o in tracks:
    for p in o.data.polygons: p.use_smooth = False
join(tracks, 'tracks')

# ---- Wanne zwischen den Ketten: unten schwarz, oben schmaler roter Rahmen ----
CF, CR, CX = -2.05, -0.15, 1.05     # Kabine vorn/hinten, halbe Breite
hull = [box('chassis', (0, 0.1, 0.72), (1.75, 4.6, 0.72), dark_m, 0.03), box('deck', (0, 0.15, 1.12), (2.1, 4.5, 0.1), dark_m, 0.02)]
hull.append(box('bumper', (0, -2.35, 0.6), (1.9, 0.18, 0.3), dark_m, 0.02))
join(hull, 'hull')

# ---- Kabine weit vorn: roter Unterbau mit Scheinwerfern, Panoramaglas mit Rundungen, schwarze Säulen, rundes rotes Dach ----
GZ0, GZ1 = 1.6, 2.78                 # Glas unten/oben
cab = []
lower = loft('cab_lower', [[(x, y, z) for x, y in rr_plan(CF, CR, CX, 0.22)] for z in (1.15, GZ0)], body_m, closed=True)
cab.append(shade_angle(lower, 40))
cab.append(box('dashpanel', (0, CF - 0.01, 1.38), (1.3, 0.04, 0.26), dark_m, 0.01))          # Lüftungsgitter vorn
for sx in (-1, 1):
    for x in (0.62, 0.86):
        cab.append(cylinder('lamp_ring', (sx * x, CF - 0.03, 1.36), 0.1, 0.05, alu_m, rot=(math.radians(90), 0, 0), verts=16))
    cab.append(box('indicator', (sx * 0.98, CF + 0.02, 1.52), (0.1, 0.05, 0.05), material('amber', srgb('#ffa21a'), 0.4), 0))
def glass_ring(z):
    t = (z - GZ0) / (GZ1 - GZ0)
    return [(x * (1 - 0.04 * t), y + (0.3 * t if y < (CF + CR) / 2 else -0.05 * t), z) for x, y in rr_plan(CF - 0.02, CR, CX - 0.02, 0.38, 8)]
gl_ = loft('glass', [glass_ring(GZ0 + (GZ1 - GZ0) * k / 4) for k in range(5)], glass_m, closed=True)
for p in gl_.data.polygons: p.use_smooth = True
# Säulen: schwarz, folgen der Neigung der Scheiben
def ring_pt(z, idx): return glass_ring(z)[idx]
R0 = glass_ring(GZ0); NR = len(R0)
pillars = []
APILLAR = {}   # vordere Säulen je Seite (Fuß, Kopf): dort hängen die Spiegel
for sx in (-1, 1):   # A-Säulen an den vorderen Ecken, C-Säulen hinten: je am Übergang der Rundung
    for yt in (CF + 0.2, CR - 0.2):
        idx = min(range(NR), key=lambda i: (R0[i][0] * sx < 0) * 9 + abs(R0[i][1] - yt) + abs(abs(R0[i][0]) - (CX - 0.2)))
        a, b = ring_pt(GZ0, idx), ring_pt(GZ1, idx)
        if yt == CF + 0.2: APILLAR[sx] = ((a[0] * 1.01, a[1], a[2]), (b[0] * 1.01, b[1], b[2] + 0.03))
        pillars.append(rod('pillar', (a[0] * 1.01, a[1], a[2]), (b[0] * 1.01, b[1], b[2] + 0.03), 0.05, dark_m, 8))
for sx in (-1, 1):   # B-Säule (Tür) seitlich
    pillars.append(rod('bpillar', (sx * (CX - 0.01), -0.95, GZ0), (sx * (CX - 0.05), -0.9, GZ1 + 0.03), 0.04, dark_m, 8))
    pillars.append(box('handle', (sx * (CX + 0.02), -0.7, 1.5), (0.03, 0.18, 0.04), alu_m, 0))
for z in (GZ0, GZ1):   # Rahmen unten und oben
    r = glass_ring(z); pillars.append(tube('frame', [(p[0] * 1.012, p[1] + (-0.01 if p[1] < -1 else 0.01), p[2]) for p in r + r[:2]], 0.035, dark_m, taper=False, res=2))
for sx in (-1, 1):   # Scheibenwischer
    pillars.append(rod('wiper', (sx * 0.35, CF + 0.02, GZ0 + 0.04), (sx * 0.2, CF + 0.17, GZ0 + 0.7), 0.012, dark_m, 6))
cab += pillars
# Dach: abgerundet, rot, vorn leicht überstehend, darunter schwarzer Rand; Reihe runder Arbeitsscheinwerfer an der Vorderkante
roof = loft('roof', [[(x, y, z) for x, y in rr_plan(CF + 0.1 - (0.08 if z < 2.9 else 0.02), CR + 0.08, CX + 0.08 - (0 if z < 2.9 else 0.06), 0.42, 8)] for z in (GZ1 + 0.02, 2.9, 2.98)], body_m, closed=True)
cab.append(shade_angle(roof, 35))
cab.append(loft('roof_rim', [[(x, y, z) for x, y in rr_plan(CF + 0.03, CR + 0.06, CX + 0.06, 0.4, 8)] for z in (GZ1 - 0.02, GZ1 + 0.03)], dark_m, closed=True))
LIGHTS_X = [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]
for x in LIGHTS_X:
    cab.append(cylinder('worklight', (x, CF + 0.02, 3.06), 0.085, 0.12, dark_m, rot=(math.radians(90), 0, 0), verts=14))
cab.append(box('lightbar', (0, CF + 0.1, 3.0), (1.75, 0.08, 0.06), dark_m, 0.01))
cab.append(cylinder('beacon_base', (0.72, -0.45, 3.0), 0.13, 0.06, dark_m, verts=14))
for sx in (-1, 1):   # Spiegel: mit zwei Armen direkt an der vorderen Säule (auch von innen sichtbar montiert)
    lo, hi = APILLAR[sx]
    at = lambda z: tuple(lo[k] + (hi[k] - lo[k]) * (z - lo[2]) / (hi[2] - lo[2]) for k in range(3))
    mx, my = sx * (abs(at(2.2)[0]) + 0.3), at(2.2)[1] - 0.08
    for za in (2.36, 2.04): cab.append(rod('mirror_arm', at(za), (mx, my, za), 0.022, dark_m, 6))
    cab.append(box('mirror', (mx, my, 2.2), (0.07, 0.16, 0.42), dark_m, 0.02))
# innen: Armaturenbrett unter der Scheibe, Lenkrad, Fahrersitz mittig, Joystick-Konsole
cab.append(box('dash', (0, CF + 0.28, 1.58), (1.8, 0.4, 0.14), dark_m, 0.03))
cab.append(cylinder('column', (0, CF + 0.58, 1.6), 0.035, 0.3, dark_m, rot=(math.radians(-35), 0, 0), verts=8))
cab.append(torus('wheel', (0, CF + 0.7, 1.72), 0.17, 0.02, dark_m, rot=(math.radians(-50), 0, 0)))
cab.append(box('seat', (0, -0.62, 1.6), (0.58, 0.55, 0.14), seat_m, 0.05))
cab.append(box('seat_back', (0, -0.32, 1.97), (0.58, 0.12, 0.65), seat_m, 0.05))
cab.append(box('console', (0.42, -0.78, 1.66), (0.16, 0.5, 0.22), dark_m, 0.02))
cab.append(cylinder('joystick', (0.42, -0.9, 1.84), 0.025, 0.18, dark_m, verts=8))
for sx in (-1, 1):   # Aufstieg: Tritte auf den Ketten bis zur Tür
    cab.append(box('step', (sx * 1.18, -0.9, 1.2), (0.3, 0.42, 0.04), alu_m, 0))
join(cab, 'cab')

# ---- Motorabdeckung hinter der Kabine: flach nach hinten abfallend, seitlich Lüftungsgitter, Schriftzug, Auspuff ----
def eng_sec(y):
    t = (y - CR) / (2.45 - CR); top = 2.3 - 0.75 * t ** 1.3; w = 0.98 - 0.08 * t
    return [(-w, y, 1.15), (w, y, 1.15), (w, y, top - 0.12), (w - 0.12, y, top), (-(w - 0.12), y, top), (-w, y, top - 0.12)]
eng = loft('engine', [eng_sec(CR + (2.45 - CR) * k / 10) for k in range(11)], body_m, closed=True, crease_pts=(2, 5), crease=0.8)
shade_angle(eng, 30)
ep = [eng]
for sx in (-1, 1):
    for k in range(6):
        ep.append(box('vent', (sx * 0.95, 0.35 + k * 0.13, 1.72), (0.03, 0.07, 0.32), dark_m, 0))
    ep.append(box('side_band', (sx * 0.985, 1.25, 1.27), (0.02, 2.5, 0.06), dark_m, 0))
ep.append(box('rear_panel', (0, 2.46, 1.45), (1.7, 0.05, 0.5), dark_m, 0.01))
for sx in (-1, 1):
    ep.append(box('taillight', (sx * 0.65, 2.49, 1.55), (0.22, 0.02, 0.1), tail_m, 0))
ep.append(cylinder('exhaust', (-0.7, CR + 0.2, 2.6), 0.065, 1.0, dark_m, verts=10))
ep.append(cylinder('exhaust_tip', (-0.7, CR + 0.2, 3.12), 0.075, 0.06, steel_m, verts=10))
join(ep, 'engine')
# Schriftzug an beiden Seiten der Motorabdeckung
def label(sx):
    cu = bpy.data.curves.new('label', 'FONT'); cu.body = 'PistenBully'; cu.size = 0.3; cu.extrude = 0.004; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 2
    o = bpy.data.objects.new('label', cu); bpy.context.scene.collection.objects.link(o)
    o.location = (sx * 1.0, 1.15, 1.48); o.rotation_euler = (math.pi / 2, 0, sx * math.pi / 2)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH'); o = bpy.context.object; o.data.materials.append(white_m)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False); return o
join([label(1), label(-1)], 'label')
bpy.data.objects['label']['blended'] = True   # Buchstaben nicht ausdünnen, sonst zerfallen sie in Zacken
lights = []
for sx in (-1, 1):
    for x in (0.62, 0.86): lights.append(cylinder('headlight', (sx * x, CF - 0.06, 1.36), 0.075, 0.02, shine_m, rot=(math.radians(90), 0, 0), verts=14))
for x in LIGHTS_X: lights.append(cylinder('worklamp', (x, CF - 0.045, 3.06), 0.065, 0.01, shine_m, rot=(math.radians(90), 0, 0), verts=14))
join(lights, 'lights')

# ---- Seilwinde (wie beim PistenBully 600 W): großes rundes Windengehäuse hinter der Kabine, wuchtiger roter Kastenausleger
# im Bogen über das Dach bis vor die Frontscheibe, vorn Seilkopf mit Umlenkrollen und Haken ----
WY, WZ = 0.62, 2.82   # Achse der Seiltrommel
def xcyl(name, y, z, r, d, mat, x=0, verts=28): return cylinder(name, (x, y, z), r, d, mat, rot=(0, math.radians(90), 0), verts=verts)
wi = [cylinder('turntable', (0, WY, 2.0), 0.56, 0.46, dark_m, verts=24), box('tower_base', (0, WY, 2.34), (0.92, 0.95, 0.3), body_m, 0.09),
      xcyl('housing', WY, WZ, 0.6, 0.56, body_m), xcyl('housing_in', WY, WZ, 0.49, 0.72, body_m), xcyl('boss', WY, WZ, 0.2, 0.78, dred_m, verts=18), xcyl('axle', WY, WZ, 0.08, 0.82, dark_m, verts=12)]
# Seitenprofil des Auslegers: (y, z Mitte, Höhe, Breite) von hinten nach vorn
BOOM = [(0.82, 3.02, 0.34, 0.34), (0.5, 3.45, 0.42, 0.34), (0.05, 3.67, 0.4, 0.33), (-0.6, 3.7, 0.36, 0.3), (-1.4, 3.6, 0.3, 0.27), (-2.12, 3.42, 0.24, 0.24)]
def sec(i):
    y, z, h, wd = BOOM[i]; a0, a1 = BOOM[max(0, i - 1)], BOOM[min(len(BOOM) - 1, i + 1)]
    ty, tz = a1[0] - a0[0], a1[1] - a0[1]; L = math.hypot(ty, tz); ny, nz = tz / L, -ty / L   # Normale nach oben
    if nz < 0: ny, nz = -ny, -nz
    c, hw, hh = 0.05, wd / 2, h / 2
    return [(x, y + ny * v, z + nz * v) for x, v in ((-hw + c, -hh), (hw - c, -hh), (hw, -hh + c), (hw, hh - c), (hw - c, hh), (-hw + c, hh), (-hw, hh - c), (-hw, -hh + c))]
boom = loft('boom', [sec(i) for i in range(len(BOOM))], body_m, closed=True)
wi.append(shade_angle(boom, 35))
for sx in (-1, 1):   # Aussparungen und Hydraulikzylinder
    wi.append(rod('slot', (sx * 0.168, 0.66, 3.24), (sx * 0.168, 0.34, 3.51), 0.055, dark_m, 8))
    wi.append(rod('ram', (sx * 0.24, 0.2, 2.45), (sx * 0.2, -0.02, 3.5), 0.06, dark_m, 10))
    wi.append(rod('ram_rod', (sx * 0.24, 0.13, 2.78), (sx * 0.2, -0.02, 3.5), 0.035, alu_m, 8))
    wi.append(box('cheek', (sx * 0.1, -2.2, 3.34), (0.04, 0.26, 0.34), alu_m, 0.02))   # Seilkopf
wi.append(xcyl('pulley', -2.24, 3.36, 0.17, 0.09, steel_m, verts=18))
wi.append(xcyl('pulley_low', -2.24, 3.14, 0.09, 0.09, dark_m, verts=14))
wi.append(rod('cable_end', (0, -2.34, 3.3), (0, -2.34, 2.98), 0.018, dark_m, 6))
wi.append(box('weight', (0, -2.34, 2.95), (0.12, 0.12, 0.14), alu_m, 0.02))
wi.append(torus('hook', (0, -2.34, 2.82), 0.07, 0.022, steel_m, rot=(0, math.radians(90), 0)))
for x in (-0.2, 0.2): wi.append(box('rail_post', (x * 4, 2.3, 2.0), (0.05, 0.05, 0.55), dark_m, 0))
wi.append(rod('rail', (-0.8, 2.3, 2.27), (0.8, 2.3, 2.27), 0.03, dark_m, 8))
join(wi, 'winch')
bpy.data.objects['winch']['blended'] = True
def boom_label(sx):   # Schriftzug auf dem Ausleger, der Neigung des vorderen Stücks folgend
    cu = bpy.data.curves.new('boomtext', 'FONT'); cu.body = 'PistenBully'; cu.size = 0.19; cu.extrude = 0.004; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 2
    o = bpy.data.objects.new('boomtext', cu); bpy.context.scene.collection.objects.link(o)
    o.location = (sx * 0.162, -0.98, 3.652); o.rotation_euler = (math.pi / 2, -sx * math.atan2(0.1, 0.8), sx * math.pi / 2)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH'); o = bpy.context.object; o.data.materials.append(white_m)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False); return o
join([boom_label(1), boom_label(-1)], 'boomtext')
bpy.data.objects['boomtext']['blended'] = True

# ---- Rundumleuchte: eigenes Objekt (im Spiel blinkend) ----
beacon_m = material('beacon', srgb('#ff9a1a'), 0.3)
beacon = join([cylinder('beacon_dome', (0.72, -0.45, 3.13), 0.1, 0.2, beacon_m, verts=16), ellipsoid('beacon_top', (0.72, -0.45, 3.23), (0.1, 0.1, 0.06), beacon_m, seg=16, rings=8)], 'beacon')
pivot_to(beacon, (0.72, -0.45, 3.03))

# ---- Räumschild: Mittelteil gerade, Seitenflügel nach vorn angewinkelt; Stahl vorn, rote Rückseite, silberne Schneide, Hydraulik ----
BY = -3.05
def blade_sec(x):
    ax = abs(x); wing = max(0.0, ax - 1.45) * 0.62
    prof = [(0.0, 0.03), (0.1, 0.38), (0.12, 0.7), (0.05, 0.98), (-0.1, 1.2)]
    return [(x, BY - wing + dy, z) for dy, z in prof]
xs = [-2.45 + 4.9 * i / 28 for i in range(29)]
bl = loft('moldboard', [blade_sec(x) for x in xs], steel_m, closed=False)
solidify(bl, 0.06, -1.0); shade_angle(bl, 28)
bp = [bl]
back = loft('blade_back', [[(x, y + 0.12, z) for (x, y, z) in blade_sec(x)] for x in xs], body_m, closed=False)
solidify(back, 0.05, 1.0); shade_angle(back, 28); bp.append(back)
for sx in (-1, 1):
    bp.append(box('endplate', (sx * 2.45, BY - 0.62 + 0.07, 0.62), (0.05, 0.3, 1.18), body_m, 0.01))
    for xx in (0.55, 1.45): bp.append(box('joint', (sx * xx, BY + 0.2, 0.62), (0.08, 0.08, 1.05), dark_m, 0.01))   # Gelenke der Teile
bp.append(box('edge', (0, BY - 0.01, 0.05), (2.95, 0.1, 0.09), alu_m, 0.01))
for sx in (-1, 1):
    e = box('edge_w', (sx * 1.95, BY - 0.33, 0.05), (1.17, 0.1, 0.09), alu_m, 0.01); bp.append(rot_apply(e, (0, 0, -sx * math.atan(0.62))))
bp.append(box('push_frame', (0, BY + 0.38, 0.55), (1.8, 0.16, 0.26), dark_m, 0.02))
for sx in (-1, 1):
    bp.append(rod('push_arm', (sx * 0.8, BY + 0.4, 0.5), (sx * 0.78, -2.15, 0.6), 0.08, dark_m, 10))
    bp.append(rod('ram', (sx * 0.45, BY + 0.4, 0.95), (sx * 0.42, -2.2, 1.15), 0.06, dark_m, 10))
    bp.append(rod('ram_rod', (sx * 0.45, BY + 0.4, 0.95), (sx * 0.44, BY + 0.85, 1.03), 0.035, alu_m, 8))
    bp.append(rod('wing_ram', (sx * 1.1, BY + 0.3, 0.75), (sx * 1.8, BY + 0.07, 0.75), 0.04, alu_m, 8))
blade = join(bp, 'blade'); pivot_to(blade, (0, -2.15, 0.6))

# ---- Fräse hinten: breite rote Haube, Walze, Seitenfinisher, Kammmatte ----
TY = 3.25
def tiller_sec(x):
    return [(x, TY - math.cos(a) * 0.48, 0.12 + math.sin(a) * 0.45) for a in (math.radians(-10 + 190 * k / 9) for k in range(10))]
tp = []
th = loft('tiller_hood', [tiller_sec(x) for x in (-2.2, 2.2)], body_m, closed=False)
solidify(th, 0.04, -1.0); shade_angle(th, 35); tp.append(th)
for sx in (-1, 1):
    te = cylinder('tiller_end', (sx * 2.22, TY, 0.3), 0.47, 0.06, body_m, rot=(0, math.radians(90), 0), verts=22); tp.append(shade_angle(te, 30))
    fin = box('side_finisher', (sx * 2.28, TY + 0.85, 0.14), (0.05, 0.9, 0.26), dark_m, 0.01); tp.append(rot_apply(fin, (0, 0, -sx * 0.25)))
tp.append(cylinder('drum', (0, TY, 0.26), 0.22, 4.3, dark_m, rot=(0, math.radians(90), 0), verts=14))
tp.append(box('tiller_band', (0, TY - 0.1, 0.62), (4.3, 0.36, 0.05), dark_m, 0.01))
for sx in (-1, 1):
    tp.append(rod('tiller_arm', (sx * 0.6, 2.4, 0.8), (sx * 0.7, TY - 0.35, 0.6), 0.08, dark_m, 10))
    tp.append(rod('tiller_ram', (sx * 0.3, 2.4, 1.1), (sx * 0.35, TY - 0.3, 0.75), 0.05, alu_m, 8))
tp.append(box('tiller_beam', (0, TY - 0.35, 0.6), (1.7, 0.16, 0.16), dark_m, 0.02))
mat = box('finisher', (0, TY + 0.75, 0.04), (4.3, 1.0, 0.03), dark_m, 0); tp.append(rot_apply(mat, (math.radians(-4), 0, 0)))
for k in range(30):
    tp.append(box('comb', (-2.1 + k * 0.145, TY + 1.12, 0.03), (0.05, 0.38, 0.025), steel_m, 0))
tp.append(box('finisher_bar', (0, TY + 0.27, 0.12), (4.35, 0.1, 0.1), alu_m, 0.01))
tiller = join(tp, 'tiller'); pivot_to(tiller, (0, 2.4, 0.8))

export('pistenbully')
if os.environ.get('PREVIEW'):   # Vorschau in Materialfarben (das Modell hat keine Vertexfarben)
    for m in bpy.data.materials:
        if m.node_tree: m.diffuse_color = m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
    sc = bpy.context.scene
    bpy.app.handlers.render_pre.append(lambda *a: setattr(sc.display.shading, 'color_type', 'MATERIAL'))   # preview() stellt VERTEX ein
    preview('pistenbully', cam=(7.5, -9, 4.5), target=(0, 0, 1.2), views=3)
    preview('pistenbully-side', cam=(13, 0.3, 2.2), target=(0, 0.3, 1.3), views=1)
if os.environ.get('STATS'):
    n = 0
    for o in bpy.data.objects:
        if o.type == 'MESH': print('STAT', o.name, len(o.data.polygons)); n += len(o.data.polygons)
    print('STAT total', n)
