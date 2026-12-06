# [koora-gum] Mount Koora's gum woodland from the user's ghost gum model (TH_Complete_Full_Ghoast_Gum.fbx, 2015) and the user's own
# ChatGPT gum atlas (textures: build_ghostgum_tex.py -> public/drift/props/ggumtex/). Headless Blender:
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_ghost_gum.py -- <fbx> <ggumtex dir> <out dir> [--preview <dir>]
# The FBX (Maya, 2015): one mesh, centimetres, Y up (imported with a 90 deg X rotation and 0.01 scale), 6.5 m tall: a young ghost
# gum. Its trunk (material blinn5, 5.6k tris) carries a 512 px tiled bark at 6 m per UV unit (34 px/m once scaled); its foliage is
# 248 alpha cards (4 quads each, ~1.1 m) cut from a 1024 branch texture of bright green leaves.
# What this makes (Y up in the GLB, origin at the trunk's foot, metres):
#   ggum_a / ggum_b / ggum_c   three gums from the one model: scaled x2.2 (14 m), the bark re-mapped to the atlas bark strip at
#                              1.6 x 3.4 m per tile (~640 px/m), the cards shrunk to 0.7 about where they join their limb (leaves
#                              ~0.3 m, not 0.4), and clumps of drooping atlas sprays at the branch ends (v2: 30-42 per tree). b is the model mirrored with a
#                              sparser crown and a taller form; c is broader and heavier (an older tree). Each has _mid and _far LODs
#                              (trunk decimated to 36 % / 11 %; half the cards at 1.32x / a sixth at 1.75x, the far one mostly atlas sprays:
#                              the cards carry a pale limb that read as white blots at range); the game bakes the impostor from the full mesh.
#   ggum_stag                  the dead tree: trunk and limbs, no foliage, bleached bark (with _mid / _far)
#   ggbb_a / ggbb_b / ggbb_c   the atlas' three river red gums as crossed-card billboards (far woodland only)
#   ggum_limb                  a fallen gum limb (procedural, bleached bark)
#   ggum_barkpile              shed bark ribbons lying and leaning round a trunk's foot (fits ggum_a's foot at scale 1)
#   ggum_litter                a 1 m disc of leaf litter, bark and twigs (scaled ~3 m in the game)
# Materials: 'bark', 'bark_dead', 'bark_strip' (double-sided), 'leaves' (alpha-tested; dress.js LEAF regex), 'litter' (alpha-tested).
# Exported without images; glb_ghostgum_post.py points them at the shared ggumtex/ files. Writes <out>/ggum_report.json.
import bpy, bmesh, sys, math, random, json, os
from mathutils import Vector, Matrix, Quaternion, kdtree

argv = sys.argv[sys.argv.index('--') + 1:]
FBX, TEXD, OUT = argv[0], argv[1], argv[2]
PREV = argv[argv.index('--preview') + 1] if '--preview' in argv else None
CELLS = json.load(open(TEXD + '/ggum_cells.json'))
CELL, TILE = CELLS['cells'], CELLS['bark_tile_m']
S = 2.2           # model scale: 6.5 m -> 14.3 m (the game scales each tree 0.7-1.45 more)
CARD_K = 0.8      # the model's cards about their joint: leaves 0.18 m x 2.2 x 0.8 = 0.32 m
UVM = 6.0         # metres per UV unit on the model's trunk (measured: uniform, U round, V up)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=FBX)
src = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
bpy.context.view_layer.objects.active = src; src.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = src.data
bm0 = bmesh.new(); bm0.from_mesh(me)
uvl0 = bm0.loops.layers.uv['map1']
# the trunk foot to the origin (centre of the trunk texels below 0.3 m), the lowest point to z 0
foot = [v.co for v in bm0.verts if v.co.z < 0.3 and v.co.xy.length < 0.8]
cx, cy = sum(c.x for c in foot) / len(foot), sum(c.y for c in foot) / len(foot); z0 = min(v.co.z for v in bm0.verts)
for v in bm0.verts: v.co -= Vector((cx, cy, z0))
TRUNK = [f for f in bm0.faces if f.material_index == 0]
CARDF = [f for f in bm0.faces if f.material_index == 1]
print('model', len(bm0.verts), 'verts; trunk faces', len(TRUNK), 'card faces', len(CARDF))

