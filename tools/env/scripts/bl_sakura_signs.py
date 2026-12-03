# [sak] Japanese road furniture for Sakura Pass from the user's "Japanese Road Signs Pack" (source-models/incoming/
# japanese-road-signs-28-road-signs-and-more, FBX + textures) plus the generated warning atlas (sakura_sign_tex.py):
#   sak_mirror / sak_mirror_b  curve mirrors (カーブミラー): orange pole and hood, 注意 plate, real glass mirror material
#   sak_sign40 / sak_sign50 / sak_noentry / sak_slow   regulatory signs on galvanized poles with the pack's clamps
#   sak_warn_r / sak_warn_l / sak_warn_w   yellow warning diamonds (curve right / left, winding road) on the same hardware
#   sak_arrow_r / sak_arrow_l  curve arrow boards (矢印板) on a short post, for the outside of bends
#   nice -n 15 blender -b -t 2 --factory-startup --disable-autoexec -P bl_sakura_signs.py -- <pack .fbx> <atlas .png> <out dir>
# Front faces three.js +Z (pack: Blender -Y). Origin: the pole's foot. Bolts and tiny washers are dropped (they were 70 % of the tris).
import bpy, bmesh, sys, os, re, json, math, mathutils, numpy as np
a = sys.argv[sys.argv.index('--') + 1:]; SRC, ATLAS, OUT = a
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=SRC)
SC = bpy.context.scene; DG = bpy.context.evaluated_depsgraph_get()
SRCOBJ = [o for o in SC.objects if o.type == 'MESH']
BOLTS = r'^(Tube_1_|Cylindre_3_|Cylindre_7|Cylindre_1_\d|Cylindre_2_\d|Serrage|Cylindre_3$|Cylindre_1$|Cylindre_1_2$|Support_|Fix_$)'
CREDIT = 'Japanese Road Signs Pack (28 road signs and more), user download; warning faces generated (sakura_sign_tex.py)'
_small = {}
def small(im, px=1024):
    if im.name in _small: return _small[im.name]
    w, h = im.size
    if max(w, h) <= px: _small[im.name] = im; return im
    c = im.copy(); c.scale(max(4, int(w * px / max(w, h))), max(4, int(h * px / max(w, h))))
    w2, h2 = c.size; p = np.empty(w2 * h2 * 4, np.float32); c.pixels.foreach_get(p)
    n = bpy.data.images.new(im.name + '_s', w2, h2, alpha=True); n.colorspace_settings.name = im.colorspace_settings.name; n.pixels.foreach_set(p); n.pack(); _small[im.name] = n; return n
def gather(box, extra_drop=None):
    me = bpy.data.meshes.new('job'); bm = bmesh.new(); mats = []
    for o in SRCOBJ:
        if re.search(BOLTS, o.name) or (extra_drop and re.search(extra_drop, o.name)): continue
        bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]; c = sum(bb, mathutils.Vector()) / 8
        if not all(box[i] <= c[i] <= box[i + 3] for i in range(3)): continue
        ev = o.evaluated_get(DG); t = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=DG); t.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0: t.flip_normals()
        remap = {}
        for i, m in enumerate(t.materials):
            if m is None: m = bpy.data.materials.get('Support')
            if m.name not in [x.name for x in mats]: mats.append(m)
            remap[i] = [x.name for x in mats].index(m.name)
        tb = bmesh.new(); tb.from_mesh(t)
        for f in tb.faces: f.material_index = remap.get(f.material_index, 0)
        tb.to_mesh(t); tb.free(); bm.from_mesh(t)
    bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    ob = bpy.data.objects.new('job', me); SC.collection.objects.link(ob); return ob
def pbr(m, color=None, rough=None, metal=None, keep_tex=True):
    m = m.copy(); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    for n in nt.nodes:
        if n.type == 'TEX_IMAGE' and n.image: n.image = small(n.image)
    def setv(sock, v):
        for l in list(b.inputs[sock].links): nt.links.remove(l)
        b.inputs[sock].default_value = v
    if color is not None: setv('Base Color', (*color, 1))
    if rough is not None: setv('Roughness', rough)
    if metal is not None: setv('Metallic', metal)
    for l in list(b.inputs['Normal'].links): nt.links.remove(l)   # the pack's normal maps are a 1 KB flat placeholder / a tiling scratch map at 1:1
    if 'Emission Strength' in b.inputs: b.inputs['Emission Strength'].default_value = 0.0
    return m
