# Library model -> FULL LOCK prop GLB. Blender 5.x headless (adapted from Southline tools/v2/street-models/convert.py).
#   blender -b --factory-startup --disable-autoexec -P conv.py -- '<json spec>'
# spec: name, src (.blend/.fbx/.glb/.obj/.dae), out (.glb), keep / drop (regex on object names), box [x0,y0,z0,x1,y1,z1],
#   dropmat (regex: delete faces with that material), rotz / rotx (deg; model FRONT must face Blender -Y = three.js +Z),
#   height (m, 0 = keep) | scale, tris (decimate target), maxtex (px), texmat {mat regex: {color, normal, rough, metal, alpha, orm_unity}},
#   tint [r,g,b] / tintmat {regex: [r,g,b]}, rough / metal (defaults for unlinked sockets), smooth (deg, re-shade by angle),
#   alpha (regex of materials that are alpha-tested cards), ds (regex of materials to export double sided), emit {regex: [r,g,b,strength]},
#   weld (m, default 0.0005; 0 = off), webp (bool), noflipgreen... Origin: ground (z min -> 0), footprint centre.
# Prints RESULT {json}.
import bpy, bmesh, sys, os, re, json, math, mathutils
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
S = json.loads(argv[0]); src = S['src']; out = S['out']
e = src.lower()
if e.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if e.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=src)
    elif e.endswith('.obj'): bpy.ops.wm.obj_import(filepath=src)
    else: bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
folder = os.path.dirname(src)
texdir = S.get('texdir') or next((d for d in (os.path.join(folder, 'textures'), os.path.join(os.path.dirname(folder), 'textures')) if os.path.isdir(d)), folder)
dg = bpy.context.evaluated_depsgraph_get()
box = S.get('box'); keep = S.get('keep'); drop = S.get('drop')
objs = []
for o in [o for o in sc.objects if o.type == 'MESH' and (o.visible_get() or S.get('hidden'))]:
    if keep and not re.search(keep, o.name): continue
    if drop and re.search(drop, o.name): continue
    if box:
        bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]; c = sum(bb, mathutils.Vector()) / 8
        if not all(box[i] <= c[i] <= box[i + 3] for i in range(3)): continue
    if S.get('dropbox'):   # [new2] drop objects whose bounds centre lies in any of these boxes (e.g. a cabin interior)
        bb = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]; c = sum(bb, mathutils.Vector()) / 8
        if any(all(B[i] <= c[i] <= B[i + 3] for i in range(3)) for B in S['dropbox']): continue
    ev = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg); me.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0: me.flip_normals()
    n = bpy.data.objects.new(o.name + '_w', me); sc.collection.objects.link(n); objs.append(n)
for o in list(sc.objects):
    if o not in objs: bpy.data.objects.remove(o, do_unlink=True)
if not objs: print('CONVERT-ERROR nothing selected', src); sys.exit(0)
if S.get('arrange'):
    # composite: [{keep: regex, pos: [x,y,z], rotz: deg, rot: [rx,ry,rz] deg, scale: s | [sx,sy,sz], pre_tris: n}] — each piece is recentred to its own base-centre first
    made = []
    for it in S['arrange']:
        srcs = [o for o in objs if re.search(it['keep'], o.name[:-2])]
        if not srcs: print('ARRANGE-MISS', it['keep']); continue
        me2 = bpy.data.meshes.new('piece'); bm = bmesh.new()
        for o in srcs:
            base = len(me2.materials)
            idx = {}
            for i, m in enumerate(o.data.materials):
                if m.name not in [x.name for x in me2.materials]: me2.materials.append(m)
                idx[i] = [x.name for x in me2.materials].index(m.name)
            t = bmesh.new(); t.from_mesh(o.data)
            for f in t.faces: f.material_index = idx.get(f.material_index, 0)
            tmp = bpy.data.meshes.new('t'); t.to_mesh(tmp); t.free(); bm.from_mesh(tmp)
        bm.to_mesh(me2); bm.free()
        co = np.empty(len(me2.vertices) * 3, np.float32); me2.vertices.foreach_get('co', co); co = co.reshape(-1, 3); lo = co.min(0); hi = co.max(0)
        T = mathutils.Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
        sc_ = it.get('scale', 1.0); sc_ = [sc_] * 3 if not isinstance(sc_, list) else sc_
        R = mathutils.Euler([math.radians(a) for a in it.get('rot', [0, 0, it.get('rotz', 0)])], 'XYZ').to_matrix().to_4x4()
        me2.transform(mathutils.Matrix.Translation(it.get('pos', [0, 0, 0])) @ R @ mathutils.Matrix.Diagonal((*sc_, 1)) @ T)
        if sc_[0] * sc_[1] * sc_[2] < 0: me2.flip_normals()
        n = bpy.data.objects.new('piece_w', me2); sc.collection.objects.link(n); made.append(n)
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    objs = made
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
if len(objs) > 1: bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active; me = ob.data

