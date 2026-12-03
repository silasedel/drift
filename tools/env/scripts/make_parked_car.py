# Parked car prop from a Southline web car (body LOD2 + its low wheel at the four wheel positions from <car>.json).
# blender -b --factory-startup --disable-autoexec -P make_parked_car.py -- <car.glb> <car.json> <out.glb>
import bpy, sys, json, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
src, meta, out = a[0], json.load(open(a[1])), a[2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
objs = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
body = objs.get('body2') or objs.get('body1') or objs['body0']; wheel = objs.get('wheel1') or objs['wheel0']
keep = [body]
for w in meta['wheels']:
    x, y, z = w['pos']                                                    # three.js: x right?, y up, z forward
    c = wheel.copy(); c.data = wheel.data.copy(); bpy.context.scene.collection.objects.link(c)
    c.matrix_world = mathutils.Matrix.Translation((x, -z, y)) @ (mathutils.Matrix.Rotation(math.pi, 4, 'Z') if x < 0 else mathutils.Matrix.Identity(4)) @ wheel.matrix_world.to_3x3().to_4x4()
    keep.append(c)
for o in list(bpy.context.scene.objects):
    if o not in keep: bpy.data.objects.remove(o, do_unlink=True)
for o in keep: o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
co = [ob.matrix_world @ v.co for v in ob.data.vertices]; mn = [min(v[i] for v in co) for i in range(3)]; mx = [max(v[i] for v in co) for i in range(3)]
ob.data.transform(mathutils.Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2])))
print('RESULT', json.dumps({'size': [round(mx[0] - mn[0], 2), round(mx[2] - mn[2], 2), round(mx[1] - mn[1], 2)], 'tris': sum(len(p.vertices) - 2 for p in ob.data.polygons)}))
bpy.ops.export_scene.gltf(filepath=out, use_selection=False, export_format='GLB', export_tangents=False, export_draco_mesh_compression_enable=False)
