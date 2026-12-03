# Terrain layer sets for the layered ground shader (src/run/terrain.js, TERRAIN_PBR).
#   python3 build_ground.py <out_dir> [names...]
# Writes <name>_{col,nrm,arm,h}.jpg for the new sets and <name>_h.jpg (height, for height-blended layer transitions)
# for the sets that already exist in public/drift/tex. Copy the results into public/drift/tex and add the printed
# lines to TEX_SETS in src/drift/assets.js.
import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from texlib import *
OUT = sys.argv[1]; only = sys.argv[2:]
os.makedirs(OUT, exist_ok=True)
P = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
TEX = P + '/public/drift/tex/'
R11 = MOD + 'Roads/Road 11 - Dirt Road Forest Island Scene/textures/'
N = 1024
def want(n): return not only or n in only
LINES = []

def height_from_normal(nrm):
    """Frankot-Chellappa: integrate a (wrapping) GL normal map into a height field, 0..1."""
    v = nrm * 2 - 1; nz = np.maximum(v[..., 2], 0.15)
    p = -v[..., 0] / nz; q = v[..., 1] / nz               # dh/dx, dh/d(row) (row grows downward, green = up)
    n = nrm.shape[0]; fx = np.fft.fftfreq(n) * 2 * np.pi; wx, wy = np.meshgrid(fx, fx)
    d = wx * wx + wy * wy; d[0, 0] = 1
    H = (-1j * wx * np.fft.fft2(p) - 1j * wy * np.fft.fft2(q)) / d; H[0, 0] = 0
    h = np.real(np.fft.ifft2(H)); lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    return np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1).astype(np.float32)
def mix_height(nrm, col=None, ao=None, wl=0.25):
    h = height_from_normal(nrm)
    if col is not None:
        L = lum(s2l(col)); L = (L - L.min()) / max(L.max() - L.min(), 1e-6); hp = L - blur(L, 24)
        h = np.clip(h + hp * wl, 0, 1)
    if ao is not None: h = np.clip(h * (0.6 + 0.4 * ao), 0, 1)
    lo, hi = np.percentile(h, 1), np.percentile(h, 99); return np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
def emit(name, col, nrm, armv, h, tile, src, note=''):
    write_set(OUT, name, col, nrm, armv, N); save(resize(h, N), f'{OUT}/{name}_h.jpg', 86, 0)
    LINES.append(f"  {name}: {{ tile: {tile:g}, px: {N}, h: true }},   // {note}")
    json.dump({'tile': tile, 'size': N, 'source': src, 'note': note}, open(f'{OUT}/{name}.meta.json', 'w'))
def fixseam(col, nrm, armv, name, thresh=1.6, r=0.12):
    sx, sy = seam_score(col)
    if max(sx, sy) > thresh:
        axes = tuple(ax for ax, s in ((1, sx), (0, sy)) if s > thresh); print(f'   {name}: seam x{sx:.2f} y{sy:.2f} -> blend {axes}')
        col = make_tileable(col, r, axes); nrm = renorm(make_tileable(nrm, r, axes)); armv = make_tileable(armv, r, axes)
    return col, nrm, armv
def recolor(col, rgb_lin, keep=0.35):
    """move the mean colour of an albedo to rgb_lin (linear), keeping `keep` of its own chroma variation"""
    lin = s2l(col); m = lin.reshape(-1, 3).mean(0); L = lum(lin)[..., None]; t = np.array(rgb_lin, np.float32)
    out = (L / max(lum(m[None, None])[0, 0], 1e-5)) * t
    var = lin / np.maximum(L, 1e-5) - (m / max(lum(m[None, None])[0, 0], 1e-5))
    return l2s(np.clip(out * (1 + var * keep), 0, 1))

