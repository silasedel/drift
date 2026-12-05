#!/usr/bin/env python3
# [gum] Textures for the eucalypts (bl_gum_trees2.py) from the owner's two ChatGPT-generated source images
# (source-models/incoming/gum_gpt/, gitignored):
#   gum_bark.png (1254^2 RGB, smooth pale gum bark)  -> gum_bark_col.jpg / gum_bark_nrm.jpg (2048) + gum_bark_orm.jpg (1024: R AO, G rough)
#   (procedural)                                     -> gum_sock_col.jpg / _nrm / _orm (1024): the dark fissured "sock" at the foot of some trunks
#   gum_leaf_atlas.png (1125^2 RGBA, 8 sprigs)      -> gum_leaf_col.png (2048 RGBA, sprigs re-packed, colour bled under the alpha,
#                                                       per-sprig hue shift) + gum_leaf_nrm.jpg (1024) + gum_leaf_cells.json (cell UVs, attach points)
#   python3 tools/env/scripts/build_gum_tex.py <src dir> <out dir>
import sys, json, math
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(11)

def save_rgb(a, path, q=88):
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(path, quality=q, optimize=True, progressive=True)

def lum(a): return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722

def wrap_blur(a, s): return nd.gaussian_filter(a, s, mode='wrap')

def normal_from_height(h, strength, wrap=True):
    m = 'wrap' if wrap else 'nearest'
    gx = nd.sobel(h, 1, mode=m) / 8.0; gy = nd.sobel(h, 0, mode=m) / 8.0
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(h)])     # OpenGL (+Y up) convention, as glTF wants
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return (n * 0.5 + 0.5) * 255

# ------------------------------------------------------------------ bark: fix the faint wrap seams, upscale, derive maps
b = np.array(Image.open(SRC + '/gum_bark.png').convert('RGB')).astype(np.float32)
H, W, _ = b.shape
def seam_fix(a, axis, k=40):
    # the jump across the wrap (low-passed along the seam) is spread over k texels either side, so colour steps vanish
    if axis == 1:
        d = nd.gaussian_filter1d(a[:, 0] - a[:, -1], 4, axis=0)
        for j in range(k):
            w = 0.5 * (1 - j / k) ** 2
            a[:, j] -= d * w; a[:, -1 - j] += d * w
    else:
        d = nd.gaussian_filter1d(a[0] - a[-1], 4, axis=0)
        for j in range(k):
            w = 0.5 * (1 - j / k) ** 2
            a[j] -= d * w; a[-1 - j] += d * w
    return a
seam = lambda a: (np.abs(a[:, 0] - a[:, -1]).mean(), np.abs(a[0] - a[-1]).mean(), np.abs(a[:, 1:] - a[:, :-1]).mean())
print('bark seam before (x, y, interior)', [round(v, 2) for v in seam(b)])
b = seam_fix(seam_fix(b, 1), 0)
print('bark seam after  (x, y, interior)', [round(v, 2) for v in seam(b)])
# a touch of large-scale flattening (no lighting gradient to repeat), then 2048 with Lanczos and a light unsharp
L0 = lum(b); low = wrap_blur(L0, 180); b *= (low.mean() / np.maximum(low, 1))[..., None] ** 0.6
S = 2048
img = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8))
# tile 3x3 before resizing so the filter wraps, then cut the centre
big = Image.new('RGB', (W * 3, H * 3))
for i in range(3):
    for j in range(3): big.paste(img, (i * W, j * H))
big = big.resize((S * 3, S * 3), Image.LANCZOS).crop((S, S, 2 * S, 2 * S)).filter(ImageFilter.UnsharpMask(radius=1.4, percent=45, threshold=2))
col = np.array(big).astype(np.float32)
save_rgb(col, OUT + '/gum_bark_col.jpg', 87)
L = lum(col) / 255.0
# height: the peeled cream plates stand proud of the grey under-bark, cracks / knots / scribble tracks are dark and low
sat = (col.max(2) - col.min(2)) / 255.0
h = (L - wrap_blur(L, 40)) * 0.55 + (L - wrap_blur(L, 6)) * 0.45 + sat * 0.25
h = wrap_blur(h, 0.8)
save_rgb(normal_from_height(h, 16.0), OUT + '/gum_bark_nrm.jpg', 90)
cav = np.clip((wrap_blur(h, 10) - h) * 6.0, 0, 1)
ao = np.clip(1.0 - cav * 0.8, 0.35, 1.0)
rough = np.clip(0.86 - (L - L.mean()) * 0.35 - sat * 0.2 + cav * 0.1, 0.55, 0.95)
orm = np.dstack([ao * 255, rough * 255, np.zeros_like(ao)])
save_rgb(np.array(Image.fromarray(orm.astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)), OUT + '/gum_bark_orm.jpg', 88)

