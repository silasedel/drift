#!/usr/bin/env python3
# [koora-gum] Textures for Mount Koora's ghost gums (bl_ghost_gum.py) from two of the user's sources (source-models/, gitignored):
#   user_downloads/_x_ghost-gum/textures/  the 2015 ghost gum model's maps (PNG copies of its TGAs; read only)
#   atlas_chatgpt/gum_atlas.webp            the user's own 843^2 RGBA atlas: 3 whole river red gums, 4 drooping sprays, a bark strip
# Writes to <out> (public/drift/props/ggumtex/):
#   ggum_bark_col.jpg / ggum_bark_nrm.jpg (1024x2048)  the atlas bark strip made into a tileable trunk wrap (U round, V up):
#                                                       four stretched, shifted and mirrored copies stacked with ragged blends
#   ggum_leaf_col.png (2048x1024 RGBA)                  left half: the model's three branch cards, its bright green graded to the
#                                                       atlas sprays' grey-green; right half: the atlas trees (billboards) and sprays
#   ggum_leaf_nrm.jpg (1024x512)                        the model's branch normals left, a soft height normal right
#   ggum_litter.png (1024 RGBA)                         leaf litter, shed bark ribbons, twigs and gum nuts for the ground under a gum
#   ggum_cells.json                                     the atlas cells (UV rects in the combined leaf texture, aspect, hang point)
#   python3 -P tools/env/scripts/build_ghostgum_tex.py <ghost gum textures dir> <gum_atlas.webp> <out dir>
import sys, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

GG, ATLAS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
rng = np.random.default_rng(23)

def save_rgb(a, path, q=88): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path, quality=q, optimize=True, progressive=True)
def lum(a): return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
def normal_from_height(h, strength, mode='wrap'):
    gx = nd.sobel(h, 1, mode=mode) / 8.0; gy = nd.sobel(h, 0, mode=mode) / 8.0
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return (n * 0.5 + 0.5) * 255
def bleed(rgb, solid):   # every texel outside `solid` takes the colour of the nearest solid texel (no fringe under the alpha cut)
    idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    return rgb[idx[0], idx[1]]
# sRGB <-> Lab (D65) for the colour transfer
def to_lab(c):
    c = c / 255.0; c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]); xyz = c @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def from_lab(l):
    fy = (l[..., 0] + 16) / 116; fx = fy + l[..., 1] / 500; fz = fy - l[..., 2] / 200; f = np.stack([fx, fy, fz], -1)
    xyz = np.where(f ** 3 > 0.008856, f ** 3, (f - 16 / 116) / 7.787) * np.array([0.9505, 1.0, 1.089])
    Mi = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]]); c = np.clip(xyz @ Mi.T, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255

atl = np.array(Image.open(ATLAS).convert('RGBA')).astype(np.float32)
AH, AW = atl.shape[:2]

# ------------------------------------------------------------------ bark: the strip (x 22-819, y 694-827) to a 1024x2048 wrap
strip = atl[694:828, 22:820, :3].copy()                   # 134 x 798: the bark's flakes run vertically, so U is round the trunk
sh, sw = strip.shape[:2]
row = nd.gaussian_filter1d(lum(strip).mean(1), 8); strip *= (row.mean() / row)[:, None, None] ** 0.8   # no light gradient down the strip
col = nd.gaussian_filter1d(lum(strip).mean(0), 40); strip *= (col.mean() / col)[None, :, None] ** 0.5
BH = int(sh * 2.6)                                        # each band stretched 2.6x up the trunk (the plates are long)
def shuffle_cols(a, k):   # the strip cut at random columns into ~6 pieces, re-ordered (some mirrored), cross-faded at the joins:
    cuts = (np.arange(1, 6) * sw / 6 + rng.uniform(-30, 30, 5)).astype(int); segs = np.split(a, cuts, axis=1)   # every band a new
    order = rng.permutation(len(segs)); out = None; F = 24                                                  # arrangement, no grid
    for i in order:
        g = segs[i][:, ::-1] if rng.random() < 0.4 else segs[i]
        if out is None: out = g; continue
        w = np.linspace(0, 1, F)[None, :, None]; out = np.concatenate([out[:, :-F], out[:, -F:] * (1 - w) + g[:, :F] * w, g[:, F:]], 1)
    return np.array(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).resize((sw, a.shape[0]), Image.LANCZOS)).astype(np.float32)
