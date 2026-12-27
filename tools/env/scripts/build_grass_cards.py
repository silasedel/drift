"""[grass5] Packs the roadside plant cut-outs (tools/env/src_grass/*.webp, generated photo-style cut-outs) into
public/drift/tex/grass_cards.webp (2048x2048, alpha) and prints the GRASS_CARDS cells for src/drift/assets.js.
Strips are feathered into a ragged end left and right (their source runs to the image edge), color is bled under the
alpha edge (no pale or dark fringe in the mips). Run from the repo root: python3 tools/env/scripts/build_grass_cards.py"""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
S = 2048; PAD = 14
# name: source, width px in the atlas, height in the world (m)
CELLS = [
  ('strip_a', 'strip1', 1010, 0.42), ('strip_b', 'strip3', 1010, 0.24), ('strip_c', 'strip2', 1010, 0.72),
  ('clump_a', 'rye', 560, 0.62), ('clump_b', 'tussock', 760, 0.5), ('clump_c', 'oat', 520, 1.0), ('clump_d', 'bunch', 760, 0.42),
  ('weed_a', 'plantain', 420, 0.4), ('weed_b', 'daisy', 560, 0.5), ('weed_c', 'dock', 430, 0.36),
]
rng = np.random.default_rng(5)
imgs = {}
for name, src, w, h in CELLS:
    im = Image.open(f'tools/env/src_grass/{src}.webp').convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
    a = np.asarray(im).astype(np.float32) / 255
    if src.startswith('strip'):                         # ragged ends: blades of random height, falling to nothing at the very edge
        H, W = a.shape[:2]; cols = np.arange(W); e = np.minimum(cols, W - 1 - cols) / W
        nz = ndi.gaussian_filter1d(rng.random(W), 5); nz = (nz - nz.min()) / (np.ptp(nz) + 1e-6)
        lim = np.clip(e / 0.11, 0, 1) ** 0.8 * (0.55 + 0.9 * nz) + np.clip((e - 0.1) / 0.03, 0, 9)
        y = 1 - np.arange(H)[:, None] / H               # 0 at the root
        slant = np.clip(lim[None, :], 0, 2)
        a[..., 3] *= np.clip((slant - y) * 30, 0, 1)
        a = a[:, int(W * .004):W - int(W * .004)]
    pm = a.copy(); pm[..., :3] = pm[..., :3] ** 2.2 * a[..., 3:]        # resize in linear, premultiplied
    hh = max(1, round(w * a.shape[0] / a.shape[1]))
    ch = [np.asarray(Image.fromarray(pm[..., c]).resize((w, hh), Image.LANCZOS)) for c in range(4)]
    r = np.clip(np.stack(ch, -1), 0, 1); al = r[..., 3:]
    r[..., :3] = np.where(al > .004, r[..., :3] / np.maximum(al, .004), 0)
    imgs[name] = (r, h)
# shelves, tallest first within two columns
out = np.zeros((S, S, 4), np.float32); cells = {}
free = [[0, 0, S, S]]                                   # guillotine free list, best short side fit
for name in sorted(imgs, key=lambda n: -imgs[n][0].shape[0] * imgs[n][0].shape[1]):
    r, h = imgs[name]; H, W = r.shape[0] + 2 * PAD, r.shape[1] + 2 * PAD
    fit = [(min(f[2] - W, f[3] - H), i) for i, f in enumerate(free) if f[2] >= W and f[3] >= H]
    assert fit, f'{name} does not fit {W}x{H}: {free}'
    i = min(fit)[1]; x, y, fw, fh = free.pop(i)
    out[y + PAD:y + PAD + r.shape[0], x + PAD:x + PAD + r.shape[1]] = r
    cells[name] = (x + PAD, y + PAD, r.shape[1], r.shape[0], h)
    if fw - W > fh - H: free += [[x + W, y, fw - W, fh], [x, y + H, W, fh - H]]
    else: free += [[x + W, y, fw - W, H], [x, y + H, fw, fh - H]]
solid = out[..., 3] > .5; idx = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
rgb = out[..., :3][idx[0], idx[1]]; k = np.clip(out[..., 3:] * 2, 0, 1); rgb = out[..., :3] * k + rgb * (1 - k)
a8 = np.clip(out[..., 3] * 255, 0, 255)
res = np.dstack([np.clip(rgb, 0, 1) ** (1 / 2.2) * 255, a8]).astype(np.uint8)
Image.fromarray(res, 'RGBA').save('public/drift/tex/grass_cards.webp', quality=88, alpha_quality=92, exact=True, method=6)
for name, *_ in CELLS:
    x, y, w, h, H = cells[name]
    m = out[y:y + h, x:x + w]; mean = (m[..., :3] * m[..., 3:]).sum((0, 1)) / m[..., 3].sum()
    print(f"  {name}: {{ uv: [{x / S:.4f}, {1 - (y + h) / S:.4f}, {(x + w) / S:.4f}, {1 - y / S:.4f}], aspect: {w / h:.3f}, height: {H} }},   // mean linear {mean.round(3).tolist()}")
