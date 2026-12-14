#!/usr/bin/env python3
# [gi] contact sheet of before / after pairs written by gi_shots.mjs:  sheet.py <shotsDir>/<map> [out.jpg]
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
d = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(d, 'sheet.jpg')
meta = json.load(open(os.path.join(d, 'meta.json')))
W = 640; rows = []
for s in meta['shots']:
    a = os.path.join(d, s['name'] + '_off.jpg'); b = os.path.join(d, s['name'] + '_on.jpg')
    if os.path.exists(a) and os.path.exists(b): rows.append((s, Image.open(a), Image.open(b)))
if not rows: sys.exit('no shots')
h = int(W * rows[0][1].height / rows[0][1].width)
sheet = Image.new('RGB', (W * 2 + 30, (h + 26) * len(rows) + 30), (18, 18, 20))
dr = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 15)
except Exception: font = ImageFont.load_default()
dr.text((10, 6), '%s   left: before (no bake)   right: baked GI' % os.path.basename(d.rstrip('/')), fill=(230, 230, 230), font=font)
for k, (s, a, b) in enumerate(rows):
    y = 30 + k * (h + 26)
    dr.text((10, y), '%s   s=%s   probe sky=%s' % (s['name'], s['s'], ('%.2f' % s['v']) if s['v'] is not None else '-'), fill=(200, 200, 200), font=font)
    sheet.paste(a.resize((W, h)), (10, y + 20)); sheet.paste(b.resize((W, h)), (W + 20, y + 20))
sheet.save(out, quality=88); print(out)
