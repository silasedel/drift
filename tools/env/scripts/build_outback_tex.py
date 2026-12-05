#!/usr/bin/env python3
# [outback] Mount Koora Circuit textures, from Poly Haven scans (CC0, downloaded Dec 5 2026 to dw_overnight/downloads/outback):
#   public/drift/tex/red_earth_{col,nrm,arm,h}.jpg   <- red_laterite_soil_stones: red laterite soil with ironstone gravel (patches)
#   public/drift/tex/red_dust_{col,nrm,arm,h}.jpg    <- red_sand: fine red bulldust (cover: drifts, wheel-worn ground)
#   public/drift/tex/gold_grass_{col,nrm,arm,h}.jpg  <- aerial_grass_rock: dry grass over stony ground, graded to sun-cured gold
#   public/drift/props/src/gum_bark_{col,nrm,arm}.jpg <- bark_bluegum: Eucalyptus globulus bark, graded to a pale smooth gum
#   public/drift/props/src/gum_leaves.png             painted here: pendulous lanceolate leaf sprays, 2x2 atlas, alpha
#   public/drift/art/sky_outback.jpg                  <- qwantani_late_afternoon_puresky (tonemapped): sun moved to the centre column
# usage: python3 -I build_outback_tex.py <download dir> <project root>
import sys, os, math, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

DL, ROOT = sys.argv[1], sys.argv[2]
TEX = ROOT + '/public/drift/tex'; SRC = ROOT + '/tools/env/out/outback'; ART = ROOT + '/public/drift/art'
os.makedirs(SRC, exist_ok=True)
S = 1024


def load(p, mode='RGB', s=S):
    return np.asarray(Image.open(p).convert(mode).resize((s, s), Image.LANCZOS), dtype=np.float32) / 255.0


def save(a, p, mode='RGB', q=90):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), mode).save(p, quality=q, optimize=True)


def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055)


def blur(a, r):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'L')
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255.0


def recolor(col, target, keep=0.3, contrast=1.0):
    c = lin(col); L = c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    d = (L / max(L.mean(), 1e-4)) ** contrast
    ratio = c / np.maximum(L[..., None], 1e-4); ratio /= ratio.reshape(-1, 3).mean(0)
    return srgb(lin(np.array(target, np.float32)) * d[..., None] * (1 + (ratio - 1) * keep))


def flatten(col, r=48, amt=0.6):
    c = lin(col); low = lin(np.stack([blur(srgb(c[..., i]), r) for i in range(3)], -1)); m = low.reshape(-1, 3).mean(0)
    return srgb(c * (1 - amt + amt * m / np.maximum(low, 1e-4)))


def ground(name, src, target, keep=0.35, contrast=1.0, rough=0.9, flat=0.6):
    col = flatten(load(src + '/diff.jpg'), 48, flat); col = recolor(col, target, keep, contrast)
    nrm = load(src + '/nor.jpg'); arm = load(src + '/arm.jpg'); arm[..., 1] = np.clip(arm[..., 1] * 0.4 + rough * 0.6, 0, 1); arm[..., 2] = 0
    h = load(src + '/disp.jpg', 'L'); h = (h - h.min()) / max(h.max() - h.min(), 1e-4)
    save(col, f'{TEX}/{name}_col.jpg'); save(nrm, f'{TEX}/{name}_nrm.jpg'); save(arm, f'{TEX}/{name}_arm.jpg'); save(h, f'{TEX}/{name}_h.jpg', 'L')
    print(name, 'mean', np.round(col.reshape(-1, 3).mean(0), 3))


T = DL + '/tex'
ground('red_earth', T + '/red_laterite_soil_stones', [0.52, 0.31, 0.21], keep=0.45, contrast=1.05, rough=0.92, flat=0.65)
ground('red_dust', T + '/red_sand', [0.60, 0.40, 0.29], keep=0.35, contrast=0.95, rough=0.95, flat=0.7)
ground('gold_grass', T + '/aerial_grass_rock', [0.66, 0.62, 0.50], keep=0.5, contrast=1.1, rough=0.9, flat=0.55)   # pale straw and khaki

