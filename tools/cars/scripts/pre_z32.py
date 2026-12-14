# [c3] Fairlady Z / 300ZX (Z32) source step for prep.py (the Wangan Midnight arcade export) -> .blend:
#  - drops the ground shadow, the modelled driver ('man'), the number plate, the additive lamp-glow cards, the GT wing
#    (PartsWing_00: the stock Twin Turbo has no wing) and the paint-swatch helper planes (TexBlends)
#  - drops the rear emblem / lettering decals (alpha cards on the tail above the bumper) and the white marks on the nose corners
#  - the body colour is painted into the body atlas: faces whose texels are the body yellow become a plain 'z32paint'
#    material (no texture) so the game paints them; the vented carbon bonnet becomes paint too (stock hood)
#  - wheels renamed wheel_FL.. ; animation data cleared
#   blender -b --disable-autoexec --factory-startup -P pre_z32.py -- <Car537201.fbx> <out.blend>
import bpy, sys, math, colorsys
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=a[0])
sc = bpy.context.scene
for o in sc.objects: o.animation_data_clear()
bpy.context.view_layer.update()
def key(o): return (o.parent.name if o.parent else '') + '/' + o.name
dead = [o for o in sc.objects if o.type == 'MESH' and (
    'TexBlend' in o.name or o.name in ('shadow_gnd', 'man', 'number_plate') or 'lightADD' in o.name or key(o).startswith('PartsWing_00/'))]
for o in dead: print('DROP', key(o)); bpy.data.objects.remove(o, do_unlink=True)
import bmesh
def kill_faces(o, pred):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); M = o.matrix_world
    k = [f for f in bm.faces if pred(M @ f.calc_center_median())]
    bmesh.ops.delete(bm, geom=k, context='FACES'); bm.to_mesh(o.data); bm.free(); return len(k)
# world bbox of the remaining car
ys = []; zs = []
for o in sc.objects:
    if o.type == 'MESH':
        for v in o.data.vertices: w = o.matrix_world @ v.co; ys.append(w.y); zs.append(w.z)
ymax, zmin, zmax = max(ys), min(zs), max(zs); H = zmax - zmin
# [car3] the rear emblem / lettering cards and the nose marks stay (real badges wanted); Z32_DROP_EMBLEMS=1 drops them again
import os as _os
for o in (sc.objects if _os.environ.get('Z32_DROP_EMBLEMS') else []):
    if o.type == 'MESH' and 'Alphaita' in o.name:
        n = kill_faces(o, lambda c: c.y > ymax - 0.12 * (max(ys) - min(ys)) and c.z - zmin > 0.55 * H)
        print('EMBLEM faces dropped', n)
        n = kill_faces(o, lambda c: c.y < min(ys) + 0.15 * (max(ys) - min(ys)))   # the white marks on the nose corners
        print('NOSE marks dropped', n)
# paint material
pm = bpy.data.materials.new('z32paint'); pm.use_nodes = True
b = pm.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (0.8, 0.6, 0.1, 1)
def img_of(m):
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image: return n.image
pix = {}
def texels(im):
    if im.name not in pix:
        w, h = im.size; p = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(p); pix[im.name] = (p.reshape(h, w, 4), w, h)
    return pix[im.name]
def yellow(rgb):
    hh, s, v = colorsys.rgb_to_hsv(*rgb); return 30 / 360 <= hh <= 66 / 360 and s > 0.35 and v > 0.18
for o in list(sc.objects):
    if o.type != 'MESH' or not o.data.uv_layers: continue
    me = o.data; uv = me.uv_layers[0].data
    if 'paint' not in [m.name for m in me.materials]: me.materials.append(pm)
    pi = list(me.materials).index(pm)
    npaint = 0
    for p in me.polygons:
        m = me.materials[p.material_index]
        if m is None or m == pm: continue
        if 'bonnet' in m.name.lower() or 'bonnet' in o.name: p.material_index = pi; npaint += 1; continue
        if 'body' not in m.name.lower() and 'bo_' not in m.name: continue
        im = img_of(m)
        if im is None: continue
        arr, w, h = texels(im)
        uvs = [uv[l].uv for l in p.loop_indices]; cu = sum(u[0] for u in uvs) / len(uvs); cv = sum(u[1] for u in uvs) / len(uvs)
        pts = [(cu, cv)] + [(cu + 0.6 * (u[0] - cu), cv + 0.6 * (u[1] - cv)) for u in uvs]
        yes = 0
        for (u, v) in pts:
            x = min(w - 1, max(0, int((u % 1.0) * w))); y = min(h - 1, max(0, int((v % 1.0) * h)))
            if yellow(arr[y, x, :3]): yes += 1
        if yes * 2 > len(pts): p.material_index = pi; npaint += 1
    print('PAINT', key(o), npaint, 'of', len(me.polygons))
for o in sc.objects:
    if o.type == 'MESH' and o.name.startswith('WANGAN') and o.parent and o.parent.name.startswith('SplitPartsWheel'):
        c = sum((o.matrix_world @ v.co for v in o.data.vertices), __import__('mathutils').Vector()) / len(o.data.vertices)
        o.name = 'wheel_' + ('F' if c.y < 0 else 'R') + ('L' if c.x < 0 else 'R'); print('WHEEL', o.name, [round(x, 3) for x in c])
bpy.ops.wm.save_as_mainfile(filepath=a[1])
