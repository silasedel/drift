# [env4] Vineyard olive from Valery.Li's "African Olive" (Sketchfab, CC BY 4.0; 935k triangles, every leaf modelled) ->
# what the game instances (dress_vine.js):
#   public/drift/props/vine_olive4.glb        trunk_near (~3.5k tris) and trunk_far (~500 tris): the real gnarled bole and
#                                             limbs, decimated, with their bark UVs; twigs under ~22 cm dropped (the cards
#                                             carry them)
#   public/drift/props/vine_olive4.json       the leaf cards: { near: [...], far: [...] }, each [cx, cy, cz, ux, uy, uz,
#                                             vx, vy, vz, size, tile] in game space (Y up, unit = metres at sc 1)
#   public/drift/tex/vine_olive4_leaf.webp    14 x 14 atlas (olive4_post.py from the render): tile k is card k's own leaves rendered orthographically along
#                                             the card's normal (a billboard cloud: every card shows exactly the leaves it
#                                             stands for), top sides grey-green, undersides silver, deeper leaves darker
#   public/drift/tex/vine_olive4_leaf_nrm.jpg  the same leaves' normals in card space (tangent-space normal map)
#   public/drift/tex/vine_olive4_bark_col.jpg / _nrm.jpg   the model's bark, 256 x 1024
# The leaves are clustered by k-means on their faces (near 160 cards, far 36); cards face out from the crown, tilted up.
#   blender -b --factory-startup -P tools/vine/bl_olive_env4.py -- <AfricanOlive_High.fbx> <textures dir> <repo public dir> <scratch dir>
import bpy, bmesh, sys, os, json, math, numpy as np
from mathutils import Vector

fbx, texdir, pub, scratch = sys.argv[-4:]
HEIGHT = 4.4            # game metres at sc 1 (a mature Tuscan olive, 3.5-5.8 m across the instance scales)
NEAR_K, FAR_K, GRID, TILE = 160, 36, 14, 146
SS = 2                  # supersampling of the atlas render
rng = np.random.default_rng(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
src = [o for o in bpy.data.objects if o.type == 'MESH'][0]
me = src.data
mats = [m.name for m in me.materials]
nf = len(me.polygons)
mi = np.zeros(nf, np.int32); me.polygons.foreach_get('material_index', mi)
co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
zmax = co[:, 2].max(); S = HEIGHT / zmax
print('[olive] faces', nf, 'height', zmax, 'scale', S)

LEAF = {mats.index(n) for n in mats if 'Leaf' in n}
BARK = {mats.index(n) for n in mats if 'Bark' in n or 'Cap' in n}

# ------------------------------------------------------------------ bark: drop the twigs, decimate twice
def bark_object(name, ratio_target, twig=0.22):
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    kill = [f for f in bm.faces if f.material_index not in BARK]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.scale(bm, vec=(S, S, S), verts=bm.verts)
    # loose parts: drop the small ones (twigs the leaf cards cover)
    bm.faces.ensure_lookup_table(); seen = set(); drop = []
    for f in bm.faces:
        if f.index in seen: continue
        stack = [f]; part = []; seen.add(f.index)
        while stack:
            g = stack.pop(); part.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); stack.append(h)
        vs = {v for g in part for v in g.verts}; P = np.array([v.co[:] for v in vs])
        ext = (P.max(0) - P.min(0)).max()
        if ext < twig and P[:, 2].min() > 0.6: drop += part
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    m2 = bpy.data.meshes.new(name); bm.to_mesh(m2); bm.free()
    o = bpy.data.objects.new(name, m2); bpy.context.scene.collection.objects.link(o)
    n0 = len(m2.polygons)
    mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = min(1.0, ratio_target / max(1, n0)); mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='dec'); o.select_set(False)
    m2 = o.data
    for p in m2.polygons: p.use_smooth = True
    print('[olive]', name, n0, '->', len(m2.polygons))
    return o

