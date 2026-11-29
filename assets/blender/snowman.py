"""Schneemann: drei verschmolzene Kugeln, Hut, Karotte, Kohle, Schal, Astarme (Gelenkknoten armL/armR)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
M = dict(snow=material('snow', (1, 1, 1)), hat=material('hat', srgb('#1c1c24'), 0.5), band=material('band', srgb('#e5484d')), carrot=material('carrot', srgb('#ff7a1a')),
         coal=material('coal', srgb('#16161c')), scarf=material('scarf', srgb('#e5484d')), bark=material('bark', srgb('#6a4326')), cheek=material('cheek', srgb('#f2a0a0')))
body = join([ellipsoid('a', (0, 0, 0.38), (0.41, 0.41, 0.37)), ellipsoid('b', (0, 0, 0.98), (0.305, 0.305, 0.29)), ellipsoid('c', (0, 0, 1.44), (0.225, 0.225, 0.215))], 'body')
blend_smooth(body, voxel=0.011, smooth_iters=16, target_faces=6000); body.data.materials.append(M['snow'])
paint_world(body, lambda w, n: lerp3((1, 1, 1), srgb('#cfdcf5'), max(0, min(1, (0.35 - w.z) * 1.2 + (0.2 if n.z < -0.2 else 0)))), noise=0.02)
hat = join([cylinder('h', (0, 0, 1.79), 0.155, 0.27, M['hat'], verts=48), cylinder('br', (0, 0, 1.655), 0.265, 0.035, M['hat'], verts=48)], 'hat')
band = torus('band', (0, 0, 1.70), 0.157, 0.022, M['band'])
carrot = cone('carrot', (0, -0.36, 1.42), 0.047, 0.006, 0.34, M['carrot'], rot=(math.radians(96), 0, 0)); carrot.data.materials.clear(); carrot.data.materials.append(M['carrot'])
for p in carrot.data.polygons: p.use_smooth = True
coal_parts = [ellipsoid('e', (s * 0.088, -0.195, 1.505), (0.03, 0.02, 0.033), seg=16, rings=10) for s in (-1, 1)]
coal_parts += [ellipsoid('m', (math.sin(-0.8 + i * 0.4) * 0.1, -0.2, 1.38 + (1 - math.cos(-0.8 + i * 0.4)) * 0.05 + 0.0), (0.015, 0.012, 0.015), seg=10, rings=8) for i in range(5)]
coal_parts += [ellipsoid('bt', (0, -0.296 + i * 0.004, 1.12 - i * 0.15), (0.032, 0.02, 0.032), seg=14, rings=10) for i in range(3)]
coal = join(coal_parts, 'coal'); coal.data.materials.append(M['coal'])
cheeks = join([ellipsoid('c', (s * 0.145, -0.17, 1.4), (0.034, 0.016, 0.026), seg=14, rings=10) for s in (-1, 1)], 'cheek'); cheeks.data.materials.append(M['cheek'])
scarf = join([torus('s1', (0, 0, 1.225), 0.205, 0.066, M['scarf']), ellipsoid('s2', (0.125, -0.17, 1.16), (0.075, 0.06, 0.07), M['scarf']), ellipsoid('s3', (0.13, -0.2, 0.95), (0.052, 0.024, 0.2), M['scarf'])], 'scarf')
for s, nm in ((-1, 'armL'), (1, 'armR')):
    sx = s * 0.29
    main = tube('arm', [(sx, 0, 1.02), (sx + s * 0.02, 0, 1.2), (sx + s * 0.03, 0, 1.45), (sx + s * 0.05, 0, 1.64)], 0.026, M['bark'], taper=True)
    tw1 = tube('t1', [(sx + s * 0.022, 0, 1.3), (sx + s * 0.12, 0, 1.42), (sx + s * 0.2, 0, 1.55)], 0.013, M['bark'])
    tw2 = tube('t2', [(sx + s * 0.03, 0, 1.48), (sx - s * 0.06, 0, 1.58), (sx - s * 0.1, 0, 1.68)], 0.012, M['bark'])
    arm = join([main, tw1, tw2], nm); pivot_to(arm, (sx, 0, 1.02))
export('snowman')
if os.environ.get('PREVIEW'): preview('snowman', cam=(0, -4.0, 1.2), target=(0, 0, 0.9), views=1)
