# platefit.py <project_root> [--write] [ids...]: fit every car's license plates flush on its bumper.
#   Per car (PLATES below, from the real car): the plate region (us 12 x 6 in, jp 330 x 165 mm, eu 520 x 110 mm, moto 7 x 4 in) and where the
#   real car mounts the front / rear plate (center x, center y in game metres; x < 0 = the car's left), or None where it has
#   no mount. Race cars carry no plates at all.
#   The plate rectangle is ray-cast along Z onto the body (a 9 x 5 grid of rays, outermost body hit; glass, lamps, lenses,
#   wheels and the underbody ignored), a plane is fitted through the hits (pitch dz/dy and yaw dz/dx), and the plate goes on
#   the outermost hit along that plane plus 2 mm: flush, never inside the bumper (facing level to 19 deg up, centered plates get no
#   yaw). Prints the worst gap behind the plate over solid body and the rays that looked through an opening.
#   --write puts { size: [w, h], front: [x, y, z, pitch, yaw] | null, rear: [...] } into manifest.json `plates`
#   (take /tmp/dw_carfiles.lock around it). src/drift/carmodel.js addPlates() reads it.
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import json, os, struct, sys
import numpy as np

ROOT = sys.argv[1]; WRITE = '--write' in sys.argv; ONLY = [a for a in sys.argv[2:] if not a.startswith('--')]
CARS = os.path.join(ROOT, 'public', 'drift', 'cars')
SIZE = {'us': (0.305, 0.152), 'jp': (0.330, 0.165), 'eu': (0.520, 0.110), 'moto': (0.178, 0.102)}   # [fun] moto: a US motorcycle plate (7 x 4 in: the Slingshot)
SKIP = ('glass', 'lens', 'lamp_head', 'lamp_tail', 'lamp', 'glass_red', 'glass_amber', 'under', 'interior', 'tire', 'rim', 'wheel', 'disc', 'caliper', 'engine')

# id: (region, front (x, y) | None, rear (x, y) | None)
PLATES = {}   # filled in from tools/cars/cfg/plates.json
PLATES.update({k: v for k, v in json.load(open(os.path.join(ROOT, "tools", "cars", "cfg", "plates.json"))).items() if not k.startswith("_")})

def load(path):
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
        t = nd.get('translation', [0, 0, 0]); r = nd.get('rotation', [0, 0, 0, 1]); s = nd.get('scale', [1, 1, 1]); x, y, z, w = r
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        M = np.eye(4); M[:3, :3] = R * np.array(s)[None, :]; M[:3, 3] = t; return M
    tris = []
    def walk(ni, P):
        nd = j['nodes'][ni]; M = P @ mat4(nd); nm = nd.get('name', '')
        if nm.startswith(('hub_', 'wheel_', 'steer_')): return
        if 'mesh' in nd:
            for pr in j['meshes'][nd['mesh']]['primitives']:
                mn = j['materials'][pr['material']]['name'] if 'material' in pr else ''
                if mn.split(':')[0] in SKIP: continue
                pos = acc(pr['attributes']['POSITION']).astype(np.float64); pos = (M[:3, :3] @ pos.T).T + M[:3, 3]
                idx = acc(pr['indices']).reshape(-1, 3) if 'indices' in pr else np.arange(len(pos)).reshape(-1, 3)
                tris.append(pos[idx.astype(np.int64)])
        for c in nd.get('children', []): walk(c, M)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    return np.concatenate(tris)

def zhits(T, x, y):
    # every z where a ray parallel to Z through (x, y) meets a triangle
    sel = (T[:, :, 0].min(1) <= x) & (T[:, :, 0].max(1) >= x) & (T[:, :, 1].min(1) <= y) & (T[:, :, 1].max(1) >= y)
    t = T[sel]
    if not len(t): return np.zeros(0)
    a, b, c = t[:, 0], t[:, 1], t[:, 2]
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    ok = np.abs(d) > 1e-14; d = np.where(ok, d, 1)
    l1 = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / d
    l2 = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / d
    l3 = 1 - l1 - l2; inside = ok & (l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6)
    return (l1 * a[:, 2] + l2 * b[:, 2] + l3 * c[:, 2])[inside]

