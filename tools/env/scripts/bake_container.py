# Bake the Industrial Props Pack's 20 ft container (Container_01, ~8.8k tris of real corrugation, castings and door gear)
# onto a 12-triangle box: albedo (greyscale paint so instance colors give any livery), tangent normal map (the corrugation,
# door bars, dents), and an ORM map (AO from the high mesh, roughness, metalness). Harbor Yard instances ~2,000 of them.
# blender -b <pack.blend> --factory-startup --disable-autoexec -P bake_container.py -- <out.glb> [px]
import bpy, bmesh, sys, os, mathutils
argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; PX = int(argv[1]) if len(argv) > 1 else 2048
TMP = os.path.join(os.path.dirname(OUT), '_bake'); os.makedirs(TMP, exist_ok=True)
sc = bpy.context.scene
hi = bpy.data.objects['Container_01']
for o in list(sc.objects):
    if o != hi: bpy.data.objects.remove(o, do_unlink=True)
# real 20 ft box: 6.06 long, 2.44 wide, 2.59 high (the model is a little wide and short)
hi.scale = (hi.scale[0] * 0.92, hi.scale[1] * 1.07, hi.scale[2] * 1.0)
bpy.context.view_layer.update()
bb = [hi.matrix_world @ mathutils.Vector(c) for c in hi.bound_box]
mn = mathutils.Vector([min(v[i] for v in bb) for i in range(3)]); mx = mathutils.Vector([max(v[i] for v in bb) for i in range(3)])
print('HIGH bbox', [round(x, 3) for x in (mx - mn)])
# low: the bounding box, origin at the footprint centre on the ground
me = bpy.data.meshes.new('container_20'); bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts: v.co = mathutils.Vector((v.co.x * (mx.x - mn.x), v.co.y * (mx.y - mn.y), (v.co.z + 0.5) * (mx.z - mn.z)))
bm.to_mesh(me); bm.free()
lo = bpy.data.objects.new('container_20', me); sc.collection.objects.link(lo)
lo.location = ((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)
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
# high material: make sure the three source maps feed the BSDF; add emission routes for the albedo / ORM bakes
mat = hi.data.materials[0]; nt = mat.node_tree; N = nt.nodes
img = {n.image.filepath.split('/')[-1]: n for n in N if n.type == 'TEX_IMAGE' and n.image}
alb = next(n for k, n in img.items() if 'Albedo' in k); nrm = next(n for k, n in img.items() if k.endswith('Normal.png')); ms = next(n for k, n in img.items() if 'Metallic' in k)
for n in (nrm, ms): n.image.colorspace_settings.name = 'Non-Color'
bsdf = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in N if n.type == 'OUTPUT_MATERIAL')
nm = N.new('ShaderNodeNormalMap'); nt.links.new(nrm.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
emis = N.new('ShaderNodeEmission')
inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; nt.links.new(ms.outputs['Alpha'], inv.inputs[1])
sep = N.new('ShaderNodeSeparateColor'); nt.links.new(ms.outputs['Color'], sep.inputs['Color'])
orm = N.new('ShaderNodeCombineColor'); orm.inputs[0].default_value = 1.0; nt.links.new(inv.outputs[0], orm.inputs[1]); nt.links.new(sep.outputs[0], orm.inputs[2])
# low material: the bake targets
lm = bpy.data.materials.new('container'); lm.use_nodes = True; lo.data.materials.append(lm)
def target(name, px, noncolor):
    im = bpy.data.images.new(name, px, px, alpha=False, float_buffer=False)
    if noncolor: im.colorspace_settings.name = 'Non-Color'
    for n in list(lm.node_tree.nodes):
        if n.type == 'TEX_IMAGE': lm.node_tree.nodes.remove(n)
    t = lm.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; lm.node_tree.nodes.active = t
    return im
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
bk = sc.render.bake; bk.use_selected_to_active = True; bk.use_cage = False; bk.cage_extrusion = 0.09; bk.max_ray_distance = 0.25; bk.margin = 8
for o in sc.objects: o.select_set(True)
bpy.context.view_layer.objects.active = lo
def save(im, fn):
    im.filepath_raw = os.path.join(TMP, fn); im.file_format = 'PNG'; im.save()
# albedo and ORM through emission
def emit_from(sock):
    for l in list(out.inputs['Surface'].links): nt.links.remove(l)
    for l in list(emis.inputs['Color'].links): nt.links.remove(l)
    nt.links.new(sock, emis.inputs['Color']); nt.links.new(emis.outputs[0], out.inputs['Surface'])
emit_from(alb.outputs['Color']); im = target('alb', PX, False); bpy.ops.object.bake(type='EMIT'); save(im, 'alb.png')
emit_from(orm.outputs['Color']); im = target('orm', PX // 2, True); bpy.ops.object.bake(type='EMIT'); save(im, 'orm.png')
for l in list(out.inputs['Surface'].links): nt.links.remove(l)
nt.links.new(bsdf.outputs[0], out.inputs['Surface'])
im = target('nrm', PX, True); bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT'); save(im, 'nrm.png')
sc.cycles.samples = 64; im = target('ao', PX // 2, True); bpy.ops.object.bake(type='AO'); save(im, 'ao.png')
# post: greyscale paint (keeps the wear, dents and streaks; instance colors give the livery), AO folded into it
import numpy as np
def px(im): a = np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4); return a
A = px(bpy.data.images['alb']); O = px(bpy.data.images['orm']); AO = px(bpy.data.images['ao'])
def up(a, n): return np.repeat(np.repeat(a, n, 0), n, 1)
ao = up(AO[..., 0], A.shape[0] // AO.shape[0])
g = A[..., 0] * 0.2126 + A[..., 1] * 0.7152 + A[..., 2] * 0.0722
med = float(np.median(g)); g = np.clip(0.74 + (g - med) * 1.6, 0.05, 1.0) * (0.45 + 0.55 * ao)
A[..., 0] = A[..., 1] = A[..., 2] = g
bpy.data.images['alb'].pixels[:] = A.ravel()
O[..., 0] = AO[..., 0]; bpy.data.images['orm'].pixels[:] = O.ravel()
print('ALB median', med, 'ORM mean rough', float(O[..., 1].mean()), 'metal', float(O[..., 2].mean()))
lt = lm.node_tree; L = lt.nodes; B = next(n for n in L if n.type == 'BSDF_PRINCIPLED')
for n in list(L):
    if n.type == 'TEX_IMAGE': L.remove(n)
ta = L.new('ShaderNodeTexImage'); ta.image = bpy.data.images['alb']; lt.links.new(ta.outputs['Color'], B.inputs['Base Color'])
tn = L.new('ShaderNodeTexImage'); tn.image = bpy.data.images['nrm']; nn = L.new('ShaderNodeNormalMap'); lt.links.new(tn.outputs['Color'], nn.inputs['Color']); lt.links.new(nn.outputs['Normal'], B.inputs['Normal'])
to = L.new('ShaderNodeTexImage'); to.image = bpy.data.images['orm']; so = L.new('ShaderNodeSeparateColor'); lt.links.new(to.outputs['Color'], so.inputs['Color'])
lt.links.new(so.outputs[1], B.inputs['Roughness']); lt.links.new(so.outputs[2], B.inputs['Metallic'])
bpy.data.objects.remove(hi, do_unlink=True)
for o in sc.objects: o.select_set(o == lo)
lo.location = (0, 0, 0)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB', export_tangents=False, export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=86)
print('RESULT', OUT)
