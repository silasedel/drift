# [karst] Blender (headless) prep of the user's Southline plant models for Karst Peaks' cliff plants:
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_karst_plants.py -- <in.glb> <out.glb> <max texture px> <decimate ratio>
# imports a GLB, scales every image down to <max> px, decimates the meshes (ratio 1 = keep), drops cameras / lights, and
# exports one GLB (images kept as PNG where they carry alpha, JPEG otherwise).
import bpy, sys
argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, mx, ratio = argv[0], argv[1], int(argv[2]), float(argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for o in list(bpy.data.objects):
    if o.type in ('CAMERA', 'LIGHT'): bpy.data.objects.remove(o, do_unlink=True)
for img in bpy.data.images:
    if img.size[0] > mx or img.size[1] > mx:
        k = mx / max(img.size[0], img.size[1]); img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))
if ratio < 1:
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
        bpy.ops.object.modifier_apply(modifier=m.name)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='AUTO', export_cameras=False, export_lights=False)
print('KARST_PLANT', dst, 'tris', tris)
