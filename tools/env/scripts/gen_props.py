# Procedural FULL LOCK props (things the Southline library does not have), textured with the library-derived texture sets
# and sign faces cropped from the library's Sign Set 6 atlas. Blender 5.x headless:
#   blender -b --factory-startup -P gen_props.py -- '{"name":..., "out":..., "kind":..., ...}'
# Axes while building (Blender): X = along the road / width, -Y = front (three.js +Z), Z = up. Origin: ground, footprint centre.
import bpy, bmesh, sys, os, json, math
import numpy as np
from mathutils import Matrix, Vector
S = json.loads(sys.argv[sys.argv.index('--') + 1])
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TEX = W + '/out/tex/'
SIGNS = "/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models/Signs/Sign Set 6 - Road Sign Collection/textures/Albedo.png"
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}; ORDER = []

def new_image(name, arr, srgb=True):
    """arr: H x W x 4 float, row 0 = TOP"""
    h, w = arr.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=True)
    if not srgb: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.ascontiguousarray(arr[::-1]).astype(np.float32).ravel()); im.pack(); return im
def load_px(path):
    im = bpy.data.images.load(path); w, h = im.size; px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px)
    return px.reshape(h, w, 4)[::-1].copy()   # row 0 = top
def mat(name, color=(0.8, 0.8, 0.8), rough=0.6, metal=0.0, emit=None, texset=None, px=512, img=None, nrm=None, orm=None, ds=False, alpha=False):
    if name in MATS: return ORDER.index(name)
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    def tex(image, sock, noncolor=False):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = image
        if noncolor: image.colorspace_settings.name = 'Non-Color'
        if sock: nt.links.new(t.outputs['Color'], b.inputs[sock])
        return t
    if texset:
        ims = {}
        for k in ('col', 'nrm', 'arm'):
            im = bpy.data.images.load(TEX + texset + '_' + k + '.jpg'); im.name = texset + '_' + k
            if max(im.size) > px:
                im.scale(px, px); a = np.empty(px * px * 4, np.float32); im.pixels.foreach_get(a)
                nim = bpy.data.images.new(texset + '_' + k + '_s', px, px, alpha=False); nim.colorspace_settings.name = 'sRGB' if k == 'col' else 'Non-Color'
                nim.pixels.foreach_set(a); nim.pack(); im = nim
            ims[k] = im
        tc = tex(ims['col'], None)
        if tuple(color) != (0.8, 0.8, 0.8):   # tint the texture set
            mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1.0
            nt.links.new(tc.outputs['Color'], mix.inputs[6]); mix.inputs[7].default_value = (*color, 1); nt.links.new(mix.outputs[2], b.inputs['Base Color'])
        else: nt.links.new(tc.outputs['Color'], b.inputs['Base Color'])
        tn = tex(ims['nrm'], None, True); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
        ta = tex(ims['arm'], None, True); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(ta.outputs['Color'], sp.inputs['Color'])
        nt.links.new(sp.outputs['Green'], b.inputs['Roughness']); nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
    if img is not None:
        t = tex(img, 'Base Color')
        if alpha: nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if nrm is not None:
        tn = tex(nrm, None, True); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if orm is not None:
        ta = tex(orm, None, True); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(ta.outputs['Color'], sp.inputs['Color'])
        nt.links.new(sp.outputs['Green'], b.inputs['Roughness']); nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
    if emit: b.inputs['Emission Color'].default_value = (*emit[:3], 1); b.inputs['Emission Strength'].default_value = emit[3]
    m.use_backface_culling = not ds
    MATS[name] = m; ORDER.append(name); return ORDER.index(name)

