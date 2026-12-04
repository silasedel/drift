# public/drift/driver/racer.glb: the user's downloaded racer (source-models/_zips/race-driver.zip, source/motoman.zip: a Ready
# Player Me figure) exactly as it came: rig, head, eyes, teeth, racing jacket, trousers, boots and arms with their own
# textures and markings. Only the helmet is left out here (the formula car's driver wears it: racer_helmet.py).
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/driver/racer_build.py -- \
#     source-models/incoming/race-driver/src/motoman.fbx public/drift/driver/racer.glb
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=a[0])
o = bpy.data.objects.get('Wolf3D_Headwear')
if o: bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=a[1], use_selection=True, export_format='GLB', export_animations=False, export_morph=False,
    export_yup=True, export_image_format='JPEG', export_jpeg_quality=90, export_skins=True, export_influence_nb=4,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14,
    export_draco_normal_quantization=10, export_draco_texcoord_quantization=12, export_draco_generic_quantization=12)
print('WROTE', a[1], os.path.getsize(a[1]))
