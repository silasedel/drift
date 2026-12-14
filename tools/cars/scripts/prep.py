# FULL LOCK car prep: source (.blend/.fbx/.obj/.glb) -> car.glb in the drift car frame + measure.json
#   blender -b --disable-autoexec --factory-startup -P prep.py -- <config.json> <out_dir>
# Car frame in Blender: forward +Y, right +X, up +Z  (glTF: forward -Z, right +X, up +Y). Origin on the ground, mid-wheelbase.
# Node layout: body / hub_XX -> [steer_XX ->] wheel_XX (+ caliper_XX under the hub).
# Materials are renamed "<role>:<orig>" so the runtime can upgrade them (paint, glass, lamp_head, tire...).
import bpy, sys, os, re, json, math
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
CFG = json.load(open(argv[0])); OUT = argv[1]
os.makedirs(OUT, exist_ok=True)
SRC = CFG['src']; low = SRC.lower()
def log(*a): print('[prep]', CFG.get('id'), *a, flush=True)
def rx(s): return re.compile(s, re.I) if s else None

if low.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=SRC, load_ui=False, use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if low.endswith('.fbx'): (bpy.ops.wm.fbx_import(filepath=SRC) if hasattr(bpy.ops.wm, 'fbx_import') and open(SRC, 'rb').read(20).startswith(b';') else bpy.ops.import_scene.fbx(filepath=SRC))
    elif low.endswith('.obj'): bpy.ops.wm.obj_import(filepath=SRC)
    else: bpy.ops.import_scene.gltf(filepath=SRC)
sc = bpy.context.scene
if CFG.get('findMissing'):
    try: bpy.ops.file.find_missing_files(directory=CFG.get('texdir'), find_all=True)
    except Exception as e: print('find missing failed', e)
TEXDIR = CFG.get('texdir') or os.path.join(os.path.dirname(SRC), 'textures')
if not os.path.isdir(TEXDIR): TEXDIR = os.path.dirname(SRC)
# texStem: relink images whose file is missing to a file in texdir with the same stem (Sketchfab re-exports rename
# .png -> .jpg; Blender's own search wants the exact name). "Tire_color.png.001" -> Tire_color.*
if CFG.get('texStem'):
    _stems = {}
    for f_ in sorted(os.listdir(TEXDIR)):
        _stems.setdefault(os.path.splitext(f_)[0].lower(), os.path.join(TEXDIR, f_))
    for im_ in bpy.data.images:
        if im_.packed_file or im_.source != 'FILE': continue
        p_ = bpy.path.abspath(im_.filepath)
        if p_ and os.path.exists(p_): continue
        st_ = re.sub(r'\.\d{3}$', '', os.path.basename(p_ or im_.name))
        st_ = os.path.splitext(st_)[0].lower() if re.search(r'\.(png|jpe?g|tga|bmp|tiff?|webp)$', st_, re.I) else st_.lower()
        hit = _stems.get(st_)
        if hit: im_.filepath = hit; im_.reload(); print('[prep] relinked', im_.name, '->', os.path.basename(hit))
        else: print('[prep] texture still missing', im_.name, p_)

# ---------------------------------------------------------------- collect objects, bake world transform into mesh data
DROP = rx(CFG.get('drop')); KEEP = rx(CFG.get('keep'))
AUTO_DROP = re.compile(r'shadow|^plane$|ground|floor_plane|collision|_col$|lod[b-z1-9]\b|_lod[1-9]', re.I)
if CFG.get('noAutoDrop'): AUTO_DROP = re.compile(r'$^')
# zeroRotZ: objects posed with the front wheels steered (rotation about Z on the object) are put straight first
if CFG.get('zeroRotZ'):
    for o in sc.objects:
        if re.search(CFG['zeroRotZ'], o.name, re.I) and abs(o.rotation_euler.z) > 1e-4:
            print('[prep] unsteered', o.name, round(math.degrees(o.rotation_euler.z), 1), 'deg'); o.rotation_euler.z = 0.0
    bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
src_objs =[o for o in sc.objects if o.type == 'MESH' and o.visible_get() and not o.hide_render]
items = []   # dict(obj, tag)
def tagof(o):
    par = o.parent.name if o.parent else ''
    gp = o.parent.parent.name if o.parent and o.parent.parent else ''
    return gp + '/' + par + '/' + o.name
for o in src_objs:
    tag = tagof(o)
    if AUTO_DROP.search(tag) or (DROP and DROP.search(tag)) or (KEEP and not KEEP.search(tag)): continue
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    if len(me.polygons) == 0: bpy.data.meshes.remove(me); continue
    mw = o.matrix_world.copy()
    me.transform(mw)
    if mw.determinant() < 0: me.flip_normals()
    mats = [s.material for s in o.material_slots] or [None]
    items.append({'tag': tag, 'me': me, 'mats': mats, 'name': o.name})
log('objects kept', len(items), 'of', len(src_objs))

def me_co(me):
    a = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)

# ---------------------------------------------------------------- orientation + scale
FW = CFG.get('fwd', '-y')
R = {'-y': Matrix.Rotation(math.pi, 4, 'Z'), '+y': Matrix.Identity(4), '+x': Matrix.Rotation(math.pi / 2, 4, 'Z'), '-x': Matrix.Rotation(-math.pi / 2, 4, 'Z')}[FW]
if CFG.get('up') == 'y': R = R @ Matrix.Rotation(math.pi / 2, 4, 'X')
if CFG.get('up') == '-y': R = R @ Matrix.Rotation(-math.pi / 2, 4, 'X')   # [fun] modelled with -Y up
allmin = np.array([1e9] * 3); allmax = -allmin
for it in items:
    it['me'].transform(R); c = me_co(it['me'])
    it['min'] = c.min(0); it['max'] = c.max(0)
    allmin = np.minimum(allmin, it['min']); allmax = np.maximum(allmax, it['max'])
# length measured without tiny outliers (antennas do not matter along Y much); use bbox
scale = CFG.get('scale') or (CFG['L'] / float(allmax[1] - allmin[1]))
S = Matrix.Scale(scale, 4)
for it in items:
    it['me'].transform(S); it['min'] = it['min'] * scale; it['max'] = it['max'] * scale
allmin *= scale; allmax *= scale
log('scale', round(scale, 5), 'bbox', np.round(allmin, 3), np.round(allmax, 3))

# ---------------------------------------------------------------- classify wheel / hub / body objects
WHEEL = rx(CFG.get('wheelObj', r'3DWheel|wheel|rim|tire|tyre'))
HUB = rx(CFG.get('hubObj', r'callip|caliper|brake'))
NOTWHEEL = rx(CFG.get('notWheel', r'steering|wheelhouse|wheel_?arch|interior'))
cx = 0.5 * (allmin[0] + allmax[0]); cy = 0.5 * (allmin[1] + allmax[1])
# one object holding parts for several corners (all four tires in one mesh): one copy per quadrant
if CFG.get('splitQuad'):
    import bmesh
    extra_ = []
    for it in list(items):
        if not re.search(CFG['splitQuad'], it['tag'], re.I): continue
        me0 = it['me']; n_ = len(me0.polygons); pc0 = np.empty(n_ * 3, dtype=np.float32); me0.polygons.foreach_get('center', pc0); pc0 = pc0.reshape(-1, 3)
        for sx in (-1, 1):
            for sy in (-1, 1):
                keep_ = ((pc0[:, 0] - cx) * sx > 0) & ((pc0[:, 1] - cy) * sy > 0)
                if not keep_.any(): continue
                m2 = me0.copy(); bm = bmesh.new(); bm.from_mesh(m2); bm.faces.ensure_lookup_table()
                bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep_[f.index]], context='FACES'); bm.to_mesh(m2); bm.free(); m2.update()
                c2 = me_co(m2); i2 = dict(it); i2['me'] = m2; i2['min'] = c2.min(0); i2['max'] = c2.max(0); i2['name'] = it['name'] + '_q%d%d' % (sx, sy); extra_.append(i2)
        items.remove(it)
    items += extra_
def islands(me, sel=None):
    """union-find over polygons (vertices welded by position); returns per-polygon island id (-1 for unselected)"""
    co = me_co(me); key = np.round(co * 2000).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    parent = np.arange(inv.max() + 1)
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    pv = []
    for p in me.polygons:
        if sel is not None and not sel[p.index]: pv.append(None); continue
        vs = [int(inv[v]) for v in p.vertices]; pv.append(vs[0])
        r0 = find(vs[0])
        for v in vs[1:]:
            r1 = find(v)
            if r1 != r0: parent[r1] = r0
    return np.array([find(v) if v is not None else -1 for v in pv]), co

