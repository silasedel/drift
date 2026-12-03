# carpoints.py <car.glb> [--rhd] : suggest extra.json points for a prepared car (game frame: forward -Z, right +X, up +Y).
#   exhausts: round tube openings (any material) in the last 35 cm of the car, below 0.55 m
#   plates:   bumper surface on the centre line at the usual plate heights, front and rear, with the surface slope
#   driver:   hip / steering wheel from the windscreen base (left-hand drive unless --rhd)
# Prints a JSON object to paste into tools/cars/cfg/extra.json (check it on the car: dev/garage_shots.js).
import json, struct, sys
import numpy as np

path = sys.argv[1]; rhd = '--rhd' in sys.argv
b = open(path, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); binc = b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
    if st:
        raw = np.frombuffer(binc, dtype=np.uint8, count=st * a['count'], offset=off).reshape(a['count'], st)
        return raw[:, :n * np.dtype(dt).itemsize].copy().view(dt).reshape(a['count'], n)
    return np.frombuffer(binc, dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n)
def mat4(nd):
    if 'matrix' in nd: return np.array(nd['matrix'], dtype=np.float64).reshape(4, 4).T
    t = nd.get('translation', [0, 0, 0]); r = nd.get('rotation', [0, 0, 0, 1]); s = nd.get('scale', [1, 1, 1])
    x, y, z, w = r
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(s)[None, :]; M[:3, 3] = t; return M
tris = []   # (mat name, node name, verts Nx3x3)
def walk(ni, P, inbody):
    nd = j['nodes'][ni]; M = P @ mat4(nd); nm = nd.get('name', '')
    body = inbody or nm == 'body'
    if 'mesh' in nd and body:
        for pr in j['meshes'][nd['mesh']]['primitives']:
            pos = acc(pr['attributes']['POSITION']).astype(np.float64); pos = (M[:3, :3] @ pos.T).T + M[:3, 3]
            idx = acc(pr['indices']).reshape(-1, 3) if 'indices' in pr else np.arange(len(pos)).reshape(-1, 3)
            mn = j['materials'][pr['material']]['name'] if 'material' in pr else ''
            tris.append((mn, nm, pos[idx]))
    for c in nd.get('children', []): walk(c, M, body)
for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4), False)
allv = np.concatenate([t[2].reshape(-1, 3) for t in tris]); zmin, zmax = allv[:, 2].min(), allv[:, 2].max(); H = allv[:, 1].max()
r3 = lambda v: round(float(v), 3)
# ---- plates: cast along the centre line (|x| < 0.12) at heights, keep the outermost surface and its slope
def surface(front, y0, y1):
    best = None
    for mn, nd, T in tris:
        if mn.split(':')[0] in ('glass', 'lens', 'lamp_head', 'lamp_tail', 'glass_red', 'glass_amber', 'under', 'interior'): continue
        c = T.mean(1); sel = (np.abs(c[:, 0]) < 0.12) & (c[:, 1] > y0) & (c[:, 1] < y1)
        if not sel.any(): continue
        zz = c[sel, 2]; k = np.argmin(zz) if front else np.argmax(zz)
        if best is None or (zz[k] < best[0] if front else zz[k] > best[0]):
            t = T[sel][k]; n = np.cross(t[1] - t[0], t[2] - t[0]); n /= (np.linalg.norm(n) + 1e-9); best = (zz[k], n)
    return best
def plate(front):
    cands = []
    for y in np.arange(0.3, 0.8, 0.02):
        s = surface(front, y - 0.04, y + 0.04)
        if s: cands.append((y, s[0], s[1]))
    if not cands: return None
    # the flattest, most vertical stretch about 16 cm tall, nearest the bumper's outermost point
    best = None
    for i in range(len(cands) - 4):
        seg = cands[i:i + 5]; zs = np.array([c[1] for c in seg]); ny = np.mean([abs(c[2][1]) for c in seg])
        sc = np.ptp(zs) + ny * 0.1
        if best is None or sc < best[0]: best = (sc, seg[2])
    y, z, n = best[1]; slope = -(n[1] / n[2]) if abs(n[2]) > 1e-3 else 0.0
    return [0, r3(y), r3(z + (-0.006 if front else 0.006)), r3(max(-0.5, min(0.5, slope)))]
# ---- exhausts: small round islands near the tail and low
ex = []
for mn, nd, T in tris:
    c = T.mean(1); sel = (c[:, 2] > zmax - 0.4) & (c[:, 1] < 0.6) & (c[:, 1] > 0.08)
    if sel.sum() < 12: continue
    P = T[sel].reshape(-1, 3); key = np.round(P * 400).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    par = np.arange(inv.max() + 1)
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    tri_v = inv.reshape(-1, 3)
    for t in tri_v:
        a = f(t[0])
        for v in t[1:]:
            bb = f(v)
            if bb != a: par[bb] = a
    roots = np.array([f(t[0]) for t in tri_v]); Ts = T[sel]
    for rt in np.unique(roots):
        q = Ts[roots == rt].reshape(-1, 3); mnp, mxp = q.min(0), q.max(0); d = mxp - mnp
        if 0.045 < d[0] < 0.18 and 0.045 < d[1] < 0.18 and abs(d[0] - d[1]) < 0.35 * max(d[0], d[1]) and d[2] > 0.04 and len(q) > 24:
            ex.append([r3((mnp[0] + mxp[0]) / 2), r3((mnp[1] + mxp[1]) / 2), r3(mxp[2]), mn])
# merge duplicates (inner/outer walls)
ex.sort(key=lambda e: e[0]); m = []
for e in ex:
    if m and abs(m[-1][0] - e[0]) < 0.05 and abs(m[-1][1] - e[1]) < 0.05: m[-1][2] = max(m[-1][2], e[2]); continue
    m.append(e)
# ---- driver: windscreen base = lowest glass point in the front half near the centre line
g = np.concatenate([T.reshape(-1, 3) for mn, nd, T in tris if mn.startswith('glass:')] or [np.zeros((0, 3))])
drv = None
if len(g):
    ws = g[(np.abs(g[:, 0]) < 0.35) & (g[:, 2] < 0) & (g[:, 1] > 0.6)]
    if len(ws):
        base = ws[np.argmin(ws[:, 1])]; xs = 0.36 if rhd else -0.37
        drv = {'hip': [xs, r3(base[1] - 0.45), r3(base[2] + 0.9)], 'wheel': [xs, r3(base[1] - 0.05), r3(base[2] + 0.45)]}
print(json.dumps({'exhausts': [e[:3] for e in m], 'exhaustMats': [e[3] for e in m], 'plates': {'front': plate(True), 'rear': plate(False)}, 'driver': drv, 'height': r3(H)}))
