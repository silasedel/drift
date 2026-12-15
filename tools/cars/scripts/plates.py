# plates.py <project_root>: render the shared license plate textures (every car carries the same blank DRIFT WORLD plate)
#   -> public/drift/art/plate_<fmt>.jpg     colour: white retro-reflective sheeting (a faint encapsulated-lens cell pattern and
#                                            bead speckle), the DRIFT WORLD logo (public/drift/art/logo.png) big and centered,
#                                            the stamped letters' slopes a little darker; no numbers, no state text, no stickers
#   -> public/drift/art/plate_<fmt>_n.jpg   tangent-space normal map: the stamped aluminum blank (rolled edge, embossed border
#                                            bead, the logo's lettering raised 0.45 mm with a soft die radius, a faint sheeting
#                                            grain, rolling marks and a slight oil-canning of the blank)
# Formats (the plate sizes in src/drift/carmodel.js addPlates):
#   w2  2:1     US 12 x 6 in (305 x 152 mm) and JP 330 x 165 mm (and the 7 x 4 in motorcycle plate)
#   eu  4.73:1  EU 520 x 110 mm
# [plate] 2048 px across (6.7 px / mm on a US plate: the lettering stays crisp in a garage close-up), cleaner sheeting white (the old
# warm road film read beige), and the logo embossed like a real stamped plate.
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import os, sys
from PIL import Image
import numpy as np

ROOT = sys.argv[1]
ART = os.path.join(ROOT, 'public', 'drift', 'art')
logo = Image.open(os.path.join(ART, 'logo.png')).convert('RGBA')

def blur(a, r):
    a = np.asarray(a, np.float32); n = max(1, int(r * 3)); k = np.exp(-0.5 * (np.arange(-n, n + 1) / max(r, 1e-3)) ** 2); k /= k.sum()
    p = np.pad(a, ((n, n), (0, 0)), mode='edge'); a = sum(k[i] * p[i:i + a.shape[0]] for i in range(2 * n + 1))
    p = np.pad(a, ((0, 0), (n, n)), mode='edge'); return sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * n + 1))

def rrect_sdf(W, H, inset, rad):
    # signed distance (px, negative inside) to a rounded rectangle inset from the image edge
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); cx, cy = (W - 1) / 2, (H - 1) / 2
    hx, hy = W / 2 - inset - rad, H / 2 - inset - rad
    qx = np.abs(xx - cx) - hx; qy = np.abs(yy - cy) - hy
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad

def hexcells(W, H, cell):
    # distance to the nearest hexagonal cell wall (px): the encapsulated-lens sheeting's honeycomb, seen only up close
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    s3 = np.sqrt(3.0); q = (xx * s3 / 3 - yy / 3) / cell; r = yy * 2 / 3 / cell
    x, z = q, r; y = -x - z
    rx, ry, rz = np.round(x), np.round(y), np.round(z)
    dx, dy, dz = np.abs(rx - x), np.abs(ry - y), np.abs(rz - z)
    m1 = (dx > dy) & (dx > dz); m2 = ~m1 & (dy > dz)
    rx = np.where(m1, -ry - rz, rx); ry = np.where(m2, -rx - rz, ry)
    cxp = cell * s3 * (rx + rz / 2); cyp = cell * 1.5 * rz
    d = np.hypot(xx - cxp, yy - cyp) / cell
    return d                                                              # 0 at a cell centre, ~0.87-1 at its walls