# ---------------------------------------------------------------- heights for the existing sets
for n in ['rock', 'rock_red', 'grass', 'grass_dry', 'dirt', 'gravel', 'sand', 'forest_floor', 'snow', 'concrete', 'concrete_wall']:
    if not want(n + '_h'): continue
    col = load(TEX + n + '_col.jpg', N); nrm = load(TEX + n + '_nrm.jpg', N); a = load(TEX + n + '_arm.jpg', N)
    h = mix_height(nrm, col if n not in ('snow', 'concrete', 'concrete_wall') else None, a[..., 0], 0.35 if n.startswith('grass') else 0.2)
    save(h, f'{OUT}/{n}_h.jpg', 86, 0); print(f'{n}_h  mean {h.mean():.2f}')

# ---------------------------------------------------------------- scree (talus under cliffs)
def broken():
    col = load(R11 + 'Broken Rocks Color.jpeg', N); nrm = to_gl(load(R11 + 'Broken Rocks Normal.jpeg', N), 'broken rocks'); r = load(R11 + 'Broken Rocks Roughness.jpeg', N).mean(-1)
    col, nrm, a = fixseam(col, nrm, arm(1.0, r, 0.0), 'scree')
    return delight(col, 0.8, 0.15), nrm, a[..., 1]
if want('scree') or want('scree_red'):
    col, nrm, r = broken(); nrm = normal_strength(nrm, 1.5); h = mix_height(nrm, col, None, 0.3)
    ao = np.clip(0.55 + 0.6 * h, 0, 1); r = np.clip(r * 0.6 + 0.4, 0.7, 0.98)
    if want('scree'):
        c = set_lum(col, 0.20, sat=0.55, contrast=1.1, tint=(1.0, 0.985, 0.96))
        emit('scree', c, nrm, arm(ao, r, 0.0), h, 3.0, 'Models/Roads/Road 11 - Dirt Road Forest Island Scene (Broken Rocks)', 'grey talus / broken rock under cliffs')
    if want('scree_red'):
        c = recolor(set_lum(col, 0.2, contrast=1.15), (0.36, 0.17, 0.095), 0.5)
        emit('scree_red', c, nrm, arm(ao, r, 0.0), h, 3.0, 'Broken Rocks (Road 11), recoloured to red sandstone', 'red sandstone talus / rubble')

# ---------------------------------------------------------------- verge dirt with dry tufts
if want('verge'):
    col = load(R11 + 'Ground Dirt Color.jpeg', N); nrm = to_gl(load(R11 + 'Ground Dirt Normal.jpeg', N), 'ground dirt'); r = load(R11 + 'Ground Dirt Roughness.jpeg', N).mean(-1)
    col, nrm, a = fixseam(col, nrm, arm(1.0, r, 0.0), 'verge'); col = delight(col, 0.85, 0.14)
    col = set_lum(col, 0.115, sat=0.9, contrast=1.1); nrm = normal_strength(nrm, 1.4); h = mix_height(nrm, col, None, 0.4)
    emit('verge', col, nrm, arm(np.clip(0.6 + 0.5 * h, 0, 1), np.clip(a[..., 1] * 0.5 + 0.5, 0.75, 1.0), 0.0), h, 3.0, 'Models/Roads/Road 11 - Dirt Road Forest Island Scene (Ground Dirt)', 'bare earth with dry tufts: verges, under trees')

# ---------------------------------------------------------------- pale shoulder gravel (has a scanned height)
if want('gravel_pale'):
    col = load(GROUND + 'gravel_col.jpg', N); nrm = load(GROUND + 'gravel_nrm.jpg', N); a = load(GROUND + 'gravel_arm.jpg', N); h = load(GROUND + 'gravel_h.jpg', N).mean(-1)
    # the scan is very smooth: add crushed-stone aggregate from the Poly Haven gravel so it reads at eye level
    gc = load(TEX + 'gravel_col.jpg', N); gn = load(TEX + 'gravel_nrm.jpg', N)
    hp = s2l(gc); hp = hp - blur(hp, 4.0); lin = np.clip(s2l(col) + hp * 1.1, 0, None)
    col = set_lum(l2s(lin), 0.27, sat=0.7, contrast=1.05, tint=(1.0, 0.985, 0.95)); nrm = blend_normals(normal_strength(nrm, 1.5), gn, 0.8)
    h = np.clip(h * 0.6 + height_from_normal(gn) * 0.4, 0, 1)
    emit('gravel_pale', col, nrm, arm(np.clip(a[..., 0] * 0.5 + 0.5, 0, 1), np.clip(a[..., 1], 0.78, 1.0), 0.0), h, 2.5, 'Models/Textures/Dirt 1 - Pale Gray Gravelly Dirt + Poly Haven gravel_floor aggregate (CC0)', 'pale crushed-stone road shoulder')