def img(name):
    for p in (name, os.path.join(texdir, name), os.path.join(folder, name)):
        if os.path.isfile(p): return bpy.data.images.load(p, check_existing=True)
    print('TEX-MISSING', name); return None
def principled(m):
    if not m or not m.use_nodes: return None, None
    return m.node_tree, next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
def link_tex(nt, b, sock, image, noncolor=False):
    for l in list(b.inputs[sock].links): nt.links.remove(l)
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = image
    if noncolor: image.colorspace_settings.name = 'Non-Color'
    nt.links.new(t.outputs['Color'], b.inputs[sock]); return t
def orm_from_unity(path, name):
    """Unity MetallicSmoothness (R metal, A smoothness) -> glTF ORM (G rough, B metal)"""
    im = img(path); 
    if not im: return None
    w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px); px = px.reshape(-1, 4)
    o = np.ones_like(px); o[:, 1] = 1.0 - px[:, 3]; o[:, 2] = px[:, 0]
    if im.channels < 4 or px[:, 3].min() > 0.999: o[:, 1] = 0.6
    n = bpy.data.images.new(name + '_orm', w, h, alpha=False); n.colorspace_settings.name = 'Non-Color'; n.pixels.foreach_set(o.ravel()); n.pack(); return n

if S.get('newmat') and not any(me.materials):
    nm = bpy.data.materials.new('Body'); nm.use_nodes = True; me.materials.append(nm)