def plate(W, H, mm_w, seed):
    npr = np.random.default_rng(seed); px = W / mm_w                 # pixels per millimeter
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # ---- the logo, scaled and placed (big and centered)
    lg = logo.copy(); k = min(W * 0.84 / lg.width, H * 0.62 / lg.height); lg = lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)
    la = np.asarray(lg).astype(np.float32) / 255; rgb = la[..., :3].copy(); a = la[..., 3]
    mx = rgb.max(-1); mn = rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1e-3); grey = sat < 0.25
    t = np.clip((mx - 0.972) / 0.012, 0, 1)                              # lettering (near white) -> navy, the smoke (grey) -> a soft grey
    letters = np.where(grey, t, 0.0) * a                                  # the stamped part: the lettering only (the stripe and smoke are printed)
    stripe = np.where(~grey, 1.0, 0.0) * a
    rgb[grey] = np.array([0.065, 0.09, 0.18]) * t[grey, None] + np.array([0.52, 0.55, 0.61]) * (1 - t[grey, None])
    rgb[~grey] = rgb[~grey] * np.array([0.86, 0.80, 0.84])                # the red, printed: slightly deeper than the screen logo
    x0 = (W - lg.width) // 2; y0 = (H - lg.height) // 2
    def place(m):
        o = np.zeros((H, W), np.float32); o[y0:y0 + lg.height, x0:x0 + lg.width] = m; return o
    L = place(letters); S = place(stripe)
    # ---- height field (mm): a rolled outer edge, a raised bead 6.5 mm in, the lettering stamped up 0.45 mm with a ~0.4 mm die radius
    e = rrect_sdf(W, H, 0, 9 * px)                                     # outer edge (the geometry carries the real outline)
    hgt = np.clip(-e / (2.2 * px), 0, 1) * 0.35                          # the rolled edge falls away over ~2 mm
    b = rrect_sdf(W, H, 6.5 * px, 6 * px)
    bead = np.exp(-0.5 * (b / (1.25 * px)) ** 2) * 0.55                  # embossed border bead, ~3 mm wide
    stamp = blur(np.clip(blur(L, 0.25 * px) * 1.6 - 0.3, 0, 1), 0.3 * px) * 0.45   # rounded shoulders, a flat top
    hgt = hgt + bead + stamp
    grain = blur(npr.standard_normal((H, W)).astype(np.float32), 0.7) * 0.010    # sheeting grain
    roll = blur(npr.standard_normal((H, 1)).astype(np.float32).repeat(W, 1), 1.2) * 0.004 + blur(npr.standard_normal((H, W)).astype(np.float32), 3.0) * 0.004
    hgt = hgt + grain + roll
    wave = blur(npr.standard_normal((H // 8 + 2, W // 8 + 2)).astype(np.float32), 3.0)    # a very slight oil-canning of the blank
    wave = np.asarray(Image.fromarray(wave).resize((W, H), Image.BICUBIC)) * 0.05
    hgt = hgt + wave
    gy, gx = np.gradient(hgt)                                            # mm of height per pixel
    nx, ny = -gx * px, gy * px                                           # slope (mm / mm); image rows run down, tangent +Y up
    n = np.stack([nx, ny, np.ones_like(nx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nrm = Image.fromarray(((n * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8), 'RGB')
    # ---- colour: white retro-reflective sheeting, neutral (a whisper cool), its honeycomb and bead speckle barely there
    base = np.zeros((H, W, 3), np.float32) + np.array([0.935, 0.94, 0.94])
    hc = hexcells(W, H, 2.4 * px)
    base *= (1 - 0.012 * np.clip((hc - 0.78) / 0.15, 0, 1))[..., None]    # the cell walls a hair darker
    speck = blur(npr.random((H, W)).astype(np.float32), 0.6); speck = (speck - speck.mean()) / (speck.std() + 1e-6)
    base *= (1 + 0.010 * speck)[..., None]
    base *= (1 - 0.06 * bead / 0.55)[..., None]                          # the bead's slopes catch a little grime
    # a light road film, low and at the edges only, a cool grey (not brown)
    noise = blur(npr.random((H, W)).astype(np.float32), 5 * px); noise = (noise - noise.min()) / (np.ptp(noise) + 1e-6)
    edge = np.clip(1 + e / (10 * px), 0, 1) * 0.5 + np.clip((yy - H * 0.78) / H, 0, 1) * 0.6
    film = edge * (0.4 + 0.6 * noise) * 0.08
    base = base * (1 - film[..., None]) + np.array([0.46, 0.46, 0.45]) * film[..., None]
    # the logo, printed on the sheeting
    reg = base[y0:y0 + lg.height, x0:x0 + lg.width]
    base[y0:y0 + lg.height, x0:x0 + lg.width] = reg * (1 - a[..., None]) + rgb * a[..., None]
    # the stamped letters' slopes: the ink thins over the die radius and the sheeting is stretched there (darker, a soft rim)
    slope = np.clip(np.hypot(*np.gradient(stamp)) * px / 0.6, 0, 1) * (1 - L) * (1 - S)
    base *= (1 - 0.22 * slope)[..., None]
    # the cut edge of the blank (what the 1.2 mm rim of the geometry samples): bare aluminum
    rim = (e > -1.2 * px)
    base[rim] = np.array([0.7, 0.71, 0.72])
    img = Image.fromarray((base.clip(0, 1) * 255).round().astype(np.uint8), 'RGB')
    return img, nrm

for fmt, (W, H, mm) in {'w2': (2048, 1024, 305), 'eu': (2560, 542, 520)}.items():
    col, nrm = plate(W, H, mm, 11 if fmt == 'w2' else 12)
    OUT = os.environ.get('PLATE_OUT') or ART                           # (a scratch folder to review them first)
    pc = os.path.join(OUT, 'plate_%s.jpg' % fmt); pn = os.path.join(OUT, 'plate_%s_n.jpg' % fmt)
    col.save(pc, quality=92, optimize=True, subsampling=0); nrm.save(pn, quality=95, optimize=True, subsampling=0)
    print('plate', fmt, os.path.getsize(pc), os.path.getsize(pn))
