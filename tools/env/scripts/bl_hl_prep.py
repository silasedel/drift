# [bgv2] Highland Pass model prep (the user's downloads): import, report, optionally decimate and export a GLB.
#   blender -b --factory-startup --disable-autoexec -P bl_hl_prep.py -- <src .fbx/.glb> <out.glb|-> '<json opts>'
# opts: tris (target triangle count for the joined mesh), udim2 (true: the source UVs span two UDIM tiles side by side in u;
# squeeze them into one 0..1 atlas, image given by `tex`), tex (path of the texture to put on the single material),
# scale (uniform), up ('z' when the source is Z-up after import), ground (true: origin at the base, footprint centre)
import bpy, sys, json, os, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
src, out, O = a[0], a[1], json.loads(a[2]) if len(a) > 2 else {}
bpy.ops.wm.read_factory_settings(use_empty=True)
e = src.lower()
if e.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
elif e.endswith('.obj'): bpy.ops.wm.obj_import(filepath=src)
else: bpy.ops.import_scene.gltf(filepath=src)
import re
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH' and O.get('drop') and re.search(O['drop'], o.name)]: bpy.data.objects.remove(o, do_unlink=True)
ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
for o in ms: print('OBJ', o.name, tris(o), 'mats', [m.name for m in o.data.materials], 'uv', [u.name for u in o.data.uv_layers])
arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']; print('ARMATURES', len(arm), 'ACTIONS', [x.name for x in bpy.data.actions])
for im in bpy.data.images: print('IMG', im.name, im.size[:], im.filepath)
# world bounds
bb = [mathutils.Vector((1e9,) * 3), mathutils.Vector((-1e9,) * 3)]
for o in ms:
    for c in o.bound_box:
        w = o.matrix_world @ mathutils.Vector(c)
        for k in range(3): bb[0][k] = min(bb[0][k], w[k]); bb[1][k] = max(bb[1][k], w[k])
print('BOUNDS', [round(x, 2) for x in bb[0]], [round(x, 2) for x in bb[1]])
# uv range
for o in ms:
    if o.data.uv_layers:
        us = [d.uv for d in o.data.uv_layers[0].data]
        if us: print('UVRANGE', o.name, round(min(u.x for u in us), 3), round(max(u.x for u in us), 3), round(min(u.y for u in us), 3), round(max(u.y for u in us), 3))
if O.get('hist'):
    import collections
    for o in ms:
        h = collections.Counter(round((o.matrix_world @ v.co).z * 4) / 4 for v in o.data.vertices)
        print('ZHIST', sorted(h.items())[:60])
if out == '-': sys.exit(0)
# join
bpy.ops.object.select_all(action='DESELECT')
for o in ms: o.select_set(True)
bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
for x in [x for x in bpy.context.scene.objects if x.type != 'MESH']: bpy.data.objects.remove(x, do_unlink=True)
o.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if O.get('udim2'):
    for d in o.data.uv_layers[0].data: d.uv.x = d.uv.x * 0.5
if O.get('tex'):
    mat = bpy.data.materials.new('mat'); mat.use_nodes = True; nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
    im = bpy.data.images.load(O['tex']); tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = im; nt.links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = O.get('rough', 0.9)
    o.data.materials.clear(); o.data.materials.append(mat)
if O.get('cutz') is not None:   # drop faces lying wholly under this height (photogrammetry water / ground skirt round a model)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    kill = [f for f in bm.faces if max(v.co.z for v in f.verts) < O['cutz']]
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free(); print('CUT', len(kill))
if O.get('keepr'):   # keep faces within this radius (x, y) of keepc
    import bmesh
    cx, cy, r = O.get('keepc', [0, 0])[0], O.get('keepc', [0, 0])[1], O['keepr']
    bm = bmesh.new(); bm.from_mesh(o.data)
    kill = [f for f in bm.faces if min(math.hypot(v.co.x - cx, v.co.y - cy) for v in f.verts) > r]
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(o.data); bm.free(); print('KEEPR cut', len(kill))
n0 = tris(o)
if O.get('tris') and n0 > O['tris']:
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = O['tris'] / n0; m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
print('DECIMATE', n0, '->', tris(o))
s = O.get('scale', 1.0)
if s != 1.0: o.scale = (s, s, s); bpy.ops.object.transform_apply(scale=True)
if O.get('ends'):   # which end of the long (Blender Y) axis is the head: the end whose slice stands taller
    ys = [v.co.y for v in o.data.vertices]; y0, y1 = min(ys), max(ys); L = y1 - y0
    hi = lambda k: max([v.co.z for v in o.data.vertices if (v.co.y - y0) / L > 0.85] if k else [v.co.z for v in o.data.vertices if (v.co.y - y0) / L < 0.15])
    print('ENDS +Y top', round(hi(1), 3), '-Y top', round(hi(0), 3))
if O.get('turn'):   # degrees about Blender Z
    o.rotation_euler = (0, 0, math.radians(O['turn'])); bpy.ops.object.transform_apply(rotation=True)
if O.get('ground', True):
    bpy.context.view_layer.update()
    ws = [o.matrix_world @ v.co for v in o.data.vertices]
    mn = mathutils.Vector((min(w.x for w in ws), min(w.y for w in ws), min(w.z for w in ws))); mx = mathutils.Vector((max(w.x for w in ws), max(w.y for w in ws), max(w.z for w in ws)))
    off = mathutils.Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))   # Blender Z-up: base at z = 0
    for v in o.data.vertices: v.co -= off
    print('SIZE', [round(x, 2) for x in (mx - mn)])
bpy.ops.object.shade_smooth() if O.get('smooth') else None
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_image_format='JPEG', export_jpeg_quality=O.get('q', 86), export_apply=True, export_animations=bool(O.get('anim')), export_skins=bool(O.get('anim')))
print('WROTE', out, os.path.getsize(out))
