# [koora2] Understorey shrubs and dead trees for Mount Koora from the user's gravel-rally tree pack (gravel_rally_tree_pack.glb, 27
# trees x 3 seasons): the summer Broom (narrow leaves: reads as a wattle / native broom), Scrub and Thicket as the shrub layer under
# and between the gums, the bare Oak and Locust as dead trees on the open ground (their furrowed bark is greyed in the game). Each
# is exported alone at the origin (foot at y 0), leaf cards kept as they are (no decimation: it tears cards), textures halved to 512.
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_koora_pack.py -- <pack.glb> <out dir>
import bpy, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
PICK = {'Broom (summer)': 'koora_broom', 'Scrub (summer)': 'koora_scrub', 'Thicket (summer)': 'koora_thicket', 'Bare oak (summer)': 'koora_deadoak', 'Bare locust (summer)': 'koora_deadlocust'}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
for img in bpy.data.images:
    if img.size[0] > 512: img.scale(512, 512)
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH' or o.name not in PICK: continue
    name = PICK[o.name]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    o.parent = None; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bb = [Vector(c) for c in o.bound_box]; mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    o.location = (-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z); bpy.ops.object.transform_apply(location=True)
    for m in o.data.materials:
        if m and not m.name.startswith('leaves') and not m.name.startswith('bark'): m.name = 'bark ' + m.name
    bpy.ops.export_scene.gltf(filepath=OUT + '/' + name + '.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_vertex_color='ACTIVE')   # the pack colours its leaves (per season) by vertex colour
    print('PACKOUT', name, len(o.data.polygons), [round(v, 2) for v in (mx - mn)])
