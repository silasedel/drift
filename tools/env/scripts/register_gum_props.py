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
    base = n.replace('_mid', ''); form = FORM[base.split('_', 1)[1]]; mid = n.endswith('_mid')
    d = {'name': n, 'size': r['size'], 'tris': r['tris'], 'tags': ['outback', 'tree'] + (['lod'] if mid else []), 'alpha': 'test', 'alphaTest': 0.35,
         'kb': round(os.path.getsize(P + n + '.glb') / 1024),
         'credit': form + (' (mid LOD)' if mid else '') + ' (procedural: tools/env/scripts/bl_gum_trees2.py; textures from ' + SRC + ')',
         'note': 'materials bark / bark_sock / leaves (alpha-tested sprays); textures shared from props/gumtex/ (external URIs, deduplicated in assets.js)'}
    if mid: d['lodOf'] = base
    else: d['trunkR'] = r['trunkR']
    ents.append(d)
man = json.load(open(P + 'manifest.json')); names = {e['name'] for e in ents}
man['props'] = [x for x in man['props'] if x.get('name') not in names] + ents
json.dump(man, open(P + 'manifest.json', 'w'), indent=1, ensure_ascii=False); open(P + 'manifest.json', 'a').write('\n')
p = R + '/src/drift/assets.js'; s = open(p).read()
s = re.sub(r'// \[gum\]-BEGIN.*?// \[gum\]-END\n', '', s, flags=re.S)
blk = '// [gum]-BEGIN Mount Koora eucalypts, full and mid LOD (tools/env/scripts/register_gum_props.py)\nPROPS.push(\n' + '\n'.join('  ' + json.dumps(d) + ',' for d in ents) + '\n);\n// [gum]-END\n'
s = s.replace('const propIndex = new Map(', blk + 'const propIndex = new Map(', 1); open(p, 'w').write(s)
print('registered', len(ents))
