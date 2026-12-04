# [evrace] post_evrace.py <out_dir> <ids...>: clean-up after prep.py + glbtex.py for the [evrace] cars, from tools/cars/cfg/post_evrace.json
#   kill: [box "x0,y0,z0,x1,y1,z1", max island size (m, diagonal), material regex or null] -> glbkill.py (emblems modelled as geometry)
#   tex:  {image index or exact image name: [[x0, y0, x1, y1, mode], ...]} -> glbtexedit.py (logos / lettering painted out of textures;
#         rects in 0..10 grid units of the image, mode median | col | #rrggbb; normal maps are flattened with #8080ff)
# <out_dir>/<id>/car.glb is rewritten in place. Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import json, os, struct, subprocess, sys
OUT = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
C = json.load(open(os.path.join(HERE, '..', 'cfg', 'post_evrace.json')))
for k in sys.argv[2:]:
    g = os.path.join(OUT, k, 'car.glb')
    for box, mx, mat in C['kill'].get(k, []):
        r = subprocess.run([sys.executable, '-P', os.path.join(HERE, 'glbkill.py'), g, '--kill', box, '--max', str(mx)] + (['--mat', mat] if mat else []), capture_output=True, text=True)
        print(k, (r.stdout.strip().splitlines() or [''])[-1], r.stderr.strip()[-200:])
    if k in C['tex']:
        b = open(g, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; names = [im.get('name', '') for im in json.loads(b[20:20 + jl]).get('images', [])]
        T = {(i if i.isdigit() else str(names.index(i))): v for i, v in C['tex'][k].items()}
        e = os.path.join(OUT, '_edits_%s.json' % k); json.dump({k: T}, open(e, 'w'))
        r = subprocess.run([sys.executable, '-P', os.path.join(HERE, 'glbtexedit.py'), e, OUT], capture_output=True, text=True); os.remove(e)
        print(k, r.stdout.strip()[-200:], r.stderr.strip()[-300:])
