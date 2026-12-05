#!/usr/bin/env python3
# [ring2] THE RING's deck and wall texture sets, composed from CC0 ambientCG scans (MetalPlates013: worn steel with rust
# streaks; Concrete034) plus generated plate layout, seams, paint, hazard stripes, grates, oil and tire marks.
#   python3 -I tools/env/scripts/build_ring_tex.py <downloads dir> <project root>
# Writes public/drift/tex/ringdeck_{col,nrm,arm}.jpg (2048 px = 16 m: 4 x 4 plates, some doubled) and
# ringwall_{col,nrm,arm}.jpg (2048 px = 12 m of painted wall plating). arm = R ambient occlusion, G roughness, B metalness.
import sys, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, root = sys.argv[1], sys.argv[2]
out = os.path.join(root, 'public/drift/tex')
S = 2048
rng = random.Random(7)

def load(name, kind, size=S // 4, mode='RGB'):
    p = os.path.join(src, name, f'{name}_2K-JPG_{kind}.jpg')
    return Image.open(p).convert(mode).resize((size, size), Image.LANCZOS)

def tile(img, n):
    w = img.width; o = Image.new(img.mode, (w * n, w * n))
    for j in range(n):
        for i in range(n): o.paste(img, (i * w, j * w))
    return o

def normal_from_height(h, strength):
    a = np.asarray(h, dtype=np.float32) / 255.0
    dx = (np.roll(a, -1, 1) - np.roll(a, 1, 1)) * strength
    dy = (np.roll(a, -1, 0) - np.roll(a, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(a)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n

def blend_normals(base, detail):   # both decoded [-1, 1] arrays (whiteout blend)
    n = np.stack([base[..., 0] + detail[..., 0], base[..., 1] + detail[..., 1], base[..., 2] * detail[..., 2]], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)

def decode(img):
    return np.asarray(img, dtype=np.float32) / 127.5 - 1.0

def encode(n):
    return Image.fromarray(np.clip((n + 1) * 127.5, 0, 255).astype(np.uint8))

# ------------------------------------------------------------------------------------------------ deck (16 m tile)
def deck():
    q = S // 4
    base = tile(load('MetalPlates013', 'Color'), 4)
    rough = tile(load('MetalPlates013', 'Roughness', mode='L'), 4)
    metal = tile(load('MetalPlates013', 'Metalness', mode='L'), 4)
    ao = tile(load('MetalPlates013', 'AmbientOcclusion', mode='L'), 4)
    nrm = decode(tile(load('MetalPlates013', 'NormalGL'), 4))
    b = np.asarray(base, dtype=np.float32)
    # the scan is a bright worn steel: knock it back toward a dark gunmetal deck, keep its rust and wear
    lum = b.mean(-1, keepdims=True)
    b = (b - lum) * 0.65 + lum * 0.62
    col = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8))
    paint = Image.new('L', (S, S), 0)          # where the deck paint covers the bare metal
    pd, cd = ImageDraw.Draw(paint), ImageDraw.Draw(col)
    hgt = Image.new('L', (S, S), 140); hd = ImageDraw.Draw(hgt)
    rd, rr = ImageDraw.Draw(rough), ImageDraw.Draw(metal)
    rects = []
    # v4: big 8 m plates (2 x 2 per 16 m tile), a few split into two 4 x 8 m halves; close tones, so it reads as a deck
    for j in range(2):
        for i in range(2):
            x, y, Q = i * 2 * q, j * 2 * q, 2 * q
            if rng.random() < 0.4: rects += [(x, y, Q, q), (x, y + q, Q, q)] if rng.random() < 0.5 else [(x, y, q, Q), (x + q, y, q, Q)]
            else: rects.append((x, y, Q, Q))
    tones = [(94, 97, 102), (100, 102, 106), (90, 93, 99), (102, 101, 99), (96, 99, 104)]
    for (x, y, w, h) in rects:
        t = tones[rng.randrange(len(tones))]
        # painted plate, worn through along its edges and where the wheels run
        m = Image.new('L', (w, h), 0); md = ImageDraw.Draw(m); md.rectangle([14, 14, w - 14, h - 14], fill=255)
        m = m.filter(ImageFilter.GaussianBlur(9))                       # paint thins toward the seams
        noise = Image.effect_noise((w // 12, h // 12), 60).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(3))
        mm = np.clip((np.asarray(m, np.float32) + (np.asarray(noise, np.float32) - 128) * 1.1 - 10) * 2.2, 0, 255)
        for _ in range(rng.randrange(0, 3)):                             # a scuffed patch where something was dragged
            sx, sy, sr = rng.random() * w, rng.random() * h, 20 + rng.random() * 60; yy, xx = np.mgrid[0:h, 0:w]
            mm *= np.clip(((xx - sx) ** 2 + ((yy - sy) * 2.2) ** 2) ** 0.5 / sr, 0.25, 1.0)
        mm *= 0.94
        paint.paste(Image.fromarray(mm.astype(np.uint8)), (x, y))
        layer = Image.new('RGB', (w, h), t)
        col.paste(Image.composite(layer, col.crop((x, y, x + w, y + h)), Image.fromarray(mm.astype(np.uint8))), (x, y))
        # seams: a recessed gap, a dark line, a lit chamfer
        hd.rectangle([x, y, x + w - 1, y + h - 1], outline=70, width=5)
        cd.rectangle([x + 1, y + 1, x + w - 2, y + h - 2], outline=(60, 62, 66), width=3)
        cd.rectangle([x + 5, y + 5, x + w - 6, y + h - 6], outline=(118, 120, 124), width=1)
        for bx, by in [(x + 22, y + 22), (x + w - 22, y + 22), (x + 22, y + h - 22), (x + w - 22, y + h - 22)]:
            cd.ellipse([bx - 6, by - 6, bx + 6, by + 6], fill=(60, 62, 66)); hd.ellipse([bx - 6, by - 6, bx + 6, by + 6], fill=190)
        r = rng.random()
        if r < 0.06:      # a grate plate
            gx, gy, gw, gh = x + 60, y + 60, w - 120, h - 120
            cd.rectangle([gx, gy, gx + gw, gy + gh], fill=(18, 19, 21)); hd.rectangle([gx, gy, gx + gw, gy + gh], fill=30)
            for yy in range(gy + 8, gy + gh - 4, 22):
                cd.rectangle([gx + 4, yy, gx + gw - 4, yy + 9], fill=(70, 72, 76)); hd.rectangle([gx + 4, yy, gx + gw - 4, yy + 9], fill=150)
            rd.rectangle([gx, gy, gx + gw, gy + gh], fill=150); rr.rectangle([gx, gy, gx + gw, gy + gh], fill=200)
        elif r < 0.22:    # scuffed hazard stripes along one edge
            e = rng.randrange(4); hz = Image.new('RGB', (w, h), (0, 0, 0)); hzd = ImageDraw.Draw(hz)
            for k in range(-h, w + h, 64): hzd.polygon([(k, 0), (k + 32, 0), (k + 32 - h, h), (k - h, h)], fill=(196, 150, 30))
            band = [(0, 0, w, 70), (0, h - 70, w, h), (0, 0, 70, h), (w - 70, 0, w, h)][e]
            bm = Image.new('L', (w, h), 0); ImageDraw.Draw(bm).rectangle(band, fill=255)
            wear = Image.effect_noise((w, h), 120).filter(ImageFilter.GaussianBlur(2))
            bm = Image.fromarray(np.minimum(np.asarray(bm, np.float32), np.clip((np.asarray(wear, np.float32) - 70) * 4, 0, 255)).astype(np.uint8))
            col.paste(Image.composite(hz, col.crop((x, y, x + w, y + h)), bm), (x, y))
        elif r < 0.34:    # a painted panel number
            cd.text((x + 40, y + h - 120), str(rng.randrange(10, 99)), fill=(170, 172, 168), font_size=80)
    # oil and tire marks, drips: dark, a little glossy
    stain = Image.new('L', (S, S), 0); sd = ImageDraw.Draw(stain)
    for _ in range(18):   # oil: clusters of drops and smears
        cx, cy = rng.random() * S, rng.random() * S
        for _ in range(rng.randrange(3, 12)):
            px, py, rad = cx + rng.gauss(0, 40), cy + rng.gauss(0, 40), 4 + rng.random() ** 2 * 40
            sd.ellipse([px - rad, py - rad * (0.4 + rng.random() * 0.6), px + rad, py + rad * (0.4 + rng.random() * 0.6)], fill=int(50 + rng.random() * 110))
    for _ in range(9):   # tire arcs
        cx, cy, rad = rng.random() * S, rng.random() * S, 300 + rng.random() * 700; a0 = rng.random() * 360
        for off in (0, 34):
            sd.arc([cx - rad - off, cy - rad - off, cx + rad + off, cy + rad + off], a0, a0 + 40 + rng.random() * 50, fill=int(70 + rng.random() * 60), width=14)
    stain = stain.filter(ImageFilter.GaussianBlur(6))
    st = np.asarray(stain, np.float32)[..., None] / 255.0
    c = np.asarray(col, np.float32) * (1 - 0.55 * st)
    col = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))
    rough = Image.fromarray(np.clip(np.asarray(rough, np.float32) * 0.85 + 30 - st[..., 0] * 70 + np.asarray(paint, np.float32) * 0.1, 30, 255).astype(np.uint8))
    metal = Image.fromarray(np.clip(np.asarray(metal, np.float32) * (1 - np.asarray(paint, np.float32) / 255 * 0.85), 0, 255).astype(np.uint8))
    n = blend_normals(normal_from_height(hgt.filter(ImageFilter.GaussianBlur(1.5)), 9.0), nrm * np.array([0.7, 0.7, 1.0]))
    arm = Image.merge('RGB', (ao, rough, metal))
    col.save(os.path.join(out, 'ringdeck_col.jpg'), quality=90); encode(n).save(os.path.join(out, 'ringdeck_nrm.jpg'), quality=92); arm.save(os.path.join(out, 'ringdeck_arm.jpg'), quality=90)

# ------------------------------------------------------------------------------------------------ wall (12 m tile)
def wall():
    q = S // 6
    base = tile(load('Concrete034', 'Color', size=S // 2), 2)
    rough = tile(load('Concrete034', 'Roughness', size=S // 2, mode='L'), 2)
    nrm = decode(tile(load('Concrete034', 'NormalGL', size=S // 2), 2))
    b = np.asarray(base, np.float32); b = b * np.array([0.78, 0.8, 0.84])
    col = Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)); cd = ImageDraw.Draw(col)
    hgt = Image.new('L', (S, S), 140); hd = ImageDraw.Draw(hgt)
    for j in range(6):
        for i in range(3):
            x, y, w, h = i * 2 * q, j * q, 2 * q, q
            k = 0.9 + rng.random() * 0.14
            ov = Image.new('RGB', (w, h), tuple(int(v * k) for v in (182, 186, 192)))
            col.paste(Image.blend(col.crop((x, y, x + w, y + h)), ov, 0.35), (x, y))
            hd.rectangle([x, y, x + w - 1, y + h - 1], outline=50, width=6); cd.rectangle([x, y, x + w - 1, y + h - 1], outline=(70, 72, 76), width=4)
    # grime streaks running down from every seam
    g = Image.new('L', (S, S), 0); gd = ImageDraw.Draw(g)
    for _ in range(170):
        x = rng.random() * S; y = (rng.randrange(6)) * q + 4; l = 40 + rng.random() ** 2 * 420; w = 2 + rng.random() * 10
        gd.rectangle([x, y, x + w, y + l], fill=int(25 + rng.random() * 80))
    g = g.filter(ImageFilter.GaussianBlur(9)); gg = np.asarray(g, np.float32)[..., None] / 255
    c = np.asarray(col, np.float32) * (1 - 0.45 * gg)
    col = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))
    n = blend_normals(normal_from_height(hgt.filter(ImageFilter.GaussianBlur(1.5)), 7.0), nrm * np.array([0.6, 0.6, 1.0]))
    ao = Image.new('L', (S, S), 255); metal = Image.new('L', (S, S), 25)
    arm = Image.merge('RGB', (ao, rough, metal))
    col.save(os.path.join(out, 'ringwall_col.jpg'), quality=90); encode(n).save(os.path.join(out, 'ringwall_nrm.jpg'), quality=92); arm.save(os.path.join(out, 'ringwall_arm.jpg'), quality=90)

deck(); wall()
print('ok')
