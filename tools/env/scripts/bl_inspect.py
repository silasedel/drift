# blender -b --factory-startup --disable-autoexec -P inspect.py -- <src> [maxrows] [name-regex]
import bpy, sys, os, re, mathutils
argv = sys.argv[sys.argv.index('--') + 1:]
src = argv[0]; maxrows = int(argv[1]) if len(argv) > 1 else 40; rx = argv[2] if len(argv) > 2 else None
def load(src):
    e = src.lower()
    if e.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        if e.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
        elif e.endswith('.obj'): bpy.ops.wm.obj_import(filepath=src)
        else: bpy.ops.import_scene.gltf(filepath=src)
load(src)
rows = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH': continue
    if rx and not re.search(rx, o.name): continue
    me = o.data; tris = sum(len(p.vertices) - 2 for p in me.polygons)
    bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    mn = [min(v[i] for v in bb) for i in range(3)]; mx = [max(v[i] for v in bb) for i in range(3)]
    mats = [m.name for m in me.materials if m]
    rows.append((tris, o.name, [round(mx[i] - mn[i], 2) for i in range(3)], [round((mx[i] + mn[i]) / 2, 2) for i in range(3)], mats[:4], o.visible_get()))
rows.sort(key=lambda r: -r[0])
print(f'INSPECT {os.path.basename(src)}: {len(rows)} meshes, {sum(r[0] for r in rows)} tris, unit scale {bpy.context.scene.unit_settings.scale_length}')
for r in rows[:maxrows]: print(f'  {r[0]:8d}  {r[1][:38]:38s} size {r[2]}  at {r[3]}  mats {r[4]} {"" if r[5] else "(hidden)"}')