# card islands, and where each joins its limb: the card vertex nearest any trunk vertex
kd = kdtree.KDTree(sum(len(f.verts) for f in TRUNK)); i = 0
for f in TRUNK:
    for v in f.verts: kd.insert(v.co, i); i += 1
kd.balance()
seen, ISL = set(), []
for f in CARDF:
    if f.index in seen: continue
    st, comp = [f], []; seen.add(f.index)
    while st:
        x = st.pop(); comp.append(x)
        for e in x.edges:
            for g in e.link_faces:
                if g.index not in seen and g.material_index == 1: seen.add(g.index); st.append(g)
    vs = list({v for ff in comp for v in ff.verts})
    att = min(vs, key=lambda v: kd.find(v.co)[2]).co.copy()
    tip = max(vs, key=lambda v: (v.co - att).length).co.copy()
    area = sum(ff.calc_area() for ff in comp)
    ISL.append(dict(faces=comp, att=att, tip=tip, area=area))
print('card islands', len(ISL))

def trunk_data():
    out = []
    for f in TRUNK:
        out.append([(l.vert.co.copy(), l[uvl0].uv.copy()) for l in f.loops])
    return out
TRUNKD = trunk_data()
CARDD = [[[(l.vert.co.copy(), l[uvl0].uv.copy()) for l in ff.loops] for ff in isl['faces']] for isl in ISL]

def new_obj(name, mats):
    m = bpy.data.meshes.new(name); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    for mt in mats: m.materials.append(mt)
    return o

def material(name, img=None, alpha=False, color=(1, 1, 1, 1)):
    if name in bpy.data.materials: return bpy.data.materials[name]
    mt = bpy.data.materials.new(name); mt.use_nodes = True; nt = mt.node_tree; bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = color; bsdf.inputs['Roughness'].default_value = 0.85
    if img:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEXD + '/' + img, check_existing=True)
        if color != (1, 1, 1, 1):
            mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
            nt.links.new(t.outputs['Color'], mix.inputs['A']); mix.inputs['B'].default_value = color; nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
        else: nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
        if alpha: nt.links.new(t.outputs['Alpha'], bsdf.inputs['Alpha'])
    if alpha:
        try: mt.blend_method = 'CLIP'
        except Exception: pass
    return mt
M_BARK = material('bark', 'ggum_bark_col.jpg'); M_DEAD = material('bark_dead', 'ggum_dead_col.jpg')
M_STRIP = material('bark_strip', 'ggum_bark_col.jpg'); M_LEAF = material('leaves', 'ggum_leaf_col.png', True); M_LIT = material('litter', 'ggum_litter.png', True)

def build(bm, faces, mi, uvl):   # faces: [[(co, uv), ...], ...]
    for f in faces:
        vs = [bm.verts.new(c) for c, _ in f]
        try: nf = bm.faces.new(vs)
        except ValueError: continue
        nf.material_index = mi
        for l, (_, uv) in zip(nf.loops, f): l[uvl].uv = uv

def finish(o, bm, decimate=None, smooth=True):
    bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth = smooth
    if decimate:
        bpy.context.view_layer.objects.active = o
        md = o.modifiers.new('dec', 'DECIMATE'); md.ratio = decimate; md.use_collapse_triangulate = True
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='dec')
    return o

def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def spray_quad(anchor, out_dir, w, cell, rnd, droop):
    # a drooping spray: the cell's branch along the top edge at `anchor` (the tip of a limb's card), hanging down and a little
    # out from the crown; 3 x 2 quads bowed so it is not one flat plane (the upper row leans out, the lower row hangs)
    c = CELL[cell]; u0, v0, u1, v1 = c['uv']; h = w / c['aspect']
    yaw = math.atan2(out_dir.y, out_dir.x) + rnd.uniform(-0.7, 0.7)
    nrm = Vector((math.cos(yaw), math.sin(yaw), 0)); side = Vector((-nrm.y, nrm.x, 0))
    if rnd.random() < 0.5: side = -side
    pts = []
    for r, (fv, lean, dz) in enumerate([(1.0, 0.0, 0.0), (0.55, 0.32 * droop, -0.45), (0.0, 0.12, -1.0)]):
        row = []
        for k, fu in enumerate((0.0, 0.5, 1.0)):
            bow = 0.12 * w * (1 - (2 * fu - 1) ** 2)
            p = anchor + side * (w * (fu - 0.5)) + nrm * (h * lean + bow) + Vector((0, 0, h * dz + 0.08))
            row.append((p, Vector((u0 + (u1 - u0) * fu, v0 + (v1 - v0) * fv))))
        pts.append(row)
    q = []
    for r in range(2):
        for k in range(2): q.append([pts[r][k], pts[r + 1][k], pts[r + 1][k + 1], pts[r][k + 1]])
    return q

