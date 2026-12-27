"""[tree2] Photo-real trees for the nature maps: a built skeleton (trunk, limbs, twigs) carrying branch cards cut from
photo-real branch pictures (tools/env/src_trees). Same names, sizes and two-material layout as the low-poly trees they replace, so
planting, colliders, wind, impostors and distance hand-over all work unchanged. Run: python3 tools/env/scripts/build_trees.py [name...]"""
import sys, json, struct, io
import numpy as np
from PIL import Image, ImageFilter
SRC = 'tools/env/src_trees/'; OUT = 'public/drift/props/'
up = np.array([0, 1.0, 0])
nz = lambda v: v / max(1e-9, np.linalg.norm(v))

def gb(x, r, k=1.0): return np.asarray(Image.fromarray((np.clip(x / k, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 * k
def lin(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def enc(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)

def leaf_tex(name, size, mean=None, box=None):
    """crop to the plant, bleed the color past the alpha edge, grade to a mean linear albedo -> (webp bytes, aspect, stem uv y)"""
    im = Image.open(SRC + name + '.webp').convert('RGBA'); a = np.asarray(im, np.float32) / 255
    m = a[..., 3] > .5; ys, xs = np.where(m); im = im.crop((max(0, xs.min() - 6), max(0, ys.min() - 6), xs.max() + 6, ys.max() + 6))
    im = im.resize(size, Image.LANCZOS); a = np.asarray(im, np.float32) / 255; al = a[..., 3:]
    c = lin(a[..., :3])
    if mean is not None:
        w = (al[..., 0] > .6); cur = c[w].mean(0); c = c * (np.array(mean) / cur)
    p = Image.fromarray((enc(c) * 255).astype(np.uint8)); acc = np.asarray(p, np.float32) * al; wt = al.copy(); res = np.asarray(p, np.float32) * (al > .5); have = (al > .5)
    for r in (2, 5, 12, 30, 80):
        A = np.stack([gb(acc[..., k], r, 255.0) for k in range(3)], -1); Wt = gb(wt[..., 0], r)[..., None]
        ok = ~have & (Wt > .01); res = np.where(ok, A / np.maximum(Wt, 1e-4), res); have = have | ok
    res = np.where(have, res, acc.sum((0, 1)) / wt.sum())
    out = np.concatenate([res, al * 255], -1).clip(0, 255).astype(np.uint8); b = io.BytesIO(); Image.fromarray(out, 'RGBA').save(b, 'WEBP', quality=84, alpha_quality=90, exact=True, method=6); return b.getvalue()

def bark_tex(name, size=512, gain=1.0):
    im = Image.open(SRC + name + '.webp').convert('RGB').resize((size, size), Image.LANCZOS); a = np.asarray(im, np.float32) / 255
    h = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
    dx = np.roll(h, -1, 1) - np.roll(h, 1, 1); dy = np.roll(h, -1, 0) - np.roll(h, 1, 0); N = np.stack([-dx * 3, dy * 3, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    o = []
    for q, x in ((82, enc(lin(a) * gain)), (80, N * .5 + .5)): b = io.BytesIO(); Image.fromarray((x * 255).clip(0, 255).astype(np.uint8)).save(b, 'WEBP', quality=q, method=6); o.append(b.getvalue())
    return o

class Mesh:
    def __init__(s): s.p, s.n, s.t, s.i = [], [], [], []
    def tube(s, pts, rad, sides=7, vscale=1.0, cap=False):
        b0 = len(s.p); L = 0; u = nz(np.cross(nz(pts[1] - pts[0]), [0.31, .2, .93])); 
        for k, (p, r) in enumerate(zip(pts, rad)):
            d = nz((pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)])); u = nz(u - d * (u @ d)); v = np.cross(d, u)
            if k: L += np.linalg.norm(pts[k] - pts[k - 1])
            for j in range(sides + 1):
                a = j / sides * 2 * np.pi; o = u * np.cos(a) + v * np.sin(a); s.p.append(p + o * r); s.n.append(o); s.t.append((j / sides * max(1, round(rad[0] * 4)), L * vscale))
        for k in range(len(pts) - 1):
            for j in range(sides):
                a = b0 + k * (sides + 1) + j; b = a + sides + 1; s.i += [a, b, a + 1, a + 1, b, b + 1]
    def card(s, base, d, side, L, W, uv, droop=0.0, center=None, seg=2, nup=.5, face=None):
        """a branch card: rooted at base, along d, width along side; uv(f along, g across) -> texture"""
        b0 = len(s.p); p = base.copy(); dd = nz(d); fn = nz(np.cross(side, dd)); fn = fn if fn[1] >= 0 else -fn
        if face is not None and fn @ face < 0: fn = -fn
        for k in range(seg + 1):
            f = k / seg
            for g in (-.5, .5):
                q = p + side * g * W; s.p.append(q); out = nz(q - center) if center is not None else fn; s.n.append(nz(out * .7 + fn * .3 + up * nup)); s.t.append(uv(f, g + .5))
            dd = nz(dd - up * droop / seg); p = p + dd * L / seg
        for k in range(seg): a = b0 + k * 2; s.i += [a, a + 1, a + 2, a + 1, a + 3, a + 2]
    def arr(s): return np.array(s.p, np.float32), np.array(s.n, np.float32), np.array(s.t, np.float32), np.array(s.i, np.uint16 if len(s.p) < 65536 else np.uint32)

def write(name, leaf, bark, ltex, btex, lname, bname):
    bin_ = b''; views = []; acc = []; prims = []; J = dict(asset=dict(version='2.0', generator='build_trees'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name=name)], extensionsUsed=['EXT_texture_webp'])
    def view(b, tgt=None):
        nonlocal bin_
        bin_ += b'\0' * (-len(bin_) % 4); v = dict(buffer=0, byteOffset=len(bin_), byteLength=len(b)); 
        if tgt: v['target'] = tgt
        views.append(v); bin_ += b; return len(views) - 1
    mats = [(leaf, 0)] + ([(bark, 1)] if bark else [])
    for M, mi in mats:
        p, n, t, i = M.arr(); A = {}
        for k, x, ty in (('POSITION', p, 'VEC3'), ('NORMAL', n, 'VEC3'), ('TEXCOORD_0', t, 'VEC2')):
            d = dict(bufferView=view(x.tobytes(), 34962), componentType=5126, count=len(x), type=ty)
            if k == 'POSITION': d['min'] = x.min(0).tolist(); d['max'] = x.max(0).tolist()
            acc.append(d); A[k] = len(acc) - 1
        acc.append(dict(bufferView=view(i.tobytes(), 34963), componentType=5123 if i.dtype == np.uint16 else 5125, count=len(i), type='SCALAR')); prims.append(dict(attributes=A, indices=len(acc) - 1, material=mi))
    imgs = [ltex] + (btex if bark else []); J['images'] = [dict(bufferView=view(b), mimeType='image/webp') for b in imgs]
    J['samplers'] = [dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071), dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)]
    J['textures'] = [dict(sampler=0 if k == 0 else 1, extensions=dict(EXT_texture_webp=dict(source=k))) for k in range(len(imgs))]
    J['materials'] = [dict(name=lname, alphaMode='BLEND', doubleSided=True, pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicFactor=0, roughnessFactor=.78))]
    if bark: J['materials'].append(dict(name=bname, pbrMetallicRoughness=dict(baseColorTexture=dict(index=1), metallicFactor=0, roughnessFactor=.95), normalTexture=dict(index=2)))
    J['meshes'] = [dict(name=name, primitives=prims)]; J['accessors'] = acc; J['bufferViews'] = views; bin_ += b'\0' * (-len(bin_) % 4); J['buffers'] = [dict(byteLength=len(bin_))]
    j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(OUT + name + '.glb', 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(bin_)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bin_), 0x4E4942) + bin_)
    P = np.concatenate([np.array(m.p) for m, _ in mats]); print(name, 'tris', sum(len(m.i) // 3 for m, _ in mats), 'size', (P.max(0) - P.min(0)).round(2).tolist(), 'kb', (28 + len(j) + len(bin_)) // 1024)

# ---- conifers. The leaf atlas: left column the frond seen from above (stem at the left), below it the hanging spray seen from the side
def conifer_atlas(size, mean):
    w, h = size; a = Image.open(io.BytesIO(leaf_tex('spruce', (w, h // 2), mean))); b = Image.open(io.BytesIO(leaf_tex('fir', (w, h // 2), mean)))
    s = Image.new('RGBA', size); s.paste(a, (0, 0)); s.paste(b, (0, h // 2)); o = io.BytesIO(); s.save(o, 'WEBP', quality=84, alpha_quality=90, exact=True, method=6); return o.getvalue()
FROND = lambda f, g: (.004 + f * .99, .004 + g * .49)            # glTF v runs down the picture
SPRAY = lambda f, g: (.004 + f * .99, .504 + (1 - g) * .49)
def conifer(name, H, R, bare, whorl, per, seed, lod=False, taper=.86, droop=(.55, -.25), r0=None):
    rg = np.random.default_rng(seed); L = Mesh(); B = None if lod else Mesh(); r0 = r0 or H * .0135; bend = rg.uniform(-.012, .012, 2) * H
    axis = lambda y: np.array([bend[0] * (y / H) ** 2, y, bend[1] * (y / H) ** 2])
    if B:
        ys = np.array([0, .25, .8, 2, 4.5, 8, 12, 16, H * .97]); ys = ys[ys <= H * .97]; ys = np.append(ys, H * .97) if ys[-1] < H * .96 else ys
        B.tube([axis(y) - up * .15 * (y == 0) for y in ys], [r0 * (1.55 if y == 0 else 1.18 if y < .3 else 1) * (1 - y / H) ** .85 + .012 for y in ys], 8, .55)
    y = bare; a0 = 0
    while y < H * .985:
        f = (y - bare) / (H - bare); prof = (1 - f) ** taper * (.72 + .28 * min(1, f / .12)); k = max(3, round(per * (.55 + .45 * (1 - f)))); a0 += 2.4
        for j in range(k):
            a = a0 + j / k * 2 * np.pi + rg.uniform(-.3, .3); l = max(.7, R * prof * rg.uniform(.78, 1.16)); yy = y + rg.uniform(-.4, .4) * whorl
            if rg.random() < .06 and not lod: continue
            rise = droop[0] * -1 * (1 - f) + -droop[1] * f * 1.0; rise = -(.32 * (1 - f)) + .85 * f ** 1.6 + rg.uniform(-.1, .1)
            d = nz(np.array([np.cos(a), rise, np.sin(a)])); side = nz(np.cross(d, up)); roll = rg.uniform(-.35, .35); side = nz(side + up * roll); base = axis(min(yy, H * .97)); c = axis(max(0, yy - l * .7))
            L.card(base, d, side, l, l * (.98 if lod else .86), FROND, .22 * (1 - f) - .1, c, 2 if not lod and l > 1.9 else 1, .45)
            if (rg.random() < .6 or lod) and f < .95:   # the sprays that hang under the limb give the crown its depth from the side
                L.card(base + d * l * .06 - up * l * .19, d, nz(up + side * rg.uniform(-.45, .45)), l * .98, l * (.95 if lod else .62), SPRAY, .18 * (1 - f), c, 1, .3)
        y += whorl * (.62 + .5 * (1 - f)) * rg.uniform(.85, 1.15)
    for q in range(2): a = q * 1.57 + .4; L.card(axis(H * .945) , up + np.array([.02, 0, .01]), np.array([np.cos(a), 0, np.sin(a)]), H * .055, H * .026, FROND, 0, axis(H * .8), 1, .4)
    m = np.array(L.p); m[:, 1] = np.minimum(m[:, 1], H); L.p = list(m); return L, B

# ---- broadleaves: trunk, limbs to the lobes of the crown, twigs, and a shell of leaf sprays pointing out of each lobe
WHOLE = lambda f, g: (.004 + g * .992, .996 - f * .992)
def broadleaf(H, R, bare, lobes, cards, size, seed, flat=.8, r0=.3, lean=0.0):
    rg = np.random.default_rng(seed); L = Mesh(); B = Mesh(); C = np.array([0, bare + (H - bare) * .52, 0]); half = np.array([R, (H - bare) * .5, R]); top = np.array([rg.uniform(-.4, .4), bare + (H - bare) * .55, rg.uniform(-.4, .4)])
    tp = [np.array([0, -.15, 0]), np.array([0, .35, 0]), np.array([.05, bare * .55, .03]), np.array([.02 + lean, bare, -.04]), (np.array([lean, bare, 0]) + top) / 2 + rg.uniform(-.15, .15, 3), top]
    B.tube(tp, [r0 * 1.6, r0 * 1.1, r0 * .95, r0 * .88, r0 * .55, r0 * .22], 9, .5)
    cen = []; g = 2.39996
    for i in range(lobes):
        v = 1 - 1.75 * (i + .5) / lobes; a = i * g + rg.uniform(-.25, .25); rr = np.sqrt(max(0, 1 - v * v)); k = rg.uniform(.6, .74); cen.append((C + half * np.array([rr * np.cos(a), v * flat, rr * np.sin(a)]) * k, rg.uniform(.34, .46) * R))
    cen.append((C + np.array([0, half[1] * .25, 0]), .42 * R)); per = cards // len(cen)
    for ci, (c, r) in enumerate(cen):
        s0 = tp[3] * (.75 - .25 * rg.random()) + tp[4] * .35 if c[1] < C[1] else tp[4] * .6 + tp[5] * .4; s0 = tp[3] + (tp[5] - tp[3]) * np.clip((c[1] - bare) / (H - bare) * .7, 0, .9)
        mid = (s0 + c) / 2 + np.array([0, -.08 * np.linalg.norm(c - s0), 0]) + rg.uniform(-.12, .12, 3) * r; rb = r0 * rg.uniform(.3, .42); B.tube([s0, mid, c, c + nz(c - mid) * r * .5], [rb, rb * .7, rb * .4, .015], 5, .7)
        for i in range(per):
            v = 1 - 2 * (i + .5) / per; a = i * g + ci; rr = np.sqrt(max(0, 1 - v * v)); o = nz(np.array([rr * np.cos(a), v, rr * np.sin(a)]) + rg.uniform(-.25, .25, 3)); w = nz((c - C) / half)
            if o @ w < -.45: continue                                 # nothing on the side that faces the middle of the crown
            sz = size * rg.uniform(.8, 1.2); base = c + o * (r * rg.uniform(.45, .8) - sz * .12); d = nz(o + up * .25 + rg.uniform(-.35, .35, 3)); sd = nz(np.cross(d, rg.normal(size=3)))
            if i % 4 == 0: B.tube([c + (base - c) * .1, base + d * sz * .2], [.022, .008], 3, 1)
            L.card(base, d, sd, sz, sz, WHOLE, 0, C - up * half[1] * .25, 1, .35, face=o)
    P = np.array(L.p); k = H / P[:, 1].max(); 
    for M in (L, B): q = np.array(M.p); q[:, 1] = np.where(q[:, 1] > bare, bare + (q[:, 1] - bare) * (H - bare) / (P[:, 1].max() - bare), q[:, 1]); M.p = list(q)
    return L, B

GREEN = (.040, .064, .024)
CONIF = {'pine_a': (22, 3.6, 2.2, .66, 8, 3), 'pine_b': (17, 4.1, 2.2, .58, 9, 8), 'pine_c': (11, 2.6, 1.25, .42, 8, 21)}
BROAD = {  # H, R, bare, lobes, cards, size, seed, texture, mean linear albedo
 'oak_big': (12, 6.0, 2.3, 10, 500, 1.75, 5, 'oak', (.062, .092, .028)), 'oak_big_autumn': (12.5, 5.6, 2.5, 10, 500, 1.7, 11, 'gold', (.22, .115, .028)), 'oak_big_gold': (13, 5.8, 2.6, 10, 500, 1.7, 17, 'gold', (.27, .175, .034)),
 'oak_big_red': (9.5, 5.0, 1.9, 9, 500, 1.5, 23, 'red', (.19, .034, .018)), 'oak': (10, 4.2, 2.1, 9, 480, 1.45, 29, 'oak', (.070, .098, .030)), 'oak_autumn': (11.5, 4.7, 2.3, 9, 500, 1.5, 31, 'red', (.23, .060, .020))}
if __name__ == '__main__':
    want = sys.argv[1:]; on = lambda n: not want or n in want
    bs = bark_tex('bark_spruce', 512, .62); bo = bark_tex('bark_oak', 512, .8); ca = conifer_atlas((1024, 1024), GREEN); cl = conifer_atlas((512, 512), GREEN)
    for n, (H, R, bare, wh, per, seed) in CONIF.items():
        if on(n): write(n, *conifer(n, H, R, bare, wh, per, seed), ca, bs, 'Tree Branches 01', 'Tree Trunk 01')
        if on(n + '_lod'): write(n + '_lod', *conifer(n, H, R, bare, wh * 2.0, 4, seed, True), cl, None, 'Background Tree Atlas', '')
    tx = {}
    for n, (H, R, bare, lo, ca_, sz, seed, t, mean) in BROAD.items():
        if on(n): write(n, *broadleaf(H, R, bare, lo, ca_, sz, seed), leaf_tex(t, (1024, 1024), mean), bo, 'Leaf1', 'Bark1')
