#!/usr/bin/env python3
# [polishN] Replace images inside a GLB (same image slots, new pixels) and rebuild its binary chunk; images keep their MIME type
# (WebP / PNG / JPEG are re-encoded to match). Used to lift the coastal sage scrub (rr_sage, rr_sage_lo: Poly Haven
# wild_rooibos_bush, CC0) from 512 px to the scan's own 2K maps.
#   python3 -I glb_replace_images.py in.glb out.glb <image index>=<file>[+<alpha file>] ...  [--q=88]
import sys, json, struct, io
from PIL import Image
args = [a for a in sys.argv[1:] if not a.startswith('--')]; Q = int(next((a[4:] for a in sys.argv if a.startswith('--q=')), 88))
src, dst, reps = args[0], args[1], args[2:]
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); o = 20 + n
bl = struct.unpack('<I', b[o:o + 4])[0]; BIN = b[o + 8:o + 8 + bl]
views = [BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in J['bufferViews']]
for r in reps:
    i, f = r.split('=', 1); i = int(i); im = J['images'][i]
    if '+' in f: c, a = f.split('+'); I = Image.open(c).convert('RGB'); A = Image.open(a).convert('L').resize(I.size); I.putalpha(A)
    else: I = Image.open(f)
    mt = im.get('mimeType', 'image/png'); out = io.BytesIO()
    if mt == 'image/webp': I.save(out, 'WEBP', quality=Q, method=6)
    elif mt == 'image/jpeg': I.convert('RGB').save(out, 'JPEG', quality=Q)
    else: I.save(out, 'PNG', optimize=True)
    views[im['bufferView']] = out.getvalue(); print('image', i, im.get('name'), I.size, I.mode, len(out.getvalue()) // 1024, 'KB')
data = b''
for k, v in enumerate(J['bufferViews']):
    while len(data) % 4: data += b'\0'
    v['byteOffset'] = len(data); v['byteLength'] = len(views[k]); data += views[k]
while len(data) % 4: data += b'\0'
J['buffers'][0]['byteLength'] = len(data)
js = json.dumps(J, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
open(dst, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(data)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + data)
print(dst)
