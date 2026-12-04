# [f1] source prep for the 2011 Formula 1 car: rb7.glb -> rb7_uv0.blend for prep.py (tools/cars/cfg/f1.json)
#   blender -b --disable-autoexec --factory-startup -P f1_src.py -- <rb7.glb> <out.blend>
# Every mesh in the archive's GLB carries four or five UV sets and the textures use the first; prep.py joins the parts
# (Blender merges UV sets by name and the importer's names collide across meshes), so the body came out sampling the
# livery atlas through the wrong set. Keep only TEXCOORD_0 on every mesh. The team-named steering-wheel material is
# renamed (it only names a texture; nothing visible).
import bpy, sys
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
n = 0
for me in {o.data for o in bpy.context.scene.objects if o.type == 'MESH'}:
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[len(me.uv_layers) - 1]); n += 1
for m in bpy.data.materials:
    if 'redbull' in m.name.lower(): m.name = 'steeringwheel'
for im in bpy.data.images: im.pack() if not im.packed_file else None
print('[f1_src] removed uv sets', n)
bpy.ops.wm.save_as_mainfile(filepath=a[1], compress=True)
