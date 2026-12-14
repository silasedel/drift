# [env2] Surface upgrades: Poly Haven CC0 scans (https://polyhaven.com/a/<id>, 2K JPG) turned into the game's
# <name>_{col,nrm,arm}[_h].jpg sets (albedo sRGB, OpenGL normal, AO / roughness / metal).
#   python3 tools/env/scripts/build_env2_tex.py <src_dir> <out_dir> [set ...]
# <src_dir>/ph_<id>/<id>_{diff,nor_gl,arm,disp}_2k.jpg as downloaded from the Poly Haven API.
# A scan covers 2 m; the game's sets are authored for 4 m (asphalt) so four differently-shifted copies are quilted into one
# 4 m tile with feathered seams (the aggregate never repeats inside a tile), then the tile is graded to the old set's
# mean albedo / roughness so the per-map tuning (roadTone, wear, gloss) still holds.
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from texlib import load, s2l, l2s, lum, blur, renorm, resize

def save(a, p, q=90):
    a = np.clip(a, 0, 1)
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(p, quality=q, optimize=True, progressive=True, subsampling=0 if q >= 92 else 2)

def quilt(maps, seed, n=None, feather=0.09, mirror=False):
    """maps: [col, nrm, arm, (disp)] of one tileable N x N scan. Returns each as a 2n x 2n tile (n = quadrant size in source
    pixels, default N) of four randomly shifted / mirrored reads of the scan. Every quadrant reads continuous source
    coordinates through its own seams (the scan wraps seamlessly), and the seams, the tile's wrap included, are cross-faded
    over `feather` of n. Every map gets the same layout so they stay registered."""
    rng = np.random.default_rng(seed); N = maps[0].shape[0]; n = n or N; f = max(8, int(n * feather))
    lay = [(int(rng.integers(N)), int(rng.integers(N)), int(rng.integers(2))) for _ in range(4)]
    if not mirror: lay = [(oy, ox, 0) for oy, ox, _ in lay]   # [env3] no mirrored copies: a mirrored scan's aggregate is lit the other way (one darker square in four under a low sun)
    sm = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))
    x = np.arange(2 * n) + 0.5
    w = np.where(x < 0.5 * n, 1 - sm((x + f / 2) / f), np.where(x < 1.5 * n, sm((x - (n - f / 2)) / f), 1 - sm((x - (2 * n - f / 2)) / f)))
    c0 = np.where(x > 1.5 * n, x - 2 * n, x).astype(int); c1 = np.where(x < 0.5 * n, x + 2 * n, x).astype(int)   # first / second half coordinates
    res = []
    for mi, m in enumerate(maps):
        Q = []
        for k, (oy, ox, fl) in enumerate(lay):
            ry = c0 if k < 2 else c1; rx = c0 if k % 2 == 0 else c1
            xx = (rx + ox) % N
            if fl: xx = (N - 1 - xx)
            t = m[((ry + oy) % N)[:, None], xx[None, :]]
            if fl and mi == 1: t = t.copy(); t[..., 0] = 1 - t[..., 0]   # mirrored normal map: flip X
            Q.append(t)
        ex = (lambda v: v[None, :, None]) if m.ndim == 3 else (lambda v: v[None, :])
        ey = (lambda v: v[:, None, None]) if m.ndim == 3 else (lambda v: v[:, None])
        top = Q[0] * (1 - ex(w)) + Q[1] * ex(w); bot = Q[2] * (1 - ex(w)) + Q[3] * ex(w)
        # [env3] variance-preserving cross-fade: two unrelated reads averaged lose up to 1/sqrt(2) of their detail at the seam,
        # which drew a faint grid of smoother lines every 2 m; the detail is scaled back up across the fade
        k = 1 / np.sqrt((1 - w) ** 2 + w ** 2); M = m.reshape(-1, m.shape[-1]).mean(0) if m.ndim == 3 else m.mean()
        res.append(M + (top * (1 - ey(w)) + bot * ey(w) - M) * ex(k) * ey(k))
    return res

def grade(col_lin, target_mean, sat=0.35, warm=(1.0, 1.0, 1.0)):
    L = lum(col_lin)[..., None]
    c = L + (col_lin - L) * sat
    c = c * np.array(warm, np.float32)
    return c * (target_mean / max(1e-6, float(lum(c).mean())))

