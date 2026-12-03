# Bake BOTH 20 ft containers of the Industrial Props Pack (Container_01: red, rust-streaked, closed; Container_02: blue,
# doors open at one end) onto ONE 12-triangle box with a two-variant atlas, keeping each model's own paint, rust, stencils,
# corrugation, door gear and dents: albedo (real colour, AO folded in lightly), tangent normal map, ORM (AO, roughness, metal).
# Atlas: 2048 x 4096 (normal the same, ORM 1024 x 2048). The mesh's UVs sit on the TOP half of the image (Blender v 0.5..1 =
# glTF v 0..0.5) = Container_01 (red); add 0.5 to glTF v for Container_02 (blue) - per instance at Harbor Yard, and as the
# derived prop 'container_20b' elsewhere (src/drift/assets.js).
# Note: in the .blend, object Container_01 wears material "Container 02" and Container_02 wears "Container 01"; that pairing is
# the right one (the UV islands line up with the painted door panels / stencils) so the object's own material is used.
# Container_02's open doors are dropped and its open end is baked from the closed end (the model turned 180 degrees), so the
# box is closed at both ends like a stacked box.
# blender -b <pack.blend> --factory-startup --disable-autoexec -P bake_container.py -- <out.glb> [px]
import bpy, bmesh, sys, os, mathutils, math
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; PX = int(argv[1]) if len(argv) > 1 else 2048
TMP = os.path.join(os.path.dirname(OUT), '_bake'); os.makedirs(TMP, exist_ok=True)
sc = bpy.context.scene
H1, H2 = bpy.data.objects['Container_01'], bpy.data.objects['Container_02']
for o in list(sc.objects):
    if o not in (H1, H2): bpy.data.objects.remove(o, do_unlink=True)

def wverts(o): return np.array([list(o.matrix_world @ v.co) for v in o.data.vertices])
# Container_02: drop the two swung-open door leaves (loose parts reaching out past the body's end frame)
V = wverts(H2); ylo = wverts(H1)[:, 1].min()
bm = bmesh.new(); bm.from_mesh(H2.data); bm.verts.ensure_lookup_table(); seen = set(); kill = []
for v in bm.verts:
    if v.index in seen: continue
    st = [v]; comp = []; seen.add(v.index)
    while st:
        a = st.pop(); comp.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b.index not in seen: seen.add(b.index); st.append(b)
    if V[[c.index for c in comp], 1].min() < ylo - 0.05: kill += comp
print('C02 door verts removed', len(kill))
bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(H2.data); bm.free()
# real 20 ft box: 6.06 long, 2.44 wide, 2.59 high (the models are a little wide and short); both bodies on the same spot
for o in (H1, H2): o.scale = (o.scale[0] * 0.92, o.scale[1] * 1.07, o.scale[2] * 1.0)
bpy.context.view_layer.update()
def bbox(o):
    W = wverts(o); return mathutils.Vector(W.min(0)), mathutils.Vector(W.max(0))