# islandWheels: the wheels are welded into one body mesh (single-object OBJ exports). Loose islands that form a round
# part (tyre) in a corner near the ground, plus every island inside that tyre's cylinder (rim, nuts, disc), become
# one wheel item per corner; the rest stays body.
if CFG.get('islandWheels'):
    import bmesh
    W_ = float(allmax[0] - allmin[0]); H0 = float(allmax[2] - allmin[2])
    extra_ = []
    for it in list(items):
        if not re.search(CFG['islandWheels'], it['tag'], re.I): continue
        me0 = it['me']; isl, co = islands(me0)
        pvs = [list(p.vertices) for p in me0.polygons]
        ids = np.unique(isl); box = {}
        for iid in ids:
            f = np.where(isl == iid)[0]; vs = np.unique(np.concatenate([pvs[i] for i in f])); pts = co[vs]
            box[iid] = (pts.min(0), pts.max(0), f)
        tyres = []
        for iid, (mn, mx, f) in box.items():
            ry = 0.5 * (mx[1] - mn[1]); rz = 0.5 * (mx[2] - mn[2]); xc = 0.5 * (mn[0] + mx[0])
            r0_, r1_ = CFG.get('tyreR', [0.22, 0.42])   # [fun] small wheels (kart, golf cart): the tyre radius band per car
            if r0_ < rz < r1_ and abs(ry - rz) < 0.12 * rz and mn[2] - allmin[2] < 0.06 and abs(xc - cx) > 0.25 * W_ and (mx[0] - mn[0]) < 0.45:
                tyres.append((iid, mn, mx))
        log('islandWheels: tyre islands', len(tyres))
        sel = {}
        for iid, mn, mx in tyres:
            c_ = 0.5 * (mn + mx); r_ = 0.5 * (mx[2] - mn[2]); q = ('F' if c_[1] > cy else 'R') + ('L' if c_[0] < cx else 'R')
            for jid, (mn2, mx2, f2) in box.items():
                c2 = 0.5 * (mn2 + mx2)
                if np.hypot(c2[1] - c_[1], c2[2] - c_[2]) < 0.6 * r_ and mn2[0] > mn[0] - 0.08 and mx2[0] < mx[0] + 0.08 and max(mx2[1] - mn2[1], mx2[2] - mn2[2]) <= 2 * r_ + 0.01:
                    sel.setdefault(q, set()).add(jid)
        taken = set().union(*sel.values()) if sel else set()
        for q, jids in sel.items():
            keep_ = np.isin(isl, list(jids)); m2 = me0.copy(); bm = bmesh.new(); bm.from_mesh(m2); bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep_[f.index]], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(m2); bm.free(); m2.update()   # [fun] no stray loose vertices in the wheel's bounds
            c2 = me_co(m2); i2 = dict(it); i2['me'] = m2; i2['min'] = c2.min(0); i2['max'] = c2.max(0); i2['name'] = 'wheel_island_' + q; i2['tag'] = it['tag'] + '/wheel_' + q; i2['islandWheel'] = True; extra_.append(i2)
        if taken:
            kill_ = np.isin(isl, list(taken)); bm = bmesh.new(); bm.from_mesh(me0); bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if kill_[f.index]], context='FACES'); bm.to_mesh(me0); bm.free(); me0.update()
    items += extra_
for it in items:
    t = it['tag'] + '|' + '|'.join(m.name if m else '' for m in it['mats'])
    it['full'] = t
    k = 'body'
    if not CFG.get('raw'):
        if NOTWHEEL and NOTWHEEL.search(it['tag']): k = 'body'
        elif HUB.search(t): k = 'hub'
        elif WHEEL.search(t): k = 'wheel'
    it['kind'] = k
for rx_, ratio in (CFG.get('decimate') or []):
    for it in items:
        if not re.search(rx_, it['full'], re.I): continue
        o_ = bpy.data.objects.new('tmp_dec', it['me']); sc.collection.objects.link(o_)
        md = o_.modifiers.new('d', 'DECIMATE'); md.ratio = ratio
        dg2 = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(o_.evaluated_get(dg2), preserve_all_data_layers=True, depsgraph=dg2)
        n0 = len(it['me'].polygons); bpy.data.objects.remove(o_, do_unlink=True); it['me'] = me2
        # decimation drops the custom normals: smooth shading with sharp edges past 40 degrees (keeps the vertex count down too)
        import bmesh
        for an in ('custom_normal',):
            if an in me2.attributes: me2.attributes.remove(me2.attributes[an])
        bm_ = bmesh.new(); bm_.from_mesh(me2); lim = math.radians(CFG.get('decimateSharp', 40))
        bmesh.ops.remove_doubles(bm_, verts=bm_.verts, dist=1e-5)
        for f_ in bm_.faces: f_.smooth = True
        for e_ in bm_.edges:
            e_.smooth = not (len(e_.link_faces) == 2 and e_.calc_face_angle(0.0) > lim)
        bm_.to_mesh(me2); bm_.free(); me2.update()
        log('  attrs after decimate', [a_.name for a_ in me2.attributes][:12])
        log('decimated', it['tag'][-40:], n0, '->', len(me2.polygons))
def quad(it):
    c = 0.5 * (it['min'] + it['max'])
    return ('F' if c[1] > cy else 'R') + ('L' if c[0] < cx else 'R')
WID = ['FL', 'FR', 'RL', 'RR']
wheels = {w: [] for w in WID}; hubs = {w: [] for w in WID}; body = []; twins = {w: [] for w in WID}
TWIN = rx(CFG.get('twinObj'))   # [fun] a third axle (a tandem truck's trailing axle): its parts spin on twin_XX, a copy of wheel_XX's spin
for it in items:
    if it['kind'] == 'wheel' and TWIN and TWIN.search(it['full']):
        twins[quad(it)].append(it); it['kind'] = 'twin'; continue
    if it['kind'] == 'wheel':
        # a wheel part must sit in a corner and near the ground
        if not it.get('islandWheel') and (it['max'][2] - allmin[2] > CFG.get('wheelMaxZ', 0.95) or abs(0.5 * (it['min'][0] + it['max'][0]) - cx) < CFG.get('wheelMinX', 0.4)):   # [fun] a narrow quad: wheelMinX
            it['kind'] = 'body'; body.append(it); log('wheel-named part kept in body:', it['tag']); continue
        q_ = quad(it); wheels['RL' if CFG.get('monoRear') and q_[0] == 'R' else q_].append(it)   # [fun] monoRear: one rear wheel on the centre line (a trike) spins as RL; RR is an empty twin node
    elif it['kind'] == 'hub':
        if it['max'][2] - allmin[2] > 0.95 or abs(0.5 * (it['min'][0] + it['max'][0]) - cx) < 0.4:
            it['kind'] = 'body'; body.append(it); continue
        hubs[quad(it)].append(it)
    else: body.append(it)
have_wheels = all(len(wheels[w]) for w in WID if not (CFG.get('monoRear') and w == 'RR'))
log('wheel parts', {w: len(wheels[w]) for w in WID}, 'hub parts', {w: len(hubs[w]) for w in WID}, 'body', len(body))
if not have_wheels:
    for w in WID:
        body += wheels[w] + hubs[w]; wheels[w] = []; hubs[w] = []

# wheel centres / radii (unsteered source assumed): bbox of the rotating parts
wc = {}; wr = {}; ww = {}
if have_wheels:
    for w in WID:
        ws_ = wheels[w] or wheels['RL']
        mn = np.min([it['min'] for it in ws_], 0); mx = np.max([it['max'] for it in ws_], 0)
        wc[w] = 0.5 * (mn + mx); wr[w] = 0.25 * ((mx[1] - mn[1]) + (mx[2] - mn[2])); ww[w] = float(mx[0] - mn[0])
        log('wheel', w, 'c', np.round(wc[w], 4), 'r', round(float(wr[w]), 4), 'ry', round(float(mx[1] - mn[1]) / 2, 4), 'rz', round(float(mx[2] - mn[2]) / 2, 4), 'w', round(ww[w], 4))
    ground = float(np.mean([wc[w][2] - wr[w] for w in WID]))
    ymid = float(np.mean([wc[w][1] for w in WID]))
    xmid = float(np.mean([wc[w][0] for w in WID]))
else:
    ground = float(allmin[2]); ymid = float(cy); xmid = float(cx)
T = Matrix.Translation((-xmid, -ymid, -ground))
off = np.array([-xmid, -ymid, -ground])
for it in items:
    it['me'].transform(T); it['min'] = it['min'] + off; it['max'] = it['max'] + off
allmin += off; allmax += off
for w in wc: wc[w] = wc[w] + off

# ---------------------------------------------------------------- brake discs out of the static hub group (they spin with the wheel)
def _islands_np(me):
    isl, co = islands(me)
    return isl, co
