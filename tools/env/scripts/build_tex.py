import sys, os, json, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from texlib import *
OUT = sys.argv[1]; only = sys.argv[2:] 
os.makedirs(OUT, exist_ok=True)
MP = OUT + '/_meta.json'
META = json.load(open(MP)) if os.path.exists(MP) else {}
def want(n): return not only or n in only
def pbr(name, size=None):
    return load(PBR + name + '_col.jpg', size), load(PBR + name + '_nrm.jpg', size), load(PBR + name + '_arm.jpg', size)
def fix(col, nrm, armv, name, thresh=1.6, r=0.12):
    sx, sy = seam_score(col)
    if max(sx, sy) > thresh:
        axes = tuple(ax for ax, s in ((1, sx), (0, sy)) if s > thresh)
        print(f'   {name}: seam x{sx:.2f} y{sy:.2f} -> offset+blend on axes {axes}')
        col = make_tileable(col, r, axes); nrm = renorm(make_tileable(nrm, r, axes)); armv = make_tileable(armv, r, axes)
    return col, nrm, armv
def emit(name, col, nrm, armv, size, tile, src, note=''):
    write_set(OUT, name, col, nrm, armv, size); META[name] = {'tile': tile, 'size': size, 'source': src, 'note': note}

# ---------- asphalt family
A = None
def asphalt_base():
    global A
    if A is None:
        col = load(ROADS + 'asphalt_col.jpg'); nrm = load(ROADS + 'asphalt_nrm.jpg', 2048); armv = load(ROADS + 'asphalt_arm.jpg', 2048)
        col, nrm, armv = fix(col, nrm, armv, 'asphalt')
        col = delight(col, 0.85, 0.12)
        col = set_lum(col, 0.078, sat=0.55, contrast=1.15, tint=(0.97, 1.0, 1.05))
        r = armv[..., 1]; r = np.clip((r - r.mean()) * 1.1 + 0.80, 0.55, 0.97)
        A = (col, nrm, arm(1.0, r, 0.0))
    return A
if want('asphalt'):
    c, n, a = asphalt_base(); emit('asphalt', c, n, a, 2048, 4.0, 'Southline roads/asphalt <- Models/Roads/Road 6 (Asphalt Color/Normal/Roughness)', 'clean dark race tarmac')
AW = None
def asphalt_worn():
    global AW
    if AW is None:
        col, nrm, armv = pbr('asphalt_02')
        col, nrm, armv = fix(col, nrm, armv, 'asphalt_worn')
        up = lambda x: resize(x, 2048)
        col = up(col); nrm = up(nrm); armv = up(armv)
        bc, bn, ba = asphalt_base()
        # inject the 2048 base's fine aggregate so the upsampled scan keeps real texel detail
        hp = s2l(bc); hp = hp - blur(hp, 3.0)
        lin = s2l(delight(col, 0.6, 0.2)); lin = np.clip(lin + hp * 1.6, 0, None)
        col = set_lum(l2s(lin), 0.165, sat=0.6)
        nrm = blend_normals(nrm, bn, 0.6)
        r = np.clip(armv[..., 1] * 0.95 + 0.03, 0.5, 1.0)
        AW = (col, nrm, arm(np.clip(armv[..., 0] * 0.5 + 0.5, 0, 1), r, 0.0))
    return AW
if want('asphalt_worn'):
    c, n, a = asphalt_worn(); emit('asphalt_worn', c, n, a, 2048, 4.0, 'Poly Haven asphalt_02 (CC0) + Road 6 asphalt fine detail', 'grey, cracked')
