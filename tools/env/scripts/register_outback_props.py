#!/usr/bin/env python3
# [outback] register Mount Koora's props: public/drift/props/manifest.json (props + credits) and a PROPS.push block in src/drift/assets.js
# (kept out of the generated PROPS-BEGIN..END block). Re-runnable: replaces its own entries.  python3 register_outback_props.py <root>
import json, os, sys, re
R = sys.argv[1]; P = R + '/public/drift/props/'
BARK = 'bark: Poly Haven bark_bluegum (CC0), recoloured; leaves painted (build_outback_tex.py)'
ENT = [
    ('gum_a', [12.4, 17.36, 9.46], 3392, ['outback', 'tree'], 'gum tree, ghost gum form (procedural: tools/env/scripts/bl_gum_trees.py; ' + BARK + ')', 'leaf cards: material leaves, alpha-tested'),
    ('gum_b', [13.3, 11.37, 14.42], 4186, ['outback', 'tree'], 'gum tree, river red gum form (procedural: bl_gum_trees.py; ' + BARK + ')', 'leaf cards: material leaves, alpha-tested'),
    ('gum_c', [6.93, 9.48, 7.29], 3030, ['outback', 'tree'], 'gum tree, multi-stem mallee form (procedural: bl_gum_trees.py; ' + BARK + ')', 'leaf cards: material leaves, alpha-tested'),
    ('gum_dead', [7.98, 14.23, 5.83], 668, ['outback', 'tree'], 'dead gum stag (procedural: bl_gum_trees.py; ' + BARK + ')', None),
    ('koora_boulder', [2.52, 1.9, 2.49], 2399, ['outback', 'rock'], 'namaqualand_boulder_04 - Poly Haven (CC0), decimated (bl_outback_rocks.py)', None),
    ('koora_slab', [2.51, 0.88, 1.24], 1598, ['outback', 'rock'], 'namaqualand_boulder_02 - Poly Haven (CC0), decimated (bl_outback_rocks.py)', None),
    ('koora_outcrop', [20.21, 7.19, 6.61], 6999, ['outback', 'rock'], 'namaqualand_cliff_02 - Poly Haven (CC0), decimated (bl_outback_rocks.py)', None),
    ('koora_log', [4.04, 1.05, 1.03], 1500, ['outback', 'rock'], 'dead_tree_trunk_02 - Poly Haven (CC0), decimated (bl_outback_rocks.py)', None),
]
man = json.load(open(P + 'manifest.json')); names = {e[0] for e in ENT}
man['props'] = [x for x in man['props'] if x.get('name') not in names]
lines = []
for n, sz, t, tags, cr, note in ENT:
    d = {'name': n, 'size': sz, 'tris': t, 'tags': tags, 'kb': round(os.path.getsize(P + n + '.glb') / 1024), 'credit': cr}
    if note: d['note'] = note
    man['props'].append(d); lines.append('  ' + json.dumps(d) + ',')
json.dump(man, open(P + 'manifest.json', 'w'), indent=1, ensure_ascii=False); open(P + 'manifest.json', 'a').write('\n')
p = R + '/src/drift/assets.js'; s = open(p).read()
s = re.sub(r'// \[outback\]-BEGIN.*?// \[outback\]-END\n', '', s, flags=re.S)
blk = '// [outback]-BEGIN Mount Koora Circuit: procedural gum trees and Poly Haven rocks (tools/env/scripts/register_outback_props.py)\nPROPS.push(\n' + '\n'.join(lines) + '\n);\n// [outback]-END\n'
s = s.replace('const propIndex = new Map(', blk + 'const propIndex = new Map(', 1); open(p, 'w').write(s)
print('registered', len(ENT))