if have_wheels and not CFG.get('noDiscSplit'):
    import bmesh
    for w in WID:
        c = wc[w]; keep_h = []; moved = 0
        for it in hubs[w]:
            me = it['me']; isl, co = _islands_np(me); n = len(me.polygons)
            disc = np.zeros(n, dtype=bool)
            pvs = [list(p.vertices) for p in me.polygons]
            for iid in np.unique(isl):
                f = np.where(isl == iid)[0]
                vs = np.unique(np.concatenate([pvs[i] for i in f])); pts = co[vs]; mn = pts.min(0); mx = pts.max(0); ctr = 0.5 * (mn + mx)
                ry = 0.5 * (mx[1] - mn[1]); rz = 0.5 * (mx[2] - mn[2])
                if abs(ctr[1] - c[1]) < 0.015 and abs(ctr[2] - c[2]) < 0.015 and abs(ry - rz) < 0.06 * max(ry, rz, 1e-3) and 0.085 < ry < 0.27 and (mx[0] - mn[0]) < 0.13: disc[f] = True
            if disc.all():
                it['kind'] = 'wheel'; it['forceRole'] = 'disc'; wheels[w].append(it); moved += n; continue
            if disc.any():
                me_d = me.copy()
                for mesh_, kill_ in ((me_d, ~disc), (me, disc)):
                    bm = bmesh.new(); bm.from_mesh(mesh_); bm.faces.ensure_lookup_table()
                    bmesh.ops.delete(bm, geom=[f for f in bm.faces if kill_[f.index]], context='FACES'); bm.to_mesh(mesh_); bm.free(); mesh_.update()
                it2 = dict(it); it2['me'] = me_d; it2['kind'] = 'wheel'; it2['forceRole'] = 'disc'; it2['name'] = it['name'] + '_disc'
                items.append(it2); wheels[w].append(it2); moved += int(disc.sum())
            keep_h.append(it)
        hubs[w] = keep_h
        if moved: log('wheel', w, 'disc faces moved to the spinning group', moved)

# ---------------------------------------------------------------- roles
DEF_ROLES = [
    # [car3] maker badges, logos, emblems and decals stay on the car (role 'badge': the source texture with its alpha cut-out);
    # only the license / dealer plates go (the game mounts its own plates). cfg logoDrop: true puts the old rule back.
    [r'licen[sc]e|manufacturer.?plate|maker.?plate', 'drop'],
    [r'badge|logo|emblem|decal|sticker', 'badge'],
    [r'red.?glass|glass.?red|GlassRed', 'glass_red'], [r'amber|orange.?glass', 'glass_amber'],
    [r'window|glass', 'glass'],
    [r'trim_chrome|chrome', 'chrome'], [r'trim_carbon|carbon', 'carbon'],
    [r'tire|tyre', 'tire'], [r'callip|caliper', 'caliper'], [r'brake.?disc|disc|rotor', 'disc'], [r'3DWheel|wheel|rim', 'wheel'],
    [r'paint', 'paint'], [r'colou?red', 'coloured'],
    [r'interior|seat|cockpit|dash|steering|cabin|leather', 'interior'], [r'engine', 'engine'],
    [r'light|lamp', 'lamp'], [r'grill|grid', 'grille'], [r'base|chassis|under', 'under'],
    [r'textured', 'textured'], [r'plastic|rubber', 'plastic'], [r'mirror', 'mirror'],
]
if CFG.get('logoDrop'): DEF_ROLES[0] = [r'badge|logo|emblem|manufacturer|maker.?plate|licen[sc]e', 'drop']
ROLES = [(rx(a), b) for a, b in (CFG.get('roles') or []) + ([] if CFG.get('noDefaultRoles') else DEF_ROLES)]
def role_of(tag, matname, kind):
    s = ('kind=' + kind + '|' + matname) if CFG.get('roleOn') == 'mat' else (tag + '|' + matname)
    for r_, role in ROLES:
        if r_.search(s): return role
    return 'wheel' if kind in ('wheel', 'twin') else ('caliper' if kind == 'hub' else 'misc')

def principled(m):
    if not m or not m.use_nodes or not m.node_tree: return None
    return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
def linked_image(inp):
    if inp is None or not inp.links: return None
    seen = 0; n = inp.links[0].from_node
    while n is not None and seen < 8:
        seen += 1
        if n.type == 'TEX_IMAGE' and n.image: return n.image
        nxt = None
        for i in n.inputs:
            if i.links and i.name not in ('Vector',): nxt = i.links[0].from_node; break
        n = nxt
    return None
def find_tex(pattern):
    if not pattern: return None
    if os.path.isabs(pattern): return pattern if os.path.exists(pattern) else None
    r_ = re.compile(pattern, re.I)
    for f in sorted(os.listdir(TEXDIR)):
        if r_.search(f): return os.path.join(TEXDIR, f)
    return None
GLOW = CFG.get('glow', {'lamp': r'^Light.*(Glow|_E\b|_E\.)', 'interior': r'^Interior.*(Glow|_E\b|_E\.)'})
_img = {}
def load_img(path, data=False):
    if not path: return None
    if path not in _img:
        im = bpy.data.images.load(path, check_existing=True)
        if data: im.colorspace_settings.name = 'Non-Color'
        _img[path] = im
    return _img[path]
MAXTEX = CFG.get('maxTex', 2048)
def texfix(im):
    for r_, sp in (CFG.get('texFix') or {}).items():
        if not re.search(r_, im.name, re.I) and not re.search(r_, os.path.basename(im.filepath), re.I): continue
        w, h = im.size; a = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(a); a = a.reshape(-1, 4)
        mx = a[:, :3].max(1); mn = a[:, :3].min(1); sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
        sel = (sat > sp.get('sat', 0.3)) & (mx > sp.get('minV', 0.08))
        if 'hue' in sp:   # 'g' | 'r' | 'b': dominant channel
            ch = {'r': 0, 'g': 1, 'b': 2}[sp['hue']]; sel &= a[:, ch] >= mx - 1e-6
        if sp.get('fillDarkOn'):
            img = a.reshape(h, w, 4); field = ((sat > 0.5) & (mx > 0.35)).reshape(h, w); grow = field.copy()
            for _ in range(int(sp.get('radius', 7))):
                g2 = grow.copy(); g2[1:, :] |= grow[:-1, :]; g2[:-1, :] |= grow[1:, :]; g2[:, 1:] |= grow[:, :-1]; g2[:, :-1] |= grow[:, 1:]; grow = g2
            dark_ = (mx.reshape(h, w) < 0.3) & grow & ~field
            med = np.median(img[field][:, :3], axis=0) if field.any() else np.array([0.5, 0.2, 0.0])
            img[dark_, :3] = med; im.pixels.foreach_set(img.reshape(-1))
            p = os.path.join(OUT, '_tex_' + re.sub(r'[^A-Za-z0-9]+', '_', im.name) + '.png')
            im.filepath_raw = p; im.file_format = 'PNG'; im.save(); log('lettering filled', im.name, int(dark_.sum()), 'texels'); continue
        col = np.array(sp['to'], dtype=np.float32)
        a[sel, :3] = col[None, :] * (mx[sel, None] / max(float(mx[sel].max()) if sel.any() else 1.0, 1e-6)) if sp.get('keepValue') else col[None, :]
        im.pixels.foreach_set(a.reshape(-1))
        p = os.path.join(OUT, '_tex_' + re.sub(r'[^A-Za-z0-9]+', '_', im.name) + '.png')
        im.filepath_raw = p; im.file_format = 'PNG'; im.save(); log('texture recoloured', im.name, int(sel.sum()), 'texels')
    return im
