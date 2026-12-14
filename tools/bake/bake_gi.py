# [gi] Blender Cycles bake of a map's indirect light (blender -b --python tools/bake/bake_gi.py -- <workDir> [--quick])
# Reads <workDir>/scene.json + scene.bin (tools/bake/export_scene.mjs) and writes float maps as .npy into <workDir>/out:
#   terrain_sky.npy, terrain_bounce.npy : (H, W, 3) over the GI rectangle in world XZ (row 0 = min z, column 0 = min x)
#   road_sky.npy, road_bounce.npy       : (H, W, 3) road atlas, the swept road surface unrolled (see roadAtlas in the json)
#   probes.npy                          : (N, 2, 9, 3) L2 irradiance SH (sky ratio, sun bounce) at points along the road
#   bake.json                           : the layout of all of the above
# Two light setups, both baked as DIFFUSE light with the colour pass off (light arriving, not reflected colour):
#   sky  : a white sky of radiance 1 above the horizon and the far ground (radiance = ground albedo) below it, no sun;
#          direct + indirect. An open level plane reads 1.0: the ratio the game multiplies its own sky / hemisphere light by.
#   sun  : the map's sun as a lamp of irradiance 1 (no sky), indirect only: sunlight bounced off the scene, which the game
#          adds as albedo x value x the sun's colour and intensity.
import bpy, bmesh, json, math, os, re, sys, time
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
WORK = argv[0]
QUICK = '--quick' in argv
OUT = os.path.join(WORK, 'out'); os.makedirs(OUT, exist_ok=True)
H = json.load(open(os.path.join(WORK, 'scene.json')))
BIN = open(os.path.join(WORK, 'scene.bin'), 'rb').read()
CFG = H.get('bake', {})
T0 = time.time()
def log(*a): print('[gi %6.1fs]' % (time.time() - T0), *a, flush=True)

def chunk(name, dtype=None):
    c = H['chunks'][name]
    dt = dtype or {'Float32Array': np.float32, 'Uint32Array': np.uint32, 'Uint16Array': np.uint16, 'Uint8Array': np.uint8}[c['type']]
    return np.frombuffer(BIN, dtype=dt, count=c['len'] // np.dtype(dt).itemsize, offset=c['off'])

# game (x, y up, z) -> Blender (x, -z, y up)
def g2b(p):
    p = np.asarray(p, dtype=np.float64).reshape(-1, 3)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], dtype=np.float64)
Ci = np.linalg.inv(C)

# ------------------------------------------------------------------ scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for dt in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
    try:
        prefs.compute_device_type = dt; prefs.get_devices()
        devs = [d for d in prefs.devices if d.type == dt]
        if devs:
            for d in prefs.devices: d.use = (d.type == dt)
            scn.cycles.device = 'GPU'; log('device', dt, [d.name for d in devs]); break
    except Exception as e: pass
cy = scn.cycles
cy.samples = 64 if QUICK else int(CFG.get('samples', 384))
cy.use_denoising = False
cy.max_bounces = 4; cy.diffuse_bounces = 3; cy.glossy_bounces = 0; cy.transmission_bounces = 2; cy.transparent_max_bounces = 8
cy.sample_clamp_indirect = 8.0
cy.use_light_tree = True
scn.render.bake.margin = 4
try: scn.render.bake.margin_type = 'EXTEND'
except Exception: pass

def make_mesh(name, verts, tris, uv=None, mat=None):
    me = bpy.data.meshes.new(name)
    verts = np.ascontiguousarray(verts, dtype=np.float32); tris = np.ascontiguousarray(tris, dtype=np.int32)
    me.vertices.add(len(verts)); me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(len(tris) * 3); me.loops.foreach_set('vertex_index', tris.ravel())
    me.polygons.add(len(tris)); me.polygons.foreach_set('loop_start', np.arange(0, len(tris) * 3, 3, dtype=np.int32))
    if uv is not None:
        ul = me.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv', np.ascontiguousarray(uv[tris.ravel()], dtype=np.float32).ravel())
    me.update(calc_edges=True)
    if mat: me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); scn.collection.objects.link(ob)
    return ob