GALV = dict(color=(0.6, 0.61, 0.6), rough=0.42, metal=0.85); ORANGE = dict(color=(0.86, 0.27, 0.04), rough=0.45, metal=0.0)
def fix_materials(ob, pole_orange=False):
    me = ob.data
    for i, m in enumerate(me.materials):
        n = m.name
        if re.match(r'Mirror base', n): me.materials[i] = pbr(m, **ORANGE)
        elif re.match(r'Mirror$', n): me.materials[i] = pbr(m, color=(0.92, 0.93, 0.95), rough=0.02, metal=1.0)
        elif re.match(r'Support', n): me.materials[i] = pbr(m, **(ORANGE if pole_orange else GALV))
        elif re.match(r'Fix', n): me.materials[i] = pbr(m, **(dict(color=(0.5, 0.5, 0.49), rough=0.5, metal=0.8)))
        else: me.materials[i] = pbr(m, rough=0.38, metal=0.0)   # sign faces: retroreflective sheeting, texture kept (its alpha cuts the round plate)
def add_box(ob, mat, c, size, rotx=0.0):
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    r = bmesh.ops.create_cube(bm, size=1.0); vs = r['verts']
    bmesh.ops.scale(bm, vec=size, verts=vs); bmesh.ops.translate(bm, vec=c, verts=vs)
    if mat.name not in [x.name for x in me.materials]: me.materials.append(mat)
    mi = [x.name for x in me.materials].index(mat.name)
    for f in {f for v in vs for f in v.link_faces}: f.material_index = mi
    bm.to_mesh(me); bm.free()
def add_pole(ob, mat, x, y, z0, z1, rad=0.0305):
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=rad, radius2=rad, depth=z1 - z0); vs = r['verts']
    bmesh.ops.translate(bm, vec=(x, y, (z0 + z1) / 2), verts=vs)
    if mat.name not in [m.name for m in me.materials]: me.materials.append(mat)
    mi = [m.name for m in me.materials].index(mat.name)
    for f in {f for v in vs for f in v.link_faces}: f.material_index = mi; f.smooth = True
    bm.to_mesh(me); bm.free()
_atlas = None
def atlas_mat(name):
    global _atlas
    if _atlas is None: _atlas = bpy.data.images.load(ATLAS); _atlas.pack()
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = _atlas; nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = 0.38; b.inputs['Metallic'].default_value = 0.0; return m
def add_plate(ob, mat, back, verts2d, uv2d, cx, cy, cz, th=0.012):
    """flat plate facing -Y (front) at y = cy: verts2d [(x, z)], front UVs uv2d; back + rim in the galvanized material"""
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me); uvl = bm.loops.layers.uv.verify()
    for m in (mat, back):
        if m.name not in [x.name for x in me.materials]: me.materials.append(m)
    fi, bi = [x.name for x in me.materials].index(mat.name), [x.name for x in me.materials].index(back.name)
    F = [bm.verts.new((cx + x, cy - th / 2, cz + z)) for x, z in verts2d]; B = [bm.verts.new((cx + x, cy + th / 2, cz + z)) for x, z in verts2d]
    ff = bm.faces.new(list(reversed(F))); ff.material_index = fi
    for l in ff.loops: k = F.index(l.vert); l[uvl].uv = uv2d[k]
    fb = bm.faces.new(B); fb.material_index = bi
    for l in fb.loops: l[uvl].uv = (0.5, 0.5)
    n = len(F)
    for k in range(n):
        f = bm.faces.new([F[k], F[(k + 1) % n], B[(k + 1) % n], B[k]]); f.material_index = bi
        for l in f.loops: l[uvl].uv = (0.5, 0.5)
    bm.normal_update(); bm.to_mesh(me); bm.free()
def export(ob, name, px, py, tags, note=''):
    me = ob.data
    me.transform(mathutils.Matrix.Translation((-px, -py, 0)))
    vs = np.array([v.co[:] for v in me.vertices]); me.transform(mathutils.Matrix.Translation((0, 0, -vs[:, 2].min())))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003); bm.to_mesh(me); bm.free()
    for o in SC.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    md = ob.modifiers.new('flat', 'DECIMATE'); md.decimate_type = 'DISSOLVE'; md.angle_limit = math.radians(1.0); md.delimit = {'UV', 'MATERIAL', 'SEAM'}
    bpy.ops.object.modifier_apply(modifier='flat'); tr = ob.modifiers.new('tri', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='tri')   # the pack's flat plates are finely tessellated (7.4k tris a disc)
    out = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='WEBP', export_image_quality=88, export_tangents=False)
    vs = np.array([v.co[:] for v in me.vertices]); sz = (vs.max(0) - vs.min(0)).tolist(); tris = sum(len(p.vertices) - 2 for p in me.polygons)
    j = {'name': name, 'size': [round(sz[0], 3), round(sz[2], 3), round(sz[1], 3)], 'tris': tris, 'origin': 'pole-base', 'tags': ['sakura', 'sign'] + tags, 'alpha': 'test', 'bytes': os.path.getsize(out), 'credit': CREDIT}
    if note: j['note'] = note
    json.dump(j, open(os.path.join(OUT, name + '.json'), 'w')); print('RESULT', name, j['size'], tris, j['bytes'])
    bpy.data.objects.remove(ob, do_unlink=True)

