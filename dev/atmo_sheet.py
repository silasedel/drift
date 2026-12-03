# [atmo] contact sheet / side-by-side comparisons of dev/shots/atmo_<tag>_<map>_<i>.jpg
#   python3 dev/atmo_sheet.py sheet before out.jpg map1 map2 ...   -> grid of both points per map
#   python3 dev/atmo_sheet.py compare before after map              -> dev/shots/atmo_<map>.jpg (rows: points, cols: before | after)
import sys, os
from PIL import Image, ImageDraw
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
def load(tag, m, i, w):
    p = os.path.join(D, f'atmo_{tag}_{m}_{i}.jpg')
    if not os.path.exists(p): return None
    im = Image.open(p).convert('RGB'); return im.resize((w, round(w * im.height / im.width)))
cmd = sys.argv[1]
if cmd == 'sheet':
    tag, out, maps = sys.argv[2], sys.argv[3], sys.argv[4:]
    w = 480; tiles = [[load(tag, m, i, w) for i in (0, 1)] for m in maps]; h = 360
    S = Image.new('RGB', (w * 2, h * len(maps)))
    for r, row in enumerate(tiles):
        for c, t in enumerate(row):
            if t: S.paste(t, (c * w, r * h))
        ImageDraw.Draw(S).text((6, r * h + 6), maps[r], fill=(255, 255, 0))
    S.save(out, quality=85)
else:
    # rows: points 0, 1, 2; left the pass's "before", right "after" (a point the before set lacks stays dark on the left)
    a, b, m = sys.argv[2], sys.argv[3], sys.argv[4]
    w = 800; rows = [(load(a, m, i, w), load(b, m, i, w)) for i in (0, 1, 2)]; rows = [r for r in rows if r[1]]
    h = rows[0][1].height
    S = Image.new('RGB', (w * 2 + 8, h * len(rows) + 4 * (len(rows) - 1)), (20, 20, 20))
    for r, (x, y) in enumerate(rows):
        if x: S.paste(x, (0, r * (h + 4)))
        S.paste(y, (w + 8, r * (h + 4)))
    dr = ImageDraw.Draw(S); dr.text((8, 8), f'{m}: before', fill=(255, 255, 0)); dr.text((w + 16, 8), 'after', fill=(255, 255, 0))
    S.save(os.path.join(D, f'atmo_{m}.jpg'), quality=88)
