# [car3] glbmask.py <car.glb> <masks.json>: the materials prep.py kept with the source's alpha cut-out (badges, decals,
# stickers, grille meshes) become alphaMode MASK (cutoff 0.5) in a prepared car GLB, so glbtex.py --opaque keeps their alpha
# and the runtime cuts them out. Rewrites the JSON chunk in place. Run with python3 -P.
import json, struct, sys
path, mp = sys.argv[1], sys.argv[2]
names = set(json.load(open(mp)))
b = open(path, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); rest = b[20 + jl:]
n = 0
for m in j.get('materials', []):
    if m.get('name') in names and m.get('alphaMode', 'OPAQUE') in ('OPAQUE', 'BLEND') and 'baseColorTexture' in m.get('pbrMetallicRoughness', {}):
        m['alphaMode'] = 'MASK'; m['alphaCutoff'] = 0.5; n += 1
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<I', len(js)) + b'JSON' + js + rest)
print('glbmask', n, 'of', len(names))
