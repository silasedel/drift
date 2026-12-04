# badgestrip.py <project_root> [ids...]: take maker badges, lettering and logos off prepared car.glb files (project rule: no
# logos or badges anywhere). Per car a list of operations (game frame: forward -Z, right +X, up +Y; metres):
#   ('isl', nodes, box)            badge geometry that sits on the body as its own islands: every island of those nodes whose
#                                  bounding box lies inside box [x0, x1, y0, y1, z0, z1] is dropped (its triangles made
#                                  degenerate in place); the painted panel under it shows
#   ('tri', nodes, box[, amax])    badge geometry welded into a bigger part: the triangles of those nodes whose centre lies in box
#                                  (and, given amax, whose area is under amax m^2: the fine badge mesh, not the panel under it)
#   ('uvmove', nodes, box, uvbox, uv)  lettering modelled into a lamp in its own swatch colour: the triangles in box whose UVs sit
#                                  in uvbox [u0, v0, u1, v1] take the uv of the surrounding swatch (the letters go the bar's colour)
# Badges cut out of the paint skin (the letters are holes showing the dark part behind) are filled at runtime instead:
# manifest `split` moves the faces behind them to a paint material (see carmodel.js splitParts).
#   ('flat', node, axis, box, m[, tol])  lettering modelled into the panel itself: the panel is refitted (a quadratic surface through
#                                  the vertices within m metres around box) and the vertices inside box (within tol, 15 mm) are pulled onto it,
#                                  normals included; axis '+z' / '-z' / '+x' / '-x' is the panel's outward direction
#   ('fill', node, box)            the hole a removed badge left in the panel (it looked into the car): every closed boundary
#                                  loop of the node's mesh inside box is capped with a fan from its centre, in the panel's
#                                  material and shading (a new primitive appended to the mesh)
#   ('patch', node, axis, box)     the same where the hole's rim is ragged: one flat cap over the convex hull of the open edges
#                                  in box, set 0.5 mm behind them (the panel around it covers the overlap)
#   ('rowmed', image, box, span)   printed logo on a texture with a horizontal grain (fins, a reflector band): each row of box
#                                  [x0, y0, x1, y1] (texels) takes the median of that row over span [xa, xb]
#   ('shift', image, box)          small print on an even texture: box takes the texels right above it
#   ('flatn', image, box)          an embossed logo on a normal map: box goes flat
#   ('fillmed', image, box)        a printed logo on a plain area: box takes the median of the texels just around it
# Re-running is harmless (dropped islands are already gone, flattened panels stay flat).
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import io, os, sys
import numpy as np
from PIL import Image
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import glbimg

