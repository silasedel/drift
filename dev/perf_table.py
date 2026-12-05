# [perf] Markdown tables from dev/perf_maps.mjs output (one JSON line per map).
#   python3 dev/perf_table.py perf_before.jsonl [perf_after.jsonl]
# Per tier and size: GPU median / p90 (ms on this machine), norm = GPU / calibration pass (the same fixed workload timed right
# before the tier: a busy shared GPU slows both alike), x valley = norm against Skyreach Valley measured in the same session
# (the valley line that came before it in the file: dev/perf_maps.mjs batches start with it), draw calls (max over the course
# points, incl. shadow and probe passes), triangles, shadow-casting meshes (objects / instances), shadow-pass calls.
# raw x valley = GPU ms / the valley's GPU ms in the same batch: the ranking (on the shared GPU the calibration pass itself
# swung more than the maps did, so norm is shown but not ranked by).
# Air est.: norm x the lowest calibration of the run x 5 (a base M1/M2 Air GPU is roughly 4-6x slower than an M3 Max).
# With two files: before -> after per map (x valley and calls).
import json, sys

def load(path):
    rows, ref = [], None
    for l in open(path):
        l = l.strip()
        if not l: continue
        d = json.loads(l)
        if d['map'] == 'valley': ref = d
        d['_ref'] = ref; rows.append(d)
    return rows

def cell(d, size, tier):
    try: return d['sizes'][size][tier]
    except KeyError: return None

def norm(c):
    return c['gpu'] / c['calib'] if c and c.get('gpu') and c.get('calib') else None

def table(rows, size, tier, mincal):
    out = [f'\n### {tier} at {size}\n', '| # | map | GPU ms (p50 / p90) | raw x valley | norm | norm x valley | Air est. ms | calls | tris k | casters (inst) | shadow calls |', '|---|---|---|---|---|---|---|---|---|---|---|']
    data = []
    for d in rows:
        c = cell(d, size, tier)
        if not c: continue
        r = cell(d['_ref'], size, tier) if d['_ref'] else None
        n, nr = norm(c), norm(r)
        xv = n / nr if n and nr else None
        rx = c['gpu'] / r['gpu'] if c.get('gpu') and r and r.get('gpu') else None
        data.append((rx or 0, d['map'], c, n, xv, rx))
    seen = {}
    for x in data: seen[x[1]] = x                      # a map measured twice (valley per batch): keep the last
    data = sorted(seen.values(), key=lambda x: -x[0])
    for i, (_, m, c, n, xv, rx) in enumerate(data, 1):
        sh = c.get('pass', {}).get('shadow', [0, 0])[0]
        air = n * mincal * 5 if n else None
        out.append(f"| {i} | {m} | {c['gpu']} / {c['gpuP90']} | {rx:.2f} | {n:.2f} | {xv:.2f} | {air:.1f} | {c['calls']} | {c['ktris']} | {c['casters']} ({c['casterInst']}) | {sh} |" if n else f"| {i} | {m} | - | - | - | - | - | {c['calls']} | {c['ktris']} | {c['casters']} | {sh} |")
    return '\n'.join(out)

def mincal(rows):
    cs = [c['calib'] for d in rows for s in d.get('sizes', {}).values() for c in s.values() if c and c.get('calib')]
    return min(cs) if cs else 1

if __name__ == '__main__':
    a = load(sys.argv[1]); mc = mincal(a)
    sizes = sorted({s for d in a for s in d.get('sizes', {})}, key=lambda s: int(s.split('x')[0]))
    tiers = ['medium', 'mhigh']
    if len(sys.argv) == 2:
        print(f'lowest calibration this run: {mc:.2f} ms')
        for t in tiers:
            for s in sizes: print(table(a, s, t, mc))
    else:
        b = load(sys.argv[2])
        print('| map | tier @ size | raw x valley before -> after | GPU ms before -> after | calls before -> after | shadow calls | casters |')
        print('|---|---|---|---|---|---|---|')
        bm = {d['map']: d for d in b}
        am = {d['map']: d for d in a}
        for m in am:
            if m not in bm: continue
            for t in tiers:
                for s in sizes:
                    c0, c1 = cell(am[m], s, t), cell(bm[m], s, t)
                    if not c0 or not c1: continue
                    r0, r1 = cell(am[m]['_ref'], s, t), cell(bm[m]['_ref'], s, t)
                    x0 = c0['gpu'] / r0['gpu'] if c0.get('gpu') and r0 and r0.get('gpu') else None
                    x1 = c1['gpu'] / r1['gpu'] if c1.get('gpu') and r1 and r1.get('gpu') else None
                    f = lambda v: f'{v:.2f}' if v else '-'
                    print(f"| {m} | {t} @ {s} | {f(x0)} -> {f(x1)} | {c0['gpu']} -> {c1['gpu']} | {c0['calls']} -> {c1['calls']} | {c0.get('pass',{}).get('shadow',[0])[0]} -> {c1.get('pass',{}).get('shadow',[0])[0]} | {c0['casters']} -> {c1['casters']} |")