_ROLE_NOW = [None]
_fitted = {}
def fit(im):
    if im is None: return im
    if im.name in _fitted: return _fitted[im.name]
    MAXTEX = (CFG.get('maxTexRole') or {}).get(_ROLE_NOW[0], CFG.get('maxTex', 2048))
    name0 = im.name; out_im = im
    try: texfix(im)
    except Exception as e: log('texfix failed', im.name, e)
    try:
        w, h = im.size
        if max(w, h) > MAXTEX or (CFG.get('optAll') and max(w, h) >= 256):
            k = min(1.0, MAXTEX / max(w, h)); cs = im.colorspace_settings.name
            if k < 1.0: im.scale(max(2, int(w * k)), max(2, int(h * k)))
            else: im.pixels[0] = im.pixels[0]          # touch: make Blender write our copy
            p = os.path.join(OUT, '_tex_' + re.sub(r'[^A-Za-z0-9]+', '_', im.name) + '.png')
            im.filepath_raw = p; im.file_format = 'PNG'; im.save()
            try:
                import subprocess
                subprocess.run([CFG.get('python', '/opt/homebrew/Caskroom/miniconda/base/bin/python3'), os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pngopt.py'), p], check=True, timeout=120)
                out_im = bpy.data.images.load(p, check_existing=False); out_im.colorspace_settings.name = cs    # a fresh datablock: packed sources cannot be reloaded
            except Exception as e: log('pngopt skipped', e)
            log('texture scaled', name0, w, h, '->', out_im.size[0], out_im.size[1], os.path.getsize(p))
    except Exception as e: log('texture scale failed', name0, e)
    _fitted[name0] = out_im; _fitted[out_im.name] = out_im
    return out_im

ROLE_PBR = {   # metallic, roughness, keep base texture, default colour (linear) when no texture
    'paint': (0.55, 0.32, False, None), 'paint2': (0.5, 0.35, False, None), 'coloured': (0.0, 0.45, True, None), 'chrome': (1.0, 0.08, True, None),
    'carbon': (0.0, 0.3, True, None), 'tire': (0.0, 0.9, True, None), 'rim': (1.0, 0.3, True, None), 'wheel': (0.6, 0.4, True, None),
    'caliper': (0.2, 0.4, True, None), 'disc': (1.0, 0.35, True, None), 'interior': (0.0, 0.7, True, None), 'engine': (0.3, 0.55, True, None),
    'lamp': (0.3, 0.25, True, None), 'lamp_head': (0.3, 0.25, True, None), 'lamp_tail': (0.3, 0.25, True, None),
    'grille': (0.2, 0.5, True, None), 'under': (0.0, 0.8, True, (0.02, 0.02, 0.02, 1)), 'textured': (0.0, 0.6, True, None),
    'plastic': (0.0, 0.55, True, None), 'mirror': (1.0, 0.03, False, (0.9, 0.9, 0.9, 1)), 'misc': (0.0, 0.5, True, None),
    'glass': (0.0, 0.05, False, (0.02, 0.025, 0.03, 1)), 'lens': (0.0, 0.05, False, (1, 1, 1, 1)),
    'glass_red': (0.0, 0.1, False, (0.5, 0.0, 0.0, 1)), 'glass_amber': (0.0, 0.1, False, (0.8, 0.3, 0.0, 1)),
    'badge': (0.6, 0.3, True, None),   # [car3]
}
_newmats = {}
GLOWUV = CFG.get('glowUV', 0)
def role_mat(role, m, uvn=None):
    key = (role, m.name if m else '')
    if key in _newmats: return _newmats[key]
    _ROLE_NOW[0] = role
    metal, rough, keeptex, defcol = ROLE_PBR.get(role, ROLE_PBR['misc'])
    nm = bpy.data.materials.new(role + ':' + (m.name if m else 'none'))
    nm.use_nodes = True
    nt = nm.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    ob = principled(m)
    base = tuple(ob.inputs['Base Color'].default_value) if ob else (tuple(m.diffuse_color) if m else (0.5, 0.5, 0.5, 1))
    img = fit(linked_image(ob.inputs['Base Color'])) if ob else None
    nimg = fit(linked_image(ob.inputs['Normal'])) if ob and 'Normal' in ob.inputs else None
    alpha = ob.inputs['Alpha'].default_value if ob else 1.0
    # per-car texture overrides: {regex on "role:mat": {base, normal, emissive}}
    for r_, sp in (CFG.get('tex') or {}).items():
        if re.search(r_, nm.name, re.I):
            if 'base' in sp: img = load_img(find_tex(sp['base'])) if sp['base'] else None
            if 'normal' in sp: nimg = load_img(find_tex(sp['normal']), True) if sp['normal'] else None
    ptex = None
    for r_, sp in (CFG.get('tex') or {}).items():
        if re.search(r_, nm.name, re.I) and sp.get('base') and role == 'paint': ptex = img
    if role in ('paint', 'paint2'):
        if role == 'paint2' and base[:3] != (1.0, 1.0, 1.0): b.inputs['Base Color'].default_value = base
        else: b.inputs['Base Color'].default_value = (0.5, 0.5, 0.5, 1)
        if ptex is not None:
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = ptex; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if role == 'paint2' and img is not None and CFG.get('paint2Tex'):
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif keeptex and img is not None:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Base Color'].default_value = (1, 1, 1, 1)
        # [car3] the source's alpha cut-out (badges, decals, stickers, grille meshes): the base image's own alpha, or a separate
        # opacity map (Forza-style *_MaterialOpacity) baked into a copy of the base image's alpha. The material is flagged so
        # the GLB gets alphaMode MASK after export (glbmask in prep_post.py), and glbtex keeps the alpha.
        if role in (CFG.get('alphaRoles') or ('badge', 'grille')) and ob is not None and ob.inputs['Alpha'].links:
            aimg = linked_image(ob.inputs['Alpha']); src_img = linked_image(ob.inputs['Base Color'])
            same = aimg is not None and src_img is not None and (aimg == src_img or bpy.path.abspath(aimg.filepath) == bpy.path.abspath(src_img.filepath))
            try:
                def px(im_):
                    w_, h_ = im_.size; P = np.empty(w_ * h_ * 4, dtype=np.float32); im_.pixels.foreach_get(P); return P.reshape(h_, w_, 4)
                av = None
                if aimg is not None:
                    A = px(aimg)
                    if A[..., 3].min() < 0.98: av = A[..., 3]                                   # the opacity in an alpha channel
                    elif not same and np.abs(A[..., 0] - A[..., 1]).max() < 0.02 and np.abs(A[..., 1] - A[..., 2]).max() < 0.02 and A[..., 0].min() < 0.5:
                        av = A[..., 0]                                                               # a grey opacity map
                if av is not None:
                    P = px(img); h_, w_ = P.shape[:2]; ah, aw = av.shape
                    if (aw, ah) != (w_, h_): av = av[(np.arange(h_) * ah // h_)][:, (np.arange(w_) * aw // w_)]
                    if same and img.size[0] * img.size[1] == aw * ah and P[..., 3].min() < 0.98: av = P[..., 3]
                    P[..., 3] = av
                    nm0 = img.name; img.name = nm0 + '_rgb'
                    ni = bpy.data.images.new(nm0, w_, h_, alpha=True); ni.pixels.foreach_set(P.reshape(-1))
                    pth = os.path.join(OUT, '_tex_a_' + re.sub(r'[^A-Za-z0-9]+', '_', nm0) + '.png')
                    ni.filepath_raw = pth; ni.file_format = 'PNG'; ni.save(); ni.colorspace_settings.name = img.colorspace_settings.name
                    t.image = ni; nt.links.new(t.outputs['Alpha'], b.inputs['Alpha']); nm['car3_mask'] = 1
                    _fitted[nm0] = ni
                    log('alpha kept', role, nm0, '<-', aimg.name, 'cut', round(float((av < 0.5).mean()), 3))
            except Exception as e: log('alpha keep failed', nm.name, e)
    else:
        col = defcol if (defcol is not None and (role in ('glass', 'lens', 'mirror') or base[:3] == (1.0, 1.0, 1.0))) else base
        b.inputs['Base Color'].default_value = (col[0], col[1], col[2], 1)
    if nimg is not None and role not in ('paint', 'glass', 'lens', 'glass_red', 'glass_amber', 'mirror'):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = nimg; nimg.colorspace_settings.name = 'Non-Color'
        nmn = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nmn.inputs['Color']); nt.links.new(nmn.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    for r_, sp in (CFG.get('tex') or {}).items():
        if re.search(r_, nm.name, re.I) and sp.get('rme') and role not in ('paint', 'glass', 'lens', 'glass_red', 'glass_amber', 'mirror'):
            rp = find_tex(sp['rme'])
            if rp:
                t = nt.nodes.new('ShaderNodeTexImage'); t.image = fit(load_img(rp, True))
                sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs['Color'], sep.inputs['Color'])
                nt.links.new(sep.outputs['Red'], b.inputs['Roughness']); nt.links.new(sep.outputs['Green'], b.inputs['Metallic'])
    if role in ('glass', 'lens', 'glass_red', 'glass_amber'):
        b.inputs['Alpha'].default_value = 0.35 if role == 'glass' else (0.2 if role == 'lens' else 0.6)
        try: nm.surface_render_method = 'BLENDED'
        except Exception: nm.blend_method = 'BLEND'
    if ob and low.endswith(('.glb', '.gltf')) and role not in ('paint', 'glass', 'lens', 'glass_red', 'glass_amber', 'mirror'):
        rimg = fit(linked_image(ob.inputs['Roughness']))
        if rimg is not None:
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = rimg; rimg.colorspace_settings.name = 'Non-Color'
            sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], b.inputs['Roughness']); nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
        elif role in ('misc', 'rim', 'caliper', 'disc', 'interior', 'engine', 'carbon', 'plastic'):
            b.inputs['Metallic'].default_value = ob.inputs['Metallic'].default_value; b.inputs['Roughness'].default_value = ob.inputs['Roughness'].default_value
        ecol = ob.inputs['Emission Color'] if 'Emission Color' in ob.inputs else None
        eimg = fit(linked_image(ecol)) if ecol is not None else None
        if eimg is not None and (role.startswith('lamp') or role == 'interior'):
            t = nt.nodes.new('ShaderNodeTexImage'); t.image = eimg
            nt.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.0
    gk = 'lamp' if role.startswith('lamp') else ('interior' if role == 'interior' else None)
    gpath = None
    for r_, sp in (CFG.get('tex') or {}).items():
        if re.search(r_, nm.name, re.I) and 'emissive' in sp: gpath = find_tex(sp['emissive']) if sp['emissive'] else ''
    if gpath is None and gk and GLOW.get(gk): gpath = find_tex(GLOW[gk])
    if gpath:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = fit(load_img(gpath))
        if GLOWUV and uvn:
            uvnode = nt.nodes.new('ShaderNodeUVMap'); uvnode.uv_map = uvn; nt.links.new(uvnode.outputs['UV'], t.inputs['Vector'])
        ec = b.inputs['Emission Color'] if 'Emission Color' in b.inputs else b.inputs['Emission']
        nt.links.new(t.outputs['Color'], ec); b.inputs['Emission Strength'].default_value = 1.0
    _newmats[key] = nm
    return nm

# assign role materials per object slot; drop faces with role 'drop'
def retag(it):
    me = it['me']
    roles = []
    uvn = me.uv_layers[GLOWUV].name if len(me.uv_layers) > GLOWUV else None
    for i, m in enumerate(it['mats']):
        role = it.get('forceRole') or role_of(it['tag'], m.name if m else '', it['kind'])
        roles.append(role)
        nm_ = role_mat(role, m, uvn) if role != 'drop' else role_mat('misc', m, uvn)
        if i < len(me.materials): me.materials[i] = nm_          # in place: pop()/clear() would remap the polygon indices
        else: me.materials.append(nm_)
    it['roles'] = roles
    if 'drop' in roles:
        mi = np.empty(len(me.polygons), dtype=np.int32); me.polygons.foreach_get('material_index', mi)
        dropidx = [i for i, r_ in enumerate(roles) if r_ == 'drop']
        kill = np.isin(np.minimum(mi, len(roles) - 1), dropidx)
        if kill.all(): return False
        if kill.any():
            import bmesh
            bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if kill[f.index]], context='FACES'); bm.to_mesh(me); bm.free()
    return True
