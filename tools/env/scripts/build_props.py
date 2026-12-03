#!/usr/bin/env python3
# Driver: python3 build_props.py [name-regex] [--force]  -> out/props/<name>.glb + <name>.json
import json, os, re, subprocess, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(W, 'scripts'))
from prop_specs import SPECS
B = '/Applications/Blender.app/Contents/MacOS/Blender'; O = W + '/out/props'; os.makedirs(O, exist_ok=True)
rx = next((a for a in sys.argv[1:] if not a.startswith('--')), '.'); force = '--force' in sys.argv
from concurrent.futures import ThreadPoolExecutor
def run(sp):
    name = sp['name']
    if not re.search(rx, name): return None
    out = f'{O}/{name}.glb'; info = f'{O}/{name}.json'
    spec = {k: v for k, v in sp.items() if k not in ('tags', 'credit', 'meta')}; spec['out'] = out
    script = W + '/scripts/' + sp.get('script', 'conv.py')
    r = subprocess.run(['nice', '-n', '15', B, '-b', '-t', '2', '--factory-startup', '--disable-autoexec', '-P', script, '--', json.dumps(spec)], capture_output=True, text=True)
    res = [l for l in r.stdout.splitlines() if l.startswith('RESULT ')]
    notes = [l for l in r.stdout.splitlines() if re.match(r'(MATINFO|TEX-MISSING|ARRANGE-MISS|CONVERT-ERROR|note)', l)]
    if not res:
        return f'FAIL {name}\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-12:])
    d = json.loads(res[0][7:])
    if d.get('face'): d['face']['size'] = [round(x * d['scale'], 2) for x in d['face']['size']]
    d.update({'tags': sp.get('tags', []), 'credit': sp.get('credit', ''), 'note': sp.get('note', '') or d.get('note', ''), **sp.get('meta', {})})
    json.dump(d, open(info, 'w'))
    v = '--v' in sys.argv
    return f"ok {name:22s} size {d['size']} tris {d['tris0']}->{d['tris']} {d['bytes']/1e6:.2f}MB alpha={d['alpha']}" + ('\n   ' + '\n   '.join(n[:300] for n in notes) if v else '')
with ThreadPoolExecutor(1) as ex:   # [assets] one quiet Blender job at a time
    for r in ex.map(run, SPECS):
        if r: print(r, flush=True)
