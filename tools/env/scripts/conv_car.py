# Southline web vehicle (body0..2 + one wheel template, Draco, vertex-colour shader) -> low-detail parked-car prop.
# The wheel template is instanced at the four hub positions from the car's json; materials become plain PBR by slot.
import bpy, bmesh, sys, os, json, math
import numpy as np
from mathutils import Matrix
S = json.loads(sys.argv[sys.argv.index('--') + 1]); src = S['src']
J = json.load(open(src[:-4] + '.json'))
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
def baked(o):
    me = o.data.copy(); me.transform(o.matrix_world); return me
bodies = [o for o in sc.objects if o.type == 'MESH' and o.name.startswith('body')]; wheels = [o for o in sc.objects if o.type == 'MESH' and o.name.startswith('wheel')]
paint = S.get('paint', [0.25, 0.27, 0.3])
PBR = {'S_paint': dict(color=paint, rough=0.32, metal=0.55), 'S_glass': dict(color=[0.015, 0.02, 0.025], rough=0.06, metal=0.85), 'S_trim': dict(color=[0.025, 0.025, 0.028], rough=0.55, metal=0.2),
       'S_lamp': dict(color=[0.75, 0.75, 0.75], rough=0.15, metal=0.3), 'Tyre': dict(color=[0.02, 0.02, 0.02], rough=0.85, metal=0.0), 'Rim': dict(color=[0.55, 0.56, 0.58], rough=0.3, metal=0.9)}
mats = {}
def M(name):
    if name not in mats:
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF'); p = PBR[name]
        b.inputs['Base Color'].default_value = (*p['color'], 1); b.inputs['Roughness'].default_value = p['rough']; b.inputs['Metallic'].default_value = p['metal']; mats[name] = m
    return mats[name]
out = bmesh.new(); order = ['S_paint', 'S_glass', 'S_trim', 'S_lamp', 'Tyre', 'Rim']
def add(me, T, remap, flip=False, dec=None):
    tmp = bpy.data.meshes.new('t'); bm = bmesh.new(); bm.from_mesh(me)
    names = [m.name.split('.')[0] if m else 'S_trim' for m in me.materials] or ['S_trim']
    for f in bm.faces: f.material_index = order.index(remap(names[min(f.material_index, len(names) - 1)], f))
    bmesh.ops.transform(bm, matrix=T, verts=bm.verts)
    if flip: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(tmp); bm.free(); out.from_mesh(tmp)
for o in bodies: add(baked(o), Matrix.Identity(4), lambda n, f: n if n in order else 'S_trim')
# wheel template: axle along X at the origin; tyre = outer ring (radius > 62 % of the wheel radius), rim = the rest
wr = J.get('r', 0.33)
def wheel_remap(n, f):
    c = f.calc_center_median(); return 'Tyre' if math.hypot(c.y, c.z) > wr * 0.66 else 'Rim'
for w in J['wheels']:
    x, y, z = w['pos']; s = w.get('r', wr) / wr
    left = x > 0
    T = Matrix.Translation((x, -z, y)) @ Matrix.Diagonal((1 if left else -1, 1, 1, 1)) @ Matrix.Scale(s, 4)
    for o in wheels: add(baked(o), T, wheel_remap, flip=not left)
me = bpy.data.meshes.new(S['name']); out.to_mesh(me); out.free()
for n in order: me.materials.append(M(n))
ob = bpy.data.objects.new(S['name'], me); sc.collection.objects.link(ob)
for o in list(sc.objects):
    if o is not ob: bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
for a in list(me.color_attributes): me.color_attributes.remove(a)
ntri = lambda: sum(len(p.vertices) - 2 for p in me.polygons); t0 = ntri()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0015); bpy.ops.object.mode_set(mode='OBJECT')
for it in range(4):
    if ntri() <= S['tris'] * 1.05: break
    m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = S['tris'] / ntri(); m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='dec')
if J.get('fwd', '-y') != '-y': pass
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); lo = co.min(0); hi = co.max(0)
me.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
except Exception: pass
try: bpy.ops.object.material_slot_remove_unused()
except Exception: pass
bpy.ops.export_scene.gltf(filepath=S['out'], export_format='GLB', use_selection=True, export_apply=True, export_materials='EXPORT', export_yup=True, export_vertex_color='NONE', export_tangents=False)
size = (hi - lo).tolist()
print('RESULT ' + json.dumps({'name': S['name'], 'size': [round(size[0], 3), round(size[2], 3), round(size[1], 3)], 'tris': ntri(), 'tris0': t0, 'scale': 1.0, 'alpha': False, 'mats': [m.name for m in me.materials], 'bytes': os.path.getsize(S['out']),
                              'note': "low-detail parked car; materials S_paint (retint .color), S_glass, S_trim, S_lamp, Tyre, Rim"}))
