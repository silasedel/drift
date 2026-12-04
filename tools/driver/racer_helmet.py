# [f1] public/drift/driver/racer_helmet.glb: the full-face helmet of the user's downloaded racer (race-driver.zip, motoman.fbx:
# Wolf3D_Headwear, the helmet racer_build.py leaves out), worn only in the open-cockpit formula car (driverfit.js fit.helmet).
# Rest pose, in the same frame as racer.glb (glTF, the figure facing +Z): driver.js carries it with the posed Head bone.
# Its own livery (red and white stripes) and texture, exactly as downloaded; the visor black and glossy (clearcoat in driver.js).
#   blender -b --factory-startup -P tools/driver/racer_helmet.py -- source-models/incoming/race-driver/src/motoman.fbx public/drift/driver/racer_helmet.glb
import bpy, sys
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=a[0])
hw = bpy.data.objects['Wolf3D_Headwear']
for o in list(bpy.data.objects):
    if o is not hw: bpy.data.objects.remove(o, do_unlink=True)
mw = hw.matrix_world.copy(); hw.parent = None; hw.modifiers.clear(); hw.data.transform(mw); hw.matrix_world.identity()
for vg in list(hw.vertex_groups): hw.vertex_groups.remove(vg)
bpy.ops.export_scene.gltf(filepath=a[1], export_format='GLB', export_yup=True, export_apply=True, export_materials='EXPORT', export_image_format='JPEG',
                          export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)
