# wheelmatch.py <project_root> [ids...]: give a car the same wheel design on all four corners where the source model mixed
# two designs front / rear (the prep put one set on each axle). The rear wheel nodes take the front wheels' meshes (left to
# left, right to right), widened along the axle to the rear part's own width. Node edits only (the GLB's buffers are kept);
# the physics never sees wheel meshes. Re-running is harmless.
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import os, sys
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import re
import glbimg as glbtex

# id: parts to copy from the front wheels to the rear ones: a node name suffix (after wheelmesh_<corner>_) that both axles
# share, or per side a list of (rear suffix, front suffix) pairs where the source named the parts differently
MATCH = {
    's13': ['rim'],              # Work VS-KF style front, an SSR Gartmaier style rear: VS-KF all round
    'laurel': ['rim', 'tire1'],  # gold 10-spoke front, black 6-spoke rear (two texture atlases): gold all round
    'delta': {                   # multi-hole dish (textured face) front, a plain 8-hole rear without the face: front all round
        'L': [('rim', 'rim3'), ('rim2', 'rim2'), ('tire1', 'tire'), ('tire3', 'rim1')],
        'R': [('rim', 'rim'), ('rim2', 'rim3'), ('tire1', 'tire1'), ('tire3', 'rim2')]},
}

# [car3] rear-wheel parts that belong to the rear design only (its center logo): hidden once the front design is copied over
HIDE = {'s13': ['badge']}   # the Gartmaier center logo of the old rear wheels

def width(j, mi):
    a = j['accessors'][j['meshes'][mi]['primitives'][0]['attributes']['POSITION']]
    return a['max'][0] - a['min'][0]

ROOT = sys.argv[1]; ONLY = sys.argv[2:]
for cid, parts in MATCH.items():
    if ONLY and cid not in ONLY: continue
    path = os.path.join(ROOT, 'public', 'drift', 'cars', cid, 'car.glb'); j, binc = glbtex.read(path)
    byname = {n.get('name'): n for n in j['nodes']}
    for side in ('L', 'R'):
        pairs = parts[side] if isinstance(parts, dict) else [(p, p) for p in parts]
        for rpart, part in pairs:
            f = byname['wheelmesh_F%s_%s' % (side, part)]
            r = byname.get('wheelmesh_R%s_%s' % (side, rpart)) or next(n for k, n in byname.items() if k and re.match(r'wheelmesh_R%s_%s\d*$' % (side, rpart), k))   # [car3] a re-prep may number the part
            r.setdefault('extras', {}).setdefault('origMesh', r['mesh'])
            wr = width(j, r['extras']['origMesh']); wf = width(j, f['mesh'])
            r['mesh'] = f['mesh']; k = round(wr / wf, 4) if not isinstance(parts, dict) else 1.0   # explicit pairs: parts differ, keep size
            if abs(k - 1) > 0.01: r['scale'] = [k, 1, 1]
            else: r.pop('scale', None)
            print(cid, 'R%s %s <- F%s %s mesh %d, x scale %.3f' % (side, rpart, side, part, f['mesh'], k))
        for h in HIDE.get(cid, []):
            for k, n in byname.items():
                if k and re.match(r'wheelmesh_R%s_%s\d*$' % (side, h), k) and 'mesh' in n:
                    n.setdefault('extras', {})['origMesh'] = n.pop('mesh'); print(cid, 'hid', k)
    glbtex.write(path, j, binc)