def tile2(x): return np.tile(resize(x, 1024), (2, 2, 1) if x.ndim == 3 else (2, 2))
if want('asphalt_patch'):
    wc, wn, wa = asphalt_worn(); fc, fn, fa = asphalt_base()
    N = 2048; col = tile2(wc); nrm = tile2(wn); armv = tile2(wa)
    # fresh patch material: the clean asphalt rotated 90 deg (different lay direction), a touch darker
    pc = np.rot90(tile2(fc)).copy(); pn = np.rot90(tile2(fn)).copy(); pa = np.rot90(tile2(fa)).copy()
    # rotating a tangent-space normal map by 90deg ccw: (x,y) -> (-y,x)
    v = pn * 2 - 1; pn = np.stack([-v[..., 1], v[..., 0], v[..., 2]], -1) * 0.5 + 0.5
    rng = np.random.default_rng(7); mask = np.zeros((N, N), np.float32); seal = np.zeros((N, N), np.float32)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    wob = (noise(N, ((24, 1.0), (64, 0.5)), 3) - 0.5) * 10
    rects = [(300, 260, 760, 430), (1280, 1050, 380, 620)]
    for (x0, y0, w, h) in rects:
        d = np.maximum(np.abs(xx - (x0 + w / 2)) - w / 2, np.abs(yy - (y0 + h / 2)) - h / 2) + wob
        mask = np.maximum(mask, np.clip(-d / 2.0, 0, 1)); seal = np.maximum(seal, np.clip(1 - np.abs(d + 1) / 7.0, 0, 1))
    # tar snakes (sealed cracks): wrapped random walks
    for k in range(3):
        x, y = rng.random(2) * N; ang = rng.random() * 6.28; pts = []
        for i in range(int(180 + rng.random() * 260)):
            ang += (rng.random() - 0.5) * 0.16 + (0.9 if rng.random() < 0.03 else 0) * (rng.random() - 0.5); x += np.cos(ang) * 4; y += np.sin(ang) * 4; pts.append((x % N, y % N))
        p = np.array(pts); lay = np.zeros((N, N), np.float32); lay[p[:, 1].astype(int), p[:, 0].astype(int)] = 1
        lay = ndi.gaussian_filter(lay, 2.4, mode='wrap'); lay = np.clip(lay / max(lay.max(), 1e-6) * 2.2, 0, 1); seal = np.maximum(seal, lay * 0.95)
    seal = np.clip(seal * (0.75 + 0.5 * noise(N, ((64, 1), (128, 0.6)), 9)), 0, 1)
    m3 = mask[..., None]; col = col * (1 - m3) + l2s(s2l(pc) * 1.55) * m3; nrm = nrm * (1 - m3) + pn * m3; armv = armv * (1 - m3) + pa * m3
    s3 = seal[..., None]; tar = np.array([0.045, 0.045, 0.05], np.float32)
    col = col * (1 - s3) + l2s(tar) * s3
    flat = np.array([0.5, 0.5, 1.0], np.float32); nrm = nrm * (1 - s3 * 0.8) + flat * s3 * 0.8
    armv[..., 1] = armv[..., 1] * (1 - seal) + 0.32 * seal
    emit('asphalt_patch', col, nrm, armv, 2048, 8.0, 'composite: asphalt_worn + fresh asphalt patches + tar-sealed cracks (generated)', 'patched/repaired road; 8 m tile')
if want('asphalt_wet'):
    fc, fn, fa = asphalt_base(); N = 2048
    col = tile2(fc); nrm = tile2(fn); armv = tile2(fa)
    p = noise(N, ((3, 1.0), (6, 0.6), (12, 0.35), (32, 0.15)), 21)
    # micro height from the normal's roughness map: puddles fill the low spots first
    pud = np.clip((p - 0.615) / 0.06, 0, 1); pud = pud * pud * (3 - 2 * pud)
    damp = np.clip((p - 0.30) / 0.25, 0, 1)
    lin = s2l(col); lin = lin * (0.56 - 0.06 * damp)[..., None]; lin = lin * (1 - 0.25 * pud)[..., None]
    col = l2s(lin)
    r = armv[..., 1]; r = r * (0.50 - 0.10 * damp); r = r * (1 - pud) + 0.035 * pud
    flat = np.array([0.5, 0.5, 1.0], np.float32); nrm = nrm * (1 - pud[..., None] * 0.97) + flat * pud[..., None] * 0.97
    nrm = normal_strength(nrm, 0.85)
    emit('asphalt_wet', col, nrm, arm(1.0, r, 0.0), 2048, 8.0, 'asphalt (Road 6) darkened + generated damp/puddle roughness mask', 'rain-soaked night tarmac; puddles are mirror-smooth (rough 0.03)')

