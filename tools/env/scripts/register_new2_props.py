#!/usr/bin/env python3
# [new2] Register the props built by build_new2_props.py: reads each GLB (bounds, triangles, size on disk, alpha mode) and
# writes (1) the [new2] PROPS.push block in src/drift/assets.js between the "[new2]-BEGIN" / "[new2]-END" markers (kept out of
# the generated table, like the [rr] block) and (2) the same entries in public/drift/props/manifest.json (replaced by name).
#   python3 -I register_new2_props.py
import os, json, struct, re

D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
P = D + '/public/drift/props'
U = '(user download, licensed by the user)'
LIB = 'Southline Models library (the other game; user-verified free for any use)'
META = [   # name, tags, extra fields
    ('jet_phenom', ['airfield', 'aircraft'], {'lod': 'jet_phenom_lod', 'credit': 'embraer-phenom-300-private-jet-full-interior ' + U, 'note': 'light business jet at real size, cabin stripped, airstair down on the left; nose +Z, origin ground / footprint centre'}),
    ('jet_phenom_lod', ['airfield', 'aircraft', 'lod'], {'lodOf': 'jet_phenom', 'credit': 'embraer-phenom-300-private-jet-full-interior ' + U}),
    ('jet_eclipse', ['airfield', 'aircraft'], {'lod': 'jet_eclipse_lod', 'credit': 'eclipse-550-se ' + U, 'note': 'very light jet, registration painted out, cabin stripped; nose +Z'}),
    ('jet_eclipse_lod', ['airfield', 'aircraft', 'lod'], {'lodOf': 'jet_eclipse', 'credit': 'eclipse-550-se ' + U}),
    ('plane_light', ['airfield', 'aircraft'], {'lod': 'plane_light_lod', 'credit': 'plane (planedone.fbx) ' + U, 'note': 'single-engine high-wing light plane, cabin stripped; nose +Z'}),
    ('plane_light_lod', ['airfield', 'aircraft', 'lod'], {'lodOf': 'plane_light', 'credit': 'plane (planedone.fbx) ' + U}),
    ('gse_catering', ['airfield', 'vehicle'], {'credit': 'Airport Truck 1 (catering hi-lift truck) - ' + LIB, 'note': 'badge and maker labels painted out; front +Z'}),
    ('gse_bagcart', ['airfield', 'vehicle'], {'credit': 'Baggage Cart 1 (enclosed baggage dolly) - ' + LIB}),
    ('arch_longbow', ['redrock', 'rock', 'landmark'], {'lod': 'arch_longbow_lod', 'credit': 'longbow-arch (photogrammetry scan) ' + U, 'note': 'alcove arch with its slickrock slope, 119 x 79 m, 49 m high; arch faces +Z'}),
    ('arch_longbow_lod', ['redrock', 'rock', 'lod'], {'lodOf': 'arch_longbow', 'credit': 'longbow-arch ' + U}),
    ('arch_arsenic', ['redrock', 'rock', 'landmark'], {'lod': 'arch_arsenic_lod', 'credit': 'arsenic-arch (photogrammetry scan) ' + U, 'note': 'one-sided 26 m cliff face with an arch window, double sided; face +Z, set it against a riser'}),
    ('arch_arsenic_lod', ['redrock', 'rock', 'lod'], {'lodOf': 'arch_arsenic', 'credit': 'arsenic-arch ' + U}),
    ('neon_open', ['city', 'sign', 'neon'], {'emissive': 'Body', 'credit': 'neon-sign (neon_sign.fbx) ' + U, 'note': 'projecting blade sign, OPEN on a chili pepper, emission map; mounting rods on +X'}),
    ('city_lime', ['city', 'tree'], {'credit': 'city-pack-trees-props-and-containers (tr_lime, medium LOD) ' + U}),
    ('city_lime_b', ['city', 'tree'], {'credit': 'city-pack-trees-props-and-containers (tr_lime_b, medium LOD) ' + U}),
    ('city_oak', ['city', 'tree'], {'credit': 'city-pack-trees-props-and-containers (tr_oak, medium LOD) ' + U}),
    ('city_oak_b', ['city', 'tree'], {'credit': 'city-pack-trees-props-and-containers (tr_oak_b, medium LOD) ' + U}),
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
block = ('// [new2]-BEGIN the newest map models (tools/env/scripts/build_new2_props.py, written by register_new2_props.py)\nPROPS.push(\n'
         + ''.join('  ' + json.dumps(e) + ',\n' for e in entries) + ');\n// [new2]-END\n')
if '// [new2]-BEGIN' in src: src = re.sub(r'// \[new2\]-BEGIN.*?// \[new2\]-END\n', lambda m: block, src, flags=re.S)
else:
    anchor = 'const propIndex = new Map('
    assert anchor in src; src = src.replace(anchor, block + anchor, 1)
open(A, 'w').write(src)
# manifest
M = P + '/manifest.json'; m = json.load(open(M)); names = {e['name'] for e in entries}
m['props'] = [p for p in m['props'] if p['name'] not in names] + entries
open(M, 'w').write(json.dumps(m, indent=1) + '\n')
print('registered', len(entries))
