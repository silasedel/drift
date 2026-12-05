# [vine2] Blender (headless): an FBX tree to GLB, geometry only (materials kept by name, no images: the game builds its own
# materials on the textures), scaled so its height is `height` m with its base at y=0, plus a decimated LOD.
#   blender -b --factory-startup --disable-autoexec -P tools/vine/fbx2glb.py -- in.fbx out.glb height lodRatio
import bpy, sys
argv = sys.argv[sys.argv.index('--') + 1:]
src, out, height, ratio = argv[0], argv[1], float(argv[2]), float(argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects: o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(objs) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
import mathutils
bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
zmin = min(v.z for v in bb); zmax = max(v.z for v in bb); cx = sum(v.x for v in bb) / 8; cy = sum(v.y for v in bb) / 8
s = height / (zmax - zmin)
o.location = (-cx * s, -cy * s, -zmin * s); o.scale = (s, s, s)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for m in o.data.materials: print('MAT', m.name if m else None)
tris = sum(len(p.vertices) - 2 for p in o.data.polygons); print('TRIS', tris, 'H', height, 'scale', s)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_materials='PLACEHOLDER', export_image_format='NONE', export_yup=True, export_apply=True)
if ratio < 1:
    d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = ratio; d.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    print('LODTRIS', sum(len(p.vertices) - 2 for p in o.data.polygons))
    bpy.ops.export_scene.gltf(filepath=out.replace('.glb', '_lod1.glb'), export_format='GLB', export_materials='PLACEHOLDER', export_image_format='NONE', export_yup=True, export_apply=True)
