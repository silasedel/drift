#!/usr/bin/env python3
# [gi] Pack the Cycles bake (tools/bake/bake_gi.py output, float .npy) into what the game loads:
#   public/drift/bake/<map>/gi.json           layout + scales
#   terrain_sky.webp  (grey)  sky light ratio over the GI rectangle, normalised so open ground of the same slope reads 1
#   terrain_bounce.webp (rgb) sunlight bounced off the scene, per unit of sun irradiance
#   road_gi.webp                              the same on the road atlas: sky (grey) on top, bounce below
# Values are stored as sqrt(v / scale) in 8 bits (more steps in the dark end), lossy WebP (smooth data compresses well).
# usage: pack.py <workDir> <outDir> [--q 90]
import json, os, sys, subprocess
import numpy as np
from PIL import Image

work, outd = sys.argv[1], sys.argv[2]
Q = int(sys.argv[sys.argv.index('--q') + 1]) if '--q' in sys.argv else 92
B = json.load(open(os.path.join(work, 'out', 'bake.json')))
S = json.load(open(os.path.join(work, 'scene.json')))
os.makedirs(outd, exist_ok=True)
L = lambda n: np.load(os.path.join(work, 'out', n + '.npy'))
SKY_MAX = 1.25

def enc(a, scale):
    return (np.sqrt(np.clip(a / scale, 0, 1)) * 255 + 0.5).astype(np.uint8)

def webp(arr, name, lossless=False):
    p = os.path.join(outd, name)
    im = Image.fromarray(arr)
    if lossless: im.save(p, 'WEBP', lossless=True, quality=60, method=4)
    else: im.save(p, 'WEBP', quality=Q, method=4)
    return os.path.getsize(p)

def inpaint(s, b, bad, it=24):
    s = s.copy(); b = b.copy(); bad = bad.copy()
    for _ in range(it):
        if not bad.any(): break
        ok = (~bad).astype(np.float32)
        acc = np.zeros_like(s); accb = np.zeros_like(b); w = np.zeros_like(s)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0: continue
                o = np.roll(np.roll(ok, dy, 0), dx, 1)
                acc += np.roll(np.roll(s * ok, dy, 0), dx, 1); accb += np.roll(np.roll(b * ok[..., None], dy, 0), dx, 1); w += o
        fill = bad & (w > 0)
        s[fill] = acc[fill] / w[fill]; b[fill] = accb[fill] / w[fill][:, None]; bad &= ~fill
    return s, b

def bmax(b):
    l = b.max(-1)
    return float(max(0.02, np.percentile(l, 99.95) * 1.05))