# ---------- concrete
def road5(base, size):
    d = MOD + 'Roads/Road 5 - Overpass With Underpass/textures/'
    col = load(d + base + ' Color.jpeg', size); nrm = to_gl(load(d + base + ' Normal.jpeg', size), base); rg = load(d + base + ' Roughness.jpeg', size, 'L')
    return col, nrm, arm(1.0, rg, 0.0)
if want('concrete'):
    col, nrm, armv = road5('Slab', 2048); col, nrm, armv = fix(col, nrm, armv, 'concrete'); col = set_lum(delight(col, 0.35, 0.25), 0.30, sat=0.7)
    emit('concrete', col, nrm, armv, 2048, 3.0, 'Models/Roads/Road 5 - Overpass With Underpass (Slab)', 'cast slab concrete with panel joints: aprons, lot paving, barriers')
if want('concrete_wall'):
    col, nrm, armv = road5('Skirting', 1024); col, nrm, armv = fix(col, nrm, armv, 'concrete_wall'); col = set_lum(delight(col, 0.3, 0.25), 0.24, sat=0.7)
    emit('concrete_wall', col, nrm, armv, 1024, 3.0, 'Models/Roads/Road 5 - Overpass With Underpass (Skirting)', 'board-formed wall concrete (form lines run along U): tunnels, retaining / avalanche walls')

# ---------- kerb + paint (generated on top of library concrete / asphalt)
if want('curb'):
    N = 1024; cc = load(ROADS + 'concrete_col.jpg', N); cn = load(ROADS + 'concrete_nrm.jpg', N); ca = load(ROADS + 'concrete_arm.jpg', N)
    cc = set_lum(delight(cc, 0.5, 0.2), 0.30, sat=0.7)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
    red = (xx < 0.5).astype(np.float32)[..., None]
    paint = l2s(np.array([0.50, 0.025, 0.02], np.float32)) * red + l2s(np.array([0.72, 0.72, 0.70], np.float32)) * (1 - red)
    conc_l = lum(s2l(cc)); detail = (conc_l / conc_l.mean())[..., None]
    paint = paint * np.clip(0.75 + 0.25 * detail, 0, 1.3)
    wear = noise(N, ((6, 1.0), (16, 0.7), (48, 0.5), (128, 0.4)), 5)
    cov = np.clip((wear - 0.30) / 0.10, 0, 1)                       # paint coverage (chipped where the noise is low)
    # tyre rubber: dark streaks along U, heaviest toward the track side (v ~ 0.25..0.6)
    st = noise(N, ((2, 1.0), (4, 0.5)), 11); streak = ndi.gaussian_filter(np.random.default_rng(3).random((N, N)).astype(np.float32), (1.2, 60), mode='wrap')
    streak = (streak - streak.min()) / (streak.max() - streak.min()); band = np.exp(-((yy - 0.42) / 0.22) ** 2)
    rub = np.clip((streak - 0.52) / 0.12, 0, 1) * band * (0.5 + 0.5 * st)
    col = cc * (1 - cov[..., None]) + paint * cov[..., None]
    col = col * (1 - 0.72 * rub[..., None])
    # joint groove between blocks
    g = np.minimum(np.abs(xx - 0.5), np.minimum(xx, 1 - xx)); groove = np.clip(1 - g / 0.004, 0, 1)
    col = col * (1 - 0.5 * groove[..., None])
    h = -groove * 0.5 + cov * 0.06
    nrm = blend_normals(normal_strength(cn, 0.3), height_to_normal(h, 6.0), 1.0)
    r = ca[..., 1] * (1 - cov) + (0.55 + 0.1 * wear) * cov; r = r * (1 - rub) + 0.45 * rub
    emit('curb', col, nrm, arm(np.clip(1 - groove * 0.5, 0, 1), r, 0.0), 1024, 2.0, 'generated: red/white kerb paint + tyre rubber over Concrete 3', 'U along the track: 1 repeat = 2 m (1 m red + 1 m white); V across the kerb (0..1 = full width, rubber heaviest mid-kerb)')