OV = 70; H = BH * 4; acc = np.zeros((H, sw, 3), np.float32); wsum = np.zeros((H, sw), np.float32)
for k, (roll, flip) in enumerate([(0, False), (0.37, True), (0.64, False), (0.18, True)]):
    b = shuffle_cols(np.roll(strip, int(roll * sw), axis=1), k)
    if flip: b = b[:, ::-1]
    b = np.array(Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).resize((sw, BH + 2 * OV), Image.LANCZOS)).astype(np.float32)
    # band k covers rows k*BH-OV .. (k+1)*BH+OV (wrapping), its weight ramping in and out over a ragged, column-varying edge
    # a hard, jagged seam (like the lower edge of a peeling plate) rather than a soft cross-fade: the streaks stay sharp
    e0 = nd.gaussian_filter1d(rng.normal(size=sw), 2.5, mode='wrap'); e0 = e0 / e0.std() * 22 + nd.gaussian_filter1d(rng.normal(size=sw), 30, mode='wrap') * 40
    e1 = nd.gaussian_filter1d(rng.normal(size=sw), 2.5, mode='wrap'); e1 = e1 / e1.std() * 22 + nd.gaussian_filter1d(rng.normal(size=sw), 30, mode='wrap') * 40
    e0 = np.clip(e0, -OV + 8, OV - 8); e1 = np.clip(e1, -OV + 8, OV - 8)
    t = np.arange(BH + 2 * OV, dtype=np.float32)[:, None]
    w = np.clip((t - OV - e0[None, :]) / 6 + 0.5, 0.0, 1.0) * np.clip((BH + OV - t - e1[None, :]) / 6 + 0.5, 0.0, 1.0) + 1e-4
    rows = (np.arange(BH + 2 * OV) + k * BH - OV) % H
    acc[rows] += b * w[..., None]; wsum[rows] += w
tile = acc / wsum[..., None]
# the wrap round the trunk: spread the jump between the last and first column over 60 columns either side
d = nd.gaussian_filter1d(tile[:, 0] - tile[:, -1], 3, axis=0)
for j in range(60):
    w = 0.5 * (1 - j / 60) ** 2; tile[:, j] -= d * w; tile[:, -1 - j] += d * w
img = Image.fromarray(np.clip(tile, 0, 255).astype(np.uint8))
big = Image.new('RGB', (sw * 3, H * 3))
for i in range(3):
    for j in range(3): big.paste(img, (i * sw, j * H))
TW, TH = 1024, 2048
bark = np.array(big.resize((TW * 3, TH * 3), Image.LANCZOS).crop((TW, TH, 2 * TW, 2 * TH)).filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))).astype(np.float32)
save_rgb(bark, OUT + '/ggum_bark_col.jpg', 88)
L = lum(bark) / 255.0; sat = (bark.max(2) - bark.min(2)) / 255.0
wb = lambda a, s: nd.gaussian_filter(a, s, mode='wrap')
hgt = (L - wb(L, 30)) * 0.6 + (L - wb(L, 5)) * 0.4 - sat * 0.15   # pale plates proud, the orange under-bark and cracks low
save_rgb(normal_from_height(wb(hgt, 0.8), 14.0), OUT + '/ggum_bark_nrm.jpg', 90)
# the dead trees and fallen limbs: the same bark weathered silver-grey (the orange under-bark gone dull), 512x1024
grey = lum(bark)[..., None] * np.array([1.0, 0.985, 0.95]); dead = bark * 0.22 + grey * 0.78
dead = (dead - dead.mean()) * 1.12 + dead.mean() * 0.96
save_rgb(np.array(Image.fromarray(np.clip(dead, 0, 255).astype(np.uint8)).resize((512, 1024), Image.LANCZOS)), OUT + '/ggum_dead_col.jpg', 86)
print('bark', bark.shape)

