"""Funpark-Elemente: 'rail' (Stahlrohr auf Stützen) und 'box' (gebogene Box: oben flach, dann gleichmäßig abwärts).
Beide beginnen im Ursprung (oberes Ende, Boden = 0) und laufen nach -Y (im Spiel +z = talwärts). Gebaut wird auf ebenem Boden,
public/js/skihang.js legt jeden Punkt dann auf das Gelände. Die Höhenkurven stehen dort noch einmal (PARKEL) und müssen übereinstimmen.
Aufruf: blender --background --python funpark.py"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
STEEL = srgb('#c9d2e2'); ORANGE = srgb('#ff8a2a'); DARK = srgb('#2b3142'); BLUE = srgb('#1596e0'); WHITE = srgb('#eef3fb'); EDGE = srgb('#39435c')
metal = material('metal', (1, 1, 1), 0.35)
slick = material('slick', (1, 1, 1), 0.45)


def flat(o, col):
    paint_faces(o, lambda c, n, i: col)
    o['blended'] = True          # nicht dezimieren
    return o


# ---- Rail: Rohr (Oberkante 0,6 m), am Ende in den Schnee gebogen; Stützen mit Fußplatten ----
RL, RH, RR = 12.0, 0.6, 0.07


def rail_top(a):
    return RH if a < RL - 0.6 else RH - 0.45 * ((a - (RL - 0.6)) / 0.6) ** 2


def ring(a, z, r, n=12):
    return [(math.cos(i / n * 6.283185) * r, -a, z + math.sin(i / n * 6.283185) * r) for i in range(n)]


N = 64
tube = loft('tube', [ring(RL * i / N, rail_top(RL * i / N) - RR, RR) for i in range(N + 1)], metal, closed=True)
paint_faces(tube, lambda c, n, i: ORANGE if (-c.y < 0.45 or -c.y > RL - 0.65) else STEEL)
tube['blended'] = True
shade_angle(tube, 50)
parts = [tube]
for a in (0.25, 2.55, 4.85, 7.15, 9.45, 11.3):
    h = rail_top(a) - 2 * RR + 0.02
    parts.append(flat(rbox('post', (0, -a, (h - 0.3) / 2), (0.09, 0.09, h + 0.3), metal, bev=0.012, seg=1), DARK))
    parts.append(flat(rbox('plate', (0, -a, 0.025), (0.42, 0.22, 0.05), metal, bev=0.012, seg=1), DARK))
join(parts, 'rail')['blended'] = True

# ---- Box: weiße Gleitfläche, blaue Seitenwände, dunkle Stahlkanten ----
BL, BH, BW = 10.0, 0.95, 0.5
K = (BH - 0.35) / (BL - 1.5)     # Gefälle des geraden Teils


def box_top(a):
    return BH - K * a * a / 6 if a < 3 else BH - K * (a - 1.5)


def sec(a):
    h = box_top(a)
    return [(-BW, -a, -0.3), (-BW, -a, h - 0.07), (-BW, -a, h - 0.012), (-BW + 0.05, -a, h), (BW - 0.05, -a, h), (BW, -a, h - 0.012),
            (BW, -a, h - 0.07), (BW, -a, -0.3)]


M = 40
body = loft('box', [sec(BL * i / M) for i in range(M + 1)], slick, closed=True)
NS = 8


def box_col(c, n, i):
    if i >= M * NS:              # Stirnflächen
        return BLUE
    return {1: EDGE, 2: EDGE, 3: WHITE, 4: EDGE, 5: EDGE}.get(i % NS, BLUE)


paint_faces(body, box_col)
body['blended'] = True
shade_angle(body, 30)

export('funpark')
