# [vine2] Builds public/drift/tex/vine_leaf3_col.png / vine_leaf3_nrm.jpg (2048^2) for Vineyard Hills' vine rows from the
# user's ChatGPT grapevine sheet (source-models/incoming/vine_gpt/vine_grape_atlas.png: 8 cut-out pieces, real alpha).
# Same band layout as vine_leaf2 (vine_geo.js V2), so the row geometry keeps its UVs:
#   canopy  v 0.457..0.995  : the GPT shoots and bunches scattered densely, tileable left-right, bunches in the fruit zone
#   stocks / inter-row ground / post wood: vine_leaf2's own bands, upscaled 2x
# Alpha fringe: the colour is bled outward into transparent pixels (no dark halo when mipmapped); the alpha is tightened.
# Normals: from a height made of the leaf luminance + the alpha edge (Sobel), old normals upscaled for the other bands.
#   python3 -I dev/vine_atlas.py <gpt_sheet.png> <old vine_leaf2_col.png> <old vine_leaf2_nrm.jpg> <out_dir>
import sys, random
import numpy as np
from PIL import Image, ImageFilter

src, old_col, old_nrm, out = sys.argv[1:5]
N = 2048
rng = random.Random(7)
sheet = Image.open(src).convert('RGBA')
A = np.array(sheet)
# pieces: connected components of the (dilated) alpha on a quarter-size grid
small = np.array(sheet.resize((sheet.width // 4, sheet.height // 4)))[..., 3] > 20
lab = np.zeros(small.shape, int); cur = 0
for y in range(small.shape[0]):
    for x in range(small.shape[1]):
        if small[y, x] and not lab[y, x]:
            cur += 1; st = [(y, x)]; lab[y, x] = cur
            while st:
                cy, cx = st.pop()
                for dy in (-2, -1, 0, 1, 2):
                    for dx in (-2, -1, 0, 1, 2):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < small.shape[0] and 0 <= nx < small.shape[1] and small[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = cur; st.append((ny, nx))
pieces = []
for k in range(1, cur + 1):
    ys, xs = np.nonzero(lab == k)
    if len(ys) < 200: continue
    box = (xs.min() * 4, ys.min() * 4, (xs.max() + 1) * 4, (ys.max() + 1) * 4)
    p = sheet.crop(box); a = np.array(p)
    rgb = a[..., :3].astype(float); al = a[..., 3] > 128
    grape = ((rgb[..., 2] > rgb[..., 1] * 1.05) & (rgb[..., 0] < 140) & al).sum() / max(1, al.sum())   # dark blue-purple share
    red = ((rgb[..., 0] > rgb[..., 1] * 1.25) & al).sum() / max(1, al.sum())
    pieces.append({ 'img': p, 'grape': grape, 'red': red })
print('pieces', len(pieces), [(round(p['grape'], 2), round(p['red'], 2), p['img'].size) for p in pieces])

col = Image.open(old_col).convert('RGBA').resize((N, N), Image.BICUBIC)
nrm = Image.open(old_nrm).convert('RGB').resize((N, N), Image.BICUBIC)
y0, y1 = int((1 - 0.995) * N), int((1 - 0.457) * N)          # the canopy band in image rows
band = Image.new('RGBA', (N * 3, y1 - y0), (0, 0, 0, 0))        # drawn 3 wide, the middle third kept: it tiles left-right
H = y1 - y0
leafy = [p for p in pieces if p['grape'] < 0.03]
bunch = [p for p in pieces if p['grape'] >= 0.08]
def put(p, x, y, s, rot, flip, alpha=1.0):
    im = p['img']
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    im = im.resize((max(8, int(im.width * s)), max(8, int(im.height * s))), Image.BICUBIC).rotate(rot, Image.BICUBIC, expand=True)
    if alpha < 1: a = np.array(im); a[..., 3] = (a[..., 3] * alpha).astype(np.uint8); im = Image.fromarray(a)
    y = min(max(y, im.height / 2 + 2), H - im.height / 2 - 2)   # whole pieces only: no shoot cut flat by the band's edge
    for ox in (-N, 0, N):
        band.alpha_composite(im, (int(N + x + ox - im.width / 2), int(y - im.height / 2)))
# back layer: shoots darkened (the shaded inside of the canopy), then the lit outer shoots, then bunches low, then a few front shoots
for layer, n, dark in ((0, 34, 0.55), (1, 46, 1.0)):
    for i in range(n):
        p = rng.choice(leafy)
        if p['red'] > 0.2 and rng.random() < 0.75: p = rng.choice(leafy)     # red / yellow autumn leaves: a few, not a third
        s = rng.uniform(0.62, 0.95); im = p
        if dark < 1:
            a = np.array(p['img']).astype(float); a[..., :3] *= dark; p = { 'img': Image.fromarray(a.astype(np.uint8)) }
        put(p, rng.uniform(0, N), rng.uniform(0.08, 0.7) * H, s, rng.uniform(-35, 35), rng.random() < 0.5)   # the bottom of the canopy stays open: bunches hang there
for i in range(18):   # the fruit zone: just above the cordon (the band's lower third)
    p = rng.choice(bunch)
    if p['red'] > 0.4 and rng.random() < 0.8: p = rng.choice([b for b in bunch if b['red'] <= 0.4])   # the all-red autumn piece: rarely
    put(p, rng.uniform(0, N), rng.uniform(0.66, 0.86) * H, rng.uniform(0.5, 0.72), rng.uniform(-12, 12), rng.random() < 0.5)
for i in range(16):
    p = rng.choice(leafy); put(p, rng.uniform(0, N), rng.uniform(0.1, 0.55) * H, rng.uniform(0.55, 0.8), rng.uniform(-40, 40), rng.random() < 0.5)
cb = band.crop((N, 0, 2 * N, H))
a = np.array(cb).astype(float)
r_, g_, b_ = a[..., 0], a[..., 1], a[..., 2]; redm = np.clip((r_ - g_ * 1.15) / 80, 0, 1) * (r_ > b_ * 1.3)   # red leaves pulled most of the way to olive-bronze: late summer, not autumn
a[..., 0] = r_ * (1 - 0.35 * redm); a[..., 1] = g_ + (r_ - g_) * 0.45 * redm
al = a[..., 3]
al = np.clip((al - 60) * 255 / 160, 0, 255)                  # tighten the soft cut-out edge
# bleed colour into the transparent pixels (a few passes of a masked box blur), so mips carry leaf colour, not black
rgb = a[..., :3].copy(); m = (al > 10).astype(float)
for it in range(24):
    k = Image.fromarray(np.uint8(np.clip(rgb * m[..., None], 0, 255))).filter(ImageFilter.BoxBlur(2))
    mk = Image.fromarray(np.uint8(m * 255)).filter(ImageFilter.BoxBlur(2))
    kb = np.array(k).astype(float); mb = np.array(mk).astype(float)[..., None] / 255
    fill = kb / np.maximum(mb, 1e-3)
    new = (m < 0.5) & (mb[..., 0] > 0.01)
    rgb[new] = fill[new]; m = np.maximum(m, new.astype(float))
canopy = np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8)
C = np.array(col); C[y0:y1] = canopy
Image.fromarray(C).save(out + '/vine_leaf3_col.webp', quality=90, method=6)   # lossy with alpha: ~1/5 of the PNG
# normals for the canopy band: height = luminance (veins and lobes) + alpha (each leaf a little domed)
lum = (canopy[..., 0] * 0.3 + canopy[..., 1] * 0.59 + canopy[..., 2] * 0.11) / 255.0
hgt = np.array(Image.fromarray(np.uint8(lum * 255)).filter(ImageFilter.GaussianBlur(1.2))).astype(float) / 255 * 0.6 + np.array(Image.fromarray(np.uint8(al)).filter(ImageFilter.GaussianBlur(5))).astype(float) / 255
gx = np.zeros_like(hgt); gy = np.zeros_like(hgt)
gx[:, 1:-1] = (hgt[:, 2:] - hgt[:, :-2]) * 0.5; gy[1:-1, :] = (hgt[2:, :] - hgt[:-2, :]) * 0.5
s = 5.0; nx, ny, nz = -gx * s, gy * s, np.ones_like(hgt); l = np.sqrt(nx * nx + ny * ny + nz * nz)
nb = np.dstack([(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (nz / l * 0.5 + 0.5) * 255]).astype(np.uint8)
Nm = np.array(nrm); Nm[y0:y1] = nb
Image.fromarray(Nm).save(out + '/vine_leaf3_nrm.jpg', quality=90)
print('wrote', out)
