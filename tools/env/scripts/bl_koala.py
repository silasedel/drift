# [gum] Koala prop for Mount Koora: the user's "curious-koala" download (source/model.glb, a 1.0M-triangle triangle-soup model with 2048
# textures and fragmented UVs) rebuilt as a game prop: welded, decimated to ~6k triangles, new UVs, its colour and normals baked from the
# full model (Cycles, selected-to-active) into 1024 JPEGs; 0.72 m tall (an adult koala), origin under its feet, facing +Z. The pose is
# upright with the arms forward: it reads as a koala holding onto a trunk or sitting up in a fork.
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_koala.py -- <model.glb> <out.glb> [tris] [texsize]
import bpy, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]; TARGET = int(argv[2]) if len(argv) > 2 else 6000; TS = int(argv[3]) if len(argv) > 3 else 1024
HT = float(argv[4]) if len(argv) > 4 else 0.72; FACE = len(argv) > 5 and argv[5] == 'face'; MATN = argv[6] if len(argv) > 6 else 'koala_fur'   # [koora2] also the kangaroo: height, turn the head to +Z, material name
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]
if len(obs) > 1: bpy.ops.object.join()
hi = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
# scale to 0.72 m tall, feet at the origin, centred on x / y
bb = [Vector(c) for c in hi.bound_box]
mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
k = HT / (mx.z - mn.z)
hi.location = (-(mn.x + mx.x) / 2 * k, -(mn.y + mx.y) / 2 * k, -mn.z * k); hi.scale = (k, k, k)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if FACE:   # the head (the top tenth of the model, the ears) leads: turn it to -Y (glTF +Z)
    import math
    vs = [v.co for v in hi.data.vertices]; top = max(v.z for v in vs); hv = [v for v in vs if v.z > top - 0.1 * HT]
    hx = sum(v.x for v in hv) / len(hv); hy = sum(v.y for v in hv) / len(hv); a = math.atan2(hx, -hy)
    hi.rotation_euler = (0, 0, a); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False); print('FACE turn', round(math.degrees(a), 1))
n0 = len(hi.data.polygons)
# the low copy: weld the triangle soup, decimate, fresh UVs
lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'koala'; bpy.context.collection.objects.link(lo)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.00001); bpy.ops.object.mode_set(mode='OBJECT')
m = lo.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, TARGET / max(1, len(lo.data.polygons))); m.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier='dec')
for p in lo.data.polygons: p.use_smooth = True
while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
lo.data.uv_layers.new(name='UVMap')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
# bake targets and the low material
mat = bpy.data.materials.new(MATN); mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.9
imgC = bpy.data.images.new('koala_col', TS, TS); imgN = bpy.data.images.new('koala_nrm', TS, TS); imgN.colorspace_settings.name = 'Non-Color'
tc = nt.nodes.new('ShaderNodeTexImage'); tc.image = imgC; nt.links.new(tc.outputs['Color'], b.inputs['Base Color'])
tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = imgN; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
lo.data.materials.clear(); lo.data.materials.append(mat)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 4; sc.cycles.device = 'CPU'
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = 0.012; sc.render.bake.max_ray_distance = 0.03; sc.render.bake.margin = 6
bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
for img, kind in ((imgC, 'DIFFUSE'), (imgN, 'NORMAL')):
    nt.nodes.active = tc if img is imgC else tn
    if kind == 'DIFFUSE': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
    else: bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
bpy.data.objects.remove(hi)
bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_image_quality=86)
print('KOALA tris', n0, '->', sum(len(p.vertices) - 2 for p in lo.data.polygons), 'scale', round(k, 4))