OPS = {
    'brawler': [('isl', ['body_grille_3', 'body_coloured'], [-0.95, 0.95, 0.69, 0.75, -0.9, -0.73]),     # "5.0" on both front fenders
                ('isl', ['body_grille_3', 'body_coloured'], [-0.1, 0.1, 0.8, 0.86, 2.33, 2.39])],          # "GT" on the trunk
    'taycan': [('isl', ['body_grille'], [-0.45, 0.45, 0.81, 0.88, 2.26, 2.36]),           # PORSCHE in the rear light bar,
               ('uvmove', ['body_lamp_tail'], [-0.45, 0.45, 0.82, 0.875, 2.25, 2.37], [0.05, 0.33, 0.115, 0.4], [0.016, 0.484]),   # the letters in the light bar: the bar's dark
               ('flat', 'body_lamp_tail', '+z', [-0.45, 0.45, 0.83, 0.862], 0.02),        # and level with it,
               ('uvmove', ['body_lamp_tail'], [-0.45, 0.45, 0.825, 0.87, 2.25, 2.37], [-9, -9, 9, 9], [0.016, 0.484]),    # the lettering's backing too: one even bar, lit or not,
               ('tri', ['body_glass'], [-0.45, 0.45, 0.825, 0.87, 2.25, 2.37]),           # and the tinted cover cut to the letters,
               ('patch', 'body_lamp_tail', '+z', [-0.45, 0.45, 0.825, 0.87, 2.25, 2.37], [0.016, 0.484])],   # and the letter holes capped
    'nevera': [('isl', ['body_coloured'], [-0.17, 0.17, 0.70, 0.725, 2.13, 2.17]),         # RIMAC on the tail
               ('isl', ['body_coloured', 'body_paint'], [-0.04, 0.04, 0.45, 0.51, -2.45, -2.37]),   # the R badge on the nose
               ('tri', ['body_paint'], [-0.04, 0.04, 0.45, 0.51, -2.45, -2.37], 0.05e-4),           # and its moulded frame
               ('fill', 'body_paint', [-0.045, 0.045, 0.43, 0.53, -2.5, -2.3])],                      # and the hole it left
    'skoll': [('isl', ['body_carbon'], [-0.17, 0.17, 0.955, 0.985, 2.06, 2.115]),          # the maker's name on the wing
              ('flatn', 2, [0, 84, 245, 140]), ('flatn', 2, [0, 140, 200, 228]),          # the engine sheet's normal map: name, crests,
              ('flatn', 2, [0, 225, 100, 320]), ('flatn', 2, [100, 228, 185, 330]),       # the ghost emblem on the engine cover,
              ('flatn', 2, [270, 180, 395, 335]), ('flatn', 2, [380, 140, 512, 310]),     # the big crests
              ('fillmed', 3, [325, 320, 395, 470]),                                        # and the crest printed on the sheet
              ('tri', ['body_textured'], [-0.07, 0.07, 0.6, 1.1, 1.72, 1.88])],             # the ghost emblem on the engine cover
    'veloce': [('tri', ['caliper_%s_caliper' % w for w in ('FL', 'FR', 'RL', 'RR')], [-99, 99, -99, 99, -99, 99])],   # the maker's name on the calipers (the whole part)
    'viper': [('isl', ['body_paint'], [-0.7, -0.45, 0.52, 0.57, 2.18, 2.26]),              # the maker's name on the bumper
              ('isl', ['body_paint'], [0.45, 0.7, 0.52, 0.57, 2.18, 2.26]),                # VIPER on the bumper
              ('tri', ['body_paint'], [-0.08, 0.08, 0.82, 0.95, 2.16, 2.2], 0.05e-4),     # the shield on the tail
              ('tri', ['body_coloured', 'body_interior'], [-0.06, 0.06, 0.86, 0.96, 1.85, 2.05]),      # the shield on the deck lid
              ('patch', 'body_paint', '+z', [-0.05, 0.05, 0.86, 0.95, 2.18, 2.21])],      # and the hole it left
    'sti': [('isl', ['body_misc_2'], [-0.4, -0.25, 0.695, 0.72, 2.07, 2.09]),              # SUBARU on the trunk
            ('isl', ['body_misc_2'], [0.24, 0.4, 0.695, 0.76, 2.07, 2.09]),                # STi / IMPREZA on the trunk
            ('isl', ['body_misc_2'], [-0.4, -0.3, 0.57, 0.61, -2.12, -2.07]),              # STi on the grille
            ('isl', ['body_misc_2', 'body_misc'], [-0.07, 0.07, 0.58, 0.65, -2.18, -2.13])],   # the emblem on the grille
    'kaiju': [('isl', ['wheelmesh_%s_rim1' % w for w in ('FL', 'FR', 'RL', 'RR')], [-0.16, 0.16, -0.03, 0.03, -0.03, 0.03])],   # emblem on the wheel caps
    'c6': [('flat', 'body_paint', '+z', [0.40, 0.80, 0.41, 0.52], 0.05)],                 # CORVETTE moulded into the tail
    'altezza': [('rowmed', 15, [110, 200, 290, 292], [0, 380]),                           # the intercooler maker's M on its fins
                ('shift', 15, [328, 66, 450, 108])],                                       # and its warranty label
    'delta': [('shift', 2, [18, 704, 136, 750]), ('shift', 2, [398, 852, 506, 886])],      # SPRINTER on the mudflaps
    'p930': [('rowmed', 1, [50, 20, 985, 92], [40, 1000])],                                # PORSCHE in the rear reflector band
}
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def view(j, binc, ai):
    """writable byte view (count x element bytes) of accessor ai inside the bytearray binc"""
    a = j['accessors'][ai]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or dt.itemsize * n
    raw = np.frombuffer(binc, dtype=np.uint8)[off:]
    return np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(st, 1)), dt, n

