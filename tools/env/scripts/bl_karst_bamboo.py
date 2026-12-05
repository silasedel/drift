# [karstv4] headless: export bamboo clumps from the user's "free bamboo set" (Sketchfab) .blend as one GLB each, textures 1024
import bpy, sys
argv = sys.argv[sys.argv.index('--') + 1:]
out, names = argv[0], argv[1:]
for img in bpy.data.images:
    if img.size[0] > 1024: img.scale(1024, max(1, int(1024 * img.size[1] / img.size[0])))
    print('IMG', img.name, img.size[0], img.size[1], 'packed' if img.packed_file else img.filepath)
for n in names:
    o = bpy.data.objects.get(n)
    if not o: print('MISSING', n); continue
    bpy.ops.object.select_all(action='DESELECT'); o.hide_set(False); o.select_set(True); bpy.context.view_layer.objects.active = o
    p = out + '/karst_bamboo_' + n.split('.')[-1] + '.glb'
    bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_image_format='AUTO', export_apply=True)
    print('OUT', p, sum(len(q.vertices) - 2 for q in o.data.polygons))
