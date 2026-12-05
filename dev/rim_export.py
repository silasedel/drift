import bpy, sys, mathutils
# [career] Southline "Rim 1 - Chrome Five-Spoke Rim" -> one centered, untextured GLB (subdivision at level N, the boolean
# that cuts the spoke windows applied per object before the parts are joined). Axle along glTF Y.
args = sys.argv[sys.argv.index('--') + 1:]
out, lv = args[0], int(args[1]) if len(args) > 1 else 1
objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and max(o.dimensions) < 5]
for o in objs:
    for m in o.modifiers:
        if m.type == 'SUBSURF':
            m.levels = lv; m.render_levels = lv
    print('MODS', o.name, [(m.type, getattr(m, 'object', None) and m.object.name) for m in o.modifiers])
dg = bpy.context.evaluated_depsgraph_get()
new = []
for o in objs:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    n = bpy.data.objects.new(o.name + '_baked', me); n.matrix_world = o.matrix_world.copy()
    bpy.context.scene.collection.objects.link(n); new.append(n)
bpy.ops.object.select_all(action='DESELECT')
for n in new:
    n.select_set(True)
bpy.context.view_layer.objects.active = new[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
mn = mathutils.Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); mx = mathutils.Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
o.location -= (mn + mx) / 2
o.data.materials.clear()
print('TRIS', sum(len(p.vertices) - 2 for p in o.data.polygons), 'DIMS', tuple(round(v, 4) for v in (mx - mn)))
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format='GLB', export_materials='NONE', export_yup=True, export_apply=False, export_normals=True)
print('EXPORTED', out)
