"""Schneemobil: keilförmige rote Haube mit Kanten, schwarze Seitenteile, langer schmaler Sitz über dem Raupentunnel, Trittbretter,
zwei Skier an A-Armen, Lenker (eigenes Objekt 'bar', Ursprung in der Lenksäule = lenkbar), Scheinwerfer ('shine' = unbeleuchtet hell),
Windschild ('glass'). Schaut nach -Y, Sitz ca. 0,72 m hoch. Aufruf: blender --background --python snowmobile.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('paint', (1, 1, 1), 0.6)
RED = srgb('#c4262e'); DRED = srgb('#8e1a22'); WHITE = srgb('#f2f2f0'); BLACK = srgb('#1d1f26'); GREY = srgb('#5d6470'); TRACK = srgb('#2a2c33')

# ---- Haube: Querschnitte von der Nasenspitze bis zur Konsole hinter dem Windschild (Loft), Subdivision mit scharfen Kanten an
# Schulter, Seitenkante und Bodenwanne -> Keil mit klaren Flächen statt Kugel. Querschnitt (rechte Hälfte, 7 Punkte):
# Boden Mitte, Bodenkante, Seite unten, Seitenkante (Sicke), Schulter, Dachfläche, First.
def hood_par(y):
    t = (y + 1.55) / 1.45                                    # 0 Nase .. 1 Konsolen-Ende (y = -0.1)
    k = lambda pts: spline(pts, t)
    return dict(zb=k([(0, 0.4), (0.2, 0.3), (0.5, 0.21), (1, 0.2)]),                  # Bodenwanne, vorn hochgezogen wie ein Ski
                wb=k([(0, 0.04), (0.15, 0.14), (0.45, 0.26), (0.8, 0.34), (1, 0.36)]),
                ws=k([(0, 0.05), (0.15, 0.19), (0.45, 0.34), (0.75, 0.41), (1, 0.41)]),
                zc=k([(0, 0.44), (0.3, 0.47), (0.7, 0.56), (1, 0.6)]),                  # Seitenkante (Sicke)
                wt=k([(0, 0.035), (0.15, 0.15), (0.5, 0.29), (0.75, 0.32), (1, 0.24)]),
                zs=k([(0, 0.45), (0.3, 0.55), (0.65, 0.75), (0.78, 0.81), (0.9, 0.79), (1, 0.7)]),     # Schulter: steigt keilförmig an
                zr=k([(0, 0.47), (0.3, 0.63), (0.65, 0.88), (0.78, 0.95), (0.9, 0.9), (1, 0.78)]))      # First
def hood_sec(y):
    h = hood_par(y); zb, wb, ws, zc, wt, zs, zr = (h[k] for k in ('zb', 'wb', 'ws', 'zc', 'wt', 'zs', 'zr'))
    half = [(wb, zb), (ws, zb + 0.05), (ws + 0.035, zc), (wt, zs), (wt * 0.5, zr - 0.025)]
    return [(0, y, zb)] + [(x, y, z) for x, z in half] + [(0, y, zr)] + [(-x, y, z) for x, z in reversed(half)]
ys = [-1.55 + 1.45 * (i / 15) ** 0.8 for i in range(16)]
hood = loft('hood', [hood_sec(y) for y in ys], neutral, closed=True, crease_pts={1: 0.8, 11: 0.8, 3: 1.0, 9: 1.0, 4: 1.0, 8: 1.0, 6: 0.5}, crease_secs=(15,))
HB = {3, 4, 5, 6, 7, 8}                                              # Bänder über der Sicke: rot (Rest schwarz, Bodenwanne dunkler)
paint_faces(hood, lambda c, n, i: (lerp3(RED, DRED, 0.1 if n.z > 0.5 else 0.3) if i < 15 * 12 and i % 12 in HB else
                                   lerp3(BLACK, GREY, 0.05 if (i % 12 in (0, 11) and i < 15 * 12) else 0.2)))
subsurf(hood, 2); shade_angle(hood, 26)

# Sitz: langer schmaler Sattel, vorn etwas höher, läuft hinten flach über der Raupe aus
def seat_sec(y):
    t = (y + 0.25) / 1.27
    zt = spline([(0, 0.76), (0.15, 0.74), (0.6, 0.72), (0.9, 0.7), (1, 0.64)], t); w = spline([(0, 0.17), (0.12, 0.22), (0.8, 0.21), (1, 0.17)], t)
    return [(0, y, 0.46), (w * 0.85, y, 0.46), (w + 0.01, y, zt - 0.06), (w * 0.8, y, zt), (0, y, zt + 0.005), (-w * 0.8, y, zt), (-w - 0.01, y, zt - 0.06), (-w * 0.85, y, 0.46)]
seat = loft('seat', [seat_sec(-0.25 + 1.27 * i / 10) for i in range(11)], neutral, closed=True, crease_pts=(1, 7), crease=0.6)
paint_faces(seat, lambda c, n, i: BLACK)
subsurf(seat, 2); shade_angle(seat, 60)

# Tunnel über der Raupe (umgedrehtes U aus Blech) mit Trittbrettern als flache Flächen seitlich
def tun_sec(y):
    return [(0.47, y, 0.27), (0.31, y, 0.27), (0.31, y, 0.44), (0.27, y, 0.48), (-0.27, y, 0.48), (-0.31, y, 0.44), (-0.31, y, 0.27), (-0.47, y, 0.27)]
tunnel = loft('tunnel', [tun_sec(y) for y in (-0.32, 1.4)], neutral, closed=False)
for s in (-1, 1):   # Trittbrett vorn mit hochgezogener Kante zur Haube
    tunnel = join([tunnel, loft('toe', [[(s * x, -0.32, 0.27) for x in (0.31, 0.47)], [(s * x, -0.42, 0.4) for x in (0.31, 0.44)]], closed=False)], 'tunnel')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.001); bpy.ops.object.mode_set(mode='OBJECT')
solidify(tunnel, 0.025, 1.0); bevel(tunnel, 0.008, 1, 40); shade_angle(tunnel, 40)
paint_faces(tunnel, lambda c, n, i: lerp3(BLACK, GREY, 0.45))

body = join([hood, seat, tunnel], 'body')
body['blended'] = True

# Raupe als Band: flache Unterseite, gerundete Enden (Walzen), Laufräder knapp seitlich sichtbar, flache Querrippen unten
track_m = material('track', TRACK, 0.9); wh_m = material('wheel', GREY, 0.6)
def box(name, loc, size, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.name = name; o.data.materials.append(mat); return o
bx = [box('band', (0, 0.45, 0.2), (0.52, 1.52, 0.32), track_m)]
for y in (-0.31, 1.21):
    bx.append(cylinder('roll', (0, y, 0.2), 0.16, 0.52, track_m, rot=(0, math.radians(90), 0), verts=20))
for i in range(8):
    bx.append(box('rib', (0, -0.2 + i * 0.2, 0.035), (0.5, 0.04, 0.02), track_m))
for o in bx:
    for p in o.data.polygons: p.use_smooth = False
join(bx, 'track')
whs = []
for y in (-0.2, 0.15, 0.5, 0.85, 1.15):
    for sx in (-1, 1):
        whs.append(cylinder('wheel', (sx * 0.27, y, 0.17), 0.09, 0.04, wh_m, rot=(0, math.radians(90), 0), verts=16))
for o in whs:
    for p in o.data.polygons: p.use_smooth = False
join(whs, 'wheels')

# Haltegriff hinten, Spiegel, Rücklicht
rear = material('rear', GREY, 0.5)
join([tube('grab', [(-0.25, 1.0, 0.5), (-0.27, 1.38, 0.62), (0.27, 1.38, 0.62), (0.25, 1.0, 0.5)], 0.02, rear, taper=False, res=6)], 'grab')
mir = []
for sx in (-1, 1):
    mir.append(cylinder('mstalk', (sx * 0.26, -0.45, 0.98), 0.012, 0.12, rear, rot=(0, math.radians(sx * 20), 0), verts=6))
    mir.append(ellipsoid('mirror', (sx * 0.3, -0.45, 1.05), (0.045, 0.02, 0.035), rear, seg=12, rings=8, rot=(math.radians(-20), 0, 0)))
join(mir, 'mirrors')
rbox('taillight', (0, 1.41, 0.46), (0.3, 0.03, 0.05), material('shine', srgb('#ff3030'), 0.2), 0.01, 1)

# Skier (flache Bretter mit hochgebogener Spitze) an Spindel, A-Armen und Federbein
ski_m = material('ski', BLACK, 0.5); strut_m = material('strut', GREY, 0.5)
skis = []
for s in (-1, 1):
    x = s * 0.52
    path = resample([(0, -0.5, 0.06), (0, -0.9, 0.04), (0, -1.3, 0.04), (0, -1.48, 0.08), (0, -1.6, 0.17), (0, -1.64, 0.26)], 18)
    sk = loft('ski', [[(x + dx, p[1], p[2] + dz) for dx, dz in ((-0.065, 0), (0.065, 0), (0.065, 0.025), (-0.065, 0.025))] for p in path], ski_m, closed=True)
    skis.append(shade_angle(sk, 40))
    skis.append(rbox('keel', (x, -0.95, 0.105), (0.04, 0.32, 0.07), ski_m, 0.01, 1))                          # Sattel auf dem Ski
    skis.append(cylinder('spindle', (x, -0.95, 0.2), 0.026, 0.22, strut_m, verts=10))
    for yo in (-0.12, 0.12):                                                                                      # A-Arme oben und unten
        skis.append(rod('arm', (x, -0.95, 0.27), (s * 0.24, -0.95 + yo * 1.6, 0.32), 0.016, strut_m))
        skis.append(rod('arm', (x, -0.95, 0.15), (s * 0.2, -0.95 + yo * 1.6, 0.22), 0.016, strut_m))
    skis.append(rod('shock', (x - s * 0.03, -0.95, 0.24), (s * 0.24, -0.92, 0.5), 0.028, strut_m, 10))   # Federbein
join(skis, 'skis')

# Windschild: gebogene, nach hinten geneigte Scheibe, oben schmaler
glass = material('glass', srgb('#a9d2ea'), 0.1)
wsec = []
for i in range(9):
    v = i / 8; w = 0.3 - 0.08 * v; z = 0.8 + 0.28 * v; y0 = -0.52 + 0.22 * v
    wsec.append([(w * math.sin(a), y0 + 0.08 * (1 - math.cos(a)) - 0.0, z - 0.03 * (1 - math.cos(a))) for a in (math.radians(-90 + 180 * k / 12) for k in range(13))])
ws = loft('windshield', wsec, glass, closed=False); solidify(ws, 0.012, 0.0); shade_angle(ws, 70)

# Lenker: eigenes Objekt mit Ursprung in der Lenksäule (dreht beim Lenken)
bar_m = material('bar', BLACK, 0.5); grip_m = material('grip', srgb('#3a3d46'), 0.8)
bp = [cylinder('stem', (0, -0.2, 0.86), 0.03, 0.22, bar_m, verts=10),
      tube('handle', [(-0.4, -0.12, 0.99), (-0.2, -0.17, 0.97), (0.2, -0.17, 0.97), (0.4, -0.12, 0.99)], 0.022, bar_m, taper=False)]
for s in (-1, 1):
    bp.append(cylinder('grip', (s * 0.43, -0.11, 0.995), 0.032, 0.12, grip_m, rot=(0, math.radians(90), math.radians(s * 12)), verts=10))
bar = join(bp, 'bar'); pivot_to(bar, (0, -0.2, 0.76))

# Scheinwerfer: Gehäuse sitzt auf der Nase und läuft nach hinten in die Haube aus, vorn Chromring um eine flache, nur nach vorn zeigende Linse
def oval(y, w, h, zc, n=20):                                        # abgerundetes Rechteck (Superellipse) quer zur Fahrtrichtung
    se = lambda c: math.copysign(abs(c) ** 0.6, c)
    return [(w * se(math.cos(2 * math.pi * k / n)), y, zc + h * se(math.sin(2 * math.pi * k / n))) for k in range(n)]
lamp_m = material('lamp', BLACK, 0.4)
hous = loft('lamphouse', [oval(*s) for s in ((-1.06, 0.035, 0.012, 0.615), (-1.16, 0.095, 0.042, 0.625), (-1.28, 0.128, 0.064, 0.608), (-1.375, 0.13, 0.066, 0.603))], lamp_m, closed=True)
shade_angle(hous, 40)
ring = oval(-1.38, 0.117, 0.056, 0.603)
tube('bezel', ring + ring[:2], 0.012, material('chrome', srgb('#c9d2e0'), 0.3), taper=False, res=3)
light_m = material('shine', srgb('#fff4cc'), 0.2)
loft('light', [oval(-1.376, 0.108, 0.05, 0.603), oval(-1.384, 0.108, 0.05, 0.603)], light_m, closed=True)

export('snowmobile')
if os.environ.get('PREVIEW'):
    preview('snowmobile', cam=(2.6, -3.0, 1.6), target=(0, -0.2, 0.45), views=3)
    if os.environ.get('SIDE'):
        preview('snowmobile-side', cam=(5, -0.2, 0.7), target=(0, -0.2, 0.5), views=1); preview('snowmobile-front', cam=(1.2, -4, 0.5), target=(0, -0.6, 0.35), views=1)
if os.environ.get('STATS'):
    for o in bpy.data.objects:
        if o.type == 'MESH': print('STAT', o.name, len(o.data.polygons))
