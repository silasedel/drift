# glbimg.py: read / replace the embedded images of a prepared car.glb (used to paint branding out of wheel textures).
#   python3 -P glbimg.py list <car.glb>                         -> image index, mime, size, the materials that use it
#   python3 -P glbimg.py dump <car.glb> <index> <out.png>       -> the decoded image
#   python3 -P glbimg.py put  <car.glb> <index> <in.png|jpg>    -> re-encode (the image's own mime) and rebuild the GLB
# Every other chunk is kept byte for byte; buffer views are repacked in order with 4-byte alignment.
import io, json, os, struct, sys
from PIL import Image

def read(path):
    b = open(path, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl])
    o = 20 + jl; bl = struct.unpack('<I', b[o:o + 4])[0]; binc = b[o + 8:o + 8 + bl]
    return j, binc

def write(path, j, binc):
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); binc += b'\0' * (-len(binc) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binc)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binc), 0x004E4942) + binc
    tmp = path + '.tmp'; open(tmp, 'wb').write(out); os.replace(tmp, path)   # never a half-written GLB for a running server

def view(j, binc, bvi):
    bv = j['bufferViews'][bvi]; o = bv.get('byteOffset', 0); return binc[o:o + bv['byteLength']]

def users(j, ii):
    tex = [k for k, t in enumerate(j.get('textures', [])) if t.get('source') == ii]
    out = []
    for m in j.get('materials', []):
        refs = [m.get('pbrMetallicRoughness', {}).get('baseColorTexture'), m.get('pbrMetallicRoughness', {}).get('metallicRoughnessTexture'), m.get('normalTexture'), m.get('emissiveTexture')]
        if any(r and r.get('index') in tex for r in refs): out.append(m.get('name', ''))
    return out

def put(path, ii, img):
    j, binc = read(path); im = j['images'][ii]; mime = im.get('mimeType', 'image/png')
    buf = io.BytesIO()
    if mime == 'image/jpeg': img.convert('RGB').save(buf, 'JPEG', quality=92)
    else: img.save(buf, 'PNG', optimize=True)
    target = im['bufferView']; views = j['bufferViews']; order = sorted(range(len(views)), key=lambda k: views[k].get('byteOffset', 0))
    new = bytearray()
    for k in order:
        data = buf.getvalue() if k == target else view(j, binc, k)
        new += b'\0' * (-len(new) % 4); views[k]['byteOffset'] = len(new); views[k]['byteLength'] = len(data); new += data
    j['buffers'][0]['byteLength'] = len(new) + (-len(new) % 4)
    write(path, j, bytes(new))

if __name__ == '__main__':
    cmd, path = sys.argv[1], sys.argv[2]; j, binc = read(path)
    if cmd == 'list':
        for i, im in enumerate(j.get('images', [])):
            I = Image.open(io.BytesIO(view(j, binc, im['bufferView'])))
            print(i, im.get('mimeType'), I.size, users(j, i))
    elif cmd == 'dump':
        Image.open(io.BytesIO(view(j, binc, j['images'][int(sys.argv[3])]['bufferView']))).save(sys.argv[4])
    elif cmd == 'put':
        put(path, int(sys.argv[3]), Image.open(sys.argv[4])); print('written', path)
