# wheelclean.py <project_root> [ids...]: paint tire / wheel branding out of the prepared car.glb textures (project rule: no
# logos or badges anywhere). Edits each listed texture in place through glbimg.py; run once (re-running is harmless: the
# cleaned areas are already plain).
#   ring:  a tire sidewall band (center, radii in texels): every radius gets the median of its circle, so molded lettering
#          and printed brands go and the concentric beads stay (color and normal map alike)
#   fill:  a box painted one flat color (a badge on a cap / detail sheet); a normal map gets the flat normal there
#   blur:  a box replaced by a heavy median of itself (small lettering on a caliper)
#   holes: transparent (cut-out) or white texels inside a box take the given color
#   tint:  texels inside a box further than the given distance from the panel color take it (lettering on a flat panel)
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import io, os, sys
import numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glbimg as glbtex

FLAT = (128, 128, 255)
EDITS = {
    # Lexus LC 500 (wheel set taken from another car): ADVAN / YOKOHAMA on the sidewall, white lettering on the blue panel
    'lc500': [(23, 'ring', (257, 262, 112, 178)), (22, 'ring', (257, 262, 112, 178)),
              (23, 'tint', (0, 0, 96, 446, (37, 59, 83), 6)), (23, 'tint', (96, 0, 190, 84, (37, 59, 83), 6)), (23, 'tint', (382, 382, 512, 446, (37, 59, 83), 6)),
              (23, 'holes', (96, 84, 138, 446, (37, 59, 83)))],
    # Audi R18: the tire maker's badge and hand-written race markings on the sidewall
    'r18': [(27, 'ring', (512, 512, 395, 520)), (26, 'ring', (512, 512, 395, 520))],
    # Porsche Taycan: the maker's crest on the wheel sheet (the center caps)
    'taycan': [(28, 'fill', (4, 372, 104, 508, (34, 34, 36))), (27, 'fill', (4, 372, 104, 508, FLAT))],
    # Tesla Model S: maker lettering on the brake calipers
    'tesla': [(5, 'blur', (124, 66, 156, 132)), (5, 'blur', (196, 222, 214, 240))],
    # BMW M4 GT3: the roundel on the detail sheet (wheel center caps, body badges)
    'm4gt3': [(15, 'fill', (0, 0, 182, 182, (44, 44, 46))), (14, 'fill', (0, 0, 182, 182, FLAT))],
    # [c3] Nissan Fairlady Z (Z32): the wheel maker's names printed on two spokes of the rim sheet
    'z32': [(2, 'blur', (50, 78, 84, 104)), (2, 'blur', (170, 150, 202, 177))],
}

def ring(a, cx, cy, r0, r1):
    h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]; r = np.hypot(xx - cx, yy - cy); ri = np.round(r).astype(int)
    m = (r >= r0) & (r <= r1)
    for k in range(int(r0), int(r1) + 1):
        s = m & (ri == k)
        if s.any(): a[s] = np.median(a[s], axis=0)
    return a

def apply(a, kind, p):
    if kind == 'ring': return ring(a, *p)
    if kind == 'fill': x0, y0, x1, y1, c = p; a[y0:y1, x0:x1, :3] = c; return a
    if kind == 'blur':
        x0, y0, x1, y1 = p; reg = Image.fromarray(a[y0:y1, x0:x1].astype(np.uint8))
        a[y0:y1, x0:x1] = np.asarray(reg.filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(2))); return a
    if kind == 'holes':                                  # cut-out (transparent) lettering only: filled with the color
        x0, y0, x1, y1, c = p; reg = a[y0:y1, x0:x1]; hit = (reg[..., 3] < 250) | (reg[..., :3].min(-1) > 120); reg[hit, :3] = c; reg[hit, 3] = 255; return a
    if kind == 'tint':
        x0, y0, x1, y1, c, th = p; reg = a[y0:y1, x0:x1, :3]; d = np.linalg.norm(reg - np.array(c, np.float32), axis=-1)
        near = np.linalg.norm(np.asarray(reg, np.float32) - np.median(reg.reshape(-1, 3), 0), axis=-1) < 60   # the panel itself, its lettering
        hit = (d > th) & (reg.max(-1) > 70) & near | (reg.min(-1) > 120)
        if a.shape[-1] == 4: alpha = a[y0:y1, x0:x1, 3]; hit |= alpha < 250; alpha[hit] = 255   # cut-out lettering: filled in
        reg[hit] = c; return a

ROOT = sys.argv[1]; ONLY = sys.argv[2:]
for cid, edits in EDITS.items():
    if ONLY and cid not in ONLY: continue
    path = os.path.join(ROOT, 'public', 'drift', 'cars', cid, 'car.glb')
    by = {}
    for ii, kind, p in edits: by.setdefault(ii, []).append((kind, p))
    for ii, ops in by.items():
        j, binc = glbtex.read(path)
        im = Image.open(io.BytesIO(glbtex.view(j, binc, j['images'][ii]['bufferView'])))
        mode = 'RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB'; a = np.asarray(im.convert(mode)).astype(np.float32)
        for kind, p in ops: a = apply(a, kind, p)
        glbtex.put(path, ii, Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), mode))
        print(cid, 'image', ii, [k for k, _ in ops])
