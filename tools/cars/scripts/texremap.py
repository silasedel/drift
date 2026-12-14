# [car3] texremap.py <old car.glb> <new car.glb> <edits.json> <id> <out.json>: a glbtexedit.py entry written against the image
# indices of an older build of the car, moved onto the same images (by image name) in a new build. Run with python3 -P.
import json, struct, sys
def names(p):
    b = open(p, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]
    return [im.get('name', '') for im in json.loads(b[20:20 + jl]).get('images', [])]
old, new, ed, cid, out = sys.argv[1:6]
o, n = names(old), names(new); E = json.load(open(ed))[cid]; R = {}
for k, v in E.items():
    nm = o[int(k)]
    if nm not in n: print('texremap: image gone', k, nm); continue
    R[str(n.index(nm))] = v; print('texremap', cid, k, '->', n.index(nm), nm)
json.dump({cid: R}, open(out, 'w'))