alpha_rx = S.get('alpha'); ds_rx = S.get('ds'); has_alpha = False
for m in me.materials:
    nt, b = principled(m)
    if not b:
        if m: print('MATINFO', m.name, 'no principled'); 
        continue
    for rx, tf in (S.get('texmat') or {}).items():
        if not re.search(rx, m.name): continue
        if tf.get('color') and img(tf['color']): link_tex(nt, b, 'Base Color', img(tf['color']))
        if tf.get('rough') and img(tf['rough']): link_tex(nt, b, 'Roughness', img(tf['rough']), True)
        if tf.get('metal') and img(tf['metal']): link_tex(nt, b, 'Metallic', img(tf['metal']), True)
        if tf.get('alpha') and img(tf['alpha']):
            t = link_tex(nt, b, 'Alpha', img(tf['alpha']), True)
            if tf.get('alpha_from') == 'A': 
                for l in list(b.inputs['Alpha'].links): nt.links.remove(l)
                nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
        if tf.get('color_alpha'):   # use the base colour image's own alpha channel
            l = b.inputs['Base Color'].links
            if l and l[0].from_node.type == 'TEX_IMAGE': nt.links.new(l[0].from_node.outputs['Alpha'], b.inputs['Alpha'])
        if tf.get('orm_unity'):
            o = orm_from_unity(tf['orm_unity'], m.name)
            if o:
                t = nt.nodes.new('ShaderNodeTexImage'); t.image = o; sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs['Color'], sp.inputs['Color'])
                for sk in ('Roughness', 'Metallic'):
                    for l in list(b.inputs[sk].links): nt.links.remove(l)
                nt.links.new(sp.outputs['Green'], b.inputs['Roughness']); nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
        if tf.get('emit') and img(tf['emit']):   # [new2] emission map (neon tubes): Emission Color <- image, strength emit_k
            link_tex(nt, b, 'Emission Color', img(tf['emit'])); b.inputs['Emission Strength'].default_value = tf.get('emit_k', 1.0)
        if tf.get('normal') and img(tf['normal']):
            for l in list(b.inputs['Normal'].links): nt.links.remove(l)
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(tf['normal']); t.image.colorspace_settings.name = 'Non-Color'
            nmn = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nmn.inputs['Color']); nt.links.new(nmn.outputs['Normal'], b.inputs['Normal'])
        if tf.get('nonormal'):
            for l in list(b.inputs['Normal'].links): nt.links.remove(l)
        if 'rough_v' in tf:
            for l in list(b.inputs['Roughness'].links): nt.links.remove(l)
            b.inputs['Roughness'].default_value = tf['rough_v']
        if 'metal_v' in tf:
            for l in list(b.inputs['Metallic'].links): nt.links.remove(l)
            b.inputs['Metallic'].default_value = tf['metal_v']
        if 'color_v' in tf:
            for l in list(b.inputs['Base Color'].links): nt.links.remove(l)
            b.inputs['Base Color'].default_value = (*tf['color_v'], 1)
        break
    for sk in S.get('clear_sockets', []):   # [assets] e.g. 'Transmission Weight' / 'Emission Color': drop baked glass / glow maps the game should not see
        if sk in b.inputs:
            for l in list(b.inputs[sk].links): nt.links.remove(l)
            if sk.startswith('Transmission'): b.inputs[sk].default_value = 0.0
    if 'rough' in S and not b.inputs['Roughness'].links: b.inputs['Roughness'].default_value = S['rough']
    if 'metal' in S and not b.inputs['Metallic'].links: b.inputs['Metallic'].default_value = S['metal']
    for rx, t in (S.get('tintmat') or ({'.': S['tint']} if 'tint' in S else {})).items():
        if re.search(rx, m.name):
            l = b.inputs['Base Color'].links
            if l:   # multiply the texture
                mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1.0
                nt.links.new(l[0].from_socket, mix.inputs[6]); mix.inputs[7].default_value = (*t, 1); nt.links.new(mix.outputs[2], b.inputs['Base Color'])
            else:
                c = b.inputs['Base Color'].default_value; b.inputs['Base Color'].default_value = (c[0] * t[0], c[1] * t[1], c[2] * t[2], 1)
    for rx, ev in (S.get('emit') or {}).items():
        if re.search(rx, m.name):
            for l in list(b.inputs['Emission Color'].links): nt.links.remove(l)
            b.inputs['Emission Color'].default_value = (*ev[:3], 1); b.inputs['Emission Strength'].default_value = ev[3]
    for rx, hv in (S.get('hue') or {}).items():   # {mat regex: [hue shift 0..1, sat mult, val mult]}
        l = b.inputs['Base Color'].links
        if re.search(rx, m.name) and l and l[0].from_node.type == 'TEX_IMAGE':
            hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Hue'].default_value = 0.5 + hv[0]; hs.inputs['Saturation'].default_value = hv[1]; hs.inputs['Value'].default_value = hv[2]
            im0 = l[0].from_node.image; w0, h0 = im0.size; px = np.empty(w0 * h0 * 4, np.float32); im0.pixels.foreach_get(px); px = px.reshape(-1, 4)
            import colorsys
            r, g, bl = px[:, 0], px[:, 1], px[:, 2]; mx_ = px[:, :3].max(1); mn_ = px[:, :3].min(1); d = mx_ - mn_ + 1e-9
            hh = np.where(mx_ == r, ((g - bl) / d) % 6, np.where(mx_ == g, (bl - r) / d + 2, (r - g) / d + 4)) / 6.0
            ss = np.where(mx_ > 0, d / (mx_ + 1e-9), 0); vv = mx_
            hh = (hh + hv[0]) % 1.0; ss = np.clip(ss * hv[1], 0, 1); vv = np.clip(vv * hv[2], 0, 1)
            i = np.floor(hh * 6).astype(int) % 6; f = hh * 6 - np.floor(hh * 6); p_ = vv * (1 - ss); q_ = vv * (1 - f * ss); t_ = vv * (1 - (1 - f) * ss)
            rr = np.choose(i, [vv, q_, p_, p_, t_, vv]); gg = np.choose(i, [t_, vv, vv, q_, p_, p_]); bb_ = np.choose(i, [p_, p_, t_, vv, vv, q_])
            nim = bpy.data.images.new(im0.name + '_hue', w0, h0, alpha=True); o_ = np.stack([rr, gg, bb_, px[:, 3]], 1).astype(np.float32); nim.pixels.foreach_set(o_.ravel()); nim.pack()
            l[0].from_node.image = nim; nt.nodes.remove(hs)
    a_linked = bool(b.inputs['Alpha'].links)
    if alpha_rx and re.search(alpha_rx, m.name) and not a_linked:
        l = b.inputs['Base Color'].links
        if l and l[0].from_node.type == 'TEX_IMAGE': nt.links.new(l[0].from_node.outputs['Alpha'], b.inputs['Alpha']); a_linked = True
    if a_linked and alpha_rx is not None and not re.search(alpha_rx or '$^', m.name):
        for l in list(b.inputs['Alpha'].links): nt.links.remove(l)
        b.inputs['Alpha'].default_value = 1.0; a_linked = False
    if a_linked: has_alpha = True
    m.use_backface_culling = not (ds_rx and re.search(ds_rx, m.name)) and not a_linked
    def desc(sk):
        l = b.inputs[sk].links
        if not l: v = b.inputs[sk].default_value; return (round(v, 2) if isinstance(v, float) else [round(x, 2) for x in v][:3]) if sk != 'Normal' else '-'
        n = l[0].from_node
        while n.type not in ('TEX_IMAGE',) and any(i.links for i in n.inputs): n = next(i.links[0].from_node for i in n.inputs if i.links)
        return (n.image.name if n.type == 'TEX_IMAGE' and n.image else n.type)
    print('MATINFO', m.name, {k: desc(k) for k in ('Base Color', 'Roughness', 'Metallic', 'Normal', 'Alpha')}, 'emit', round(b.inputs['Emission Strength'].default_value, 2))

