# glbtexedit.py <edits.json> <cars_dir>: paint badges / brand lettering out of the textures inside prepared car GLBs.
#   edits.json: { "<car id>": { "<image index>": [[x0, y0, x1, y1, mode], ...] } }   rect in 0..10 grid units of the
#   image (x right, y down, as drawn in the texture sheets); mode: "median" = the median colour of a ring around the rect
#   (default), "col" = every column filled from the pixels just above / below the rect (keeps horizontal gradients),
#   "#rrggbb" = that colour, "hue:<h0>-<h1>:#rrggbb" = only the texels whose hue lies in h0..h1 degrees (saturation > 0.3)
#   take that colour (a body colour painted into an atlas: the Z32's yellow left on trim faces). A rect covering the whole image takes the median of the whole image.
# The GLB is rewritten in place (JPEG for opaque images, PNG for images with alpha); run glbtex.py-style buffer repack.
import json, struct, sys, io, os
import numpy as np
from PIL import Image

edits = json.load(open(sys.argv[1])); cars = sys.argv[2]
for cid, per in edits.items():
    path = os.path.join(cars, cid, 'car.glb')
    b = open(path, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); o = 20 + jl
    bl = struct.unpack('<I', b[o:o + 4])[0]; binc = b[o + 8:o + 8 + bl]; views = j['bufferViews']; new = {}
    for si, rects in per.items():
        im = j['images'][int(si)]; v = views[im['bufferView']]; raw = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        img = Image.open(io.BytesIO(raw)); img.load(); mode0 = img.mode
        a = np.asarray(img.convert('RGBA')).astype(np.float32); H, W = a.shape[:2]
        for r in rects:
            x0, y0, x1, y1 = [int(round(t / 10 * s)) for t, s in zip(r[:4], (W, H, W, H))]; m = r[4] if len(r) > 4 else 'median'
            x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(W, x1), min(H, y1)
            if m == 'col':
                top = a[max(0, y0 - 3):y0, x0:x1]; bot = a[y1:min(H, y1 + 3), x0:x1]
                src = np.concatenate([p for p in (top, bot) if p.size], 0) if (top.size or bot.size) else a[:, x0:x1]
                a[y0:y1, x0:x1] = np.median(src, 0)[None]
            elif isinstance(m, str) and m.startswith('hue:'):
                _, hr, col = m.split(':'); h0, h1 = [float(v) for v in hr.split('-')]; c = [int(col[i:i + 2], 16) for i in (1, 3, 5)]
                blk = a[y0:y1, x0:x1, :3] / 255.0; mx = blk.max(2); mn = blk.min(2); d = np.maximum(mx - mn, 1e-6); r, g, b_ = blk[..., 0], blk[..., 1], blk[..., 2]
                h = np.where(mx == r, ((g - b_) / d) % 6, np.where(mx == g, (b_ - r) / d + 2, (r - g) / d + 4)) * 60
                sel = (h >= h0) & (h <= h1) & ((mx - mn) / np.maximum(mx, 1e-6) > 0.3) & (mx > 0.1)
                sub = a[y0:y1, x0:x1]; sub[sel, :3] = c
            elif isinstance(m, str) and m.startswith('#'):
                c = [int(m[i:i + 2], 16) for i in (1, 3, 5)]; a[y0:y1, x0:x1, :3] = c
            else:
                if x0 <= 0 and y0 <= 0 and x1 >= W and y1 >= H: ring = a.reshape(-1, 4)
                else:
                    pad = max(3, int(0.01 * W)); X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
                    blk = a[Y0:Y1, X0:X1].copy(); mask = np.ones(blk.shape[:2], bool); mask[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = False; ring = blk[mask]
                a[y0:y1, x0:x1] = np.median(ring, 0)[None]
        out = io.BytesIO(); res = Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
        if mode0 in ('RGBA', 'LA') and a[..., 3].min() < 250: res.save(out, 'PNG', optimize=True); im['mimeType'] = 'image/png'
        else: res.convert('RGB').save(out, 'JPEG', quality=88, optimize=True); im['mimeType'] = 'image/jpeg'
        new[im['bufferView']] = out.getvalue()
    chunks = []; off = 0
    for k, v in enumerate(views):
        raw = new.get(k)
        if raw is None: raw = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        pad = (-off) % 4
        if pad: chunks.append(b'\0' * pad); off += pad
        v['byteOffset'] = off; v['byteLength'] = len(raw); chunks.append(raw); off += len(raw)
    binn = b''.join(chunks); binn += b'\0' * ((-len(binn)) % 4); j['buffers'][0]['byteLength'] = len(binn)
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(binn)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(binn)) + b'BIN\0' + binn)
    print('glbtexedit', cid, 'images', sorted(per, key=int))
