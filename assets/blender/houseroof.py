"""Haus-Dach: geschwungenes Walmdach (Einheitsmaß 1 x 1 x 1, Traufe z=0, First z=1) + weiche Schneehaube.
In three.js wird es pro Haus auf (Breite, Höhe, Tiefe) skaliert; 'roof' wird je Haus umgefärbt, 'snow' bleibt weiß."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
import bl
from bl import *

bl.FACE_SCALE = 1.0          # nicht ausdünnen: das Dach ist groß im Bild, die Schneehaube braucht die Auflösung

reset()
neutral = material('fur', (1, 1, 1))
snow_m = material('snow', (1, 1, 1))
N = 30

def rnorm(u, v, p=5.0):
    return (abs(u) ** p + abs(v) ** p) ** (1 / p)

def roof_z(d):
    d = min(d, 1.0)
    z = (1 - d) + 0.07 * math.sin(math.pi * d) * (1 - d)         # leicht gewölbt
    flare = max(0.0, (d - 0.86) / 0.14)
    return z + 0.07 * flare * flare                                # Traufe schwingt nach oben

ROWS = 9                                                        # Schindelreihen von der Traufe zum First

def shingle_z(d):
    f = (d * ROWS) % 1.0
    return roof_z(d) + (0.032 * (1 - f) ** 1.6 if d < 0.97 else 0.0)   # jede Reihe liegt am unteren Rand höher und fällt zur nächsten ab: gestufte Schindeln

def grid(name, size, mat, n=N):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=n, y_subdivisions=n, size=size)
    o = bpy.context.object; o.name = name; o.data.materials.append(mat)
    return o

# ---- Dach ----
roof = grid('roof', 1.0, neutral, 44)
for v in roof.data.vertices:
    u, w = v.co.x * 2, v.co.y * 2
    d = rnorm(u, w)
    v.co.z = shingle_z(d)
m = roof.modifiers.new('sol', 'SOLIDIFY'); m.thickness = -0.045; m.offset = 1
bpy.context.view_layer.objects.active = roof
bpy.ops.object.modifier_apply(modifier='sol')
for p in roof.data.polygons: p.use_smooth = True
def roof_col(wp, n):
    d = rnorm(wp.x * 2, wp.y * 2)
    row = int(d * ROWS)
    col = int((wp.x + wp.y) * 30)
    h = (math.sin(row * 12.9898 + col * 78.233) * 43758.5453) % 1.0
    k = 0.74 + 0.26 * h
    if (d * ROWS) % 1.0 > 0.82: k *= 0.78                                # Fugen zwischen den Schindelreihen
    return (k, k, k)
paint_world(roof, roof_col)

# ---- Schneehaube ----
snow = grid('snow', 0.84, snow_m, 40)
random.seed(3)
for v in snow.data.vertices:
    u, w = v.co.x * 2, v.co.y * 2
    d = rnorm(u, w)
    a = math.atan2(w, u)
    lim = 0.52 + 0.08 * math.sin(5 * a + 0.6) + 0.03 * math.sin(11 * a) + 0.05 * math.sin(17 * a + 1.3)   # unregelmäßig ausgefranster Rand
    e = max(0.0, min(1.0, (lim - d) / 0.2))
    bump = 0.012 * math.sin(u * 9 + 1.0) * math.cos(w * 8) + 0.01 * math.sin(u * 17 + w * 13)
    lip = 0.05 * math.exp(-((e - 0.16) / 0.1) ** 2)                  # aufgewulsteter Schneerand
    thick = 0.02 + 0.085 * math.sqrt(e) + bump * e + lip
    v.co.z = max(shingle_z(d) + 0.004, roof_z(d) + 0.034) + thick
for p in snow.data.polygons: p.use_smooth = True
m = snow.modifiers.new('sol', 'SOLIDIFY'); m.thickness = -0.05; m.offset = 1   # Unterseite, damit man von unten nicht durch den Schnee sieht
bpy.context.view_layer.objects.active = snow
bpy.ops.object.modifier_apply(modifier='sol')
for p in snow.data.polygons: p.use_smooth = True
paint_world(snow, lambda wp, n: (1, 1, 1))

export('houseroof')
if os.environ.get('PREVIEW'):
    preview('houseroof', cam=(1.4, -1.8, 1.0), target=(0, 0, 0.3), views=1)