# ------------------------------------------------------------------ sock: dark rough fissured box-type bark (procedural, tileable)
N = 1024
def pnoise(n, fx, fy, seed, octaves=5):
    # periodic band-limited noise via FFT; fx / fy are base frequencies (cycles per tile) per axis: anisotropic fibres
    r = np.random.default_rng(seed); out = np.zeros((n, n))
    ky = np.fft.fftfreq(n) * n; kx = np.fft.fftfreq(n) * n; KX, KY = np.meshgrid(kx, ky)
    for o in range(octaves):
        f = 2 ** o
        env = np.exp(-((KX / (fx * f)) ** 2 + (KY / (fy * f)) ** 2)) - np.exp(-((KX / (fx * f * 0.5)) ** 2 + (KY / (fy * f * 0.5)) ** 2))
        ph = r.normal(size=(n, n)) + 1j * r.normal(size=(n, n))
        layer = np.real(np.fft.ifft2(env * ph)); layer /= layer.std() + 1e-9
        out += layer / (1.6 ** o)
    return out / out.std()
fis = pnoise(N, 9, 1.4, 3, 4)                 # long vertical plates, the fissures along its zero crossings
fis2 = pnoise(N, 16, 2.5, 4, 3)               # a finer second net of fissures, interlacing
fib = pnoise(N, 60, 6, 5, 3)                   # fibre grain
blot = pnoise(N, 3, 3, 9, 3)
crack = np.maximum(np.clip(1 - np.abs(fis) / 0.16, 0, 1), np.clip(1 - np.abs(fis2) / 0.08, 0, 1) * 0.8) ** 1.3
hs = np.clip(np.abs(fis), 0, 1.2) ** 0.45 * 0.7 + fib * 0.05 + blot * 0.05 - crack * 0.45
c_plate = np.array([104, 92, 80], np.float32); c_dark = np.array([46, 40, 35], np.float32); c_warm = np.array([108, 95, 82], np.float32)
t = np.clip(blot * 0.35 + 0.5, 0, 1)[..., None]
sc = c_plate * (1 - t) + c_warm * t
sc = sc * (0.78 + 0.3 * np.clip(hs, 0, 1))[..., None] + fib[..., None] * 7
sc = sc * (1 - crack[..., None]) + c_dark * crack[..., None]
save_rgb(sc, OUT + '/gum_sock_col.jpg', 87)
save_rgb(normal_from_height(nd.gaussian_filter(hs, 1.0, mode='wrap'), 10.0), OUT + '/gum_sock_nrm.jpg', 90)
orm = np.dstack([np.clip(1 - crack * 0.7, 0.3, 1) * 255, np.clip(0.9 + crack * 0.08, 0, 1) * 255, np.zeros((N, N))])
save_rgb(orm, OUT + '/gum_sock_orm.jpg', 88)

# ------------------------------------------------------------------ leaves: cut the 8 sprigs, clean the fringe, re-pack, hue-shift
a = np.array(Image.open(SRC + '/gum_leaf_atlas.png').convert('RGBA')).astype(np.float32)
alpha = a[..., 3].copy()
alpha[alpha < 24] = 0                                                   # the near-invisible haze round every sprig
lab, n = nd.label(nd.binary_dilation(alpha > 32, iterations=6))
sizes = nd.sum(alpha > 32, lab, range(1, n + 1))
ATTACH = [(20, 160), (515, 65), (543, 268), (373, 412), (815, 437), (780, 692), (815, 718), (538, 812)]   # stem ends (source px), by eye
sprigs = []
for i, sl in enumerate(nd.find_objects(lab)):
    if sizes[i] < 5000: continue
    m = (lab[sl] == i + 1)
    y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
    pad = 6; y0, x0 = max(0, y0 - pad), max(0, x0 - pad); y1, x1 = min(a.shape[0], y1 + pad), min(a.shape[1], x1 + pad)
    mm = (lab[y0:y1, x0:x1] == i + 1)
    ap = [p for p in ATTACH if x0 <= p[0] < x1 and y0 <= p[1] < y1 and lab[min(p[1], a.shape[0] - 1), min(p[0], a.shape[1] - 1)] in (0, i + 1)]
    sprigs.append(dict(box=(x0, y0, x1, y1), mask=mm, attach=ap[0] if ap else ((x0 + x1) / 2, y0)))