man = {'v': 1, 'map': S['map'], 'made': S.get('made'), 'sunDir': B['sunDir'], 'samples': B['samples'], 'skyMax': SKY_MAX, 'files': {}}
tot = 0
gi = B.get('gi'); GSKY = None; HTS = None
if gi:
    sky = L('terrain_sky'); bou = L('terrain_bounce'); nrm = L('terrain_normal') * 2 - 1
    nz = np.clip(nrm[..., 2], -1, 1)
    rho = float(np.mean(gi['groundAlbedo']))
    # open ground with this normal under the same sky and far ground reads (1 + nz) / 2 + rho (1 - nz) / 2
    ref = 0.5 * (1 + nz) + 0.5 * rho * (1 - nz)
    s = (sky * np.array([0.2126, 0.7152, 0.0722])).sum(-1) / np.maximum(ref, 0.05)
    s = np.nan_to_num(s, nan=1.0)
    # ground inside solid geometry (under a rock, a trunk, a wall foot) is never seen but bakes black, and bilinear reads
    # bled it out as a dark ring: those texels take their neighbours' values
    s, bou = inpaint(s, bou, s < 0.035)
    bm = bmax(bou)
    tot += webp(enc(s, SKY_MAX), 'terrain_sky.webp')
    tot += webp(enc(np.clip(bou, 0, None), bm), 'terrain_bounce.webp')
    man['terrain'] = {'x0': gi['x0'], 'z0': gi['z0'], 'texel': gi['texel'], 'w': gi['w'], 'h': gi['h'], 'bounceMax': bm, 'rho': rho}
    # ground height over the rectangle (4 texels per sample, lossless): instanced props only take the ground's sky ratio
    # where they stand on the ground (a rail on a bridge high over a shaded valley must not darken with it)
    TR = S['terrain']; BIN = open(os.path.join(work, 'scene.bin'), 'rb').read(); c = S['chunks'][TR['heights']]
    hts = np.frombuffer(BIN, np.float32, c['len'] // 4, c['off']).reshape(TR['nz'], TR['nx']); HTS = (hts, TR)
    hw, hh = (gi['w'] + 3) // 4, (gi['h'] + 3) // 4; ht = gi['texel'] * 4
    gx = gi['x0'] + (np.arange(hw) + 0.5) * ht; gz = gi['z0'] + (np.arange(hh) + 0.5) * ht
    ii = np.clip(np.round((gx - TR['ox']) / TR['cell'] - 0.5).astype(int), 0, TR['nx'] - 1)
    jj = np.clip(np.round((gz - TR['oz']) / TR['cell'] - 0.5).astype(int), 0, TR['nz'] - 1)
    hg = hts[jj][:, ii]; h0, h1 = float(hg.min()) - 1, float(hg.max()) + 1
    tot += webp(np.repeat((np.clip((hg - h0) / (h1 - h0), 0, 1) * 255 + 0.5).astype(np.uint8)[..., None], 3, -1), 'terrain_h.webp', lossless=True)
    man['terrain'].update({'hw': hw, 'hh': hh, 'h0': h0, 'h1': h1})
    man['files']['terrain'] = ['terrain_sky.webp', 'terrain_bounce.webp', 'terrain_h.webp']
    if os.path.exists(os.path.join(work, 'out', 'terrain_psky.npy')):
        ps_ = L('terrain_psky'); pn_ = L('terrain_pnormal') * 2 - 1; nz_ = np.clip(pn_[..., 2], -1, 1)
        sp = (ps_ * np.array([0.2126, 0.7152, 0.0722])).sum(-1) / np.maximum(0.5 * (1 + nz_) + 0.5 * rho * (1 - nz_), 0.05)
        sp = np.nan_to_num(sp, nan=1.0); sp = inpaint(sp, np.zeros(sp.shape + (3,), np.float32), sp < 0.035)[0]
        tot += webp(enc(sp, SKY_MAX), 'terrain_psky.webp')
        man['terrain']['psky'] = [int(sp.shape[1]), int(sp.shape[0])]
        man['files']['terrain'].append('terrain_psky.webp')
        # [gi] for the statics repair below: the open ground beside a spot (the 3x3 max), not the ground under the object itself
        from scipy.ndimage import maximum_filter
        GSKY = (maximum_filter(sp, size=3), gi['texel'] * gi['w'] / sp.shape[1], gi['texel'] * gi['h'] / sp.shape[0])
    print('terrain sky mean %.3f p5 %.3f, bounce max %.3f' % (s.mean(), np.percentile(s, 5), bm))
# ---- lit tunnels (maps.json "litTunnels": raw sky floor): the bake has no tunnel lamps, so where the road runs enclosed
# (probe sky < 0.2) and a little past the portals the sky ratio is floored to the lamps' share; the road and the statics
# there would otherwise go black under lit fittings. Ramp: full within 25 m of the enclosed stretch, gone 45 m out.
LIT = float((S.get('bake') or {}).get('litTunnels', 0) or 0)
try:   # [gi] maps.json as it stands now wins (a floor can be changed with a re-pack, no re-export or re-bake)
    _mj = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'maps.json'))).get(S.get('map') or '', {})
    if 'litTunnels' in _mj: LIT = float(_mj['litTunnels'] or 0)
