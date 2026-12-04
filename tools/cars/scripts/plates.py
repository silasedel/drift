# plates.py <project_root>: render the shared license plate textures (every car carries the same blank DRIFT WORLD plate)
#   -> public/drift/art/plate_<fmt>.jpg     colour: reflective white sheeting, the DRIFT WORLD logo (public/drift/art/logo.png)
#                                            big and centered; no numbers, no state text, no header strip, no stickers
#   -> public/drift/art/plate_<fmt>_n.jpg   tangent-space normal map: the stamped aluminum blank (rolled edge, embossed border
#                                            bead, a faint sheeting grain and rolling marks)
# Formats (the plate quad sizes in src/drift/carmodel.js PLATE_SIZE):
#   w2  2:1     US 12 x 6 in (305 x 152 mm) and JP 330 x 165 mm
#   eu  4.73:1  EU 520 x 110 mm
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import os, sys
from PIL import Image
import numpy as np

ROOT = sys.argv[1]
ART = os.path.join(ROOT, 'public', 'drift', 'art')
logo = Image.open(os.path.join(ART, 'logo.png')).convert('RGBA')
SS = 2                                                    # supersampling for the height field edges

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

def plate(W, H, mm_w, seed):
    npr = np.random.default_rng(seed); px = W / mm_w                 # pixels per millimeter
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # ---- height field (mm): a rolled outer edge and a raised bead 6 mm in from it
    e = rrect_sdf(W, H, 0, 9 * px)                                     # outer edge (the geometry carries the real outline)
    hgt = np.clip(-e / (2.2 * px), 0, 1) * 0.35                          # the rolled edge falls away over ~2 mm
    b = rrect_sdf(W, H, 6.5 * px, 6 * px)
    bead = np.exp(-0.5 * (b / (1.25 * px)) ** 2) * 0.55                  # embossed border bead, ~3 mm wide
    hgt = hgt + bead
    grain = blur(npr.standard_normal((H, W)).astype(np.float32), 0.7) * 0.012    # sheeting grain
    roll = blur(npr.standard_normal((H, 1)).astype(np.float32).repeat(W, 1), 0.6) * 0.010 + blur(npr.standard_normal((H, W)).astype(np.float32), 3.0) * 0.004
    hgt = hgt + grain + roll
    wave = blur(npr.standard_normal((H // 8 + 2, W // 8 + 2)).astype(np.float32), 3.0)    # a very slight oil-canning of the blank
    wave = np.asarray(Image.fromarray(wave).resize((W, H), Image.BICUBIC)) * 0.05
    hgt = hgt + wave
    gy, gx = np.gradient(hgt)                                            # mm of height per pixel
    nx, ny = -gx * px, gy * px                                           # slope (mm / mm); image rows run down, tangent +Y up
    n = np.stack([nx, ny, np.ones_like(nx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nrm = Image.fromarray(((n * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8), 'RGB')
    # ---- colour: white retro-reflective sheeting, a touch warm, faint bead pattern, slight road film toward the edges
    base = np.zeros((H, W, 3), np.float32) + np.array([0.925, 0.928, 0.915])
    base *= (1 - 0.035 * (yy / H))[..., None]
    pat = 0.006 * np.sin((xx + yy * 0.6) / (2.2 * px)) * np.sin((xx * 0.4 - yy) / (3.1 * px))
    base += pat[..., None]
    base *= (1 - 0.12 * bead / 0.55)[..., None]                          # the bead catches a little grime
    noise = blur(npr.random((H, W)).astype(np.float32), 5 * px); noise = (noise - noise.min()) / (np.ptp(noise) + 1e-6)
    edge = np.clip(1 + e / (14 * px), 0, 1) * 0.5 + np.clip((yy - H * 0.7) / H, 0, 1) * 0.35
    film = edge * (0.4 + 0.6 * noise) * 0.16
    base = base * (1 - film[..., None]) + np.array([0.42, 0.38, 0.32]) * film[..., None]
    # logo: big and centered (the white lettering and the grey smoke in plate navy, the red stripe stays red)
    lg = logo.copy(); k = min(W * 0.84 / lg.width, H * 0.62 / lg.height); lg = lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)
    la = np.asarray(lg).astype(np.float32) / 255; rgb = la[..., :3].copy(); a = la[..., 3:]
    mx = rgb.max(-1); mn = rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1e-3); grey = sat < 0.25
    t = np.clip((mx[grey, None] - 0.972) / 0.012, 0, 1)                  # lettering (near white) -> navy, the smoke (grey) -> a soft grey
    rgb[grey] = np.array([0.07, 0.10, 0.19]) * t + np.array([0.52, 0.55, 0.61]) * (1 - t)
    rgb[~grey] = rgb[~grey] * np.array([0.86, 0.80, 0.84])                # the red, printed: slightly deeper than the screen logo
    x0 = (W - lg.width) // 2; y0 = (H - lg.height) // 2
    reg = base[y0:y0 + lg.height, x0:x0 + lg.width]
    base[y0:y0 + lg.height, x0:x0 + lg.width] = reg * (1 - a) + rgb * a
    img = Image.fromarray((base.clip(0, 1) * 255).astype(np.uint8), 'RGB')
    return img, nrm

for fmt, (W, H, mm) in {'w2': (1024, 512, 305), 'eu': (2048, 434, 520)}.items():
    col, nrm = plate(W, H, mm, 11 if fmt == 'w2' else 12)
    pc = os.path.join(ART, 'plate_%s.jpg' % fmt); pn = os.path.join(ART, 'plate_%s_n.png' % fmt)
    pn = pn[:-4] + '.jpg'
    col.save(pc, quality=90, optimize=True); nrm.save(pn, quality=93, optimize=True)
    print('plate', fmt, os.path.getsize(pc), os.path.getsize(pn))