def cap_quad(c, w, cell, rnd):   # a spray lying over a clump, domed, tipped a little: the clump's top seen from below
    cl = CELL[cell]; u0, v0, u1, v1 = cl['uv']; h = w / cl['aspect'] * 1.6
    yaw = rnd.uniform(0, 2 * math.pi); ax = Vector((math.cos(yaw), math.sin(yaw), 0)); ay = Vector((-ax.y, ax.x, 0))
    tq = Quaternion(ax, rnd.uniform(-0.35, 0.35)); ax2, ay2 = tq @ ax, tq @ ay; up = ax2.cross(ay2).normalized()
    pts = [[(c + ax2 * (w * (fu - 0.5)) + ay2 * (h * (fv - 0.5)) - up * (0.18 * h * ((2 * fu - 1) ** 2 + (2 * fv - 1) ** 2)), Vector((u0 + (u1 - u0) * fu, v0 + (v1 - v0) * fv))) for fu in (0, 0.5, 1)] for fv in (0, 0.5, 1)]
    return [[pts[r][k], pts[r][k + 1], pts[r + 1][k + 1], pts[r + 1][k]] for r in range(2) for k in range(2)]

def tree(name, seed, mirror=False, xy=1.0, z=1.0, keep=1.0, sprays=40, dead=False, lod=0):
    rnd = random.Random(seed * 101 + lod)
    T = Matrix.Diagonal((S * xy * (-1 if mirror else 1), S * xy, S * z, 1.0))
    o = new_obj(name, [M_DEAD if dead else M_BARK, M_LEAF]); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    su, sv = UVM * S * xy / TILE[0], UVM * S * z / TILE[1]
    tf = [[(T @ c, Vector((uv.x * su, uv.y * sv))) for c, uv in f] for f in TRUNKD]
    if mirror: tf = [f[::-1] for f in tf]
    build(bm, tf, 0, uvl)
    leaves = 0; anchors = []
    if not dead:
        order = list(range(len(ISL))); r2 = random.Random(seed); r2.shuffle(order)
        kept0 = order[:int(len(ISL) * keep)]                       # this form's crown; the LODs keep the bigger cards of it, larger
        n_keep = int(len(kept0) * (1.0, 0.5, 0.1)[lod])
        kept = kept0 if not lod else sorted(kept0, key=lambda k: -ISL[k]['area'] * (0.6 + random.Random(k * 13 + seed).random()))[:n_keep]
        grow = (CARD_K, CARD_K * 1.32, CARD_K * 1.75)[lod]
        cf = []
        for k in kept:
            a = T @ ISL[k]['att']
            for f in CARDD[k]:
                q = [(a + (T @ c - a) * grow, Vector(((uv.x + 1.0) * 0.5, uv.y))) for c, uv in f]
                cf.append(q[::-1] if mirror else q)
        build(bm, cf, 1, uvl); leaves = len(cf)
        # [koora-gum] v2 foliage clumps (the coordinator: "crowns too thin ... distinct dense clumps of foliage at branch ends, so
        # you see sky between clumps, not through every clump"): at `sprays` card tips across the crown (outer ones first, kept
        # 1.7 m apart) a rounded clump of atlas sprays: 4-6 hanging round the tip, each facing out, and a cap lying over the top
        # (it reads from below). The same clumps at every LOD; the LODs use fewer, larger sprays per clump.
        r3 = random.Random(seed * 7 + 3); names = sorted(n for n in CELL if CELL[n]['kind'] == 'spray' and n != 'spray_a')   # not the one in flower: its cream blossom reads as white blots at range
        tips = [T @ ISL[k]['att'] + (T @ ISL[k]['tip'] - T @ ISL[k]['att']) * CARD_K * 0.85 for k in kept0]   # on the shrunk card, inside its spray
        tips.sort(key=lambda t: -(t.xy.length * 0.55 + t.z * 0.45 + r3.uniform(0, 2.5)))
        sites = []
        for t in tips:
            if len(sites) >= sprays: break
            if all((t - q).length > 1.7 for q in sites): sites.append(t)
        sp = []
        for ci, c in enumerate(sites):
            rc = random.Random(seed * 1000 + ci); size = rc.uniform(1.05, 1.5); n0 = rc.choice((4, 5, 5, 6))
            n = (n0, 3, 1)[lod]; grow = (1.0, 1.22, 1.6)[lod]
            out = Vector((c.x, c.y, 0)); out = out.normalized() if out.length > 0.1 else Vector((1, 0, 0))
            a0 = math.atan2(out.y, out.x) + rc.uniform(-0.5, 0.5)
            for k in range(n):
                ang = a0 + 2 * math.pi * k / n + rc.uniform(-0.35, 0.35); d = Vector((math.cos(ang), math.sin(ang), 0))
                anc = c + d * size * 0.22 + Vector((0, 0, rc.uniform(-0.1, 0.35) * size))
                for q in spray_quad(anc, d, size * rc.uniform(0.85, 1.1) * grow, rc.choice(names), rc, rc.uniform(0.5, 1.1)): sp.append(q)
            for q in cap_quad(c + Vector((0, 0, 0.32 * size)), size * 1.15 * grow, rc.choice(names), rc): sp.append(q)
        build(bm, sp, 1, uvl); leaves += len(sp)
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts], dist=0.0005)
    # trunk decimation for the LODs: on a copy holding the trunk alone, then joined back with the cards
    finish(o, bm)
    if lod:
        bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); o.active_material_index = 0
        bpy.ops.object.material_slot_select(); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
        tr = [x for x in bpy.context.selected_objects if x != o][0]
        bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = tr; tr.select_set(True)
        md = tr.modifiers.new('dec', 'DECIMATE'); md.ratio = (1, 0.36, 0.11)[lod]; bpy.ops.object.modifier_apply(modifier='dec')
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); tr.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
    return o

