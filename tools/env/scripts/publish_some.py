#!/usr/bin/env python3
# [assets] publish named props from tools/env/out/props into the game: copy the GLB to public/drift/props, upsert the entry
# in public/drift/props/manifest.json and in the inlined PROPS table of src/drift/assets.js (other entries untouched).
#   python3 publish_some.py cherry_a cherry_b ...      (an entry may also be derived: --derive name:of:du,dv:note)
import json, shutil, os, re, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); G = os.path.dirname(os.path.dirname(W))
dst = G + '/public/drift/props'; js = G + '/src/drift/assets.js'
man = json.load(open(dst + '/manifest.json')); props = man['props']; byname = {p['name']: i for i, p in enumerate(props)}
src = open(js).read(); body = re.search(r"/\*PROPS-BEGIN\*/\n(.*?)\n  /\*PROPS-END\*/", src, re.S).group(1).split('\n')
def upsert(e):
    if e['name'] in byname: props[byname[e['name']]] = e
    else: byname[e['name']] = len(props); props.append(e)
    line = '  ' + json.dumps({k: v for k, v in e.items() if not (k == 'origin' and v == 'ground-centre')}, separators=(', ', ': ')) + ','
    for i, l in enumerate(body):
        if l.startswith('  {"name": "%s",' % e['name']): body[i] = line; return
    body.append(line)
args = sys.argv[1:]; i = 0
while i < len(args):
    a = args[i]; i += 1
    if a == '--derive':
        n, of, uv, note = args[i].split(':', 3); i += 1; b = props[byname[of]]
        e = {'name': n, 'size': b['size'], 'tris': b['tris'], 'tags': b.get('tags', []), 'kb': 0, 'of': of, 'uvShift': [float(x) for x in uv.split(',')], 'credit': b.get('credit', ''), 'note': note}
        upsert(e); print('derived', n, 'of', of); continue
    d = json.load(open(f'{W}/out/props/{a}.json')); shutil.copy2(f'{W}/out/props/{a}.glb', dst)
    e = {'name': a, 'size': [round(x, 2) for x in d['size']], 'tris': d['tris'], 'origin': d.get('origin', 'ground-centre'), 'tags': d.get('tags', [])}
    if d.get('alpha'): e['alpha'] = d['alpha'] if isinstance(d['alpha'], str) else 'test'
    for k in ('lod', 'lodOf', 'emissive', 'doubleSided', 'face', 'lights', 'tint', 'alphaTest', 'of', 'uvShift'):
        if k in d: e[k] = d[k]
    e['kb'] = round(d['bytes'] / 1024)
    if d.get('note'): e['note'] = d['note']
    e['credit'] = d.get('credit', ''); upsert(e); print('published', a, e['size'], e['tris'], 'tris', e['kb'], 'KB')
json.dump(man, open(dst + '/manifest.json', 'w'), indent=1)
src = re.sub(r"/\*PROPS-BEGIN\*/\n.*?\n  /\*PROPS-END\*/", lambda m: "/*PROPS-BEGIN*/\n" + "\n".join(body) + "\n  /*PROPS-END*/", src, flags=re.S)
open(js, 'w').write(src)
