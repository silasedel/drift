#!/usr/bin/env python3
# [polishN] Re-encode the opaque PNG images of a GLB as JPEG (images with real alpha stay PNG) and rebuild its binary chunk.
# Used on the library oaks after dev/ktx2_to_png_glb.js wrote them with PNG everywhere (~3.9 MB -> ~1 MB each).
#   python3 -I glb_png_to_jpg.py in.glb out.glb [quality]
import sys, json, struct, io
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; Q = int(sys.argv[3]) if len(sys.argv) > 3 else 88
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); o = 20 + n
bl = struct.unpack('<I', b[o:o + 4])[0]; BIN = b[o + 8:o + 8 + bl]
views = [BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in J['bufferViews']]
for im in J.get('images', []):
    I = Image.open(io.BytesIO(views[im['bufferView']]))
    if I.mode == 'RGBA' and I.getchannel('A').getextrema()[0] < 250: continue   # real alpha: keep the PNG
    out = io.BytesIO(); I.convert('RGB').save(out, 'JPEG', quality=Q); views[im['bufferView']] = out.getvalue(); im['mimeType'] = 'image/jpeg'
data = b''
for i, v in enumerate(J['bufferViews']):
    while len(data) % 4: data += b'\0'
    v['byteOffset'] = len(data); v['byteLength'] = len(views[i]); data += views[i]
while len(data) % 4: data += b'\0'
J['buffers'][0]['byteLength'] = len(data)
js = json.dumps(J, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(data)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + data
open(dst, 'wb').write(glb); print(dst, len(glb))