def trunk_axis(o):   # [x, y(up), z, r] in glTF axes up the trunk to the first fork (koalas hug it), and the radius at bumper height
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    pts, c, r = [], Vector((0, 0)), 0.6
    for h in [0.5 + 0.8 * k for k in range(12)]:
        sl = [v for v in vs if abs(v.z - h) < 0.3 and (v.xy - c).length < r * 1.8 + 0.25]
        if len(sl) < 5: break
        cc = sum((v.xy for v in sl), Vector((0, 0))) / len(sl); rr = sorted((v.xy - cc).length for v in sl); rm = rr[len(rr) // 2]
        if h > 2.0 and (rr[-1] > rm * 2.6 or rm > r * 1.5): break    # the section splits or swells: the fork
        c, r = cc, rm; pts.append([round(cc.x, 2), round(h, 2), round(-cc.y, 2), round(rm, 3)])
    sl = [v for v in vs if 0.35 < v.z < 0.75 and v.xy.length < 1.2]
    trR = sorted(v.xy.length for v in sl)[int(len(sl) * 0.7)] if sl else 0.4
    return pts, round(trR, 3)

def billboard(name, cell, H):
    c = CELL[cell]; u0, v0, u1, v1 = c['uv']; W = H * c['aspect']; fx = c.get('foot', 0.5)
    o = new_obj(name, [M_LEAF]); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); q = []
    for a in (0.0, math.pi / 2):
        d = Vector((math.cos(a), math.sin(a), 0)); x0, x1 = -fx * W, (1 - fx) * W
        q.append([(d * x0 + Vector((0, 0, -0.3)), Vector((u0, v0))), (d * x1 + Vector((0, 0, -0.3)), Vector((u1, v0))), (d * x1 + Vector((0, 0, H)), Vector((u1, v1))), (d * x0 + Vector((0, 0, H)), Vector((u0, v1)))])
    build(bm, q, 0, uvl); finish(o, bm, smooth=False); return o

def tube(bm, uvl, path, radii, sides=8, mi=0, v_off=0.0):   # a bark tube along a polyline, U round (1.6 m tile), V along
    rings = []; L = 0.0
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = d.orthogonal().normalized(); b = d.cross(a)
        if i: L += (p - path[i - 1]).length
        rings.append([(p + (a * math.cos(2 * math.pi * k / sides) + b * math.sin(2 * math.pi * k / sides)) * radii[i], k / sides, L) for k in range(sides + 1)])
    for i in range(len(rings) - 1):
        for k in range(sides):
            f = [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]]
            circ = 2 * math.pi * radii[i] / TILE[0]
            build(bm, [[(c, Vector((uu * circ, (ll + v_off) / TILE[1]))) for c, uu, ll in f]], mi, uvl)

