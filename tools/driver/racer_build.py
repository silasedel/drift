# public/drift/driver/racer.glb: the user's downloaded racer (source-models/_zips/race-driver.zip, source/motoman.zip: a Ready
# Player Me figure: rig, racing jacket, trousers, boots, arms) with a realistic MakeHuman head (CC0: the Southline library's
# public/assets/humans/h109_nightlife_m.glb: skin, hair, eyes, brows, the neck's tube) in place of its stylized head, eyes,
# teeth and helmet, scaled 0.98 onto the racer's Head bone and weighted to Head / Neck inside the jacket's collar.
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/driver/racer_build.py -- \
#     source-models/incoming/race-driver/src/motoman.fbx <Southline>/public/assets/humans/h109_nightlife_m.glb public/drift/driver/racer.glb
import bpy, bmesh, sys
from mathutils import Vector
a = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=a[0])
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; arm.name = 'Racer'
for n in ['Wolf3D_Headwear', 'Wolf3D_Head', 'Wolf3D_Teeth', 'EyeLeft', 'EyeRight']:
    o = bpy.data.objects.get(n); bpy.data.objects.remove(o, do_unlink=True)
rHead = arm.matrix_world @ arm.data.bones['Head'].head_local
rNeck = arm.matrix_world @ arm.data.bones['Neck'].head_local
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=a[1])
new = [o for o in bpy.data.objects if o not in before]
marm = [o for o in new if o.type == 'ARMATURE'][0]
mHead = marm.matrix_world @ marm.data.bones['mixamorig:Head'].head_local
mNeck = (marm.matrix_world @ marm.data.bones['mixamorig:Neck'].head_local + mHead) * 0.5
lod0 = [o for o in new if o.name == 'human_LOD0'][0]
for o in new:
    if o is not lod0 and o is not marm: bpy.data.objects.remove(o, do_unlink=True)
# bake the object transform into the mesh, drop the skin binding
mw = lod0.matrix_world.copy(); lod0.parent = None; lod0.modifiers.clear(); lod0.data.transform(mw); lod0.matrix_world.identity()
bpy.data.objects.remove(marm, do_unlink=True)
S = float(a[3]) if len(a) > 3 else 0.98
me = lod0.data; bm = bmesh.new(); bm.from_mesh(me)
uvl = bm.loops.layers.uv['UVMap']
SUIT = (3100/4096, 3845/4096, 1 - 4093/4096, 1 - 3332/4096)   # u0 u1 v0 v1 in Blender UV (v up)
skin_i = [i for i, m in enumerate(me.materials) if m.name.startswith('skinS')][0]
zcut_skin, zcut_atl = mHead.z - 0.13, mHead.z - 0.03
kill = []
for f in bm.faces:
    keep = True
    for l in f.loops:
        z = l.vert.co.z
        if f.material_index == skin_i:   # the head, and below it only the neck's tube (the shoulders stay the jacket's)
            r = ((l.vert.co.x - mNeck.x) ** 2 + (l.vert.co.y - mNeck.y) ** 2) ** 0.5
            if z < zcut_skin or (z < mHead.z - 0.03 and r > 0.068): keep = False
        else:
            u, v = l[uvl].uv
            if z < zcut_atl or (SUIT[0] <= u <= SUIT[1] and SUIT[2] <= v <= SUIT[3]): keep = False
    if not keep: kill.append(f)
bmesh.ops.delete(bm, geom=kill, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
for v in bm.verts: v.co = (v.co - mHead) * S + rHead
bm.to_mesh(me); bm.free()
lod0.vertex_groups.clear()
gH = lod0.vertex_groups.new(name='Head'); gN = lod0.vertex_groups.new(name='Neck')
for v in me.vertices:
    t = max(0.0, min(1.0, (v.co.z - (rHead.z - 0.07)) / 0.06))
    if t > 0: gH.add([v.index], t, 'REPLACE')
    if t < 1: gN.add([v.index], 1 - t, 'REPLACE')
lod0.name = 'Driver_Head'; lod0.parent = arm
mod = lod0.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
print('HEAD verts', len(me.vertices), 'rHead', tuple(rHead), 'mHead', tuple(mHead))
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=a[2], use_selection=True, export_format='GLB', export_animations=False, export_morph=False,
    export_yup=True, export_image_format='NONE', export_skins=True, export_influence_nb=4, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14,
    export_draco_normal_quantization=10, export_draco_texcoord_quantization=12, export_draco_color_quantization=10, export_draco_generic_quantization=12)
import os; print('WROTE', a[2], os.path.getsize(a[2]))
