#!/usr/bin/env python3
# [gum] Finish the eucalypt GLBs from bl_gum_trees2.py (exported without images): write their materials and point every texture at the
# SHARED files in public/drift/props/gumtex/ (external URIs, resolved by GLTFLoader next to the .glb), so the six forms and their mid
# LODs download each texture once (browser cache) and the game keeps one GPU copy (assets.js tune(): images named 'share:*').
#   python3 tools/env/scripts/glb_gum_post.py <in dir> <out dir: public/drift/props> [names...]
import json, struct, sys, os, glob

IN, OUT = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3:]
TEX = 'gumtex/'
IMAGES = ['gum_bark_col.jpg', 'gum_bark_nrm.jpg', 'gum_bark_orm.jpg', 'gum_sock_col.jpg', 'gum_sock_nrm.jpg', 'gum_sock_orm.jpg', 'gum_leaf_col.png', 'gum_leaf_nrm.jpg']

def read_glb(p):
    b = open(p, 'rb').read(); assert b[:4] == b'glTF'
    L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L]); o = 20 + L
    BL = struct.unpack('<I', b[o:o + 4])[0]; bin_ = b[o + 8:o + 8 + BL]
    return j, bin_

def write_glb(p, j, bin_):
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    bn = bin_ + b'\0' * ((4 - len(bin_) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(bn)
    with open(p, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total)); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bn), 0x004E4942)); f.write(bn)

def tex(i): return {'index': i}
for p in sorted(glob.glob(IN + '/gum2_*.glb')):
    name = os.path.basename(p)[:-4]
    if ONLY and name not in ONLY and name.replace('_mid', '').replace('_far', '') not in ONLY: continue
    j, bin_ = read_glb(p)
    j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    j['images'] = [{'uri': TEX + f, 'name': 'share:' + f.rsplit('.', 1)[0], 'mimeType': 'image/png' if f.endswith('.png') else 'image/jpeg'} for f in IMAGES]
    j['textures'] = [{'sampler': 0, 'source': i, 'name': 'share:' + IMAGES[i].rsplit('.', 1)[0]} for i in range(len(IMAGES))]
    mats = []
    for m in j['materials']:
        n = m['name']
        if n in ('bark', 'bark_sock'):
            k = 0 if n == 'bark' else 3
            mats.append({'name': n, 'doubleSided': False, 'pbrMetallicRoughness': {'baseColorTexture': tex(k), 'metallicRoughnessTexture': tex(k + 2), 'metallicFactor': 0.0, 'roughnessFactor': 1.0},
                         'normalTexture': {'index': k + 1, 'scale': 1.0}, 'occlusionTexture': {'index': k + 2, 'strength': 0.8}})
        elif n == 'leaves':
            mats.append({'name': 'leaves', 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': 0.35,
                         'pbrMetallicRoughness': {'baseColorTexture': tex(6), 'metallicFactor': 0.0, 'roughnessFactor': 0.62}, 'normalTexture': {'index': 7, 'scale': 0.6}})
        else: mats.append(m)
    j['materials'] = mats
    j['asset']['copyright'] = 'Drift World: procedural (bl_gum_trees2.py); textures from the owner\'s own ChatGPT-generated images'
    write_glb(OUT + '/' + name + '.glb', j, bin_)
    print(name, os.path.getsize(OUT + '/' + name + '.glb') // 1024, 'KB')
