#!/usr/bin/env python3
# [imp] ASCII FBX 6.1 (Tree IT exports, e.g. the juniper download) -> OBJ + MTL. Blender and assimp refuse FBX 6 ASCII.
# Reads every Model's Vertices / PolygonVertexIndex / ByVertice UVs; one material per model, named after its texture
# (bark_* for the trunk, leaves_* for the branch cards so the game's LEAF regex picks them up). Y up, units as stored.
#   python3 -I fbx6_to_obj.py <in.fbx> <out.obj>
import sys, re, os

src, out = sys.argv[1], sys.argv[2]
txt = open(src, encoding='latin-1').read()

def arr(block, key):
    m = re.search(r'\n\s*' + key + r':\s*([-0-9eE.,\s]+)', block)
    return [float(v) for v in re.split(r'[,\s]+', m.group(1).strip()) if v] if m else []

models = [(m.start(), m.group(1)) for m in re.finditer(r'\n Model: "Model::([^"]+)", "Mesh"', txt)]
ends = [p for p, _ in models[1:]] + [txt.find('\n Texture:') if '\n Texture:' in txt else len(txt)]
tex = dict(re.findall(r'Connect: "OO", "Texture::([^"]+)", "Model::([^"]+)"', txt))
texfile = {k: v for k, v in re.findall(r'Texture: "Texture::([^"]+)", ""\s*\{[^}]*?RelativeFilename: "([^"]+)"', txt)}
by_model = {m: t for t, m in tex.items()}
base = os.path.splitext(out)[0]; mtl = base + '.mtl'
o = [f'mtllib {os.path.basename(mtl)}']; mt = []; vo = 0
for (p, name), e in zip(models, ends):
    b = txt[p:e]
    V = arr(b, 'Vertices'); I = [int(v) for v in arr(b, 'PolygonVertexIndex')]; UV = arr(b, 'UV')
    t = by_model.get(name); f = texfile.get(t, ''); leafy = bool(re.search(r'branch|leaf|needle|foliage', f, re.I))
    mname = ('leaves_' if leafy else 'bark_') + re.sub(r'\W+', '_', os.path.splitext(f)[0] or name)
    mt.append((mname, f))
    o.append(f'o {name}'); o.append(f'usemtl {mname}')
    for i in range(0, len(V), 3): o.append(f'v {V[i]} {V[i+1]} {V[i+2]}')
    for i in range(0, len(UV), 2): o.append(f'vt {UV[i]} {UV[i+1]}')
    poly = []
    for v in I:
        if v < 0: poly.append(-v - 1); o.append('f ' + ' '.join(f'{k+1+vo}/{k+1+vo}' for k in poly)); poly = []
        else: poly.append(v)
    vo += len(V) // 3
    print(name, len(V) // 3, 'verts', sum(1 for v in I if v < 0), 'polys', mname)
open(out, 'w').write('\n'.join(o) + '\n')
open(mtl, 'w').write('\n'.join(f'newmtl {n}\nKd 1 1 1\nmap_Kd {f}\n' for n, f in mt))