if want('paint_line'):
    N = 1024; ac, an, aa = asphalt_base(); ac = resize(ac, N); an = renorm(resize(an, N)); r0 = resize(aa, N)[..., 1]
    wear = noise(N, ((5, 1.0), (12, 0.7), (40, 0.5), (160, 0.5)), 31)
    # aggregate tips wear through first: use the asphalt's own luminance detail as a height proxy
    L = lum(s2l(ac)); hp = L - blur(L, 4); hp = hp / (np.abs(hp).max() + 1e-6)
    cov = np.clip((wear * 0.55 + noise(N, ((90, 1.0), (220, 0.8)), 32) * 0.45 + hp * 1.1 - 0.24) / 0.10, 0, 1)
    # hairline cracks in the paint film
    cr = np.abs(noise(N, ((14, 1.0), (30, 0.6)), 77) - 0.5); crack = np.clip(1 - cr / 0.012, 0, 1) * 0.8; cov = np.clip(cov - crack, 0, 1)
    paint_lin = np.array([0.62, 0.62, 0.60], np.float32) * (0.86 + 0.28 * noise(N, ((8, 1), (64, 0.5)), 13))[..., None]
    col = l2s(s2l(ac) * (1 - cov[..., None]) + paint_lin * cov[..., None])
    nrm = blend_normals(normal_strength(an, 0.45), height_to_normal(cov * 0.05, 5.0), 1.0)
    r = r0 * (1 - cov) + 0.50 * cov
    emit('paint_line', col, nrm, arm(1.0, r, 0.0), 1024, 2.0, 'generated: worn thermoplastic line paint over asphalt (Road 6)', 'white; tint with material.color for yellow. paint_line_mask.jpg = paint coverage (use as alphaMap to lay it over any road)')
    save(resize(cov, N), f'{OUT}/paint_line_mask.jpg', 85, 2); META['paint_line']['mask'] = True

# ---------- ground
def simple(name, src, tile, target, size=1024, sat=1.0, delit=0.6, note='', srcname='', tint=None, rough_bias=0.0, contrast=1.0):
    if not want(name): return
    col, nrm, armv = src() if callable(src) else pbr(src, size)
    col, nrm, armv = fix(col, nrm, armv, name)
    if delit: col = delight(col, delit, 0.2)
    col = set_lum(col, target, sat=sat, tint=tint, contrast=contrast)
    if rough_bias: armv = armv.copy(); armv[..., 1] = np.clip(armv[..., 1] + rough_bias, 0, 1)
    emit(name, col, nrm, armv, size, tile, srcname or f'Poly Haven {src} (CC0)', note)
def road11(c, n, r):
    d = MOD + 'Roads/Road 11 - Dirt Road Forest Island Scene/textures/'
    def f():
        col = load(d + c, 1024); nrm = to_gl(load(d + n, 1024), c); rg = load(d + r, 1024, 'L'); return col, nrm, arm(1.0, rg, 0.0)
    return f
simple('grass', road11('Grass Close Color.png', 'Grass Close Normal.jpeg', 'Grass Close Roughness.png'), 3.0, 0.105, sat=0.9, delit=0.75, srcname='Models/Roads/Road 11 - Dirt Road Forest Island Scene (Grass Close)', note='lush mown/meadow green')
def grass_dry():
    col = load(GROUND + 'grass_col.jpg', 1024); nrm = normal_strength(load(GROUND + 'grass_nrm.jpg', 1024), 0.3); a = load(GROUND + 'grass_arm.jpg', 1024); return col, nrm, a
