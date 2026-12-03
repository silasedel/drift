#!/usr/bin/env python3
# [isl3] Volcano Island assets: the lava-flow slab rebuilt with a normal and roughness map (from the scan's height and
# specular maps), the aa lava boulder scan, and two boats from the Southline library. One quiet Blender job at a time
# (nice, 2 threads). python3 build_island3.py [name-regex]  -> tools/env/out/isl3/props/<name>.glb + .json
import json, os, re, subprocess, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = '/Applications/Blender.app/Contents/MacOS/Blender'; O = W + '/out/isl3/props'; os.makedirs(O, exist_ok=True)
INC = os.path.dirname(os.path.dirname(W)) + '/source-models/incoming/'
SB = '/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models/Boats/'
SPECS = [
 dict(name='lavaflow', src=INC + 'lava-flow-pbr-3d-scan/source/unz/lavaA2.fbx', tris=16000, maxtex=2048,
      texmat={'.': {'color': 'lavaA.jpg', 'normal': 'lavaA_nrm.png', 'rough': 'lavaA_rough.png', 'metal_v': 0.0}}, emit={'.': [0, 0, 0, 0]},
      texdir=W + '/out/isl3/lavaflow', hue={'.': [0.0, 0.12, 0.55]}, tags=['island', 'rock'], credit='pahoehoe lava flow 3D scan (user download, DriftWorld_Incoming/lava-flow-pbr-3d-scan)'),
 dict(name='lavaflow_lod', src=INC + 'lava-flow-pbr-3d-scan/source/unz/lavaA2.fbx', tris=4000, maxtex=1024,
      texmat={'.': {'color': 'lavaA.jpg', 'normal': 'lavaA_nrm.png', 'rough': 'lavaA_rough.png', 'metal_v': 0.0}}, emit={'.': [0, 0, 0, 0]},
      texdir=W + '/out/isl3/lavaflow', hue={'.': [0.0, 0.12, 0.55]}, tags=['island', 'rock'], credit='pahoehoe lava flow 3D scan, far / road-cut version'),
 dict(name='lava_aa', src=INC + 'lava-rock/source/LavaRock.glb', tris=9000, maxtex=2048, height=1.8, emit={'.': [0, 0, 0, 0]},
      tags=['island', 'rock'], credit='lava rock scan (user download, DriftWorld_Incoming/lava-rock)'),
 dict(name='boat_trawler', src=SB + 'Boat 6 - Wooden Fishing Trawler/Boat 6.blend', tris=24000, maxtex=1024, emit={'.': [0, 0, 0, 0]},
      tags=['island', 'boat'], credit='Boat 6 - Wooden Fishing Trawler (Southline Models library, user download)'),
 dict(name='boat_yacht', src=SB + 'Boat 1 - Large Motor Yacht/Boat 1.blend', tris=16000, maxtex=1024, emit={'.': [0, 0, 0, 0]},
      tags=['island', 'boat'], credit='Boat 1 - Large Motor Yacht (Southline Models library, user download)'),
]
rx = sys.argv[1] if len(sys.argv) > 1 else '.'
for sp in SPECS:
    if not re.search(rx, sp['name']): continue
    spec = {k: v for k, v in sp.items() if k not in ('tags', 'credit')}; spec['out'] = f"{O}/{sp['name']}.glb"
    r = subprocess.run(['nice', '-n', '15', B, '-b', '-t', '2', '--factory-startup', '--disable-autoexec', '-P', W + '/scripts/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
    res = [l for l in r.stdout.splitlines() if l.startswith('RESULT ')]
    if not res: print('FAIL', sp['name'], '\n'.join((r.stdout + r.stderr).splitlines()[-15:]), flush=True); continue
    d = json.loads(res[0][7:]); d.update({'tags': sp['tags'], 'credit': sp['credit']}); json.dump(d, open(f"{O}/{sp['name']}.json", 'w'))
    notes = [l for l in r.stdout.splitlines() if re.match(r'(MATINFO|TEX-MISSING|CONVERT-ERROR|note)', l)]
    print('ok', sp['name'], 'size', d['size'], 'tris', d['tris0'], '->', d['tris'], round(d['bytes'] / 1e6, 2), 'MB', '\n  ' + '\n  '.join(n[:200] for n in notes[:12]), flush=True)
