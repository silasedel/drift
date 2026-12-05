# [gum] Eucalypts for Mount Koora Circuit, grown procedurally in Blender (headless) -> public/drift/props/gum2_*.glb (+ _mid LODs)
#   blender -b --factory-startup --disable-autoexec -P tools/env/scripts/bl_gum_trees2.py -- <tex dir> <out dir> [--preview <png dir>] [names...]
# Textures come from build_gum_tex.py (the owner's ChatGPT bark and leaf-sprig images): the GLBs carry no images of their own
# (export_image_format NONE); glb_gum_post.py writes the materials and points them at the shared props/gumtex/ files.
# Form, after Blue Mountains / Bathurst gums: tall, straight-ish pale trunks that fork high into a few leaders, limbs that rise then
# spread, open clumpy crowns of drooping sprays at the branch ends (sky shows through), dead limbs and broken stubs, the odd tree
# with a dark fissured "sock" of rough bark round its foot. Six forms (sizes at scale 1, the game scales 0.4-1.6):
#   gum2_young (10 m sapling-pole), gum2_mature (20 m), gum2_tall (30 m emergent), gum2_twin (22 m, forks at 2.5 m into two trunks),
#   gum2_lean (18 m, bent trunk leaning ~12 deg), gum2_stag (16 m dead stag, no foliage)
# Each comes twice: full detail (gum2_<n>.glb) and a mid LOD (gum2_<n>_mid.glb: the finest twigs dropped, fewer sides, half the
# leaf cards at 1.35x size). The far LOD is the game's baked impostor (dress.js bakeImpostors), made from the full mesh.
# Materials: 'bark', 'bark_sock' (trunk) and 'leaves' (dress.js LEAF regex). Units metres, Y up in the GLB, origin at the foot.
import bpy, bmesh, sys, math, random, json, os
from mathutils import Vector, Quaternion, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
TEXD, OUT = argv[0], argv[1]
PREV = None
if '--preview' in argv: PREV = argv[argv.index('--preview') + 1]
ONLY = [a for a in argv[2:] if not a.startswith('--') and a != PREV]
CELLS = json.load(open(TEXD + '/gum_leaf_cells.json'))['cells']
SP = [c for c in CELLS if c.get('kind', 'sprig') == 'sprig']; CL = [c for c in CELLS if c.get('kind') == 'clump'] or SP   # [gum] v2: sprays / foliage masses
PX = 0.00125   # metres per source pixel of the sprig images: a 500 px spray is 0.62 m, its leaves 15-25 cm (real E. leaves)

def img(name, data=False):
    i = bpy.data.images.load(TEXD + '/' + name, check_existing=True)
    if data: i.colorspace_settings.name = 'Non-Color'
    return i

