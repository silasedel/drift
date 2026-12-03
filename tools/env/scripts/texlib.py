import numpy as np, os
from PIL import Image
from scipy import ndimage as ndi
Image.MAX_IMAGE_PIXELS = None
from PIL import ImageFile; ImageFile.MAXBLOCK = 1 << 27
S = "/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline"
PBR = S + "/public/assets/city/pbr/"; ROADS = S + "/public/assets/textures/roads/"; GROUND = S + "/public/assets/textures/ground/"; MOD = S + "/Models/"

def load(p, size=None, mode='RGB'):
    im = Image.open(p).convert(mode)
    if size and im.size != (size, size): im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0
def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def l2s(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
def lum(lin): return lin[..., 0] * 0.2126 + lin[..., 1] * 0.7152 + lin[..., 2] * 0.0722
def blur(a, sig): 
    if a.ndim == 3: return np.stack([ndi.gaussian_filter(a[..., i], sig, mode='wrap') for i in range(a.shape[2])], -1)
    return ndi.gaussian_filter(a, sig, mode='wrap')
def resize(a, n):
    if a.shape[0] == n and a.shape[1] == n: return a
    if a.ndim == 2: return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((n, n), Image.LANCZOS), dtype=np.float32) / 255
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((n, n), Image.LANCZOS), dtype=np.float32) / 255

def seam_score(a):
    g = a if a.ndim == 2 else a.mean(-1)
    ex = np.abs(g[:, 0] - g[:, -1]).mean(); ix = np.abs(np.diff(g, axis=1)).mean()
    ey = np.abs(g[0] - g[-1]).mean(); iy = np.abs(np.diff(g, axis=0)).mean()
    return ex / (ix + 1e-6), ey / (iy + 1e-6)

def _tile1d(a, axis, r):
    n = a.shape[axis]; t = np.arange(n) + 0.5; d = np.minimum(t, n - t) / (r * n); w = np.clip(d, 0, 1); w = w * w * (3 - 2 * w)
    sh = [1] * a.ndim; sh[axis] = n; w = w.reshape(sh)
    return a * w + np.roll(a, n // 2, axis=axis) * (1 - w)
def make_tileable(a, r=0.14, axes=(0, 1)):
    for ax in axes: a = _tile1d(a, ax, r)
    return a
def renorm(n):  # n in 0..1 rgb
    v = n * 2 - 1; v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6); return v * 0.5 + 0.5
def normal_is_gl(n):
    """curl test: for GL (green = +v up) normals, d(nx)/drow and d(ny)/dx are anti-correlated"""
    v = n * 2 - 1; nx = blur(v[..., 0], 1.5); ny = blur(v[..., 1], 1.5)
    a = np.diff(nx, axis=0)[:, :-1].ravel(); b = np.diff(ny, axis=1)[:-1, :].ravel()
    c = float(np.corrcoef(a, b)[0, 1]); return c < 0, c
def to_gl(n, name=''):
    gl, c = normal_is_gl(n); print(f'   normal {name}: curl corr {c:+.3f} ->', 'GL ok' if gl else 'DX, flipping green')
    if not gl: n = n.copy(); n[..., 1] = 1 - n[..., 1]
    return n
def normal_strength(n, k):
    v = n * 2 - 1; v[..., :2] *= k; v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6); return v * 0.5 + 0.5
def height_to_normal(h, strength=1.0):
    """h: 0..1 height, wraps. GL normals (+Y up => green increases toward the image top side of bumps)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    nx = -dx * strength; ny = dy * strength  # row index grows downward, v grows upward
    nz = np.ones_like(h); v = np.stack([nx, ny, nz], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True); return v * 0.5 + 0.5
def blend_normals(a, b, wb=1.0):
    va = a * 2 - 1; vb = b * 2 - 1
    v = np.stack([va[..., 0] + vb[..., 0] * wb, va[..., 1] + vb[..., 1] * wb, va[..., 2]], -1)
    v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6); return v * 0.5 + 0.5
def delight(col, strength=0.8, frac=0.18):
    """divide out large-scale luminance splotches (reduces visible repetition), col sRGB 0..1"""
    lin = s2l(col); L = lum(lin); big = blur(L, col.shape[0] * frac); m = L.mean()
    g = (m / np.maximum(big, 1e-4)) ** strength
    return l2s(lin * g[..., None])
def set_lum(col, target, sat=1.0, contrast=1.0, tint=None):
    lin = s2l(col); L = lum(lin); m = L.mean()
    if contrast != 1.0: lin = m * (lin / m) ** contrast if False else (lin - m) * contrast + m; lin = np.clip(lin, 0, None)
    if sat != 1.0: g = lum(lin)[..., None]; lin = np.clip(g + (lin - g) * sat, 0, None)
    if tint is not None: lin = lin * np.array(tint, dtype=np.float32)
    lin = lin * (target / max(lum(lin).mean(), 1e-5))
    return l2s(lin)
def noise(n, octaves=((4, 1.0), (8, 0.5), (16, 0.25)), seed=1):
    """tileable value noise 0..1"""
    rng = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); tot = 0
    for f, a in octaves:
        g = rng.random((f, f)).astype(np.float32)
        z = ndi.zoom(g, n / f, order=3, mode='grid-wrap', grid_mode=True); out += z[:n, :n] * a; tot += a
    out /= tot; return (out - out.min()) / (out.max() - out.min())
def save(arr, path, q=90, sub=0):
    a = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a, 'L' if a.ndim == 2 else 'RGB')
    im.save(path, quality=q, subsampling=sub, optimize=True)
def arm(ao, rough, metal):
    n = rough.shape[0]
    def ch(x): return np.full((n, n), x, np.float32) if np.isscalar(x) else x
    return np.stack([ch(ao), ch(rough), ch(metal)], -1)
def write_set(out, name, col, nrm, armv, size):
    col = resize(col, size); nrm = renorm(resize(nrm, size)); armv = resize(armv, size)
    save(col, f'{out}/{name}_col.jpg', 87, 2); save(nrm, f'{out}/{name}_nrm.jpg', 85, 0); save(armv, f'{out}/{name}_arm.jpg', 82, 2)
    L = lum(s2l(col)); sx, sy = seam_score(col)
    print(f'{name:14s} {size}px  lin-lum mean {L.mean():.3f} (p5 {np.percentile(L,5):.3f} p95 {np.percentile(L,95):.3f})  rough mean {armv[...,1].mean():.2f} metal {armv[...,2].mean():.2f}  seam x{sx:.2f} y{sy:.2f}  nrm.z {((nrm[...,2]*2-1)).mean():.3f}')
