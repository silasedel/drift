#!/usr/bin/env python3
# [isl4] Volcano Island rock upgrade: every lava / basalt rock the island places comes from the user's high-resolution lava
# photoscans (source-models/incoming) at 14k triangles and 2k textures, each with a light far version, in place of the 900-1200
# triangle, 1k-texture Poly Haven boulders. One quiet Blender job at a time (nice, 2 threads).
#   python3 build_island4.py [name-regex]  -> tools/env/out/isl4/props/<name>.glb + .json  (then copy to out/props + publish_some.py)
import json, os, re, subprocess, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = '/Applications/Blender.app/Contents/MacOS/Blender'; O = W + '/out/isl4/props'; os.makedirs(O, exist_ok=True)
INC = os.path.dirname(os.path.dirname(W)) + '/source-models/incoming/'
AA = INC + 'aa-lava-rock/source/unz/'; VS = INC + 'lava-rock_1/source/unz/source/unz/'
CR_AA = 'aa lava rock photoscan (user download, DriftWorld_Incoming/aa-lava-rock)'
CR_VS = 'vesicular lava rock photoscan (user download, DriftWorld_Incoming/lava-rock)'
SPECS = [
 dict(name='lava_aa2', src=AA + '3DModel.obj', tris=14000, maxtex=2048, height=1.4, texmat={'.': {'color': '3DModel.jpg', 'rough_v': 0.9}}, texdir=AA, emit={'.': [0, 0, 0, 0]}, tags=['island', 'rock'], credit=CR_AA),
 dict(name='lava_aa2_lod', src=AA + '3DModel.obj', tris=2200, maxtex=1024, height=1.4, texmat={'.': {'color': '3DModel.jpg', 'rough_v': 0.9}}, texdir=AA, emit={'.': [0, 0, 0, 0]}, tags=['island', 'rock'], credit=CR_AA + ', far version'),
 dict(name='lavarock_hd', src=VS + 'shareModel.obj', tris=14000, maxtex=2048, height=1.7, texmat={'.': {'color': 'tex_u1_v1_diffuse.jpg', 'normal': 'tex_u1_v1_normal.jpg', 'rough_v': 0.88}}, texdir=VS, emit={'.': [0, 0, 0, 0]}, tags=['island', 'rock'], credit=CR_VS),
 dict(name='lavarock_hd_lod', src=VS + 'shareModel.obj', tris=2500, maxtex=1024, height=1.7, texmat={'.': {'color': 'tex_u1_v1_diffuse.jpg', 'normal': 'tex_u1_v1_normal.jpg', 'rough_v': 0.88}}, texdir=VS, emit={'.': [0, 0, 0, 0]}, tags=['island', 'rock'], credit=CR_VS + ', far version'),
  dict(name='basalt_shore_hd', src='/Users/silasedel/Downloads/Apps_Games/BusinessRabbitHole/17-filet/assets/rb2/sara/models/coast_rocks_01/coast_rocks_01.gltf', tris=24000, maxtex=1024, quality=88, hue={'.': [0.0, 0.2, 0.45]}, tags=['island', 'rock'], credit='coast_rocks_01 - Poly Haven (CC0), 24k-triangle version'),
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
