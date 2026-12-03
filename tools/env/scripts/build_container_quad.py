# [assets] The shipping-containers pack (user download: one 12-triangle 20 ft box, Crates.fbx, with 4K PBR sets in Red, Green,
# White and Blue) -> ONE box with a 2 x 2 livery atlas: container_q.glb. The mesh's UVs sit in the top-left quadrant (glTF uv
# u 0..0.5, v 0..0.5) = red; +0.5 on u = green, +0.5 on v = white, both = blue. Albedo (AO folded in lightly), OpenGL normal,
# ORM (R = AO, G = roughness, B = metal). Harbor Yard picks the quadrant per instance in the shader; elsewhere the derived
# props container_qg / container_qw / container_qb (assets.js uvShift) do the same.
#   blender -b -t 2 --factory-startup --disable-autoexec -P build_container_quad.py -- <pack dir> <out.glb> [px per livery] [textures dir: clean_container_tex.py output, shipping-line names painted out]
import bpy, bmesh, sys, os
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
D, OUT = a[0], a[1]; Q = int(a[2]) if len(a) > 2 else 1536
T = a[3] if len(a) > 3 else os.path.join(D, 'textures'); TMP = os.path.join(os.path.dirname(OUT), '_cq'); os.makedirs(TMP, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=os.path.join(D, 'source', 'Crates.fbx'))
ob = bpy.data.objects['Crate']
for o in list(bpy.context.scene.objects):
    if o != ob: bpy.data.objects.remove(o, do_unlink=True)
me = ob.data; me.transform(ob.matrix_world); ob.matrix_world.identity()
# the box: origin on the ground at the footprint centre, long side along y (-> three.js z)
co = np.array([v.co[:] for v in me.vertices]); lo, hi = co.min(0), co.max(0)
for v in me.vertices: v.co.x -= (lo[0] + hi[0]) / 2; v.co.y -= (lo[1] + hi[1]) / 2; v.co.z -= lo[2]
uvl = me.uv_layers.active
for l in uvl.data: u, v = l.uv; l.uv = (u * 0.5, 0.5 + v * 0.5)   # Blender v 0.5..1 = top of the image = glTF v 0..0.5
def load(name, noncolor):
    im = bpy.data.images.load(os.path.join(T, name)); im.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    if im.size[0] != Q: im.scale(Q, Q)
    px = np.empty(Q * Q * 4, np.float32); im.pixels.foreach_get(px); return px.reshape(Q, Q, 4)   # rows bottom-up
AO = load('Cargo_Mixed_AO.png', True)[..., 0]; MET = load('Cargo_Metallic.png', True)[..., 0]
col = np.zeros((2 * Q, 2 * Q, 4), np.float32); nrm = np.zeros_like(col); orm = np.zeros_like(col)
for k, c in enumerate(['Red', 'Green', 'White', 'Blue']):
    x0 = (k % 2) * Q; y0 = Q if k // 2 == 0 else 0            # Blender rows are bottom-up: glTF v 0..0.5 (top of the image) = rows Q..2Q
    A_ = load(c + '_Base_color.png', False); A_[..., :3] *= (0.55 + 0.45 * AO[..., None]); col[y0:y0 + Q, x0:x0 + Q] = A_
    nrm[y0:y0 + Q, x0:x0 + Q] = load(c + '_Normal_OpenGL.png', True)
    R = load(c + '_Roughness.png', True)[..., 0]; o = orm[y0:y0 + Q, x0:x0 + Q]; o[..., 0] = AO; o[..., 1] = R; o[..., 2] = MET; o[..., 3] = 1
col[..., 3] = 1; nrm[..., 3] = 1
def atlas(name, px, noncolor):
    im = bpy.data.images.new(name, 2 * Q, 2 * Q, alpha=False); im.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    im.pixels.foreach_set(px.ravel()); im.filepath_raw = os.path.join(TMP, name + '.png'); im.file_format = 'PNG'; im.save(); return im
ia, inn, io = atlas('containerq_alb', col, False), atlas('containerq_nrm', nrm, True), atlas('containerq_orm', orm, True)
m = bpy.data.materials.new('ContainerQ'); m.use_nodes = True; nt = m.node_tree; L = nt.nodes; B = L.get('Principled BSDF')
ta = L.new('ShaderNodeTexImage'); ta.image = ia; nt.links.new(ta.outputs['Color'], B.inputs['Base Color'])
tn = L.new('ShaderNodeTexImage'); tn.image = inn; nn = L.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nn.inputs['Color']); nt.links.new(nn.outputs['Normal'], B.inputs['Normal'])
to = L.new('ShaderNodeTexImage'); to.image = io; so = L.new('ShaderNodeSeparateColor'); nt.links.new(to.outputs['Color'], so.inputs['Color'])
nt.links.new(so.outputs['Green'], B.inputs['Roughness']); nt.links.new(so.outputs['Blue'], B.inputs['Metallic'])
me.materials.clear(); me.materials.append(m)
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
kw = dict(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_tangents=False)
try: bpy.ops.export_scene.gltf(**kw, export_image_quality=88)
except TypeError: bpy.ops.export_scene.gltf(**kw, export_jpeg_quality=88)
s = (hi - lo)
print('RESULT', {'size': [round(float(s[0]), 3), round(float(s[2]), 3), round(float(s[1]), 3)], 'tris': sum(len(p.vertices) - 2 for p in me.polygons), 'bytes': os.path.getsize(OUT)})
