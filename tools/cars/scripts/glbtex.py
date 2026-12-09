# glbtex.py <car.glb> [--max 1024] [--max-normal 1024] [--q 88] [--opaque]: shrink the textures inside a prepared car GLB.
# Every image is scaled to fit --max (normal maps --max-normal), and stored as JPEG unless it really uses its alpha
# channel (then optimized PNG). Rewrites the GLB in place; buffers are repacked. Needs Pillow.
import json, struct, sys, io
from PIL import Image

args = sys.argv[1:]
path = args[0]
def opt(name, d):
    return type(d)(args[args.index(name) + 1]) if name in args else d
MAX, MAXN, Q = opt('--max', 1024), opt('--max-normal', 1024), opt('--q', 88)

b = open(path, 'rb').read()
assert b[:4] == b'glTF'
jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl])
o = 20 + jl; bl = struct.unpack('<I', b[o:o + 4])[0]; binc = b[o + 8:o + 8 + bl]
views = j['bufferViews']
normal_imgs = set()
for m in j.get('materials', []):
    t = m.get('normalTexture')
    if t: normal_imgs.add(j['textures'][t['index']]['source'])
# --opaque: an image only opaque materials use keeps no alpha channel (a source map with alpha 0 everywhere read as see-through)
OPQ = '--opaque' in args; alpha_imgs = set()
for m in j.get('materials', []):
    if m.get('alphaMode', 'OPAQUE') != 'OPAQUE':
        for t in [m.get('pbrMetallicRoughness', {}).get('baseColorTexture'), m.get('emissiveTexture')]:
            if t: alpha_imgs.add(j['textures'][t['index']]['source'])
new_data = {}
before = after = 0
for i, im in enumerate(j.get('images', [])):
    v = views[im['bufferView']]; raw = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    before += len(raw)
    img = Image.open(io.BytesIO(raw)); img.load()
    lim = MAXN if i in normal_imgs else MAX
    if max(img.size) > lim:
        k = lim / max(img.size); img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
    alpha = img.mode in ('RGBA', 'LA') and img.getextrema()[-1][0] < 250 and not (OPQ and i not in alpha_imgs)
    out = io.BytesIO()
    if alpha:
        img.save(out, 'PNG', optimize=True); mime = 'image/png'
    else:
        img.convert('RGB').save(out, 'JPEG', quality=Q, optimize=True, progressive=False); mime = 'image/jpeg'
    data = out.getvalue()
    if len(data) > len(raw) and img.size == Image.open(io.BytesIO(raw)).size: data, mime = raw, im.get('mimeType', mime)
    new_data[im['bufferView']] = data; im['mimeType'] = mime; after += len(data)
# repack the binary chunk
chunks = []; off = 0
for k, v in enumerate(views):
    raw = new_data.get(k)
    if raw is None: raw = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    pad = (-off) % 4
    if pad: chunks.append(b'\0' * pad); off += pad
    v['byteOffset'] = off; v['byteLength'] = len(raw); chunks.append(raw); off += len(raw)
binn = b''.join(chunks); binn += b'\0' * ((-len(binn)) % 4)
j['buffers'][0]['byteLength'] = len(binn)
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
total = 12 + 8 + len(js) + 8 + len(binn)
open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(binn)) + b'BIN\0' + binn)
print('glbtex', path.split('/')[-2], 'images', len(j.get('images', [])), round(before / 1e6, 2), '->', round(after / 1e6, 2), 'MB; file', round(total / 1e6, 2), 'MB')
