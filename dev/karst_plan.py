# [karst] draws the plan dumped by dev/karst_plan.mjs: python3 dev/karst_plan.py plan.json out.png  (top-down: x right, +z down)
import json, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); P = d['pts']
xs = [p[0] for p in P]; zs = [p[1] for p in P]
x0, x1, z0, z1 = min(xs) - 80, max(xs) + 80, min(zs) - 80, max(zs) + 80
S = 1400 / max(x1 - x0, z1 - z0)
W, H = int((x1 - x0) * S), int((z1 - z0) * S)
im = Image.new('RGB', (W, H), (24, 24, 24)); dr = ImageDraw.Draw(im)
X = lambda x: (x - x0) * S
Z = lambda z: (z - z0) * S   # top-down: x right, +z down (three.js: facing +z, +x is on the left)
for gx in range(int(x0 // 100) * 100, int(x1), 100): dr.line([(X(gx), 0), (X(gx), H)], fill=(40, 40, 40))
for gz in range(int(z0 // 100) * 100, int(z1), 100): dr.line([(0, Z(gz)), (W, Z(gz))], fill=(40, 40, 40))
for gx in range(int(x0 // 200) * 200, int(x1), 200): dr.text((X(gx) + 2, H - 14), f"x{gx}", fill=(120, 120, 120))
for gz in range(int(z0 // 200) * 200, int(z1), 200): dr.text((2, Z(gz) + 2), f"z{gz}", fill=(120, 120, 120))
COL = {'ledge': (230, 140, 60), 'ladder': (200, 90, 200), 'arch': (240, 220, 120), 'gate': (120, 240, 120), 'needle': (240, 80, 80), 'spiral': (80, 200, 255), 'viaduct': (255, 255, 255), 'wrap': (60, 255, 200), 'sky': (255, 160, 200)}
ymin, ymax = min(p[2] for p in P), max(p[2] for p in P)
def tag_at(s):
    for t, a, b in d['tags']:
        if a <= s <= b: return t
    return None
for k in range(len(P) - 1):
    a, b = P[k], P[k + 1]; t = tag_at(a[3]); f = (a[2] - ymin) / max(1, ymax - ymin)
    c = COL.get(t, (int(90 + 140 * f), int(90 + 140 * f), int(90 + 140 * f)))
    if a[3] < d['s0'] or a[3] > d['s1']: c = (70, 70, 70)
    dr.line([(X(a[0]), Z(a[1])), (X(b[0]), Z(b[1]))], fill=c, width=5 if t else 3)
for k in range(0, len(P), 50):   # every 200 m: s and height
    p = P[k]; dr.ellipse([X(p[0]) - 3, Z(p[1]) - 3, X(p[0]) + 3, Z(p[1]) + 3], fill=(255, 255, 0))
    dr.text((X(p[0]) + 5, Z(p[1]) - 5), f"{int(p[3] - d['s0'])}/{int(p[2])}", fill=(255, 255, 0))
dr.text((8, 8), f"{int(d['s1'] - d['s0'])} m  grid 100 m  y {int(ymin)}..{int(ymax)}  x right, +z down", fill=(255, 255, 255))
im.save(sys.argv[2])
