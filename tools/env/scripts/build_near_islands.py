# [isl5] Volcano Island: the atlas of island cut-outs for the near horizon (island_near.js), from the user's generated images
# (source-models/incoming/islands_gpt). Each piece is cropped to its alpha, its colour bled out under the transparent edge
# (no dark or sky fringe in the mips), and packed into a 2048 x 2048 atlas. Prints the uv rects for island_near.js.
import sys
from PIL import Image, ImageFilter, ImageChops
SRC = 'source-models/incoming/islands_gpt/'
jungle = Image.open(SRC + 'island_jungle.webp').convert('RGBA')
rocky = Image.open(SRC + 'islets_rocky.webp').convert('RGBA')
def crop(im, box=None, fadeL=0, fadeR=0):
    if box: im = im.crop(box)
    a = im.split()[3]
    if fadeL or fadeR:
        px = a.load(); W, H = im.size
        for x in range(W):
            k = 1.0
            if fadeL and x < fadeL: k = x / fadeL
            if fadeR and x > W - fadeR: k = min(k, (W - x) / fadeR)
            if k < 1:
                for y in range(H): px[x, y] = int(px[x, y] * k)
        im.putalpha(a)
    bb = im.split()[3].point(lambda v: 255 if v > 8 else 0).getbbox(); return im.crop(bb)
def bleed(im, n=24):
    rgb = im.convert('RGB'); a = im.split()[3]; m = a.point(lambda v: 255 if v > 200 else 0)
    acc = Image.new('RGB', im.size); acc.paste(rgb, mask=m); cur = m
    for _ in range(n):
        grown = cur.filter(ImageFilter.MaxFilter(3)); ring = ImageChops.subtract(grown, cur)
        blur = acc.filter(ImageFilter.BoxBlur(1)); wb = cur.filter(ImageFilter.BoxBlur(1))
        # average of the filled neighbours: blur(rgb*mask) / blur(mask)
        bp = blur.load(); wp = wb.load(); rp = ring.load(); ap = acc.load(); W, H = im.size
        for y in range(H):
            for x in range(W):
                if rp[x, y] and wp[x, y]:
                    w = wp[x, y] / 255.0; c = bp[x, y]; ap[x, y] = tuple(min(255, int(v / w)) for v in c)
        cur = grown
    out = acc.convert('RGBA'); out.putalpha(a); return out
pieces = [('jungle', crop(jungle)), ('rocky_pair', crop(rocky)), ('rocky_big', crop(rocky, (0, 0, 1175, rocky.size[1]), 0, 70)), ('rocky_small', crop(rocky, (1175, 0, rocky.size[0], rocky.size[1]), 70, 0))]
S = 2048; atlas = Image.new('RGBA', (S, S), (0, 0, 0, 0)); x = y = 0; rowH = 0; rects = []
for name, im in pieces:
    if im.size[0] > S: im = im.resize((S - 4, round(im.size[1] * (S - 4) / im.size[0])), Image.LANCZOS)
    if x + im.size[0] + 4 > S: x = 0; y += rowH + 8; rowH = 0
    im = bleed(im, 12); atlas.paste(im, (x + 2, y + 2)); rects.append((name, (x + 2) / S, (y + 2) / S, im.size[0] / S, im.size[1] / S, im.size[0], im.size[1]))
    x += im.size[0] + 8; rowH = max(rowH, im.size[1])
atlas = atlas.crop((0, 0, S, min(S, y + rowH + 8)))
H = atlas.size[1]; atlas.save(sys.argv[1] if len(sys.argv) > 1 else 'public/drift/art/near_islands.webp', quality=90, method=6)
for n, u, v, w, h, pw, ph in rects: print(f"  {n}: [{u:.5f}, {v * S / H:.5f}, {w:.5f}, {h * S / H:.5f}, {pw}, {ph}],")
print('atlas', atlas.size)
