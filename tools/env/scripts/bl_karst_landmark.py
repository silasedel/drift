# [karstv3] headless Blender: import a model (FBX / OBJ), decimate to a triangle budget, shrink textures to 1024, export a GLB.
#   blender -b --python tools/env/scripts/bl_karst_landmark.py -- <src.fbx|obj> <out.glb> <triangles>
#   karst_pagoda: Sketchfab "Chinese Buddhist Pagoda" (Pagoda.fbx), 30000; karst_pavilion: Sketchfab "Chinese pavilion" (chinese.obj), 16000
import bpy, sys
argv = sys.argv[sys.argv.index('--') + 1:]
src, out, target = argv[0], argv[1], int(argv[2])
bpy.ops.wm.read_factory_settings(use_empty=True)
if src.lower().endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
else: bpy.ops.wm.obj_import(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print('meshes', len(meshes), 'tris', tris)
r = min(1.0, target / max(1, tris))
for o in meshes:
    if r < 0.999:
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = r
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='dec')
for img in bpy.data.images:
    if img.size[0] > 1024: img.scale(1024, max(1, int(1024 * img.size[1] / img.size[0])))
xs = [(o.matrix_world @ v.co) for o in meshes for v in o.data.vertices]
print('bbox', [min(p[i] for p in xs) for i in range(3)], [max(p[i] for p in xs) for i in range(3)])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_apply=True)
print('out tris', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes))