tn = bark_object('trunk_near', 3400)
tf = bark_object('trunk_far', 480, 0.7)   # far: only the bole and the main limbs
bmat = bpy.data.materials.new('olive_bark')
for o in (tn, tf):
    o.data.materials.clear(); o.data.materials.append(bmat)
    # keep only the first UV map (the bark)
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])

TRUNKS_ONLY = bool(os.environ.get('OLIVE_TRUNKS_ONLY'))   # re-export the trunks, keep the atlas and cards
# ------------------------------------------------------------------ leaves: faces, centres, k-means clusters
lf = np.where(np.isin(mi, list(LEAF)))[0]
ls = np.zeros(nf, np.int32); me.polygons.foreach_get('loop_start', ls)
lt = np.zeros(nf, np.int32); me.polygons.foreach_get('loop_total', lt)
lv = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
cen = np.zeros(nf * 3, np.float32); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3) * S
area = np.zeros(nf, np.float32); me.polygons.foreach_get('area', area)
LC = cen[lf]; LA = area[lf] * S * S
lo, hi = LC.min(0), LC.max(0); crown = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2] + (hi[2] - lo[2]) * 0.45])
print('[olive] leaf faces', len(lf), 'crown', lo, hi)

def kmeans(X, K, it=18):
    C = X[rng.choice(len(X), K, replace=False)].copy()
    for _ in range(it):
        lab = np.empty(len(X), np.int32)
        for a in range(0, len(X), 60000):
            d = ((X[a:a + 60000, None, :] - C[None]) ** 2).sum(-1); lab[a:a + 60000] = d.argmin(1)
        for k in range(K):
            m = lab == k
            if m.any(): C[k] = X[m].mean(0)
            else: C[k] = X[rng.integers(len(X))]
    return lab, C

uvl = me.uv_layers[0].data; uvs = np.zeros(len(me.loops) * 2, np.float32); uvl.foreach_get('uv', uvs); uvs = uvs.reshape(-1, 2)

# atlas scene geometry: every cluster's faces moved into its tile (card space -> tile on the XY plane, outward = +Z)
verts, faces, fuv, fmat, fdep = [], [], [], [], []
cards = {'near': [], 'far': []}
tile_world = 1.0
def add_cluster(face_ids, tile, center, n):
    up = np.array([0, 0, 1.0]); u = np.cross(up, n); u = u / (np.linalg.norm(u) + 1e-9) if np.linalg.norm(u) > 1e-4 else np.array([1.0, 0, 0]); v = np.cross(n, u)
    vids = np.concatenate([lv[ls[f]:ls[f] + lt[f]] for f in face_ids]); P = co[vids] * S - center
    pu, pv, pn = P @ u, P @ v, P @ n
    cu, cv = (np.percentile(pu, 1) + np.percentile(pu, 99)) / 2, (np.percentile(pv, 1) + np.percentile(pv, 99)) / 2
    side = max(np.percentile(pu, 99) - np.percentile(pu, 1), np.percentile(pv, 99) - np.percentile(pv, 1)) * 1.08 + 0.02
    c2 = center + u * cu + v * cv
    tx, ty = tile % GRID, tile // GRID; k = tile_world / side
    z0, z1 = pn.min(), pn.max()
    for f in face_ids:
        base = len(verts); ids = lv[ls[f]:ls[f] + lt[f]]
        for j, vi in enumerate(ids):
            p = co[vi] * S - c2
            verts.append(((tx + 0.5) * tile_world + (p @ u) * k, (ty + 0.5) * tile_world + (p @ v) * k, (p @ n) * k))
            fuv.append(uvs[ls[f] + j]); fdep.append((p @ n - z0) / max(1e-4, z1 - z0))
        faces.append(list(range(base, base + len(ids)))); fmat.append(mi[f])
    # game space: x, z_blender -> y, -y_blender -> z
    g = lambda a: [round(float(a[0]), 4), round(float(a[2]), 4), round(float(-a[1]), 4)]
    return g(c2) + g(u) + g(v) + [round(float(side), 4), tile]

