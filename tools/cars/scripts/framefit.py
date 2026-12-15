# framefit.py <project_root> [--write] [ids...]: fit the black license plate frame of every plated car to its bumper. [plate]
#   Reads manifest `plates` (platefit.py: the plate 2 mm off the outermost body point under it) and, per end, how far the frame
#   may reach past each plate edge before it meets the bodywork: rays along Z (as platefit.py, same skipped roles) every 0.5 mm
#   outward from 12 mm inside the plate edge, 11 across each side. The frame runs from 1.6 mm behind the plate's back plane to
#   4.4 mm in front of it (src/drift/carmodel.js FRAME_BACK / FRAME_FRONT); it stops 0.5 mm short of the first spot where a
#   surface passes through its front part (a bumper curving out beside the plate: z-fighting, cut edges) or where the bodywork
#   stands in front of it with nothing under it (past the wall of a plate recess; at the plate's own edge the frame then lines the
#   recess, flush with the edge). Under an overhanging lip (a surface far in front with the bumper still behind the frame) it
#   carries on, tucked under; openings (no hit) are bridged like a real frame on its bracket.
#   A plate fitted hard against the top or bottom of its recess slides up to 15 mm along its plane to where the frame has the
#   most room (written back to plates.front / rear).
#   --write puts plates.frame = { front: [left, right, top, bottom] | null, rear: [...] } (metres past the plate edge, negative =
#   inside it) into manifest.json (take /tmp/dw_carfiles.lock around it). A side that would end over 4 mm inside the plate
#   (the plate itself half buried in the bumper) drops that end's frame (null).
# Run with python3 -P (this folder has an inspect.py that shadows the stdlib module).
import json, os, sys
import numpy as np

ROOT = sys.argv[1]; WRITE = '--write' in sys.argv; ONLY = [a for a in sys.argv[2:] if not a.startswith('--')]
_src = open(os.path.join(ROOT, 'tools', 'cars', 'scripts', 'platefit.py')).read(); _src = _src[:_src.index('man = json.load')]
_keep = (ONLY, WRITE); sys.argv = [sys.argv[0], ROOT]; exec(_src); ONLY, WRITE = _keep          # load(), zhits(), CARS from platefit.py

NOMINAL = {'w2': (0.0075, 0.0075, 0.0075, 0.012), 'eu': (0.006, 0.006, 0.006, 0.0085)}   # left, right, top, bottom (carmodel.js FRAME)
LO, HI = 0.002, 0.0059            # plate-local z (m): a surface in this window cuts the frame's face or z-fights with it (the
                                  # frame runs -1.6 .. +4.4 mm: body lower than +2 mm only beds its back into the bumper's skin)
STEP = 0.0005

def side_reach(T, p, s, w, h, side, nominal):
    """how far past the plate edge (m) the frame may run on this side: 0.5 mm short of the first offset where a surface cuts
    its face (that may be inside the plate edge: the plate half sunk in a curved bumper), or 0 when the bodywork closes over it
    (the wall of a recess cut for the plate: the frame then lines the recess, its outside against the wall)"""
    x0, y0, z0, pit, yaw = p
    for o in np.arange(-0.012, nominal + 1e-9, STEP):
        cut = wall = False
        for t in np.linspace(-0.47, 0.47, 11):   # (the corners: the other side's band)
            if side in 'LR': u = (w / 2 + o) * (-1 if side == 'L' else 1); v = t * h
            else: v = (h / 2 + o) * (1 if side == 'T' else -1); u = t * w
            px, py = x0 + u, y0 + v; pl = z0 + pit * v + yaw * u
            d = (zhits(T, px, py) - pl) * s; d = d[np.abs(d) < 0.25]
            if np.any((d > (LO if o > 0 else 0.0015)) & (d < HI)): cut = True; break
            # in front of the frame with nothing under it: inside the bodywork, past a recess wall (a surface in front with the
            # bumper still behind the frame is an overhanging lip: the frame tucks under it)
            if np.any(d >= HI) and not np.any((d > -0.03) & (d <= LO)): wall = True
        if cut: return round(float(o - STEP), 4)
        if wall: return round(float(max(0.0, o - STEP)), 4)
    return round(float(nominal), 4)