mn, mx = bbox(H1); m2, x2 = bbox(H2)
H2.location += mathutils.Vector(((mn.x + mx.x) / 2 - (m2.x + x2.x) / 2, (mn.y + mx.y) / 2 - (m2.y + x2.y) / 2, mn.z - m2.z))
bpy.context.view_layer.update(); m2, x2 = bbox(H2)
print('HIGH bbox 01', [round(x, 3) for x in (mx - mn)], ' 02', [round(x, 3) for x in (x2 - m2)])
C = mathutils.Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
# low: the bounding box, origin at the footprint centre on the ground
me = bpy.data.meshes.new('container_20'); bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts: v.co = mathutils.Vector((v.co.x * (mx.x - mn.x), v.co.y * (mx.y - mn.y), (v.co.z + 0.5) * (mx.z - mn.z)))
bm.to_mesh(me); bm.free()
lo = bpy.data.objects.new('container_20', me); sc.collection.objects.link(lo); lo.location = C
# UVs: one island per face; the bottom (never seen) shrunk, then packed
bpy.context.view_layer.objects.active = lo
for o in sc.objects: o.select_set(o == lo)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.cube_project(cube_size=1.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
uvl = me.uv_layers.active.data
for p in me.polygons:
    if p.normal.z < -0.9:
        cx = sum(uvl[i].uv.x for i in p.loop_indices) / 4; cy = sum(uvl[i].uv.y for i in p.loop_indices) / 4
        for i in p.loop_indices: uvl[i].uv = ((uvl[i].uv.x - cx) * 0.15 + cx, (uvl[i].uv.y - cy) * 0.15 + cy)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')
uvl = me.uv_layers.active.data                                                       # (re-fetch: edit mode invalidates it)
endUV = [[tuple(uvl[i].uv) for i in p.loop_indices] for p in me.polygons if p.normal.y < -0.9][0]   # the -y end (C02's open end)

# high materials: make sure the three source maps feed the BSDF; add emission routes for the albedo / ORM bakes
def rig(o):
    mat = o.data.materials[0]; nt = mat.node_tree; N = nt.nodes
    img = {n.image.filepath.split('/')[-1]: n for n in N if n.type == 'TEX_IMAGE' and n.image}
    print('HIGH', o.name, 'material', mat.name, sorted(img))
    alb = next(n for k, n in img.items() if 'Albedo' in k); nrm = next(n for k, n in img.items() if k.endswith('Normal.png')); ms = next(n for k, n in img.items() if 'Metallic' in k)
    for n in (nrm, ms): n.image.colorspace_settings.name = 'Non-Color'
    bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
    if not bsdf.inputs['Normal'].links:
        nm = N.new('ShaderNodeNormalMap'); nt.links.new(nrm.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    emis = N.new('ShaderNodeEmission')
    inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; nt.links.new(ms.outputs['Alpha'], inv.inputs[1])
    sep = N.new('ShaderNodeSeparateColor'); nt.links.new(ms.outputs['Color'], sep.inputs['Color'])
    orm = N.new('ShaderNodeCombineColor'); orm.inputs[0].default_value = 1.0; nt.links.new(inv.outputs[0], orm.inputs[1]); nt.links.new(sep.outputs[0], orm.inputs[2])
    return dict(nt=nt, out=out, emis=emis, bsdf=bsdf, alb=alb, orm=orm)
R = {H1.name: rig(H1), H2.name: rig(H2)}
lm = bpy.data.materials.new('container'); lm.use_nodes = True; lo.data.materials.append(lm)
def target(name, px, noncolor):
    im = bpy.data.images.new(name, px, px, alpha=False, float_buffer=False)
    if noncolor: im.colorspace_settings.name = 'Non-Color'
    for n in list(lm.node_tree.nodes):
        if n.type == 'TEX_IMAGE': lm.node_tree.nodes.remove(n)
    t = lm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; lm.node_tree.nodes.active = t
    return im
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
bk = sc.render.bake; bk.use_selected_to_active = True; bk.use_cage = False; bk.cage_extrusion = 0.09; bk.max_ray_distance = 0.25; bk.margin = 8
def px(im): return np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4)
def emit_from(r, sock):
    nt, out, emis = r['nt'], r['out'], r['emis']
    for l in list(out.inputs['Surface'].links): nt.links.remove(l)
    for l in list(emis.inputs['Color'].links): nt.links.remove(l)
    nt.links.new(sock, emis.inputs['Color']); nt.links.new(emis.outputs[0], out.inputs['Surface'])
def bake_set(hi, tag):
    """bake hi onto lo → dict of numpy maps (alb rgb, orm, nrm, ao); the other high model is parked far away"""
    other = H2 if hi is H1 else H1; keep = other.location.copy(); other.location.z += 500; bpy.context.view_layer.update()
    for o in sc.objects: o.select_set(o in (hi, lo))
    bpy.context.view_layer.objects.active = lo
    r = R[hi.name]; res = {}
    sc.cycles.samples = 1
    emit_from(r, r['alb'].outputs['Color']); im = target('alb' + tag, PX, False); bpy.ops.object.bake(type='EMIT'); res['alb'] = px(im)
    emit_from(r, r['orm'].outputs['Color']); im = target('orm' + tag, PX // 2, True); bpy.ops.object.bake(type='EMIT'); res['orm'] = px(im)
    for l in list(r['out'].inputs['Surface'].links): r['nt'].links.remove(l)
    r['nt'].links.new(r['bsdf'].outputs[0], r['out'].inputs['Surface'])
    im = target('nrm' + tag, PX, True); bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT'); res['nrm'] = px(im)
    sc.cycles.samples = 64; im = target('ao' + tag, PX // 2, True); bpy.ops.object.bake(type='AO'); res['ao'] = px(im)
    other.location = keep; bpy.context.view_layer.update()
    return res
B1 = bake_set(H1, '1')
B2 = bake_set(H2, '2')
# Container_02's open end: turn the model 180 degrees about the box centre and bake again; take the -y end face from that
H2.rotation_euler.z += math.pi; piv = C; H2.location = piv + mathutils.Matrix.Rotation(math.pi, 3, 'Z') @ (H2.location - piv)
bpy.context.view_layer.update(); B2r = bake_set(H2, '2r')
def mask(n, grow):
    us = [u * n for u, v in endUV]; vs = [v * n for u, v in endUV]          # pixel rows run bottom-up, like v
    M = np.zeros((n, n), bool); M[max(0, int(min(vs) - grow)):int(max(vs) + grow) + 1, max(0, int(min(us) - grow)):int(max(us) + grow) + 1] = True
    return M
for k in B2:
    n = B2[k].shape[0]; M = mask(n, 4 * n / PX); B2[k][M] = B2r[k][M]
# post: AO folded lightly into the real paint (the box has no crevices of its own); ORM red = AO
def finish(b):
    A, O, AO = b['alb'], b['orm'], b['ao']
    ao = np.repeat(np.repeat(AO[..., 0], A.shape[0] // AO.shape[0], 0), A.shape[1] // AO.shape[1], 1)
    for c in range(3): A[..., c] = np.clip(A[..., c] * (0.62 + 0.38 * ao), 0, 1)
    O[..., 0] = AO[..., 0]
    print('ALB mean', A[..., :3].reshape(-1, 3).mean(0).round(3), 'rough', float(O[..., 1].mean()), 'metal', float(O[..., 2].mean()))
for b in (B1, B2): finish(b)
# atlas: Container_01 on top (Blender v 0.5..1), Container_02 below
def atlas(name, k, noncolor):
    top, bot = B1[k], B2[k]; h, w = top.shape[:2]
    im = bpy.data.images.new(name, w, h * 2, alpha=False, float_buffer=False)
    if noncolor: im.colorspace_settings.name = 'Non-Color'
    im.pixels[:] = np.concatenate([bot, top], 0).ravel(); im.filepath_raw = os.path.join(TMP, name + '.png'); im.file_format = 'PNG'; im.save()
    return im
ia, inn, io = atlas('container_alb', 'alb', False), atlas('container_nrm', 'nrm', True), atlas('container_orm', 'orm', True)
for l in me.uv_layers.active.data: l.uv = (l.uv.x, 0.5 + l.uv.y * 0.5)
lt = lm.node_tree; L = lt.nodes; Bs = next(n for n in L if n.type == 'BSDF_PRINCIPLED')
for n in list(L):
    if n.type == 'TEX_IMAGE': L.remove(n)
ta = L.new('ShaderNodeTexImage'); ta.image = ia; lt.links.new(ta.outputs['Color'], Bs.inputs['Base Color'])
tn = L.new('ShaderNodeTexImage'); tn.image = inn; nn = L.new('ShaderNodeNormalMap'); lt.links.new(tn.outputs['Color'], nn.inputs['Color']); lt.links.new(nn.outputs['Normal'], Bs.inputs['Normal'])
to = L.new('ShaderNodeTexImage'); to.image = io; so = L.new('ShaderNodeSeparateColor'); lt.links.new(to.outputs['Color'], so.inputs['Color'])
lt.links.new(so.outputs[1], Bs.inputs['Roughness']); lt.links.new(so.outputs[2], Bs.inputs['Metallic'])
for o in (H1, H2): bpy.data.objects.remove(o, do_unlink=True)
for o in sc.objects: o.select_set(o == lo)
lo.location = (0, 0, 0)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_tangents=False, export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=88)
print('RESULT', OUT)
