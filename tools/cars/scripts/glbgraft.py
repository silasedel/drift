# glbgraft.py <dst car.glb> <src car.glb> --mat <regex> [--skip <regex>] [--box x0,y0,z0,x1,y1,z1] [--offset dx,dy,dz] [--name n]
# Graft parts of one prepared car into another: every primitive under the source's `body` node whose material name matches
# --mat (and not --skip) is copied into the destination GLB, keeping only the triangles whose centre lies inside --box (game
# frame, source car's coordinates: forward -Z, right +X, up +Y), moved by --offset, under a new child node of the destination's
# `body` node (so the runtime treats it as body: roles from the material name prefix). Materials, textures, images and samplers
# come along (images re-used by several grafted materials are copied once). For a source model that has no cabin at all: the
# Chaser takes the Altezza's interior (same maker and era, right-hand drive). Rewrites the destination in place.
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import json, re, struct, sys
import numpy as np

dst_p, src_p = sys.argv[1], sys.argv[2]; args = sys.argv[3:]
def opt(k, d=None): return args[args.index(k) + 1] if k in args else d
MAT = re.compile(opt('--mat'), re.I); SKIP = re.compile(opt('--skip'), re.I) if opt('--skip') else None
BOX = np.array([float(v) for v in opt('--box', '-9,-9,-9,9,9,9').split(',')]).reshape(2, 3)
OFF = [float(v) for v in opt('--offset', '0,0,0').split(',')]; NAME = opt('--name', 'graft')

def read(p):
    b = open(p, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); o = 20 + jl
    bl = struct.unpack('<I', b[o:o + 4])[0]; return j, bytearray(b[o + 8:o + 8 + bl])
