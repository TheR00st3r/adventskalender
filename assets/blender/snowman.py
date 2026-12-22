"""Schneemann: drei verschmolzene Kugeln, Hut, Karotte, Kohle, Schal, Astarme (Gelenkknoten armL/armR)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
M = dict(snow=material('snow', (1, 1, 1)), hat=material('hat', srgb('#1c1c24'), 0.5), band=material('band', srgb('#e5484d')), carrot=material('carrot', srgb('#ff7a1a')),
         coal=material('coal', srgb('#16161c')), scarf=material('scarf', srgb('#e5484d')), bark=material('bark', srgb('#6a4326')), cheek=material('cheek', srgb('#f2a0a0')), leaf=material('leaf', srgb('#2f7d3f')), berry=material('berry', srgb('#d1242b')))
body = join([ellipsoid('a', (0, 0, 0.38), (0.41, 0.4, 0.37)), ellipsoid('b', (0, 0, 0.98), (0.305, 0.3, 0.29)), ellipsoid('c', (0, 0, 1.44), (0.225, 0.222, 0.215)),
             ellipsoid('n1', (0, 0, 0.72), (0.2, 0.2, 0.08)), ellipsoid('n2', (0, 0, 1.22), (0.15, 0.15, 0.07))]
            + [ellipsoid('cl', (math.cos(a) * r * 0.86, math.sin(a) * r * 0.86, z * 0.5), (s * 1.35, s * 1.25, s * 0.6), seg=20, rings=12) for a, r, z, s in ((0.3, 0.33, 0.07, 0.13), (1.5, 0.36, 0.05, 0.11), (2.6, 0.32, 0.07, 0.15), (3.6, 0.36, 0.05, 0.1), (4.5, 0.33, 0.06, 0.14), (5.6, 0.35, 0.05, 0.12))]   # angewehter Schnee am Fuß
            , 'body')
blend_smooth(body, voxel=0.0105, smooth_iters=6, target_faces=5200, fill=0.06); body.data.materials.append(M['snow'])
paint_world(body, lambda w, n: lerp3((1, 1, 1), srgb('#cfdcf5'), max(0, min(1, (0.35 - w.z) * 1.2 + (0.2 if n.z < -0.2 else 0)))), noise=0.02)
# Zylinder als ein Drehkörper: gewölbte Krempe, leicht taillierter Kopf, weiche Kanten
prof = [(0.0, 1.655), (0.2, 1.655), (0.262, 1.668), (0.272, 1.678), (0.264, 1.688), (0.2, 1.68), (0.163, 1.684), (0.153, 1.72), (0.15, 1.8), (0.16, 1.9), (0.166, 1.925), (0.158, 1.938), (0.08, 1.942), (0.0, 1.938)]
hat = loft('hat', [[(math.sin(2 * math.pi * j / 32) * max(r, 1e-4), -math.cos(2 * math.pi * j / 32) * max(r, 1e-4), z + 0.012 * math.cos(4 * math.pi * j / 32) * max(0, (r - 0.2) / 0.07)) for j in range(32)] for r, z in prof], M['hat']); shade_angle(hat, 50); hat['blended'] = True
holly = join([ellipsoid('l1', (0.1, -0.135, 1.73), (0.06, 0.018, 0.026), M['leaf'], seg=12, rings=8, rot=(0, 0.5, 0.35)), ellipsoid('l2', (0.17, -0.1, 1.70), (0.055, 0.018, 0.024), M['leaf'], seg=12, rings=8, rot=(0, -0.3, -0.6)), ellipsoid('l3', (0.12, -0.12, 1.69), (0.05, 0.016, 0.022), M['leaf'], seg=12, rings=8, rot=(0, 0.2, 0.9))], 'holly')
berries = join([ellipsoid('b%d' % i, p, (0.016, 0.016, 0.016), M['berry'], seg=10, rings=8) for i, p in enumerate([(0.125, -0.125, 1.715), (0.145, -0.115, 1.705), (0.135, -0.14, 1.70)])], 'berries')
band = torus('band', (0, 0, 1.705), 0.148, 0.021, M['band'])
carrot = tube('carrot', [(0, -0.18, 1.44), (0, -0.3, 1.435), (0.004, -0.42, 1.415), (0.012, -0.535, 1.385)], 0.046, M['carrot'], res=8)   # leicht krumme Karotte mit Rillen
paint_world(carrot, lambda w, n: (0.78, 0.7, 0.62) if (w.y * 21 + 0.12 * math.sin(math.atan2(w.x, w.z - 1.42) * 2)) % 1 < 0.13 else (1, 1, 1))
for p in carrot.data.polygons: p.use_smooth = True
coal_parts = [ellipsoid('e', (s * 0.088, -0.195, 1.505), (0.03, 0.02, 0.033), seg=16, rings=10) for s in (-1, 1)]
coal_parts += [ellipsoid('m', (math.sin(-0.8 + i * 0.4) * 0.1, -0.2, 1.38 + (1 - math.cos(-0.8 + i * 0.4)) * 0.05 + 0.0), (0.015, 0.012, 0.015), seg=10, rings=8) for i in range(5)]
coal_parts += [ellipsoid('bt', (0, -0.296 + i * 0.004, 1.12 - i * 0.15), (0.042, 0.026, 0.042), seg=14, rings=10) for i in range(3)]
coal_parts += [ellipsoid('ey', (s * 0.088, -0.215, 1.53), (0.009, 0.005, 0.009), seg=8, rings=6) for s in (-1, 1)]
coal = join(coal_parts, 'coal'); coal.data.materials.append(M['coal'])
cheeks = join([ellipsoid('c', (s * 0.145, -0.17, 1.4), (0.034, 0.016, 0.026), seg=14, rings=10) for s in (-1, 1)], 'cheek'); cheeks.data.materials.append(M['cheek'])
# Schal: zwei leicht gekippte Lagen, Knoten, zwei Enden, die auf dem Bauch aufliegen, mit Fransen
ends = []
for x0, x1, L in ((0.1, 0.06, 0.38), (0.15, 0.2, 0.31)):
    pts = []
    for i in range(7):
        t = i / 6; x = x0 + (x1 - x0) * t; z = 1.17 - L * t; q = on_skin(body, x, z, 0.022); pts.append((x, min(q[1], -0.2) if q else -0.25, z))
    secs = []
    for i, p in enumerate(pts):
        w, d = 0.05 + 0.008 * (i / 6), 0.02
        secs.append([(p[0] + math.cos(2 * math.pi * j / 16) * w, p[1] + math.sin(2 * math.pi * j / 16) * d + 0.05 * abs(math.cos(2 * math.pi * j / 16)) * w / 0.05 * 0.25, p[2]) for j in range(16)])
    e = loft('end', secs, M['scarf']); ends.append(e); b = pts[-1]
    ends += [rod('fr', (b[0] + dx, b[1] + 0.004, b[2] + 0.01), (b[0] + dx * 1.15, b[1] - 0.002, b[2] - 0.055), 0.0075, M['scarf'], verts=6) for dx in (-0.042, -0.021, 0, 0.021, 0.042)]
scarf = join([torus('s1', (0, 0, 1.235), 0.198, 0.052, M['scarf'], rot=(math.radians(4), math.radians(3), 0)), torus('s4', (0, -0.004, 1.19), 0.212, 0.046, M['scarf'], rot=(math.radians(-4), math.radians(-3), 0)), ellipsoid('s2', (0.12, -0.215, 1.195), (0.06, 0.05, 0.058), M['scarf'])] + ends, 'scarf')
paint_world(scarf, lambda w, n: (0.6, 0.6, 0.6) if ((w.z * 13 if w.y < -0.18 and w.z < 1.15 else math.atan2(w.y, w.x) * 3.2) % 1) < 0.32 else (1, 1, 1))
for s, nm in ((-1, 'armL'), (1, 'armR')):
    sx = s * 0.29
    main = tube('arm', [(sx, 0, 1.02), (sx + s * 0.02, 0, 1.2), (sx + s * 0.03, 0, 1.45), (sx + s * 0.05, 0, 1.64)], 0.034, M['bark'], taper=True)
    tw1 = tube('t1', [(sx + s * 0.022, 0, 1.3), (sx + s * 0.12, 0, 1.42), (sx + s * 0.2, 0, 1.55)], 0.013, M['bark'])
    tw2 = tube('t2', [(sx + s * 0.03, 0, 1.48), (sx - s * 0.06, 0, 1.58), (sx - s * 0.1, 0, 1.68)], 0.012, M['bark'])
    tip = (sx + s * 0.05, 0, 1.64)
    fingers = [tube('f%d' % i, [tip, (tip[0] + s * dx, 0, tip[2] + 0.05), (tip[0] + s * dx * 1.7, 0, tip[2] + 0.1)], 0.011, M['bark']) for i, dx in enumerate((-0.04, 0.0, 0.045))]
    arm = join([main, tw1, tw2] + fingers, nm); pivot_to(arm, (sx, 0, 1.02))
export('snowman', ao=0.55)
if os.environ.get('PREVIEW'): preview('snowman', cam=(0, -4.0, 1.2), target=(0, 0, 0.9), views=1)
