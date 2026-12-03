# [assets] Bake a plant model into an alpha card atlas: orthographic side views on a transparent film, one cell per azimuth,
# cropped to the part above `crop` (fraction of the height, e.g. to drop a bare stem). For crossed-card shrubs in the game.
#   blender -b -t 2 --factory-startup --disable-autoexec -P render_card.py -- <model> <out.png> [cell px] [views] [crop]
import bpy, sys, os, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:]
src, out = a[0], a[1]; px = int(a[2]) if len(a) > 2 else 512; nv = int(a[3]) if len(a) > 3 else 2; crop = float(a[4]) if len(a) > 4 else 0.0
bpy.ops.wm.read_factory_settings(use_empty=True)
e = src.lower()
if e.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
elif e.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
else: bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
folder = os.path.dirname(src)
# FBX plant exports: hook the textures of the same folder by name (colour / transparency / normal) when unlinked
for m in bpy.data.materials:
    if not m.use_nodes: continue
    nt = m.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    if hasattr(m, 'surface_render_method'): m.surface_render_method = 'DITHERED'
    m.blend_method = 'HASHED' if hasattr(m, 'blend_method') else None
pts = [o.matrix_world @ mathutils.Vector(c) for o in sc.objects if o.type == 'MESH' for c in o.bound_box]
lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
z0 = lo.z + (hi.z - lo.z) * crop; H = hi.z - z0; W = max(hi.x - lo.x, hi.y - lo.y); S = max(H, W) * 1.02
c = mathutils.Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, z0 + S / 2))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = S; cam.data.clip_end = 1000
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 3.2
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.8, 0.85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
except Exception: sc.render.engine = 'BLENDER_EEVEE'
sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = px; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
try: sc.eevee.taa_render_samples = 32
except Exception: pass
cells = []
for k in range(nv):
    az = k * math.pi / nv; d = S * 3
    cam.location = c + mathutils.Vector((math.sin(az) * d, -math.cos(az) * d, 0)); cam.rotation_euler = (math.pi / 2, 0, az)
    sun.rotation_euler = (math.radians(45), 0, az - math.radians(35))
    f = out[:-4] + f'_{k}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); cells.append(f)
im0 = bpy.data.images.new('atlas', px * nv, px, alpha=True)
import numpy as np
A = np.zeros((px, px * nv, 4), np.float32)
for k, f in enumerate(cells):
    im = bpy.data.images.load(f); p = np.empty(px * px * 4, np.float32); im.pixels.foreach_get(p); A[:, k * px:(k + 1) * px] = p.reshape(px, px, 4); os.remove(f)
im0.pixels.foreach_set(A.ravel()); im0.filepath_raw = out; im0.file_format = 'PNG'; im0.save()
print('CARD', out, 'cells', nv, 'aspect', round(W / H, 3), 'size_m', [round(W, 2), round(H, 2)])
