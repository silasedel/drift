#!/usr/bin/env python3
# [assets] More blossoms on a render_card.py hibiscus atlas: cut the red flower patches out and stamp copies (random flips,
# scales) over the opaque leaf area, so the shrub reads as a flowering hedge from the road.  python3 bloom_card.py in.png out.png [copies]
import sys, random
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 60
im = Image.open(src).convert('RGBA'); A = np.asarray(im).astype(np.int32); H, W = A.shape[:2]
red = (A[..., 0] > A[..., 1] * 1.7) & (A[..., 0] > 90) & (A[..., 3] > 128)
from collections import deque
seen = np.zeros_like(red); blobs = []
for y in range(H):
    for x in range(W):
        if red[y, x] and not seen[y, x]:
            q = deque([(y, x)]); seen[y, x] = 1; pts = []
            while q:
                cy, cx = q.popleft(); pts.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < H and 0 <= nx < W and red[ny, nx] and not seen[ny, nx]: seen[ny, nx] = 1; q.append((ny, nx))
            if len(pts) > 25:
                ys, xs = zip(*pts); blobs.append((min(ys), max(ys) + 1, min(xs), max(xs) + 1))
rnd = random.Random(3); base = im.copy(); opaque = np.asarray(im)[..., 3] > 200
cand = np.argwhere(opaque)
print('blobs', len(blobs))
for k in range(N if blobs else 0):
    y0, y1, x0, x1 = blobs[rnd.randrange(len(blobs))]
    pad = 3; patch = im.crop((max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)))
    pa = np.asarray(patch).copy(); m = (pa[..., 0] > pa[..., 1] * 1.4) & (pa[..., 3] > 100); pa[..., 3] = np.where(m, 255, 0)
    patch = Image.fromarray(pa.astype(np.uint8)); s = rnd.uniform(0.7, 1.3); patch = patch.resize((max(2, int(patch.width * s)), max(2, int(patch.height * s))))
    if rnd.random() < 0.5: patch = patch.transpose(Image.FLIP_LEFT_RIGHT)
    cy, cx = cand[rnd.randrange(len(cand))]
    base.alpha_composite(patch, (int(min(W - patch.width, max(0, cx - patch.width // 2))), int(min(H - patch.height, max(0, cy - patch.height // 2)))))
base.save(out)
