#!/usr/bin/env python3
# [isl] Volcano Island's volcano shape from a real stratovolcano: the Sakurajima elevation model (SRTM via the user's
# downloaded glb, DriftWorld_Incoming/sakurajima). Only the terrain mesh's heights are used; its photo texture (with the
# smoke painted in) and the buildings mesh are ignored. The game textures the shape with its own photo ground layers.
#   python3 build_dem.py <sakurajima.glb> <out .bin>
# Output: little-endian header [uint16 N, uint16 0, float32 radius_m, float32 top_m] then N*N uint16 heights (0..65535 = 0..top),
# a square of side 2*radius centred on the summit; outside the island the value is 0.
import json, struct, sys
import numpy as np

src, out = sys.argv[1], sys.argv[2]
f = open(src, 'rb').read()
L = struct.unpack('<I', f[12:16])[0]; j = json.loads(f[20:20 + L]); bin0 = 20 + L + 8
prim = j['meshes'][0]['primitives'][0]
def acc(k, dt, n):
    a = j['accessors'][k]; bv = j['bufferViews'][a['bufferView']]; off = bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(f[off:off + a['count'] * n * np.dtype(dt).itemsize], dtype=dt).reshape(-1, n) if n > 1 else np.frombuffer(f[off:off + a['count'] * np.dtype(dt).itemsize], dtype=dt)
P = acc(prim['attributes']['POSITION'], np.float32, 3).astype(np.float64)
ia = j['accessors'][prim['indices']]
I = acc(prim['indices'], {5125: np.uint32, 5123: np.uint16}[ia['componentType']], 1).astype(np.int64).reshape(-1, 3)
top = P[:, 1].max(); s = P[np.argmax(P[:, 1])]
R = float(sys.argv[3]) if len(sys.argv) > 3 else 5200.0
N = 512
H = np.zeros((N, N), np.float64)
# rasterise every triangle (barycentric, max over overlaps)
X = (P[:, 0] - s[0] + R) / (2 * R) * (N - 1); Z = (P[:, 2] - s[2] + R) / (2 * R) * (N - 1); Y = np.maximum(P[:, 1], 0)
for a, b, c in I:
    xa, xb, xc = X[a], X[b], X[c]; za, zb, zc = Z[a], Z[b], Z[c]
    x0, x1 = int(max(0, np.floor(min(xa, xb, xc)))), int(min(N - 1, np.ceil(max(xa, xb, xc))))
    z0, z1 = int(max(0, np.floor(min(za, zb, zc)))), int(min(N - 1, np.ceil(max(za, zb, zc))))
    if x0 > x1 or z0 > z1: continue
    gx, gz = np.meshgrid(np.arange(x0, x1 + 1), np.arange(z0, z1 + 1))
    d = (zb - zc) * (xa - xc) + (xc - xb) * (za - zc)
    if abs(d) < 1e-12: continue
    l1 = ((zb - zc) * (gx - xc) + (xc - xb) * (gz - zc)) / d; l2 = ((zc - za) * (gx - xc) + (xa - xc) * (gz - zc)) / d; l3 = 1 - l1 - l2
    m = (l1 >= -1e-6) & (l2 >= -1e-6) & (l3 >= -1e-6)
    if not m.any(): continue
    v = l1 * Y[a] + l2 * Y[b] + l3 * Y[c]
    H[gz[m], gx[m]] = np.maximum(H[gz[m], gx[m]], v[m])
q = np.clip(H / top * 65535 + 0.5, 0, 65535).astype('<u2')
open(out, 'wb').write(struct.pack('<HHff', N, 0, R, top) + q.tobytes())
print('summit', s, 'top', top, 'R', R, 'filled', float((H > 1).mean()))
