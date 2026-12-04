# [f1] public/drift/driver/racer_helmet.glb: the full-face helmet of the user's downloaded racer (race-driver.zip, motoman.fbx:
# Wolf3D_Headwear, the helmet racer_build.py leaves out), worn only in the open-cockpit formula car (driverfit.js fit.helmet).
# Rest pose, in the same frame as racer.glb (glTF, the figure facing +Z): driver.js carries it with the posed Head bone.
# Its livery (red and white stripes) is recolored to a plain charcoal and white with the texture's own shading; no logos;
# the visor stays black and glossy (clearcoat in driver.js).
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
m = hw.data.materials[0]; nt = m.node_tree
b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
base = next(n for n in nt.nodes if n.type == 'TEX_IMAGE' and b.inputs['Base Color'].links and n == b.inputs['Base Color'].links[0].from_node) if b.inputs['Base Color'].links else None
im = base.image if base else next(i for i in bpy.data.images if i.name.startswith('headwear-helmet-03-D'))
w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(-1, 4)
r, g, bl = px[:, 0], px[:, 1], px[:, 2]
red = (r > g + 0.18) & (r > bl + 0.18)
lum = (0.6 * r + 0.3 * g + 0.1 * bl)[red]
px[red, 0] = 0.16 * lum / max(float(np.median(lum)), 1e-3) * 0.5 + 0.02   # charcoal with the original shading
px[red, 1] = px[red, 0] * 1.04; px[red, 2] = px[red, 0] * 1.12
im.pixels.foreach_set(px.reshape(-1)); im.update(); im.pack()
print('[helmet] recolored texels', int(red.sum()), 'of', w * h)
bpy.ops.export_scene.gltf(filepath=a[1], export_format='GLB', export_yup=True, export_apply=True, export_materials='EXPORT', export_image_format='JPEG',
                          export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)