if S.get('dropmat'):
    mn_ = [m.name if m else '' for m in me.materials]; bmd = bmesh.new(); bmd.from_mesh(me)
    bmesh.ops.delete(bmd, geom=[f for f in bmd.faces if re.search(S['dropmat'], mn_[f.material_index] if f.material_index < len(mn_) else '')], context='FACES'); bmd.to_mesh(me); bmd.free()
if S.get('mergemat'):   # [cc] {mat regex: target material name}: faces of matching materials take the target's material (fewer draws per instance); unused slots are removed
    mn_ = [m.name if m else '' for m in me.materials]
    for rx, tgt in S['mergemat'].items():
        if tgt not in mn_: print('note mergemat target missing', tgt); continue
        ti = mn_.index(tgt)
        for p_ in me.polygons:
            if p_.material_index < len(mn_) and mn_[p_.material_index] != tgt and re.search(rx, mn_[p_.material_index]): p_.material_index = ti
    usedi = sorted({p_.material_index for p_ in me.polygons}); remap = {o_: n_ for n_, o_ in enumerate(usedi)}; keepm = [me.materials[i] for i in usedi]
    want = [remap[p_.material_index] for p_ in me.polygons]
    me.materials.clear()
    for m_ in keepm: me.materials.append(m_)
    me.polygons.foreach_set('material_index', want)   # after the slots are rebuilt (clearing them resets the indices)
if S.get('clip'):   # drop faces with a vertex outside [min,max] on an axis (source coords): {"axis":0,"min":..,"max":..}
    bmc = bmesh.new(); bmc.from_mesh(me); ax = S['clip']['axis']; lo = S['clip'].get('min', -1e9); hi = S['clip'].get('max', 1e9)
    bmesh.ops.delete(bmc, geom=[f for f in bmc.faces if any(v.co[ax] < lo or v.co[ax] > hi for v in f.verts)], context='FACES'); bmc.to_mesh(me); bmc.free()
