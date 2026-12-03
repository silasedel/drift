#!/usr/bin/env python3
# [city2] Night City props from the user's downloads -> public/drift/props/ (registered in the [city2] block of src/drift/assets.js).
#   python3 build_city2_props.py
# city_tunlum: the linear LED overhead luminaire (source-models/incoming/ceiling-light, SM_overhead_light.fbx, 28k tris of
# heat-sink fins) -> 9k tris (the fins break up below that), its colour / metal / roughness / normal and emission maps; long axis to +Z, origin at the
# top (it hangs from its mounting face).
import sys, os, json, subprocess
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
S = D + '/tools/env/scripts'; IN = D + '/source-models/incoming'; OUT = D + '/public/drift/props'
BL = ['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec']
def conv(name, **spec):
    spec = dict(name=name, out=f'{OUT}/{name}.glb', **spec)
    r = subprocess.run(BL + ['-P', f'{S}/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
    print(name, *[l for l in r.stdout.splitlines() if l.startswith(('RESULT', 'CONVERT-ERROR', 'TEX-MISSING', 'MATINFO'))][-4:], flush=True)
T = f'{IN}/ceiling-light/textures/SM_Overhead_light_M_Overhead_light_'
conv('city_tunlum', src=f'{IN}/ceiling-light/source/SM_overhead_light.fbx', tris=9000, maxtex=512, alpha='$^', weld=0.0005,
     texmat={'.': {'color': T + 'BaseColor.1001.png', 'metal': T + 'Metallic.1001.png', 'rough': T + 'Roughness.1001.png', 'normal': T + 'Normal.1001.png', 'emit': T + 'Emissive.1001.png', 'emit_k': 4.0}})