simple('grass_dry', grass_dry, 3.0, 0.17, sat=0.75, delit=0.7, tint=(1.12, 1.0, 0.72), srcname='Southline ground/grass <- Models/Textures/Grass Cards 3 (Top Seamless)', note='straw / autumn verge grass')
simple('dirt', 'forest_ground_04', 3.0, 0.115, sat=0.9, note='brown stony soil')
simple('gravel', 'gravel_floor', 2.0, 0.26, sat=0.75, note='fine run-off gravel')
simple('sand', 'coast_sand_01', 3.0, 0.33, sat=0.9, note='natural beach / desert sand')
simple('forest_floor', 'forest_leaves_02', 3.0, 0.075, sat=1.0, note='leaf + twig litter')
simple('rock', road11('Tall Cliff Color.jpeg', 'Tall Cliff Normal.png', 'Tall Cliff Roughness.jpeg'), 6.0, 0.17, sat=0.16, delit=0.5, tint=(1.0, 1.0, 1.0), contrast=0.8, srcname='Models/Roads/Road 11 - Dirt Road Forest Island Scene (Tall Cliff)', note='grey fractured cliff, strata run horizontally in U')
simple('rock_red', road11('Rock Sloped Color.png', 'Sloped Rock Normal.png', 'Sloped Rock Roughness.png'), 6.0, 0.20, sat=1.2, delit=0.5, tint=(1.95, 0.78, 0.46), srcname='Models/Roads/Road 11 - Dirt Road Forest Island Scene (Rock Sloped), recoloured', note='red sandstone')

# ---------- snow (generated; fine grain borrowed from the beach-sand normal)
if want('snow'):
    N = 1024; _, sn, _ = pbr('coast_sand_01')
    h = noise(N, ((3, 1.0), (7, 0.55), (18, 0.3), (48, 0.14)), 41); grain = noise(N, ((256, 1.0), (512, 0.8)), 42)
    nrm = blend_normals(height_to_normal(h, 22.0), normal_strength(sn, 0.35), 1.0); nrm = blend_normals(nrm, height_to_normal(grain, 1.2), 1.0)
    # hollows read slightly blue (sky-lit), crests neutral white
    hh = (h - h.min()) / (h.max() - h.min()); shade = 0.80 + 0.10 * hh + (grain - 0.5) * 0.03
    lin = np.stack([shade * (0.955 + 0.03 * hh), shade * (0.975 + 0.015 * hh), shade * 1.0], -1)
    ao = np.clip(0.82 + 0.18 * hh, 0, 1); r = np.clip(0.62 + 0.25 * (1 - hh) + (grain - 0.5) * 0.25, 0.3, 1)
    emit('snow', l2s(lin), nrm, arm(ao, r, 0.0), 1024, 4.0, 'generated (packed snow height field) + Poly Haven coast_sand_01 grain', 'albedo ~0.8 linear: keep exposure in mind')

# ---------- metals
if want('metal_rail'):
    N = 1024; cc = load(PBR + 'corrugated_iron_col.jpg', N); L = lum(s2l(cc)); hp = (L - blur(L, 24)) / L.mean()
    hp = make_tileable(hp, 0.12)
    sp = noise(N, ((48, 1.0), (96, 0.8), (200, 0.5)), 51)                     # zinc spangle
    st = ndi.gaussian_filter(np.random.default_rng(5).random((N, N)).astype(np.float32), (40, 1.0), mode='wrap'); st = (st - st.min()) / (st.max() - st.min())   # vertical rain streaks
    v = 0.58 * (1 + 0.35 * hp) * (0.92 + 0.16 * sp) * (0.9 + 0.2 * st)
    lin = np.stack([v * 0.97, v * 0.99, v * 1.02], -1)
    r = np.clip(0.34 + 0.22 * sp + 0.18 * (1 - st) + np.abs(hp) * 0.3, 0.2, 0.8)
    nrm = height_to_normal(sp * 0.5 + hp * 0.4, 1.6)
    emit('metal_rail', l2s(lin), nrm, arm(1.0, r, 1.0), 1024, 1.0, 'generated galvanised steel (spangle + streaks), grime detail from Poly Haven corrugated_iron', 'metalness 1: needs scene.environment')