# ------------------------------------------------------------------ leaves, left half: the model's branch cards, graded
bd = np.array(Image.open(GG + '/TH_Ghoast_Gum_Branch_Difuse.png').convert('RGB')).astype(np.float32)
ba = np.array(Image.open(GG + '/TH_Ghoast_Gum_Branch_Alpha.png').convert('L')).astype(np.float32)
bn = np.array(Image.open(GG + '/TH_Ghoast_Gum_Branch_Normal.png').convert('RGB')).astype(np.float32)
assert bd.shape[:2] == (1024, 1024)
sp_mask = atl[381:680, :, 3] > 220; sp = atl[381:680, :, :3][sp_mask]                 # the atlas sprays' solid texels
lab_sp = to_lab(sp); m_t, s_t = lab_sp.mean(0), lab_sp.std(0)
lab = to_lab(bd); solid = ba > 128
green = solid & (bd[..., 1] > bd[..., 0] * 1.02)                                      # leaves (the stems and the wood stay as they are, toned)
m_s, s_s = lab[green].mean(0), lab[green].std(0)
lab_g = (lab - m_s) / s_s * s_t * np.array([0.95, 0.9, 0.9]) + m_t
out = np.where(green[..., None], from_lab(lab_g), bd)
stem = solid & ~green; out[stem] = (out[stem] * 0.55 + lum(out[stem])[..., None] * 0.45 * np.array([1.05, 0.98, 0.9])) * 0.74   # the red stems toward grey-brown, the pale limb in the cards darker (it is lit as a leaf: it read as white blots)
out = bleed(out, solid)
print('leaf grade: src Lab', m_s.round(1), '-> spray Lab', m_t.round(1))
left = np.dstack([out, np.where(ba > 8, ba, 0)])

# ------------------------------------------------------------------ right half: the atlas trees and sprays, cut and re-packed
alpha = atl[..., 3].copy(); alpha[alpha < 40] = 0                       # the faint haze round everything
core = alpha >= 200
argb = bleed(atl[..., :3], core)
al2 = np.clip((alpha - 60) / (200 - 60), 0, 1) * 255                   # a firmer edge for the alpha test
lab_a, na = nd.label(nd.binary_closing(alpha > 140, iterations=4))
# the sprays: rows 372-688 (the bark strip below joins them otherwise), without the tree feet that reach down into those rows
# (pieces touching row 372); where two spray boxes overlap, a texel goes to the nearer box centre (the left pair touch)
sm = np.zeros_like(alpha, bool); sm[372:688] = alpha[372:688] > 40
lab_s, ns = nd.label(sm)
for i, sl in enumerate(nd.find_objects(lab_s)):
    if sl is not None and sl[0].start <= 372 and sl[0].stop < 440: sm[lab_s == i + 1] = False
def cut(box, spray=False):
    x0, y0, x1, y1 = box; m = np.zeros((AH, AW), bool)
    if spray:
        yy, xx = np.mgrid[0:AH, 0:AW]; inb = lambda b: (xx >= b[0]) & (xx < b[2]) & (yy >= b[1]) & (yy < b[3])
        dist = lambda b: np.hypot((xx - (b[0] + b[2]) / 2) / (b[2] - b[0]), (yy - (b[1] + b[3]) / 2) / (b[3] - b[1]))
        m = sm & inb(box)
        for _, o in SPRAYS:
            if o != box: m &= ~(inb(o) & (dist(o) < dist(box)))
    else:
        LSIZE = np.bincount(lab_a.ravel()); sub = lab_a[y0:y1, x0:x1]; ids, cnt = np.unique(sub[sub > 0], return_counts=True)
        for i, c in zip(ids, cnt):   # every piece of this tree (most of it inside the box), not a neighbour's overlap
            if c > 150 and c > 0.6 * LSIZE[i]: m[y0:y1, x0:x1] |= (sub == i)
    m = nd.binary_dilation(m, iterations=5)
    a = (al2 * m)[y0:y1, x0:x1]; c = argb[y0:y1, x0:x1]
    return np.dstack([c, a])
