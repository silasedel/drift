#!/usr/bin/env python3
# [koora-gum] Finish and register the ghost gum GLBs from bl_ghost_gum.py (exported without images): write their materials, point
# every texture at the SHARED files in public/drift/props/ggumtex/ (external URIs, one download and one GPU copy for all of them:
# assets.js dedups images named 'share:*'), and register them: public/drift/props/manifest.json entries and a PROPS.push block
# in src/drift/assets.js between [koora-gum]-BEGIN / [koora-gum]-END (re-runnable).
#   python3 tools/env/scripts/glb_ghostgum_post.py <bl_ghost_gum.py out dir> <repo root>
import json, struct, sys, os, glob, re

IN, R = sys.argv[1], sys.argv[2]; P = R + '/public/drift/props/'
TEX = 'ggumtex/'
IMAGES = ['ggum_bark_col.jpg', 'ggum_bark_nrm.jpg', 'ggum_dead_col.jpg', 'ggum_leaf_col.png', 'ggum_leaf_nrm.jpg', 'ggum_litter.png']
rep = json.load(open(IN + '/ggum_report.json'))

def read_glb(p):
    b = open(p, 'rb').read(); assert b[:4] == b'glTF'
    L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L]); o = 20 + L
    BL = struct.unpack('<I', b[o:o + 4])[0]; return j, b[o + 8:o + 8 + BL]
def write_glb(p, j, bin_):
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4); bn = bin_ + b'\0' * ((4 - len(bin_) % 4) % 4)
    with open(p, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bn))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bn), 0x004E4942)); f.write(bn)
T = lambda i: {'index': i}
MATS = {
    'bark': {'pbrMetallicRoughness': {'baseColorTexture': T(0), 'metallicFactor': 0.0, 'roughnessFactor': 0.88}, 'normalTexture': {'index': 1, 'scale': 0.9}},
    'bark_dead': {'pbrMetallicRoughness': {'baseColorTexture': T(2), 'metallicFactor': 0.0, 'roughnessFactor': 0.92}, 'normalTexture': {'index': 1, 'scale': 1.0}},
    'bark_strip': {'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': T(0), 'baseColorFactor': [0.86, 0.8, 0.74, 1.0], 'metallicFactor': 0.0, 'roughnessFactor': 0.9}, 'normalTexture': {'index': 1, 'scale': 0.8}},
    'leaves': {'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': 0.4, 'pbrMetallicRoughness': {'baseColorTexture': T(3), 'metallicFactor': 0.0, 'roughnessFactor': 0.62}, 'normalTexture': {'index': 4, 'scale': 0.6}},
    'litter': {'alphaMode': 'MASK', 'alphaCutoff': 0.5, 'pbrMetallicRoughness': {'baseColorTexture': T(5), 'metallicFactor': 0.0, 'roughnessFactor': 0.95}},
}
FORM = {'ggum_a': 'ghost gum', 'ggum_b': 'ghost gum, mirrored, sparser and taller', 'ggum_c': 'ghost gum, broad and heavy (older)', 'ggum_stag': 'dead ghost gum (stag)',
        'ggbb_a': 'river red gum billboard (far)', 'ggbb_b': 'river red gum billboard (far)', 'ggbb_c': 'river red gum billboard (far)',
        'ggum_limb': 'fallen gum limb (procedural)', 'ggum_barkpile': "shed bark ribbons round a gum's foot (procedural)", 'ggum_litter': 'gum leaf litter disc'}
ents = []
for p in sorted(glob.glob(IN + '/gg*.glb')):
    name = os.path.basename(p)[:-4]; j, bin_ = read_glb(p)
    j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    j['images'] = [{'uri': TEX + f, 'name': 'share:' + f.rsplit('.', 1)[0], 'mimeType': 'image/png' if f.endswith('.png') else 'image/jpeg'} for f in IMAGES]
    j['textures'] = [{'sampler': 0, 'source': i, 'name': 'share:' + IMAGES[i].rsplit('.', 1)[0]} for i in range(len(IMAGES))]
    j['materials'] = [{'name': m['name'], **MATS[m['name']]} for m in j['materials']]
    j['asset']['copyright'] = "Drift World: ghost gum model (user-supplied download, 2015) and the user's own gum atlas, converted by bl_ghost_gum.py"
    write_glb(P + name + '.glb', j, bin_)
    r = rep[name]; base = name.replace('_mid', '').replace('_far', ''); lod = name != base
    kind = 'plant' if base in ('ggum_barkpile', 'ggum_litter') else 'rock' if base == 'ggum_limb' else 'tree'
    model = base in ('ggum_a', 'ggum_b', 'ggum_c', 'ggum_stag')
    src = 'Ghost gum tree model (user-supplied download, 2015), textures' if model else 'textures'
    d = {'name': name, 'size': r['size'], 'tris': r['tris'], 'tags': ['outback', kind] + (['lod'] if lod else []), 'kb': round(os.path.getsize(P + name + '.glb') / 1024),
         'credit': FORM[base] + (' (mid LOD)' if name.endswith('_mid') else ' (far LOD)' if name.endswith('_far') else '') + ' - ' + src + " from the user's own ChatGPT gum atlas" + (" and the model's branch maps" if model else '') + ' (tools/env/scripts/build_ghostgum_tex.py, bl_ghost_gum.py)',
         'note': 'materials bark / bark_dead / bark_strip / leaves / litter; textures shared from props/ggumtex/ (external URIs, deduplicated in assets.js)'}
    if any(m['name'] in ('leaves', 'litter') for m in j['materials']): d.update(alpha='test', alphaTest=0.4)
    if lod: d['lodOf'] = base
    elif 'trunkR' in r: d['trunkR'] = r['trunkR']; d['trunk'] = r['trunk']
    ents.append(d); print(name, d['kb'], 'KB', r['tris'], 'tris')
man = json.load(open(P + 'manifest.json')); names = {e['name'] for e in ents}
man['props'] = [x for x in man['props'] if x.get('name') not in names] + ents
json.dump(man, open(P + 'manifest.json', 'w'), indent=1, ensure_ascii=False); open(P + 'manifest.json', 'a').write('\n')
p = R + '/src/drift/assets.js'; s = open(p).read()
s = re.sub(r'// \[koora-gum\]-BEGIN.*?// \[koora-gum\]-END\n', '', s, flags=re.S)
blk = '// [koora-gum]-BEGIN Mount Koora ghost gums, LODs, billboards and woodland floor (tools/env/scripts/glb_ghostgum_post.py)\nPROPS.push(\n' + '\n'.join('  ' + json.dumps(d) + ',' for d in ents) + '\n);\n// [koora-gum]-END\n'
s = s.replace('const propIndex = new Map(', blk + 'const propIndex = new Map(', 1); open(p, 'w').write(s)
print('registered', len(ents))