# ---- [outback] weathered sandstone for the escarpment and the rubble, from the project's own Red Rock sets (navajo_cliff,
# scree_red): the Navajo orange taken down to a grey-buff with ochre bands, dark seep streaks running down the face
def weathered(src, name, keep_red, streaks):
    c = load(TEX + '/' + src + '_col.jpg'); L = lin(c) @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    grey = lin(np.array([0.60, 0.57, 0.52])) * (L / L.mean())[..., None]
    band = vnoise(3, 7, 9)[..., None]                                  # ochre bands across the face (v runs up it)
    ochre = lin(np.array([0.66, 0.52, 0.38])) * (L / L.mean())[..., None]
    out = grey * (1 - band * keep_red) + ochre * band * keep_red
    out = out * 0.75 + lin(c) * 0.25 * keep_red
    if streaks:                                                        # dark water streaks: thin vertical runs, broken
        sx = np.random.default_rng(5).random(1024).astype(np.float32); sx = np.asarray(Image.fromarray((sx[None, :] * 255).astype(np.uint8)).resize((1024, 1024), Image.BICUBIC), np.float32) / 255
        st = np.clip((sx - 0.72) * 4, 0, 1) * vnoise(5, 11, 2); out *= (1 - 0.45 * st)[..., None]
    save(srgb(out), f'{TEX}/{name}_col.jpg')
    for k in ('nrm', 'arm'): Image.open(f'{TEX}/{src}_{k}.jpg').save(f'{TEX}/{name}_{k}.jpg', quality=90)
    Image.open(f'{TEX}/{src}_h.jpg').save(f'{TEX}/{name}_h.jpg', quality=90)
    print(name, 'mean', np.round(srgb(out).reshape(-1, 3).mean(0), 3))
# ---- gum bark: the blue gum scan's relief, its colour moved to a pale smooth gum (cream-grey with salmon and grey-green
# patches where the old bark has just shed), the dark rough flakes kept but lighter
b = load(T + '/bark_bluegum/diff.jpg', 'RGB', 1024)
L = (lin(b) @ np.array([0.2126, 0.7152, 0.0722], np.float32)); L = L / L.mean()
rng = np.random.default_rng(3)
def vnoise(cells, seed, rows=None):
    r = np.random.default_rng(seed).random(((rows or cells) + 1, cells + 1)).astype(np.float32); r[-1, :] = r[0, :]; r[:, -1] = r[:, 0]
    return np.asarray(Image.fromarray((r * 255).astype(np.uint8), 'L').resize((1024, 1024), Image.BICUBIC), np.float32) / 255
n1, n2 = vnoise(9, 1, 3), vnoise(14, 2, 4)   # patches drawn out along the trunk (v)
cream, salmon, sage = lin(np.array([0.86, 0.82, 0.74])), lin(np.array([0.82, 0.70, 0.60])), lin(np.array([0.70, 0.72, 0.64]))
base = cream[None, None] * (1 - np.clip((n1 - 0.6) * 2.5, 0, 0.8)[..., None]) + salmon[None, None] * np.clip((n1 - 0.6) * 2.5, 0, 0.8)[..., None]
base = base * (1 - np.clip((n2 - 0.6) * 3, 0, 0.7)[..., None]) + sage[None, None] * np.clip((n2 - 0.6) * 3, 0, 0.7)[..., None]
det = np.clip(L, 0.25, 2.2) ** 0.55
dark = np.clip((0.55 - L) * 1.6, 0, 1)[..., None]                       # the old bark flakes: grey-brown, darker
col = base * det[..., None] * (1 - dark * 0.55) + lin(np.array([0.42, 0.37, 0.32])) * dark * 0.55 * det[..., None]
save(srgb(col), SRC + '/gum_bark_col.jpg')
nb = load(T + '/bark_bluegum/nor.jpg', 'RGB', 1024); nb = (nb - 0.5) * np.array([0.6, 0.6, 1.0]) + 0.5   # smoother than the blue gum's rough plates
save(nb, SRC + '/gum_bark_nrm.jpg')
ab = load(T + '/bark_bluegum/arm.jpg', 'RGB', 1024); ab[..., 1] = np.clip(ab[..., 1] * 0.5 + 0.38, 0, 1); ab[..., 2] = 0
save(ab, SRC + '/gum_bark_arm.jpg')
weathered('navajo_cliff', 'koora_cliff', 0.45, True)
weathered('scree_red', 'koora_scree', 0.6, False)
print('gum bark', np.round(srgb(col).reshape(-1, 3).mean(0), 3))