# cells (source px, by eye from the label boxes): trees whole, sprays with their hang point (where the stem meets the branch, top)
TREES = [('tree_a', (6, 4, 316, 414)), ('tree_b', (280, 2, 608, 426)), ('tree_c', (585, 16, 838, 419))]
SPRAYS = [('spray_a', (10, 384, 412, 545)), ('spray_b', (440, 376, 800, 556)), ('spray_c', (10, 520, 400, 684)), ('spray_d', (410, 538, 838, 684))]
R = np.zeros((1024, 1024, 4), np.float32); cells = {}
def place(name, box, x, y, s, kind):
    c = cut(box, kind == 'spray'); h, w = c.shape[:2]; im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8), 'RGBA').resize((int(w * s), int(h * s)), Image.LANCZOS)
    a = np.array(im).astype(np.float32); hh, ww = a.shape[:2]
    if name.startswith('tree'):   # the tree cells: the full source box, but trimmed to the trunk foot (the lowest solid row)
        rows = np.where(a[..., 3].max(1) > 128)[0]; a = a[:rows[-1] + 1]; hh = a.shape[0]
    assert x + ww <= 1024 and y + hh <= 1024, name
    R[y:y + hh, x:x + ww] = a
    cols = np.where(a[..., 3].max(0) > 128)[0]; rows = np.where(a[..., 3].max(1) > 128)[0]
    u0, u1 = 0.5 + (x + cols[0]) / 2048, 0.5 + (x + cols[-1] + 1) / 2048
    v1, v0 = 1 - (y + rows[0]) / 1024, 1 - (y + rows[-1] + 1) / 1024           # glTF-style flip handled in Blender (v up)
    cells[name] = dict(kind=kind, uv=[round(u0, 5), round(v0, 5), round(u1, 5), round(v1, 5)], aspect=round((cols[-1] - cols[0] + 1) / (rows[-1] - rows[0] + 1), 4))
    if kind == 'tree':   # the trunk foot's x (fraction across the cell) at the lowest solid rows
        foot = a[max(0, rows[-1] - 6):rows[-1] + 1, :, 3].sum(0); fx = (np.argmax(nd.gaussian_filter1d(foot, 3)) - cols[0]) / (cols[-1] - cols[0] + 1)
        cells[name]['foot'] = round(float(fx), 4)
x = 0
for name, box in TREES:   # 1.12x: ~350 + 367 + 283 px wide, ~475 tall
    place(name, box, x, 4, 1.12, 'tree'); x += int((box[2] - box[0]) * 1.12) + 4
