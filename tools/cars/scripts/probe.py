import bpy, sys, re, numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
src, pat = argv[0], re.compile(argv[1], re.I)
bpy.ops.wm.read_factory_settings(use_empty=True)
if src.lower().endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
else: bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
for o in bpy.context.scene.objects:
    if o.type != 'MESH' or not pat.search(o.name): continue
    me = o.data; n = len(me.polygons)
    mi = np.empty(n, dtype=np.int32); me.polygons.foreach_get('material_index', mi)
    lt = np.empty(n, dtype=np.int32); me.polygons.foreach_get('loop_total', lt)
    co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    mw = np.array(o.matrix_world); w = co @ mw[:3, :3].T + mw[:3, 3]
    print('OBJ', o.name, 'hide', o.hide_get(), o.hide_viewport, o.hide_render, 'vis', o.visible_get(), 'uv', [u.name for u in me.uv_layers], 'bbox', np.round(w.min(0), 4), np.round(w.max(0), 4), 'scale', tuple(round(s, 3) for s in o.scale), 'rot', tuple(round(r, 2) for r in o.rotation_euler))
    for i, s in enumerate(o.material_slots):
        print('    ', i, s.material.name if s.material else None, int((lt[mi == i] - 2).sum()))