except (OSError, ValueError): pass
litRow = None; litKD = None
if LIT > 0 and os.path.exists(os.path.join(work, 'out', 'probes.npy')) and B.get('road'):
    from scipy.spatial import cKDTree
    from scipy.ndimage import distance_transform_edt
    P0 = L('probes'); pm = B['probes']; R_ = S['road']; BIN_ = open(os.path.join(work, 'scene.bin'), 'rb').read()
    c = S['chunks'][R_['pos']]; rp = np.frombuffer(BIN_, np.float32, c['len'] // 4, c['off']).reshape(R_['rows'], R_['cols'], 3)
    rho_ = float(np.mean(gi['groundAlbedo'])) if gi else 0.15
    pv = P0[:, 0, 0, 1] * 0.282095 / (0.5 + 0.5 * rho_)
    enc_ = pv < 0.2
    rowsN = R_['rows']; every = pm['every']; ds_ = R_['ds'] * R_.get('kq', 1)
    rowEnc = np.zeros(rowsN, bool)
    for k in np.nonzero(enc_)[0]: rowEnc[k * every:min(rowsN, (k + 1) * every)] = True
    if rowEnc.any():
        d = distance_transform_edt(~rowEnc) * ds_
        if R_.get('loop'):   # a loop wraps: distance the other way round too
            d3 = distance_transform_edt(~np.concatenate([rowEnc] * 3)) * ds_; d = d3[rowsN:2 * rowsN]
        litRow = np.clip(1 - (d - 25) / 20, 0, 1)
        pts = rp[:, 3, :]; sel = litRow > 0
        litKD = (cKDTree(pts[sel]), litRow[sel])
        print('lit tunnels: %.0f m enclosed, floor %.2f' % (rowEnc.sum() * ds_, LIT))
ra = B.get('road')
if ra:
    sky = L('road_sky'); bou = L('road_bounce')
    s = (sky * np.array([0.2126, 0.7152, 0.0722])).sum(-1)
    if litRow is not None:
        U_, PAD_, SH_, tpr_ = ra['u'], ra['pad'], ra['sh'], ra['tpr']
        for st_ in range(ra['strips']):
            a = st_ * U_ + np.arange(U_); r = np.clip((a / tpr_).astype(int), 0, len(litRow) - 1)
            f = (LIT * litRow[r])[None, :]
            ys = slice(st_ * SH_, min(s.shape[0], (st_ + 1) * SH_)); xs = slice(PAD_, PAD_ + U_)
            s[ys, xs] = np.maximum(s[ys, xs], f[:, :s[ys, xs].shape[1]])
    # the atlas's unbaked pad rows: copy the nearest baked row / column (bilinear reads at the strip edges)
    K, PAD, SH = ra['k'], ra['pad'], ra['sh']
    def fill(a):
        a = a.copy()
        for st in range(ra['strips']):
            y0 = st * SH + PAD; y1 = y0 + K - 1
            if y1 >= a.shape[0]: break
            for p in range(1, PAD + 1):
                if y0 - p >= 0: a[y0 - p] = a[y0]
                if y1 + p < a.shape[0]: a[y1 + p] = a[y1]
        return a
    s = fill(s); bou = fill(bou)
    bm = bmax(bou)
    # [gi] one RGB image, sky (grey) on top and bounce below, so the road shader takes a single sampler
    sk8 = enc(s, SKY_MAX); sk8 = np.repeat(sk8[..., None], 3, -1) if sk8.ndim == 2 else sk8
    tot += webp(np.concatenate([sk8, enc(np.clip(bou, 0, None), bm)], 0), 'road_gi.webp', lossless=False)
    for old in ('road_sky.webp', 'road_bounce.webp'):
        if os.path.exists(os.path.join(outd, old)): os.remove(os.path.join(outd, old))
    man['road'] = {k: ra[k] for k in ('w', 'h', 'pad', 'u', 'k', 'sh', 'tpr', 'ia', 'ds', 'kq', 'rows', 'strips')}
    man['road']['bounceMax'] = bm
    man['files']['road'] = ['road_gi.webp']
    print('road sky mean %.3f p1 %.3f, bounce max %.3f' % (s.mean(), np.percentile(s, 1), bm))
st = B.get('statics')
if st and st['verts']:
    sk = L('statics_sky'); bo = L('statics_bounce'); bm = bmax(bo)
    # buried samples: a vertex on a contact line or flush with another surface (a stud level with the tarmac, a post foot
    # in the ground, a wall top under its coping) bakes ~0 and would show as a black band. Where the place is open (> 0.25)
    # such a vertex takes 85 % of the open sky there instead: the nearest probe's (within 20 m of the road) or, past that, for
    # a vertex standing on the ground (within 3 m of it), the open ground's sky round it without the props; in a real tunnel
    # (probes dark, the vertex far under the terrain surface) it stays dark.
    if os.path.exists(os.path.join(work, 'out', 'probes.npy')) and B.get('probes'):
        from scipy.spatial import cKDTree
        P0 = L('probes'); pm = B['probes']; R_ = S['road']; BIN_ = open(os.path.join(work, 'scene.bin'), 'rb').read()
        c = S['chunks'][R_['pos']]; rp = np.frombuffer(BIN_, np.float32, c['len'] // 4, c['off']).reshape(R_['rows'], R_['cols'], 3)
        rho_ = float(np.mean(gi['groundAlbedo'])) if gi else 0.15
        pv = P0[:, 0, 0, 1] * 0.282095 / (0.5 + 0.5 * rho_)
        rows_ = np.minimum(np.arange(len(pv)) * pm['every'], R_['rows'] - 1)
        ppos = rp[rows_, 3, :] + np.array([0, pm.get('up', 0.9), 0])
        pkd = cKDTree(ppos); fixed = 0
        for e in st['meshes']:
            seg = sk[e['o']:e['o'] + e['n']]; bad = ~(np.nan_to_num(seg, nan=1.0) >= 0.06)
            if not bad.any(): continue
            c = S['chunks'][S['meshes'][e['i']]['p']]
            P_ = np.frombuffer(BIN_, np.float32, c['len'] // 4, c['off']).reshape(-1, 3)[bad]
            d, j = pkd.query(P_, distance_upper_bound=20)
            ok = np.isfinite(d); v = np.where(ok, pv[np.minimum(j, len(pv) - 1)], np.inf)
            if GSKY is not None and HTS is not None:
                g_, tx, tz = GSKY; hts_, TR_ = HTS
                gi_ = np.floor((P_[:, 0] - gi['x0']) / tx).astype(int); gj_ = np.floor((P_[:, 2] - gi['z0']) / tz).astype(int)
                inr = (gi_ >= 0) & (gi_ < g_.shape[1]) & (gj_ >= 0) & (gj_ < g_.shape[0])
                hi_ = np.clip(np.round((P_[:, 0] - TR_['ox']) / TR_['cell'] - 0.5).astype(int), 0, TR_['nx'] - 1)
                hj_ = np.clip(np.round((P_[:, 2] - TR_['oz']) / TR_['cell'] - 0.5).astype(int), 0, TR_['nz'] - 1)
                onG = inr & (np.abs(P_[:, 1] - hts_[hj_, hi_]) < 3)
                gv = np.where(onG, g_[np.clip(gj_, 0, g_.shape[0] - 1), np.clip(gi_, 0, g_.shape[1] - 1)], np.inf)
                v = np.where(np.isfinite(v), v, gv)
            v = np.where(np.isfinite(v), v, 0); rep = v > 0.25
            idx = np.nonzero(bad)[0][rep]; seg[idx] = 0.85 * v[rep]; fixed += len(idx)
        print('statics: %d buried vertices relit from the probes' % fixed)
    if litKD is not None:
        BIN_ = open(os.path.join(work, 'scene.bin'), 'rb').read()
        for e in st['meshes']:
            c = S['chunks'][S['meshes'][e['i']]['p']]
            P_ = np.frombuffer(BIN_, np.float32, c['len'] // 4, c['off']).reshape(-1, 3)
            d, j = litKD[0].query(P_, distance_upper_bound=14)
            f = np.where(np.isfinite(d), LIT * litKD[1][np.minimum(j, len(litKD[1]) - 1)], 0)
            sk[e['o']:e['o'] + e['n']] = np.maximum(np.nan_to_num(sk[e['o']:e['o'] + e['n']], nan=1.0), f)
    # [gi2] the other quality tiers: the level's terrain grid follows the tier, and what is built on it (curbs, gutters, walls
    # along the road, buildings set on the ground) follows it, so a medium or ultra player's static meshes differ from the
    # high-tier ones the bake was made from (karst 16, sakura 14 unmatched on medium: unbaked, and the warning). Their exports
    # (export_scene.mjs with GI_TIER / GI_STATICS, in work/../_tiers/<tier>/<map>/) get the baked values carried over vertex
    # by vertex: the nearest baked vertex (within 4 m) facing the same way, the rest the nearest probe's sky (or 1); a mesh with
    # under half its vertices near baked ones is one the bake leaves out anyway (far from the road) and stays out.
    # Every entry lists the tiers whose scene holds it (t), so the game counts a mismatch only against its own tier.
    tiers = {}
    tdir = os.path.join(os.path.dirname(os.path.abspath(work)), '_tiers')
    if os.path.isdir(tdir):
        for t_ in sorted(os.listdir(tdir)):
            sj = os.path.join(tdir, t_, S['map'], 'scene.json')
            if os.path.exists(sj) and os.path.getmtime(sj) >= os.path.getmtime(os.path.join(work, 'scene.json')) - 6 * 3600: tiers[t_] = sj
    baseTier = S.get('tier', 'high')
    if tiers:
        from scipy.spatial import cKDTree
        BIN_ = open(os.path.join(work, 'scene.bin'), 'rb').read()
        def mesh_arr(Sx, binx, e, k):
            c = Sx['chunks'][e[k]] if e.get(k) else None
            return np.frombuffer(binx, np.float32, c['len'] // 4, c['off']).reshape(-1, 3) if c else None
        bp, bn, bi = [], [], []
        for e in st['meshes']:
            m = S['meshes'][e['i']]; p_ = mesh_arr(S, BIN_, m, 'p'); n_ = mesh_arr(S, BIN_, m, 'n')
            bp.append(p_); bn.append(n_ if n_ is not None else np.zeros_like(p_)); bi.append(np.arange(e['o'], e['o'] + e['n']))
        bp = np.concatenate(bp).astype(np.float64); bn = np.concatenate(bn).astype(np.float64); bi = np.concatenate(bi)
        bkd = cKDTree(bp)
        pkd_, pv_ = globals().get('pkd'), globals().get('pv')
        def same(a, b): return a['n'] == b['n'] and sum(abs(a['c'][q] - b['c'][q]) for q in range(3)) < 0.3
        for e in st['meshes']: e['t'] = [baseTier]
        extra_s, extra_b, added, moved, twins = [], [], 0, 0, 0
        o_ = st['verts']
        for t_, sj in tiers.items():
            T_ = json.load(open(sj)); TB = open(sj[:-4] + 'bin', 'rb').read()
            for m in T_['meshes']:
                q = {'n': m['np'], 'c': m['c']}
                hit = next((e for e in st['meshes'] if same(e, q) and t_ not in e['t']), None) or next((e for e in st['meshes'] if same(e, q)), None)   # stacked twins: one each
                if hit is not None:
                    if t_ not in hit['t']: hit['t'].append(t_)
                    continue
                p_ = mesh_arr(T_, TB, m, 'p').astype(np.float64); n_ = mesh_arr(T_, TB, m, 'n')
                d, j = bkd.query(p_, k=8, distance_upper_bound=4.0)
                ok = np.isfinite(d); jj = np.minimum(j, len(bp) - 1)
                dots = (bn[jj] * n_[:, None, :]).sum(-1) if n_ is not None else np.ones(d.shape)
                score = np.where(ok, d + (1 - np.clip(dots, -1, 1)) * 3.0, np.inf)
                best = np.argmin(score, 1); sc = score[np.arange(len(p_)), best]; src = bi[jj[np.arange(len(p_)), best]]
                got = np.isfinite(sc)
                # too few baked vertices round it: either the same object moved whole (a truck, a field, a sign set on the
                # tier's ground a few metres off), then the baked mesh with its vertex count nearest it (within 40 m) lends its
                # values one to one, or one far from the road, which the bake leaves out anyway
                if got.mean() >= 0.5: twin = None
                else: twin = min((e for e in st['meshes'] if e['n'] == m['np'] and e.get('i', -1) >= 0), key=lambda e: sum(abs(e['c'][q] - m['c'][q]) for q in range(3)), default=None)
                if twin is not None and sum(abs(twin['c'][q] - m['c'][q]) for q in range(3)) < 40:
                    extra_s.append(np.nan_to_num(sk[twin['o']:twin['o'] + twin['n']], nan=1.0).astype(np.float32)); extra_b.append(bo[twin['o']:twin['o'] + twin['n']].astype(np.float32))
                    st['meshes'].append({'i': -1, 'n': int(m['np']), 'o': o_, 'c': m['c'], 't': [t_]}); o_ += int(m['np']); added += 1; twins += 1
                    continue
                if got.mean() < 0.5: continue
                s_ = np.ones(len(p_), np.float32); b_ = np.zeros((len(p_), 3), np.float32)
                s_[got] = np.nan_to_num(sk[src[got]], nan=1.0); b_[got] = bo[src[got]]
                if (~got).any() and pkd_ is not None:   # nothing baked near: the open sky at the nearest probe (within 20 m), else 1
                    dd, pj = pkd_.query(p_[~got], distance_upper_bound=20)
                    s_[~got] = np.where(np.isfinite(dd), np.minimum(1.0, pv_[np.minimum(pj, len(pv_) - 1)]), 1.0)
                extra_s.append(s_); extra_b.append(b_)
                st['meshes'].append({'i': -1, 'n': int(m['np']), 'o': o_, 'c': m['c'], 't': [t_]}); o_ += int(m['np']); added += 1; moved += int(got.sum())
        if added:
            sk = np.concatenate([np.nan_to_num(sk, nan=1.0)] + extra_s); bo = np.concatenate([bo] + extra_b); st['verts'] = o_
        print('statics: tiers %s, %d meshes carried over (%d whole from their moved twin, %d verts from baked neighbours)' % (','.join([baseTier] + list(tiers)), added, twins, moved))
    v = np.zeros((st['verts'], 4), np.uint8)
    v[:, :3] = enc(np.clip(bo, 0, None), bm); v[:, 3] = enc(np.nan_to_num(sk, nan=1.0), 1.0)   # sky capped at 1 (1 = unchanged)
    flat = v.ravel(); n = len(flat); w = 2048; px = (n + 2) // 3; h = (px + w - 1) // w
    img = np.zeros((h * w * 3,), np.uint8); img[:n] = flat
    tot += webp(img.reshape(h, w, 3), 'statics.webp', lossless=True)
    man['statics'] = {'verts': st['verts'], 'bounceMax': bm, 'meshes': st['meshes']}
    man['files']['statics'] = ['statics.webp']
    print('statics: %d meshes, %d verts, sky mean %.3f' % (len(st['meshes']), st['verts'], float(np.nanmean(sk))))
if os.path.exists(os.path.join(work, 'out', 'probes.npy')):
    P = L('probes').copy(); meta = B.get('probes') or {}
    # [gi] a probe that landed inside a prop on the centre line (a lamp mast, a pillar) bakes ~0 while its neighbours are open;
    # a car passing it would flash dark. Such a lone dip (under a third of both neighbours') takes the neighbours' mean.
    l0 = P[:, 0, 0, 1]; nfix = 0
    for i in range(len(P)):
        a = l0[i - 1] if i > 0 else l0[i + 1]; c = l0[i + 1] if i + 1 < len(P) else l0[i - 1]
        if l0[i] < min(a, c) / 3:
            P[i] = 0.5 * (P[max(i - 1, 0)] + P[min(i + 1, len(P) - 1)]); nfix += 1
    if nfix: print('probes: %d buried probes replaced by their neighbours' % nfix)
    # L2 irradiance SH per probe: 2 sets (sky ratio, bounce) x 9 coefficients x rgb, as float16 binary
    P.astype(np.float16).tofile(os.path.join(outd, 'probes.bin')); tot += os.path.getsize(os.path.join(outd, 'probes.bin'))
    man['probes'] = meta; man['files']['probes'] = ['probes.bin']
man['bytes'] = tot
json.dump(man, open(os.path.join(outd, 'gi.json'), 'w'), indent=1)
print('packed %.2f MB -> %s' % (tot / 1e6, outd))
