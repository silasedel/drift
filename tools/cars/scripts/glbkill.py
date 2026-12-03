# glbkill.py <car.glb> --list x0,y0,z0,x1,y1,z1 [--max 0.2]      list small connected islands of the body inside a box
#            <car.glb> --kill x0,y0,z0,x1,y1,z1 [--max 0.2] [--mat regex] [--mirror]   delete them (badges / emblems modelled as
# geometry) and rewrite the GLB in place. Game frame: forward -Z, right +X, up +Y. --mirror also applies the box mirrored in X.
# Only meshes under the `body` node; an island is removed only if it lies wholly inside the box and is smaller than --max (m).
import json, struct, sys, re
import numpy as np

path = sys.argv[1]; args = sys.argv[2:]
def opt(k, d=None):
    return args[args.index(k) + 1] if k in args else d
mode = '--kill' if '--kill' in args else '--list'
box = np.array([float(v) for v in opt(mode).split(',')]).reshape(2, 3); MAX = float(opt('--max', 0.2)); MAT = opt('--mat'); MIRROR = '--mirror' in args
boxes = [box] + ([np.array([[-box[1][0], box[0][1], box[0][2]], [-box[0][0], box[1][1], box[1][2]]])] if MIRROR else [])
b = bytearray(open(path, 'rb').read()); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(bytes(b[20:20 + jl])); BO = 20 + jl + 8
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC3': 3}
def view(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC.get(a['type'], 2 if a['type'] == 'VEC2' else 4)
    off = BO + v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
    if st: raise SystemExit('strided positions not supported')
    return np.frombuffer(b, dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n), off, dt
def mat4(nd):
    M = np.eye(4)
    if 'matrix' in nd: return np.array(nd['matrix']).reshape(4, 4).T
    if 'translation' in nd: M[:3, 3] = nd['translation']
    if 'rotation' in nd or 'scale' in nd: raise SystemExit('rotated/scaled body node not supported')
    return M
hits = 0
def walk(ni, P, inbody):
    global hits
    nd = j['nodes'][ni]; M = P @ mat4(nd) if inbody or nd.get('name') == 'body' else P
    body = inbody or nd.get('name') == 'body'
    if 'mesh' in nd and body:
        for pr in j['meshes'][nd['mesh']]['primitives']:
            mn = j['materials'][pr['material']]['name'] if 'material' in pr else ''
            if MAT and not re.search(MAT, mn, re.I): continue
            pos, _, _ = view(pr['attributes']['POSITION']); pos = pos.astype(np.float64) + M[:3, 3]
            idx, ioff, idt = view(pr['indices']); tri = idx.reshape(-1, 3).astype(np.int64)
            # islands by welded vertex position
            key = np.round(pos * 4000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
            par = np.arange(inv.max() + 1)
            def f(a):
                while par[a] != a: par[a] = par[par[a]]; a = par[a]
                return a
            tv = inv[tri]
            for t in tv:
                r = f(t[0])
                for v in t[1:]:
                    q = f(v)
                    if q != r: par[q] = r
            roots = np.array([f(t[0]) for t in tv]); kill = np.zeros(len(tri), bool)
            for rt in np.unique(roots):
                sel = roots == rt; P_ = pos[tri[sel]].reshape(-1, 3); lo, hi = P_.min(0), P_.max(0)
                if np.linalg.norm(hi - lo) > MAX: continue
                for bx in boxes:
                    if (lo >= bx[0]).all() and (hi <= bx[1]).all():
                        print('island', mn, 'tris', int(sel.sum()), 'centre', np.round((lo + hi) / 2, 3).tolist(), 'size', np.round(hi - lo, 3).tolist()); kill |= sel; break
            if mode == '--kill' and kill.any():
                t2 = tri.copy(); t2[kill] = t2[kill][:, :1]          # degenerate: all three corners on the first vertex
                b[ioff:ioff + idx.nbytes] = t2.astype(idt).tobytes(); hits += int(kill.sum())
    for c in nd.get('children', []): walk(c, M, body)
for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4), False)
if mode == '--kill':
    open(path, 'wb').write(bytes(b)); print('killed tris', hits)