print('sprigs', len(sprigs))
# colour: every texel under alpha < 200 takes the colour of the nearest solid leaf texel (no pale / red / yellow fringe)
core = alpha >= 200
idx = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
rgb = a[..., :3][idx[0], idx[1]]
# per-sprig hue: blue-green .. olive, two with red-brown tips (new growth at the end of the spray)
# [gum] v2: cooler, glaucous (Blue Mountains gums read blue-grey-green, the late sun warms them enough): mostly blue-green, two grey-olive
HUE = [(0.9, 0.99, 1.1), (1.0, 1.0, 0.92), (0.92, 1.0, 1.08), (0.95, 1.0, 1.03), (1.02, 1.0, 0.9), (0.88, 0.98, 1.1), (0.96, 1.0, 1.0), (0.93, 1.0, 1.06)]
GLAUC = 0.16   # pull toward grey (the waxy bloom on eucalypt leaves)
RED = {3, 6}
# shelf-pack at one common scale (leaves stay the same size on every card)
A = 2048; AH = 1024; gap = 10   # [gum] v2: the sprays in the top half, composited foliage masses (clump cards) in the bottom half
def pack(s):
    order = sorted(range(len(sprigs)), key=lambda k: -(sprigs[k]['box'][3] - sprigs[k]['box'][1]))
    x = y = shelf = 0; pos = {}
    for k in order:
        x0, y0, x1, y1 = sprigs[k]['box']; w, h = int((x1 - x0) * s) + gap, int((y1 - y0) * s) + gap
        if x + w > A: x, y, shelf = 0, y + shelf, 0
        if y + h > AH or w > A: return None
        pos[k] = (x, y); x += w; shelf = max(shelf, h)
    return pos
lo, hi = 1.0, 3.0
for _ in range(30):
    mid = (lo + hi) / 2
    if pack(mid): lo = mid
    else: hi = mid
