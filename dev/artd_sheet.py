# [artd] Contact sheets: python3 dev/artd_sheet.py <out.jpg> <cols> <tile_w> files...  (labels each tile with its name tail)
import sys
from PIL import Image, ImageDraw
out, cols, tw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
th = round(tw * ims[0].height / ims[0].width)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw, rows * th), (0, 0, 0))
d = ImageDraw.Draw(sheet)
for i, (im, f) in enumerate(zip(ims, files)):
    x, y = (i % cols) * tw, (i // cols) * th
    sheet.paste(im.resize((tw, th), Image.LANCZOS), (x, y))
    lab = f.rsplit('_', 1)[-1].replace('.jpg', '')
    d.rectangle([x, y, x + 8 * len(lab) + 6, y + 14], fill=(0, 0, 0))
    d.text((x + 3, y + 1), lab, fill=(255, 255, 0))
sheet.save(out, quality=86)
print(out, sheet.size)
