# [assets] CherryBlossoms.blend (three cherry trees, each = 'structure*' bark mesh + 'foliage*' blossom cards, 16 tris per card)
# -> one .blend per tree, ready for conv.py: every blossom card rebuilt as a 4-triangle bent card (its UV corners + the middle
# column), grown a little (fuller crowns at the lower card count), the bark decimated. Paths made absolute.
#   blender -b -t 2 --factory-startup --disable-autoexec -P prep_cherry.py -- <CherryBlossoms.blend> <outdir> [cardGrow] [barkTris...]
import bpy, bmesh, sys, os, math, random
import numpy as np
a = sys.argv[sys.argv.index('--') + 1:]
src, outdir = a[0], a[1]; grow = float(a[2]) if len(a) > 2 else 1.3
bark_t = [int(x) for x in a[3:]] or [5000, 9000, 6000]
pairs = [('structure', 'foliage', 'cherry_a'), ('structure.001', 'foliage.001', 'cherry_big'), ('structure.002', 'foliage.002', 'cherry_b')]
os.makedirs(outdir, exist_ok=True)
for k, (sn, fn, name) in enumerate(pairs):
    bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
    for im in bpy.data.images:
        if im.filepath: im.filepath = os.path.normpath(bpy.path.abspath(im.filepath))
    sc = bpy.context.scene
    for o in list(sc.objects):
        if o.name not in (sn, fn): bpy.data.objects.remove(o, do_unlink=True)
    fo = bpy.data.objects[fn]; st = bpy.data.objects[sn]
    # ---- cards
    bm = bmesh.new(); bm.from_mesh(fo.data); uvl = bm.loops.layers.uv.active
    bm.faces.ensure_lookup_table(); seen = set(); cards = []
    for f in bm.faces:
        if f.index in seen: continue
        stck = [f]; comp = []; seen.add(f.index)
        while stck:
            g = stck.pop(); comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); stck.append(h)
        cards.append(comp)
    rnd = random.Random(7 + k)
    nb = bmesh.new(); nuv = nb.loops.layers.uv.new('UVMap')
    for comp in cards:
        pts = {}   # vert -> uv
        for f in comp:
            for l in f.loops: pts[l.vert.index] = (l.vert.co.copy(), tuple(l[uvl].uv))
        P = list(pts.values()); uvs = np.array([p[1] for p in P]); u0, v0 = uvs.min(0); u1, v1 = uvs.max(0); um = (u0 + u1) / 2
        def near(u, v):
            i = int(np.argmin((uvs[:, 0] - u) ** 2 + (uvs[:, 1] - v) ** 2)); return P[i]
        corners = [near(u0, v0), near(um, v0), near(u1, v0), near(u1, v1), near(um, v1), near(u0, v1)]
        c = sum((p[0] for p in corners), corners[0][0] * 0) / 6
        s = grow * (0.9 + rnd.random() * 0.25)
        vs = [nb.verts.new(c + (p[0] - c) * s) for p in corners]
        for tri in ((0, 1, 4), (0, 4, 5), (1, 2, 3), (1, 3, 4)):
            ff = nb.faces.new([vs[i] for i in tri])
            for l, i in zip(ff.loops, tri): l[nuv].uv = corners[i][1]
    nb.to_mesh(fo.data); nb.free(); bm.free()
    for uvn in [u.name for u in fo.data.uv_layers if u.name != 'UVMap']: fo.data.uv_layers.remove(fo.data.uv_layers[uvn])
    # ---- bark
    ntri = len(st.data.polygons)
    if ntri > bark_t[k]:
        bpy.context.view_layer.objects.active = st
        m = st.modifiers.new('dec', 'DECIMATE'); m.ratio = bark_t[k] / ntri; m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='dec')
    print('PREP', name, 'cards', len(cards), 'foliage tris', len(fo.data.polygons), 'bark tris', len(st.data.polygons))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(outdir, name + '.blend'))
