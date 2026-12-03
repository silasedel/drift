import json, shutil, glob, os, re, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = "/Users/silasedel/Library/Application Support/Claude/scratch-workspaces/a2432c3f-704a-48a2-8201-54e53d82f100/f0a1068f-9464-4c58-b7e3-43eb8e799611/scratch-2026-12-01-8f04da"
sys.path.insert(0, W + '/scripts')
from prop_specs import SPECS
dst = P + '/public/drift/props'; os.makedirs(dst, exist_ok=True)
order = [s['name'] for s in SPECS]; props = []; credits = {}
for n in order:
    f = f'{W}/out/props/{n}.json'
    if not os.path.exists(f): print('missing', n); continue
    d = json.load(open(f)); shutil.copy2(f'{W}/out/props/{n}.glb', dst)
    e = {'name': n, 'size': [round(x, 2) for x in d['size']], 'tris': d['tris'], 'origin': d.get('origin', 'ground-centre'), 'tags': d.get('tags', [])}
    if d.get('alpha'): e['alpha'] = d['alpha'] if isinstance(d['alpha'], str) else 'test'
    for k in ('lod', 'lodOf', 'emissive', 'doubleSided', 'face', 'lights', 'tint', 'kb', 'alphaTest'):
        if k in d: e[k] = d[k]
    e['kb'] = round(d['bytes'] / 1024)
    if d.get('note'): e['note'] = d['note']
    e['credit'] = d.get('credit', ''); props.append(e); credits.setdefault(e['credit'], []).append(n)
names = {p['name'] for p in props}
for f in glob.glob(dst + '/*.glb'):   # prune props this pipeline published earlier and has since dropped
    if os.path.basename(f)[:-4] not in names: print('not mine / stale (kept):', os.path.basename(f))
for p in props:
    if p['name'] + '_lod' in names: p['lod'] = p['name'] + '_lod'
man = {'units': 'metres, Y up, origin on the ground at the footprint centre, front = +Z', 'props': props,
       'credits': [{'source': k, 'props': v} for k, v in credits.items()]}
json.dump(man, open(dst + '/manifest.json', 'w'), indent=1)
lines = ['  ' + json.dumps({k: v for k, v in p.items() if not (k == 'origin' and v == 'ground-centre')}, separators=(', ', ': ')) + ',' for p in props]
js = P + '/src/drift/assets.js'; s = open(js).read()
s = re.sub(r"/\*PROPS-BEGIN\*/.*?/\*PROPS-END\*/", lambda m: "/*PROPS-BEGIN*/\n" + "\n".join(lines) + "\n  /*PROPS-END*/", s, flags=re.S)
open(js, 'w').write(s)
print('published', len(props), 'props', round(sum(p['kb'] for p in props) / 1024, 1), 'MB')
