import bpy, sys, numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
glb = argv[0]; lo = [float(v) for v in argv[1].split(',')]; hi = [float(v) for v in argv[2].split(',')]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=glb)
for o in bpy.context.scene.objects:
    if o.type != 'MESH': continue
    me = o.data; n = len(me.polygons); pc = np.empty(n * 3, dtype=np.float32); me.polygons.foreach_get('center', pc); pc = pc.reshape(-1, 3)
    mw = np.array(o.matrix_world); w = pc @ mw[:3, :3].T + mw[:3, 3]
    gx, gy, gz = w[:, 0], w[:, 2], -w[:, 1]
    for sgn in (1, -1):
        f = (gx * sgn >= lo[0]) & (gx * sgn <= hi[0]) & (gy >= lo[1]) & (gy <= hi[1]) & (gz >= lo[2]) & (gz <= hi[2])
        if f.any():
            print('BOX', o.name, 'side', sgn, 'polys', int(f.sum()), 'of', n, 'x', round(float(gx[f].min()), 3), round(float(gx[f].max()), 3), 'y', round(float(gy[f].min()), 3), round(float(gy[f].max()), 3), 'z', round(float(gz[f].min()), 3), round(float(gz[f].max()), 3))
