# [polishN] Recentre a prop GLB on its trunk: x / z at the centre of the bark material's lowest metre (the trunk foot, not the
# crown's bounds: a library tree from a row is lopsided), y = 0 at the lowest bark vertex. Images keep their format.
#   blender -b --factory-startup --disable-autoexec -P bl_recenter.py -- in.glb out.glb
import bpy, sys, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
pts = []
for o in obs:
    for p in o.data.polygons:
        mat = o.data.materials[p.material_index] if o.data.materials else None
        if mat and 'bark' in mat.name.lower(): pts += [o.matrix_world @ o.data.vertices[i].co for i in p.vertices]
if not pts: pts = [o.matrix_world @ v.co for o in obs for v in o.data.vertices]
z0 = min(p.z for p in pts); foot = [p for p in pts if p.z < z0 + 1.0]
c = mathutils.Vector((sum(p.x for p in foot) / len(foot), sum(p.y for p in foot) / len(foot), z0))
for o in obs:   # bake: world transform and shift into the mesh data, no parents, identity transforms (the prop loader takes raw meshes)
    M = mathutils.Matrix.Translation(-c) @ o.matrix_world; o.data.transform(M); o.parent = None; o.matrix_world = mathutils.Matrix.Identity(4)
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH': bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=a[1], export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='AUTO')
print('RESULT', a[1], 'shift', [round(v, 2) for v in c])