def clear(T, p, s, w, h):
    """no bodywork through the plate (a 9 x 5 grid over it, its own 0 .. 1.2 mm and the frame's lip in front)"""
    for u in np.linspace(-0.45, 0.45, 9) * w:
        for v in np.linspace(-0.4, 0.4, 5) * h:
            d = (zhits(T, p[0] + u, p[1] + v) - (p[2] + p[3] * v + p[4] * u)) * s
            if np.any((d > -0.0005) & (d < HI)): return False
    return True

man = json.load(open(os.path.join(CARS, 'manifest.json'))); res = {}
for c in man['cars']:
    P = c.get('plates'); cid = c['id']
    if not P or (ONLY and cid not in ONLY): continue
    T = load(os.path.join(CARS, cid, 'car.glb')); w, h = P['size']; N = NOMINAL['eu' if w / h > 3 else 'w2']
    fr, moved = {}, {}
    for end in ('front', 'rear'):
        p = P.get(end)
        if not p: fr[end] = None; continue
        s = 1 if end == 'rear' else -1
        # only the triangles round the plate (the rays never leave its frame's footprint): the scan is ~50x faster
        bx0, bx1, by0, by1 = p[0] - w / 2 - 0.03, p[0] + w / 2 + 0.03, p[1] - h / 2 - 0.03, p[1] + h / 2 + 0.03
        Ts = T[(T[:, :, 0].max(1) >= bx0) & (T[:, :, 0].min(1) <= bx1) & (T[:, :, 1].max(1) >= by0) & (T[:, :, 1].min(1) <= by1)]
        reach = lambda q: [side_reach(Ts, q, s, w, h, sd, N[i]) for i, sd in enumerate('LRTB')]
        score = lambda r: sum(min(v, n) if v >= 0 else 4 * v for v, n in zip(r, N))
        r = reach(p); dy = 0.0
        # a plate fitted hard against the top or bottom of its recess (or into the slope of a lip): slide it up / down its own
        # plane, up to 15 mm, to where its frame has the most room (a real plate is centred on its holes, the holes in the recess)
        if min(r) < 0.003:
            for d in [k * 0.0015 for k in range(-10, 11) if k]:
                q = [p[0], round(p[1] + d, 4), round(p[2] + p[3] * d, 4), p[3], p[4]]
                if not clear(Ts, q, s, w, h): continue
                rq = reach(q)
                if score(rq) - 0.02 * abs(d) > score(r) - 0.02 * abs(dy) + 1e-4: r, dy = rq, d
        fr[end] = None if min(r) < -0.004 else r                 # the plate itself sunk into the bumper's curve: no frame
        if fr[end] is None: dy = 0.0
        moved[end] = [p[0], round(p[1] + dy, 4), round(p[2] + p[3] * dy, 4), p[3], p[4]] if dy else None
        print('%-10s %-5s %s%s' % (cid, end, 'no frame ' + str(r) if fr[end] is None else ' '.join('%s %5.1f' % (sd, v * 1000) for sd, v in zip('LRTB', r)),
              '   plate moved %+.1f mm' % (dy * 1000) if dy else ''), flush=True)
    res[cid] = (fr, moved)
if WRITE:
    man = json.load(open(os.path.join(CARS, 'manifest.json')))   # re-read: others may have written meanwhile
    for c in man['cars']:
        if c['id'] not in res or not c.get('plates'): continue
        fr, moved = res[c['id']]; c['plates']['frame'] = fr
        for end, q in moved.items():
            if q: c['plates'][end] = q
    s = json.dumps(man, indent=1, ensure_ascii=False)
    open(os.path.join(CARS, 'manifest.json'), 'w').write(s); print('manifest written', len(res))