def diffuse_mat(name, col, cover=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    d.inputs['Color'].default_value = (col[0], col[1], col[2], 1)
    if cover < 0.98:
        tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader')
        mx.inputs['Fac'].default_value = cover
        nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(d.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
    else: nt.links.new(d.outputs[0], out.inputs['Surface'])
    return m

def lum(c): return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def clampAlb(c, lo=0.04, hi=0.55):
    l = max(lum(c), 1e-4); k = min(max(l, lo), hi) / l
    return [min(0.9, v * k) for v in c]

# ------------------------------------------------------------------ road (positions, rows x 7 columns)
R = H.get('road')
roadP = roadA = None
if R:
    roadP = chunk(R['pos']).reshape(R['rows'], R['cols'], 3).astype(np.float64)
    roadA = chunk(R['aRoad']).reshape(R['rows'], R['cols'], 3).astype(np.float64)
    roadIdx = chunk(R['idx']).reshape(-1, 3)
    drawnRow = np.zeros(R['rows'], bool); drawnRow[np.unique(roadIdx[:, 0] // R['cols'])] = True   # rows that start a drawn quad

# ------------------------------------------------------------------ GI rectangle and terrain
TR = H.get('terrain')
GI = None
if TR:
    hts = chunk(TR['heights']).reshape(TR['nz'], TR['nx']).astype(np.float64).copy()
    ox, oz, cell, nx, nz = TR['ox'], TR['oz'], TR['cell'], TR['nx'], TR['nz']
    # the rectangle round the road (its drawn rows) plus a margin, clipped to the terrain
    if R is not None:
        pp = roadP[:, 1:6].reshape(-1, 3)
        x0, x1, z0, z1 = pp[:, 0].min(), pp[:, 0].max(), pp[:, 2].min(), pp[:, 2].max()
    else:
        b = H['bounds']; x0, x1, z0, z1 = b['minX'], b['maxX'], b['minZ'], b['maxZ']
    M_ = float(CFG.get('margin', 220))
    x0 = max(ox, x0 - M_); z0 = max(oz, z0 - M_); x1 = min(ox + nx * cell, x1 + M_); z1 = min(oz + nz * cell, z1 + M_)
    ext = max(x1 - x0, z1 - z0)
    texel = float(CFG.get('texel', 0)) or max(1.5, ext / 3072.0)
    if QUICK: texel = max(texel, ext / 1024.0)
    W = int(math.ceil((x1 - x0) / texel)); Hh = int(math.ceil((z1 - z0) / texel))
    W = (W + 3) // 4 * 4; Hh = (Hh + 3) // 4 * 4
    GI = {'x0': x0, 'z0': z0, 'texel': texel, 'w': W, 'h': Hh}
    log('GI rect', round(x1 - x0), 'x', round(z1 - z0), 'm, texel', round(texel, 2), '->', W, 'x', Hh)

    # sink the ground under the tarmac (only where the ground is at road level: tunnels keep their mountain over them), so
    # neither bake starts its rays inside the ground where the height grid pokes through the road
    if R is not None:
        rows = R['rows']; step = max(0.25, cell * 0.4)
        nsub = max(1, int(math.ceil(R['ds'] / step)))
        f = np.linspace(0, 1, nsub, endpoint=False)
        tau = np.linspace(-1.1, 1.1, max(5, int(math.ceil(2.2 * 8 / step))))
        for r0 in range(0, rows - 1, 512):
            r1 = min(rows - 1, r0 + 512)
            A = roadP[r0:r1]; B = roadP[r0 + 1:r1 + 1]; ok = drawnRow[r0:r1]
            A = A[ok]; B = B[ok]
            if not len(A): continue
            P = A[:, None, :, :] * (1 - f)[None, :, None, None] + B[:, None, :, :] * f[None, :, None, None]   # (n, nsub, 7, 3)
            c = P[..., 3, :]; e = P[..., 5, :] - c                                                       # centre and +rw edge
            Q = c[..., None, :] + e[..., None, :] * tau[None, None, :, None]                              # (n, nsub, T, 3)
            Q = Q.reshape(-1, 3)
            ii = np.clip(np.round((Q[:, 0] - ox) / cell - 0.5).astype(np.int64), 0, nx - 1)
            jj = np.clip(np.round((Q[:, 2] - oz) / cell - 0.5).astype(np.int64), 0, nz - 1)
            h0 = hts[jj, ii]; want = Q[:, 1] - 0.3
            sel = (h0 > want) & (h0 < Q[:, 1] + 2.5)
            np.minimum.at(hts, (jj[sel], ii[sel]), want[sel])

    def grid(i0, i1, j0, j1, st):
        ii = np.arange(i0, i1 + 1, st); jj = np.arange(j0, j1 + 1, st)
        ii[-1] = min(ii[-1], nx - 1); jj[-1] = min(jj[-1], nz - 1)
        I, J = np.meshgrid(ii, jj)
        xs = ox + (I + 0.5) * cell; zs = oz + (J + 0.5) * cell; ys = hts[J, I]
        V = g2b(np.stack([xs.ravel(), ys.ravel(), zs.ravel()], 1))
        a = len(ii)
        q = np.arange((len(jj) - 1) * a).reshape(len(jj) - 1, a)[:, :-1].ravel()
        T1 = np.stack([q, q + a, q + 1], 1); T2 = np.stack([q + 1, q + a, q + a + 1], 1)
        return V, np.concatenate([T1, T2]), xs.ravel(), zs.ravel(), (len(ii), len(jj))

    pal = TR.get('pal') or {}
    gAlb = clampAlb(pal.get('ground') or [0.12, 0.14, 0.08], 0.06, 0.35); rAlb = clampAlb(pal.get('rock') or [0.3, 0.28, 0.25], 0.08, 0.45)
    if CFG.get('groundAlbedo'): gAlb = CFG['groundAlbedo']
    if CFG.get('rockAlbedo'): rAlb = CFG['rockAlbedo']
    GI['groundAlbedo'] = gAlb
    tm = bpy.data.materials.new('terrain'); tm.use_nodes = True; nt = tm.node_tree; nt.nodes.clear()
    o_ = nt.nodes.new('ShaderNodeOutputMaterial'); d_ = nt.nodes.new('ShaderNodeBsdfDiffuse'); geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange'); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    nt.links.new(geo.outputs['Normal'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    mr.inputs['From Min'].default_value = 0.6; mr.inputs['From Max'].default_value = 0.85
    nt.links.new(mr.outputs[0], mx.inputs['Factor'])
    mx.inputs['A'].default_value = (*rAlb, 1); mx.inputs['B'].default_value = (*gAlb, 1)
    nt.links.new(mx.outputs['Result'], d_.inputs['Color']); nt.links.new(d_.outputs[0], o_.inputs['Surface'])
    # near ground (the bake target): the GI rectangle at the grid's own resolution (coarser if it would be huge)
    i0 = max(0, int((x0 - ox) / cell) - 2); i1 = min(nx - 1, int((x1 - ox) / cell) + 2); j0 = max(0, int((z0 - oz) / cell) - 2); j1 = min(nz - 1, int((z1 - oz) / cell) + 2)
    st = 1
    while ((i1 - i0) / st) * ((j1 - j0) / st) > 9e6: st += 1
    V, Tn, xs, zs, _ = grid(i0, i1, j0, j1, st)
    uv = np.stack([(xs - x0) / (W * texel), (zs - z0) / (Hh * texel)], 1)
    terrNear = make_mesh('terrain_near', V, Tn, uv, tm)
    log('terrain near', len(V), 'verts, stride', st)
    # far ground: the whole grid, coarse, with a hole where the near ground is
    fst = max(st, int(math.ceil(8 / cell)))
    V2, T2, xs2, zs2, (ga, gb) = grid(0, nx - 1, 0, nz - 1, fst)
    cx = (xs2[T2].mean(1)); cz = (zs2[T2].mean(1))
    pad = fst * cell * 1.5
    keep = ~((cx > ox + (i0 + 0.5) * cell + pad) & (cx < ox + (i1 + 0.5) * cell - pad) & (cz > oz + (j0 + 0.5) * cell + pad) & (cz < oz + (j1 + 0.5) * cell - pad))
    # the far grid's triangles that overlap the near rectangle's border band sink a little (no coarse surface above the fine one)
    terrFar = make_mesh('terrain_far', V2, T2[keep], None, tm)
    log('terrain far', len(V2), 'verts, stride', fst)

# ------------------------------------------------------------------ static meshes (merged per material) and instanced sets
# vegetation reads as a partly open screen, never as a solid wall (a tree's ground stays lit by sky through the crown); the
# far-tree impostor cards (opaque quads here, camera-facing in the game) as a thin one
VEG = re.compile(r'impostor|leaf|leaves|needle|foliage|canopy|frond|crown|ovate|bamboo-leaf|bush|shrub|hedge|grass', re.I)
mats = []
for k, m in enumerate(H['mats']):
    alb, cov = clampAlb(m['alb'], 0.03, 0.6), m.get('cover', 1)
    if VEG.search(m.get('name', '')):
        cov = min(cov, 0.3 if re.search('impostor', m.get('name', ''), re.I) else 0.4); alb = clampAlb(alb, 0.03, 0.15)
    elif cov < 1: alb = clampAlb(alb, 0.03, 0.2)
    mats.append(diffuse_mat('m%d' % k, alb, cov))
from mathutils import Vector, kdtree
roadKD = None
if R is not None:
    cl = roadP[:, 3, :]; roadKD = kdtree.KDTree(len(cl))
    for i, q in enumerate(cl): roadKD.insert(Vector((float(q[0]), float(q[2]), 0)), i)
    roadKD.balance()
byMat = {}
for k, me_ in enumerate(H['meshes']):
    P = chunk(me_['p']).reshape(-1, 3)
    I = chunk(me_['i']).reshape(-1, 3).copy() if me_.get('i') else np.arange(len(P)).reshape(-1, 3)
    if me_.get('n'):   # the game shades with its vertex normals: wind each face to agree with them (the bake samples the front)
        Nn = chunk(me_['n']).reshape(-1, 3)
        fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
        flip = (fn * (Nn[I[:, 0]] + Nn[I[:, 1]] + Nn[I[:, 2]])).sum(1) < 0
        I[flip] = I[flip][:, ::-1]
    # baked per vertex only near the road (within statNear m): far scenery stays an occluder with no data of its own
    near = False
    if roadKD is not None and len(P):
        smp = P[::max(1, len(P) // 400)]; SN = float(CFG.get('statNear', 110))
        dd = np.array([roadKD.find(Vector((float(q[0]), float(q[2]), 0)))[2] for q in smp])
        ext = float(np.max(np.ptp(P, 0)))
        # most of it by the road, or small and touching the road band (a vista or backdrop that merely reaches it is not)
        near = bool(np.median(dd) < SN or (dd.min() < SN and ext < 80))
    byMat.setdefault((me_['mat'], near), []).append((k, P, I))
nst = 0; staticObs = []; farObs = []; where = {}   # baked mesh index -> (object, vertex offset, count)
for (mk, near), L in byMat.items():
    off = 0; Vs = []; Ts = []
    for k, P, I in L:
        Vs.append(g2b(P)); Ts.append(I.astype(np.int64) + off)
        if near: where[k] = (len(staticObs), off, len(P))
        off += len(P)
    ob = make_mesh('static_%d_%d' % (mk, near), np.concatenate(Vs), np.concatenate(Ts), None, mats[mk])
    if near: staticObs.append(ob); nst += off; ob['ds'] = int(H['mats'][mk].get('side', 0) == 2)
    else: farObs.append(ob)
log('static', len(H['meshes']), 'meshes,', len(where), 'baked near the road,', nst, 'verts')

protos = {}
coll_p = bpy.data.collections.new('protos')   # not linked to the scene: referenced by the instancers only
for k, it in enumerate(H['insts']):
    gname = it['geo']
    if gname not in protos:
        P = chunk(gname + '_p').reshape(-1, 3)
        I = chunk(gname + '_i').reshape(-1, 3) if it['idx'] else np.arange(len(P)).reshape(-1, 3)
        me = bpy.data.meshes.new('proto_' + gname); V = g2b(P).astype(np.float32)
        me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel())
        me.loops.add(len(I) * 3); me.loops.foreach_set('vertex_index', I.astype(np.int32).ravel())
        me.polygons.add(len(I)); me.polygons.foreach_set('loop_start', np.arange(0, len(I) * 3, 3, dtype=np.int32)); me.update(calc_edges=True)
        protos[gname] = me
    me = protos[gname]
    pob = bpy.data.objects.new('proto_%d' % k, me); coll_p.objects.link(pob)
    pob.data = me
    # one material per instancer: the prototype mesh carries it through the object slot
    pob.material_slots  # noqa
    if not pob.data.materials: pob.data.materials.append(mats[it['mat']])
    pob.active_material = mats[it['mat']]
    for s in pob.material_slots: s.link = 'OBJECT'; s.material = mats[it['mat']]
    X = chunk(it['xf']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64)   # three's column-major -> row-major
    XB = C[None] @ X @ Ci[None]
    pts = bpy.data.meshes.new('pts_%d' % k); pts.vertices.add(len(XB)); pts.vertices.foreach_set('co', XB[:, :3, 3].astype(np.float32).ravel())
    at = pts.attributes.new('xf', 'FLOAT4X4', 'POINT')
    at.data.foreach_set('value', XB.transpose(0, 2, 1).astype(np.float32).ravel())   # Blender stores matrices column-major
    ob = bpy.data.objects.new('inst_%d' % k, pts); scn.collection.objects.link(ob)
    mod = ob.modifiers.new('inst', 'NODES')
    ng = bpy.data.node_groups.new('inst_%d' % k, 'GeometryNodeTree')
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    gi_ = ng.nodes.new('NodeGroupInput'); go_ = ng.nodes.new('NodeGroupOutput')
    oi = ng.nodes.new('GeometryNodeObjectInfo'); oi.inputs['Object'].default_value = pob
    iop = ng.nodes.new('GeometryNodeInstanceOnPoints'); sit = ng.nodes.new('GeometryNodeSetInstanceTransform')
    na = ng.nodes.new('GeometryNodeInputNamedAttribute'); na.data_type = 'FLOAT4X4'; na.inputs['Name'].default_value = 'xf'
    sm = ng.nodes.new('GeometryNodeSetMaterial'); sm.inputs['Material'].default_value = mats[it['mat']]
    ng.links.new(gi_.outputs[0], iop.inputs['Points']); ng.links.new(oi.outputs['Geometry'], sm.inputs['Geometry']); ng.links.new(sm.outputs[0], iop.inputs['Instance'])
    ng.links.new(iop.outputs[0], sit.inputs['Instances']); ng.links.new(na.outputs['Attribute'], sit.inputs['Transform']); ng.links.new(sit.outputs[0], go_.inputs[0])
    mod.node_group = ng
log('instanced', len(H['insts']), 'sets,', sum(i['n'] for i in H['insts']), 'instances')

# ------------------------------------------------------------------ road bake target: the surface unrolled into strips
RA = None
if R is not None:
    along = float(CFG.get('roadAlong', 1.0)); K = int(CFG.get('roadAcross', 16)); PAD = 2
    AW = 2048 if not QUICK else 1024; U = AW - 2 * PAD; SH = K + 2 * PAD
    rows = R['rows']; tpr = R['ds'] / along        # atlas texels per road row
    total = (rows - 1) * tpr
    nS = int(math.ceil(total / U)) + 1
    AH = ((nS * SH) + 3) // 4 * 4
    RA = {'w': AW, 'h': AH, 'pad': PAD, 'u': U, 'k': K, 'sh': SH, 'tpr': tpr, 'along': along, 'ia': R['ia'], 'ds': R['ds'], 'kq': R['kq'], 'rows': rows, 'strips': nS}
    log('road atlas', AW, 'x', AH, ',', nS, 'strips of', U, 'texels,', K, 'across')
    Vs = []; Ts = []; UVs = []; off = 0
    cols = [1, 2, 3, 4, 5]; tauC = np.array([-1, -0.5, 0, 0.5, 1.0])
    for s in range(nS):
        a0 = s * U - PAD - 1; a1 = (s + 1) * U + PAD + 1
        r0 = max(0, int(math.floor(a0 / tpr))); r1 = min(rows - 1, int(math.ceil(a1 / tpr)))
        if r1 <= r0: continue
        P = roadP[r0:r1 + 1][:, cols, :]                               # (n, 5, 3)
        n = P.shape[0]
        a = np.arange(r0, r1 + 1) * tpr
        xt = PAD + (a - s * U)                                         # atlas x (texel units, from the left edge)
        yt = s * SH + PAD + K * (tauC + 1) / 2                         # atlas y per column
        UV = np.stack([np.repeat(xt[:, None], 5, 1) / AW, np.repeat(yt[None, :], n, 0) / AH], -1).reshape(-1, 2)
        q = np.arange((n - 1) * 5).reshape(n - 1, 5)[:, :-1]
        keep = drawnRow[r0:r1][:, None].repeat(4, 1)
        q = q[keep]
        T1 = np.stack([q, q + 1, q + 5], 1); T2 = np.stack([q + 1, q + 6, q + 5], 1)
        Vs.append(g2b(P.reshape(-1, 3))); UVs.append(UV); Ts.append(np.concatenate([T1, T2]) + off); off += n * 5
    rm = diffuse_mat('road', clampAlb(R.get('alb') or [0.06, 0.06, 0.06], 0.04, 0.2))
    roadOb = make_mesh('road', np.concatenate(Vs), np.concatenate(Ts), np.concatenate(UVs), rm)
    # the road surface faces up: Cycles bakes from the front face's normal; make sure the winding agrees
    bm = bmesh.new(); bm.from_mesh(roadOb.data); bm.faces.ensure_lookup_table()
    up = sum(1 for f in bm.faces if f.normal.z > 0); bm.free()
    if up < len(roadOb.data.polygons) / 2:
        roadOb.data.flip_normals(); log('road normals flipped')

# ------------------------------------------------------------------ lights
world = bpy.data.worlds.new('w'); scn.world = world; world.use_nodes = True
wn = world.node_tree; wn.nodes.clear()
wo = wn.nodes.new('ShaderNodeOutputWorld'); bg = wn.nodes.new('ShaderNodeBackground'); tc = wn.nodes.new('ShaderNodeTexCoord')
sx = wn.nodes.new('ShaderNodeSeparateXYZ'); mr2 = wn.nodes.new('ShaderNodeMapRange'); mxw = wn.nodes.new('ShaderNodeMix'); mxw.data_type = 'RGBA'
wn.links.new(tc.outputs['Generated'], sx.inputs[0]); wn.links.new(sx.outputs['Z'], mr2.inputs['Value'])
mr2.inputs['From Min'].default_value = -0.02; mr2.inputs['From Max'].default_value = 0.02
wn.links.new(mr2.outputs[0], mxw.inputs['Factor']); wn.links.new(mxw.outputs['Result'], bg.inputs['Color']); wn.links.new(bg.outputs[0], wo.inputs['Surface'])
farG = GI['groundAlbedo'] if GI else [0.15, 0.15, 0.15]
mxw.inputs['A'].default_value = (*farG, 1); mxw.inputs['B'].default_value = (1, 1, 1, 1)
sunD = np.array(H['sun']['dir'], dtype=np.float64); sunD /= np.linalg.norm(sunD)
sd = bpy.data.lights.new('sun', 'SUN'); sd.energy = 1.0; sd.angle = math.radians(0.6)
sun = bpy.data.objects.new('sun', sd); scn.collection.objects.link(sun)
db = g2b(sunD)[0]                       # direction toward the sun in Blender space; a sun lamp shines along its -Z
from mathutils import Vector
sun.rotation_euler = Vector(db).to_track_quat('Z', 'Y').to_euler()

def set_sky():
    bg.inputs['Strength'].default_value = 1.0; sd.energy = 0.0; sun.hide_render = True
def set_sun():
    bg.inputs['Strength'].default_value = 0.0; sd.energy = 1.0; sun.hide_render = False

# ------------------------------------------------------------------ bake helpers
def bake_into(ob, w, h, kind):
    img = bpy.data.images.new('bk_' + ob.name + kind, w, h, alpha=False, float_buffer=True)
    for m in ob.data.materials:
        nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
        for x in nt.nodes: x.select = False
        n.select = True; nt.nodes.active = n
    for o in scn.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    filt = {'DIRECT', 'INDIRECT'} if kind == 'sky' else {'INDIRECT'}
    t = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt, use_clear=True, margin=4, target='IMAGE_TEXTURES')
    a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a)
    for m in ob.data.materials:
        nt = m.node_tree
        for x in list(nt.nodes):
            if x.type == 'TEX_IMAGE' and x.image == img: nt.nodes.remove(x)
    log('baked', ob.name, kind, w, 'x', h, '%.1fs' % (time.time() - t))
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[..., :3].copy()

def bake_normals(ob, w, h):
    img = bpy.data.images.new('bkn_' + ob.name, w, h, alpha=False, float_buffer=True)
    for m in ob.data.materials:
        nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
        for x in nt.nodes: x.select = False
        n.select = True; nt.nodes.active = n
    for o in scn.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    s0 = cy.samples; cy.samples = 1
    bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', use_clear=True, margin=4, target='IMAGE_TEXTURES')
    cy.samples = s0
    a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a)
    for m in ob.data.materials:
        nt = m.node_tree
        for x in list(nt.nodes):
            if x.type == 'TEX_IMAGE' and x.image == img: nt.nodes.remove(x)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[..., :3].copy()

# OIDN through the compositor (an empty scene whose compositor reads the baked image); guided by the normals
def denoise(arr, nrm=None):
    h, w, _ = arr.shape
    try:
        src = bpy.data.images.new('dn_src', w, h, alpha=False, float_buffer=True)
        px = np.ones((h, w, 4), np.float32); px[..., :3] = arr; src.pixels.foreach_set(px.ravel())
        ns = None
        if nrm is not None:
            ns = bpy.data.images.new('dn_n', w, h, alpha=False, float_buffer=True)
            pn = np.ones((h, w, 4), np.float32); pn[..., :3] = nrm * 2 - 1; ns.pixels.foreach_set(pn.ravel())
        S = bpy.data.scenes.get('dn') or bpy.data.scenes.new('dn')
        S.render.engine = 'BLENDER_WORKBENCH'; S.render.resolution_x = w; S.render.resolution_y = h; S.render.resolution_percentage = 100
        if not S.camera:
            cam = bpy.data.objects.new('dncam', bpy.data.cameras.new('dncam')); S.collection.objects.link(cam); S.camera = cam
        ng = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
        ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        im = ng.nodes.new('CompositorNodeImage'); im.image = src
        dn = ng.nodes.new('CompositorNodeDenoise')
        out = ng.nodes.new('NodeGroupOutput')
        ng.links.new(im.outputs['Image'], dn.inputs['Image'])
        if ns is not None:
            imn = ng.nodes.new('CompositorNodeImage'); imn.image = ns; ng.links.new(imn.outputs['Image'], dn.inputs['Normal'])
        try: dn.inputs['HDR'].default_value = True
        except Exception:
            try: dn.use_hdr = True
            except Exception: pass
        for nm, val in (('Prefilter', 'ACCURATE'), ('Quality', 'HIGH')):
            try: setattr(dn, nm.lower(), val)
            except Exception: pass
        ng.links.new(dn.outputs['Image'], out.inputs[0])
        S.compositing_node_group = ng
        S.render.use_compositing = True
        S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '32'
        try: S.view_settings.view_transform = 'Standard'
        except Exception: pass
        try: S.display_settings.display_device = 'None'
        except Exception: pass
        fp = os.path.join(OUT, '_dn.exr'); S.render.filepath = fp
        bpy.ops.render.render(write_still=True, scene=S.name)
        r = bpy.data.images.load(fp, check_existing=False)
        a = np.empty(w * h * 4, np.float32); r.pixels.foreach_get(a)
        bpy.data.images.remove(r); bpy.data.images.remove(src)
        if ns is not None: bpy.data.images.remove(ns)
        bpy.data.node_groups.remove(ng)
        out_ = a.reshape(h, w, 4)[..., :3].copy()
        if not np.isfinite(out_).all(): raise RuntimeError('non-finite denoise output')
        return out_
    except Exception as e:
        log('denoise failed, box filter instead:', e)
        from numpy.lib.stride_tricks import sliding_window_view
        p = np.pad(arr, ((1, 1), (1, 1), (0, 0)), mode='edge')
        return sliding_window_view(p, (3, 3), axis=(0, 1)).mean(axis=(-1, -2))

res = {'gi': GI, 'road': RA, 'sunDir': H['sun']['dir'], 'samples': cy.samples, 'quick': QUICK}

def save(name, a): np.save(os.path.join(OUT, name + '.npy'), a.astype(np.float32))

# ---- road: everything is an occluder
if RA is not None:
    nr = bake_normals(roadOb, RA['w'], RA['h'])
    set_sky(); a = bake_into(roadOb, RA['w'], RA['h'], 'sky'); save('road_sky_raw', a); save('road_sky', denoise(a, nr))
    set_sun(); a = bake_into(roadOb, RA['w'], RA['h'], 'sun'); save('road_bounce_raw', a); save('road_bounce', denoise(a, nr))

# ---- probes: tiny spheres along the road centre line, baked to vertex colours; each one's 162 normals sample the irradiance
#      function E(n), fitted with L2 SH (three's basis and order, game axes)
def sh9(d):
    x, y, z = d[:, 0], d[:, 1], d[:, 2]
    return np.stack([0.282095 + 0 * x, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z,
                     0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)], 1)
if R is not None and not CFG.get('noProbes'):
    pstep = float(CFG.get('probeStep', 6.0)); pup = float(CFG.get('probeUp', 0.9))
    every = max(1, int(round(pstep / R['ds'])))
    prow = [r for r in range(0, R['rows'], every) if drawnRow[min(r, R['rows'] - 2)]]
    allrow = list(range(0, R['rows'], every))
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.12); bm.verts.ensure_lookup_table()
    sv = np.array([v.co[:] for v in bm.verts]); stris = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    nv = len(sv); sdir = sv / np.linalg.norm(sv, axis=1, keepdims=True)
    cen = roadP[allrow][:, 3, :].copy(); cen[:, 1] += pup                          # game coords
    cb = g2b(cen)
    V = (cb[:, None, :] + sv[None]).reshape(-1, 3); Tp = (stris[None] + (np.arange(len(cb)) * nv)[:, None, None]).reshape(-1, 3)
    pob = make_mesh('probes', V, Tp, None, diffuse_mat('probe', [0.5, 0.5, 0.5]))
    for pl in pob.data.polygons: pl.use_smooth = True
    ca = pob.data.color_attributes.new('gi', 'FLOAT_COLOR', 'POINT')
    pob.data.color_attributes.active_color = ca
    def bake_vc(kind):
        for o in scn.objects: o.select_set(False)
        pob.select_set(True); bpy.context.view_layer.objects.active = pob
        filt = {'DIRECT', 'INDIRECT'} if kind == 'sky' else {'INDIRECT'}
        t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt, use_clear=True, target='VERTEX_COLORS')
        a = np.empty(len(V) * 4, np.float32); ca.data.foreach_get('color', a)
        log('baked probes', kind, len(cb), '%.1fs' % (time.time() - t))
        return a.reshape(len(cb), nv, 4)[..., :3]
    set_sky(); Es = bake_vc('sky'); set_sun(); Eb = bake_vc('sun')
    dg = np.stack([sdir[:, 0], sdir[:, 2], -sdir[:, 1]], 1)                       # Blender -> game axes
    Y = sh9(dg); Yp = np.linalg.pinv(Y)                                              # (9, nv)
    shs = np.einsum('kn,pnc->pkc', Yp, Es); shb = np.einsum('kn,pnc->pkc', Yp, Eb)
    np.save(os.path.join(OUT, 'probes.npy'), np.stack([shs, shb], 1).astype(np.float32))   # (N, 2, 9, 3)
    res['probes'] = {'n': len(cb), 'step': every * R['ds'], 'row0': 0, 'every': every, 'up': pup, 's0': R['ia'] * R['ds'], 'kq': R['kq']}
    pob.hide_render = True

