#!/usr/bin/env python3
# [gum] Register the eucalypts (bl_gum_trees2.py + glb_gum_post.py): public/drift/props/manifest.json entries and a PROPS.push block in
# src/drift/assets.js between [gum]-BEGIN / [gum]-END (re-runnable).   python3 register_gum_props.py <root> <gum2_report.json>
import json, os, sys, re
R, REP = sys.argv[1], sys.argv[2]; P = R + '/public/drift/props/'
rep = json.load(open(REP))
SRC = "the owner's own ChatGPT-generated gum bark and leaf-sprig images (source-models/incoming/gum_gpt), processed by build_gum_tex.py"
FORM = {'young': 'young eucalypt pole', 'mature': 'mature eucalypt, high fork', 'tall': 'tall emergent eucalypt', 'twin': 'twin-trunk eucalypt',
        'lean': 'leaning eucalypt', 'stag': 'dead eucalypt stag'}
ents = []
for n, r in rep.items():
    base = n.replace('_mid', '').replace('_far', ''); form = FORM[base.split('_', 1)[1]]; mid = n.endswith('_mid') or n.endswith('_far')
    d = {'name': n, 'size': r['size'], 'tris': r['tris'], 'tags': ['outback', 'tree'] + (['lod'] if mid else []), 'alpha': 'test', 'alphaTest': 0.35,
         'kb': round(os.path.getsize(P + n + '.glb') / 1024),
         'credit': form + (' (mid LOD)' if n.endswith('_mid') else ' (far LOD)' if n.endswith('_far') else '') + ' (procedural: tools/env/scripts/bl_gum_trees2.py; textures from ' + SRC + ')',
         'note': 'materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)'}
    if mid: d['lodOf'] = base
    else: d['trunkR'] = r['trunkR']; d['trunk'] = r.get('trunk')   # trunk axis to the fork [x, y, z, r] (koalas)
    ents.append(d)
if os.path.exists(P + 'koala.glb'):   # the koala (bl_koala.py): upright, arms forward, 0.72 m, facing +Z
    ents.append({'name': 'koala', 'size': [0.32, 0.72, 0.4], 'tris': 5874, 'tags': ['outback', 'animal'], 'kb': round(os.path.getsize(P + 'koala.glb') / 1024),
                 'credit': 'curious-koala (Sketchfab download, source/model.glb; licensed by the user) - welded, decimated from 1.0M to 5.9k triangles, colour and normals baked (bl_koala.py)',
                 'note': 'origin under the feet, faces +Z; placed in gum forks / on trunks by dress_outback.js'})
if os.path.exists(P + 'roo.glb'):   # [koora2] the kangaroo (bl_koala.py ... 5000 1024 1.25 face roo_fur): crouched, 1.25 m, head +Z
    ents.append({'name': 'roo', 'size': [0.71, 1.25, 1.48], 'tris': 5000, 'tags': ['outback', 'animal'], 'kb': round(os.path.getsize(P + 'roo.glb') / 1024),
                 'credit': 'kangaroo (Sketchfab-style download kangaroo.zip, source/model.glb; licensed by the user) - welded, decimated from 19.7k to 5k triangles, colour and normals baked (bl_koala.py)',
                 'note': 'origin under the feet, faces +Z; animated procedurally by koora_animals.js'})
PACK = {'koora_broom': ([2.69, 1.72, 2.89], 3568, 'plant', 'Broom'), 'koora_scrub': ([3.07, 1.91, 2.89], 3368, 'plant', 'Scrub'), 'koora_thicket': ([4.32, 3.73, 4.31], 3704, 'plant', 'Thicket'),
        'koora_deadoak': ([5.21, 8.77, 6.52], 4776, 'tree', 'Bare oak'), 'koora_deadlocust': ([5.99, 10.31, 4.72], 4528, 'tree', 'Bare locust')}
for n, (sz, t, kind, src) in PACK.items():   # [koora2] understorey and dead trees from the user's gravel-rally tree pack (bl_koora_pack.py)
    if not os.path.exists(P + n + '.glb'): continue
    d = {'name': n, 'size': sz, 'tris': t, 'tags': ['outback', kind], 'kb': round(os.path.getsize(P + n + '.glb') / 1024),
         'credit': 'gravel-rally-tree-pack-27-trees-3-seasons (' + src + ', summer; user download, licensed by the user; licence page not in the zip)'}
    if kind == 'plant': d.update(alpha='test', alphaTest=0.4)
    ents.append(d)
man = json.load(open(P + 'manifest.json')); names = {e['name'] for e in ents}
man['props'] = [x for x in man['props'] if x.get('name') not in names] + ents
json.dump(man, open(P + 'manifest.json', 'w'), indent=1, ensure_ascii=False); open(P + 'manifest.json', 'a').write('\n')
p = R + '/src/drift/assets.js'; s = open(p).read()
s = re.sub(r'// \[gum\]-BEGIN.*?// \[gum\]-END\n', '', s, flags=re.S)
blk = '// [gum]-BEGIN Mount Koora eucalypts, full and mid LOD (tools/env/scripts/register_gum_props.py)\nPROPS.push(\n' + '\n'.join('  ' + json.dumps(d) + ',' for d in ents) + '\n);\n// [gum]-END\n'
s = s.replace('const propIndex = new Map(', blk + 'const propIndex = new Map(', 1); open(p, 'w').write(s)
print('registered', len(ents))