for k, (name, box) in enumerate(SPRAYS):
    s = 1.18
    place(name, box, (k % 2) * 512 + 4, 520 + (k // 2) * 240, s, 'spray')
rgb = bleed(R[..., :3], R[..., 3] > 128)
right = np.dstack([rgb, R[..., 3]])
leaf = np.concatenate([left, right], 1)
Image.fromarray(np.clip(leaf, 0, 255).astype(np.uint8), 'RGBA').save(OUT + '/ggum_leaf_col.png', optimize=True)
# normals: the model's branch normals (1024 -> 512) left, a soft height normal from the atlas luminance right
rn = normal_from_height(nd.gaussian_filter(lum(rgb) / 255.0, 1.2), 3.0, mode='nearest')
nrm = np.concatenate([np.array(Image.fromarray(bn.astype(np.uint8)).resize((512, 512), Image.LANCZOS)), np.array(Image.fromarray(rn.astype(np.uint8)).resize((512, 512), Image.LANCZOS))], 1)
save_rgb(nrm, OUT + '/ggum_leaf_nrm.jpg', 90)
# the model's branch cards map to u in [-1, -0.29] (the left texture, wrapped): the Blender script moves them into the left half
cells['_branch'] = dict(kind='branch', uv=[0, 0, 0.5, 1])

# ------------------------------------------------------------------ litter: dry leaves, bark ribbons, twigs, gum nuts (1024^2 = ~6 m)
N = 1024; can = Image.new('RGBA', (N, N), (0, 0, 0, 0)); dr = ImageDraw.Draw(can)
barkim = Image.fromarray(np.clip(strip, 0, 255).astype(np.uint8))
def dens(x, y):   # thick near the trunk (centre), thinning out in a ragged patch
    a = math.atan2(y - N / 2, x - N / 2); rag = 0.9 + 0.1 * math.sin(3 * a + 1.1) + 0.07 * math.sin(5 * a + 2.3) + 0.05 * math.sin(9 * a)
    r0 = math.hypot(x - N / 2, y - N / 2) / (N / 2); r = r0 / rag
    if r0 > 0.93: return 0.0
    return max(0.0, 1 - r ** 1.6) * (0.75 + 0.25 * math.sin(x * 0.013 + y * 0.009) * math.cos(y * 0.017))
LEAFC = [(150, 112, 74), (128, 92, 62), (166, 128, 86), (112, 84, 60), (142, 112, 82), (122, 100, 78), (156, 98, 66), (98, 76, 56), (176, 146, 108), (134, 84, 58), (120, 110, 86)]   # dry: tan, red-brown, grey
def gumleaf(cx, cy, L, W, ang, c):   # a sickle-shaped lanceolate eucalypt leaf: a curved midrib, tapering both ends
    pts_l, pts_r = [], []; bend = rng.uniform(-0.35, 0.35)
    for i in range(13):
        t = i / 12; s = (t - 0.5) * L; off = bend * L * (t - 0.5) ** 2 * 1.2; w = W * math.sin(math.pi * t ** 0.8) * 0.5
        ca, sa = math.cos(ang), math.sin(ang)
        px, py = cx + ca * s - sa * off, cy + sa * s + ca * off
        pts_l.append((px - sa * w, py + ca * w)); pts_r.append((px + sa * w, py - ca * w))
    poly = pts_l + pts_r[::-1]; dr.polygon(poly, fill=c + (255,))
    k = 0.78; dr.line([pts_l[1], ((pts_l[6][0] + pts_r[6][0]) / 2, (pts_l[6][1] + pts_r[6][1]) / 2), pts_r[11]], fill=tuple(int(v * k) for v in c) + (255,), width=1)
nleaf = 0
for _ in range(30000):
    x, y = rng.uniform(0, N), rng.uniform(0, N)
    if rng.random() > dens(x, y) * 0.9: continue
    c = LEAFC[rng.integers(len(LEAFC))]; f = rng.uniform(0.82, 1.12); c = tuple(int(min(255, v * f)) for v in c)
    gumleaf(x, y, rng.uniform(16, 30), rng.uniform(3.2, 6.0), rng.uniform(0, math.pi * 2), c); nleaf += 1
def ribbon(cx, cy, L, W, ang):   # a shed bark ribbon: a strip of the atlas bark, curled at the edges (dark rims), lying flat
    sx = int(rng.uniform(0, barkim.width - W - 1)); piece = barkim.crop((sx, 0, sx + int(W), barkim.height)).resize((int(W), int(L)), Image.LANCZOS)
    p = np.array(piece).astype(np.float32); ww = p.shape[1]; prof = np.sin(np.linspace(0, np.pi, ww)) ** 0.5
    p *= (0.6 + 0.45 * prof)[None, :, None] * np.array([0.95, 0.88, 0.8]) * rng.uniform(0.72, 1.0); a = np.full(p.shape[:2], 255, np.float32)
    tip = np.linspace(0, 1, p.shape[0]); taper = np.minimum(1, np.minimum(tip, 1 - tip) * 8)
    a *= (np.abs(np.linspace(-1, 1, ww))[None, :] < taper[:, None] * 0.98 + 0.02)
    im = Image.fromarray(np.dstack([np.clip(p, 0, 255), a]).astype(np.uint8), 'RGBA').rotate(math.degrees(ang), expand=True, resample=Image.BICUBIC)
    can.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))