def limb(name, seed):   # a fallen limb: 5.5 m, 0.17 -> 0.05 m, two side branches rising off the ground, lying on its underside
    rnd = random.Random(seed); o = new_obj(name, [M_DEAD]); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    n = 14; path, rad = [], []
    for i in range(n):
        t = i / (n - 1); r = 0.17 * (1 - t) + 0.05 * t
        path.append(Vector((t * 5.5 - 2.4, math.sin(t * 2.6) * 0.35, r - 0.04 + 0.05 * math.sin(t * 7)))); rad.append(r)
    tube(bm, uvl, path, rad)
    for t0, ang, L in [(0.38, 0.7, 1.9), (0.62, -0.55, 1.4), (0.8, 0.9, 0.9)]:
        i0 = int(t0 * (n - 1)); p0 = path[i0]; r0 = rad[i0] * 0.55
        d = Vector((math.cos(ang), math.sin(ang), 0.32)).normalized(); bp, br = [], []
        for j in range(6):
            s = j / 5; bp.append(p0 + d * (L * s) + Vector((0, 0, -0.15 * s * s))); br.append(r0 * (1 - s) + 0.02 * s)
        tube(bm, uvl, bp, br, sides=6)
    finish(o, bm); return o

def barkpile(name, seed, r0=0.6):   # shed ribbons round the foot: most lying on the ground, curled at the edges; three leaning on it
    rnd = random.Random(seed); o = new_obj(name, [M_STRIP]); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    for k in range(12):
        lean = k >= 10; th = rnd.uniform(0, 2 * math.pi); L = rnd.uniform(0.6, 1.6) if not lean else rnd.uniform(0.7, 1.1); W = rnd.uniform(0.07, 0.15) if not lean else rnd.uniform(0.18, 0.26)
        radial = Vector((math.cos(th), math.sin(th), 0)); tang = Vector((-radial.y, radial.x, 0))
        u0 = rnd.uniform(0, 0.8); v0 = rnd.uniform(0, 0.7); rows = []
        for j in range(7):
            s = j / 6
            if lean:   # from the ground 0.35 m out, up against the trunk
                c = radial * (r0 + 0.3 - 0.3 * s ** 0.7) + Vector((0, 0, s * L * 0.9)); a = tang; up = -radial
            else:      # lying round the trunk (more tangential near it), lifting at the ends, curling across
                dirn = (tang * math.cos(rnd.uniform(-0.6, 0.6)) + radial * 0.25).normalized() if j == 0 else dirn
                c = radial * (r0 + 0.08 + rnd.uniform(0, 0.02)) + dirn * (L * (s - 0.5)) + Vector((0, 0, 0.015 + 0.06 * (2 * s - 1) ** 4)); a = Vector((-dirn.y, dirn.x, 0)); up = Vector((0, 0, 1))
            rows.append([(c + a * (W * x) + up * (0.035 * (abs(x) * 2) ** 2), Vector((u0 + 0.08 * (x + 0.5), v0 + s * L / TILE[1]))) for x in (-0.5, 0.0, 0.5)])
        q = []
        for j in range(6):
            for i in range(2): q.append([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]])
        build(bm, q, 0, uvl)
    finish(o, bm); return o

def litter(name):
    o = new_obj(name, [M_LIT]); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); n = 20; q = []
    for k in range(n):
        a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        p = [Vector((0, 0, 0.03)), Vector((math.cos(a0), math.sin(a0), 0.0)), Vector((math.cos(a1), math.sin(a1), 0.0))]
        q.append([(c, Vector((0.5 + c.x * 0.5, 0.5 + c.y * 0.5))) for c in p])
    build(bm, q, 0, uvl); finish(o, bm, smooth=True); return o