class MB:
    def __init__(s): s.bm = bmesh.new(); s.uv = s.bm.loops.layers.uv.new('UVMap'); s.M = Matrix.Identity(4)
    def face(s, pts, mi, uvs=None, smooth=False):
        vs = [s.bm.verts.new(s.M @ Vector(p)) for p in pts]
        try: f = s.bm.faces.new(vs)
        except ValueError: return None
        f.material_index = mi; f.smooth = smooth
        if uvs:
            for l, uv in zip(f.loops, uvs): l[s.uv].uv = uv
        return f
    def quad(s, a, b, c, d, mi, uv=((0, 0), (1, 0), (1, 1), (0, 1)), smooth=False): return s.face([a, b, c, d], mi, uv, smooth)
    def box(s, c, sz, mi, t=1.0, top=None, bottom=True):
        """axis-aligned box centred at c; UVs in metres / t (texture tile size)"""
        x0, x1 = c[0] - sz[0] / 2, c[0] + sz[0] / 2; y0, y1 = c[1] - sz[1] / 2, c[1] + sz[1] / 2; z0, z1 = c[2] - sz[2] / 2, c[2] + sz[2] / 2
        def q(a, b, c_, d, w, h, m=mi): s.quad(a, b, c_, d, m, ((0, 0), (w / t, 0), (w / t, h / t), (0, h / t)))
        q((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), sz[0], sz[2])       # front (-Y)
        q((x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1), sz[0], sz[2])       # back
        q((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1), sz[1], sz[2])       # +X
        q((x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1), sz[1], sz[2])       # -X
        q((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), sz[0], sz[1], mi if top is None else top)
        if bottom: q((x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0), sz[0], sz[1])
    def cyl(s, c, r0, r1, h, n, mi, t=1.0, cap_top=True, cap_bot=False, smooth=True):
        """vertical tube from c (base centre): radius r0 at the bottom, r1 at the top"""
        ring = lambda r, z: [(c[0] + r * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
        a = ring(r0, c[2]); b = ring(r1, c[2] + h); per = 2 * math.pi * max(r0, r1)
        for i in range(n):
            j = (i + 1) % n; u0, u1 = i / n * per / t, (i + 1) / n * per / t
            s.quad(a[i], a[j], b[j], b[i], mi, ((u0, 0), (u1, 0), (u1, h / t), (u0, h / t)), smooth)
        if cap_top: s.face(b, mi, [((p[0] - c[0]) / t, (p[1] - c[1]) / t) for p in b])
        if cap_bot: s.face(a[::-1], mi, [((p[0] - c[0]) / t, (p[1] - c[1]) / t) for p in a[::-1]])
    def sweep(s, prof, x0, x1, mi, t=1.0, z0=0.0, z1=None, closed=False, smooth=True, flip=False):
        """extrude a (y, z) polyline along X from x0 to x1 (optionally sliding in Z from z0 to z1)"""
        z1 = z0 if z1 is None else z1; n = len(prof); acc = [0.0]
        for i in range(1, n + (1 if closed else 0)): p, q_ = prof[i % n], prof[i - 1]; acc.append(acc[-1] + math.hypot(p[0] - q_[0], p[1] - q_[1]))
        L = abs(x1 - x0)
        for i in range(n - (0 if closed else 1)):
            p, q_ = prof[i], prof[(i + 1) % n]; v0, v1 = acc[i] / t, acc[i + 1] / t
            A = (x0, p[0], p[1] + z0), (x1, p[0], p[1] + z1), (x1, q_[0], q_[1] + z1), (x0, q_[0], q_[1] + z0)
            uv = ((0, v0), (L / t, v0), (L / t, v1), (0, v1))
            if flip: A = A[::-1]; uv = uv[::-1]
            s.quad(*A, mi, uv, smooth)
    def cap(s, prof, x, mi, t=1.0, flip=False):
        pts = [(x, p[0], p[1]) for p in prof]; uv = [(p[0] / t, p[1] / t) for p in prof]
        if flip: pts = pts[::-1]; uv = uv[::-1]
        s.face(pts, mi, uv)
    def lathe(s, prof, n, mi, urep=1.0, vscale=1.0, smooth=True):
        """revolve an (r, z) closed polyline around Z"""
        m = len(prof); acc = [0.0]
        for i in range(1, m + 1): p, q_ = prof[i % m], prof[i - 1]; acc.append(acc[-1] + math.hypot(p[0] - q_[0], p[1] - q_[1]))
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            for k in range(m):
                p, q_ = prof[k], prof[(k + 1) % m]
                P = lambda pr, a: (pr[0] * math.cos(a), pr[0] * math.sin(a), pr[1])
                s.quad(P(p, a0), P(p, a1), P(q_, a1), P(q_, a0), mi, ((i / n * urep, acc[k] * vscale), ((i + 1) / n * urep, acc[k] * vscale), ((i + 1) / n * urep, acc[k + 1] * vscale), (i / n * urep, acc[k + 1] * vscale)), smooth)
    def build(s, name, weld=0.0004, sharp=40):
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=weld)
        bmesh.ops.triangulate(s.bm, faces=[f for f in s.bm.faces if len(f.verts) > 4])
        me = bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free()
        for n in ORDER: me.materials.append(MATS[n])
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(sharp))
        except Exception: pass
        return ob

def snoise(N, cell, seed):
    rng = np.random.default_rng(seed); g = rng.random((cell + 1, cell + 1)).astype(np.float32); g[-1] = g[0]; g[:, -1] = g[:, 0]
    t = np.arange(N) * cell / N; i = t.astype(int); f = (t - i).astype(np.float32); f = f * f * (3 - 2 * f)
    a = g[i][:, i] * (1 - f)[None, :] + g[i][:, i + 1] * f[None, :]; b = g[i + 1][:, i] * (1 - f)[None, :] + g[i + 1][:, i + 1] * f[None, :]
    return a * (1 - f)[:, None] + b * f[:, None]
