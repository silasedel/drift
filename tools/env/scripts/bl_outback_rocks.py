# [outback] Mount Koora rocks and logs from Poly Haven scans (CC0): decimated, textures down to game size, one GLB each.
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_outback_rocks.py -- <download dir>/models <out dir>
#   koora_boulder   <- namaqualand_boulder_04 (a rounded weathered block)        ~2.4k tris, 1k maps
#   koora_slab      <- namaqualand_boulder_02 (a long low slab)                  ~1.6k tris, 1k maps
#   koora_outcrop   <- namaqualand_cliff_02 (a 20 m stack of jointed blocks)     ~7k tris, 1k maps
#   koora_log       <- dead_tree_trunk_02 (a fallen, bleached gum limb)         ~1.5k tris, 1k maps
import bpy, sys
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
JOBS = [('koora_boulder', 'namaqualand_boulder_04', 2400, 1024), ('koora_slab', 'namaqualand_boulder_02', 1600, 1024),
        ('koora_outcrop', 'namaqualand_cliff_02', 7000, 1024), ('koora_log', 'dead_tree_trunk_02', 1500, 1024)]
for name, src, tris, px in JOBS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{src}/{src}.gltf')
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in obs:
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, tris / max(1, n)); m.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='dec')
    for im in bpy.data.images:
        if im.size[0] > px: im.scale(px, px)
    # origin: footprint centre on the lowest point
    import mathutils
    pts = [o.matrix_world @ v.co for o in obs for v in o.data.vertices]
    mn = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))); mx = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = mathutils.Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    for o in obs: o.location -= c
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=86)
    t = sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons)
    print('ROCK', name, 'tris', t, 'size', [round(mx.x - mn.x, 2), round(mx.z - mn.z, 2), round(mx.y - mn.y, 2)])
