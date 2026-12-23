"""Rentier: Körper/Hals/Beine weich verschmolzen, Kopf mit Geweih als Gelenk-Knoten, vier Bein-Knoten (legFL, legFR, legBL, legBR), Nase separat (Rudolf!)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from bl import *

reset()
neutral = material('fur', (1, 1, 1))
horn_m = material('horn', srgb('#d9c7a0'), 0.7)
nose_m = material('nose', srgb('#2a1c14'), 0.4)
pupil_m = material('pupil', srgb('#0a0a10'), 0.3)
shine_m = material('shine', srgb('#ffffff'), 0.2)
BROWN = srgb('#9a6a40'); DARKB = srgb('#6e4a2c'); CREAM = srgb('#efdcbc'); HOOF = srgb('#2a1c14'); LIGHT = srgb('#b58558')

# ---- Rumpf + Hals (kräftig, gedrungen, niedlich) ----
body = join([
    limb('t', [(0, -0.55, 1.02, 0.17, 0.1, 0.22), (0, -0.38, 0.99, 0.25, 0.18, 0.33), (0, -0.05, 0.97, 0.262, 0.2, 0.3), (0, 0.25, 1.0, 0.25, 0.2, 0.275), (0, 0.5, 1.02, 0.225, 0.16, 0.26), (0, 0.68, 1.04, 0.11, 0.08, 0.15)], n=20),
    limb('n', [(0, -0.4, 1.12, 0.2, 0.2, 0.26), (0, -0.57, 1.31, 0.145, 0.16, 0.18), (0, -0.7, 1.5, 0.122, 0.13, 0.13)], n=10),
    ellipsoid('ma', (0, -0.64, 1.14), (0.105, 0.1, 0.19)),                                                   # Kehlmähne
    limb('tl', [(0, 0.66, 1.16, 0.06), (0, 0.76, 1.17, 0.062, 0.06, 0.05), (0, 0.83, 1.12, 0.025)], n=6),
] + [ellipsoid('sh', (s * 0.165, -0.42, 0.94), (0.118, 0.2, 0.26)) for s in (-1, 1)] + [ellipsoid('ha', (s * 0.155, 0.45, 0.95), (0.12, 0.22, 0.26)) for s in (-1, 1)], 'body')
blend_smooth(body, voxel=0.012, smooth_iters=5, target_faces=6500, fill=0.085); body.data.materials.append(neutral)
def body_col(w, n):
    k = 0.5 + 0.5 * math.sin(w.y * 21 + math.sin(w.x * 17 + w.z * 14) * 2.2)
    c = lerp3(BROWN, DARKB, 0.3 * k + 0.35 * max(0, min(1, (n.z - 0.5) * 2)))   # Rücken dunkler
    wob = 0.012 * math.sin(w.y * 31) + 0.012 * math.sin(w.z * 37 + w.x * 20)
    if w.y < -0.42 and abs(w.x) < 0.02 + 0.2 * max(0, min(1, (1.52 - w.z) * 1.6)) + wob and n.y < 0.25: return CREAM   # Kehle und Brust
    if w.y > 0.52 and math.hypot(w.x, (w.z - 1.08) * 0.85) < 0.155 + wob: return CREAM   # Spiegel
    if w.z < 0.79 + wob and abs(w.x) < 0.2: return lerp3(CREAM, LIGHT, 0.25)
    return c
paint_world(body, body_col, noise=0.05)

# ---- Kopf + Ohren (Gelenk am Halsansatz) ----
EARS = [((s * 0.115, -0.765, 1.725), (s * 0.3, -0.79, 1.83), 0.058) for s in (-1, 1)]
head = join([
    ellipsoid('sk', (0, -0.8, 1.635), (0.152, 0.18, 0.15)), limb('mz', [(0, -0.88, 1.61, 0.122, 0.1, 0.115), (0, -1.01, 1.56, 0.092, 0.08, 0.086), (0, -1.09, 1.545, 0.08, 0.055, 0.072)], n=10),
] + [ellipsoid('ch', (s * 0.07, -0.84, 1.57), (0.075, 0.11, 0.08)) for s in (-1, 1)] + [ear('e', *e, d=0.4) for e in EARS], 'head')
blend_smooth(head, voxel=0.0072, smooth_iters=4, target_faces=4000, fill=0.03); head.data.materials.append(neutral)
def head_col(w, n):
    if n.y < -0.2 and abs(w.x) > 0.15 and any(in_ear(w, *e, k=0.58) for e in EARS): return srgb('#dcae9f')
    if w.y < -0.985 - 0.5 * max(0, w.z - 1.56) or (w.z < 1.5 and w.y < -0.86): return CREAM   # Schnauze und Kinn
    return lerp3(BROWN, DARKB, 0.25 + 0.3 * max(0, n.z))
paint_world(head, head_col, noise=0.04)
eye_at = [on_skin(head, s * 0.105, 1.665, -0.008) for s in (-1, 1)]
smile = mouth(head, [(0, 1.495), (0.03, 1.488), (0.062, 1.505)], 0.0045, pupil_m)
pivot_to(head, (0, -0.7, 1.5))
nose = ellipsoid('nose', (0, -1.142, 1.57), (0.056, 0.046, 0.046), nose_m, seg=24, rings=14)
eyes = join([ellipsoid('ey', q, (0.036, 0.024, 0.042), pupil_m, seg=18, rings=12) for q in eye_at] + smile, 'eyes')
shine = join([ellipsoid('sh', (q[0] + 0.011, q[1] - 0.021, q[2] + 0.016), (0.011, 0.007, 0.013), seg=12, rings=8) for q in eye_at], 'shine'); shine.data.materials.append(shine_m)
tubes = []
for s in (-1, 1):
    beam = [(s * 0.065, -0.79, 1.73), (s * 0.1, -0.76, 1.92), (s * 0.17, -0.73, 2.04), (s * 0.22, -0.76, 2.16), (s * 0.2, -0.84, 2.26)]
    tubes.append(tube('beam', beam, 0.034, horn_m))
    for at, tip in ((1, (s * 0.07, -0.94, 2.0)), (2, (s * 0.17, -0.9, 2.12)), (3, (s * 0.33, -0.76, 2.28)), (2, (s * 0.31, -0.72, 2.08))):
        p0 = beam[at]; mid = tuple((p0[i] + tip[i]) / 2 for i in range(3)); mid = (mid[0], mid[1], mid[2] + 0.02)
        tubes.append(tube('tine', [p0, mid, tip], 0.02, horn_m))
antlers = join(tubes, 'antlers')
paint_world(antlers, lambda w, n: lerp3(srgb('#8a6f4e'), (1, 1, 1), max(0.0, min(1.0, (w.z - 1.78) * 3.2))), noise=0.06)   # unten dunkler Bast, Spitzen hell (mal Hornfarbe)
pivot_to(antlers, (0, -0.7, 1.5))

# ---- Beine (starke Oberschenkel, ragen in den Körper hinein) ----
for nm, (lx, ly) in (('FL', (-0.17, -0.44)), ('FR', (0.17, -0.44)), ('BL', (-0.17, 0.46)), ('BR', (0.17, 0.46))):
    ks = [(lx, ly, 0.94, 0.085, 0.12, 0.12), (lx, ly, 0.7, 0.078, 0.095, 0.1), (lx, ly - 0.012, 0.46, 0.055, 0.062, 0.06), (lx, ly, 0.23, 0.04), (lx, ly - 0.012, 0.1, 0.052, 0.058, 0.05)] if ly < 0 else \
         [(lx, ly, 0.95, 0.11, 0.2, 0.16), (lx, ly - 0.05, 0.72, 0.085, 0.125, 0.11), (lx, ly + 0.075, 0.48, 0.05, 0.062, 0.06), (lx, ly + 0.05, 0.24, 0.04), (lx, ly + 0.02, 0.1, 0.052, 0.058, 0.05)]
    fy = ks[-1][1]
    leg = join([limb('l', ks, n=44, seg=16, rings=10)] + [limb('hoof', [(lx + d * 0.026, fy, 0.085, 0.032, 0.05, 0.03), (lx + d * 0.031, fy - 0.022, 0.026, 0.034, 0.062, 0.026)], n=5, seg=14, rings=10) for d in (-1, 1)], 'leg' + nm)   # Paarhufer: zwei Klauen
    blend_smooth(leg, voxel=0.0078, smooth_iters=2, target_faces=1500, fill=0.012); leg.data.materials.append(neutral)
    def leg_col(w, n):
        if w.z < 0.075: return HOOF
        if w.z < 0.16: return CREAM   # heller Fesselring
        return lerp3(BROWN, DARKB, min(0.7, max(0.0, (0.75 - w.z) * 1.6)))
    paint_world(leg, leg_col, noise=0.04)
    pivot_to(leg, (lx, ly, 1.0 if ly < 0 else 0.9))   # vorn hoch in der Schulter: der Beinansatz bleibt auch beim Ausschreiten darin

export('reindeer', ao=0.6)
if os.environ.get('PREVIEW'):
    preview('reindeer', cam=(0, -3.8, 1.3), target=(0, 0, 1.1), views=1)