def sign_crop(name, box, size=256, mirror=False, grime=0.0):
    a = load_px(SIGNS); x0, y0, x1, y1 = box; c = a[y0:y1, x0:x1]
    if mirror: c = c[:, ::-1]
    h, w = c.shape[:2]; yi = (np.arange(size) * h / size).astype(int); xi = (np.arange(size) * w / size).astype(int); c = c[yi][:, xi].copy()
    c[..., 3] = 1.0
    if grime:
        rng = np.random.default_rng(5); g = rng.random((size // 8, size // 8)).astype(np.float32); g = np.kron(g, np.ones((8, 8), np.float32))
        streak = np.cumsum(rng.random((size, size)).astype(np.float32) - 0.5, axis=0); streak = (streak - streak.min()) / (streak.max() - streak.min())
        c[..., :3] *= (1 - grime * (0.5 * g + 0.5 * streak))[..., None]
    return new_image(name, c)

GALV = lambda: mat('Galv', texset='metal_rail', px=256)
def post(mb, x, h, y=0.0, sz=(0.06, 0.05)):   # galvanised steel sign post
    mb.box((x, y, h / 2), (sz[0], sz[1], h), GALV(), t=1.0, bottom=False)
def sign_plate(mb, face_img_name, cx, cz, w, h, rot=0.0, y=-0.035, back=(0.42, 0.44, 0.45)):
    """flat aluminium plate facing -Y; rot (deg) spins it in its own plane (diamonds)"""
    fm = mat(face_img_name, img=bpy.data.images[face_img_name], rough=0.42, metal=0.0); bm_ = mat('SignBack', color=back, rough=0.5, metal=0.8)
    c, s_ = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    def P(u, v, yy): return (cx + (u * c - v * s_), yy, cz + (u * s_ + v * c))
    a, b_, c_, d = (-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)
    mb.quad(P(*a, y), P(*b_, y), P(*c_, y), P(*d, y), fm)
    mb.quad(P(*b_, y + 0.004), P(*a, y + 0.004), P(*d, y + 0.004), P(*c_, y + 0.004), bm_)

def W_beam(mb, x0, x1, zc, mi, z1=None, y=0.0, t=1.0):
    prof = [(0.000, 0.156), (-0.014, 0.148), (-0.080, 0.112), (-0.083, 0.078), (-0.078, 0.044), (-0.014, 0.010), (-0.014, -0.010), (-0.078, -0.044), (-0.083, -0.078), (-0.080, -0.112), (-0.014, -0.148), (0.000, -0.156)]
    mb.sweep([(y + p[0], p[1]) for p in prof], x0, x1, mi, t=t, z0=zc, z1=z1)

kind = S['kind']; mb = MB(); info = {}
if kind == 'guardrail':
    L = S.get('length', 4.0); g = mat('Galv', texset='metal_rail', px=512, ds=True)
    W_beam(mb, -L / 2, L / 2, 0.61, g, y=-0.19)
    for x in (-L / 4, L / 4):
        mb.box((x, 0.0, 0.37), (0.10, 0.15, 0.74), g, bottom=False); mb.box((x, -0.135, 0.61), (0.09, 0.12, 0.30), g)
        mb.box((x, -0.268, 0.61), (0.05, 0.012, 0.045), mat('Reflector', color=(0.9, 0.9, 0.85), rough=0.25, emit=(1.0, 0.95, 0.8, 0.6)))
    info = {'emissive': 'Reflector', 'note': 'runs along X, traffic side = +Z; posts at x = -1 / +1 so segments chain every 4 m; W-beam sheet is double sided'}
elif kind == 'guardrail_end':
    g = mat('Galv', texset='metal_rail', px=512, ds=True)
    W_beam(mb, -2.0, 2.0, 0.61, g, z1=0.12, y=-0.19)
    mb.box((-1.0, 0.0, 0.37), (0.10, 0.15, 0.74), g, bottom=False); mb.box((-1.0, -0.135, 0.61), (0.09, 0.12, 0.30), g); mb.box((1.0, 0.0, 0.16), (0.10, 0.15, 0.32), g, bottom=False)
    info = {'note': 'terminal: beam slopes to the ground toward +X (mirror with scale.x = -1 for the other end)'}
elif kind == 'reflector_post':
    wm = mat('PostWhite', color=(0.86, 0.86, 0.84), rough=0.55); bk = mat('PostBlack', color=(0.03, 0.03, 0.035), rough=0.6)
    prof = [(-0.05, -0.035), (0.05, -0.035), (0.06, 0.0), (0.0, 0.045), (-0.06, 0.0)]     # (x, y) cross-section, flat face toward traffic
    def col(z0, z1, mi, s0=1.0, s1=1.0):
        for i in range(len(prof)):
            p, q_ = prof[i], prof[(i + 1) % len(prof)]
            mb.quad((p[0] * s0, p[1] * s0, z0), (q_[0] * s0, q_[1] * s0, z0), (q_[0] * s1, q_[1] * s1, z1), (p[0] * s1, p[1] * s1, z1), mi)
    col(0, 0.72, wm); col(0.72, 0.93, bk); col(0.93, 1.05, wm, 1.0, 0.8); mb.face([(p[0] * 0.8, p[1] * 0.8, 1.05) for p in prof], wm)
    rf = mat('Reflector', color=(1.0, 1.0, 0.95), rough=0.2, emit=(1.0, 0.97, 0.9, 0.8))
    mb.quad((-0.02, -0.037, 0.75), (0.02, -0.037, 0.75), (0.02, -0.037, 0.90), (-0.02, -0.037, 0.90), rf)
    info = {'emissive': 'Reflector', 'note': 'reflector faces +Z (toward traffic)'}
elif kind == 'snow_pole':
    o = mat('PoleOrange', color=(0.85, 0.22, 0.03), rough=0.5); bk = mat('PostBlack', color=(0.03, 0.03, 0.035), rough=0.6); rf = mat('Reflector', color=(1.0, 1.0, 0.95), rough=0.2, emit=(1.0, 0.97, 0.9, 0.8))
    z = 0.0
    for i, (h, m) in enumerate([(0.9, o), (0.3, bk), (0.5, o), (0.3, bk), (0.5, o), (0.12, rf), (0.18, o)]):
        mb.cyl((0, 0, z), 0.032, 0.032, h, 8, m, cap_top=(i == 6)); z += h
    info = {'emissive': 'Reflector'}
elif kind in ('chevron', 'chevron_board'):
    left = S.get('left', False); sign_crop('ChevronFace', (274, 1532, 486, 1786), 256, mirror=left, grime=0.18)
    if kind == 'chevron':
        post(mb, 0, 1.95); sign_plate(mb, 'ChevronFace', 0, 1.55, 0.6, 0.75)
    else:
        n = 3; w = 0.6 * n
        for x in (-w / 2 + 0.25, w / 2 - 0.25): post(mb, x, 1.95)
        fm = mat('ChevronFace', img=bpy.data.images['ChevronFace'], rough=0.42); bk = mat('SignBack', color=(0.42, 0.44, 0.45), rough=0.5, metal=0.8)
        mb.quad((-w / 2, -0.035, 1.18), (w / 2, -0.035, 1.18), (w / 2, -0.035, 1.93), (-w / 2, -0.035, 1.93), fm, ((0, 0), (n, 0), (n, 1), (0, 1)))
        mb.quad((w / 2, -0.031, 1.18), (-w / 2, -0.031, 1.18), (-w / 2, -0.031, 1.93), (w / 2, -0.031, 1.93), bk)
    info = {'note': 'face toward +Z; arrow points ' + ('left (-X)' if left else 'right (+X)') + ' as seen by the driver'}
elif kind == 'sign':
    which = S['which']; left = S.get('left', False)
    crops = {'curve': ((1508, 1000, 1752, 1232), 45, 0.75, 0.75), 'winding': ((984, 1454, 1247, 1716), 45, 0.75, 0.75), 'speed': ((1502, 6, 1790, 370), 0, 0.6, 0.75), 'slow': ((1081, 1727, 1285, 1925), -45, 0.75, 0.75)}
    bx, rot, w, h = crops[which]; sign_crop('SignFace', bx, 256, mirror=left, grime=0.15)
    if left: rot = -rot
    top = 2.25; cz = top - (h / 2 if rot == 0 else w * 0.7071)
    post(mb, 0, top + 0.02); sign_plate(mb, 'SignFace', 0, cz, w, h, rot=rot)
    info = {'note': 'face toward +Z'}
elif kind == 'water_barrier':
    col = S.get('color', [0.72, 0.04, 0.03]); pm = mat('Plastic', color=tuple(col), rough=0.42)
    L = 2.0; prof = [(-0.25, 0.0), (-0.25, 0.10), (-0.20, 0.16), (-0.12, 0.42), (-0.10, 0.84), (-0.06, 0.90), (0.06, 0.90), (0.10, 0.84), (0.12, 0.42), (0.20, 0.16), (0.25, 0.10), (0.25, 0.0)]
    # body with recessed vertical ribs: alternate full and slightly thinner slices
    mb.sweep(prof, -1.0, 1.0, pm, smooth=True)
    dk0 = mat('PostBlack', color=(0.03, 0.03, 0.035), rough=0.6)
    for x in (-0.55, 0.55):   # fork-lift slots and moulded rib recesses read as dark insets
        mb.box((x, 0, 0.055), (0.28, 0.52, 0.11), dk0)
    for x in (-0.6, -0.2, 0.2, 0.6):
        for sy in (-1, 1): mb.box((x, sy * 0.108, 0.62), (0.05, 0.02, 0.36), mat('PlasticDark', color=tuple(c * 0.55 for c in col), rough=0.5))
    mb.cap(prof, -1.0, pm); mb.cap(prof, 1.0, pm, flip=True)
    mb.box((0, 0, 0.93), (0.16, 0.16, 0.05), mat('PostBlack', color=(0.03, 0.03, 0.035), rough=0.6))      # filler cap
    mb.box((-1.03, 0, 0.5), (0.06, 0.1, 0.5), pm); mb.box((1.03, 0, 0.5), (0.06, 0.07, 0.5), pm)       # interlock lugs
    info = {'note': 'water-filled plastic barrier, 2 m; runs along X'}
elif kind in ('tyre', 'tyre_stack'):
    # tread / sidewall textures generated here
    N = 256; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
    h = np.ones((N, N), np.float32)
    for gx in (0.36, 0.5, 0.64): h -= np.clip(1 - np.abs(yy - gx) / 0.022, 0, 1) * 0.9                   # circumferential grooves (v across the tread)
    tread = (yy > 0.26) & (yy < 0.74)
    sip = np.clip(1 - np.abs(((xx * 8 + (yy - 0.5) * 1.6) % 1.0) - 0.5) / 0.07, 0, 1) * 0.7
    blocks = np.where((yy < 0.36) | (yy > 0.64), sip, sip * 0.35); h -= blocks * tread
    side = ~tread; ring = np.clip(1 - np.abs(np.where(yy < 0.5, yy - 0.13, yy - 0.87)) / 0.012, 0, 1) * 0.5; h += ring * side * 0.6
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.2
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nimg = new_image('TyreNrm', np.concatenate([n * 0.5 + 0.5, np.ones((N, N, 1), np.float32)], -1), srgb=False)
    rng = np.random.default_rng(2); dust = np.kron(rng.random((N // 16, N // 16)).astype(np.float32), np.ones((16, 16), np.float32))
    v = 0.022 + 0.02 * dust + 0.012 * np.clip(h, 0, 1) + 0.03 * side * (0.5 + 0.5 * dust)
    cimg = new_image('TyreCol', np.stack([v ** (1 / 2.2) * 1.0, v ** (1 / 2.2) * 0.98, v ** (1 / 2.2) * 0.95, np.ones_like(v)], -1))
    rub = mat('Rubber', img=cimg, nrm=nimg, rough=0.86)
    R, r_in, wd = 0.325, 0.205, 0.215
    prof = [(r_in, -wd * 0.36), (r_in + 0.03, -wd * 0.47), (R - 0.045, -wd * 0.5), (R - 0.008, -wd * 0.40), (R, -wd * 0.28), (R, wd * 0.28), (R - 0.008, wd * 0.40), (R - 0.045, wd * 0.5), (r_in + 0.03, wd * 0.47), (r_in, wd * 0.36), (r_in + 0.012, 0.0)]
    acc = [0.0]
    for i in range(1, len(prof) + 1): acc.append(acc[-1] + math.hypot(prof[i % len(prof)][0] - prof[i - 1][0], prof[i % len(prof)][1] - prof[i - 1][1]))
    count = 1 if kind == 'tyre' else S.get('count', 4)
    rng = np.random.default_rng(S.get('seed', 4))
    for k in range(count):
        mb.M = Matrix.Translation((float(rng.normal(0, 0.012)) if k else 0, float(rng.normal(0, 0.012)) if k else 0, wd * 0.5 + k * (wd + 0.004))) @ Matrix.Rotation(float(rng.random() * 6.28), 4, 'Z')
        mb.lathe([(p[0], p[1]) for p in prof], 20, rub, urep=10.0, vscale=1.0 / acc[-1])
    mb.M = Matrix.Identity(4)
    info = {'note': 'stack of %d used tyres' % count}
elif kind == 'light_mast':
    H = S.get('height', 18.0); g = mat('Galv', texset='metal_rail', px=512); lens = mat('Lamp', color=(1.0, 1.0, 1.0), rough=0.15, emit=(1.0, 0.96, 0.88, 12.0)); dk = mat('Housing', color=(0.10, 0.105, 0.11), rough=0.45, metal=0.7)
    mb.box((0, 0, 0.02), (0.7, 0.7, 0.04), g); mb.cyl((0, 0, 0.04), 0.21, 0.09, H - 0.04, 10, g)
    mb.box((0, 0, H - 0.5), (3.4, 0.1, 0.1), g); mb.box((0, 0, H - 1.5), (3.4, 0.1, 0.1), g)
    for x in (-1.6, 1.6): mb.box((x, 0, H - 1.0), (0.08, 0.08, 1.1), g)
    lights = []
    for row, z in enumerate((H - 0.5, H - 1.5)):
        for x in (-1.25, -0.42, 0.42, 1.25):
            mb.M = Matrix.Translation((x, -0.16, z)) @ Matrix.Rotation(math.radians(-32), 4, 'X')
            mb.box((0, 0, 0), (0.62, 0.22, 0.46), dk); mb.quad((-0.28, -0.115, -0.2), (0.28, -0.115, -0.2), (0.28, -0.115, 0.2), (-0.28, -0.115, 0.2), lens)
            lights.append([round(x, 2), round(z, 2), 0.3])
    mb.M = Matrix.Identity(4)
    info = {'origin': 'pole-base', 'emissive': 'Lamp', 'lights': {'positions': lights, 'aim': 'forward (+Z) and 32 deg down', 'kind': 'floodlight'}, 'note': 'floodlight heads face +Z'}
elif kind == 'light_pole_tech':
    dk = mat('DarkSteel', texset='deck', px=256); lens = mat('Lamp', color=(0.9, 0.97, 1.0), rough=0.2, emit=(0.75, 0.92, 1.0, 10.0)); hz = mat('PoleOrange', color=(0.9, 0.45, 0.02), rough=0.5)
    mb.box((0, 0, 0.2), (0.34, 0.34, 0.4), dk, t=1.0); mb.box((0, 0, 0.43), (0.36, 0.36, 0.06), hz)
    mb.box((0, 0, 3.2), (0.14, 0.14, 5.6), dk, t=1.0, bottom=False)
    mb.quad((-0.045, -0.072, 1.4), (0.045, -0.072, 1.4), (0.045, -0.072, 5.6), (-0.045, -0.072, 5.6), lens)
    mb.box((0, -0.45, 6.02), (0.2, 1.1, 0.09), dk, t=1.0); mb.quad((-0.07, -0.95, 5.972), (-0.07, -0.1, 5.972), (0.07, -0.1, 5.972), (0.07, -0.95, 5.972), lens)
    info = {'origin': 'pole-base', 'emissive': 'Lamp', 'lights': {'positions': [[0, 5.95, 0.5]], 'aim': 'down', 'kind': 'led bar'}, 'note': 'LED strip + arm face +Z'}
elif kind in ('hazard_block', 'barrier_metal'):
    N = 256; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
    stripe = (((xx + yy) * 4) % 1.0) < 0.5
    g = snoise(N, 40, 9) * 0.6 + snoise(N, 96, 10) * 0.4; g2 = snoise(N, 7, 11)
    wear = np.clip((g * 0.55 + g2 * 0.45 - 0.30) / 0.06, 0, 1)
    yel = np.array([0.80, 0.56, 0.02], np.float32); blk = np.array([0.03, 0.03, 0.03], np.float32); steel = np.array([0.22, 0.23, 0.25], np.float32)
    c = np.where(stripe[..., None], yel, blk) * (0.85 + 0.15 * g[..., None]); c = c * wear[..., None] + steel * (1 - wear[..., None])
    himg = new_image('Hazard', np.concatenate([c ** (1 / 2.2), np.ones((N, N, 1), np.float32)], -1))
    orm = new_image('HazardORM', np.stack([np.ones((N, N), np.float32), 0.55 - 0.2 * (1 - wear), 1 - wear * 0.95, np.ones((N, N), np.float32)], -1), srgb=False)
    hz = mat('Hazard', img=himg, orm=orm); dk = mat('DarkSteel', texset='deck', px=512)
    if kind == 'hazard_block':
        prof = [(-0.30, 0.0), (-0.30, 0.62), (-0.22, 0.80), (0.22, 0.80), (0.30, 0.62), (0.30, 0.0)]
        mb.sweep(prof, -1.0, 1.0, hz, t=1.0, smooth=False); mb.cap(prof, -1.0, dk, t=1.0); mb.cap(prof, 1.0, dk, t=1.0, flip=True)
        for x in (-0.6, 0.6): mb.box((x, 0, 0.83), (0.16, 0.05, 0.06), dk)
        info = {'note': 'hazard-striped steel block, 2 m; runs along X'}
    else:
        L = 4.0
        for x in (-1.5, 0, 1.5): mb.box((x, 0.03, 0.45), (0.12, 0.14, 0.9), dk, t=1.0, bottom=False); mb.box((x, 0.03, 0.01), (0.3, 0.3, 0.02), dk, t=1.0)
        for z in (0.32, 0.72): mb.box((0, -0.09, z), (L, 0.1, 0.18), dk, t=1.0)
        mb.quad((-L / 2, -0.141, 0.63), (L / 2, -0.141, 0.63), (L / 2, -0.141, 0.81), (-L / 2, -0.141, 0.81), hz, ((0, 0), (L / 0.72, 0), (L / 0.72, 0.25), (0, 0.25)))
        info = {'note': 'steel box-beam crash barrier, 4 m; runs along X, traffic side = +Z (hazard band on the top rail)'}
elif kind == 'sign_frame':
    w, h, clear = S.get('w', 6.0), S.get('h', 3.0), S.get('clear', 3.2)
    dk = mat('DarkSteel', texset='deck', px=512); face = mat('Face', color=(0.05, 0.05, 0.06), rough=0.25, emit=(0.6, 0.85, 1.0, 1.5)); neon = mat('Neon', color=(1.0, 0.2, 0.6), rough=0.3, emit=(1.0, 0.15, 0.55, 8.0))
    for x in (-w / 2 + 0.4, w / 2 - 0.4): mb.box((x, 0.12, clear / 2), (0.22, 0.22, clear), dk, t=1.0, bottom=False); mb.box((x, 0.12, 0.03), (0.6, 0.6, 0.06), dk, t=1.0)
    cz = clear + h / 2; mb.box((0, 0.08, cz), (w, 0.3, h), dk, t=1.0)
    mb.quad((-w / 2 + 0.12, -0.075, clear + 0.12), (w / 2 - 0.12, -0.075, clear + 0.12), (w / 2 - 0.12, -0.075, clear + h - 0.12), (-w / 2 + 0.12, -0.075, clear + h - 0.12), face, ((0, 1), (1, 1), (1, 0), (0, 0)))
    t = 0.05
    for (a, b_) in (((-w / 2, clear), (w / 2, clear)), ((-w / 2, clear + h), (w / 2, clear + h))): mb.box(((a[0] + b_[0]) / 2, -0.1, a[1]), (w + t, t, t), neon)
    for x in (-w / 2, w / 2): mb.box((x, -0.1, cz), (t, t, h), neon)
    info = {'emissive': 'Face,Neon', 'face': {'material': 'Face', 'size': [round(w - 0.24, 2), round(h - 0.24, 2)]}, 'note': "screen = material 'Face' (UV 0..1, emissive): set .map / .emissiveMap; border tubes = material 'Neon' (retint .emissive)"}
elif kind == 'wall_panel':
    cm = mat('Concrete', texset='concrete_wall', px=1024); L, H = 4.0, S.get('h', 3.5)
    prof = [(0.0, 0.0), (0.0, H), (0.28, H), (0.34, 0.5), (1.6, 0.42), (1.6, 0.0)]      # L-shaped precast unit: face at y = 0 (toward the road), heel behind
    mb.sweep(prof, -L / 2, L / 2, cm, t=3.0, smooth=False); mb.cap(prof, -L / 2, cm, t=3.0); mb.cap(prof, L / 2, cm, t=3.0, flip=True)
    info = {'note': 'precast L retaining-wall unit 4 m; exposed face toward +Z, heel extends 1.6 m behind (-Z, bury it in the slope)'}
elif kind == 'cactus':
    N = 256; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
    rib = np.abs(((xx * 4) % 1.0) - 0.5) * 2                      # 0 at the rib crest, 1 in the valley (4 ribs per texture repeat)
    rng = np.random.default_rng(3); g = np.kron(rng.random((N // 4, N // 4)).astype(np.float32), np.ones((4, 4), np.float32)); g2 = np.kron(rng.random((N // 32, N // 32)).astype(np.float32), np.ones((32, 32), np.float32))
    base = np.array([0.105, 0.17, 0.065], np.float32) * (1.0 - 0.45 * rib[..., None]) * (0.8 + 0.25 * g2[..., None] + 0.1 * g[..., None])
    are = (np.abs(((xx * 4) % 1.0) - 0.5) < 0.06) & (np.abs(((yy * 14) % 1.0) - 0.5) < 0.12)      # areoles with pale spines along each crest
    base = np.where(are[..., None], np.array([0.55, 0.5, 0.38], np.float32), base)
    scar = (g2 < 0.12) & (g > 0.5); base = np.where(scar[..., None], np.array([0.2, 0.15, 0.09], np.float32), base)
    cimg = new_image('CactusCol', np.concatenate([base ** (1 / 2.2), np.ones((N, N, 1), np.float32)], -1))
    cm = mat('Cactus', img=cimg, rough=0.62)
    RIBS = 14
    def column(path, r):
        """ribbed tube along a 3D polyline (list of (x,y,z)); star cross-section"""
        rings = []
        for k, p in enumerate(path):
            a = Vector(path[max(k - 1, 0)]); b_ = Vector(path[min(k + 1, len(path) - 1)]); d = (b_ - a).normalized()
            up = Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0)); u = d.cross(up).normalized(); v = d.cross(u).normalized()
            rr = r * (0.55 if k == len(path) - 1 else (0.9 if k == len(path) - 2 else 1.0))
            ring = []
            for i in range(RIBS * 2):
                ang = math.pi * i / RIBS; rad = rr * (1.0 if i % 2 == 0 else 0.84)
                ring.append(Vector(p) + (u * math.cos(ang) + v * math.sin(ang)) * rad)
            rings.append(ring)
        acc = 0.0
        for k in range(len(rings) - 1):
            seg = (Vector(path[k + 1]) - Vector(path[k])).length; v0, v1 = acc / 0.9, (acc + seg) / 0.9; acc += seg
            for i in range(RIBS * 2):
                j = (i + 1) % (RIBS * 2); u0, u1 = i / 8.0, (i + 1) / 8.0
                mb.quad(tuple(rings[k][i]), tuple(rings[k][j]), tuple(rings[k + 1][j]), tuple(rings[k + 1][i]), cm, ((u0, v0), (u1, v0), (u1, v1), (u0, v1)), True)
        mb.face([tuple(q_) for q_ in rings[-1]], cm, [(0.5, 0.5)] * (RIBS * 2), True)
    var = S.get('variant', 0)
    if var == 0:
        column([(0, 0, -0.1), (0, 0, 1.5), (0.02, 0, 3.2), (0, 0.02, 4.6), (0, 0, 5.3), (0, 0, 5.55)], 0.24)
        column([(0.15, 0, 2.0), (0.7, 0, 2.15), (0.95, 0, 2.5), (0.98, 0, 3.4), (0.98, 0, 3.9), (0.98, 0, 4.05)], 0.15)
        column([(-0.15, 0.05, 2.7), (-0.6, 0.1, 2.85), (-0.82, 0.12, 3.2), (-0.84, 0.12, 4.0), (-0.84, 0.12, 4.4), (-0.84, 0.12, 4.52)], 0.14)
    else:
        column([(0, 0, -0.1), (0, 0, 1.2), (0.03, 0, 2.6), (0, 0, 3.3), (0, 0, 3.5)], 0.21)
        column([(0, 0.12, 1.3), (0.0, 0.6, 1.45), (0.0, 0.8, 1.8), (0.0, 0.82, 2.5), (0.0, 0.82, 2.65)], 0.13)
    info = {'note': 'saguaro (generated geometry + generated texture; the library has no cactus)'}
else: raise SystemExit('unknown kind ' + kind)

ob = mb.build(S['name'], sharp=S.get('sharp', 40)); me = ob.data
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); lo = co.min(0); hi = co.max(0)
if S.get('recenter', True) and kind not in ('light_mast', 'light_pole_tech'): me.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -max(lo[2], 0.0) if lo[2] > 0 else 0.0))); lo2 = lo
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
if co[:, 2].min() < 0:   # buried parts (cactus roots, wall heel) are clipped to the ground plane
    bm = bmesh.new(); bm.from_mesh(me)
    for v in bm.verts:
        if v.co.z < 0: v.co.z = 0.0
    bm.to_mesh(me); bm.free(); co[:, 2] = np.maximum(co[:, 2], 0)
size = [float(co[:, i].max() - co[:, i].min()) for i in range(3)]
tris = sum(len(p.vertices) - 2 for p in me.polygons)
alpha = any(m.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].links for m in me.materials)
kw = dict(filepath=S['out'], export_format='GLB', use_selection=True, export_apply=True, export_materials='EXPORT', export_yup=True, export_image_format='WEBP' if alpha else 'JPEG', export_tangents=False)
try: bpy.ops.export_scene.gltf(**kw, export_image_quality=86)
except TypeError: bpy.ops.export_scene.gltf(**kw)
print('RESULT ' + json.dumps({'name': S['name'], 'size': [round(size[0], 3), round(size[2], 3), round(size[1], 3)], 'tris': tris, 'tris0': tris, 'scale': 1.0, 'alpha': alpha,
                              'mats': ORDER, 'bytes': os.path.getsize(S['out']), **info}))