items = [it for it in items if retag(it)]
body = [it for it in body if it in items]
for w in WID:
    wheels[w] = [it for it in wheels[w] if it in items]; hubs[w] = [it for it in hubs[w] if it in items]; twins[w] = [it for it in twins[w] if it in items]

# ---------------------------------------------------------------- build objects + join
for o in list(sc.objects): bpy.data.objects.remove(o, do_unlink=True)
col = sc.collection
def mkobj(it):
    o = bpy.data.objects.new(it['name'], it['me']); col.objects.link(o); return o
def join(its, name):
    obs = [mkobj(it) for it in its]
    if not obs: return None
    if len(obs) > 1:
        with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs, object=obs[0]):
            bpy.ops.object.join()
    o = obs[0]; o.name = name; o.data.name = name
    return o
def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None); col.objects.link(e); e.parent = parent; e.location = loc; return e
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons) if o else 0
def slot_for(me, mat):
    for i, m in enumerate(me.materials):
        if m == mat: return i
    me.materials.append(mat); return len(me.materials) - 1
def derive_mat(me, idx, role):
    """material 'role:orig' derived from slot idx (same textures, role PBR)"""
    old = me.materials[idx]; orig = old.name.split(':', 1)[1] if ':' in old.name else old.name
    key = (role, orig)
    if key not in _newmats:
        nm = old.copy(); nm.name = role + ':' + orig
        b = principled(nm); metal, rough, keeptex, defcol = ROLE_PBR[role]
        b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
        if role == 'lens':
            for l in list(b.inputs['Base Color'].links): nm.node_tree.links.remove(l)
            b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Alpha'].default_value = 0.2
        if role == 'glass_amber': b.inputs['Base Color'].default_value = (0.8, 0.3, 0.0, 1)
        _newmats[key] = nm
    return _newmats[key]

body_o = join(body, 'body_mesh')
body_e = empty('body', (0, 0, 0)); body_o.parent = body_e
me = body_o.data
# killBoxes: delete small islands (lettering, badges modelled as geometry) inside a box; glTF car coords, mirrored in X by default
if CFG.get('killBoxes'):
    import bmesh
    n_ = len(me.polygons)
    pc_ = np.empty(n_ * 3, dtype=np.float32); me.polygons.foreach_get('center', pc_); pc_ = pc_.reshape(-1, 3)
    mi_ = np.empty(n_, dtype=np.int32); me.polygons.foreach_get('material_index', mi_)
    nm_ = [m.name for m in me.materials]; kill = np.zeros(n_, dtype=bool)
    for kb in CFG['killBoxes']:
        slots = [i for i, n in enumerate(nm_) if re.search(kb.get('mat', '.'), n, re.I)]
        lo, hi = kb['min'], kb['max']
        for sgn in ((1, -1) if kb.get('mirror', True) else (1,)):
            gx = pc_[:, 0] * sgn; gy = pc_[:, 2]; gz = -pc_[:, 1]
            inside = np.isin(mi_, slots) & (gx >= lo[0]) & (gx <= hi[0]) & (gy >= lo[1]) & (gy <= hi[1]) & (gz >= lo[2]) & (gz <= hi[2])
            if not inside.any(): continue
            isl, co = islands(me, inside)
            for iid in np.unique(isl[inside]):
                f = isl == iid; c = pc_[f]
                if float(np.linalg.norm(c.max(0) - c.min(0))) <= kb.get('maxSize', 0.25): kill |= f
    if kill.any():
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if kill[f.index]], context='FACES'); bm.to_mesh(me); bm.free(); me.update()
        log('killBoxes removed faces', int(kill.sum()))
L_ = float(allmax[1] - allmin[1]); H_ = float(allmax[2])
npoly = len(me.polygons)
pc = np.empty(npoly * 3, dtype=np.float32); me.polygons.foreach_get('center', pc); pc = pc.reshape(-1, 3)
pa = np.empty(npoly, dtype=np.float32); me.polygons.foreach_get('area', pa)
mi = np.empty(npoly, dtype=np.int32); me.polygons.foreach_get('material_index', mi)
names = [m.name for m in me.materials]
role_idx = lambda pred: [i for i, n in enumerate(names) if pred(n.split(':', 1)[0])]
# uvRole: [[material regex, role, [u0, v0, u1, v1]], ...] faces of an atlas material whose UV centre falls in the rect get
# that role (same textures). Rules apply in order, so a lamp rect can come before a catch-all paint rect.
if CFG.get('uvRole') and len(me.uv_layers):
    luv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers[0].data.foreach_get('uv', luv); luv = luv.reshape(-1, 2)
    ls_ = np.empty(npoly, dtype=np.int32); me.polygons.foreach_get('loop_start', ls_); lt_ = np.empty(npoly, dtype=np.int32); me.polygons.foreach_get('loop_total', lt_)
    puv = np.add.reduceat(luv, ls_) / lt_[:, None]
    for rx_, role_, rect in CFG['uvRole']:
        slots = [i for i, n in enumerate([m.name for m in me.materials]) if re.search(rx_, n, re.I) and not n.startswith(role_ + ':')]
        inr = (puv[:, 0] >= rect[0]) & (puv[:, 1] >= rect[1]) & (puv[:, 0] <= rect[2]) & (puv[:, 1] <= rect[3])
        for i in slots:
            sel = inr & (mi == i)
            if sel.any(): mi[sel] = slot_for(me, derive_mat(me, i, role_)); log('uvRole', me.materials[i].name, '->', role_, int(sel.sum()))
    me.polygons.foreach_set('material_index', mi); me.update()
    names = [m.name for m in me.materials]
# lamps: front -> lamp_head, rear -> lamp_tail
lamp_slots = role_idx(lambda r_: r_ == 'lamp')
for i in lamp_slots:
    sel = mi == i
    if not sel.any(): continue
    hs = slot_for(me, derive_mat(me, i, 'lamp_head')); ts = slot_for(me, derive_mat(me, i, 'lamp_tail'))
    mi[sel & (pc[:, 1] >= 0)] = hs; mi[sel & (pc[:, 1] < 0)] = ts
# red glass ahead of the cabin is an amber side marker
names = [m.name for m in me.materials]
for i in role_idx(lambda r_: r_ == 'glass_red'):
    sel = (mi == i) & (pc[:, 1] > 0.2)
    if sel.any(): mi[sel] = slot_for(me, derive_mat(me, i, 'glass_amber'))
# glass islands near the nose / tail and low -> lens (clear headlamp covers)
names = [m.name for m in me.materials]
glass_slots = role_idx(lambda r_: r_ == 'glass')
if glass_slots and not CFG.get('noLens'):
    sel = np.isin(mi, glass_slots)
    isl, co = islands(me, sel)
    LZ = CFG.get('lensMaxZ', 0.62) * H_
    for iid in np.unique(isl[sel]):
        f = isl == iid
        ys = pc[f, 1]; zs = pc[f, 2]
        front = ys.min() > allmax[1] - CFG.get('lensFront', 0.24) * L_
        rear = ys.max() < allmin[1] + CFG.get('lensRear', 0.14) * L_
        if (front or rear) and zs.max() < LZ:
            for i in glass_slots:
                ff = f & (mi == i)
                if ff.any(): mi[ff] = slot_for(me, derive_mat(me, i, 'lens'))
me.polygons.foreach_set('material_index', mi); me.update()

# body measures: width without mirrors (below 55 % of the height), clearance under the floor and under the nose
_bco = me_co(me)
_low = _bco[_bco[:, 2] < 0.55 * H_]
body_width = float(_low[:, 0].max() - _low[:, 0].min()) if len(_low) else float(allmax[0] - allmin[0])
_wb2 = 0.5 * float(wc['FL'][1] - wc['RL'][1]) if have_wheels else 0.3 * L_
_mid = _bco[(np.abs(_bco[:, 0]) < 0.45) & (np.abs(_bco[:, 1]) < 0.8 * _wb2)]
clearance = float(_mid[:, 2].min()) if len(_mid) else None
_nose = _bco[_bco[:, 1] > _wb2 + 0.35]
nose_clearance = float(_nose[:, 2].min()) if len(_nose) else None
_tailp = _bco[_bco[:, 1] < -_wb2 - 0.35]
tail_clearance = float(_tailp[:, 2].min()) if len(_tailp) else None
# lamp positions (area-weighted centroids per side)
names = [m.name for m in me.materials]
def centroid(pred, side, front):
    sl = role_idx(pred); f = np.isin(mi, sl) & ((pc[:, 0] > 0.15) if side > 0 else (pc[:, 0] < -0.15)) & ((pc[:, 1] > 0) if front else (pc[:, 1] < 0))
    if not f.any(): return None
    w = pa[f]; c = (pc[f] * w[:, None]).sum(0) / w.sum(); return [float(c[0]), float(c[1]), float(c[2])]