# ---------------------------------------------------------------- dry cracked earth (desert floor)
if want('earth_cracked') or want('concrete_cracked'):
    col = load(PBR + 'cracked_concrete_col.jpg', N); nrm = load(PBR + 'cracked_concrete_nrm.jpg', N); a = load(PBR + 'cracked_concrete_arm.jpg', N)
    col, nrm, a = fixseam(col, nrm, a, 'cracked'); col = delight(col, 0.6, 0.2)
    h = mix_height(nrm, None, a[..., 0])
    if want('earth_cracked'):
        sc = load(TEX + 'sand_col.jpg', N); hp = s2l(sc); hp = hp - blur(hp, 5.0)
        c = recolor(set_lum(col, 0.26, contrast=1.1), (0.40, 0.235, 0.14), 0.4); c = l2s(np.clip(s2l(c) + hp * 0.9, 0, 1))
        emit('earth_cracked', c, normal_strength(nrm, 1.3), arm(a[..., 0], np.clip(a[..., 1] * 0.4 + 0.58, 0.8, 1.0), 0.0), h, 3.5, 'Poly Haven cracked_concrete (CC0) recoloured to dry clay + coast_sand grain', 'sun-baked cracked clay pan')
    if want('concrete_cracked'):
        c = set_lum(col, 0.21, sat=0.35, contrast=1.05)
        emit('concrete_cracked', c, nrm, arm(a[..., 0], np.clip(a[..., 1], 0.6, 1.0), 0.0), h, 3.5, 'Poly Haven cracked_concrete (CC0)', 'old cracked apron concrete')

# ---------------------------------------------------------------- wind-rippled sand
if want('sand_ripple'):
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
    w1 = noise(N, ((3, 1.0), (6, 0.5)), 5) - 0.5; w2 = noise(N, ((5, 1.0), (11, 0.6)), 8) - 0.5
    ph = (yy * 22 + w1 * 2.6 + np.sin(xx * 2 * np.pi * 2 + w2 * 3) * 0.35) * 2 * np.pi
    rip = 0.5 + 0.5 * np.sin(ph); rip = rip ** 1.6                                   # sharp crests, wide troughs
    amp = np.clip(0.35 + 1.1 * noise(N, ((4, 1.0), (9, 0.5)), 21), 0, 1)            # ripples fade in and out
    sn = load(TEX + 'sand_nrm.jpg', N); sc = load(TEX + 'sand_col.jpg', N)
    grain = height_from_normal(sn)
    h = np.clip(rip * amp * 0.75 + grain * 0.25, 0, 1)
    nrm = blend_normals(height_to_normal(blur(h, 1.0), 9.0), sn, 0.55)
    lin = s2l(delight(sc, 0.9, 0.1)); lin = lin * (0.86 + 0.24 * rip * amp)[..., None]   # crests catch finer, paler grains
    col = set_lum(l2s(lin), 0.36, sat=0.9)
    emit('sand_ripple', col, nrm, arm(np.clip(0.75 + 0.3 * h, 0, 1), np.full((N, N), 0.9, np.float32), 0.0), h, 4.0, 'generated wind ripples + Poly Haven coast_sand_01 grain (CC0)', 'wind-rippled drift sand')