s = lo; pos = pack(s); print('leaf atlas scale', round(s, 3))
outc = np.zeros((A, A, 3), np.float32); outa = np.zeros((A, A), np.float32); cells = []; SPR = []
for k, sp in enumerate(sprigs):
    x0, y0, x1, y1 = sp['box']; w, h = int((x1 - x0) * s), int((y1 - y0) * s)
    c = rgb[y0:y1, x0:x1].copy(); al = alpha[y0:y1, x0:x1] * sp['mask']
    hue = np.array(HUE[k % len(HUE)], np.float32)
    c *= hue
    lm = lum(c)[..., None]; c = c * (1 - GLAUC) + lm * GLAUC * np.array([0.97, 1.0, 1.06], np.float32)
    if k in RED:   # red-brown toward the free end of the spray (away from the stem)
        yy, xx = np.mgrid[y0:y1, x0:x1]; ax, ay = sp['attach']; d = np.hypot(xx - ax, yy - ay); d = np.clip((d / d.max() - 0.55) / 0.45, 0, 1) ** 1.5
        d *= np.clip(nd.gaussian_filter(np.random.default_rng(k).normal(size=d.shape), 18) * 8 + 0.6, 0, 1)
        c = c * (1 - d[..., None] * 0.55) + np.array([150, 70, 48], np.float32) * d[..., None] * 0.55
    ci = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)
    ai = Image.fromarray(np.clip(al, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)
    px, py = pos[k]; px += gap // 2; py += gap // 2
    outc[py:py + h, px:px + w] = np.array(ci); outa[py:py + h, px:px + w] = np.array(ai); SPR.append((np.array(ci).astype(np.float32), np.array(ai).astype(np.float32), ((sp['attach'][0] - x0) / (x1 - x0), (sp['attach'][1] - y0) / (y1 - y0)), (x0, y0, x1, y1)))   # attach as fractions, y down
    ax, ay = sp['attach']
    # glTF UV: u right, v DOWN from the top-left of the image (Blender flips on export; this json is read by the Blender script, v up)
    cells.append(dict(uv=[px / A, 1 - (py + h) / A, (px + w) / A, 1 - py / A], size=[(x1 - x0), (y1 - y0)],
                      attach=[(ax - x0) / (x1 - x0), 1 - (ay - y0) / (y1 - y0)], red=k in RED, kind='sprig'))
# [gum] v2 foliage masses: four 1024x512 cells, each a drooping clump of ~18 sprays composited in three layers (the back ones in the
# clump's own shade: darker, a little bluer), so one card carries a whole layered mass: gums from 30-150 m read as olive-grey clouds
# with sky gaps, not as single sprigs. Every spray lies wholly inside its cell (no cut edges). Physical size about 2.2 x 1.1 m.
CW, CH = 1024, 512
crng = np.random.default_rng(23)
mw = np.mean([sp[0].shape[1] for sp in SPR])
for ci_ in range(4):
    cx0, cy0 = (ci_ % 2) * CW, AH + (ci_ // 2) * CH
    accC = np.zeros((CH, CW, 3), np.float32); accA = np.zeros((CH, CW), np.float32)
    for layer, (n, shade) in enumerate(((6, 0.72), (6, 0.87), (6, 1.0))):
        for _ in range(n):
            for tries in range(40):
                k = int(crng.integers(len(SPR))); col, al, (ax, ay), _b = SPR[k]
                f = crng.uniform(0.62, 0.86) * 300 / mw
                w, h = max(8, int(col.shape[1] * f)), max(8, int(col.shape[0] * f))
                flip = crng.random() < 0.5
                axp = (1 - ax) if flip else ax
                X = CW / 2 + crng.normal(0, CW * 0.2); Y = CH * 0.06 + abs(crng.normal(0, CH * 0.12)) + layer * CH * 0.04
                x0_, y0_ = int(X - axp * w), int(Y - ay * h)
                if x0_ >= 2 and y0_ >= 2 and x0_ + w <= CW - 2 and y0_ + h <= CH - 2: break
            else: continue
            c2 = np.array(Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32)
            a2 = np.array(Image.fromarray(np.clip(al, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32) / 255.0
            if flip: c2 = c2[:, ::-1]; a2 = a2[:, ::-1]
            c2 = c2 * shade * np.array([1.0 - 0.06 * (1 - shade), 1.0, 1.0 + 0.1 * (1 - shade)], np.float32)
            sl = (slice(y0_, y0_ + h), slice(x0_, x0_ + w))
            accC[sl] = accC[sl] * (1 - a2[..., None]) + c2 * a2[..., None]; accA[sl] = accA[sl] + a2 * (1 - accA[sl])
    outc[cy0:cy0 + CH, cx0:cx0 + CW] = accC; outa[cy0:cy0 + CH, cx0:cx0 + CW] = np.clip(accA * 255, 0, 255)
    cells.append(dict(uv=[cx0 / A, 1 - (cy0 + CH) / A, (cx0 + CW) / A, 1 - cy0 / A], size=[1760, 880], attach=[0.5, 0.95], red=False, kind='clump'))

# bleed the packed colour under every transparent texel (push-pull), then a small alpha clean-up
solid = outa >= 160
idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
fill = outc[idx[0], idx[1]]
far = nd.distance_transform_edt(~solid) > 24
fill[far] = outc[solid].mean(0)
outc = np.where(solid[..., None], outc, fill)
outa[outa < 10] = 0
Image.fromarray(np.dstack([np.clip(outc, 0, 255), outa]).astype(np.uint8), 'RGBA').save(OUT + '/gum_leaf_col.png', optimize=True)
# leaf normals: each blade bulges along its midrib (distance from the blade's edge), plus the fine vein relief from luminance
dist = nd.distance_transform_edt(outa > 100)
hb = np.sqrt(np.minimum(dist, 9) / 9.0) * 1.0 + (lum(outc) / 255.0 - nd.gaussian_filter(lum(outc) / 255.0, 3)) * 0.8
nrm = normal_from_height(nd.gaussian_filter(hb, 0.7), 6.0, wrap=False)
nrm[outa < 10] = [128, 128, 255]
save_rgb(np.array(Image.fromarray(nrm.astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)), OUT + '/gum_leaf_nrm.jpg', 90)
json.dump(dict(cells=cells, scale=s, src=1125), open(OUT + '/gum_leaf_cells.json', 'w'), indent=1)
print('done', OUT)