def build(src, out, name, pid, ref_name, ref_dir, px=2048, metres=2.0, tile=4.0, sat=0.35, warm=(1, 1, 1), rough_add=0.0, rough_mul=1.0, nrm_k=1.0, seed=7, quad=True, macro=0.0, flat=True):
    d = os.path.join(src, 'ph_' + pid)
    col = s2l(load(f'{d}/{pid}_diff_2k.jpg')); nrm = load(f'{d}/{pid}_nor_gl_2k.jpg'); arm = load(f'{d}/{pid}_arm_2k.jpg')
    disp = load(f'{d}/{pid}_disp_2k.jpg', mode='L') if os.path.exists(f'{d}/{pid}_disp_2k.jpg') else None
    N = col.shape[0]
    if flat:   # [env3] the scans' low-frequency tilt (the slab the scan was shot on is not level: a whole-scan slope in the normal
        # map and the height) taken out before quilting; shifted and mirrored copies of a tilted scan stepped into a 2 m
        # checkerboard of light and dark squares on the road under a low sun
        sig = N / 40   # ~5 cm on a 2 m scan: the aggregate stays, the slab's undulation goes
        v = nrm * 2 - 1
        for ch in (0, 1): v[..., ch] = v[..., ch] - blur(v[..., ch], sig)
        nrm = renorm(v * 0.5 + 0.5)
        if disp is not None: disp = np.clip(disp - blur(disp, sig) + float(disp.mean()), 0, 1)
    maps = [col, nrm, arm] + ([disp] if disp is not None else [])
    if quad: maps = quilt(maps, seed, n=int(round(N * (tile / 2) / metres)))   # each quadrant = half the tile in metres
    col, nrm, arm = maps[0], renorm(maps[1]), maps[2]; disp = maps[3] if len(maps) > 3 else None
    ref = s2l(load(f'{ref_dir}/{ref_name}_col.jpg', 512)); refm = float(lum(ref).mean())
    refa = load(f'{ref_dir}/{ref_name}_arm.jpg', 512); refr = float(refa[..., 1].mean())
    col = grade(col, refm, sat, warm)
    if macro > 0:   # a soft tonal drift inside the tile (resurfacing, oil), periodic
        rng = np.random.default_rng(seed + 1); n = rng.random(col.shape[:2]).astype(np.float32); n = blur(n, col.shape[0] / 10); n = (n - n.mean()) / (n.std() + 1e-6)
        col = col * (1 + macro * n[..., None])
    if nrm_k != 1.0:
        v = nrm * 2 - 1; v[..., :2] *= nrm_k; nrm = renorm(v * 0.5 + 0.5)
    r = arm[..., 1] * rough_mul + rough_add; r = r + (refr - float(r.mean())) * 0.5   # half-way to the old set's mean roughness
    arm = np.stack([arm[..., 0], np.clip(r, 0.05, 1), np.zeros_like(r)], -1)
    os.makedirs(out, exist_ok=True)
    save(resize(l2s(col), px), f'{out}/{name}_col.jpg', 92)
    save(resize(nrm, px), f'{out}/{name}_nrm.jpg', 92)
    save(resize(arm, px), f'{out}/{name}_arm.jpg', 88)
    if disp is not None: save(resize(disp, px // 2), f'{out}/{name}_h.jpg', 88)
    print(name, '<-', pid, 'mean lum', round(float(lum(col).mean()), 4), 'ref', round(refm, 4), 'rough', round(float(arm[..., 1].mean()), 3), 'ref', round(refr, 3))

if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]; which = sys.argv[3:]
    REF = os.environ.get('REF_DIR') or os.path.join(os.path.dirname(__file__), '../../../public/drift/tex')   # REF_DIR: the original sets once the new ones are installed
    JOBS = {
        # clean dark tarmac (circuits, mountain roads): Poly Haven asphalt_pit_lane, near-neutral, quilted 2 m -> 4 m
        'asphalt': dict(pid='asphalt_pit_lane', metres=2.0, ref_name='asphalt', sat=0.2, warm=(1.0, 0.995, 0.99), nrm_k=2.0),
        # worn grey road (public roads): Poly Haven asphalt_02 (3 m scan), its cracks no longer in a 4 m grid: four shifted reads per tile
        'asphalt_worn': dict(pid='asphalt_02', metres=3.0, ref_name='asphalt_worn', sat=0.5, warm=(1.0, 1.0, 1.0), seed=11),
    }
    for k, j in JOBS.items():
        if which and k not in which: continue
        build(src, out, k, ref_dir=REF, **j)
