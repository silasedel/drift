# [sak] Caged fluorescent tunnel lamp (Southline library "Ceiling Lamp 1 - Caged Fluorescent Ceiling Light") -> sak_cagelamp.glb
#   nice -n 15 blender -b -t 2 --factory-startup --disable-autoexec -P bl_sakura_lamp.py -- <src .blend> <textures dir> <out .glb>
# The mesh comes without a material; its Substance export (colour / metal / roughness / normal / emissive, 2K) is wired into one
# principled material, textures halved to 1K. The emissive map is the tube strip only: the game drives its strength.
# Origin: the back plate (mounting face) at y = 0, the lamp hangs below it (three.js -Y), long axis along X.
import bpy, sys, os, json, mathutils, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; src, tdir, out = a
bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
for o in list(bpy.context.scene.objects):
    if o != ob: bpy.data.objects.remove(o, do_unlink=True)
me = ob.data; me.transform(ob.matrix_world); ob.matrix_world = mathutils.Matrix.Identity(4)
m = bpy.data.materials.new('CageLamp'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
def tex(name, sock, noncolor=True, half=True):
    im = bpy.data.images.load(os.path.join(tdir, name)); im.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    if half: im.scale(1024, 1024)
    w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px)
    n = bpy.data.images.new(im.name + '_s', w, h); n.colorspace_settings.name = im.colorspace_settings.name; n.pixels.foreach_set(px); n.pack()
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = n; return t
c = tex('Untitled 4 Default Material Color.png', None, False); nt.links.new(c.outputs['Color'], b.inputs['Base Color'])
r = tex('Untitled 4 Default Material Roughness.png', None); nt.links.new(r.outputs['Color'], b.inputs['Roughness'])
mt = tex('Untitled 4 Default Metallic.png', None); nt.links.new(mt.outputs['Color'], b.inputs['Metallic'])
nm = tex('Untitled 4 Default Material Normal.png', None); nn = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nm.outputs['Color'], nn.inputs['Color']); nt.links.new(nn.outputs['Normal'], b.inputs['Normal'])
e = tex('Emissive.png', None, False, True); nt.links.new(e.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.0
me.materials.clear(); me.materials.append(m)
vs = np.array([v.co[:] for v in me.vertices]); mn, mx = vs.min(0), vs.max(0)
print('BBOX', mn.tolist(), mx.tolist())
# Blender Z up; put the back of the fixture (max Z: it was modelled hanging from a ceiling) at 0
me.transform(mathutils.Matrix.Translation((-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mx[2])))
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_image_quality=88, export_tangents=False)
vs = np.array([v.co[:] for v in me.vertices]); sz = (vs.max(0) - vs.min(0)).tolist()
tris = sum(len(p.vertices) - 2 for p in me.polygons)
json.dump({'name': 'sak_cagelamp', 'size': [round(sz[0], 3), round(sz[2], 3), round(sz[1], 3)], 'tris': tris, 'origin': 'mount-face', 'tags': ['sakura', 'lamp'], 'emissive': 'CageLamp', 'bytes': os.path.getsize(out),
           'credit': 'Ceiling Lamp 1 - Caged Fluorescent Ceiling Light (Southline Models library, user download)'}, open(out[:-4] + '.json', 'w'))
print('RESULT', sz, tris)
