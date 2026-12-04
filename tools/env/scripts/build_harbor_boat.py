#!/usr/bin/env python3
# [harb2] Harbor Yard's fishing boat: source-models/incoming/fishing-boat_1 (fishboat.FBX, a weathered 13 m trawler, 14k tris,
# old-style diffuse + normal maps, no alpha: JPEG maps; webp export left empty texture slots) -> public/drift/props/boat_fishing_hy.glb (Volcano Island's boat_fishing is the same model, its own build) (decimated, 1024 px maps, bow +Z, origin on the keel).
# The maker's placard on the accessories map (a liferaft maker's name) is painted out first (source-models/_prep/fishboat_b/).
# The other download (fishing-boat.zip, a 1.07M-tri stylised UDIM sculpt) was the weaker fit for the realistic harbor.
#   python3 -I build_harbor_boat.py
import os, json, subprocess
from PIL import Image
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
IN = D + '/source-models/incoming/fishing-boat_1'; T = IN + '/textures'; PREP = D + '/source-models/_prep/fishboat_b'
os.makedirs(PREP, exist_ok=True)
im = Image.open(T + '/bateau_peche_accessoires.png').convert('RGB')   # the placard at (103..195, 286..404): plain painted steel over it
im.paste(im.crop((2, 280, 52, 410)), (98, 280)); im.paste(im.crop((2, 280, 54, 410)), (148, 280)); im.save(PREP + '/bateau_peche_accessoires_clean.png')
MAP = {'bateau_peche_coque': 'coque', 'bouee_sauvetage': 'bouee_sauvetage', 'metal': 'matreau', 'pneu': 'pneu', 'bouee': 'bouee', 'chalut': 'chalut',
       'aerations': 'aeration', 'accessoires': 'accessoires', 'helice': 'helice', 'machinerie': 'machinerie', 'rembarde': 'rembarde', 'eclairage': 'eclairage'}
tm = {}
for mat, key in MAP.items():
    col = PREP + '/bateau_peche_accessoires_clean.png' if key == 'accessoires' else next(f'{T}/{f}' for f in sorted(os.listdir(T)) if f.startswith(f'bateau_peche_{key}.'))
    d = {'color': col}
    if os.path.exists(f'{T}/bateau_peche_{key}_nmap.png'): d['normal'] = f'{T}/bateau_peche_{key}_nmap.png'
    tm[f'^{mat}$'] = d
spec = dict(name='boat_fishing_hy', out=D + '/public/drift/props/boat_fishing_hy.glb', src=IN + '/source/fishboat.FBX', rotz=-90, tris=9000, maxtex=1024,
            alpha='$^', ds='^rembarde$', webp=False, rough=0.62, metal=0.1, texmat=tm)
r = subprocess.run(['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec', '-P', D + '/tools/env/scripts/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
print(*[l for l in r.stdout.splitlines() if l.startswith(('RESULT', 'CONVERT-ERROR', 'TEX-MISSING'))], sep='\n')