for key, K, t0 in ((('near', NEAR_K, 0), ('far', FAR_K, NEAR_K)) if not TRUNKS_ONLY else ()):
    lab, C = kmeans(LC, K)
    for k in range(K):
        ids = lf[lab == k]
        if not len(ids): continue
        c = (LC[lab == k] * LA[lab == k, None]).sum(0) / LA[lab == k].sum()
        r = c - crown; r[2] *= 0.7; n = r / (np.linalg.norm(r) + 1e-9); n = n + np.array([0, 0, 0.3]); n /= np.linalg.norm(n)
        cards[key].append(add_cluster(ids, t0 + k, c, n))
    print('[olive]', key, len(cards[key]), 'cards')

am = bpy.data.meshes.new('atlas'); am.from_pydata(verts, [], faces)
uvL = am.uv_layers.new(name='UVMap'); fl = np.array(fuv, np.float32).reshape(-1)
uvL.data.foreach_set('uv', fl[:len(am.loops) * 2])
dep = am.color_attributes.new('dep', 'FLOAT_COLOR', 'CORNER'); dd = np.repeat(np.array(fdep, np.float32), 4).reshape(-1, 4); dd[:, 3] = 1
dep.data.foreach_set('color', dd.reshape(-1))
ao = bpy.data.objects.new('atlas', am); bpy.context.scene.collection.objects.link(ao)
mi_map = {m: i for i, m in enumerate(sorted(set(fmat)))}
for m in sorted(set(fmat)): am.materials.append(bpy.data.materials.new('L' + str(m)))
am.polygons.foreach_set('material_index', np.array([mi_map[m] for m in fmat], np.int32))

def leaf_img(mname):
    f = 'AfricanOliveSingleLeaf.png' if 'Single' in mname else 'AfricanOliveLeaf.png'
    im = bpy.data.images.get(f) or bpy.data.images.load(os.path.join(texdir, f)); return im
