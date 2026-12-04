#!/usr/bin/env python3
# [harb3] Harbor Yard: the user's container-terminal pack (source-models/incoming/city-pack-trees-props-and-containers/source/
# periphery_sketchfab.glb, real-size models in metres) -> public/drift/props/: the rubber-tyred gantry crane (c_rtg), the reach
# stacker (c_reach), and two more 20 ft box types (open top with a tarp, tank container). The containers' atlas carries
# made-up owner names and emblems (a band across every livery): painted out first with the plain corrugated band of the same
# livery (source-models/_prep/periphery/, see the extraction in the [harb3] notes), so no box carries a logo.
#   python3 -I build_harbor_periphery.py
import os, json, subprocess
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
SRC = D + '/source-models/incoming/city-pack-trees-props-and-containers/source/periphery_sketchfab.glb'; PREP = D + '/source-models/_prep/periphery'
PROPS = {'color': PREP + '/props.021_мелочь_цвет.jpg', 'normal': PREP + '/props_nrm.jpg'}
CONT = {'color': PREP + '/containers_clean.jpg', 'normal': PREP + '/cont_nrm_clean.png'}
JOBS = [
  dict(name='harbor_rtg', keep='^c_rtg_High$', texmat={'^props': PROPS}, rough=0.62, metal=0.35, tris=4300),
  dict(name='harbor_reach', keep='^c_reach_High$', texmat={'^props': PROPS}, rough=0.6, metal=0.3, tris=2200),
  dict(name='cont_tank20', keep='^c20tank_High$', texmat={'^containers': CONT}, rough=0.7, metal=0.3, tris=400),
  dict(name='cont_ot20', keep='^c20ot_High$', texmat={'^containers': CONT}, rough=0.75, metal=0.2, tris=400),
]
for j in JOBS:
  spec = dict(src=SRC, out=D + '/public/drift/props/' + j['name'] + '.glb', maxtex=2048, webp=False, alpha='$^', ds='$^', **j)
  r = subprocess.run(['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec', '-P', D + '/tools/env/scripts/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
  print(j['name'], *[l for l in r.stdout.splitlines() if l.startswith(('RESULT', 'CONVERT-ERROR', 'TEX-MISSING', 'ARRANGE'))], sep='\n  ')
