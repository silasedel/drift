import sys, os
from PIL import Image, ImageDraw
out, cols, cw, ch = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
files = sys.argv[5:]
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cw, rows * ch), (20, 20, 20))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    try: im = Image.open(f).convert('RGB')
    except Exception as e: continue
    im.thumbnail((cw, ch))
    x, y = (i % cols) * cw, (i // cols) * ch
    sheet.paste(im, (x + (cw - im.width) // 2, y + (ch - im.height) // 2))
    d.text((x + 6, y + 4), os.path.basename(f).rsplit('.', 1)[0], fill=(255, 255, 0))
sheet.save(out, quality=88)