D, dbin = read(dst_p); S, sbin = read(src_p)
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def sacc(i):
    a = S['accessors'][i]; v = S['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
    if st:
        raw = np.frombuffer(bytes(sbin), dtype=np.uint8, count=st * a['count'], offset=off).reshape(a['count'], st)
        return raw[:, :n * np.dtype(dt).itemsize].copy().view(dt).reshape(a['count'], n)
    return np.frombuffer(bytes(sbin), dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n).copy()
def put(arr, target=None):
    """append a typed array to the destination buffer, return a new accessor index"""
    global dbin
    while len(dbin) % 4: dbin.append(0)
    raw = arr.tobytes(); bv = {'buffer': 0, 'byteOffset': len(dbin), 'byteLength': len(raw)}
    if target: bv['target'] = target
    dbin += raw; D['bufferViews'].append(bv)
    a = {'bufferView': len(D['bufferViews']) - 1, 'componentType': {np.dtype(np.float32): 5126, np.dtype(np.uint32): 5125}[arr.dtype],
         'count': int(arr.shape[0]) if arr.ndim > 1 else int(arr.size), 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[arr.shape[1] if arr.ndim > 1 else 1]}
    if arr.ndim > 1 and arr.shape[1] == 3 and target == 34962: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    D['accessors'].append(a); return len(D['accessors']) - 1
img_map, tex_map, smp_map, mat_map = {}, {}, {}, {}
def copy_img(i):
    if i in img_map: return img_map[i]
    im = dict(S['images'][i]); v = S['bufferViews'][im['bufferView']]; raw = bytes(sbin[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    global dbin
    while len(dbin) % 4: dbin.append(0)
    D['bufferViews'].append({'buffer': 0, 'byteOffset': len(dbin), 'byteLength': len(raw)}); dbin += raw
    im['bufferView'] = len(D['bufferViews']) - 1; im.pop('name', None); D.setdefault('images', []).append(im); img_map[i] = len(D['images']) - 1; return img_map[i]
def copy_tex(ti):
    if ti in tex_map: return tex_map[ti]
    t = dict(S['textures'][ti]); t['source'] = copy_img(t['source'])
    if 'sampler' in t:
        si = t['sampler']
        if si not in smp_map: D.setdefault('samplers', []).append(dict(S['samplers'][si])); smp_map[si] = len(D['samplers']) - 1
        t['sampler'] = smp_map[si]
    D.setdefault('textures', []).append(t); tex_map[ti] = len(D['textures']) - 1; return tex_map[ti]
def fix_refs(o):
    if isinstance(o, dict):
        for k, v in list(o.items()):
            if k.endswith('Texture') and isinstance(v, dict) and 'index' in v: v = dict(v); v['index'] = copy_tex(v['index']); o[k] = v
            else: fix_refs(v)
    elif isinstance(o, list):
        for v in o: fix_refs(v)
def copy_mat(mi):
    if mi in mat_map: return mat_map[mi]
    m = json.loads(json.dumps(S['materials'][mi])); fix_refs(m)
    D['materials'].append(m); mat_map[mi] = len(D['materials']) - 1; return mat_map[mi]
def mat4(nd):
    t = nd.get('translation', [0, 0, 0]); r = nd.get('rotation', [0, 0, 0, 1]); s = nd.get('scale', [1, 1, 1]); x, y, z, w = r
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(s)[None, :]; M[:3, 3] = t; return M
prims = []; ntri = 0
def walk(ni, P, inbody):
    global ntri
    nd = S['nodes'][ni]; M = P @ mat4(nd); body = inbody or nd.get('name') == 'body'
    if body and 'mesh' in nd:
        for p in S['meshes'][nd['mesh']]['primitives']:
            mn = S['materials'][p['material']]['name'] if 'material' in p else ''
            if not MAT.search(mn) or (SKIP and SKIP.search(mn)): continue
            pos = sacc(p['attributes']['POSITION']).astype(np.float64); pos = (M[:3, :3] @ pos.T).T + M[:3, 3]
            idx = sacc(p['indices']).reshape(-1, 3).astype(np.uint32) if 'indices' in p else np.arange(len(pos), dtype=np.uint32).reshape(-1, 3)
            c = pos[idx].mean(1); keep = np.all((c >= BOX[0]) & (c <= BOX[1]), 1)
            if not keep.any(): continue
            idx = idx[keep]; used = np.unique(idx); remap = np.zeros(len(pos), dtype=np.uint32); remap[used] = np.arange(len(used), dtype=np.uint32)
            attrs = {'POSITION': put((pos[used] + OFF).astype(np.float32), 34962)}
            for k in ('NORMAL', 'TEXCOORD_0', 'TEXCOORD_1'):
                if k in p['attributes']:
                    a = sacc(p['attributes'][k]).astype(np.float32)
                    if k == 'NORMAL': a = (M[:3, :3] @ a.T).T.astype(np.float32); a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
                    attrs[k] = put(np.ascontiguousarray(a[used]), 34962)
            prims.append({'attributes': attrs, 'indices': put(remap[idx].reshape(-1).astype(np.uint32), 34963), 'material': copy_mat(p['material'])})
            ntri += len(idx); print('graft', mn, len(idx), 'tris')
    for c in nd.get('children', []): walk(c, M, body)
for r in S['scenes'][S.get('scene', 0)]['nodes']: walk(r, np.eye(4), False)
D['meshes'].append({'name': NAME, 'primitives': prims}); D['nodes'].append({'name': NAME, 'mesh': len(D['meshes']) - 1})
body = next(i for i, n in enumerate(D['nodes']) if n.get('name') == 'body'); D['nodes'][body].setdefault('children', []).append(len(D['nodes']) - 1)
while len(dbin) % 4: dbin.append(0)
D['buffers'][0]['byteLength'] = len(dbin)
js = json.dumps(D, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(dst_p, 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(dbin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(dbin), 0x004E4942) + bytes(dbin))
print('glbgraft', dst_p.split('/')[-2], '<-', src_p.split('/')[-2], len(prims), 'primitives', ntri, 'tris')
