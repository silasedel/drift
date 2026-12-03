#!/usr/bin/env python3
# [imp] Register the props built by build_import_props.py: reads each GLB (bounds, triangles, size on disk, alpha mode) and
# writes (1) the [imp] PROPS.push block in src/drift/assets.js between the "[imp]-BEGIN" / "[imp]-END" markers (kept out of
# the generated table, like the [rr] block) and (2) the same entries in public/drift/props/manifest.json (replaced by name).
#   python3 -I register_import_props.py
import os, json, struct, re

D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
P = D + '/public/drift/props'
U = '(user download, licensed by the user)'
JP = 'japanese-road-signs-28-road-signs-and-more ' + U
SAG = lambda n, v: f'realistic-hd-saguaro-cactus-{n} (Carnegiea gigantea HD, {v}, LOD2, flowers dropped) {U}'
META = [   # name, tags, extra fields
    ('jp_speed40', ['sakura', 'sign'], {'credit': JP, 'note': 'Japanese regulatory sign 323 (max speed 40) on its 2.5 m pole; face toward +Z, origin at the pole base'}),
    ('jp_speed50', ['sakura', 'sign'], {'credit': JP, 'note': 'max speed 50; face +Z, origin pole base'}),
    ('jp_speed60', ['sakura', 'sign'], {'credit': JP, 'note': 'max speed 60; face +Z, origin pole base'}),
    ('jp_noentry', ['sakura', 'sign'], {'credit': JP, 'note': 'no entry (303); face +Z, origin pole base'}),
    ('jp_stop', ['sakura', 'sign'], {'credit': JP, 'note': 'tomare / STOP inverted triangle (330-A); face +Z, origin pole base'}),
    ('jp_slow', ['sakura', 'sign'], {'credit': JP, 'note': 'jokou / SLOW inverted triangle (329-A); face +Z, origin pole base'}),
    ('ship_container', ['harbor', 'ship'], {'credit': 'cargo-ship-09 (Cargo Ship 09) ' + U, 'origin': 'keel-centre'}),
    ('ship_coaster', ['harbor', 'ship'], {'credit': 'cargo-ship-v2-pbr ' + U, 'origin': 'keel-centre'}),
    ('bollard_steel', ['harbor', 'city', 'street'], {'credit': 'industrial-traffic-barrier-pole-game-ready ' + U, 'note': 'galvanised steel safety bollard on a base plate, 1.2 m'}),
    ('sag_a', ['redrock', 'tree', 'cactus'], {'credit': SAG(530, 'Standard, many arms')}),
    ('sag_b', ['redrock', 'tree', 'cactus'], {'credit': SAG(2030, 'Standard')}),
    ('sag_c', ['redrock', 'tree', 'cactus'], {'credit': SAG(2930, 'Western')}),
    ('sag_d', ['redrock', 'tree', 'cactus'], {'credit': SAG(1930, 'Standard')}),
    ('sag_e', ['redrock', 'tree', 'cactus'], {'credit': SAG(1430, 'Western')}),
    ('sag_f', ['redrock', 'tree', 'cactus'], {'credit': SAG(2730, 'Western, young')}),
    ('sag_g', ['redrock', 'tree', 'cactus'], {'credit': SAG(730, 'Totem, young spear')}),
    ('cactus_young', ['redrock', 'plant', 'cactus'], {'credit': 'cactus (Cactus.glb) ' + U}),
    ('cactus_organ', ['redrock', 'plant', 'cactus'], {'credit': 'realistic-saguaro-cactus-1-3d-model-free (Meshy AI "Desert Sentinel") ' + U}),
    ('juniper', ['redrock', 'tree'], {'credit': 'juniper (Tree IT, ASCII FBX 6 read by fbx6_to_obj.py) ' + U, 'note': 'leaf cards: material leaves_*, alpha-tested'}),
    ('rr_sagebrush', ['redrock', 'plant'], {'credit': 'dried-sagebrush (dried sagebrush.blend, 6 sprigs arranged into a clump) ' + U}),
]

def info(path):
    with open(path, 'rb') as f:
        f.read(12); clen, _ = struct.unpack('<II', f.read(8)); j = json.loads(f.read(clen))
    acc = j['accessors']; nodes = j.get('nodes', []); cnt = {}
    def walk(i):
        n = nodes[i]
        if 'mesh' in n: cnt[n['mesh']] = cnt.get(n['mesh'], 0) + 1
        for c in n.get('children', []): walk(c)
    for s in j.get('scenes', []):
        for r in s.get('nodes', []): walk(r)
    tris = 0; lo = [1e9] * 3; hi = [-1e9] * 3
    for mi, m in enumerate(j.get('meshes', [])):
        for pr in m['primitives']:
            a = acc[pr['attributes']['POSITION']]
            tris += (acc[pr['indices']]['count'] if 'indices' in pr else a['count']) // 3 * cnt.get(mi, 0)
            lo = [min(lo[k], a['min'][k]) for k in range(3)]; hi = [max(hi[k], a['max'][k]) for k in range(3)]
    alpha = any(m.get('alphaMode') == 'MASK' for m in j.get('materials', []))
    return [round(hi[k] - lo[k], 2) for k in range(3)], tris, alpha

entries = []
for name, tags, extra in META:
    f = f'{P}/{name}.glb'
    if not os.path.exists(f): print('skip (not built)', name); continue
    size, tris, alpha = info(f)
    e = {'name': name, 'size': size, 'tris': tris, 'tags': tags}
    if alpha: e['alpha'] = 'test'
    e['kb'] = round(os.path.getsize(f) / 1024)
    e.update(extra); entries.append(e)
    print(name, size, tris, e['kb'], 'kB')

# assets.js block
A = D + '/src/drift/assets.js'; src = open(A).read()
block = ('// [imp]-BEGIN the December downloads (tools/env/scripts/build_import_props.py, written by register_import_props.py)\nPROPS.push(\n'
         + ''.join('  ' + json.dumps(e) + ',\n' for e in entries) + ');\n// [imp]-END\n')
if '// [imp]-BEGIN' in src: src = re.sub(r'// \[imp\]-BEGIN.*?// \[imp\]-END\n', lambda m: block, src, flags=re.S)
else:
    anchor = 'const propIndex = new Map('
    assert anchor in src; src = src.replace(anchor, block + anchor, 1)
open(A, 'w').write(src)
# manifest
M = P + '/manifest.json'; m = json.load(open(M)); names = {e['name'] for e in entries}
m['props'] = [p for p in m['props'] if p['name'] not in names] + entries
open(M, 'w').write(json.dumps(m, indent=1) + '\n')
print('registered', len(entries))
