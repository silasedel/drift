# [assets] quick look at a converted prop: EEVEE, sun + sky, camera framing the bounding box from the front-left.
#   blender -b -t 2 --factory-startup --disable-autoexec -P render_prev.py -- <model .glb/.blend/.fbx> <out.png> [px] [elev deg] [dist k] [aim height fraction] [azimuth deg]
import bpy, sys, os, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
src, out = a[0], a[1]; px = int(a[2]) if len(a) > 2 else 512; elev = float(a[3]) if len(a) > 3 else 12; dk = float(a[4]) if len(a) > 4 else 1.0
if src.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if src.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
    elif src.endswith('.obj'): bpy.ops.wm.obj_import(filepath=src)
    else: bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ('LIGHT', 'CAMERA'): bpy.data.objects.remove(o, do_unlink=True)
pts = [o.matrix_world @ mathutils.Vector(c) for o in sc.objects if o.type == 'MESH' for c in o.bound_box]
lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
c = (lo + hi) / 2; r = (hi - lo).length / 2
if len(a) > 5:   # crown close-up: aim at this fraction of the height, frame a sphere of radius = the footprint
    c.z = lo.z + (hi.z - lo.z) * float(a[5]); r = max(hi.x - lo.x, hi.y - lo.y) * 0.75
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
d = r / math.sin(math.radians(17)) * dk; e = math.radians(elev); az = math.radians(float(a[6]) if len(a) > 6 else -35)   # [imp] optional azimuth (deg)
cam.data.clip_end = d * 4 + r * 2; cam.data.clip_start = max(0.05, d * 0.002)
cam.location = c + mathutils.Vector((math.sin(az) * math.cos(e), -math.cos(az) * math.cos(e), math.sin(e))) * d
cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 4.0
sun.rotation_euler = (math.radians(50), 0, math.radians(-30))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.6, 0.85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x = sc.render.resolution_y = px; sc.render.filepath = out; sc.render.image_settings.file_format = 'PNG'
try: sc.eevee.taa_render_samples = 16
except Exception: pass
sc.view_settings.view_transform = 'Standard'
bpy.ops.render.render(write_still=True)
print('RENDERED', out, 'size', [round(x, 2) for x in (hi - lo)])
