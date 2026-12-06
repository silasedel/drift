# [vine3] Trees for Vineyard Hills from the user's gravel-rally tree pack (gravel_rally_tree_pack.glb, 27 trees x 3 seasons):
# the summer Cypress (an Italian cypress column), Fruit tree (the olive: its leaves are re-mapped to the pack's narrow
# leaves and tinted silver in the game), Oak and Walnut (the woods). Each exported alone at the origin (foot at y 0), cards
# kept as they are (no decimation: it tears cards), textures at their own size up to 2048.
#   blender -b --factory-startup --disable-autoexec -P tools/vine/bl_vine_pack.py -- <pack.glb> <out dir>
import bpy, sys
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
PICK = {'Cypress (summer)': 'vine_cypress', 'Hedge cypress (summer)': 'vine_cypress_hedge', 'Fruit tree (summer)': 'vine_olivetree', 'Willow (summer)': 'vine_willow',
        'Oak (summer)': 'vine_oak', 'Walnut (summer)': 'vine_walnut', 'Poplar (summer)': 'vine_poplar'}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
for img in bpy.data.images:
    print('IMG', img.name, img.size[0], img.size[1])
    if img.size[0] > 2048: img.scale(2048, int(2048 * img.size[1] / img.size[0]))
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH' or o.name not in PICK: continue
    name = PICK[o.name]
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    o.parent = None; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bb = [Vector(c) for c in o.bound_box]; mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    o.location = (-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z); bpy.ops.object.transform_apply(location=True)
    bpy.ops.export_scene.gltf(filepath=OUT + '/' + name + '.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_vertex_color='ACTIVE')
    print('PACKOUT', name, len(o.data.polygons), [round(v, 2) for v in (mx - mn)], [m.name for m in o.data.materials if m])