# curve mirrors: the single round mirror (pole at x 3.0) and the second unit (pole x 1.8, mirror on an arm)
for name, box, pole in (('sak_mirror', [2.4, -0.6, -0.1, 3.6, 0.5, 4.5], (3.0, 0.04)), ('sak_mirror_b', [1.0, -0.8, -0.1, 2.25, 0.5, 4.5], (1.8, 0.04))):
    ob = gather(box); fix_materials(ob, pole_orange=True); export(ob, name, *pole, ['mirror'])
# regulatory signs: plate + brackets + pole of the pack's grid (columns x -4.9 / -3.7, rows y 0, -1, ...)
for name, cx, cy in (('sak_sign40', -4.9, 0.0), ('sak_sign50', -4.9, -1.0), ('sak_noentry', -3.7, -1.0)):
    ob = gather([cx - 0.35, cy - 0.3, -0.1, cx + 0.35, cy + 0.3, 3.2]); fix_materials(ob); export(ob, name, cx, cy + 0.04, ['regulatory'])
# 徐行 / SLOW triangle (Base_33 at the origin of the pack, mounted on the big pole there): plate + its brackets on a new pole
ob = gather([-0.35, -0.25, 1.9, 0.35, 0.25, 2.6], extra_drop=r'^(Base$|Base_32|Tube|Fix_$|Cylindre_4)'); fix_materials(ob)
g = next(m for m in ob.data.materials if re.match(r'Support|Fix', m.name)) if any(re.match(r'Support|Fix', m.name) for m in ob.data.materials) else pbr(bpy.data.materials['Support'], **GALV)
add_pole(ob, pbr(bpy.data.materials['Support'], **GALV), 0.0, 0.06, 0.0, 2.55); export(ob, 'sak_slow', 0.0, 0.06, ['regulatory'])
# warning diamonds on the 40 sign's hardware (round plate dropped): side 0.6 m (diagonal 0.85), centre at the plate's height
for name, cell in (('sak_warn_r', 0), ('sak_warn_l', 1), ('sak_warn_w', 2)):
    ob = gather([-5.25, -0.3, -0.1, -4.55, 0.3, 3.2], extra_drop=r'^base_3$'); fix_materials(ob)
    u0, v0 = (cell % 2) * 0.5, 0.5 - (cell // 2) * 0.5   # atlas cell (image row 0 at the top = uv v 1)
    r = 0.425; quad = [(0, r), (r, 0), (0, -r), (-r, 0)]; uv = [(u0 + 0.25, v0 + 0.5 - 0.0015), (u0 + 0.5 - 0.0015, v0 + 0.25), (u0 + 0.25, v0 + 0.0015), (u0 + 0.0015, v0 + 0.25)]
    add_plate(ob, atlas_mat('WarnFace'), pbr(bpy.data.materials['Support'], color=(0.55, 0.56, 0.55), rough=0.5, metal=0.8), quad, uv, -4.9, -0.03, 2.3)
    export(ob, name, -4.9, 0.04, ['warning'])
# curve arrow boards: 0.55 x 0.48 m on a 1.45 m post (board centre 1.15 m), points right; the left one mirrors the UVs
for name, flip in (('sak_arrow_r', False), ('sak_arrow_l', True)):
    me = bpy.data.meshes.new('ab'); ob = bpy.data.objects.new('ab', me); SC.collection.objects.link(ob)
    w, h = 0.275, 0.24; quad = [(-w, h), (w, h), (w, -h), (-w, -h)]; uu = (0.5 + 0.02, 1.0 - 0.02); vv = (0.5 * 0.1, 0.5 * 0.9)
    uv = [(uu[0], vv[1]), (uu[1], vv[1]), (uu[1], vv[0]), (uu[0], vv[0])]
    if flip: uv = [uv[1], uv[0], uv[3], uv[2]]
    galv = pbr(bpy.data.materials['Support'], **GALV)
    add_plate(ob, atlas_mat('ArrowFace'), pbr(bpy.data.materials['Support'], color=(0.55, 0.56, 0.55), rough=0.5, metal=0.8), quad, uv, 0, -0.04, 1.15, th=0.01)
    add_pole(ob, galv, 0, 0.0, 0.0, 1.42, rad=0.03); add_box(ob, galv, (0, -0.02, 1.15), (0.05, 0.03, 0.42))
    export(ob, name, 0.0, 0.0, ['arrow'])
