# [env4] after bl_olive_env4.py: the rendered atlases -> the game's textures
#   python3 tools/vine/olive4_post.py <scratch dir with olive_atlas_col.png / _nrm.png> <African Olive textures dir> public/drift/tex
# colour: 2x supersampled render, premultiplied downsample, alpha re-sharpened a little, the transparent texels set to
# the leaves' mean colour (no fringes in the mips), WebP with alpha; normals: JPEG (flat where no leaf); bark 256 x 1024 JPEGs
import sys, os, numpy as np
from PIL import Image
scr, tex, out = sys.argv[1:4]
col = np.asarray(Image.open(os.path.join(scr, 'olive_atlas_col.png'))).astype(np.float32)
col = col / (65535.0 if col.max() > 255 else 255.0)
nrm = np.asarray(Image.open(os.path.join(scr, 'olive_atlas_nrm.png'))).astype(np.float32)
nrm = nrm / (65535.0 if nrm.max() > 255 else 255.0)
S = col.shape[0] // 2
def down(a):   # 2x2 box
    return a.reshape(S, 2, S, 2, -1).mean((1, 3))
a = col[..., 3:4]; pre = col[..., :3] * a
A = down(a); C = down(pre) / np.maximum(A, 1e-4)
Nn = down(nrm[..., :3] * nrm[..., 3:4]) / np.maximum(down(nrm[..., 3:4]), 1e-4)
A = np.clip((A - 0.5) * 1.25 + 0.5, 0, 1)                   # a touch crisper edges (alpha-tested in game)
# the empty texels take the leaves' mean colour (no dark / white fringes when the mips blend leaf and empty texels)
m = (A[..., 0] > 0.02).astype(np.float32)
Cb = np.broadcast_to((C * A).reshape(-1, 3).sum(0) / max(1e-4, A.sum()), C.shape)
C = np.where(m[..., None] > 0, C, Cb)
rgba = np.concatenate([C, A], -1)
Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(os.path.join(out, 'vine_olive4_leaf.webp'), quality=90, method=6)
Nn = np.where(m[..., None] > 0, Nn, np.array([0.5, 0.5, 1.0], np.float32))
Image.fromarray((np.clip(Nn, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(os.path.join(out, 'vine_olive4_leaf_nrm.jpg'), quality=90)
Image.open(os.path.join(tex, 'AfricanOliveBark.png')).convert('RGB').resize((256, 1024), Image.LANCZOS).save(os.path.join(out, 'vine_olive4_bark_col.jpg'), quality=86)
Image.open(os.path.join(tex, 'AfricanOliveBark_Normal.png')).convert('RGB').resize((256, 1024), Image.LANCZOS).save(os.path.join(out, 'vine_olive4_bark_nrm.jpg'), quality=88)
for f in ('vine_olive4_leaf.webp', 'vine_olive4_leaf_nrm.jpg', 'vine_olive4_bark_col.jpg', 'vine_olive4_bark_nrm.jpg'): print(f, os.path.getsize(os.path.join(out, f)) // 1024, 'KB')