if S.get('rotz'): me.transform(mathutils.Matrix.Rotation(math.radians(S['rotz']), 4, 'Z'))
if S.get('rotx'): me.transform(mathutils.Matrix.Rotation(math.radians(S['rotx']), 4, 'X'))
if S.get('nonuniform'): me.transform(mathutils.Matrix.Diagonal((*S['nonuniform'], 1)))
vs = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', vs); vs = vs.reshape(-1, 3)
mn = vs.min(0); mx = vs.max(0)
H = S.get('height', 0); s = (H / (mx[2] - mn[2]) if H else 1.0) * S.get('scale', 1.0)
if S.get('length'): s = S['length'] / max(mx[0] - mn[0], mx[1] - mn[1])
cx, cy = S.get('pivot') or ((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2)
if S.get('pivot_pole'):   # lamp / pole props: origin at the pole base, not the footprint centre
    low = vs[vs[:, 2] < mn[2] + 0.2 * (mx[2] - mn[2])]; cx, cy = float(np.median(low[:, 0])), float(np.median(low[:, 1]))
me.transform(mathutils.Matrix.Scale(s, 4) @ mathutils.Matrix.Translation((-cx, -cy, -mn[2] + S.get('sink', 0) / s)))
ntri = lambda: sum(len(p.vertices) - 2 for p in me.polygons)
tris0 = ntri()
bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
weld = S.get('weld', 0.0005)
if weld:
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=weld); bpy.ops.object.mode_set(mode='OBJECT')
if S.get('tris') and ntri() > S['tris']:
    m = ob.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = S['tris'] / ntri(); m.use_collapse_triangulate = True
    if S.get('dec_mat'):   # only decimate faces of matching materials (keeps alpha cards intact)
        names = [mm.name if mm else '' for mm in me.materials]; vg = ob.vertex_groups.new(name='dec'); vi = set(); mt_ = 0
        for p_ in me.polygons:
            if re.search(S['dec_mat'], names[p_.material_index]): vi.update(p_.vertices); mt_ += len(p_.vertices) - 2
        vg.add(list(vi), 1.0, 'REPLACE'); m.vertex_group = 'dec'; m.ratio = max(0.02, (S['tris'] - (ntri() - mt_)) / max(mt_, 1))
    if S.get('dec_uv', True): m.delimit = {'UV'} if False else m.delimit
    bpy.ops.object.modifier_apply(modifier='dec')
if S.get('smooth'):
    try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(S['smooth']))
    except Exception as ex: print('note smooth', ex)
if S.get('flatten'):
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = ca
    for p in me.polygons:
        mm = me.materials[p.material_index] if me.materials else None; c = (0.8, 0.8, 0.8, 1)
        nt, bb = principled(mm)
        if bb: c = tuple(bb.inputs['Base Color'].default_value)
        elif mm: c = tuple(mm.diffuse_color)
        for li in p.loop_indices: ca.data[li].color = c
    nm = bpy.data.materials.new('flat'); nm.use_nodes = True; bb = nm.node_tree.nodes.get('Principled BSDF')
    vc = nm.node_tree.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; nm.node_tree.links.new(vc.outputs['Color'], bb.inputs['Base Color'])
    bb.inputs['Roughness'].default_value = S.get('rough', 0.6); bb.inputs['Metallic'].default_value = S.get('metal', 0.3)
    me.materials.clear(); me.materials.append(nm)
face_info = None
if S.get('face'):   # give the advert / screen panel its own 'Face' material with 0..1 UVs so the game can retexture it
    F = S['face']; ax = {'x': 0, 'y': 1}[F.get('axis', 'y')]; sg = F.get('sign', -1); ua = 1 - ax
    fm = bpy.data.materials.new('Face'); fm.use_nodes = True; fb = fm.node_tree.nodes.get('Principled BSDF')
    fb.inputs['Base Color'].default_value = (*F.get('color', [0.85, 0.85, 0.85]), 1); fb.inputs['Roughness'].default_value = F.get('rough', 0.55)
    if F.get('emit'): fb.inputs['Emission Color'].default_value = (*F['emit'][:3], 1); fb.inputs['Emission Strength'].default_value = F['emit'][3]
    me.materials.append(fm); fi = len(me.materials) - 1
    bm = bmesh.new(); bm.from_mesh(me); uvl = bm.loops.layers.uv.verify()
    sel = [f for f in bm.faces if f.normal[ax] * sg > 0.95 and f.calc_area() > F.get('min_area', 1.0)]
    if sel:
        us = [v.co[ua] for f in sel for v in f.verts]; zs = [v.co[2] for f in sel for v in f.verts]
        u0, u1, z0, z1 = min(us), max(us), min(zs), max(zs)
        flip = (sg > 0) if ax == 1 else (sg < 0)      # viewer's right-hand direction along the in-plane axis
        for f in sel:
            f.material_index = fi
            for l in f.loops:
                u = (l.vert.co[ua] - u0) / (u1 - u0); l[uvl].uv = ((1 - u) if flip else u, 1.0 - (l.vert.co[2] - z0) / (z1 - z0))   # v flipped: the glTF exporter flips it back, so three.js textures with the default flipY (CanvasTexture, TextureLoader) read upright
        face_info = {'material': 'Face', 'size': [round(u1 - u0, 3), round(z1 - z0, 3)], 'faces': len(sel)}
    else: print('note face: nothing matched')
    bm.to_mesh(me); bm.free()
