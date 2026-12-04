# [f1] Clean livery for the 2011 Formula 1 car (source-models/incoming/2011-redbull-rb7): every sponsor logo, team mark,
# driver name, number and maker lettering is painted out of the textures the model ships with.
#   python3 -P -E f1_livery.py <source textures dir> <out dir>
# Writes into <out dir> (prep.py's texdir for tools/cars/cfg/f1.json, via its `tex` overrides):
#   f1_body_mask.png  - the body atlas as a paint mask for the painted panels: the paint itself is plain (the garage paint
#                       color), but every fastener, seam, panel gap, vent edge and the baked shading of the source stay: the
#                       atlas' luminance high-passed (over the logo-free panel only) and multiplied back. Logos, lettering and
#                       numbers are taken out of that detail (inpainted from the panel around them), so nothing of them shows.
#   f1_body_carbon.png- the same atlas for the bare carbon and the metal parts (their own weave and gray, logos printed on the
#                       carbon replaced by weave); f1_src.py gives those faces their own carbon / metal materials.
#   f1_body_class.png - per texel: 0 painted panel, 1 bare carbon, 2 metal part (f1_src.py reads it to split the faces).
#   f1_tire.png       - tire tread / sidewall without the tire maker's name or the tread-pattern name (plain rubber bands)
#   f1_rims.png       - wheel rims without the wheel maker's lettering
#   f1_generic.png    - mechanical atlas without the sponsor lettering on the floor / diffuser panels
#   f1_cockpit.png    - cockpit atlas without the homologation sticker (a signature and a year)
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
load = lambda n: np.asarray(Image.open(os.path.join(SRC, 'gltf_embedded_%s.png' % n)).convert('RGB')).astype(np.float32)
def save(a, n, size=None):
    # the archive's textures/ PNGs are stored upside down relative to the images packed in rb7.glb (checked texel for
    # texel): the work below is done in their orientation, the result is flipped back to the GLB's
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)[::-1])
    if size and max(im.size) > size: im = im.resize((size, size), Image.LANCZOS)   # prep.py does not rescale `tex` overrides
    im.save(os.path.join(OUT, n), optimize=True)
rng = np.random.default_rng(7)

def fill_from_ring(img, sel, grow=2, ring=6):
    """replace the selected pixels by the median of the unselected pixels around them, with a little grain"""
    sel = nd.binary_dilation(sel, iterations=grow)
    lab, n = nd.label(sel)
    out = img.copy()
    for i, sl in enumerate(nd.find_objects(lab)):
        if sl is None: continue
        y0, y1 = max(0, sl[0].start - ring), min(img.shape[0], sl[0].stop + ring)
        x0, x1 = max(0, sl[1].start - ring), min(img.shape[1], sl[1].stop + ring)
        blk = img[y0:y1, x0:x1]; m = lab[y0:y1, x0:x1] == i + 1
        around = blk[~sel[y0:y1, x0:x1]]
        med = np.median(around, axis=0) if len(around) else np.median(blk.reshape(-1, 3), axis=0)
        noise = rng.normal(0, 1.2, (int(m.sum()), 1))
        out[y0:y1, x0:x1][m] = med[None, :] + noise
    return out

# ---------------------------------------------------------------- body atlas -> paint mask
a = load('13')
mx = a.max(2); mn = a.min(2)
blue = a[:, :, 2] - np.maximum(a[:, :, 0], a[:, :, 1])
carbon = (mx <= 50) & (blue < 14)                                    # bare carbon: dark and neutral
navy = (blue >= 14) & (mx < 90)                                       # the team's base color
metal = (mx - mn < 14) & (mx > 50) & (mx < 200)                      # gray metal parts (and gray anti-aliasing)
N = a.shape[0] * a.shape[1]
# 1) small carbon-colored islands inside a painted panel (logo outlines, dark lettering) are paint
lab, n = nd.label(carbon)
sz = np.bincount(lab.ravel(), minlength=n + 1)
carbon &= ~((sz < 4e-4 * N)[lab] & (lab > 0))
# 2) every other island is a painted panel if it is mostly the team color, otherwise a logo printed on the bare carbon
#    (-> carbon) or a gray part (kept as it is)
lab, n = nd.label(~carbon)
sz = np.bincount(lab.ravel(), minlength=n + 1).astype(np.float64)
fn = np.bincount(lab.ravel(), weights=navy.ravel(), minlength=n + 1) / np.maximum(sz, 1)
fm = np.bincount(lab.ravel(), weights=metal.ravel(), minlength=n + 1) / np.maximum(sz, 1)
panel = (fn > 0.25) | (sz > 0.01 * N)
part = ~panel & (fm > 0.6)
cls_panel = panel[lab] & (lab > 0)
cls_part = part[lab] & (lab > 0)
cls_logo = ~cls_panel & ~cls_part & (lab > 0)
# gray parts drawn inside a painted panel stay gray only when they are a solid gray block (vents, mesh), not a picture
mlab, mn_ = nd.label(metal & cls_panel)
msz = np.bincount(mlab.ravel(), minlength=mn_ + 1)
solid = np.zeros(mn_ + 1, bool)
for i, sl in enumerate(nd.find_objects(mlab)):
    if sl is None or msz[i + 1] <= 2.5e-4 * N: continue
    box = (sl[0].stop - sl[0].start) * (sl[1].stop - sl[1].start)
    solid[i + 1] = msz[i + 1] / box > 0.55                            # a speckled picture (the drink cans) is not a part
