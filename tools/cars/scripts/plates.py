# plates.py <project_root> [ids...]: render the license plate texture of every car in the manifest
#   -> public/drift/cars/<id>/plate.jpg (1024 x 512, a 12 x 6 in / 2:1 plate: the game's plate quad is 0.31 x 0.155 m)
# A realistic plate: plain reflective white sheeting with a faint pattern, the DRIFT WORLD logo (public/drift/art/logo.png,
# lettering in plate navy) centred along the top, the car's plate number (manifest `plate`, 7 characters) stamped and embossed, a
# registration sticker, four mounting bolts, rolled edges and a little road grime. Same image front and rear.
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import json, os, sys, hashlib, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import numpy as np

ROOT = sys.argv[1]; ONLY = sys.argv[2:]
CARS = os.path.join(ROOT, 'public', 'drift', 'cars')
FONT = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf'
FONT2 = '/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf'
W, H = 1024, 512
logo = Image.open(os.path.join(ROOT, 'public', 'drift', 'art', 'logo.png')).convert('RGBA')

def blur(a, r):
    a = np.asarray(a, np.float32); n = max(1, int(r * 3)); k = np.exp(-0.5 * (np.arange(-n, n + 1) / max(r, 1e-3)) ** 2); k /= k.sum()
    p = np.pad(a, ((n, n), (0, 0)), mode='edge'); a = sum(k[i] * p[i:i + a.shape[0]] for i in range(2 * n + 1))
    p = np.pad(a, ((0, 0), (n, n)), mode='edge'); return sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * n + 1))