def get(j, binc, ai):
    m, dt, n = view(j, binc, ai); return np.ascontiguousarray(m).view(dt).reshape(-1, n).astype(np.float64)

def put(j, binc, ai, arr):
    m, dt, n = view(j, binc, ai); m[:] = np.ascontiguousarray(arr.astype(dt)).view(np.uint8).reshape(len(arr), -1)

def nodes(j, names): return [n for n in j['nodes'] if n.get('name') in names and 'mesh' in n]

def islands(pos, idx):
    key = np.round(pos * 2000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    par = np.arange(inv.max() + 1)
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for t in inv[idx]:
        a = f(t[0])
        for v in t[1:]:
            b = f(v)
            if b != a: par[b] = a
    return np.array([f(t[0]) for t in inv[idx]])

def op_isl(j, binc, names, box):
    gone = 0
    for nd in nodes(j, names):
        for pr in j['meshes'][nd['mesh']]['primitives']:
            pos = get(j, binc, pr['attributes']['POSITION']); idx = get(j, binc, pr['indices']).astype(np.int64).reshape(-1, 3)
            live = idx[:, 0] != idx[:, 1]; roots = islands(pos, idx); kill = np.zeros(len(idx), bool)
            for r in np.unique(roots[live]):
                s = (roots == r) & live; P = pos[idx[s]].reshape(-1, 3); lo, hi = P.min(0), P.max(0)
                if lo[0] >= box[0] and hi[0] <= box[1] and lo[1] >= box[2] and hi[1] <= box[3] and lo[2] >= box[4] and hi[2] <= box[5]: kill |= s
            if kill.any():
                idx[kill] = idx[kill][:, :1]; put(j, binc, pr['indices'], idx.reshape(-1, 1)); gone += int(kill.sum())
    return gone

def op_tri(j, binc, names, box, amax=None):
    gone = 0
    for nd in nodes(j, names):
        for pr in j['meshes'][nd['mesh']]['primitives']:
            pos = get(j, binc, pr['attributes']['POSITION']); idx = get(j, binc, pr['indices']).astype(np.int64).reshape(-1, 3)
            c = pos[idx].mean(1); P = pos[idx]; area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2
            kill = (idx[:, 0] != idx[:, 1]) & (area < (amax or 1e9)) & (c[:, 0] >= box[0]) & (c[:, 0] <= box[1]) & (c[:, 1] >= box[2]) & (c[:, 1] <= box[3]) & (c[:, 2] >= box[4]) & (c[:, 2] <= box[5])
            if kill.any(): idx[kill] = idx[kill][:, :1]; put(j, binc, pr['indices'], idx.reshape(-1, 1)); gone += int(kill.sum())
    return gone

def op_uvmove(j, binc, names, box, uvb, to):
    moved = 0
    for nd in nodes(j, names):
        for pr in j['meshes'][nd['mesh']]['primitives']:
            pos = get(j, binc, pr['attributes']['POSITION']); idx = get(j, binc, pr['indices']).astype(np.int64).reshape(-1, 3); uv = get(j, binc, pr['attributes']['TEXCOORD_0'])
            c = pos[idx].mean(1); t = uv[idx].mean(1)
            sel = (idx[:, 0] != idx[:, 1]) & (c[:, 0] >= box[0]) & (c[:, 0] <= box[1]) & (c[:, 1] >= box[2]) & (c[:, 1] <= box[3]) & (c[:, 2] >= box[4]) & (c[:, 2] <= box[5]) \
                & (t[:, 0] >= uvb[0]) & (t[:, 1] >= uvb[1]) & (t[:, 0] <= uvb[2]) & (t[:, 1] <= uvb[3])
            if sel.any():
                v = np.unique(idx[sel]); uv[v] = to; put(j, binc, pr['attributes']['TEXCOORD_0'], uv); moved += int(sel.sum())
    return moved

def op_uvtri(j, binc, names, box, uvb):
    gone = 0
    for nd in nodes(j, names):
        for pr in j['meshes'][nd['mesh']]['primitives']:
            pos = get(j, binc, pr['attributes']['POSITION']); idx = get(j, binc, pr['indices']).astype(np.int64).reshape(-1, 3); uv = get(j, binc, pr['attributes']['TEXCOORD_0'])
            c = pos[idx].mean(1); t = uv[idx].mean(1)
            kill = (idx[:, 0] != idx[:, 1]) & (c[:, 0] >= box[0]) & (c[:, 0] <= box[1]) & (c[:, 1] >= box[2]) & (c[:, 1] <= box[3]) & (c[:, 2] >= box[4]) & (c[:, 2] <= box[5]) \
                & (t[:, 0] >= uvb[0]) & (t[:, 1] >= uvb[1]) & (t[:, 0] <= uvb[2]) & (t[:, 1] <= uvb[3])
            if kill.any(): idx[kill] = idx[kill][:, :1]; put(j, binc, pr['indices'], idx.reshape(-1, 1)); gone += int(kill.sum())
    return gone

def op_fill(j, binc, name, box):
    """returns (new bytes to append, number of loops capped); edits j in place"""
    extra = bytearray(); capped = 0
    for nd in nodes(j, [name]):
        mesh = j['meshes'][nd['mesh']]; base = mesh['primitives'][0]
        if any(p.get('extras', {}).get('badgeFill') for p in mesh['primitives']): continue      # capped on an earlier run
        pos = get(j, binc, base['attributes']['POSITION']); nrm = get(j, binc, base['attributes']['NORMAL'])
        idx = get(j, binc, base['indices']).astype(np.int64).reshape(-1, 3); idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
        key = np.round(pos * 5000).astype(np.int64); _, wid = np.unique(key, axis=0, return_inverse=True); wid = wid.reshape(-1)   # welded ids
        rep = {}
        for v in range(len(pos)): rep.setdefault(wid[v], v)
        inb = lambda v: box[0] <= pos[v, 0] <= box[1] and box[2] <= pos[v, 1] <= box[3] and box[4] <= pos[v, 2] <= box[5]
        cnt = {}; dire = {}
        for t in idx:
            w = wid[t]
            for a, b in ((w[0], w[1]), (w[1], w[2]), (w[2], w[0])):
                k = (min(a, b), max(a, b)); cnt[k] = cnt.get(k, 0) + 1; dire[k] = (a, b)
        nxt = {}
        for k, n in cnt.items():
            if n == 1:
                a, b = dire[k]
                if inb(rep[a]) and inb(rep[b]): nxt[b] = a          # walk the hole against the faces' winding
        seen = set(); P, N, I = [], [], []
        for start in list(nxt):
            if start in seen: continue
            loop = [start]; cur = nxt.get(start); ok = True
            while cur is not None and cur != start:
                if cur in seen or len(loop) > 2000: ok = False; break
                loop.append(cur); cur = nxt.get(cur)
            seen.update(loop)
            if not ok or cur != start or len(loop) < 3: continue
            vs = [rep[w] for w in loop]; lp = pos[vs]; ln = nrm[vs]; c = lp.mean(0); cn = ln.mean(0); cn /= np.linalg.norm(cn) + 1e-12
            b0 = len(P); P += list(lp) + [c]; N += list(ln) + [cn]; ci = b0 + len(vs)
            for k in range(len(vs)):
                tri = [b0 + k, b0 + (k + 1) % len(vs), ci]
                e = np.cross(lp[(k + 1) % len(vs)] - lp[k], c - lp[k])
                if np.dot(e, cn) < 0: tri = [tri[1], tri[0], tri[2]]
                I.append(tri)
            capped += 1
        if not I: continue
        P = np.array(P, np.float32); N = np.array(N, np.float32); I = np.array(I, np.uint32)
        def add(arr, typ, target=None):
            nonlocal extra
            extra += b'\0' * (-len(extra) % 4)
            j['bufferViews'].append({'buffer': 0, 'byteOffset': len(binc) + (-len(binc) % 4) + len(extra), 'byteLength': arr.nbytes, **({'target': target} if target else {})})
            extra += arr.tobytes()
            acc = {'bufferView': len(j['bufferViews']) - 1, 'componentType': 5125 if arr.dtype == np.uint32 else 5126, 'count': int(arr.size // (1 if typ == 'SCALAR' else 3)), 'type': typ}
            if typ == 'VEC3' and arr.dtype == np.float32: acc['min'] = arr.min(0).tolist(); acc['max'] = arr.max(0).tolist()
            j['accessors'].append(acc); return len(j['accessors']) - 1
        prim = {'attributes': {'POSITION': add(P, 'VEC3', 34962), 'NORMAL': add(N, 'VEC3', 34962)}, 'indices': add(I.reshape(-1), 'SCALAR', 34963), 'material': base['material'], 'extras': {'badgeFill': True}}
        mesh['primitives'].append(prim)
    return extra, capped

def op_patch(j, binc, name, axis, box, uvfix=None):
    extra = bytearray(); done = 0
    a = 'xyz'.index(axis[1]); sg = 1 if axis[0] == '+' else -1; u, v = {2: (0, 1), 0: (2, 1), 1: (0, 2)}[a]
    for nd in nodes(j, [name]):
        mesh = j['meshes'][nd['mesh']]; base = mesh['primitives'][0]
        if any(p.get('extras', {}).get('badgeFill') for p in mesh['primitives']): continue
        pos = get(j, binc, base['attributes']['POSITION']); nrm = get(j, binc, base['attributes']['NORMAL'])
        idx = get(j, binc, base['indices']).astype(np.int64).reshape(-1, 3); idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
        key = np.round(pos * 5000).astype(np.int64); _, wid = np.unique(key, axis=0, return_inverse=True); wid = wid.reshape(-1)
        cnt = {}
        for t in wid[idx]:
            for p_, q_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                k = (min(p_, q_), max(p_, q_)); cnt[k] = cnt.get(k, 0) + 1
        rep = {}
        for i in range(len(pos)): rep.setdefault(wid[i], i)
        vs = sorted({w for k, n in cnt.items() if n == 1 for w in k})
        vs = [rep[w] for w in vs if box[0] <= pos[rep[w], 0] <= box[1] and box[2] <= pos[rep[w], 1] <= box[3] and box[4] <= pos[rep[w], 2] <= box[5]]
        if len(vs) < 3: continue
        Q = pos[vs]; c = Q.mean(0); ang = np.arctan2(Q[:, v] - c[v], Q[:, u] - c[u]); o = np.argsort(ang)
        hull = []                                            # convex hull in the (u, v) plane (monotone chain)
        pts = sorted(range(len(Q)), key=lambda i: (Q[i, u], Q[i, v]))
        cross = lambda O, A, B: (Q[A, u] - Q[O, u]) * (Q[B, v] - Q[O, v]) - (Q[A, v] - Q[O, v]) * (Q[B, u] - Q[O, u])
        lower, upper = [], []
        for i in pts:
            while len(lower) >= 2 and cross(lower[-2], lower[-1], i) <= 0: lower.pop()
            lower.append(i)
        for i in reversed(pts):
            while len(upper) >= 2 and cross(upper[-2], upper[-1], i) <= 0: upper.pop()
            upper.append(i)
        hull = lower[:-1] + upper[:-1]
        H = Q[hull].copy(); nn = nrm[[vs[i] for i in hull]].mean(0); nn /= np.linalg.norm(nn) + 1e-12
        H[:, a] -= sg * 0.0005; cc = H.mean(0)
        P = np.vstack([H, cc[None]]).astype(np.float32); N = np.tile(nn, (len(P), 1)).astype(np.float32); ci = len(H)
        I = []
        for k in range(len(H)):
            tri = [k, (k + 1) % len(H), ci]
            if np.dot(np.cross(P[tri[1]] - P[tri[0]], P[ci] - P[tri[0]]), nn) < 0: tri = [tri[1], tri[0], ci]
            I.append(tri)
        I = np.array(I, np.uint32)
        def add(arr, typ, target):
            nonlocal extra
            extra += b'\0' * (-len(extra) % 4)
            j['bufferViews'].append({'buffer': 0, 'byteOffset': len(binc) + (-len(binc) % 4) + len(extra), 'byteLength': arr.nbytes, 'target': target})
            extra += arr.tobytes()
            acc = {'bufferView': len(j['bufferViews']) - 1, 'componentType': 5125 if arr.dtype == np.uint32 else 5126, 'count': int(arr.size if typ == 'SCALAR' else len(arr)), 'type': typ}
            if typ == 'VEC3': acc['min'] = arr.min(0).tolist(); acc['max'] = arr.max(0).tolist()
            j['accessors'].append(acc); return len(j['accessors']) - 1
        attrs = {'POSITION': add(P, 'VEC3', 34962), 'NORMAL': add(N, 'VEC3', 34962)}
        if 'TEXCOORD_0' in base['attributes']:                 # a textured panel: the cap takes one texel of its colour
            T = np.tile(np.array(uvfix or [0.5, 0.5], np.float32), (len(P), 1)); extra += b'\0' * (-len(extra) % 4)
            j['bufferViews'].append({'buffer': 0, 'byteOffset': len(binc) + (-len(binc) % 4) + len(extra), 'byteLength': T.nbytes, 'target': 34962}); extra += T.tobytes()
            j['accessors'].append({'bufferView': len(j['bufferViews']) - 1, 'componentType': 5126, 'count': len(T), 'type': 'VEC2'}); attrs['TEXCOORD_0'] = len(j['accessors']) - 1
        mesh['primitives'].append({'attributes': attrs, 'indices': add(I.reshape(-1), 'SCALAR', 34963), 'material': base['material'], 'extras': {'badgeFill': True}})
        done += 1
    return extra, done

def op_flat(j, binc, name, axis, box, margin, tol=0.015):
    a = 'xyz'.index(axis[1]); s = 1 if axis[0] == '+' else -1; u, v = {2: (0, 1), 0: (2, 1), 1: (0, 2)}[a]
    moved = 0
    for nd in nodes(j, [name]):
        for pr in j['meshes'][nd['mesh']]['primitives']:
            pos = get(j, binc, pr['attributes']['POSITION']); nrm = get(j, binc, pr['attributes']['NORMAL'])
            inn = (pos[:, u] >= box[0]) & (pos[:, u] <= box[1]) & (pos[:, v] >= box[2]) & (pos[:, v] <= box[3])   # the letters' walls too
            if not inn.any(): continue
            d0 = np.median(pos[inn & (nrm[:, a] * s > 0.3), a])
            ring = (pos[:, u] >= box[0] - margin) & (pos[:, u] <= box[1] + margin) & (pos[:, v] >= box[2] - margin) & (pos[:, v] <= box[3] + margin) & ~((pos[:, u] >= box[0]) & (pos[:, u] <= box[1]) & (pos[:, v] >= box[2]) & (pos[:, v] <= box[3])) & (nrm[:, a] * s > 0.3) & (np.abs(pos[:, a] - d0) < 0.05)
            U, V = pos[ring, u], pos[ring, v]; A = np.c_[np.ones_like(U), U, V, U * U, V * V, U * V]
            c, *_ = np.linalg.lstsq(A, pos[ring, a], rcond=None)
            Ui, Vi = pos[inn, u], pos[inn, v]; fit = np.c_[np.ones_like(Ui), Ui, Vi, Ui * Ui, Vi * Vi, Ui * Vi] @ c
            ok = np.abs(pos[inn, a] - fit) < tol; ids = np.where(inn)[0][ok]
            pos[ids, a] = fit[ok]
            du = c[1] + 2 * c[3] * pos[ids, u] + c[5] * pos[ids, v]; dv = c[2] + 2 * c[4] * pos[ids, v] + c[5] * pos[ids, u]
            n = np.zeros((len(ids), 3)); n[:, u] = -du; n[:, v] = -dv; n[:, a] = 1.0; n *= s; n /= np.linalg.norm(n, axis=1, keepdims=True)
            nrm[ids] = n
            put(j, binc, pr['attributes']['POSITION'], pos); put(j, binc, pr['attributes']['NORMAL'], nrm); moved += len(ids)
    return moved

def tex(path, ii, fn):
    j, binc = glbimg.read(path); I = Image.open(io.BytesIO(glbimg.view(j, binc, j['images'][ii]['bufferView'])))
    mode = 'RGBA' if I.mode in ('RGBA', 'LA', 'P') else 'RGB'; px = np.asarray(I.convert(mode)).astype(np.float64)
    fn(px); glbimg.put(path, ii, Image.fromarray(np.clip(px, 0, 255).astype(np.uint8), mode))

def rowmed(px, box, span):
    x0, y0, x1, y1 = box
    for y in range(y0, y1): px[y, x0:x1] = np.median(px[y, span[0]:span[1]], axis=0)

def flatn(px, box):
    x0, y0, x1, y1 = box; px[y0:y1, x0:x1, 0] = 128; px[y0:y1, x0:x1, 1] = 128; px[y0:y1, x0:x1, 2] = 255

def fillmed(px, box):
    x0, y0, x1, y1 = box; ring = np.concatenate([px[max(0, y0 - 4):y0, x0:x1].reshape(-1, px.shape[2]), px[y1:y1 + 4, x0:x1].reshape(-1, px.shape[2]),
                                                 px[y0:y1, max(0, x0 - 4):x0].reshape(-1, px.shape[2]), px[y0:y1, x1:x1 + 4].reshape(-1, px.shape[2])])
    px[y0:y1, x0:x1] = np.median(ring, axis=0)

def shift(px, box):
    x0, y0, x1, y1 = box; h = y1 - y0; px[y0:y1, x0:x1] = px[y0 - h:y0, x0:x1]

ROOT = sys.argv[1]; ONLY = sys.argv[2:]
for cid, ops in OPS.items():
    if ONLY and cid not in ONLY: continue
    path = os.path.join(ROOT, 'public', 'drift', 'cars', cid, 'car.glb')
    geo = [o for o in ops if o[0] in ('isl', 'tri', 'uvtri', 'uvmove', 'flat', 'fill', 'patch')]
    if geo:
        j, binc = glbimg.read(path); binc = bytearray(binc)
        for o in geo:
            if o[0] == 'isl': print(cid, 'isl', o[1], 'tris dropped', op_isl(j, binc, o[1], o[2]))
            elif o[0] == 'patch':
                ex, n = op_patch(j, binc, *o[1:]); print(cid, 'patch', o[1], 'caps', n)
                if n: binc += b'\0' * (-len(binc) % 4) + ex; j['buffers'][0]['byteLength'] = len(binc)
            elif o[0] == 'fill':
                ex, n = op_fill(j, binc, o[1], o[2]); print(cid, 'fill', o[1], 'holes capped', n)
                if n: binc += b'\0' * (-len(binc) % 4) + ex; j['buffers'][0]['byteLength'] = len(binc)
            elif o[0] == 'uvmove': print(cid, 'uvmove', o[1], 'tris recoloured', op_uvmove(j, binc, o[1], o[2], o[3], o[4]))
            elif o[0] == 'uvtri': print(cid, 'uvtri', o[1], 'tris dropped', op_uvtri(j, binc, o[1], o[2], o[3]))
            elif o[0] == 'tri': print(cid, 'tri', o[1], 'tris dropped', op_tri(j, binc, o[1], o[2], *o[3:]))
            else: print(cid, 'flat', o[1], 'vertices pulled onto the panel', op_flat(j, binc, *o[1:]))
        glbimg.write(path, j, bytes(binc))
    for o in ops:
        if o[0] == 'rowmed': tex(path, o[1], lambda px: rowmed(px, o[2], o[3])); print(cid, 'rowmed image', o[1])
        if o[0] == 'shift': tex(path, o[1], lambda px: shift(px, o[2])); print(cid, 'shift image', o[1])
        if o[0] == 'flatn': tex(path, o[1], lambda px: flatn(px, o[2])); print(cid, 'flatn image', o[1])
        if o[0] == 'fillmed': tex(path, o[1], lambda px: fillmed(px, o[2])); print(cid, 'fillmed image', o[1])
