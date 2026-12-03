# [assets] per-object decimation before conv.py (conv.py decimates the joined mesh evenly; heavy wheels / bolts should go first).
#   blender -b -t 2 --factory-startup --disable-autoexec -P prep_decimate.py -- <src .blend/.fbx/.obj/.dae> <out.blend> '<json {object regex: tris, ...}>' [planar_deg]
# Objects not matched keep their mesh. Image paths are made absolute so conv.py finds the textures from the new location.
import bpy, sys, os, re, json, math
a = sys.argv[sys.argv.index('--') + 1:]
src, out, T = a[0], a[1], json.loads(a[2]); planar = float(a[3]) if len(a) > 3 else 0
e = src.lower()
if e.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if e.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
    elif e.endswith('.obj'): bpy.ops.wm.obj_import(filepath=src)
    elif e.endswith('.dae'): bpy.ops.wm.collada_import(filepath=src)
    else: bpy.ops.import_scene.gltf(filepath=src)
for im in bpy.data.images:
    if im.filepath and not im.packed_file: im.filepath = os.path.normpath(bpy.path.abspath(im.filepath))
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    if o.data.uv_layers: o.data.uv_layers[0].name = 'UVMap'   # one name everywhere: joining meshes with differently named UV maps scatters the UVs over several layers
    tgt = next((v for k, v in T.items() if re.search(k, o.name)), None)
    n0 = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tgt is None or n0 <= tgt: print('PREP keep', o.name, n0); continue
    if o.data.users > 1: o.data = o.data.copy()
    bpy.context.view_layer.objects.active = o
    if planar:   # flat panels first (keeps lattice members straight), then collapse to the target
        m = o.modifiers.new('pl', 'DECIMATE'); m.decimate_type = 'DISSOLVE'; m.angle_limit = math.radians(planar); m.delimit = {'UV', 'MATERIAL'}
        bpy.ops.object.modifier_apply(modifier='pl')
        tri = o.modifiers.new('tr', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='tr')
    n1 = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n1 > tgt:
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = tgt / n1; m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='dec')
    print('PREP', o.name, n0, '->', sum(len(p.vertices) - 2 for p in o.data.polygons))
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=out)
