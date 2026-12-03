#!/usr/bin/env python3
# [rr] Red Rock scrub props -> public/drift/props/rr_sage.glb, rr_sage_lo.glb (registered in src/drift/assets.js, [rr] block).
# Source: Poly Haven wild_rooibos_bush (CC0), from the user's SilasStories project. Its leaf atlas is a JPEG with no alpha,
# so a cut-out mask is made from the black background and the needles are pulled toward the grey-green of Mormon tea /
# sagebrush; the two lightest of its five LODs (d 2.7k tris, e 1.2k tris) are converted with conv.py, 1 m tall.
# usage: python3 build_redrock_props.py <scratch dir>     (runs Blender: nice -n 15 blender -b -t 2, one job at a time)
import sys, os, json, subprocess
import numpy as np
from PIL import Image, ImageFilter

TMP = sys.argv[1]
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
M = os.path.expanduser('~/Downloads/Apps_Games/SilasStories/01-atari-burial/assets/ph/models/wild_rooibos_bush')

im = np.asarray(Image.open(M + '/textures/wild_rooibos_bush_diff_1k.jpg').convert('RGB'), np.float32) / 255
L = im @ np.array([0.2126, 0.7152, 0.0722])
a = np.clip((L - 0.035) / 0.06, 0, 1)
a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)), np.float32) / 255
sage = np.array([0.62, 0.68, 0.56]) * np.clip(L[..., None] / max(L[a > 0.5].mean(), 1e-3), 0.4, 1.6)
top = np.zeros(L.shape + (1,)); top[:int(L.shape[0] * 0.2)] = 1          # the needle rows of the atlas; twigs keep their bark colour
out = im * (1 - top * 0.75) + sage * top * 0.75
rgba = os.path.join(TMP, 'sage_rgba.png')
Image.fromarray((np.dstack([np.clip(out, 0, 1), a]) * 255 + 0.5).astype(np.uint8), 'RGBA').save(rgba)

for name, lod in (('rr_sage', 'd'), ('rr_sage_lo', 'e')):
    spec = dict(name=name, src=M + '/wild_rooibos_bush.gltf', out=f'{D}/public/drift/props/{name}.glb', keep=f'wild_rooibos_bush_{lod}$', height=1.0,
                texmat={'(?i)leaves|twigs': {'color': rgba, 'color_alpha': True}}, alpha='(?i)leaves|twigs', ds='(?i)leaves|twigs', maxtex=512, weld=0)
    r = subprocess.run(['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec', '-P', D + '/tools/env/scripts/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
    print([l for l in r.stdout.splitlines() if 'RESULT' in l or 'ERROR' in l][-2:])
