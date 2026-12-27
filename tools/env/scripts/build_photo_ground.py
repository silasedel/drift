"""[ground6] Photo-real ground sets from top-down pictures (tools/env/src_ground/<name>.webp): made to wrap (an offset copy blended in
along irregular seams), low-frequency light taken out, graded to the set they replace (same mean albedo, so every map's tint still holds),
with height / normal / AO / roughness derived from the picture. Run: python3 tools/env/scripts/build_photo_ground.py"""
import numpy as np, sys
from PIL import Image, ImageFilter
S = 'tools/env/src_ground/'; O = 'public/drift/tex/'
s2l = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
l2s = lambda a: np.where(np.clip(a, 0, 1) <= .0031308, np.clip(a, 0, 1) * 12.92, 1.055 * np.clip(a, 1e-6, 1) ** (1 / 2.4) - .055)
lum = lambda c: c @ np.array([.2126, .7152, .0722])
def blur(a, r):   # wrapping gaussian by FFT
    f = lambda x: np.fft.irfft2(np.fft.rfft2(x) * np.exp(-2 * (np.pi * r) ** 2 * (np.fft.fftfreq(x.shape[0])[:, None] ** 2 + np.fft.rfftfreq(x.shape[1])[None] ** 2)), x.shape)
    return f(a) if a.ndim == 2 else np.stack([f(a[..., k]) for k in range(a.shape[2])], -1)