if want('rust'):
    d = MOD + 'Roads/Road 4 - Road Bridge Over Dirt/textures/'
    col = load(d + 'Metal01 Color.jpeg', 1024); nrm = to_gl(load(d + 'Metal 1 Normal.jpeg', 1024), 'rust'); rg = load(d + 'Metal 1 Roughness.jpeg', 1024, 'L')
    armv = arm(1.0, np.clip(rg, 0.45, 1), 0.1); col, nrm, armv = fix(col, nrm, armv, 'rust'); col = set_lum(delight(col, 0.4, 0.2), 0.105, sat=0.95)
    emit('rust', col, nrm, armv, 1024, 2.0, 'Models/Roads/Road 4 - Road Bridge Over Dirt (Metal01)', 'heavy flaking rust')
if want('container'):
    col, nrm, armv = pbr('container_side'); col, nrm, armv = fix(col, nrm, armv, 'container')
    L = lum(s2l(col)); g = L / L.mean(); lin = np.stack([g, g, g], -1) * 0.60
    armv = armv.copy(); armv[..., 2] = 0.0; armv[..., 1] = np.clip(armv[..., 1], 0.35, 0.9)
    emit('container', l2s(lin), nrm, armv, 1024, 1.8, 'Poly Haven container_side (CC0), paint desaturated', 'neutral light-grey paint so material.color tints it any livery; corrugations run vertically (V up)')
if want('deck'):
    col, nrm, armv = pbr('metal_plate'); col, nrm, armv = fix(col, nrm, armv, 'deck')
    N = 2048; col = np.tile(col, (2, 2, 1)); nrm = np.tile(nrm, (2, 2, 1)); armv = np.tile(armv, (2, 2, 1))
    L = lum(s2l(delight(col, 0.8, 0.1))); g = (L / L.mean()) ** 0.8
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
    # 2 x 2 plates of 1 m with a seam groove, corner bolts and a slightly different tone per plate
    gx = np.minimum(np.abs(xx - 0.5), np.minimum(xx, 1 - xx)); gy = np.minimum(np.abs(yy - 0.5), np.minimum(yy, 1 - yy)); gd = np.minimum(gx, gy)
    groove = np.clip(1 - gd / 0.0035, 0, 1); bevel = np.clip(1 - gd / 0.012, 0, 1)
    tone = np.where(xx < 0.5, np.where(yy < 0.5, 1.0, 0.90), np.where(yy < 0.5, 0.93, 1.05))
    bolts = np.zeros((N, N), np.float32)
    for bx in (0.04, 0.46, 0.54, 0.96):
        for by in (0.04, 0.46, 0.54, 0.96):
            bolts = np.maximum(bolts, np.clip(1.2 - np.hypot(xx - bx, yy - by) / 0.009, 0, 1))
    scuff = noise(N, ((5, 1.0), (14, 0.6), (40, 0.4)), 61)
    v = 0.30 * g * tone * (0.85 + 0.3 * scuff) * (1 - 0.6 * groove)
    lin = np.stack([v * 0.96, v * 0.99, v * 1.05], -1)
    h = -groove * 1.0 - bevel * 0.15 + bolts * 0.6
    nrm = blend_normals(nrm, height_to_normal(h, 5.0), 1.0)
    r = np.clip(0.30 + 0.28 * scuff + 0.25 * (1 - np.clip(g, 0, 1.2) / 1.2), 0.18, 0.8); r = r * (1 - groove) + 0.9 * groove
    ao = np.clip(armv[..., 0] * (1 - 0.6 * groove), 0, 1)
    emit('deck', l2s(lin), nrm, arm(ao, r, 1.0 - 0.5 * groove), 2048, 2.0, 'Poly Haven metal_plate (CC0) recoloured to dark steel + generated plate seams/bolts', 'diamond tread plate, four 1 m plates per tile; metalness 1: needs scene.environment')
json.dump(META, open(MP, 'w'), indent=1)
