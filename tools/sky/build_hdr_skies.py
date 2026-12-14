# [pr2] Real HDRI skies per map: Poly Haven "pure sky" HDRIs (CC0, https://polyhaven.com) -> what the game ships per sky:
#   <id>.json        the sun (elevation, its irradiance and colour, measured by removing the disc from the HDRI), the sky's
#                    horizontal irradiance, the light map's log range and the display gain
#   <id>_light.jpg   2048 px wide, sun removed, rows from the zenith to 6 deg below the horizon, each channel log2-encoded over
#                    [lo, hi] (8 bit, 4:4:4): the image-based lighting (PMREM) source, decoded in the env shader (sky.js)
#   <id>_4k.jpg / <id>_2k.jpg   the visible sky, sun disc removed (the sky shader draws its own), gamma 2.2 over the display
#                    gain, below the horizon the horizon's own colour
# The sun is rolled to the centre column (the game turns the photo so its centre faces env.sunDir).
#   python3 -P tools/sky/build_hdr_skies.py <dir with <name>.hdr 4k files> public/drift/sky name1 name2 ...
import sys, os, json, numpy as np, cv2
src, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(out, exist_ok=True)
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)

def dirs(H, W):
    v = (np.arange(H) + 0.5) / H; el = (0.5 - v) * np.pi
    u = (np.arange(W) + 0.5) / W; az = (u - 0.5) * 2 * np.pi
    d = np.empty((H, W, 3), np.float32)
    d[..., 0] = np.cos(el)[:, None] * np.sin(az)[None, :]; d[..., 1] = np.sin(el)[:, None]; d[..., 2] = -np.cos(el)[:, None] * np.cos(az)[None, :]
    dO = (np.cos(el) * (np.pi / H) * (2 * np.pi / W)).astype(np.float32)
    return d, dO, el

for name in names:
    img = cv2.imread(os.path.join(src, name + '.hdr'), cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)[:, :, ::-1].astype(np.float32).copy()
    H, W, _ = img.shape
    L = img @ LUM
    # the sun: brightest pixel above the horizon, rolled to the centre column
    i = np.unravel_index(np.argmax(L[: H // 2 + 4]), L.shape)
    shift = W // 2 - i[1]; img = np.roll(img, shift, axis=1); L = np.roll(L, shift, axis=1)
    d, dO, el = dirs(H, W)
    sd = d[i[0], W // 2]
    cosang = d @ sd
    # the disc and its lens glare: out to where a low percentile of each 0.2 deg ring round the sun falls under 3x its level at
    # 6 deg (thin starburst spikes do not count); for the light map those pixels take the sky just outside them (a flat
    # patch: the PMREM blur hides it), the sun itself is the directional light. The visible sky keeps the photo's own sun.
    r = np.degrees(np.arccos(np.clip(cosang, -1, 1)))
    sel = r < 8; rb = (r[sel] / 0.2).astype(int); lp = L[sel]
    pl = np.array([np.percentile(lp[rb == k], 30) if (rb == k).sum() > 8 else 0 for k in range(40)])
    ref = pl[30]; core = 3
    while core < 20 and pl[core] > 3 * ref: core += 1
    rcore = core * 0.2 + 0.3
    mask = r < rcore
    ringm = (r >= rcore) & (r < rcore + 1.0)
    clean = img.copy(); clean[mask] = np.median(img[ringm], axis=0)
    ex = np.clip(img - clean, 0, None) * mask[..., None]
    Esun = (ex * dO[:, None, None]).reshape(-1, 3).sum(0)
    w = (ex @ LUM) * dO[:, None]
    sdir = (d * w[..., None]).reshape(-1, 3).sum(0); sdir /= np.linalg.norm(sdir)
    sunEl = float(np.degrees(np.arcsin(sdir[1]))); sunAz = float(np.degrees(np.arctan2(sdir[0], -sdir[2])))   # azimuth left over off the centre column
    up = np.clip(d[..., 1], 0, None)
    EskyH = (clean * (up * dO[:, None])[..., None]).reshape(-1, 3).sum(0)
    cosz = max(sdir[1], 0)
    # sun disc size (deg): radius of the mask area
    rad = float(rcore)
    # ---- light map: zenith .. -6 deg, 2048 wide, area-averaged, log2 per channel
    rows = int(round(H * (0.5 + 6 / 180)))
    lw = 2048; lh = int(round(rows * lw / W))
    lm = cv2.resize(clean[:rows], (lw, lh), interpolation=cv2.INTER_AREA)
    lg = np.log2(np.maximum(lm, 1e-6))
    lo = float(np.floor(np.percentile(lg.min(-1), 0.05) * 2) / 2 - 0.25); hi = float(np.ceil(lg.max() * 2) / 2 + 0.25)
    lo = max(lo, hi - 15)
    enc = np.clip((lg - lo) / (hi - lo), 0, 1)
    rng = np.random.default_rng(1); enc = enc + (rng.random(enc.shape, np.float32) - 0.5) / 255   # dither: no banding steps in the sky gradient
    q = np.clip(np.round(enc * 255), 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.join(out, name + '_light.jpg'), q[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 94, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
    # ---- display: gain so the brightest 0.1 % of the sky (sun removed) sits at 1
    skyL = clean[: H // 2] @ LUM
    gain = float(0.98 / np.percentile(skyL, 99.9))
    disp = img * gain
    disp = np.where(disp > 0.8, 0.8 + 0.2 * np.tanh((disp - 0.8) / 0.2), disp)   # soft shoulder into white (the sun, cloud rims)
    hz0, hz1 = int(H * (0.5 - 2.0 / 180)), int(H * (0.5 - 0.4 / 180))
    hzc = cv2.GaussianBlur(disp[hz0:hz1].mean(0)[None], (0, 0), sigmaX=W / 180 * 3)[0]   # each column's horizon colour, blurred over ~3 deg
    hzm = hzc.mean(0)
    for y in range(H // 2, H):
        e = (y + 0.5) / H - 0.5; t = min(1.0, e * 180 / 20)
        disp[y] = (hzc * (1 - t) + hzm * t) * (1 - 0.35 * t * t)
    # blend the last half degree into it (the photo's own horizon band stays)
    dv = np.clip(disp, 0, 1) ** (1 / 2.2)
    for size, tag, qq in ((4096, '4k', 88), (2048, '2k', 90)):
        im = cv2.resize(dv, (size, size // 2), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(out, f'{name}_{tag}.jpg'), np.clip(np.round(im * 255), 0, 255).astype(np.uint8)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, qq, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
    meta = dict(name=name, source=f'https://polyhaven.com/a/{name}', license='CC0', sunEl=round(sunEl, 3), sunAz=round(sunAz, 3), sunRadius=round(rad, 3),
                Esun=[round(float(x), 5) for x in Esun], EskyH=[round(float(x), 5) for x in EskyH], keyFill=round(float((Esun @ LUM) * cosz / max(EskyH @ LUM, 1e-9)), 3),
                light=dict(w=lw, h=lh, lo=round(lo, 3), hi=round(hi, 3), elMin=-6), display=dict(gain=round(gain, 6), gamma=2.2))
    json.dump(meta, open(os.path.join(out, name + '.json'), 'w'), indent=1)
    print(name, json.dumps(meta))
