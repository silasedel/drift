#!/usr/bin/env python3
# [sak] Sakura Pass tunnel decal atlas (2048 x 1024, sRGB PNG) -> public/drift/tex/sak_tunnel_col.jpg
# Cells (pixels, origin top-left; dress_sakura.js TUN_ATLAS holds the same rectangles as UVs):
#   name1 (0,0,1024,256)    portal name plate (扁額), carved granite: 桜峠トンネル / SAKURA-TOGE TUNNEL
#   name2 (0,256,1024,512)  夕陽トンネル / YUHI TUNNEL
#   phone (1024,0,1536,256) 非常電話 sign plate          fire (1536,0,2048,256) 消火器 label
#   btn (1024,256,1536,512) 非常用押ボタン label         phonebox (1536,256,2048,512) emergency phone cabinet door
#   cab (0,512,1024,1024)   red hose / extinguisher cabinet front (消火器 / 非常用押ボタン, white on red)
#   info (1024,512,2048,1024) tunnel entry board: トンネル内 / 追越禁止 / ライト点灯 (white on blue)
# Fonts: Hiragino Mincho / Kaku Gothic (macOS system). No real names or brands.
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
out = sys.argv[1]
MIN = '/System/Library/Fonts/ヒラギノ明朝 ProN.ttc'; GO = '/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc'; GO3 = '/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc'
F = lambda p, s: ImageFont.truetype(p, s)
A = Image.new('RGBA', (2048, 1024), (0, 0, 0, 255)); rng = np.random.default_rng(3)
def noise(w, h, sc, amp, base):
    n = Image.fromarray((rng.random((max(2, h // sc), max(2, w // sc))) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1))
    a = np.asarray(n, np.float32) / 255; return np.clip(np.array(base, np.float32)[None, None, :] * (1 - amp / 2 + amp * a[..., None]), 0, 255)
def centred(d, box, text, font, fill, dy=0):
    x0, y0, x1, y1 = box; b = d.textbbox((0, 0), text, font=font); w, h = b[2] - b[0], b[3] - b[1]
    d.text(((x0 + x1 - w) / 2 - b[0], (y0 + y1 - h) / 2 - b[1] + dy), text, font=font, fill=fill)
def plate(box, jp, en):
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    g = noise(w, h, 3, 0.35, (52, 54, 56)) * 0.6 + noise(w, h, 24, 0.3, (52, 54, 56)) * 0.4   # dark polished granite
    im = Image.fromarray(g.astype(np.uint8)).convert('RGBA'); d = ImageDraw.Draw(im)
    d.rectangle([6, 6, w - 7, h - 7], outline=(120, 122, 120, 255), width=4)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); ds = ImageDraw.Draw(sh)   # carved: dark inner shadow offset, pale fill
    centred(ds, (0, 18, w, h * 0.72), jp, F(MIN, 132), (10, 10, 10, 200), 3); centred(ds, (0, h * 0.7, w, h - 14), en, F(GO3, 34), (10, 10, 10, 200), 2)
    im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(2))); d = ImageDraw.Draw(im)
    centred(d, (0, 18, w, h * 0.72), jp, F(MIN, 132), (214, 208, 190, 255)); centred(d, (0, h * 0.7, w, h - 14), en, F(GO3, 34), (200, 196, 182, 255))
    A.paste(im, (x0, y0))
plate((0, 0, 1024, 256), '桜峠トンネル', 'SAKURA-TOGE TUNNEL   L = 110 m')
plate((0, 256, 1024, 512), '夕陽トンネル', 'YUHI TUNNEL   L = 266 m')
d = ImageDraw.Draw(A)
# 非常電話 plate: white board, red rim, red text and a handset pictogram
d.rectangle([1024, 0, 1535, 255], fill=(236, 236, 230)); d.rectangle([1030, 6, 1529, 249], outline=(200, 30, 30), width=10)
centred(d, (1130, 20, 1530, 236), '非常電話', F(GO, 92), (200, 30, 30))
d.rounded_rectangle([1052, 70, 1132, 186], radius=24, fill=(200, 30, 30)); d.rectangle([1074, 96, 1110, 160], fill=(236, 236, 230))
# 消火器 label: white on red
d.rectangle([1536, 0, 2047, 255], fill=(196, 28, 26)); d.rectangle([1546, 10, 2037, 245], outline=(245, 240, 236), width=6); centred(d, (1536, 0, 2048, 256), '消 火 器', F(GO, 120), (248, 246, 240))
# 非常用押ボタン label
d.rectangle([1024, 256, 1535, 511], fill=(240, 238, 232)); d.rectangle([1030, 262, 1529, 505], outline=(196, 28, 26), width=8)
centred(d, (1024, 270, 1536, 380), '非常用', F(GO, 84), (196, 28, 26)); centred(d, (1024, 380, 1536, 500), '押ボタン', F(GO, 84), (196, 28, 26))
# phone cabinet door: ivory steel, a door seam, louvre, handle and a small window
im = Image.fromarray(noise(512, 256, 8, 0.12, (214, 210, 196)).astype(np.uint8)); dd = ImageDraw.Draw(im)
dd.rectangle([18, 14, 493, 241], outline=(120, 118, 110), width=4); dd.rectangle([60, 40, 250, 130], fill=(40, 46, 52), outline=(90, 90, 88), width=4)
for k in range(6): dd.line([300, 50 + k * 14, 450, 50 + k * 14], fill=(120, 118, 110), width=4)
dd.rounded_rectangle([420, 150, 450, 220], radius=8, fill=(70, 70, 70)); centred(dd, (40, 150, 400, 230), 'SOS', F(GO, 56), (196, 28, 26))
A.paste(im, (1536, 256))
# hydrant / extinguisher cabinet: red steel door with a white panel
im = Image.fromarray(noise(1024, 512, 10, 0.14, (176, 26, 24)).astype(np.uint8)).convert('RGBA'); dd = ImageDraw.Draw(im)
dd.rectangle([14, 14, 1009, 497], outline=(110, 16, 14), width=8); dd.line([512, 20, 512, 492], fill=(110, 16, 14), width=6)
centred(dd, (20, 30, 512, 250), '消火器', F(GO, 120), (248, 244, 238)); centred(dd, (512, 30, 1004, 250), '消火栓', F(GO, 120), (248, 244, 238))
dd.ellipse([700, 300, 820, 420], fill=(230, 40, 36), outline=(250, 246, 240), width=8); centred(dd, (512, 420, 1004, 500), '非常用押ボタン', F(GO, 52), (248, 244, 238))
dd.rounded_rectangle([440, 280, 470, 380], radius=8, fill=(60, 20, 18)); dd.rounded_rectangle([554, 280, 584, 380], radius=8, fill=(60, 20, 18))
A.paste(im, (0, 512))
# tunnel entry board (blue, white text)
d.rectangle([1024, 512, 2047, 1023], fill=(18, 70, 150)); d.rectangle([1040, 528, 2031, 1007], outline=(240, 240, 240), width=10)
centred(d, (1024, 540, 2048, 700), 'トンネル内', F(GO, 120), (245, 245, 245)); centred(d, (1024, 700, 2048, 850), '追越し禁止', F(GO, 120), (245, 245, 245)); centred(d, (1024, 850, 2048, 1000), 'ライト点灯', F(GO, 110), (250, 214, 40))
A.convert("RGB").save(out, quality=92); print('ok', out)