try: bpy.ops.object.material_slot_remove_unused()
except Exception: pass
mt = S.get('maxtex', 1024); used = set()
for m in me.materials:
    if m and m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image: used.add(n.image)
for im in used:
    w, h = im.size[0], im.size[1]
    if not w: continue
    f = min(1.0, mt / max(w, h))
    if f < 1:
        im.scale(max(4, int(w * f)), max(4, int(h * f)))
        # the glTF exporter copies an unchanged-format source file verbatim (ignoring the resize): detach from the file
        w2, h2 = im.size; px = np.empty(w2 * h2 * 4, np.float32); im.pixels.foreach_get(px)
        nim = bpy.data.images.new(im.name + '_s', w2, h2, alpha=im.channels == 4 and im.alpha_mode != 'NONE'); nim.colorspace_settings.name = im.colorspace_settings.name
        nim.pixels.foreach_set(px); nim.pack(); im.user_remap(nim)
vs = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', vs); vs = vs.reshape(-1, 3)
size = [round(float(vs[:, i].max() - vs[:, i].min()), 3) for i in range(3)]
extra = {}
if S.get('pivot_pole'): extra['origin'] = 'pole-base'
if S.get('lamp'):   # where the light source is (three.js coords), for the game's SpotLight / glow sprite
    L_ = S['lamp']; pos = None; names = [m.name if m else '' for m in me.materials]
    if L_.get('mat'):
        pts = [me.vertices[v].co for p_ in me.polygons if re.search(L_['mat'], names[p_.material_index]) for v in p_.vertices]
        if pts: pos = sum(pts, mathutils.Vector()) / len(pts); extra['emissive'] = next(n for n in names if re.search(L_['mat'], n))
    if pos is None:   # the lamp head = the part farthest from the pole axis in the upper 40 %
        up = vs[vs[:, 2] > vs[:, 2].max() * 0.6]; d = np.hypot(up[:, 0], up[:, 1]); far = up[d > d.max() - L_.get('head', 0.45)]; pos = far.mean(0)
    extra['lights'] = {'positions': [[round(float(pos[0]), 2), round(float(pos[2]) - L_.get('drop', 0.0), 2), round(float(-pos[1]), 2)]], 'aim': 'down', 'kind': L_.get('kind', 'street lamp')}
os.makedirs(os.path.dirname(out), exist_ok=True)
webp = S.get('webp', has_alpha)
kw = dict(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_materials='EXPORT', export_yup=True,
          export_vertex_color='ACTIVE' if S.get('flatten') else 'NONE', export_image_format='WEBP' if webp else 'JPEG', export_tangents=False)
try: bpy.ops.export_scene.gltf(**kw, export_image_quality=S.get('quality', 85 if webp else 87))
except TypeError: bpy.ops.export_scene.gltf(**kw, export_jpeg_quality=87)
print('RESULT ' + json.dumps({'name': S.get('name'), 'size': [size[0], size[2], size[1]], 'tris': ntri(), 'tris0': tris0, 'scale': round(float(s), 4), 'alpha': has_alpha,
                              'mats': [m.name for m in me.materials if m], 'bytes': os.path.getsize(out), **({'face': face_info} if face_info else {}), **extra}))
