# [car3] glbktx.py <car.glb> [--keep-roles coloured,rim,wheel,badge] [--min 32] [--rdo 1.0] [--q 2]: the textures inside a
# prepared car GLB become KTX2 (Basis UASTC + zstd, mipmapped; KHR_texture_basisu). On the GPU they stay block-compressed
# (BC7 / ASTC / ETC2: ~1 byte per texel instead of 4, plus mips), which is what matters on a laptop's shared memory.
# Kept as JPEG / PNG (the runtime reads their pixels on the CPU, carmodel.js swatchORM / carmods.js rimNeutral): the images
# of 'coloured', 'rim', 'wheel' and 'badge' materials and every image a mesh under a wheel node uses (tires and discs excepted),
# and images under --min texels on a side. Color maps are sRGB, normal / roughness-metal maps linear. Sizes are rounded to a
# multiple of 4 (block formats). Rewrites the GLB in place. Needs Pillow and toktx (KTX-Software, ~/.local/ktx/bin/toktx).
# Run with python3 -P.
import io, json, os, struct, subprocess, sys, tempfile
from PIL import Image
args = sys.argv[1:]; path = args[0]
def opt(k, d): return type(d)(args[args.index(k) + 1]) if k in args else d
KEEP = set(opt('--keep-roles', 'coloured,rim,wheel,badge').split(',')); MIN = opt('--min', 32); RDO = opt('--rdo', 1.0); Q = opt('--q', 2)
MODE = opt('--mode', 'mixed'); QL = opt('--qlevel', 255)   # mixed: color maps ETC1S (small files), normal / data maps UASTC; color: color maps only (ETC1S), the rest kept
TOKTX = os.environ.get('TOKTX', os.path.expanduser('~/.local/ktx/bin/toktx'))
b = open(path, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); o = 20 + jl
bl = struct.unpack('<I', b[o:o + 4])[0]; binc = b[o + 8:o + 8 + bl]; views = j['bufferViews']
tex_img = lambda ti: j['textures'][ti]['source'] if 'source' in j['textures'][ti] else None
linear, srgb, keep = set(), set(), set()
for m in j.get('materials', []):
    role = m.get('name', '').split(':', 1)[0]; pbr = m.get('pbrMetallicRoughness', {})
    for k, t in (('base', pbr.get('baseColorTexture')), ('emis', m.get('emissiveTexture')), ('norm', m.get('normalTexture')), ('mr', pbr.get('metallicRoughnessTexture')), ('occ', m.get('occlusionTexture'))):
        if not t: continue
        i = tex_img(t['index']);
        if i is None: continue
        (srgb if k in ('base', 'emis') else linear).add(i)
        if role in KEEP: keep.add(i)
# meshes under a wheel node: their images stay readable (carmods.js reads rim textures); tires and discs excepted
par = {}
for ni, n in enumerate(j['nodes']):
    for c in n.get('children', []): par[c] = ni
def under_wheel(ni):
    while ni in par:
        ni = par[ni]
        if j['nodes'][ni].get('name', '').startswith(('wheel_', 'twin_')): return True
    return False
for ni, n in enumerate(j['nodes']):
    if 'mesh' not in n or not under_wheel(ni): continue
    for pr in j['meshes'][n['mesh']]['primitives']:
        if 'material' not in pr: continue
        m = j['materials'][pr['material']]; role = m.get('name', '').split(':', 1)[0]
        if role in ('tire', 'disc'): continue
        for t in (m.get('pbrMetallicRoughness', {}).get('baseColorTexture'), m.get('emissiveTexture'), m.get('normalTexture')):
            if t and tex_img(t['index']) is not None: keep.add(tex_img(t['index']))
conv = {}; before = after = 0
tmp = tempfile.mkdtemp(prefix='glbktx_')
for i, im in enumerate(j.get('images', [])):
    if im.get('mimeType') == 'image/ktx2' or i in keep: continue
    v = views[im['bufferView']]; raw = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    img = Image.open(io.BytesIO(raw)); img.load()
    if min(img.size) < MIN: continue
    if MODE == 'color' and i in linear and i not in srgb: continue
    w4, h4 = max(4, (img.width + 3) // 4 * 4), max(4, (img.height + 3) // 4 * 4)
    if (w4, h4) != img.size: img = img.resize((w4, h4), Image.LANCZOS)
    has_a = img.mode in ('RGBA', 'LA') and img.getextrema()[-1][0] < 250
    img = img.convert('RGBA' if has_a else 'RGB')
    p_in = os.path.join(tmp, '%d.png' % i); p_out = os.path.join(tmp, '%d.ktx2' % i); img.save(p_in)
    oetf = 'linear' if (i in linear and i not in srgb) else 'srgb'
    uastc = MODE == 'uastc' or (MODE == 'mixed' and oetf == 'linear')
    enc = ['--encode', 'uastc', '--uastc_quality', str(Q), '--uastc_rdo_l', str(RDO), '--zcmp', '18'] if uastc else ['--encode', 'etc1s', '--clevel', '2', '--qlevel', str(QL)]
    cmd = [TOKTX, '--t2'] + enc + ['--genmipmap', '--assign_oetf', oetf, p_out, p_in]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(p_out): print('glbktx: toktx failed on', i, r.stderr[-300:]); continue
    conv[i] = open(p_out, 'rb').read(); before += len(raw); after += len(conv[i])
if conv:
    for i, data in conv.items(): j['images'][i]['mimeType'] = 'image/ktx2'
    for t in j.get('textures', []):
        s = t.get('source')
        if s in conv:
            t.setdefault('extensions', {})['KHR_texture_basisu'] = {'source': s}; del t['source']
    for k in ('extensionsUsed', 'extensionsRequired'):
        L = j.setdefault(k, [])
        if 'KHR_texture_basisu' not in L: L.append('KHR_texture_basisu')
    new = {j['images'][i]['bufferView']: d for i, d in conv.items()}
    chunks = []; off = 0
    for k, v in enumerate(views):
        raw = new.get(k)
        if raw is None: raw = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        pad = (-off) % 4
        if pad: chunks.append(b'\0' * pad); off += pad
        v['byteOffset'] = off; v['byteLength'] = len(raw); chunks.append(raw); off += len(raw)
    binn = b''.join(chunks); binn += b'\0' * ((-len(binn)) % 4); j['buffers'][0]['byteLength'] = len(binn)
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(binn)
    open(path, 'wb').write(b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(binn)) + b'BIN\0' + binn)
print('glbktx', os.path.basename(os.path.dirname(path)), 'ktx2', len(conv), 'kept', len(j.get('images', [])) - len(conv), round(before / 1e6, 2), '->', round(after / 1e6, 2), 'MB; file', round(os.path.getsize(path) / 1e6, 2), 'MB')
