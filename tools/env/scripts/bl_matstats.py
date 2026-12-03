# [imp] per-material triangle counts, bounds and linked textures of a model (to plan decimation / material merges).
#   blender -b -t 2 --factory-startup --disable-autoexec -P bl_matstats.py -- <src>
import bpy, sys, os, mathutils
import numpy as np
src = sys.argv[sys.argv.index('--') + 1:][0]
e = src.lower()
if e.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if e.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
    elif e.endswith('.obj'): bpy.ops.wm.obj_import(filepath=src)
    else: bpy.ops.import_scene.gltf(filepath=src)
st = {}
for o in bpy.context.scene.objects:
    if o.type != 'MESH': continue
    me = o.data; M = o.matrix_world
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    co = co @ np.array(M.to_3x3()).T + np.array(M.translation)
    for p in me.polygons:
        m = me.materials[p.material_index].name if me.materials and me.materials[p.material_index] else '-'
        s = st.setdefault(m, [0, np.full(3, 1e9), np.full(3, -1e9)])
        s[0] += len(p.vertices) - 2
        v = co[list(p.vertices)]; s[1] = np.minimum(s[1], v.min(0)); s[2] = np.maximum(s[2], v.max(0))
def texs(m):
    if not m or not m.use_nodes: return ''
    return ' '.join(sorted({os.path.basename(n.image.filepath or n.image.name) for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image}))[:160]
for k, (n, lo, hi) in sorted(st.items(), key=lambda kv: -kv[1][0]):
    m = bpy.data.materials.get(k); col = ''
    if m and m.use_nodes:
        b = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
        if b: col = [round(c, 2) for c in b.inputs['Base Color'].default_value[:3]]
    print(f'MAT {n:8d} {k[:30]:30s} lo {np.round(lo, 2)} hi {np.round(hi, 2)} col {col} tex {texs(m)}')