def mat_tex(name, col, nrm, alpha=False, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = img(col); nt.links.new(ti.outputs['Color'], b.inputs['Base Color'])
    if alpha:
        nt.links.new(ti.outputs['Alpha'], b.inputs['Alpha'])
        try: m.surface_render_method = 'DITHERED'
        except Exception: pass
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img(nrm, True)
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = rough
    m.use_backface_culling = False
    return m

class Tree:
    def __init__(s, F, seed):
        s.F = F; s.R = random.Random(seed); s.br = []; s.clumps = []
    def perp(s, d):
        a = d.orthogonal().normalized(); a.rotate(Quaternion(d, s.R.uniform(0, 2 * math.pi))); return a
    def limb(s, p, d, L, r0, r1, lvl, dead=False):
        F, R = s.F, s.R
        seg = max(0.22, min(0.9, L / (9, 8, 6, 4, 3, 3)[lvl])) if lvl < 2 or not dead else L / 3; n = max(2, int(round(L / seg))); seg = L / n
        pts, rad = [p.copy()], [r0]; q = p.copy(); dd = d.copy(); wan = F['wander'][lvl]; grav = F['up'][lvl]
        out = Vector((p.x, p.y, 0)); out = out.normalized() if out.length > 0.05 else Vector((0, 0, 0))
        for k in range(1, n + 1):
            t = k / n
            dd = (Quaternion(s.perp(dd), R.gauss(0, wan)) @ dd).normalized()
            g = grav + (F['droop'][lvl] * t * t if lvl >= 2 else 0)          # branch ends sag: gum sprays hang
            dd = (dd + Vector((0, 0, g)) * seg + out * F['outward'][lvl] * seg).normalized()
            q = q + dd * seg; pts.append(q.copy()); rad.append(r0 + (r1 - r0) * t ** 0.85)
        s.br.append(dict(pts=pts, rad=rad, lvl=lvl, dead=dead, trunk=lvl == 0))
        return pts, rad, dd
    def grow(s, p, d, L, r0, lvl, dead=False):
        F, R = s.F, s.R
        last = lvl >= F['levels']
        r1 = max(0.006, r0 * F['taper'][lvl]) if not dead else r0 * R.uniform(0.45, 0.7)
        pts, rad, dend = s.limb(p, d, L, r0, r1, lvl, dead)
        if dead:                                                               # a dead limb: bare, a couple of broken side spurs
            if lvl < 3:
                for j in range(R.randint(0, 2)):
                    i = R.randint(len(pts) // 3, len(pts) - 1)
                    s.limb(pts[i], (Quaternion(s.perp(dend), R.uniform(0.5, 1.0)) @ dend).normalized(), L * R.uniform(0.15, 0.35), rad[i] * 0.6, rad[i] * 0.35, lvl + 1, True)
            return
        if last or L < F['minL']:
            if F.get('bare'): return
            s.clumps.append((pts[-1], dend, lvl, rad[-1]))
            if len(pts) > 3 and R.random() < F['clump2']: s.clumps.append((pts[-3], dend, lvl, rad[-3]))
            if len(pts) > 5 and R.random() < F['clump2'] * 0.6: s.clumps.append((pts[len(pts) // 2], dend, lvl, rad[len(pts) // 2]))
            return
        # terminal fork: 2 (sometimes 3) children splitting round the parent's end direction
        nk = R.choice(F['kids'][lvl]); az0 = R.uniform(0, 2 * math.pi)
        for k in range(nk):
            ax = s.perp(dend); ax.rotate(Quaternion(dend, az0 + 2 * math.pi * k / nk))
            nd = (Quaternion(ax, F['spread'][lvl] * R.uniform(0.7, 1.25)) @ dend).normalized()
            dl = lvl < F['levels'] - 1 and R.random() < F['deadP'][lvl]
            j0 = -2 if lvl < 2 and len(pts) > 2 else -1   # big forks start a segment down inside the parent: its open end stays hidden in the children
            if j0 == -2: rad[-1] = min(rad[-1], rad[-2] * 0.6)   # and the parent necks in over that segment, inside the children (no shoulder)
            s.grow(pts[j0], nd, L * F['shrink'][lvl] * R.uniform(0.78, 1.15) * (0.55 if dl else 1) + (pts[-1] - pts[j0]).length, rad[j0] * R.uniform(0.72, 0.86), lvl + 1, dl)
        # side branches along the limb's upper part
        ns = R.randint(*F['side'][lvl])
        for j in range(ns):
            t = R.uniform(F['sideT'][lvl], 0.92); i = min(len(pts) - 2, max(1, int(t * (len(pts) - 1))))
            ax = s.perp(dend); nd = (Quaternion(ax, F['sideA'][lvl] * R.uniform(0.75, 1.2)) @ (pts[i + 1] - pts[i]).normalized()).normalized()
            dl = R.random() < F['deadP'][lvl]
            s.grow(pts[i], nd, L * F['sideL'][lvl] * R.uniform(0.7, 1.2) * (1 - t * 0.4) * (0.6 if dl else 1), rad[i] * R.uniform(0.5, 0.7), lvl + 1, dl)
    def build(s):
        F, R = s.F, s.R
        lean = F['lean']; az = R.uniform(0, 2 * math.pi)
        d0 = Vector((math.cos(az) * math.sin(lean), math.sin(az) * math.sin(lean), math.cos(lean))).normalized()
        # trunk to the first fork, then the leaders: the trunk segment carries its own wander; a bent trunk (lean form) curves back up
        H, fh, r0 = F['H'], F['forkH'], F['r0']
        old = F['up'][0]
        pts, rad, dend = s.limb(Vector((0, 0, -0.35)), d0, fh + 0.35, r0, r0 * F['taperT'], 0)
        s.br[-1]['flare'] = F['flare']; s.br[-1]['sock'] = F.get('sock', 0)
        for j in range(R.randint(*F['stubs'])):                                  # broken stubs of shed lower limbs
            z = R.uniform(fh * 0.3, fh * 0.95); i = min(len(pts) - 2, max(1, int(z / (fh + 0.35) * (len(pts) - 1))))
            nd = (Quaternion(s.perp(dend), R.uniform(0.9, 1.4)) @ dend).normalized()
            s.limb(pts[i], nd, R.uniform(0.25, 0.9) * (r0 / 0.3) ** 0.5, rad[i] * R.uniform(0.25, 0.4), rad[i] * 0.2, 2, True)
        rest = H - fh; nl = R.choice(F['leaders'])
        for k in range(nl):
            ax = s.perp(dend); ax.rotate(Quaternion(dend, 2 * math.pi * k / nl + R.uniform(-0.4, 0.4)))
            nd = (Quaternion(ax, F['spread0'] * R.uniform(0.75, 1.2)) @ dend).normalized()
            j0 = -2 if fh > 4 else -1   # the twin's two trunks rise from the low fork itself
            if j0 == -2: rad[-1] = min(rad[-1], rad[-2] * 0.6)   # the trunk necks in inside the leaders
            s.grow(pts[j0], nd, rest * F['leadL'] * R.uniform(0.85, 1.1) + (pts[-1] - pts[j0]).length, rad[j0] * R.uniform(0.84, 0.92) * (1.0 if nl == 2 else 0.92), 1, F.get('dead', False))   # from a segment down: the trunk's end hides inside the leaders
        return s

def tube(bm, uvl, pts, rad, sides, ringStep, flare=0.0, sock=0.0, R=None, cap=False):
    # rings along the polyline (re-sampled to ringStep), parallel-transport frames; u round the limb, v along it (1.1 m tile)
    P, Rr = [pts[0]], [rad[0]]
    for i in range(1, len(pts)):
        a, b = pts[i - 1], pts[i]; L = (b - a).length; m = max(1, int(round(L / ringStep)))
        if (flare or sock) and min(a.z, b.z) < max(1.4, sock * 1.45 + 0.3): m = max(m, int(L / 0.14))   # dense rings: the flare and the sock's ragged edge
        for k in range(1, m + 1): t = k / m; P.append(a.lerp(b, t)); Rr.append(rad[i - 1] + (rad[i] - rad[i - 1]) * t)
    if flare:   # extra rings near the foot for the buttress flare and the sock edge
        pass
    n = len(P); rings = []; prev = None; vlen = [0.0]
    for i in range(1, n): vlen.append(vlen[-1] + (P[i] - P[i - 1]).length)
    ur = max(1, round(2 * math.pi * Rr[0] / 1.1)); ph = R.uniform(0, 6.28) if R else 0
    for i in range(n):
        t = (P[min(i + 1, n - 1)] - P[max(i - 1, 0)]).normalized()
        if prev is None: prev = t.orthogonal().normalized()
        x = (prev - t * prev.dot(t)).normalized(); y = t.cross(x); prev = x
        ring = []
        for j in range(sides):
            a = 2 * math.pi * j / sides; r = Rr[i]
            if flare:   # root flare: 4-5 buttress lobes swelling the last metre
                z = max(0.0, P[i].z); f = flare * math.exp(-z / 0.55)
                r *= 1 + f * (0.75 + 0.45 * math.cos(4 * a + ph) + 0.2 * math.cos(7 * a + ph * 2))
            ring.append(bm.verts.new(P[i] + (x * math.cos(a) + y * math.sin(a)) * r))
        rings.append(ring)
    sl = None
    if sock:   # ragged upper edge of the rough-bark sock: height per angle
        sl = [sock * (1 + 0.28 * math.sin(3 * a + ph) + 0.18 * math.sin(7 * a + ph * 3) + R.uniform(-0.12, 0.12)) for a in [2 * math.pi * j / sides for j in range(sides)]]
    for i in range(n - 1):
        for j in range(sides):
            a, b, c, d = rings[i][j], rings[i][(j + 1) % sides], rings[i + 1][(j + 1) % sides], rings[i + 1][j]
            f = bm.faces.new((a, b, c, d))
            us = [j / sides * ur, (j + 1) / sides * ur, (j + 1) / sides * ur, j / sides * ur]; vs = [vlen[i] / 1.1, vlen[i] / 1.1, vlen[i + 1] / 1.1, vlen[i + 1] / 1.1]
            for lp, u, v in zip(f.loops, us, vs): lp[uvl].uv = (u, v)
            if sl is not None and (P[i].z + P[i + 1].z) / 2 < sl[j]: f.material_index = 1
            f.smooth = True
    if cap and Rr[-1] > 0.02:   # the broken end of a dead limb or stub: a closed, pale stump face (no hole into the tube)
        f = bm.faces.new(rings[-1]); f.smooth = False   # ring order winds round +t: faces out of the end
        for lp in f.loops: d = lp.vert.co - P[-1]; lp[uvl].uv = (0.5 + d.x * 0.8, 0.5 + d.y * 0.8)
    return rings

SIDES = {0: [14, 9, 6, 4, 3, 3], 1: [8, 5, 4, 3, 3, 3], 2: [6, 4, 3, 3, 3, 3]}   # [koora2] lod 2: the far mesh
def emit(T, name, lod, mats):
    F, R = T.F, random.Random(hash(name) & 0xffff)
    me = bpy.data.meshes.new(name + '_bark'); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    maxL = F['levels']
    for b in T.br:
        lvl = b['lvl']
        if lod == 0 and b['rad'][0] < 0.011 and lvl >= 3: continue    # hair-thin twigs: the sprays' own stems (in the texture) do it
        if lod == 1 and lvl >= maxL and not b['trunk'] and not F.get('bare'): continue    # mid LOD: no twigs (the sprays hide them)
        if lod == 1 and b['dead'] and b['rad'][0] < 0.03: continue
        if lod == 2 and not b['trunk'] and (lvl >= 3 or b['rad'][0] < (0.07 if lvl >= 2 else 0.045)): continue   # [koora2] far: trunk, limbs, boughs
        sides = SIDES[lod][min(lvl, 5)]
        if b['rad'][0] < 0.035: sides = min(sides, 4 if lod == 0 else 3)
        if b['rad'][0] < 0.015: sides = 3
        step = max(0.5, b['rad'][0] * 6) * (1.0, 2.5, 5.0)[lod]
        if b['trunk']: step = (0.6, 1.6, 3.0)[lod]
        if lod == 2:   # [koora2] far: every third point, no flare / sock rings, no caps
            ix = list(range(0, len(b['pts']) - 1, 3)) + [len(b['pts']) - 1]
            tube(bm, uvl, [b['pts'][i] for i in ix], [b['rad'][i] for i in ix], sides, step, 0, 0, R, False)
        else: tube(bm, uvl, b['pts'], b['rad'], sides, step, b.get('flare', 0), b.get('sock', 0), R, b['dead'])
    bm.to_mesh(me); bm.free()
    me.materials.append(mats['bark']); me.materials.append(mats['bark_sock'])
    ob = bpy.data.objects.new(name + '_bark', me); bpy.context.collection.objects.link(ob)
    obs = [ob]
    if T.clumps:
        me2 = bpy.data.meshes.new(name + '_leaves'); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); cl = bm.loops.layers.float_color.new('Col')
        ctr = sum((c[0] for c in T.clumps), Vector()) / len(T.clumps); ctr.z -= 1.0
        R = random.Random(7)
        for (p, d, lvl, r) in T.clumps:
            nC = R.randint(*F['cards']); nK = R.randint(*F['mass']); yk = R.uniform(0, math.pi)
            # [gum] v2: first the foliage masses (clump cards: ~18 sprays composited in layers, 1.6-2.6 m), crossed round the twig end,
            # then single sprays round them for the ragged edge. The mid LOD keeps every mass (same crown) and ~40 % of the sprays.
            specs = [('mass', i) for i in range(nK)] + [('spray', i) for i in range(nC)]
            if lod == 2: specs = [('mass', i) for i in range(min(nK, 1 + (R.random() < 0.45)))]   # [koora2] far: one or two masses per twig end, larger, no sprays
            for kind, k in specs:
                if kind == 'spray' and lod == 1 and R.random() < 0.6: R.random(); continue
                pool = CL if kind == 'mass' else SP; C = pool[R.randrange(len(pool))]
                sz = PX * (R.uniform(0.72, 1.12) * (1.3 if lod == 2 else 1.0) if kind == 'mass' else R.uniform(0.85, 1.2) * (1.4 if lod == 1 else 1.0)) * F['cardK']
                w, h = C['size'][0] * sz, C['size'][1] * sz
                ax_, ay_ = C['attach']
                outv = (p - ctr); outv.z *= 0.35; outv = outv.normalized() if outv.length > 0.01 else Vector((1, 0, 0))
                if kind == 'mass':   # hung from just above the twig end, the masses crossed at even angles
                    A = p + Vector((R.uniform(-1, 1), R.uniform(-1, 1), 0)) * F['clumpR'] * 0.5 + Vector((0, 0, R.uniform(0.15, 0.45)))
                    yaw = yk + math.pi * k / nK + R.uniform(-0.25, 0.25)
                else:
                    # attach point: round the twig end, a little out and down; the spray faces roughly away from the crown's centre
                    A = p + Vector((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-0.6, 0.4))) * F['clumpR'] + outv * R.uniform(0, 0.25)
                    yaw = math.atan2(outv.y, outv.x) + math.pi / 2 + R.uniform(-1.0, 1.0)
                X = Vector((math.cos(yaw), math.sin(yaw), 0))
                if R.random() < 0.5: X = -X                                           # mirror half the sprays
                Nn = X.cross(Vector((0, 0, 1))).normalized()
                if Nn.dot(outv) < 0: Nn = -Nn
                tilt = R.uniform(-0.15, 0.6)                                          # lean the spray's face out (a little up or down)
                Y = (Vector((0, 0, 1)) * math.cos(tilt) - Nn * math.sin(tilt)).normalized()
                roll = R.uniform(-0.35, 0.35); Q = Quaternion(X.cross(Y).normalized(), roll); X = Q @ X; Y = Q @ Y
                Nf = X.cross(Y).normalized()
                if Nf.dot(outv) < 0: Nf = -Nf
                fold = R.uniform(0.15, 0.4) if lod == 0 else 0.0                       # a shallow V along the card's middle: some depth
                u0, v0, u1, v1 = C['uv']
                cols = 3 if fold else 2
                us = [0, ax_ if 0.2 < ax_ < 0.8 else 0.5, 1] if fold else [0, 1]
                vs_ = [0, 1]
                vg = [[None] * 2 for _ in range(cols)]
                for ii, uu in enumerate(us):
                    for jj, vv in enumerate(vs_):
                        pos = A + X * ((uu - ax_) * w) + Y * ((vv - ay_) * h)
                        if fold and ii == 1: pos += Nf * (fold * min(w, h) * 0.25)
                        vg[ii][jj] = bm.verts.new(pos)
                hue = R.random(); tint = (0.93 + 0.1 * hue, 1.0, 1.06 - 0.14 * hue)       # blue-green .. olive per spray
                br = R.uniform(0.86, 1.08)
                nrm = (Nf * 0.45 + outv * 0.55).normalized()
                for ii in range(cols - 1):
                    a, b, c, dv = vg[ii][0], vg[ii + 1][0], vg[ii + 1][1], vg[ii][1]
                    quad = (a, b, c, dv)
                    f = bm.faces.new(quad if (b.co - a.co).cross(dv.co - a.co).dot(Nf) > 0 else (dv, c, b, a))
                    for lp in f.loops:
                        vi = None
                        for i2 in range(cols):
                            for j2 in range(2):
                                if vg[i2][j2] is lp.vert: vi = (i2, j2)
                        lp[uvl].uv = (u0 + (u1 - u0) * us[vi[0]], v0 + (v1 - v0) * vs_[vi[1]])
                        lp[cl] = (tint[0] * br, tint[1] * br, tint[2] * br, 1.0)
                    f.smooth = True
                for ii in range(cols):
                    for jj in range(2): vg[ii][jj].normal = nrm
        bm.to_mesh(me2); bm.free()
        me2.materials.append(mats['leaves'])
        ca = me2.color_attributes['Col']; me2.color_attributes.active_color = ca
        try: me2.color_attributes.render_color_index = me2.color_attributes.active_color_index
        except Exception: pass
        # custom split normals: every card vertex carries the soft canopy normal (out from the crown)
        try:
            me2.normals_split_custom_set_from_vertices([v.normal for v in me2.vertices])
        except Exception as e: print('normals', e)
        ob2 = bpy.data.objects.new(name + '_leaves', me2); bpy.context.collection.objects.link(ob2); obs.append(ob2)
    return obs

def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def export(obs, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='NONE', export_normals=True, export_tangents=False)
    try: bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    except TypeError: bpy.ops.export_scene.gltf(**kw)

def preview(obs, path, H):
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x = 900; sc.render.resolution_y = 1200
    sc.render.film_transparent = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.42, 0.6, 0.85, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 4.5; so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (0.9, 0.2, 0.7)
    cam = bpy.data.cameras.new('cam'); cam.lens = 35; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    co.location = (H * 1.7, -H * 0.2, H * 0.5); co.rotation_euler = (math.radians(90), 0, math.radians(83))
    bpy.ops.render.render(write_still=False); bpy.data.images['Render Result'].save_render(path)
    for o in (so, co): bpy.data.objects.remove(o)

bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = dict(bark=mat_tex('bark', 'gum_bark_col.jpg', 'gum_bark_nrm.jpg', rough=0.82), bark_sock=mat_tex('bark_sock', 'gum_sock_col.jpg', 'gum_sock_nrm.jpg', rough=0.92),
            leaves=mat_tex('leaves', 'gum_leaf_col.png', 'gum_leaf_nrm.jpg', alpha=True, rough=0.6))
# per level (0 trunk .. 4): taper (end / start radius), wander (rad per segment), up (gravitropism), droop (tip sag), outward (spread from
# the stem), kids (terminal fork), spread (fork angle), shrink (child / parent length), side (side branches), sideT/sideA/sideL, deadP
BASE = dict(levels=4, taper=[0.62, 0.5, 0.45, 0.4, 0.35], taperT=0.8, wander=[0.04, 0.07, 0.11, 0.15, 0.2], up=[0.0, 0.05, 0.02, -0.01, -0.05],
            droop=[0, 0, -0.25, -0.6, -0.9], outward=[0, 0.08, 0.12, 0.08, 0.0], kids=[[2], [2, 2, 3], [2, 3], [2, 3], [2]], spread=[0.4, 0.45, 0.6, 0.75, 0.8],
            shrink=[0.7, 0.62, 0.58, 0.55, 0.5], side=[(0, 0), (1, 3), (1, 3), (1, 2), (0, 0)], sideT=[0, 0.35, 0.3, 0.25, 0], sideA=[0, 0.85, 0.95, 1.0, 0],
            sideL=[0, 0.42, 0.5, 0.55, 0], deadP=[0, 0.1, 0.07, 0.03, 0], minL=0.55, clump2=0.85, cards=(3, 5), mass=(2, 3), cardK=1.1, clumpR=0.48,
            spread0=0.38, leadL=0.62, leaders=[2, 3], stubs=(2, 5), flare=0.35, lean=0.03)
FORMS = {
    'gum2_young':  dict(BASE, H=10.0, forkH=5.2, r0=0.17, levels=3, leaders=[2, 3], leadL=0.66, stubs=(1, 3), cards=(3, 5), mass=(1, 2), cardK=0.95, spread0=0.32, flare=0.25, seed=12),
    'gum2_mature': dict(BASE, H=20.0, forkH=8.5, r0=0.42, leaders=[3], stubs=(3, 6), sock=1.6, leadL=0.7, spread0=0.45, side=[(0, 0), (1, 2), (1, 2), (0, 2), (0, 0)], seed=8),
    'gum2_tall':   dict(BASE, H=30.0, forkH=13.0, r0=0.6, leaders=[3], leadL=0.8, spread0=0.34, stubs=(4, 7), seed=14, cardK=1.2,   # [gum] v2: a crown in proportion
                        side=[(0, 0), (1, 3), (1, 2), (1, 2), (0, 0)], shrink=[0.7, 0.6, 0.56, 0.55, 0.5]),
    'gum2_twin':   dict(BASE, H=22.0, forkH=2.6, r0=0.48, leaders=[2], spread0=0.32, leadL=0.78, sock=1.1, flare=0.3, seed=9,
                        up=[0.0, 0.06, 0.02, -0.01, -0.05], wander=[0.02, 0.035, 0.1, 0.14, 0.2]),
    'gum2_lean':   dict(BASE, H=18.0, forkH=8.0, r0=0.38, lean=0.24, up=[0.022, 0.05, 0.02, -0.01, -0.05], stubs=(2, 4), seed=31,
                        side=[(0, 0), (1, 2), (1, 2), (0, 2), (0, 0)]),
    'gum2_stag':   dict(BASE, H=16.0, forkH=7.5, r0=0.32, levels=2, bare=True, leaders=[2, 3], stubs=(4, 7), flare=0.3, seed=19, minL=1.2,
                        deadP=[0, 0.45, 0.6, 0, 0], taper=[0.6, 0.45, 0.4, 0.4, 0.4], side=[(0, 0), (1, 2), (0, 1), (0, 0), (0, 0)], leadL=0.75, spread0=0.5),
}
# twin: the leaders are the two trunks (level 1 behaves like a trunk: thick, straight, long) and fork again high up
FORMS['gum2_twin'].update(taper=[0.9, 0.55, 0.45, 0.4, 0.35], shrink=[0.7, 0.68, 0.6, 0.55, 0.5], side=[(0, 0), (1, 2), (1, 3), (1, 2), (0, 0)], sideT=[0, 0.6, 0.3, 0.25, 0])
os.makedirs(OUT, exist_ok=True)
report = {}
for name, F in FORMS.items():
    if ONLY and name not in ONLY: continue
    T = Tree(F, F['seed']).build()
    for lod in (0, 1, 2):
        nm = name + ('', '_mid', '_far')[lod]
        obs = emit(T, nm, lod, MATS)
        export(obs, OUT + '/' + nm + '.glb')
        bb = [o.matrix_world @ Vector(c) for o in obs for c in o.bound_box]
        size = [round(max(v.x for v in bb) - min(v.x for v in bb), 2), round(max(v.z for v in bb), 2), round(max(v.y for v in bb) - min(v.y for v in bb), 2)]
        t = [tris(o) for o in obs]
        # trunk radius at bumper height (0.3-1.0 m), for the collider
        tr0 = T.br[0]; rb = max(r for p, r in zip(tr0['pts'], tr0['rad']) if p.z < 1.0) * (1 + F['flare'] * math.exp(-0.6 / 0.55) * 0.75)   # mean radius at 0.6 m, flare included
        report[nm] = dict(tris=sum(t), bark=t[0], leaves=t[1] if len(t) > 1 else 0, size=size, cards=len(T.clumps), trunkR=round(rb, 3))
        # the trunk's axis up to the first fork (glTF frame: x, y up, z = -Blender y) with its radius, every ~1 m: koalas sit on it
        tp = []; acc = 9e9
        for q, rr in zip(tr0['pts'], tr0['rad']):
            if q.z < 0: continue
            if acc > 0.9 or q is tr0['pts'][-1]: tp.append([round(q.x, 2), round(q.z, 2), round(-q.y, 2), round(rr, 3)]); acc = 0
            acc += 0.3
        report[nm]['trunk'] = tp
        print('TREE', nm, json.dumps(report[nm]))
        if PREV and lod == 0: preview(obs, PREV + '/' + nm + '.png', F['H'])
        for o in obs: bpy.data.objects.remove(o)
json.dump(report, open(OUT + '/gum2_report.json', 'w'), indent=1)
