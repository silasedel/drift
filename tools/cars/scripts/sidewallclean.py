# sidewallclean.py <project_root> [ids...]: take the lettering off the tire sidewalls of prepared car.glb files (project
# rule: no logos or branding anywhere). prep.py's retex_sidewall() printed a fictional "FULL LOCK" mark into each tire's
# sidewall texels; this maps the same texels again (the tire faces that look along the axle, rasterized through their UVs,
# with the same bleed) and repaints them as plain rubber:
#   colour: every texel takes the median of the sidewall texels at its own radius (the molded rings stay, the letters go)
#   normal: rebuilt from the molded rings alone, the way retex_sidewall() built it, without the letters
# Skips ids passed with --skip. Re-running is harmless.
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import io, json, os, sys
import numpy as np
from PIL import Image
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import glbimg

ROOT = sys.argv[1]; args = sys.argv[2:]
SKIP = set(args[args.index('--skip') + 1].split(',')) if '--skip' in args else set()
ONLY = [a for a in args if not a.startswith('--') and (not '--skip' in args or a != args[args.index('--skip') + 1])]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def acc(j, binc, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = CT[a['componentType']]; n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride')
    if st:
        raw = np.frombuffer(binc, dtype=np.uint8, count=st * a['count'], offset=off).reshape(a['count'], st)
        out = raw[:, :n * np.dtype(dt).itemsize].copy().view(dt).reshape(a['count'], n)
    else: out = np.frombuffer(binc, dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n)
    out = out.astype(np.float64)
    if a.get('normalized') and dt != np.float32: out /= np.iinfo(dt).max
    return out

def blur(a):
    for _ in range(2): a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5.0
    return a

def coverage(tris_uv, tris_p, W, H):
    rmap = np.full((H, W), -1.0)
    for tu, pt in zip(tris_uv, tris_p):
        tu = tu * (W, H); rr = np.hypot(pt[:, 1], pt[:, 2])
        x0 = int(max(0, np.floor(tu[:, 0].min() - 1))); x1 = int(min(W - 1, np.ceil(tu[:, 0].max() + 1)))
        y0 = int(max(0, np.floor(tu[:, 1].min() - 1))); y1 = int(min(H - 1, np.ceil(tu[:, 1].max() + 1)))
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (tu[1, 1] - tu[2, 1]) * (tu[0, 0] - tu[2, 0]) + (tu[2, 0] - tu[1, 0]) * (tu[0, 1] - tu[2, 1])
        if abs(d) < 1e-9: continue
        w0 = ((tu[1, 1] - tu[2, 1]) * (gx - tu[2, 0]) + (tu[2, 0] - tu[1, 0]) * (gy - tu[2, 1])) / d
        w1 = ((tu[2, 1] - tu[0, 1]) * (gx - tu[2, 0]) + (tu[0, 0] - tu[2, 0]) * (gy - tu[2, 1])) / d
        w2 = 1 - w0 - w1; eps = -0.12
        ins = (w0 >= eps) & (w1 >= eps) & (w2 >= eps)
        if ins.any(): sub = (slice(y0, y1 + 1), slice(x0, x1 + 1)); rmap[sub][ins] = (w0 * rr[0] + w1 * rr[1] + w2 * rr[2])[ins]
    return rmap

def image(j, binc, ii):
    I = Image.open(io.BytesIO(glbimg.view(j, binc, j['images'][ii]['bufferView'])))
    mode = 'RGBA' if I.mode in ('RGBA', 'LA', 'P') else 'RGB'
    return np.asarray(I.convert(mode)).astype(np.float64), mode

man = json.load(open(os.path.join(ROOT, 'public', 'drift', 'cars', 'manifest.json')))
for c in man['cars']:
    cid = c['id']
    if (ONLY and cid not in ONLY) or cid in SKIP: continue
    path = os.path.join(ROOT, 'public', 'drift', 'cars', cid, 'car.glb'); j, binc = glbimg.read(path)
    src = lambda t: j['textures'][t['index']]['source'] if t else None
    # sidewall faces of one wheel (FL), grouped by the tire material's colour image
    jobs = {}
    for nd in j['nodes']:
        if not nd.get('name', '').startswith('wheelmesh_FL') or 'mesh' not in nd: continue
        for pr in j['meshes'][nd['mesh']]['primitives']:
            m = j['materials'][pr['material']] if 'material' in pr else {}
            if not m.get('name', '').startswith('tire:'): continue
            ci = src(m.get('pbrMetallicRoughness', {}).get('baseColorTexture')); ni = src(m.get('normalTexture'))
            if ci is None or 'TEXCOORD_0' not in pr['attributes']: continue
            P = acc(j, binc, pr['attributes']['POSITION']); U = acc(j, binc, pr['attributes']['TEXCOORD_0'])
            idx = acc(j, binc, pr['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in pr else np.arange(len(P)).reshape(-1, 3)
            t = P[idx]; n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
            keep = np.abs(n[:, 0]) >= 0.5
            jb = jobs.setdefault(ci, {'normal': ni, 'uv': [], 'p': []}); jb['uv'].append(U[idx][keep]); jb['p'].append(t[keep])
    for ci, jb in jobs.items():
        col, mode = image(j, binc, ci); H, W = col.shape[:2]
        rmap = coverage(np.concatenate(jb['uv']), np.concatenate(jb['p']), W, H); cov = rmap >= 0
        if cov.sum() < 200: print(cid, 'image', ci, 'no sidewall coverage'); continue
        rv = rmap[cov]; rmin, rmax = np.percentile(rv, 1), np.percentile(rv, 99); q = np.clip((rmap - rmin) / max(rmax - rmin, 1e-3), 0, 1)
        qb = np.minimum((q * 200).astype(int), 199); before = col.copy()
        for k in range(200):
            s = cov & (qb == k)
            if s.sum() >= 8: col[s, :3] = np.median(col[s, :3], axis=0)
        if mode == 'RGBA': col[cov, 3] = 255
        change = np.abs(col - before)[cov].mean()
        glbimg.put(path, ci, Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), mode)); j, binc = glbimg.read(path)
        ni = jb['normal']; msg = ''
        if ni is not None:
            nrm, nmode = image(j, binc, ni)
            if nrm.shape[:2] != (H, W):                 # a normal map of another size: map the sidewall at its size
                Hn, Wn = nrm.shape[:2]; rmap = coverage(np.concatenate(jb['uv']), np.concatenate(jb['p']), Wn, Hn); cov = rmap >= 0
                q = np.clip((rmap - rmin) / max(rmax - rmin, 1e-3), 0, 1)
            if True:
                ridges = (np.exp(-((q - 0.1) / 0.025) ** 2) + np.exp(-((q - 0.2) / 0.02) ** 2) + np.exp(-((q - 0.9) / 0.025) ** 2)) * cov
                k_ = 2.2; dy, dx = np.gradient(blur(ridges * 0.6))
                nx, ny = -dx * k_, dy * k_; ln = np.sqrt(nx * nx + ny * ny + 1)   # image rows run down (prep.py worked bottom-up)
                for ch, v in enumerate((nx / ln, ny / ln, 1 / ln)): nrm[..., ch][cov] = ((v * 0.5 + 0.5) * 255)[cov]
                glbimg.put(path, ni, Image.fromarray(np.clip(nrm, 0, 255).astype(np.uint8), nmode)); j, binc = glbimg.read(path); msg = ' + normal'
        print('%-10s image %3d  texels %7d  mean change %.1f%s' % (cid, ci, cov.sum(), change, msg))
