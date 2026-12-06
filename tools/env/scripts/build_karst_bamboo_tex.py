# [kveg] Karst Peaks' bamboo crown atlas (public/drift/tex/karst_bamboo_crown.png, 2048 x 1024, RGBA):
#   cell 0 (x 0-1023): the bamboo set's own leaf spray (karst_bamboo_leaf.png, stem at the bottom middle)
#   cells 1-4 (512 px each, x 1024-2047): four sprays cut cleanly out of the user's ChatGPT bamboo atlas (karst_bamboo_atlas.png;
#   its rectangles overlapped the neighbours' leaves): the connected leaf mass of each, centred in its cell, the stem's tip
#   (where the spray hangs from its branch) printed for karst_bamboo.js.
# A single leaf (for the leaves shaken off a hit culm) is the spray cell 0's own top-left leaf.
#   python3 tools/env/scripts/build_karst_bamboo_tex.py <leaf.png> <atlas.png>
# (the inputs left public/ once this was built (nothing loads them at runtime): git show 3b3e9d9:public/drift/tex/karst_bamboo_leaf.png
#  and git show 3b3e9d9:public/drift/tex/karst_bamboo_atlas.png write them back out)
import sys
import numpy as np
from PIL import Image
from scipy import ndimage
T = 'public/drift/tex/'
leaf = Image.open(sys.argv[1]).convert('RGBA').resize((1024, 1024), Image.LANCZOS)
atl = np.array(Image.open(sys.argv[2]).convert('RGBA'))
k = atl.shape[1] / 843
RECTS = [[315, 5, 560, 300], [565, 5, 835, 300], [305, 520, 560, 835], [560, 530, 835, 830]]   # the four hanging sprays (843 px space)
out = Image.new('RGBA', (2048, 1024), (0, 0, 0, 0)); out.paste(leaf, (0, 0))
mask = atl[:, :, 3] > 40
lab, n = ndimage.label(ndimage.binary_dilation(mask, iterations=2))
for c, (x0, y0, x1, y1) in enumerate(RECTS):
    X0, Y0, X1, Y1 = [int(v * k) for v in (x0, y0, x1, y1)]
    sub = lab[Y0:Y1, X0:X1]; ids, cnt = np.unique(sub[sub > 0], return_counts=True)
    keep = ids[np.argmax(cnt)]   # the spray that fills this rectangle most
    m = (lab == keep) & mask
    ys, xs = np.nonzero(m); by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = atl[by0:by1, bx0:bx1].copy(); crop[:, :, 3] = np.where(m[by0:by1, bx0:bx1], crop[:, :, 3], 0)
    im = Image.fromarray(crop); s = 500 / max(im.size); im = im.resize((max(1, int(im.size[0] * s)), max(1, int(im.size[1] * s))), Image.LANCZOS)
    cx, cy = 1024 + (c % 2) * 512 + (512 - im.size[0]) // 2, (c // 2) * 512 + (512 - im.size[1]) // 2
    out.paste(im, (cx, cy))
    # the stem's tip: the topmost opaque pixel of the spray
    a = np.array(im)[:, :, 3] > 128; ty = np.nonzero(a.any(1))[0][0]; tx = np.nonzero(a[ty])[0].mean()
    by = np.nonzero(a.any(1))[0][-1]
    print('cell', c + 1, 'rect', [cx, cy, cx + im.size[0], cy + im.size[1]], 'stem', [round(cx + tx), cy + ty], 'bottom', cy + by)
# the colour under the alpha edge bleeds out (no dark fringe when mipmapped)
arr = np.array(out).astype(np.float32); a = arr[:, :, 3] > 8
idx = ndimage.distance_transform_edt(~a, return_distances=False, return_indices=True)
arr[:, :, :3] = arr[idx[0], idx[1], :3]
Image.fromarray(arr.astype(np.uint8)).save(T + 'karst_bamboo_crown.png', optimize=True)
print('wrote', T + 'karst_bamboo_crown.png')
