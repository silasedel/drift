# [shade] before / after sheets of dev/shots/shade_<tag>_<map>_<view>.jpg (dev/shade_shots.js)
#   python3 dev/shade_sheet.py <before> <after> map1 map2 ...   -> dev/shots/shade_cmp_<map>.jpg (rows: views, cols: before | after)
#                                                                  and dev/shots/shade_cmp_all.jpg (one view per map, smaller)
import sys, os
from PIL import Image, ImageDraw
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
def load(tag, m, i, w):
    p = os.path.join(D, f'shade_{tag}_{m}_{i}.jpg')
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGB'); return im.resize((w, round(w * im.height / im.width)))
a, b, maps = sys.argv[1], sys.argv[2], sys.argv[3:]
for m in maps:
    w = 800; rows = [(load(a, m, i, w), load(b, m, i, w)) for i in (0, 1, 2)]; rows = [r for r in rows if r[0] and r[1]]
    if not rows: continue
    h = rows[0][0].height
    S = Image.new('RGB', (w * 2 + 8, h * len(rows) + 4 * (len(rows) - 1)), (20, 20, 20))
    for r, (x, y) in enumerate(rows): S.paste(x, (0, r * (h + 4))); S.paste(y, (w + 8, r * (h + 4)))
    dr = ImageDraw.Draw(S); dr.text((8, 8), f'{m}: before', fill=(255, 255, 0)); dr.text((w + 16, 8), 'after', fill=(255, 255, 0))
    S.save(os.path.join(D, f'shade_cmp_{m}.jpg'), quality=88)
w = 480; pairs = []
for m in maps:
    for i in (0, 1, 2):
        x, y = load(a, m, i, w), load(b, m, i, w)
        if x and y: pairs.append((m, i, x, y))
h = 270; S = Image.new('RGB', (w * 2 + 4, (h + 2) * len(pairs)), (20, 20, 20))
for r, (m, i, x, y) in enumerate(pairs):
    S.paste(x.resize((w, h)), (0, r * (h + 2))); S.paste(y.resize((w, h)), (w + 4, r * (h + 2)))
    ImageDraw.Draw(S).text((6, r * (h + 2) + 6), f'{m} {i}: before | after', fill=(255, 255, 0))
S.save(os.path.join(D, 'shade_cmp_all.jpg'), quality=85)