# ---- static meshes: per-vertex sky ratio and bounce (vertex colours on the merged objects, split back per exported mesh)
if staticObs and not CFG.get('noStatics'):
    # Sampling: Cycles bakes a vertex colour exactly at the vertex, so every vertex on a contact line (a post foot on the
    # road, a beam meeting its post, a box face touching the next box) reads black and smears a dark band over its faces.
    # The samples are taken instead on a split copy of each triangle, pulled 6 cm (at most 25 %) in towards its centre and
    # 2 mm off its face, invisible to rays (the real mesh stays the occluder); each vertex averages its corners.
    rho = float(np.mean(GI['groundAlbedo'])) if GI else 0.15
    def sample_geo(ob, side):
        me = ob.data; nv = len(me.vertices)
        V = np.empty(nv * 3, np.float64); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
        lv = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', lv); T = lv.reshape(-1, 3)
        SP = V[T]; fn = np.cross(SP[:, 1] - SP[:, 0], SP[:, 2] - SP[:, 0])
        vn = np.zeros_like(V); np.add.at(vn, T.ravel(), np.repeat(fn, 3, 0)); vn /= np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]
        fu = fn / np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]
        c = SP.mean(1, keepdims=True); d = c - SP; L = np.linalg.norm(d, axis=2, keepdims=True)
        S2 = SP + d * np.minimum(0.25, 0.06 / np.maximum(L, 1e-9)) + side * fu[:, None, :] * 0.002
        tri = np.arange(len(T) * 3).reshape(-1, 3)
        if side < 0: tri = tri[:, ::-1]
        return S2.reshape(-1, 3), tri, T.ravel(), nv, vn
    def make_sampler(ob, side):
        P_, tri, mp, nv, vn = sample_geo(ob, side)
        so = make_mesh('smp_' + ob.name, P_, tri, None, ob.data.materials[0])
        for k_ in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_volume_scatter', 'visible_shadow'):
            setattr(so, k_, False)
        so.data.color_attributes.new('gi', 'FLOAT_COLOR', 'POINT')
        return so, mp, nv, vn
    def bake_set(objs, kind):
        for o in scn.objects: o.select_set(False)
        for ob in objs: ob.select_set(True); ob.data.color_attributes.active_color = ob.data.color_attributes['gi']
        bpy.context.view_layer.objects.active = objs[0]
        filt = {'DIRECT', 'INDIRECT'} if kind == 'sky' else {'INDIRECT'}
        t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt, use_clear=True, target='VERTEX_COLORS')
        outs = []
        for ob in objs:
            a = np.empty(len(ob.data.vertices) * 4, np.float32); ob.data.color_attributes['gi'].data.foreach_get('color', a); outs.append(a.reshape(-1, 4)[:, :3].copy())
        log('baked statics', kind, sum(len(o.data.vertices) for o in objs), 'samples %.1fs' % (time.time() - t))
        return outs
    def gather(vals, mp, nv):
        cnt = np.maximum(np.bincount(mp, minlength=nv), 1)
        return np.stack([np.bincount(mp, weights=vals[:, j], minlength=nv) / cnt for j in range(3)], 1)
    def norm_sky(S, N):
        nz = np.clip(N[:, 2], -1, 1)
        return (S * np.array([0.2126, 0.7152, 0.0722])).sum(1) / np.maximum(0.5 * (1 + nz) + 0.5 * rho * (1 - nz), 0.05)
    INSET = bool(CFG.get('inset', False))   # inset samples: ~3x the samples (and the time); off by default, pack.py repairs buried vertices
    def run(side, idx):
        if INSET:
            sm = [make_sampler(staticObs[i], side) for i in idx]
            objs = [x[0] for x in sm]
            set_sky(); A = bake_set(objs, 'sky'); set_sun(); Bb = bake_set(objs, 'sun')
            out = []
            for (so, mp, nv, vn), a, b in zip(sm, A, Bb):
                out.append((norm_sky(gather(a, mp, nv), vn * side), gather(b, mp, nv)))
                bpy.data.objects.remove(so, do_unlink=True)
            return out
        import bmesh
        objs = [staticObs[i] for i in idx]
        for ob in objs:
            if 'gi' not in ob.data.color_attributes: ob.data.color_attributes.new('gi', 'FLOAT_COLOR', 'POINT')
            if side < 0:
                bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.reverse_faces(bm, faces=bm.faces[:]); bm.to_mesh(ob.data); bm.free(); ob.data.update()
        set_sky(); A = bake_set(objs, 'sky'); set_sun(); Bb = bake_set(objs, 'sun')
        out = []
        for ob, a, b in zip(objs, A, Bb):
            vn = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('normal', vn)
            out.append((norm_sky(a, vn.reshape(-1, 3)), b))
        return out
    spp0 = cy.samples; cy.samples = max(16, min(spp0, int(CFG.get('staticSamples', spp0 // 2))))   # per-vertex values: half the samples are plenty (no denoiser here, but the values are smooth)
    allIdx = list(range(len(staticObs)))
    front = run(1, allIdx)
    SkyN = [f[0] for f in front]; Sbou = [f[1] for f in front]
    # double-sided materials: the game lights whichever side faces the camera and their normals are often the wrong way
    # round (a mirrored guardrail's normals point into the beam): the back is baked too and each vertex keeps the side that
    # sees more sky (the inside of a closed or folded shell reads ~0 and never wins)
    dsIdx = [i for i, ob in enumerate(staticObs) if ob.get('ds') and float(np.mean(SkyN[i] < 0.15)) > 0.02]   # only where the front side reads dark somewhere
    if dsIdx and not CFG.get('oneSide'):
        back = run(-1, dsIdx); nsw = 0
        for (s2, b2), i in zip(back, dsIdx):
            w = s2 > SkyN[i]; SkyN[i] = np.where(w, s2, SkyN[i]); Sbou[i] = np.where(w[:, None], b2, Sbou[i]); nsw += int(w.sum())
        log('double-sided', len(dsIdx), 'objects baked both sides,', nsw, 'verts took the back side')
    cy.samples = spp0
    sky_l, bou_l, tab = [], [], []; o_ = 0
    for k in sorted(where):
        oi, off, n = where[k]
        sky_l.append(SkyN[oi][off:off + n]); bou_l.append(Sbou[oi][off:off + n])
        tab.append({'i': k, 'n': n, 'o': o_, 'c': H['meshes'][k].get('c')}); o_ += n
    save('statics_sky', np.concatenate(sky_l)); save('statics_bounce', np.concatenate(bou_l))
    res['statics'] = {'meshes': tab, 'verts': o_}
    if os.environ.get('GI_SAVE_BLEND'): bpy.ops.wm.save_as_mainfile(filepath=os.environ['GI_SAVE_BLEND']); log('saved', os.environ['GI_SAVE_BLEND'])
# ---- terrain: the road is not an occluder (no dark seam under its edges)
if GI is not None:
    if R is not None: roadOb.hide_render = True
    terrFar.hide_render = False
    nt_ = bake_normals(terrNear, GI['w'], GI['h'])
    set_sky(); a = bake_into(terrNear, GI['w'], GI['h'], 'sky'); save('terrain_sky_raw', a); save('terrain_sky', denoise(a, nt_))
    set_sun(); a = bake_into(terrNear, GI['w'], GI['h'], 'sun'); save('terrain_bounce_raw', a); save('terrain_bounce', denoise(a, nt_))
    save('terrain_normal', nt_)
    # the sky a prop standing here sees: the same without the instanced props (a rail must not darken under its own beam);
    # half resolution, read by the props' vertex shaders at each instance's origin
    insts = [o for o in scn.objects if o.name.startswith('inst_') and not o.hide_render]
    if insts and not CFG.get('noPropSky'):
        for o in insts: o.hide_render = True
        w2, h2 = max(2, GI['w'] // 2), max(2, GI['h'] // 2)
        n2 = bake_normals(terrNear, w2, h2)
        set_sky(); a = bake_into(terrNear, w2, h2, 'sky'); save('terrain_psky', denoise(a, n2)); save('terrain_pnormal', n2)
        for o in insts: o.hide_render = False
    if R is not None: roadOb.hide_render = False

json.dump(res, open(os.path.join(OUT, 'bake.json'), 'w'), indent=1)
log('done')
