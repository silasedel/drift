#!/usr/bin/env python3
# [sak] Japanese warning-sign atlas (警戒標識, yellow diamond, black rim and symbol) and the curve arrow board (矢印板) for the
# Sakura Pass sign props. 2048 x 2048, four 1024 cells: 0 curve right (201-B), 1 curve left, 2 winding road (205 つづら折り),
# 3 arrow board (black chevrons on yellow, points right; the left board mirrors its UVs). Slight print wear and grime so the
# faces do not read as flat vector art next to the pack's photographed signs.
#   python3 sakura_sign_tex.py <out.png>
import sys, math, random
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
out = sys.argv[1]; N = 1024; S = 4  # supersample
Y = (247, 196, 0); K = (18, 18, 18)
def diamond(draw, c, r, fill): draw.polygon([(c, c - r), (c + r, c), (c, c + r), (c - r, c)], fill=fill)
def arrow_path(draw, pts, w, head):
    for a, b in zip(pts, pts[1:]): draw.line([a, b], fill=K, width=int(w))
    for p in pts[1:-1]: draw.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=K)
    (x0, y0), (x1, y1) = pts[-2], pts[-1]; a = math.atan2(y1 - y0, x1 - x0); L = head
    tip = (x1 + math.cos(a) * L * 0.9, y1 + math.sin(a) * L * 0.9)
    draw.polygon([tip, (x1 + math.cos(a + 2.2) * L * 0.8, y1 + math.sin(a + 2.2) * L * 0.8), (x1 + math.cos(a - 2.2) * L * 0.8, y1 + math.sin(a - 2.2) * L * 0.8)], fill=K)
def curve(t0, t1, cx, cy, r, n=24): return [(cx + r * math.cos(t0 + (t1 - t0) * i / n), cy + r * math.sin(t0 + (t1 - t0) * i / n)) for i in range(n + 1)]
def warn(kind):
    M = N * S; im = Image.new('RGBA', (M, M), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = M / 2
    diamond(d, c, M * 0.497, K); diamond(d, c, M * 0.475, Y); diamond(d, c, M * 0.445, K); diamond(d, c, M * 0.425, Y)   # white-less Japanese style: black rim inset
    w = M * 0.075; hd = M * 0.12
    if kind in ('R', 'L'):
        sx = 1 if kind == 'R' else -1
        pts = [(c - sx * M * 0.05, c + M * 0.27), (c - sx * M * 0.05, c + M * 0.02)] + [(c - sx * M * 0.05 + sx * (M * 0.2 - M * 0.2 * math.cos(a)), c + M * 0.02 - M * 0.2 * math.sin(a)) for a in [i * (math.pi / 2) / 14 for i in range(1, 15)]]
        pts.append((pts[-1][0] + sx * M * 0.02, pts[-1][1]))
        arrow_path(d, pts, w, hd)
    elif kind == 'W':   # つづら折り: a serpentine with two hairpins, the head at the top right
        w = M * 0.062; r = M * 0.085; x0, x1, x2 = c - 2 * r, c, c + 2 * r; yt, yb = c - M * 0.1, c + M * 0.17
        pts = [(x0, yb + M * 0.1), (x0, yt)] + curve(math.pi, 2 * math.pi, (x0 + x1) / 2, yt, r, 16)[1:] + [(x1, yb)] + curve(math.pi, 0, (x1 + x2) / 2, yb, r, 16)[1:] + [(x2, yt - M * 0.06)]
        arrow_path(d, pts, w, M * 0.1)
    return im
def board():
    M = N * S; im = Image.new('RGBA', (M, M), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    m = M * 0.04; d.rounded_rectangle([m, M * 0.1, M - m, M * 0.9], radius=M * 0.04, fill=K); d.rounded_rectangle([m + M * 0.025, M * 0.125, M - m - M * 0.025, M * 0.875], radius=M * 0.03, fill=Y)
    for k in range(2):
        x = M * (0.28 + k * 0.3); t = M * 0.12
        d.polygon([(x - t, M * 0.2), (x + M * 0.2 - t, M * 0.5), (x - t, M * 0.8), (x + t * 0.25, M * 0.8), (x + M * 0.2 + t * 0.25, M * 0.5), (x + t * 0.25, M * 0.2)], fill=K)
    return im
cells = [warn('R'), warn('L'), warn('W'), board()]
atlas = Image.new('RGBA', (2 * N, 2 * N), (0, 0, 0, 0))
for i, im in enumerate(cells): atlas.paste(im.resize((N, N), Image.LANCZOS), ((i % 2) * N, (i // 2) * N))
a = np.asarray(atlas).astype(np.float32); rng = np.random.default_rng(7)
# wear: soft large-scale fade and grime, fine speckle; the reflective sheeting stays clean-ish
yy, xx = np.mgrid[0:2 * N, 0:2 * N] / (2 * N)
fade = 1 - 0.06 * (np.sin(xx * 9.1 + 1.3) * np.sin(yy * 7.7 + 0.4) * 0.5 + 0.5) - 0.05 * yy
spk = Image.fromarray((rng.random((2 * N // 4, 2 * N // 4)) * 255).astype(np.uint8)).resize((2 * N, 2 * N), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2))
spk = np.asarray(spk).astype(np.float32) / 255
a[..., :3] *= (fade * (0.96 + 0.06 * spk))[..., None]
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').save(out)
print('ok', out)