keep_metal = solid[mlab] & (mlab > 0)
# ---- the bare carbon / metal atlas: the source, logos printed on the carbon replaced by weave copied from along its own
# stripes (the 45 deg weave repeats along x + y = const), from the nearest offset that lands on carbon
carb = a.copy()
hole = nd.binary_dilation(cls_logo, iterations=2) & ~cls_panel & ~cls_part
ys, xs = np.nonzero(hole); done = np.zeros(len(ys), bool)
for d in (120, -120, 240, -240, 360, -360, 480, -480, 720, -720):
    y2, x2 = ys - d, xs + d
    ok = ~done & (y2 >= 0) & (y2 < a.shape[0]) & (x2 >= 0) & (x2 < a.shape[1])
    ok[ok] &= ~hole[y2[ok], x2[ok]] & ~cls_panel[y2[ok], x2[ok]] & ~cls_part[y2[ok], x2[ok]]
    carb[ys[ok], xs[ok]] = carb[y2[ok], x2[ok]]; done |= ok
if (~done).any(): carb[ys[~done], xs[~done]] = np.median(carb[~cls_panel & ~hole], axis=0)
carb[cls_panel] = np.median(carb[~cls_panel & ~hole & ~cls_part], axis=0)   # no livery color bleeds into a carbon face's edge
# ---- the paint mask: detail = luminance / its local mean, measured over the plain panel only (logos and their outlines
# masked out of both, so they leave no halo), the logo areas filled from the detail around them
L = a.mean(2)
logo = cls_panel & ~navy & (mx > 45)                                   # colored or light texels on a panel: logos, text, numbers
logo = nd.binary_dilation(logo, iterations=6) & cls_panel              # with their dark outlines and anti-aliasing
valid = cls_panel & ~logo
w = valid.astype(np.float32)
base = nd.gaussian_filter(L * w, 18) / np.maximum(nd.gaussian_filter(w, 18), 1e-6)
det = np.clip((L + 3) / (base + 3), 0.3, 1.6)
# inside a logo: no detail of its own (flat), and the panel's level from the nearest plain texel (no halo, no ghost)
_, (iy, ix) = nd.distance_transform_edt(~valid, return_indices=True)
base = np.where(valid, base, base[iy, ix])
det = np.where(logo, 1.0, det)
det = np.where(cls_panel, det, 1.0)
# the panel's large-scale shading (the source's own baked light, relative to the panel's mean) stays too
shade = np.clip((base + 3) / (np.median(L[valid]) + 3), 0.6, 1.25)
mask = np.empty_like(a)
mask[:] = carb * 0.9
mask[cls_panel] = (228.0 * det * shade)[cls_panel][:, None]
save(mask, 'f1_body_mask.png', 2048)
save(carb, 'f1_body_carbon.png', 2048)
cls = np.where(cls_panel, 0, np.where(cls_part | keep_metal, 2, 1)).astype(np.uint8)
cls[keep_metal] = 2
Image.fromarray(cls[::-1] * 100).resize((1024, 1024), Image.NEAREST).save(os.path.join(OUT, 'f1_body_class.png'))
print('body: panels', int(cls_panel.sum()), 'logo texels on panels', int(logo.sum()), 'logos on carbon', int(cls_logo.sum()), 'gray parts', int((keep_metal | cls_part).sum()))

# ---------------------------------------------------------------- tires: maker / tread name out of the sidewall bands
t = load('3')
red = (t[:, :, 0] - t[:, :, 1] > 40)
t2 = fill_from_ring(t, red, grow=3, ring=4)
save(t2, 'f1_tire.png'); print('tire: lettering texels', int(red.sum()))

# ---------------------------------------------------------------- rims: wheel maker lettering
r = load('1')
rmx = r.max(2); rmn = r.min(2)
logo = (r[:, :, 2] - np.maximum(r[:, :, 0], r[:, :, 1]) > 25) | ((rmx > 200) & (rmx - rmn < 30) & (r[:, :, 2] > 200))
logo &= ~(r[:, :, 0] > r[:, :, 2] + 30)                               # (the yellow valve cap stays)
r2 = fill_from_ring(r, logo, grow=6, ring=6)
save(r2, 'f1_rims.png'); print('rims: lettering texels', int(logo.sum()))

# ---------------------------------------------------------------- generic atlas: sponsor lettering on two floor panels
g = load('2')
H, W = g.shape[:2]
gmx = g.max(2)
sel = np.zeros(gmx.shape, bool)
for (x0, y0, x1, y1) in [(0.24, 0.66, 0.36, 0.80), (0.63, 0.66, 0.75, 0.80)]:          # the two diagonal panels
    ys, ye, xs, xe = int(y0 * H), int(y1 * H), int(x0 * W), int(x1 * W)
    sel[ys:ye, xs:xe] = gmx[ys:ye, xs:xe] > 110
g2 = fill_from_ring(g, sel, grow=3, ring=6)
save(g2, 'f1_generic.png', 2048); print('generic: lettering texels', int(sel.sum()))

# ---------------------------------------------------------------- cockpit: the homologation sticker
c = load('17')
H, W = c.shape[:2]
sel = np.zeros(c.shape[:2], bool); sel[0:int(0.19 * H), 0:int(0.32 * W)] = True
c2 = c.copy(); c2[sel] = np.median(c[int(0.2 * H):int(0.3 * H), 0:int(0.3 * W)].reshape(-1, 3), axis=0)
save(c2, 'f1_cockpit.png'); print('cockpit: sticker texels', int(sel.sum()))