# ---- gum leaves: 2x2 atlas of hanging sprays (each cell = one card, the twig enters at the top edge)
R = random.Random(11); SS = 2048; C = SS // 2
img = Image.new('RGBA', (SS, SS), (0, 0, 0, 0)); dr = None
PAL = [(92, 100, 84), (100, 106, 90), (106, 112, 98), (88, 96, 88), (112, 114, 94), (96, 104, 100), (118, 118, 96), (84, 92, 80)]   # dusty olive-grey (was greener)
def leaf(cx, cy, ang, ln, wd, colr):
    # sickle-shaped lanceolate leaf: base at (cx, cy), pointing along ang (rad, 0 = down), curved a little
    pts_l, pts_r = [], []; bend = R.uniform(-0.35, 0.35)
    for k in range(13):
        t = k / 12; w = wd * math.sin(math.pi * min(1, t * 1.15)) ** 0.8 * (1 - t * 0.15)
        a = ang + bend * t; x = cx + math.sin(a) * ln * t; y = cy + math.cos(a) * ln * t
        nx, ny = math.cos(a), -math.sin(a)
        pts_l.append((x + nx * w, y + ny * w)); pts_r.append((x - nx * w, y - ny * w))
    poly = pts_l + pts_r[::-1]
    shade = R.uniform(0.82, 1.12); c = tuple(int(min(255, v * shade)) for v in colr)
    dr.polygon(poly, fill=c + (255,))
    mid = [(cx + math.sin(ang + bend * t) * ln * t, cy + math.cos(ang + bend * t) * ln * t) for t in (0.05, 0.5, 0.95)]
    dr.line(mid, fill=tuple(int(min(255, v * 1.18)) for v in c) + (255,), width=2)
for cell in range(4):
    cimg = Image.new('RGBA', (C, C), (0, 0, 0, 0)); dr = ImageDraw.Draw(cimg); ox, oy = 0, 0   # each card drawn on its own: nothing leaks into the next cell
    for tw in range(R.randint(4, 6)):                                   # several twigs per card: a clump, not a single spray
        x0 = ox + C * R.uniform(0.3, 0.7); y0 = oy + C * R.uniform(0.0, 0.15); a0 = R.uniform(-0.35, 0.35)
        L0 = C * R.uniform(0.6, 0.85); pts = []
        for k in range(16):
            t = k / 15; a = a0 + math.sin(t * 2.4 + tw) * 0.25
            pts.append((x0 + math.sin(a) * L0 * t, y0 + math.cos(a) * L0 * t))
        dr.line(pts, fill=(118, 86, 62, 255), width=5)
        for k in range(2, 16):
            for sd in (-1, 1):
                if R.random() < 0.18: continue
                px, py = pts[k]; ang = R.uniform(0.12, 0.55) * sd + R.uniform(-0.15, 0.15)   # pendulous: hanging close to straight down
                ln = R.uniform(0.15, 0.24) * C * (1.1 - 0.3 * k / 15); wd = ln * R.uniform(0.07, 0.1)
                leaf(px, py, ang, ln, wd, R.choice(PAL))
        px, py = pts[-1]; leaf(px, py, R.uniform(-0.2, 0.2), 0.17 * C, 0.016 * C, R.choice(PAL))
    img.paste(cimg, ((cell % 2) * C, (cell // 2) * C))
im = img.resize((1024, 1024), Image.LANCZOS)
a = np.asarray(im, np.float32) / 255
# bleed the colour into the transparent texels (no dark fringe in the mips)
rgb, al = a[..., :3], a[..., 3:]
acc = np.zeros_like(rgb); w = np.zeros_like(al)
for r in (2, 6, 16, 40):
    k = np.stack([blur(rgb[..., i] * al[..., 0], r) for i in range(3)], -1); kw = blur(al[..., 0], r)[..., None]
    fill = k / np.maximum(kw, 1e-4); acc = np.where((w < 0.5) & (kw > 0.01), fill, acc); w = np.maximum(w, (kw > 0.01).astype(np.float32))
out = np.where(al > 0.02, rgb / np.maximum(al, 1e-4) * np.minimum(al * 4, 1) + rgb * 0 , acc)
out = np.where(al > 0.5, rgb / np.maximum(al, 1e-4), out)
Image.fromarray((np.clip(np.concatenate([np.clip(out, 0, 1), al], -1), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(SRC + '/gum_leaves.png', optimize=True)
print('gum leaves coverage', round(float(al.mean()), 3))

# ---- sky: the tonemapped photo, the sun moved to the centre column (sky.js: the photo's centre faces the light), 2048x1024
sky = Image.open(DL + '/sky/qwantani_late_afternoon_puresky.jpg').convert('RGB')
small = np.asarray(sky.resize((1024, 512), Image.LANCZOS), np.float32).mean(2)
j, i = np.unravel_index(np.argmax(blur(small / 255, 3)), small.shape)
print('sky sun at u', round(i / 1024, 4), 'elevation', round(90 - (j + 0.5) / 512 * 180, 2))
s2 = np.asarray(sky.resize((2048, 1024), Image.LANCZOS))
s2 = np.roll(s2, 1024 - int(round(i / 1024 * 2048)), axis=1)
Image.fromarray(s2).save(ART + '/sky_outback.jpg', quality=92, optimize=True)
print('sky written')
