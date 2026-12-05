# [outback] Gum trees (eucalypts) for Mount Koora Circuit, built procedurally in Blender (headless) -> public/drift/props/gum_*.glb
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_gum_trees.py -- <tex dir: tools/env/out/outback> <out dir>
# The library has no eucalypt, so these are grown here: a pale smooth trunk (gum_bark_* from Poly Haven's bark_bluegum, CC0, recoloured
# by build_outback_tex.py) that forks low into a few crooked leaders, each forking again; open, clumpy crowns of pendulous leaf sprays
# (gum_leaves.png, painted by build_outback_tex.py) hung at the branch tips. Materials: 'bark' and 'leaves' (dress.js LEAF regex).
# Three forms: gum_a (ghost gum: tall, white, upright), gum_b (river red gum: thick low trunk, wide spreading crown),
# gum_c (young / multi-stem mallee-like, slim). Units metres, Y up in the GLB, origin at the foot of the trunk.
import bpy, bmesh, sys, math, random
from mathutils import Vector, Matrix, Quaternion

argv = sys.argv[sys.argv.index('--') + 1:]
TEXD, OUT = argv[0], argv[1]

def mat_bark():
    m = bpy.data.materials.new('bark'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(TEXD + '/gum_bark_col.jpg'); nt.links.new(ti.outputs['Color'], b.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(TEXD + '/gum_bark_nrm.jpg'); tn.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.72
    return m

def mat_leaves():
    m = bpy.data.materials.new('leaves'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(TEXD + '/gum_leaves.png')
    nt.links.new(ti.outputs['Color'], b.inputs['Base Color']); nt.links.new(ti.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = 0.55
    try: m.surface_render_method = 'DITHERED'
    except Exception: pass
    m.use_backface_culling = False
    return m

class Tree:
    def __init__(s, seed):
        s.R = random.Random(seed); s.branches = []; s.tips = []
    def rot(s, d, ang, axis=None):
        if axis is None:
            a = d.orthogonal().normalized(); a.rotate(Quaternion(d, s.R.uniform(0, 2 * math.pi))); axis = a
        return (Quaternion(axis, ang) @ d).normalized()
    # one limb: a crooked polyline from p along d; returns its points and radii
    def limb(s, p, d, L, r0, r1, wander, up):
        pts, rad = [p.copy()], [r0]; n = max(3, int(L / 0.6)); step = L / n; q = p.copy(); dd = d.copy()
        for k in range(1, n + 1):
            dd = s.rot(dd, s.R.uniform(-wander, wander)); dd = (dd + Vector((0, 0, up))).normalized()
            q = q + dd * step; pts.append(q.copy()); rad.append(r0 + (r1 - r0) * (k / n) ** 0.8)
        return pts, rad, dd
    def grow(s, p, d, L, r0, lvl, F):
        r1 = r0 * F['taper'][lvl]; pts, rad, dend = s.limb(p, d, L, r0, max(r1, 0.012), F['wander'][lvl], F['up'][lvl])
        s.branches.append((pts, rad, lvl))
        if lvl >= F['levels'] or L < 0.7:
            s.tips.append((pts[-1], dend, lvl));
            if len(pts) > 3 and lvl >= 2: s.tips.append((pts[-3], dend, lvl))
            return
        nk = s.R.choice(F['kids'][lvl])
        for k in range(nk):
            spread = F['spread'][lvl] * s.R.uniform(0.7, 1.25)
            axis = d.orthogonal().normalized(); axis.rotate(Quaternion(dend, 2 * math.pi * k / nk + s.R.uniform(-0.6, 0.6)))
            nd = (Quaternion(axis, spread) @ dend).normalized()
            s.grow(pts[-1], nd, L * F['shrink'][lvl] * s.R.uniform(0.8, 1.15), rad[-1] * s.R.uniform(0.72, 0.9), lvl + 1, F)
        # a few side shoots along the upper limbs (gums carry foliage all along the outer branches)
        if lvl >= 1:
            for j in range(s.R.randint(0, 2)):
                i = s.R.randint(len(pts) // 3, len(pts) - 2); nd = s.rot(dend, s.R.uniform(0.6, 1.1))
                s.grow(pts[i], nd, L * 0.45, rad[i] * 0.6, lvl + 1, F)

def tube(bm, uvl, pts, rad, sides):
    rings = []; n = len(pts); prev = None
    for i in range(n):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if prev is None: prev = t.orthogonal().normalized()
        x = (prev - t * prev.dot(t)).normalized(); y = t.cross(x); prev = x
        ring = [bm.verts.new(pts[i] + (x * math.cos(2 * math.pi * j / sides) + y * math.sin(2 * math.pi * j / sides)) * rad[i]) for j in range(sides)]
        rings.append(ring)
    vlen = [0.0]
    for i in range(1, n): vlen.append(vlen[-1] + (pts[i] - pts[i - 1]).length)
    ur = max(1, round(2 * math.pi * rad[0] / 0.9))
    for i in range(n - 1):
        for j in range(sides):
            a, b, c, d = rings[i][j], rings[i][(j + 1) % sides], rings[i + 1][(j + 1) % sides], rings[i + 1][j]
            f = bm.faces.new((a, b, c, d))
            us = [j / sides * ur, (j + 1) / sides * ur, (j + 1) / sides * ur, j / sides * ur]; vs = [vlen[i] / 1.1, vlen[i] / 1.1, vlen[i + 1] / 1.1, vlen[i + 1] / 1.1]
            for lp, u, v in zip(f.loops, us, vs): lp[uvl].uv = (u, v)

def build(name, seed, F, dead=False):
    T = Tree(seed); R = T.R
    base = Vector((0, 0, 0))
    for st in range(F['stems']):
        d = Vector((R.uniform(-1, 1) * F['lean'], R.uniform(-1, 1) * F['lean'], 1)).normalized()
        p = base + Vector((R.uniform(-1, 1), R.uniform(-1, 1), 0)) * (0.35 if F['stems'] > 1 else 0)
        T.grow(p - Vector((0, 0, 0.4)), d, F['trunk'] * R.uniform(0.85, 1.15), F['r0'] * (0.75 if F['stems'] > 1 else 1), 0, F)
    me = bpy.data.meshes.new(name + '_bark'); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    for pts, rad, lvl in T.branches:
        tube(bm, uvl, pts, rad, [10, 8, 6, 5, 4, 4][lvl])
    # root flare: a short wide skirt at the foot
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name + '_bark', me); bpy.context.collection.objects.link(ob); me.materials.append(MB)
    for p in me.polygons: p.use_smooth = True
    if dead:                                                          # a dead stag: bare limbs only
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]; size = [max(v.x for v in bb) - min(v.x for v in bb), max(v.z for v in bb), max(v.y for v in bb) - min(v.y for v in bb)]
        bpy.ops.export_scene.gltf(filepath=OUT + '/' + name + '.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=88)
        print('TREE', name, 'tris', sum(len(p.vertices) - 2 for p in me.polygons), 'size', [round(x, 2) for x in size]); bpy.data.objects.remove(ob); return
    # leaf clumps at the tips: cards hung from their top edge, tilted out, facing every way
    me2 = bpy.data.meshes.new(name + '_leaves'); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    ctr = sum((t[0] for t in T.tips), Vector()) / max(1, len(T.tips))
    for (p, d, lvl) in T.tips:
        nC = R.randint(*F['cards'])
        for k in range(nC):
            w = R.uniform(*F['card']); h = w * R.uniform(1.0, 1.25)
            top = p + Vector((R.uniform(-0.7, 0.7), R.uniform(-0.7, 0.7), R.uniform(-0.2, 0.5))) * F['clump']
            yaw = R.uniform(0, 2 * math.pi); out = Vector((top.x - ctr.x, top.y - ctr.y, 0))
            if out.length > 0.1 and R.random() < 0.6: yaw = math.atan2(out.y, out.x) + math.pi / 2 + R.uniform(-0.6, 0.6)
            ax = Vector((math.cos(yaw), math.sin(yaw), 0)); nrm = Vector((-ax.y, ax.x, 0))
            tilt = R.uniform(0.15, 0.55); dn = (Vector((0, 0, -1)) * math.cos(tilt) + nrm * math.sin(tilt)).normalized()
            a = top - ax * w / 2; b = top + ax * w / 2; c = b + dn * h; e = a + dn * h
            vs = [bm.verts.new(v) for v in (e, c, b, a)]
            f = bm.faces.new(vs); cell = R.randint(0, 3); u0, v0 = (cell % 2) * 0.5, (1 - cell // 2) * 0.5 - 0.5 + 0.5
            v0 = 0.5 if cell < 2 else 0.0                                  # atlas row 0 (top of the image) is v 0.5..1
            for lp, (u, v) in zip(f.loops, ((u0, v0), (u0 + 0.5, v0), (u0 + 0.5, v0 + 0.5), (u0, v0 + 0.5))): lp[uvl].uv = (u, v)
    bm.to_mesh(me2); bm.free()
    ob2 = bpy.data.objects.new(name + '_leaves', me2); bpy.context.collection.objects.link(ob2); me2.materials.append(ML)
    tris = sum(len(p.vertices) - 2 for p in me.polygons) + sum(len(p.vertices) - 2 for p in me2.polygons)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ob2.select_set(True); bpy.context.view_layer.objects.active = ob
    bb = [ob.matrix_world @ Vector(c) for o in (ob, ob2) for c in o.bound_box]
    size = [max(v.x for v in bb) - min(v.x for v in bb), max(v.z for v in bb), max(v.y for v in bb) - min(v.y for v in bb)]
    bpy.ops.export_scene.gltf(filepath=OUT + '/' + name + '.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_image_format='JPEG', export_jpeg_quality=88)
    print('TREE', name, 'tris', tris, 'size', [round(x, 2) for x in size], 'tips', len(T.tips))
    for o in (ob, ob2): bpy.data.objects.remove(o)

bpy.ops.wm.read_factory_settings(use_empty=True)
MB, ML = mat_bark(), mat_leaves()
# per level: taper (end radius / start), wander (rad per 0.6 m), up (bias), kids, spread (rad), shrink (child length / parent)
GHOST = dict(stems=1, lean=0.12, trunk=6.5, r0=0.34, levels=3, taper=[0.62, 0.55, 0.5, 0.4], wander=[0.06, 0.12, 0.16, 0.2], up=[0.05, 0.08, 0.02, -0.05],
             kids=[[2, 3], [2, 3], [2, 3]], spread=[0.42, 0.55, 0.7], shrink=[0.75, 0.68, 0.6], cards=(9, 13), card=(0.65, 1.05), clump=1.1)
RED = dict(stems=1, lean=0.2, trunk=3.6, r0=0.55, levels=3, taper=[0.6, 0.55, 0.5, 0.4], wander=[0.08, 0.14, 0.18, 0.22], up=[0.0, 0.02, 0.0, -0.08],
           kids=[[3], [2, 3], [2, 3]], spread=[0.75, 0.7, 0.75], shrink=[1.35, 0.7, 0.6], cards=(10, 14), card=(0.7, 1.1), clump=1.25)
MALLEE = dict(stems=3, lean=0.3, trunk=4.2, r0=0.2, levels=2, taper=[0.6, 0.5, 0.4], wander=[0.1, 0.16, 0.2], up=[0.04, 0.03, -0.04],
              kids=[[2, 3], [2, 3]], spread=[0.5, 0.65], shrink=[0.7, 0.6], cards=(8, 12), card=(0.6, 0.95), clump=0.95)
build('gum_a', 7, GHOST)
build('gum_b', 21, RED)
build('gum_c', 5, MALLEE)
# [outback] the dead stag: a ghost gum's frame, shorter and broken off (two levels, no foliage)
build('gum_dead', 33, dict(GHOST, levels=2, shrink=[0.7, 0.55], kids=[[2, 3], [1, 2]], up=[0.03, 0.0, -0.05]), dead=True)