def ext(pred, side, front):
    sl = role_idx(pred); f = np.isin(mi, sl) & ((pc[:, 0] > 0.15) if side > 0 else (pc[:, 0] < -0.15)) & ((pc[:, 1] > 0) if front else (pc[:, 1] < 0))
    if not f.any(): return None
    return [float(pc[f, 1].max() if front else pc[f, 1].min())]
head = [centroid(lambda r_: r_ == 'lamp_head', s, True) for s in (-1, 1)]
tail = [centroid(lambda r_: r_ in ('lamp_tail', 'glass_red'), s, False) for s in (-1, 1)]
def surf(c, front):
    # outermost lamp / lens surface along the car axis near the lamp centroid: where a glow sprite can sit without floating
    if not c: return None
    sl = role_idx(lambda r_: r_ in ('lamp_head', 'lamp_tail', 'lens', 'glass', 'glass_red', 'glass_amber'))
    f = np.isin(mi, sl) & (np.abs(pc[:, 0] - c[0]) < 0.08) & (np.abs(pc[:, 2] - c[2]) < 0.08) & ((pc[:, 1] > 0) if front else (pc[:, 1] < 0))
    if not f.any(): return c
    return [c[0], float(pc[f, 1].max() if front else pc[f, 1].min()), c[2]]
head_s = [surf(p, True) for p in head]; tail_s = [surf(p, False) for p in tail]
heady = [ext(lambda r_: r_ == 'lamp_head', s, True) for s in (-1, 1)]
taily = [ext(lambda r_: r_ in ('lamp_tail', 'glass_red'), s, False) for s in (-1, 1)]

# ---------------------------------------------------------------- tire sidewalls: brand lettering replaced by fictional marks
def _tex_node(sock):
    if sock is None or not sock.links: return None
    n = sock.links[0].from_node; seen = 0
    while n is not None and seen < 8:
        seen += 1
        if n.type == 'TEX_IMAGE' and n.image: return n
        nxt = None
        for i in n.inputs:
            if i.links and i.name not in ('Vector',): nxt = i.links[0].from_node; break
        n = nxt
    return None
