#!/usr/bin/env python3
# [ring2] Copy a GLB with its embedded textures shrunk: every image larger than MAX px is resized (Lanczos) and re-encoded
# (JPEG q85, or PNG when it has alpha); geometry and materials are untouched. Used for THE RING's props from the user's
# Southline library (public/drift/props/ring/).
#   python3 -P tools/env/scripts/glb_texshrink.py <in.glb> <out.glb> [max px = 1024]
import sys, json, struct, io
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
MAX = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
b = open(src, 'rb').read()
assert b[:4] == b'glTF'
off, chunks = 12, []
while off < len(b):
    ln, typ = struct.unpack('<II', b[off:off + 8]); chunks.append((typ, b[off + 8:off + 8 + ln])); off += 8 + ln
j = json.loads(chunks[0][1]); binc = chunks[1][1] if len(chunks) > 1 else b''
views = j.get('bufferViews', [])
img_views = {im['bufferView']: k for k, im in enumerate(j.get('images', [])) if 'bufferView' in im}
newbin, newoff = bytearray(), {}
for vi, v in enumerate(views):
    data = binc[v.get('byteOffset', 0): v.get('byteOffset', 0) + v['byteLength']]
    if vi in img_views:
        im = j['images'][img_views[vi]]
        try:
            pic = Image.open(io.BytesIO(data)); pic.load()
            alpha = pic.mode in ('RGBA', 'LA') or (pic.mode == 'P' and 'transparency' in pic.info)
            if alpha:
                a = pic.convert('RGBA').getchannel('A'); alpha = a.getextrema()[0] < 250
            if max(pic.size) > MAX:
                k = MAX / max(pic.size); pic = pic.resize((max(1, round(pic.width * k)), max(1, round(pic.height * k))), Image.LANCZOS)
            out = io.BytesIO()
            if alpha: pic.convert('RGBA').save(out, 'PNG', optimize=True); im['mimeType'] = 'image/png'
            else: pic.convert('RGB').save(out, 'JPEG', quality=85, optimize=True); im['mimeType'] = 'image/jpeg'
            if len(out.getvalue()) < len(data) or max(Image.open(io.BytesIO(data)).size) > MAX: data = out.getvalue()
        except Exception as e:
            print('keep image', img_views[vi], e)
    while len(newbin) % 4: newbin.append(0)
    newoff[vi] = len(newbin); newbin += data
    v['byteOffset'] = newoff[vi]; v['byteLength'] = len(data)
while len(newbin) % 4: newbin.append(0)
if j.get('buffers'): j['buffers'][0]['byteLength'] = len(newbin)
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
total = 12 + 8 + len(js) + 8 + len(newbin)
o = open(dst, 'wb')
o.write(struct.pack('<4sII', b'glTF', 2, total)); o.write(struct.pack('<II', len(js), 0x4E4F534A)); o.write(js)
o.write(struct.pack('<II', len(newbin), 0x004E4942)); o.write(newbin); o.close()
print(dst, f'{len(b) / 1e6:.1f} MB -> {total / 1e6:.1f} MB')