# ---------------------------------------------------------------- plowed, gritty roadside snow
if want('snow_dirty'):
    def billow(seed, octs):
        o = np.zeros((N, N), np.float32); t = 0
        for f, a in octs:
            o += (1 - np.abs(noise(N, ((f, 1.0),), seed + f) * 2 - 1)) * a; t += a
        return o / t
    clump = billow(3, ((6, 1.0), (13, 0.6), (29, 0.35), (61, 0.18)))
    clump = np.clip((clump - 0.45) * 2.2, 0, 1) ** 1.3                                 # thrown chunks standing on a packed base
    fine = noise(N, ((64, 1.0), (128, 0.6), (256, 0.4)), 17)
    h = np.clip(clump * 0.8 + fine * 0.2, 0, 1)
    nrm = height_to_normal(blur(h, 0.8), 14.0)
    gc = load(TEX + 'gravel_col.jpg', N); g = lum(s2l(gc)); g = (g - g.mean()) / g.std()
    grit = np.clip((noise(N, ((7, 1.0), (19, 0.7), (47, 0.4)), 31) - 0.42) * 2.6, 0, 1)   # where road spray / grit collected
    grit = np.clip(grit * (0.55 + 0.6 * (1 - clump)) + np.clip(-g - 0.9, 0, 1) * 0.5, 0, 1)
    speck = np.clip((noise(N, ((180, 1.0), (350, 0.8)), 43) - 0.74) * 9, 0, 1) * (0.4 + 0.6 * grit)
    snow = np.array([0.80, 0.82, 0.86], np.float32); dirt = np.array([0.20, 0.17, 0.14], np.float32); slush = np.array([0.46, 0.46, 0.47], np.float32)
    lin = snow[None, None] * (0.9 + 0.1 * h[..., None])
    lin = lin * (1 - grit[..., None] * 0.55) + slush[None, None] * grit[..., None] * 0.55
    lin = lin * (1 - speck[..., None] * 0.8) + dirt[None, None] * speck[..., None] * 0.8
    rough = np.clip(0.62 + 0.25 * grit - 0.12 * (1 - clump), 0.4, 0.95)
    emit('snow_dirty', l2s(lin), nrm, arm(np.clip(0.7 + 0.35 * h, 0, 1), rough, 0.0), h, 3.0, 'generated (plow-thrown clumps + road grit; grit pattern from Poly Haven gravel_floor)', 'plowed roadside snow, gritty and grey')