def wrap(a, seed):
    """the borders replaced by the picture's own middle (offset half a tile): the cut follows noise plus where the two agree"""
    n = a.shape[0]; b = np.roll(a, (n // 2, n // 2), (0, 1)); rng = np.random.default_rng(seed)
    x = np.abs(np.linspace(-1, 1, n)); d = np.maximum(x[:, None], x[None]); nz = blur(rng.normal(size=(n, n)), n / 60); nz /= nz.std()
    # b is continuous over the border but has its own seam as a cross through the middle: a in the middle, b at the rim
    w = np.clip((d + nz * .035 - .8) / .05, 0, 1); w = w * w * (3 - 2 * w); w[(d > .97)] = 1; k = 1 / np.sqrt(w ** 2 + (1 - w) ** 2)
    m = a.mean((0, 1)); return m + (a * (1 - w[..., None]) + b * w[..., None] - m) * k[..., None]
def save(a, p, q): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=q, optimize=True, progressive=True, subsampling=2 if q < 92 else 0)
def tarmac(name='asphalt', src='asphalt_worn', n=2048, P=683, K=6, seed=5):
    """race / mountain tarmac: the scanned coarse aggregate of the worn set with its cracks left out: K crack-free 1.2 m squares of it, made to
    wrap and laid over each other in noise-shaped islands across the 4 m tile, so neither cracks nor a repeat show. Color, normal and ARM
    follow the same layout. Graded to the mean of the set it replaces"""
    rng = np.random.default_rng(seed); rd = lambda q: np.asarray(Image.open(O + src + '_' + q + '.jpg').convert('RGB'), np.float32) / 255
    C, N, A = s2l(rd('col')), rd('nrm') * 2 - 1, rd('arm'); L = lum(C); s0 = 620
    dk = blur((blur(L, 2) < L.mean() * .5).astype(np.float32), 6); cand = []
    for _ in range(900): y, x = rng.integers(0, n - s0, 2); cand.append((float((dk[y:y+s0, x:x+s0] > .22).mean()), y, x))
    cand.sort(); pick = []
    for c, y, x in cand:
        if all(abs(y - q[1]) + abs(x - q[2]) > 160 for q in pick): pick.append((c, y, x))
        if len(pick) == K: break
    print('crack share of the picked squares', [round(q[0], 4) for q in pick])
    F = np.stack([blur(rng.normal(size=(n, n)), 70) for _ in range(K)]); F /= F.std((1, 2), keepdims=True); W = np.exp(9 * (F - F.max(0))); W /= W.sum(0); G = 1 / np.sqrt((W ** 2).sum(0))[..., None]
    rs = lambda a: np.stack([np.asarray(Image.fromarray(a[..., k].astype(np.float32)).resize((P, P), Image.BICUBIC)) for k in range(3)], -1); out = [0, 0, 0]; mu = [C.mean((0, 1)), np.array([0, 0, 1.]), A.mean((0, 1))]
    yy, xx = np.mgrid[0:n, 0:n]
    for k, (_, y, x) in enumerate(pick):
        oy, ox = rng.integers(0, P, 2); iy, ix = (yy * P * 3 // n + oy) % P, (xx * P * 3 // n + ox) % P
        for q, M in enumerate((C, N, A)):
            t = wrap(rs(M[y:y+s0, x:x+s0]), seed + k); t = t - t.mean((0, 1)); out[q] = out[q] + t[iy, ix] * W[k][..., None]
    c, nn, a = [mu[q] + out[q] * G for q in range(3)]; ref = s2l(np.asarray(Image.open(REF + name + '_col.jpg').convert('RGB'), np.float32) / 255).mean((0, 1)); m = c.mean((0, 1)); l = lum(c)[..., None]
    lr = lum(m); c = np.maximum(c, .004); c = lr * (c / lr) ** 1.12; c = lum(c)[..., None] + (c - lum(c)[..., None]) * .8; c *= ref / c.mean((0, 1))
    nn /= np.linalg.norm(nn, axis=-1, keepdims=True); a[..., 1] = np.clip(a[..., 1] - a[..., 1].mean() + .8, 0, 1); a[..., 2] = 0
    save(l2s(c), O + name + '_col.jpg', 88); save(nn * .5 + .5, O + name + '_nrm.jpg', 88); save(a, O + name + '_arm.jpg', 86); print(name, 'mean', l2s(c.mean((0, 1))).round(3), 'std', l2s(c).std((0, 1)).round(3))
def build(src, name, px, sat, k_n, contrast, rough, hp=80, mean=None, warm=(1, 1, 1), h_out=True, seed=3, ao=.5):
    ref = s2l(np.asarray(Image.open(REF + name + '_col.jpg').convert('RGB'), np.float32) / 255).mean((0, 1)); ref_l = lum(ref)
    im = Image.open(S + src + '.webp').convert('RGB'); n = px; a = s2l(np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255)
    a = wrap(a, seed); L = lum(a)[..., None]; lo = blur(lum(a), n / 7)[..., None]; a = a / np.maximum(lo, 1e-3) * L.mean() ** 1 * (lo / L.mean()) ** .25
    L = lum(a)[..., None]; c = (L + (a - L) * sat); m = c.mean((0, 1)); c = np.maximum(0, m * (np.maximum(c, 1e-4) / m) ** contrast)
    tgt = ref if mean is None else np.array(mean); c = c * (lum(tgt) / lum(c.mean((0, 1)))) * np.array(warm); l = lum(c)
    h = l - blur(l, hp / 1024 * n); h = blur(h, .8) * .6 + blur(h, 2.2) * .9; h = np.clip(.5 + h / h.std() * .16, 0, 1)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)); dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)); N = np.stack([-dx * k_n, dy * k_n, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    A = np.clip(1 - np.maximum(0, blur(h, 6) - h) * ao * 2.2, 0, 1); R = np.clip(rough[0] + (h - .5) * rough[1], .05, 1)
    out = {'col': l2s(c), 'nrm': N * .5 + .5, 'arm': np.stack([A, R, np.zeros_like(A)], -1)}
    if h_out: out['h'] = h
    for q, v in out.items():
        save(v, O + name + '_' + q + '.jpg', 88 if q == 'nrm' else 86)
    print(name, 'mean', l2s(c.mean((0, 1))).round(3), 'std', l2s(c).std((0, 1)).round(3), 'nrm std', (N * .5 + .5).std((0, 1)).round(3))
REF = sys.argv[1] if len(sys.argv) > 1 else O
if __name__ == '__main__':
    if len(sys.argv) > 2: tarmac(); sys.exit()
    tarmac()
    build('meadow', 'grass', 1024, .9, 3.0, .9, (.86, -.1))
    build('dry', 'grass_dry', 1024, .9, 3.2, .9, (.88, -.1))
    build('leaves', 'forest_floor', 1024, .9, 3.0, .9, (.84, -.14))