def _swap_image(old, pixels, tag):
    w, h = old.size
    old.pixels.foreach_set(pixels.reshape(-1).astype(np.float32))
    p = os.path.join(OUT, '_tex_' + tag + '_' + re.sub(r'[^A-Za-z0-9]+', '_', old.name) + '.png')
    old.filepath_raw = p; old.file_format = 'PNG'; old.save()
    try:
        import subprocess
        subprocess.run([CFG.get('python', '/opt/homebrew/Caskroom/miniconda/base/bin/python3'), os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pngopt.py'), p], check=True, timeout=120)
    except Exception as e: log('pngopt skipped', e)
    new = bpy.data.images.load(p, check_existing=False); new.colorspace_settings.name = old.colorspace_settings.name
    for m_ in bpy.data.materials:
        if m_.node_tree:
            for n_ in m_.node_tree.nodes:
                if n_.type == 'TEX_IMAGE' and n_.image == old: n_.image = new
    return new
def retex_sidewall(wme, Rw):
    cfg = CFG.get('sidewall', {})
    # [car3] the source's own sidewall lettering stays: the fictional mark is printed only where a config asks (sidewallMark)
    if not CFG.get('sidewallMark'): return
    if cfg is False or not len(wme.uv_layers): return
    names = [m.name for m in wme.materials]; ts = [i for i, n in enumerate(names) if n.split(':', 1)[0] == 'tire']
    if not ts: return
    b = principled(wme.materials[ts[0]])
    bn = _tex_node(b.inputs['Base Color']); nn = _tex_node(b.inputs['Normal']); rn = _tex_node(b.inputs['Roughness'])
    if bn is None: return
    im = bn.image; W_, H_ = im.size
    uv = np.empty(len(wme.loops) * 2, dtype=np.float32); wme.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    co = me_co(wme)
    rmap = np.full((H_, W_), -1.0, dtype=np.float32); cmap = np.zeros((H_, W_), dtype=np.float32); smap = np.zeros((H_, W_), dtype=np.float32)
    ntri = 0
    for p in wme.polygons:
        if p.material_index not in ts or abs(p.normal[0]) < 0.5: continue
        ls = list(p.loop_indices); vs = list(p.vertices)
        for k in range(1, len(ls) - 1):
            tu = uv[[ls[0], ls[k], ls[k + 1]]] * (W_, H_); pt = co[[vs[0], vs[k], vs[k + 1]]]
            rr = np.hypot(pt[:, 1], pt[:, 2]); cs = pt[:, 1] / np.maximum(rr, 1e-6); sn = pt[:, 2] / np.maximum(rr, 1e-6); rr = rr / Rw
            x0 = int(max(0, math.floor(tu[:, 0].min() - 1))); x1 = int(min(W_ - 1, math.ceil(tu[:, 0].max() + 1)))
            y0 = int(max(0, math.floor(tu[:, 1].min() - 1))); y1 = int(min(H_ - 1, math.ceil(tu[:, 1].max() + 1)))
            if x1 < x0 or y1 < y0: continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            d = (tu[1, 1] - tu[2, 1]) * (tu[0, 0] - tu[2, 0]) + (tu[2, 0] - tu[1, 0]) * (tu[0, 1] - tu[2, 1])
            if abs(d) < 1e-9: continue
            w0 = ((tu[1, 1] - tu[2, 1]) * (gx - tu[2, 0]) + (tu[2, 0] - tu[1, 0]) * (gy - tu[2, 1])) / d
            w1 = ((tu[2, 1] - tu[0, 1]) * (gx - tu[2, 0]) + (tu[0, 0] - tu[2, 0]) * (gy - tu[2, 1])) / d
            w2 = 1 - w0 - w1; eps = -0.12                       # a little bleed past the edges covers the seams
            ins = (w0 >= eps) & (w1 >= eps) & (w2 >= eps)
            if not ins.any(): continue
            sub = (slice(y0, y1 + 1), slice(x0, x1 + 1))
            rmap[sub][ins] = (w0 * rr[0] + w1 * rr[1] + w2 * rr[2])[ins]; cmap[sub][ins] = (w0 * cs[0] + w1 * cs[1] + w2 * cs[2])[ins]; smap[sub][ins] = (w0 * sn[0] + w1 * sn[1] + w2 * sn[2])[ins]
            ntri += 1
    cov = rmap >= 0
    if cov.sum() < 200: log('sidewall: no coverage'); return
    rv = rmap[cov]; rmin = float(np.percentile(rv, 1)); rmax = float(np.percentile(rv, 99)); span = max(rmax - rmin, 1e-3)
    th = np.arctan2(smap, cmap); q = np.clip((rmap - rmin) / span, 0, 1)
    strip = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sidewall_text.png'), check_existing=True)
    sw, sh = strip.size; sp_ = np.empty(sw * sh * 4, dtype=np.float32); strip.pixels.foreach_get(sp_); sp_ = sp_.reshape(sh, sw, 4)[:, :, 0]
    b0, b1 = cfg.get('band', [0.34, 0.8]); rep_ = cfg.get('repeat', 2)
    tu_ = ((th / (2 * math.pi) + 0.5) * rep_) % 1.0; tv_ = (q - b0) / (b1 - b0)
    text = np.where(cov & (tv_ > 0) & (tv_ < 1), sp_[np.clip((tv_ * (sh - 1)).astype(np.int32), 0, sh - 1), np.clip((tu_ * (sw - 1)).astype(np.int32), 0, sw - 1)], 0.0).astype(np.float32)
    ridges = (np.exp(-((q - 0.1) / 0.025) ** 2) + np.exp(-((q - 0.2) / 0.02) ** 2) + np.exp(-((q - 0.9) / 0.025) ** 2)).astype(np.float32) * cov
    def blur(a_):
        for _ in range(2): a_ = (a_ + np.roll(a_, 1, 0) + np.roll(a_, -1, 0) + np.roll(a_, 1, 1) + np.roll(a_, -1, 1)) / 5.0
        return a_
    height = blur(text * 1.0 + ridges * 0.6)
    white = bool(cfg.get('white'))
    px = np.empty(W_ * H_ * 4, dtype=np.float32); im.pixels.foreach_get(px); px = px.reshape(H_, W_, 4)
    base_c = 0.15; let_c = 0.86 if white else 0.2
    val = base_c + blur(text) * (let_c - base_c) + ridges * 0.015
    for ch in range(3): px[:, :, ch][cov] = val[cov]
    px[:, :, 3][cov] = 1.0
    _swap_image(im, px, 'sw')
    if nn is not None and nn.image.size[0] > 0:
        imn = nn.image; Wn, Hn = imn.size
        hgt = height if (Wn, Hn) == (W_, H_) else None
        if hgt is not None:
            pn = np.empty(Wn * Hn * 4, dtype=np.float32); imn.pixels.foreach_get(pn); pn = pn.reshape(Hn, Wn, 4)
            k_ = cfg.get('emboss', 2.2); dy, dx = np.gradient(hgt)
            nx = -dx * k_; ny = -dy * k_; nz = np.ones_like(nx); ln = np.sqrt(nx * nx + ny * ny + 1)
            pn[:, :, 0][cov] = (nx / ln * 0.5 + 0.5)[cov]; pn[:, :, 1][cov] = (ny / ln * 0.5 + 0.5)[cov]; pn[:, :, 2][cov] = (nz / ln * 0.5 + 0.5)[cov]
            _swap_image(imn, pn, 'swn')
    if rn is not None and rn.image.size[0] == W_ and rn.image.size[1] == H_ and rn.image != im:
        imr = rn.image; pr = np.empty(W_ * H_ * 4, dtype=np.float32); imr.pixels.foreach_get(pr); pr = pr.reshape(H_, W_, 4)
        pr[:, :, 0][cov] = 0.86; pr[:, :, 1][cov] = 0.86 if low.endswith(('.glb', '.gltf')) else 0.0; pr[:, :, 2][cov] = 0.0
        _swap_image(imr, pr, 'swr')
    log('sidewall retextured', im.name, W_, H_, 'texels', int(cov.sum()), 'tris', ntri, 'r', round(rmin, 3), round(rmax, 3))

wheel_tris = 0; wheel_info = {}; axleQ = {}
if have_wheels:
    for w in WID:
        c = Vector([float(v) for v in wc[w]])
        hub = empty('hub_' + w, c)
        par = hub
        if w[0] == 'F': par = empty('steer_' + w, (0, 0, 0), hub)
        wn = empty('wheel_' + w, (0, 0, 0), par)        # the node the game spins; its meshes hang below it
        if not wheels[w]:
            wheel_info[w] = dict(wheel_info['RL']); log('wheel', w, 'empty (monoRear)'); continue
        wo = join(wheels[w], 'wheelmesh_' + w)
        wo.data.transform(Matrix.Translation(-c)); wo.parent = wn
        # the source wheel may carry camber / toe: spinning it about X would then sweep a cone (visible wobble). Find the true axle
        # (the odd eigenvector of the area-weighted normal covariance of a body of revolution), lay the mesh onto X, and put the
        # tilt on the non-spinning hub node instead, so the stance is kept and the wheel spins true.
        if not CFG.get('noAxleFix'):
            m_ = wo.data; n_ = len(m_.polygons)
            pn_ = np.empty(n_ * 3, dtype=np.float32); m_.polygons.foreach_get('normal', pn_); pn_ = pn_.reshape(-1, 3).astype(np.float64)
            pa_ = np.empty(n_, dtype=np.float32); m_.polygons.foreach_get('area', pa_)
            pc_ = np.empty(n_ * 3, dtype=np.float32); m_.polygons.foreach_get('center', pc_); pc_ = pc_.reshape(-1, 3)
            if n_ > 50:
                # candidates: the axle as modeled (X) and normal-covariance fits over several radial bands; the judge is the measured
                # runout of the tire over a full turn (outer radius and both side faces per 10-degree sector). Then a bounded polish.
                cov_ = me_co(m_).astype(np.float64); rpc_ = np.hypot(pc_[:, 1], pc_[:, 2])
                def nfit_(k0):
                    sl = rpc_ > k0 * float(wr[w])
                    if sl.sum() < 50: return None
                    val_, vec_ = np.linalg.eigh((pn_[sl] * pa_[sl, None]).T @ pn_[sl])
                    kk = int(np.argmax([abs(val_[i] - (val_.sum() - val_[i]) / 2) for i in range(3)])); a = vec_[:, kk]; a = a if a[0] > 0 else -a
                    return a if a[0] > math.cos(math.radians(16)) else None
                def runout_(ax):
                    ax = ax / np.linalg.norm(ax); u = np.cross(ax, [0.0, 0.0, 1.0]); u /= np.linalg.norm(u); v = np.cross(ax, u)
                    X = cov_ @ ax; Y = cov_ @ u; Z = cov_ @ v
                    r0 = np.hypot(Y, Z); ring = r0 > 0.8 * r0.max()
                    Y = Y - 0.5 * (Y[ring].min() + Y[ring].max()); Z = Z - 0.5 * (Z[ring].min() + Z[ring].max())
                    r = np.hypot(Y, Z); R_ = r.max(); sec = (np.floor((np.arctan2(Z, Y) + math.pi) / (2 * math.pi) * 36).astype(int)) % 36
                    rm = np.zeros(36); np.maximum.at(rm, sec, r)
                    o = r > 0.88 * R_; xm = np.full(36, -9.0); xn = np.full(36, 9.0); np.maximum.at(xm, sec[o], X[o]); np.minimum.at(xn, sec[o], X[o])
                    full = (xm > -8).sum() >= 34
                    rad = float(rm.max() - rm[rm > 0].min()); axl = float(max(xm[xm > -8].max() - xm[xm > -8].min(), xn[xn < 8].max() - xn[xn < 8].min())) if full else 0.0
                    return rad + 0.35 * axl
                X0 = np.array([1.0, 0.0, 0.0]); base_ = runout_(X0); best_ = (X0, base_)
                for k0 in (0.3, 0.55, 0.7, 0.8):
                    a = nfit_(k0)
                    if a is not None:
                        ro = runout_(a)
                        if ro < best_[1] - 0.0004: best_ = (a, ro)
                if best_[0] is not X0:
                    cur, cur_s = best_
                    for step in (0.4, 0.15, 0.05):
                        for _ in range(4):
                            moved = False
                            for dy_, dz_ in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                                cand = cur + np.array([0.0, dy_, dz_]) * math.tan(math.radians(step)); cand /= np.linalg.norm(cand)
                                ro = runout_(cand)
                                if ro < cur_s - 1e-5: cur, cur_s, moved = cand, ro, True
                            if not moved: break
                    best_ = (cur, cur_s)
                a_ = best_[0]; ang_ = math.degrees(math.acos(max(-1.0, min(1.0, float(a_[0])))))
                log('wheel', w, 'runout mm as modeled', round(base_ * 1000, 1), '-> fitted', round(best_[1] * 1000, 1))
                if 0.1 < ang_ < 16:
                    q_ = Vector([float(v) for v in a_]).rotation_difference(Vector((1, 0, 0)))
                    Q_ = q_.to_matrix().to_4x4(); m_.transform(Q_)
                    co_ = me_co(m_); rr_ = np.hypot(co_[:, 1], co_[:, 2]); ring_ = co_[rr_ > 0.8 * rr_.max()]
                    dy_ = 0.5 * float(ring_[:, 1].min() + ring_[:, 1].max()); dz_ = 0.5 * float(ring_[:, 2].min() + ring_[:, 2].max())
                    m_.transform(Matrix.Translation((0, -dy_, -dz_)))
                    hub.rotation_mode = 'QUATERNION'; hub.rotation_quaternion = q_.inverted(); axleQ[w] = Q_
                    log('wheel', w, 'axle tilt', round(ang_, 2), 'deg moved to the hub node; recentered', round(dy_ * 1000, 1), round(dz_ * 1000, 1), 'mm')
        # tyre / rim split by islands for materials that do not say which they are
        wme = wo.data; wn = [m.name for m in wme.materials]
        gen = [i for i, n in enumerate(wn) if n.split(':', 1)[0] == 'wheel']
        Rw = float(wr[w])
        if gen:
            wmi = np.empty(len(wme.polygons), dtype=np.int32); wme.polygons.foreach_get('material_index', wmi)
            sel = np.isin(wmi, gen)
            isl, co = islands(wme, sel)
            rad = np.sqrt(co[:, 1] ** 2 + co[:, 2] ** 2)
            pmin = np.array([min(rad[v] for v in p.vertices) for p in wme.polygons]); pmax = np.array([max(rad[v] for v in p.vertices) for p in wme.polygons])
            nt_ = 0
            for iid in np.unique(isl[sel]):
                f = isl == iid
                is_tire = pmax[f].max() > CFG.get('tireMaxK', 0.9) * Rw and pmin[f].min() > CFG.get('tireMinK', 0.5) * Rw
                for i in gen:
                    ff = f & (wmi == i)
                    if ff.any(): wmi[ff] = slot_for(wme, derive_mat(wme, i, 'tire' if is_tire else 'rim')); nt_ += int(ff.sum()) if is_tire else 0
            if nt_ == 0 or CFG.get('tireByRadius'):   # welded tyre + rim: split per face by radius
                k = CFG.get('rimK', 0.74)
                for i in gen:
                    base_ = (np.isin(wmi, [slot_for(wme, derive_mat(wme, i, 'tire')), slot_for(wme, derive_mat(wme, i, 'rim'))])) | (wmi == i)
                    wmi[base_ & (pmin > k * Rw)] = slot_for(wme, derive_mat(wme, i, 'tire'))
                    wmi[base_ & (pmin <= k * Rw)] = slot_for(wme, derive_mat(wme, i, 'rim'))
                log('wheel', w, 'tyre split by radius', k)
            wme.polygons.foreach_set('material_index', wmi); wme.update()
        # tyre width / x-centre from tyre faces
        wn = [m.name for m in wme.materials]; wmi = np.empty(len(wme.polygons), dtype=np.int32); wme.polygons.foreach_get('material_index', wmi)
        ts = [i for i, n in enumerate(wn) if n.split(':', 1)[0] == 'tire']
        co = me_co(wme); tw = ww[w]; tx = 0.0
        if ts:
            vs = set()
            for p in wme.polygons:
                if wmi[p.index] in ts: vs.update(p.vertices)
            if vs:
                tc = co[list(vs)]; tw = float(tc[:, 0].max() - tc[:, 0].min()); tx = float(0.5 * (tc[:, 0].max() + tc[:, 0].min()))
                rr = np.sqrt(tc[:, 1] ** 2 + tc[:, 2] ** 2); Rw = float(np.percentile(rr, 99.5))
        if w == 'FL':
            try: retex_sidewall(wme, Rw)
            except Exception as e: log('sidewall retexture failed', repr(e))
        wheel_info[w] = {'c': [float(c[0]), float(c[1]), float(c[2])], 'r': Rw, 'rBox': float(wr[w]), 'w': tw, 'tyreX': tx, 'tris': tris(wo)}
        wheel_tris += tris(wo)
        if hubs[w]:
            ho = join(hubs[w], 'caliper_' + w); ho.data.transform(Matrix.Translation(-c)); 
            if w in axleQ: ho.data.transform(axleQ[w])                  # keep the caliper where it was once the hub node carries the tilt
            ho.parent = par; wheel_tris += tris(ho)   # front: under steer_XX (yaws, does not spin)
            hc = me_co(ho.data); wheel_info[w]['hubBox'] = [np.round(hc.min(0), 3).tolist(), np.round(hc.max(0), 3).tolist()]

    for w in WID:
        if not twins[w]: continue
        mn = np.min([it['min'] for it in twins[w]], 0); mx = np.max([it['max'] for it in twins[w]], 0); c = Vector([float(v) for v in 0.5 * (mn + mx)])
        tn = empty('twin_' + w, c); to = join(twins[w], 'wheelmesh_' + w + '_twin'); to.data.transform(Matrix.Translation(-c)); to.parent = tn
        wheel_tris += tris(to); log('twin', w, 'c', np.round(np.array(c), 3), 'parts', len(twins[w]))

# drop empty material slots on every mesh
for o in sc.objects:
    if o.type != 'MESH': continue
    m_ = o.data; n = len(m_.polygons); a = np.empty(n, dtype=np.int32); m_.polygons.foreach_get('material_index', a)
    used = sorted(set(a.tolist())); remap = {u: i for i, u in enumerate(used)}
    if len(used) != len(m_.materials):
        mats_ = [m_.materials[u] for u in used]
        a2 = np.array([remap[v] for v in a.tolist()], dtype=np.int32)
        while len(m_.materials): m_.materials.pop(index=0)
        for mm in mats_: m_.materials.append(mm)
        m_.polygons.foreach_set('material_index', a2); m_.update()
    if CFG.get('smooth'):
        for p in m_.polygons: p.use_smooth = True

# body: one object per material (so UV sets can differ), extra UV sets only where a glow atlas needs them
def uses_uv2(mat):
    return bool(mat and mat.node_tree and any(n.type == 'UVMAP' for n in mat.node_tree.nodes))
bpy.ops.object.select_all(action='DESELECT'); body_o.select_set(True); bpy.context.view_layer.objects.active = body_o
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
_n = {}
for o in [x for x in sc.objects if x.type == 'MESH' and x.parent == body_e]:
    mat = o.data.materials[0] if len(o.data.materials) else None
    role = mat.name.split(':', 1)[0] if mat else 'misc'
    _n[role] = _n.get(role, 0) + 1
    o.name = 'body_' + role + ('' if _n[role] == 1 else '_' + str(_n[role])); o.data.name = o.name
# wheels / calipers: one object per material too
for o in [x for x in sc.objects if x.type == 'MESH' and (x.name.startswith('wheelmesh_') or x.name.startswith('caliper_')) and len(x.data.materials) > 1]:
    base_ = o.name
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    for i_, p_ in enumerate([x for x in bpy.context.selected_objects if x.type == 'MESH']):
        mat = p_.data.materials[0] if len(p_.data.materials) else None
        p_.name = base_ + '_' + (mat.name.split(':', 1)[0] if mat else 'misc') + ('' if i_ == 0 else str(i_)); p_.data.name = p_.name
def has_tex(mat):
    return bool(mat and mat.node_tree and any(n.type == 'TEX_IMAGE' and n.image for n in mat.node_tree.nodes))
for o in sc.objects:
    if o.type != 'MESH': continue
    keep = 2 if any(uses_uv2(m_) for m_ in o.data.materials) else (1 if any(has_tex(m_) for m_ in o.data.materials) else 0)
    while len(o.data.uv_layers) > keep: o.data.uv_layers.remove(o.data.uv_layers[len(o.data.uv_layers) - 1])
# optional decimation of heavy role slots is not needed for the chosen cars (budgets hold); report counts
total = sum(tris(o) for o in sc.objects if o.type == 'MESH')
by_role = {}
for o in sc.objects:
    if o.type != 'MESH': continue
    m_ = o.data; a = np.empty(len(m_.polygons), dtype=np.int32); m_.polygons.foreach_get('material_index', a)
    lt = np.empty(len(m_.polygons), dtype=np.int32); m_.polygons.foreach_get('loop_total', lt)
    for i, mm in enumerate(m_.materials):
        t = int((lt[a == i] - 2).sum())
        if t: by_role[mm.name] = by_role.get(mm.name, 0) + t
log('tris', total, 'wheels+hubs', wheel_tris)

# ---------------------------------------------------------------- export
glb = os.path.join(OUT, 'car.glb')
# [car3] materials that keep the source's alpha cut-out: glbmask.py sets them to alphaMode MASK in the GLB
json.dump(sorted({m_.name for o_ in sc.objects if o_.type == 'MESH' for m_ in o_.data.materials if m_ and m_.get('car3_mask')}), open(os.path.join(OUT, 'masks.json'), 'w'), indent=0)
bpy.ops.object.select_all(action='SELECT')
kw = dict(filepath=glb, export_format='GLB', use_selection=False, export_yup=True, export_apply=False, export_texcoords=True, export_normals=True,
          export_tangents=False, export_materials='EXPORT', export_image_format='AUTO', export_draco_mesh_compression_enable=False,
          export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False, export_extras=False)
try: bpy.ops.export_scene.gltf(export_vertex_color='NONE', **kw)
except TypeError: bpy.ops.export_scene.gltf(**kw)
g = lambda p: [round(float(p[0]), 4), round(float(p[2]), 4), round(float(-p[1]), 4)]   # blender car frame -> glTF (x, y, z)
meas = {'id': CFG.get('id'), 'src': SRC, 'scale': scale, 'tris': total, 'wheelTris': wheel_tris, 'bytes': os.path.getsize(glb),
        'dims': {'length': round(L_, 3), 'width': round(float(allmax[0] - allmin[0]), 3), 'height': round(H_, 3)},
        'bboxMin': g(allmin), 'bboxMax': g(allmax), 'front': round(float(allmax[1]), 4), 'rear': round(float(allmin[1]), 4),
        'haveWheels': have_wheels, 'materials': by_role, 'bodyWidth': round(body_width, 3),
        'groundClearance': None if clearance is None else round(clearance, 3), 'noseClearance': None if nose_clearance is None else round(nose_clearance, 3),
        'tailClearance': None if tail_clearance is None else round(tail_clearance, 3),
        'headlights': [g(p) if p else None for p in head], 'taillights': [g(p) if p else None for p in tail],
        'headFrontZ': [(-p[0]) if p else None for p in heady], 'tailRearZ': [(-p[0]) if p else None for p in taily],
        'headGlow': [g(p) if p else None for p in head_s], 'tailGlow': [g(p) if p else None for p in tail_s]}
if have_wheels:
    meas['wheels'] = [g(wheel_info[w]['c']) for w in WID]
    meas['wheelR'] = [round(wheel_info[w]['r'], 4) for w in WID]; meas['wheelRBox'] = [round(wheel_info[w]['rBox'], 4) for w in WID]
    meas['wheelW'] = [round(wheel_info[w]['w'], 4) for w in WID]; meas['tyreX'] = [round(wheel_info[w]['tyreX'], 4) for w in WID]
    meas['wheelbase'] = round(float(0.5 * (wc['FL'][1] + wc['FR'][1]) - 0.5 * (wc['RL'][1] + wc['RR'][1])), 4)
    meas['trackF'] = round(float(wc['FR'][0] - wc['FL'][0]), 4); meas['trackR'] = round(float(wc['RR'][0] - wc['RL'][0]), 4)
    meas['hubBox'] = {w: wheel_info[w].get('hubBox') for w in WID}
json.dump(meas, open(os.path.join(OUT, 'measure.json'), 'w'), indent=1)
log('DONE', glb, round(os.path.getsize(glb) / 1e6, 2), 'MB', 'tris', total)
