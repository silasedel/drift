# [b2] glbstrip.py <car.glb> <material regex>: drop the base-colour texture of the matching materials of a prepared car
# GLB (e.g. '^paint:' on a car whose painted panels came out of a livery atlas, so the paint is a plain colour), and shrink
# images no material uses any more to 1x1. Rewrites the GLB in place (same repack as glbtex.py). Needs Pillow.
import io, json, re, struct, sys
from PIL import Image

path, rx = sys.argv[1], re.compile(sys.argv[2], re.I)
b = open(path, 'rb').read()
assert b[:4] == b'glTF'
jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl])
o = 20 + jl; bl = struct.unpack('<I', b[o:o + 4])[0]; binc = b[o + 8:o + 8 + bl]
n = 0
for m in j.get('materials', []):
    pbr = m.get('pbrMetallicRoughness', {})
    if rx.search(m.get('name', '')) and 'baseColorTexture' in pbr: del pbr['baseColorTexture']; n += 1
used = set()
def mark(t):
    if isinstance(t, dict) and 'index' in t: used.add(j['textures'][t['index']]['source'])
for m in j.get('materials', []):
    for k in ('normalTexture', 'emissiveTexture', 'occlusionTexture'): mark(m.get(k))
    for k in ('baseColorTexture', 'metallicRoughnessTexture'): mark(m.get('pbrMetallicRoughness', {}).get(k))
    for e in (m.get('extensions') or {}).values():
        if isinstance(e, dict):
            for v in e.values(): mark(v)
tiny = io.BytesIO(); Image.new('RGB', (1, 1), (128, 128, 128)).save(tiny, 'PNG'); tiny = tiny.getvalue()
new = {}
for i, im in enumerate(j.get('images', [])):
    if i not in used: new[im['bufferView']] = tiny; im['mimeType'] = 'image/png'
views = j['bufferViews']; chunks = []; off = 0
for k, v in enumerate(views):
    raw = new.get(k)
    if raw is None: raw = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    pad = (-off) % 4
    if pad: chunks.append(b'\0' * pad); off += pad
    v['byteOffset'] = off; v['byteLength'] = len(raw); chunks.append(raw); off += len(raw)
binn = b''.join(chunks); binn += b'\0' * ((-len(binn)) % 4)
j['buffers'][0]['byteLength'] = len(binn)
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
total = 12 + 8 + len(js) + 8 + len(binn)
open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(binn)) + b'BIN\0' + binn)
print('glbstrip', path.split('/')[-2], 'textures dropped from', n, 'materials;', len(new), 'unused images shrunk; file', round(total / 1e6, 2), 'MB')