def plate(number, seed):
    rnd = random.Random(seed); npr = np.random.default_rng(seed)
    # ---- height field: plate rim, the stamped characters, bolt holes
    hgt = Image.new('F', (W, H), 0.0); d = ImageDraw.Draw(hgt)
    d.rounded_rectangle((6, 6, W - 7, H - 7), 34, fill=1.0)                         # the blank
    d.rounded_rectangle((26, 26, W - 27, H - 27), 22, fill=0.55)                    # the raised rim around the face
    d.rounded_rectangle((34, 34, W - 35, H - 35), 18, fill=0.35)                    # the face
    txt = number.upper()
    f = ImageFont.truetype(FONT, 262)
    bb = d.textbbox((0, 0), txt, font=f); tw, th = bb[2] - bb[0], bb[3] - bb[1]
    sx = min(1.0, 740 / tw)
    tl = Image.new('F', (int(tw + 40), int(th + 80)), 0.0); ImageDraw.Draw(tl).text((20 - bb[0], 40 - bb[1]), txt, font=f, fill=1.0)
    tl = tl.resize((int(tl.width * sx), tl.height), Image.LANCZOS)
    ty = 168
    hgt_a = np.asarray(hgt).copy(); ta = np.asarray(tl)
    x0 = (W - tl.width) // 2; y0 = ty - 40 + 18
    hgt_a[y0:y0 + ta.shape[0], x0:x0 + ta.shape[1]] += 0.55 * ta
    hgt_a = blur(hgt_a, 2.2)
    bolts = [(162, 84), (W - 162, 84), (162, H - 62), (W - 162, H - 62)]
    # ---- colour
    yy, xx = np.mgrid[0:H, 0:W]
    base = np.zeros((H, W, 3), np.float32)
    sheet = np.array([0.95, 0.95, 0.93]) * (1 - 0.06 * (yy / H))[..., None]          # slightly darker toward the bottom
    pat = 0.012 * np.sin((xx + yy * 0.6) / 9.0) * np.sin((xx * 0.4 - yy) / 13.0)      # retro-reflective bead pattern
    base[:] = sheet + pat[..., None]
    # header band
    # characters: dark navy ink on the raised strokes
    ink = np.zeros((H, W), np.float32); ink[y0:y0 + ta.shape[0], x0:x0 + ta.shape[1]] = ta
    ink = blur(ink, 0.8)
    base = base * (1 - ink[..., None]) + np.array([0.08, 0.1, 0.17]) * ink[..., None]
    # rim: painted the band colour
    rim = (np.asarray(blur((np.asarray(hgt) > 0.5).astype(np.float32) - (np.asarray(hgt) > 0.9).astype(np.float32), 0.6)) > 0.5)
    base[rim] = base[rim] * 0.35 + np.array([0.07, 0.11, 0.2]) * 0.65
    # ---- emboss shading from the height field (light from the upper left)
    gy, gx = np.gradient(hgt_a)
    shade = 1.0 + (-gx * 0.9 - gy * 1.4) * 6.0
    img = np.clip(base * shade[..., None], 0, 1)
    out = Image.fromarray((img * 255).astype(np.uint8), 'RGB')
    # logo in the header band
    lg = logo.copy(); k = min(520 / lg.width, 66 / lg.height); lg = lg.resize((int(lg.width * k), int(lg.height * k)), Image.LANCZOS)
    la = np.asarray(lg).astype(np.float32); rgb = la[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1)
    grey = sat < 0.25                                   # the white lettering and the grey smoke -> plate navy (the red stripe stays red)
    rgb[grey] = np.array([24, 34, 64], np.float32) * (0.75 + 0.25 * (255 - mx[grey, None]) / 255)
    lg = Image.fromarray(np.concatenate([rgb, la[..., 3:]], -1).clip(0, 255).astype(np.uint8), 'RGBA')
    out.paste(lg, ((W - lg.width) // 2, 92 - lg.height // 2), lg)
    dr = ImageDraw.Draw(out)
    # registration sticker (top right) and the small print along the bottom
    sc = rnd.choice([(196, 34, 44), (232, 182, 28), (40, 120, 200), (40, 150, 80)])
    dr.rounded_rectangle((W - 142, 142, W - 58, 192), 6, fill=sc)
    f3 = ImageFont.truetype(FONT2, 34); dr.text((W - 100, 167), '%02d' % rnd.randint(24, 27), font=f3, fill=(250, 250, 248), anchor='mm')
    f4 = ImageFont.truetype(FONT2, 30); dr.text((W // 2, H - 64), 'SIDEWAYS SINCE 1983', font=f4, fill=(30, 42, 70), anchor='mm')
    # bolts: chrome heads with a cross slot and a dark ring
    for bx, by in bolts:
        dr.ellipse((bx - 21, by - 21, bx + 21, by + 21), fill=(40, 42, 46))
        for r, c in ((17, (150, 154, 160)), (13, (196, 200, 206)), (8, (226, 228, 232))): dr.ellipse((bx - r - 2, by - r - 2, bx + r - 2, by + r - 2), fill=c)
        dr.line((bx - 11, by, bx + 9, by), fill=(70, 72, 78), width=4); dr.line((bx - 1, by - 10, bx - 1, by + 10), fill=(70, 72, 78), width=4)
    # ---- wear: road grime from the edges and the bottom, a few scuffs, rust bleed under the bolts
    a = np.asarray(out).astype(np.float32) / 255
    noise = blur(npr.random((H, W)).astype(np.float32), 6); noise = (noise - noise.min()) / (noise.max() - noise.min() + 1e-6)
    edge = np.minimum.reduce([xx, W - xx, yy, H - yy]).astype(np.float32)
    grime = np.clip(1 - edge / 70, 0, 1) * 0.35 + np.clip((yy - H * 0.55) / H, 0, 1) * 0.35
    grime = grime * (0.5 + noise)
    for bx, by in bolts:
        rust = np.exp(-(((xx - bx) / 10) ** 2 + ((yy - by - 22) / 26) ** 2)) * (yy > by)
        grime = grime + rust * 0.5
    dirt = np.array([0.32, 0.27, 0.2])
    a = a * (1 - grime[..., None] * 0.45) + dirt * grime[..., None] * 0.45
    for _ in range(rnd.randint(4, 9)):
        x1, y1 = rnd.randint(60, W - 60), rnd.randint(140, H - 60); L = rnd.randint(20, 90); ang = rnd.uniform(-0.4, 0.4)
        n = np.clip(1 - np.abs((yy - y1) - np.tan(ang) * (xx - x1)) / 1.5, 0, 1) * ((xx > x1) & (xx < x1 + L))
        a = a * (1 - n[..., None] * 0.25) + n[..., None] * 0.25 * 0.85
    # outside the blank: transparent in spirit, a dark frame here (the plate quad is the plate)
    blank = np.asarray(blur((np.asarray(hgt) > 0.1).astype(np.float32), 1.0))
    a = a * blank[..., None] + np.array([0.06, 0.06, 0.07]) * (1 - blank[..., None])
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGB')

man = json.load(open(os.path.join(CARS, 'manifest.json')))
for c in man['cars']:
    if ONLY and c['id'] not in ONLY: continue
    num = c.get('plate')
    if not num: print('no plate number:', c['id']); continue
    seed = int(hashlib.sha1(c['id'].encode()).hexdigest()[:8], 16)
    p = os.path.join(CARS, c['id'], 'plate.jpg')
    plate(num, seed).save(p, quality=88, optimize=True)
    print('plate', c['id'], num, os.path.getsize(p))
