#!/usr/bin/env python3
# [imp] The user's December model downloads (source-models/incoming/*) -> game props in public/drift/props/ (registered in
# src/drift/assets.js, the [imp] block after the generated tables). Runs Blender one job at a time: nice -n 15 blender -b -t 2.
#   python3 -I build_import_props.py <scratch dir> [group ...]     groups: signs ships bollard cacti juniper sage (default all)
# Each prop prints its RESULT line from conv.py (size in three.js axes, tris, bytes).
import sys, os, json, subprocess, glob

TMP = sys.argv[1]; os.makedirs(TMP, exist_ok=True)
WANT = set(sys.argv[2:]) or {'signs', 'ships', 'bollard', 'cacti', 'juniper', 'sage'}
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
S = D + '/tools/env/scripts'; IN = D + '/source-models/incoming'; OUT = D + '/public/drift/props'
BL = ['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec']

def blender(script, *args):
    r = subprocess.run(BL + ['-P', f'{S}/{script}', '--', *args], capture_output=True, text=True)
    return r.stdout.splitlines()
def conv(name, **spec):
    spec = dict(name=name, out=f'{OUT}/{name}.glb', **spec)
    lines = blender('conv.py', json.dumps(spec))
    print(name, *[l for l in lines if l.startswith(('RESULT', 'CONVERT-ERROR', 'TEX-MISSING', 'ARRANGE-MISS'))][-3:], flush=True)

# ---- Japanese road signs (japanese-road-signs-28-road-signs-and-more): the pack is one FBX with the signs on a grid. Each
# 7.4k-tri round plate is planar-dissolved first (prep_decimate.py), then one sign assembly (plate, 2.5 m pole, clamps) is
# cut out by its grid cell. The plates' alpha links (a second copy of the face image) made the faces punch through: dropped.
if 'signs' in WANT:
    prep = f'{TMP}/jp_prep.blend'
    if not os.path.exists(prep):
        blender('prep_decimate.py', f'{IN}/japanese-road-signs-28-road-signs-and-more/source/Japanese_Road Signs_Pack.fbx', prep,
                json.dumps({'^(base|Base)': 160, 'Mirroir': 700, 'Poteau': 1200, '.': 120}), '1.0')
    for name, x, y, drop in (('jp_speed40', -4.9, 0, None), ('jp_speed50', -4.9, -1, None), ('jp_speed60', -4.9, -2, None),
                             ('jp_noentry', -3.7, -1, None), ('jp_stop', 0, -1, None), ('jp_slow', 0, 0, 'Text_Sign')):
        conv(name, src=prep, box=[x - 0.4, y - 0.5, -1, x + 0.4, y + 0.3, 6], drop=drop, maxtex=1024, alpha='$^', pivot_pole=True, mergemat={'^Fix': 'Support'})   # clamps share the pole's metal: 2 draws