nrib = 0
for _ in range(110):   # ribbons gather round the trunk (lying round it, roughly tangential) and scatter thinner further out
    r = abs(rng.normal(0, 0.16)) * N / 2 + 50; a0 = rng.uniform(0, math.pi * 2); x, y = N / 2 + math.cos(a0) * r, N / 2 + math.sin(a0) * r
    if not (30 < x < N - 30 and 30 < y < N - 30) or rng.random() > dens(x, y) + 0.15: continue
    tang = a0 + math.pi / 2 + rng.normal(0, 0.6)
    ribbon(x, y, rng.uniform(50, 170), rng.uniform(6, 15), -math.degrees(tang) * math.pi / 180); nrib += 1
for _ in range(70):    # twigs: thin grey-brown sticks with a side shoot
    x, y = rng.uniform(80, N - 80), rng.uniform(80, N - 80)
    if rng.random() > dens(x, y): continue
    a = rng.uniform(0, math.pi * 2); L = rng.uniform(40, 140); c = tuple(int(v) for v in rng.uniform([86, 70, 56], [130, 112, 92]))
    x1, y1 = x + math.cos(a) * L, y + math.sin(a) * L; dr.line([(x, y), (x1, y1)], fill=c + (255,), width=int(rng.uniform(2, 4)))
    b = a + rng.choice([-1, 1]) * rng.uniform(0.4, 0.9); t = rng.uniform(0.3, 0.7); bx, by = x + (x1 - x) * t, y + (y1 - y) * t
    dr.line([(bx, by), (bx + math.cos(b) * L * 0.4, by + math.sin(b) * L * 0.4)], fill=c + (255,), width=2)
for _ in range(500):   # gum nuts and bits of capsule
    x, y = rng.uniform(0, N), rng.uniform(0, N)
    if rng.random() > dens(x, y) * 0.8: continue
    r = rng.uniform(2.0, 3.6); c = tuple(int(v) for v in rng.uniform([60, 46, 34], [98, 78, 58])); dr.ellipse([x - r, y - r, x + r, y + r], fill=c + (255,))
lit = np.array(can).astype(np.float32)
# under it, a granular duff (crumbled leaf, bark and soil), thickest at the trunk: it keeps the disc's coverage when the texture is
# mip-mapped down (scattered leaves alone fall under the alpha test at a few metres and the litter vanishes)
yy, xx = np.mgrid[0:N, 0:N]; ang = np.arctan2(yy - N / 2, xx - N / 2); r0 = np.hypot(xx - N / 2, yy - N / 2) / (N / 2)
rag = 0.9 + 0.1 * np.sin(3 * ang + 1.1) + 0.07 * np.sin(5 * ang + 2.3) + 0.05 * np.sin(9 * ang)
dfield = np.clip(1 - (r0 / rag) ** 1.6, 0, 1) * (r0 < 0.93)
grain = nd.gaussian_filter(rng.normal(size=(N, N)), 1.3); grain /= grain.std()
blot = nd.gaussian_filter(rng.normal(size=(N, N)), 18); blot /= blot.std()
duff = ((grain * 0.5 + blot * 0.35 + (dfield * 2.6 - 1.2)) > 0.0) & (dfield > 0.04)
dc = np.array([96, 66, 46], np.float32) * (0.85 + 0.2 * np.clip(grain * 0.5 + 0.5, 0, 1))[..., None] * (0.9 + 0.1 * np.clip(blot, -1, 1))[..., None]
under = duff & (lit[..., 3] < 128)
lit[under, :3] = dc[under]; lit[under, 3] = 255
# a contact shade: everything a touch darker where it is thick (overlaps), the alpha kept hard for the test
occ = nd.gaussian_filter((lit[..., 3] > 128).astype(np.float32), 6); lit[..., :3] *= (1.0 - 0.22 * occ)[..., None]
lit[..., :3] = bleed(lit[..., :3], lit[..., 3] > 128)
Image.fromarray(np.clip(lit, 0, 255).astype(np.uint8), 'RGBA').save(OUT + '/ggum_litter.png', optimize=True)
print('litter: leaves', nleaf, 'ribbons', nrib)
json.dump(dict(cells=cells, bark_tile_m=[1.6, 3.4]), open(OUT + '/ggum_cells.json', 'w'), indent=1)
print(json.dumps(cells))
