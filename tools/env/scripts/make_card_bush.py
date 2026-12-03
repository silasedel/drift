# [assets] Crossed-card shrub from a render_card.py atlas (n cells side by side): `cards` vertical quads round the centre axis,
# each showing one cell, normals bent outward (rounded lighting), bottom 8 cm below ground. -> GLB with one alpha-test material.
#   blender -b -t 2 --factory-startup --disable-autoexec -P make_card_bush.py -- <atlas.png> <out.glb> <cells> <size m> [cards]
import bpy, bmesh, sys, math, os, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
atlas, out, nc, S = a[0], a[1], int(a[2]), float(a[3]); ncard = int(a[4]) if len(a) > 4 else 3
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('bush'); bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap')
for k in range(ncard):
    ang = k * math.pi / ncard + 0.2; cx, cy = math.cos(ang), math.sin(ang); cell = k % nc
    off = mathutils.Vector((-cy, cx, 0)) * 0.06 * (k - (ncard - 1) / 2)
    vs = [bm.verts.new(mathutils.Vector((cx * x * S / 2, cy * x * S / 2, z * S - 0.08)) + off) for x, z in ((-1, 0), (1, 0), (1, 1), (-1, 1))]
    f = bm.faces.new(vs)
    for l, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = ((cell + u) / nc, v)
bm.to_mesh(me); bm.free()
# normals bent outward from the bush centre (a rounded crown, not flat cards)
me.shade_smooth() if hasattr(me, 'shade_smooth') else None
ob = bpy.data.objects.new('bush', me); bpy.context.scene.collection.objects.link(ob)
cn = [mathutils.Vector((v.co.x, v.co.y, v.co.z - S * 0.25)).normalized() * 0.6 + mathutils.Vector((0, 0, 0.4)) for v in me.vertices]
me.normals_split_custom_set_from_vertices([n.normalized() for n in cn])
m = bpy.data.materials.new('flower foliage'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(atlas)
nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
b.inputs['Roughness'].default_value = 0.8; m.use_backface_culling = False
me.materials.append(m)
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP', export_image_quality=88, export_normals=True)
print('RESULT', {'name': os.path.basename(out)[:-4], 'size': [round(S, 3), round(S - 0.08, 3), round(S, 3)], 'tris': ncard * 2, 'bytes': os.path.getsize(out), 'alpha': True})
