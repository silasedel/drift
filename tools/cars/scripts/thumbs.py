# thumbs.py <project_root> [ids...]: car-grid thumbnails dev/shots/thumb_<id>.jpg -> public/drift/cars/<id>/thumb.webp
# (640 x 400, WebP q82). Make the shots first in the game's console on /?dev (garage scene, fixed 3/4-front pose):
#   const G = await import('/dev/garage_shots.js'); await G.thumbs()          // every car; or G.thumbs(['ae86', 's13'])
# A car with no thumb.webp still gets one at runtime (photographed in the garage while the car grid is open).
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import os, sys
from PIL import Image
ROOT = sys.argv[1]; ONLY = sys.argv[2:]
SHOTS = os.path.join(ROOT, 'dev', 'shots'); CARS = os.path.join(ROOT, 'public', 'drift', 'cars')
for f in sorted(os.listdir(SHOTS)):
    if not (f.startswith('thumb_') and f.endswith('.jpg')): continue
    cid = f[6:-4]
    if (ONLY and cid not in ONLY) or not os.path.isdir(os.path.join(CARS, cid)): continue
    im = Image.open(os.path.join(SHOTS, f)).convert('RGB')
    if im.width > 640: im = im.resize((640, round(im.height * 640 / im.width)), Image.LANCZOS)
    p = os.path.join(CARS, cid, 'thumb.webp'); im.save(p, 'WEBP', quality=82, method=6)
    print('thumb', cid, im.size, os.path.getsize(p))