def export(o, name):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    kw = dict(filepath=OUT + '/' + name + '.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='NONE', export_texcoords=True, export_normals=True, export_materials='EXPORT')
    try: bpy.ops.export_scene.gltf(**kw, export_vertex_color='NONE')
    except TypeError: bpy.ops.export_scene.gltf(**kw)

report = {}
def size(o):
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))); mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return [round(mx.x - mn.x, 2), round(mx.z - mn.z, 2), round(mx.y - mn.y, 2)]
# [koora-gum] v2: sprays = foliage clumps per tree
FORMS = {'ggum_a': dict(seed=1, sprays=34), 'ggum_b': dict(seed=2, mirror=True, keep=0.85, z=1.12, sprays=30), 'ggum_c': dict(seed=3, xy=1.22, z=0.94, sprays=42), 'ggum_stag': dict(seed=4, dead=True, z=1.05, xy=1.08)}
objs = {}
for nm, F in FORMS.items():
    for lod, suf in enumerate(['', '_mid', '_far']):
        o = tree(nm + suf, lod=lod, **F); objs[nm + suf] = o
        r = dict(tris=tris(o), size=size(o))
        if not lod: ax, trR = trunk_axis(o); r.update(trunkR=trR, trunk=ax)
        report[nm + suf] = r; export(o, nm + suf); print('GG', nm + suf, r)
for nm, cell, H in [('ggbb_a', 'tree_a', 16.0), ('ggbb_b', 'tree_b', 18.0), ('ggbb_c', 'tree_c', 15.0)]:
    o = billboard(nm, cell, H); report[nm] = dict(tris=tris(o), size=size(o)); export(o, nm); print('GG', nm, report[nm])
for nm, fn in [('ggum_limb', lambda: limb('ggum_limb', 5)), ('ggum_barkpile', lambda: barkpile('ggum_barkpile', 6, 0.58)), ('ggum_litter', lambda: litter('ggum_litter'))]:
    o = fn(); report[nm] = dict(tris=tris(o), size=size(o)); export(o, nm); print('GG', nm, report[nm])
json.dump(report, open(OUT + '/ggum_report.json', 'w'), indent=1)

if PREV:   # look-dev renders (Cycles, CPU): each gum and the stag in a row, a close look at a trunk foot with its bark pile
    for o in bpy.context.scene.objects: o.hide_render = True
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.render.resolution_x = 1600; sc.render.resolution_y = 900
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.62, 0.72, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4.0; sun.rotation_euler = (0.9, 0.2, 0.8); sc.collection.objects.link(sun)
    gnd = bpy.data.meshes.new('g'); bmg = bmesh.new(); bmesh.ops.create_grid(bmg, x_segments=1, y_segments=1, size=80); bmg.to_mesh(gnd); g = bpy.data.objects.new('g', gnd); sc.collection.objects.link(g)
    gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.36, 0.16, 0.08, 1); gnd.materials.append(gm)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    def shot(path, names, offs, campos, look, lens=35):
        for o in bpy.context.scene.objects:
            if o.type == 'MESH' and o.name != 'g': o.hide_render = True
        for n, off in zip(names, offs): objs[n].hide_render = False; objs[n].location = off
        cam.location = campos; d = Vector(look) - Vector(campos); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
        sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    objs.update({n: bpy.data.objects[n] for n in ['ggum_limb', 'ggum_barkpile', 'ggum_litter', 'ggbb_a', 'ggbb_b', 'ggbb_c']})
    shot(PREV + '/gg_row.png', ['ggum_a', 'ggum_b', 'ggum_c', 'ggum_stag'], [(-21, 0, 0), (-7, 0, 0), (7, 0, 0), (21, 0, 0)], (0, -48, 7), (0, 0, 8), 30)
    shot(PREV + '/gg_lods.png', ['ggum_a', 'ggum_a_mid', 'ggum_a_far', 'ggbb_b'], [(-21, 0, 0), (-7, 0, 0), (7, 0, 0), (21, 0, 0)], (0, -48, 7), (0, 0, 8), 30)
    objs['ggum_litter'].scale = (3, 3, 3)
    shot(PREV + '/gg_foot.png', ['ggum_a', 'ggum_barkpile', 'ggum_litter', 'ggum_limb'], [(0, 0, 0), (0, 0, 0), (0, 0, 0.0), (3.5, -2.5, 0)], (2.5, -7.5, 1.8), (0.3, 0, 1.2), 28)
    shot(PREV + '/gg_crown.png', ['ggum_a'], [(0, 0, 0)], (6, -9, 5), (0, 0, 9), 28)