def fit(T, front, x, y, w, h, zlim):
    # zlim: only hits within 0.45 m of the car's end count (no cabin / far-side surfaces). Each ray keeps its outermost hit;
    # a ray whose outermost hit lies over 8 cm behind the plate area's outermost point looks through an opening (grille,
    # intake): the plate bridges it on its bracket, so it does not steer the fit.
    pts = []; holes = 0; rays = []
    for u in np.linspace(-0.45, 0.45, 9):
        for v in np.linspace(-0.42, 0.42, 5):
            px, py = x + u * w, y + v * h; z = zhits(T, px, py)
            z = z[(z < zlim + 0.45)] if front else z[(z > zlim - 0.45)]
            rays.append((px, py, (z.min() if front else z.max()) if len(z) else None))
    zs = [r[2] for r in rays if r[2] is not None]
    if not zs: return None, 0, 0, 45
    env = min(zs) if front else max(zs)
    for px, py, z in rays:
        if z is None or abs(z - env) > 0.08: holes += 1; continue
        pts.append((px, py, z))
    P = np.array(pts); centered = abs(x) < 0.05
    def plane(P):
        A = np.c_[np.ones(len(P)), P[:, 1] - y] if centered else np.c_[np.ones(len(P)), P[:, 1] - y, P[:, 0] - x]
        for _ in range(4):                              # least squares, then drop the far outliers (a lip edge, a badge)
            coef, *_ = np.linalg.lstsq(A, P[:, 2], rcond=None); res = P[:, 2] - A @ coef
            keep = np.abs(res) < max(0.008, 2.0 * np.std(res))
            if keep.all() or keep.sum() < 8: break
            A, P = A[keep], P[keep]
        return coef
    if len(P) >= 15: coef = plane(P)
    else: coef = [env, 0.0] + ([] if centered else [0.0])   # mostly over an opening: hung level on its bracket
    # plates face level or a little up, never down at the road
    pitch = float(np.clip(coef[1], -0.12, 0.35) if front else np.clip(coef[1], -0.35, 0.12))
    yaw = 0.0 if centered else float(np.clip(coef[2], -0.4, 0.4))
    res = P[:, 2] - (pitch * (P[:, 1] - y) + yaw * (P[:, 0] - x)) if len(P) else np.array([0.0])
    out = res.min() if front else res.max()             # the outermost body point under the plate
    z = out + (-0.002 if front else 0.002)
    gap = float(np.max(np.abs(res - out)))               # worst gap between plate and body (over solid body)
    return [round(x, 3), round(y, 3), round(float(z), 4), round(pitch, 3), round(yaw, 3)], len(pts), gap, holes

man = json.load(open(os.path.join(CARS, 'manifest.json'))); res = {}
for c in man['cars']:
    cid = c['id']
    if ONLY and cid not in ONLY: continue
    if cid not in PLATES: print('NO PLATE CONFIG', cid); continue
    reg, F, R = PLATES[cid]
    if reg is None: res[cid] = None; print(cid, 'no plates'); continue
    T = load(os.path.join(CARS, cid, 'car.glb')); w, h = SIZE[reg]; d = c['dims']
    o = {'size': [w, h]}
    for end, p in (('front', F), ('rear', R)):
        if p is None: o[end] = None; continue
        q, n, gap, holes = fit(T, end == 'front', p[0], p[1], w, h, d['front'] if end == 'front' else d['rear'])
        o[end] = q; print('%-9s %-5s %s solid %2d holes %2d gap %.3f %s' % (cid, end, reg, n, holes, gap, q))
    res[cid] = o
if WRITE:
    man = json.load(open(os.path.join(CARS, 'manifest.json')))   # re-read: others may have written meanwhile
    for c in man['cars']:
        if c['id'] in res: c['plates'] = res[c['id']]
    s = json.dumps(man, indent=1, ensure_ascii=False)
    open(os.path.join(CARS, 'manifest.json'), 'w').write(s); print('manifest written', len(res))