def setup(pass_):
    for m, i in mi_map.items():
        mt = am.materials[i]; mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial'); tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = leaf_img(mats[m]); tex.interpolation = 'Cubic'
        geo = nt.nodes.new('ShaderNodeNewGeometry'); attr = nt.nodes.new('ShaderNodeAttribute'); attr.attribute_name = 'dep'
        em = nt.nodes.new('ShaderNodeEmission'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mix = nt.nodes.new('ShaderNodeMixShader')
        thr = nt.nodes.new('ShaderNodeMath'); thr.operation = 'GREATER_THAN'; thr.inputs[1].default_value = 0.5
        nt.links.new(tex.outputs['Alpha'], thr.inputs[0]); nt.links.new(thr.outputs[0], mix.inputs[0])
        nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(em.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs[0])
        if pass_ == 'col':
            # top: the texture greyed toward an olive's dark grey-green; underside (facing away): silver
            hsv = nt.nodes.new('ShaderNodeHueSaturation'); hsv.inputs['Saturation'].default_value = 0.62; hsv.inputs['Value'].default_value = 0.92
            nt.links.new(tex.outputs['Color'], hsv.inputs['Color'])
            under = nt.nodes.new('ShaderNodeMix'); under.data_type = 'RGBA'; under.blend_type = 'MIX'; under.inputs[0].default_value = 0.62
            under.inputs[7].default_value = (0.36, 0.39, 0.32, 1)   # linear: a silvery grey-green underside
            nt.links.new(hsv.outputs['Color'], under.inputs[6])
            sel = nt.nodes.new('ShaderNodeMix'); sel.data_type = 'RGBA'
            nt.links.new(geo.outputs['Backfacing'], sel.inputs[0]); nt.links.new(hsv.outputs['Color'], sel.inputs[6]); nt.links.new(under.outputs[2], sel.inputs[7])
            # deeper in the card's own clump: darker (self-shadow, the dark gaps between the sprays)
            dm = nt.nodes.new('ShaderNodeMapRange'); dm.inputs['To Min'].default_value = 0.5; dm.inputs['To Max'].default_value = 1.0
            nt.links.new(attr.outputs['Fac'], dm.inputs['Value'])
            mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1.0
            nt.links.new(sel.outputs[2], mul.inputs[6]); nt.links.new(dm.outputs['Result'], mul.inputs[7])
            nt.links.new(mul.outputs[2], em.inputs['Color'])
        else:
            # card-space normal (world normal of the moved leaves), flipped toward the viewer, as 0..1
            flip = nt.nodes.new('ShaderNodeMath'); flip.operation = 'MULTIPLY_ADD'; flip.inputs[1].default_value = -2.0; flip.inputs[2].default_value = 1.0
            nt.links.new(geo.outputs['Backfacing'], flip.inputs[0])
            vs = nt.nodes.new('ShaderNodeVectorMath'); vs.operation = 'SCALE'; nt.links.new(geo.outputs['Normal'], vs.inputs[0]); nt.links.new(flip.outputs[0], vs.inputs['Scale'])
            # tilt the leaf normals halfway back toward the card normal (a card is a clump, not one flat leaf)
            mixn = nt.nodes.new('ShaderNodeMix'); mixn.data_type = 'VECTOR'; mixn.inputs[0].default_value = 0.45
            mixn.inputs[5].default_value = (0, 0, 1)
            nt.links.new(vs.outputs['Vector'], mixn.inputs[4])
            nrm = nt.nodes.new('ShaderNodeVectorMath'); nrm.operation = 'NORMALIZE'; nt.links.new(mixn.outputs[1], nrm.inputs[0])
            sc = nt.nodes.new('ShaderNodeVectorMath'); sc.operation = 'MULTIPLY_ADD'; sc.inputs[1].default_value = (0.5, 0.5, 0.5); sc.inputs[2].default_value = (0.5, 0.5, 0.5)
            nt.links.new(nrm.outputs[0], sc.inputs[0]); nt.links.new(sc.outputs[0], em.inputs['Color'])

sc = bpy.context.scene
eng = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
sc.render.engine = 'CYCLES'
sc.cycles.samples = 8; sc.cycles.use_denoising = False; sc.cycles.device = 'CPU'
sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 16
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = GRID * TILE * SS
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = GRID * tile_world; cam.clip_start = 0.01; cam.clip_end = 100
co_ = bpy.data.objects.new('c', cam); sc.collection.objects.link(co_); sc.camera = co_
co_.location = (GRID * tile_world / 2, GRID * tile_world / 2, 50); co_.rotation_euler = (0, 0, 0)
for o in (tn, tf, src): o.hide_render = True
os.makedirs(scratch, exist_ok=True)
for pass_, vt in ((('col', 'Standard'), ('nrm', 'Raw')) if not TRUNKS_ONLY else ()):
    setup(pass_); sc.view_settings.view_transform = vt; sc.view_settings.look = 'None'
    sc.render.filepath = os.path.join(scratch, 'olive_atlas_' + pass_ + '.png'); bpy.ops.render.render(write_still=True)
    print('[olive] rendered', pass_)

# ------------------------------------------------------------------ export the trunks (glTF, Y up), the cards
bpy.ops.object.select_all(action='DESELECT')
for o in (tn, tf): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(pub, 'drift/props/vine_olive4.glb'), use_selection=True, export_yup=True, export_apply=True,
                          export_normals=True, export_texcoords=True, export_materials='NONE', export_vertex_color='NONE', export_animations=False)
if not TRUNKS_ONLY: json.dump({'src': 'African Olive by Valery.Li (Sketchfab, CC BY 4.0)', 'height': HEIGHT, 'grid': GRID, 'crown': [float(crown[0]), float(crown[2]), float(-crown[1])], **cards},
          open(os.path.join(pub, 'drift/props/vine_olive4.json'), 'w'), separators=(',', ':'))
print('[olive] done')