# ---------------------------------------------------------------- station hull plating
if want('hull'):
    rng = np.random.default_rng(11)
    M = 256                                               # px per metre (4 m tile)
    hgt = np.ones((N, N), np.float32); tone = np.zeros((N, N), np.float32); metal = np.zeros((N, N), np.float32); gloss = np.zeros((N, N), np.float32)
    seam = np.zeros((N, N), np.float32); bolts = np.zeros((N, N), np.float32); pid = np.zeros((N, N), np.float32)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    rows = [(0, 1.0), (1.0, 1.0), (2.0, 0.5), (2.5, 1.0), (3.5, 0.5)]
    for (y0, hh) in rows:
        x = 0.0; cuts = []
        while x < 4.0 - 0.01:
            w = float(rng.choice([1.0, 1.5, 2.0] if hh >= 1 else [2.0, 1.0, 4.0])); w = min(w, 4.0 - x) if x + w > 4.0 - 0.4 else w; cuts.append((x, w)); x += w
        off = rng.choice([0.0, 0.25, 0.5])
        for (x0, w) in cuts:
            px0 = ((x0 + off) * M) % N; pw = w * M; py0 = y0 * M; ph = hh * M
            dx = ((xx - px0) % N); inside = (dx < pw) & (yy >= py0) & (yy < py0 + ph)
            ex = np.minimum(dx, pw - dx); ey = np.minimum(yy - py0, py0 + ph - yy); e = np.minimum(ex, ey)
            t = rng.normal(0, 1); k = rng.random()
            tone[inside] = t; pid[inside] = k
            gloss[inside] = rng.random()
            s = np.clip(1 - e / 2.2, 0, 1)                                           # 1.7 cm joint
            seam = np.where(inside, np.maximum(seam, s), seam)
            bev = np.clip(e / 7.0, 0, 1); hgt = np.where(inside, np.minimum(hgt, 0.25 + 0.75 * bev * bev * (3 - 2 * bev)), hgt)
            # recessed fasteners along the long edges, 8 cm in, every ~25 cm
            nb = max(2, int(round(w / 0.25))); r = 2.6
            for by in (py0 + 0.08 * M, py0 + ph - 0.08 * M):
                for i in range(nb):
                    bx = (px0 + (i + 0.5) * pw / nb) % N
                    ddx = np.minimum(np.abs(xx - bx), N - np.abs(xx - bx)); d = np.hypot(ddx, yy - by)
                    bolts = np.maximum(bolts, np.clip(1.6 - d / r, 0, 1) * inside)
            if k > 0.86:                                                             # the odd bare-metal service plate
                metal[inside] = 0.85
    scratch = np.zeros((N, N), np.float32)
    for i in range(140):
        x, y = rng.random(2) * N; a = rng.normal(0.2, 0.5); L = int(40 + rng.random() * 220)
        for s in range(L): scratch[int(y + np.sin(a) * s) % N, int(x + np.cos(a) * s) % N] = 0.5 + 0.5 * rng.random()
    scratch = blur(scratch, 0.6)
    micro = noise(N, ((128, 1.0), (256, 0.7), (400, 0.5)), 5); cloud = noise(N, ((3, 1.0), (7, 0.6), (15, 0.35)), 9)
    grime = np.clip(blur(seam, 5.0) * 2.4, 0, 1) * (0.4 + 0.8 * noise(N, ((9, 1.0), (23, 0.6)), 13))        # dirt creeping out of the joints
    streak = np.clip(blur(np.roll(seam, 9, 0) * (noise(N, ((90, 1.0),), 71)[None, 0, :] > 0.6), (7.0, 0.8)) * 5, 0, 1)   # run-off under the horizontal joints
    base = np.array([0.56, 0.575, 0.60], np.float32)
    lin = base[None, None] * (1 + tone[..., None] * 0.045) * (0.93 + 0.14 * cloud[..., None]) * (0.97 + 0.06 * micro[..., None])
    warm = (pid > 0.55) & (pid < 0.70); lin[warm] *= np.array([1.03, 1.0, 0.95], np.float32)             # some tiles from another batch
    bare = metal > 0.5; lin[bare] = np.array([0.42, 0.43, 0.45], np.float32) * (0.9 + 0.2 * micro[bare, None])
    lin = lin * (1 - grime[..., None] * 0.30) * (1 - streak[..., None] * 0.12)
    lin = lin * (1 - seam[..., None] * 0.86) + np.array([0.035, 0.035, 0.04], np.float32) * seam[..., None] * 0.86
    lin = lin * (1 - bolts[..., None] * 0.55) + np.array([0.30, 0.31, 0.33], np.float32) * bolts[..., None] * 0.55
    lin = lin * (1 + scratch[..., None] * 0.10)
    h = np.clip(hgt - bolts * 0.25 + (micro - 0.5) * 0.03 - scratch * 0.04, 0, 1)
    nrm = blend_normals(height_to_normal(blur(h, 0.7), 10.0), height_to_normal(micro, 1.2), 1.0)
    rough = np.clip(0.36 + gloss * 0.16 + cloud * 0.12 + grime * 0.3 + scratch * 0.18 - bare * 0.08, 0.2, 0.95); rough = np.where(seam > 0.5, 0.85, rough)
    metalv = np.clip(np.maximum(metal, bolts * 0.9), 0, 1) * (1 - np.clip(seam * 2, 0, 1))
    ao = np.clip(1 - seam * 0.75 - blur(seam, 3.0) * 0.7 - bolts * 0.3, 0.15, 1)
    emit('hull', l2s(lin), nrm, arm(ao, rough, metalv), h, 4.0, 'generated: ceramic-coated hull plates, joints, recessed fasteners, bare service plates', 'pale station hull plating (4 m tile, 256 px/m)')

print('\n'.join(LINES))
