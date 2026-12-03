#!/usr/bin/env python3
# [cc] Coastal Cliffs sky (public/drift/art/sky_coast.jpg, 2048x1024 equirect, sun azimuth at the image centre).
# Built from the airfield's golden-hour photo (sky_airfield.jpg): the photo is re-projected so its horizon (row 596 of 1024,
# 15 deg below the image centre: the game showed its haze band as sky) sits on the real horizon, its sun is taken out (sky.js
# draws the sun disc where the light is: sunOverPano), and its colour is replaced by a golden-hour gradient matched to the
# mockup (gold at the horizon under the sun, peach, then muted lavender-blue by 20 deg), keeping the photo's clouds as detail.
#   python3 tools/env/scripts/build_coast_sky.py [gain]
import os, sys, numpy as np
from PIL import Image, ImageFilter
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
GAIN = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
src = np.asarray(Image.open(R + '/public/drift/art/sky_airfield.jpg').convert('RGB')).astype(np.float32) / 255
H, W = src.shape[:2]; HOR = 596 * H / 1024; SUNX = 1037 * W // 2048
# 1. the photo's sun out: a smooth bridge across the disc and its hot core
a = src.copy(); x = np.arange(W)
for r in range(int(HOR - 70 * H / 1024), int(HOR + 6)):
    l, rr = SUNX - 90, SUNX + 90
    line = a[r, l][None, :] + (a[r, rr] - a[r, l])[None, :] * ((x[l:rr] - l) / (rr - l))[:, None]
    w = np.exp(-((x[l:rr] - SUNX) / 46.0) ** 2)[:, None]
    a[r, l:rr] = a[r, l:rr] * (1 - w) + line * w
# 2. re-project: output elevation e (deg) -> source row
OH, OW = 1024, 2048
e = 90 - (np.arange(OH) + 0.5) / OH * 180
rows = np.where(e >= 0, HOR * (1 - np.clip(e / 90, 0, 1) ** 0.85), HOR + (-e / 90) * (H - HOR))
cols = (np.arange(OW) + 0.5) / OW * W + (SUNX - W / 2)
r0 = np.clip(np.floor(rows).astype(int), 0, H - 2); fr = (rows - r0)[:, None, None]
c0 = np.clip(np.floor(cols).astype(int), 0, W - 2); fc = (cols - c0)[None, :, None]
A = a[r0][:, c0]; B = a[r0][:, c0 + 1]; C = a[r0 + 1][:, c0]; D = a[r0 + 1][:, c0 + 1]
o = (A * (1 - fc) + B * fc) * (1 - fr) + (C * (1 - fc) + D * fc) * fr
# 3. cloud detail: the photo's luminance against a broad blur of itself
lum = (o ** 2.2 * [0.2126, 0.7152, 0.0722]).sum(2)
blur = np.asarray(Image.fromarray((np.clip(lum, 0, 1) * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(28))).astype(np.float32) / 255
lum8 = np.round(np.clip(lum, 0, 1) * 255) / 255
det = np.clip((lum8 + 0.004) / (blur + 0.004), 0.55, 1.9)
# 4. target gradient (display sRGB): away from the sun, and the warm boost toward it
E = [0, 3, 8, 12, 16, 22, 35, 60, 90]
BASE = np.array([(255, 170, 104), (252, 160, 112), (226, 140, 128), (190, 142, 158), (152, 146, 184), (128, 150, 196), (104, 130, 186), (80, 108, 170), (62, 88, 150)], np.float32) / 255   # tuned through the game's look curve to land on the mockup's colours
ee = np.clip(e, 0, 90)
base = np.stack([np.interp(ee, E, BASE[:, k]) for k in range(3)], 1)[:, None, :]
az = ((np.arange(OW) + 0.5) / OW - 0.5) * 360
wS = np.exp(-(az / 38.0) ** 2)[None, :, None] * np.exp(-ee / 14.0)[:, None, None]
warm = np.array([255, 222, 150], np.float32) / 255
tgt = base * (1 - wS) + warm * wS
tl = tgt ** 2.2 * GAIN * np.interp(ee, [0, 3, 8, 15, 23, 40, 90], [0.95, 0.8, 0.6, 0.45, 0.36, 0.32, 0.3])[:, None, None]   # the game lifts the photo x1.6 and the look curve brightens it: darker with height, as the mockup
# clouds: brighter where the photo has them, their lit faces warmed (pink-orange low, peach higher), a touch darker between
cl = np.clip(det - 1, 0, None)[..., None]
tl = tl * det[..., None] ** 1.1 + cl * np.array([0.30, 0.12, 0.07]) * np.exp(-ee / 22)[:, None, None] * GAIN
up = (e >= 0)[:, None, None]
below = (o ** 2.2) * 0.55 * GAIN   # below the horizon: the photo's haze, dimmed (only reflections and the ambient capture see it)
fade = np.clip(-e / 2.0, 0, 1)[:, None, None]
lin = np.where(up, tl, tl * (1 - fade) + below * fade)
out = np.clip(lin, 0, 1) ** (1 / 2.2)
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(R + '/public/drift/art/sky_coast.jpg', quality=92)
print('ok', out.shape, 'gain', GAIN)
