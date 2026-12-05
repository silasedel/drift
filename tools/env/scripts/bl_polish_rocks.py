# [polishN] A lighter copy of the scanned cliff stack for the wall dressing of the older maps (polish_rocks.js places 60-160
# of them per map and the prop path has no LOD): koora_outcrop (namaqualand_cliff_02, Poly Haven CC0, 7k tris) decimated to
# ~2.4k triangles; the 1k colour / normal maps keep the jointing, which is what reads at the distances they are seen from.
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_polish_rocks.py -- public/drift/props
import bpy, sys
OUT = sys.argv[sys.argv.index('--') + 1:][0]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=f'{OUT}/koora_outcrop.glb')
obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in obs:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, 2400 / max(1, n)); m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='dec')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=f'{OUT}/pn_outcrop.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=86)
t = sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons)
print('RESULT pn_outcrop tris', t)
