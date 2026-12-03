"""Cut constant-pitch engine loops from a recording (Drift World audio).

  python3 -I tools/audio/engine_loops.py track  IN.opus --pulses 3 --idle 900 --redline 8000 --png out.png [--from 0 --to 60]
  python3 -I tools/audio/engine_loops.py cut    IN.opus --pulses 3 --idle 900 --redline 8000 --spans "12.0-14.5,30-31.2" \
          --rpm 4500 --out public/drift/audio/rb26_4500.ogg [--mode on|off|any] [--len 2.0]

pulses = firing pulses per crank revolution (i4 2, i6 3, V8 4, V10 5, V12 6, twin rotor 2 per eccentric-shaft rev).
`track` follows the firing frequency through the whole file (harmonic-sum salience + dynamic programming for continuity,
bounded by idle and redline) and draws a spectrogram with the track, rising (throttle on) green, falling (off) red.
`cut` takes the samples whose tracked rpm lies within +-14 % of --rpm inside the given spans, pitch-flattens each run to
exactly that rpm (time-warp by the integrated phase of the track, so every combustion cycle lands on the same period),
joins the runs with short equal-power crossfades, makes the end loop into the start, normalizes loudness, and writes
mono Ogg Opus. It prints the loop's firing frequency, which is what LOOP_HZ in src/drift/audio.js needs.
"""
import argparse, json, os, subprocess, sys, tempfile
import numpy as np

SR = 48000

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)

def track(x, pulses, idle, redline, hop=0.02):
    """firing Hz per hop (DP-smoothed), frame times, rms per frame"""
    from scipy.signal import resample_poly
    sr = 12000; y = resample_poly(x, 1, 4)
    win = 2048; H = int(hop * sr); nfft = 16384
    w = np.hanning(win)
    fmin = idle * 0.6 / 60 * pulses; fmax = redline * 1.08 / 60 * pulses
    cand = np.geomspace(fmin, fmax, 900)
    nh = 12; hw = 1 / np.arange(1, nh + 1) ** 0.2; kw = int(70 / (sr / nfft)) | 1
    frames = range(0, len(y) - win, H)
    S = np.zeros((len(frames), len(cand))); rms = np.zeros(len(frames)); t = np.zeros(len(frames))
    for i, s in enumerate(frames):
        seg = y[s:s + win]; rms[i] = np.sqrt(np.mean(seg ** 2)); t[i] = (s + win / 2) / sr
        m = np.abs(np.fft.rfft(seg * w, nfft)) ** 0.5
        df = sr / nfft
        # whiten: keep only what stands above the local spectral floor (a ~70 Hz moving average), so the harmonic
        # lines count and broadband wind / road / tire noise does not
        env = np.convolve(m, np.ones(kw) / kw, mode='same'); m = np.maximum(0, m - 1.15 * env)
        acc = np.zeros(len(cand))
        for h in range(1, nh + 1):
            idx = cand * h / df
            ok = idx < len(m) - 1
            acc[ok] += hw[h - 1] * np.interp(idx[ok], np.arange(len(m)), m)
        # odd half-order penalty only lightly: a true firing f keeps most of its energy on its own multiples
        for h in range(nh):
            idx = cand * (h + 0.5) / df; ok = idx < len(m) - 1
            acc[ok] -= 0.2 * hw[h] * np.interp(idx[ok], np.arange(len(m)), m)
        S[i] = acc / (np.max(np.abs(acc)) + 1e-12)
    # DP: maximize salience minus a penalty on log-frequency jumps (free revs move ~8 %/hop at most)
    lc = np.log(cand); n = len(cand)
    jump = np.abs(lc[:, None] - lc[None, :])
    pen = 3.0 * np.maximum(0, jump - 0.03) + 12.0 * np.maximum(0, jump - 0.15) + 30.0 * np.maximum(0, jump - 0.4)
    score = S[0].copy(); back = np.zeros((len(S), n), dtype=np.int32)
    for i in range(1, len(S)):
        tot = score[None, :] - pen          # [to, from]
        back[i] = np.argmax(tot, axis=1)
        score = tot[np.arange(n), back[i]] + S[i]
    path = np.zeros(len(S), dtype=np.int32); path[-1] = np.argmax(score)
    for i in range(len(S) - 1, 0, -1): path[i - 1] = back[i][path[i]]
    conf = S[np.arange(len(S)), path]
    return t, cand[path], rms, conf

def cmd_track(a):
    x = load(a.input)
    if a.to: x = x[int(a.frm * SR):int(a.to * SR)]
    t, f, rms, S = track(x, a.pulses, a.idle, a.redline)
    t = t + a.frm
    rpm = f * 60 / a.pulses
    from PIL import Image, ImageDraw
    from scipy.signal import spectrogram
    fs, ts, Z = spectrogram(x, SR, nperseg=8192, noverlap=8192 - 960)
    fmax = min(3000, f.max() * 5); keep = fs < fmax
    L = 10 * np.log10(Z[keep] + 1e-12); lo, hi = np.percentile(L, 45), np.percentile(L, 99.7)
    img = (np.clip((L - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)[::-1]
    W = min(1800, max(600, int((t[-1] - t[0]) * 30))); Hs = 360
    im = Image.fromarray(img).resize((W, Hs)).convert('RGB'); dr = ImageDraw.Draw(im)
    X = lambda tt: (tt - a.frm - ts[0]) / (ts[-1] - ts[0]) * (W - 1)
    pts = [(X(tt), Hs - 1 - ff / fmax * Hs) for tt, ff in zip(t, f)]
    dr.line(pts, fill=(0, 255, 255), width=1)
    Hr = 160; pan = Image.new('RGB', (W, Hr), (255, 255, 255)); dp = ImageDraw.Draw(pan)
    d = np.gradient(rpm) / np.gradient(t)
    for k in range(0, int(a.redline) + 1, 1000):
        y = Hr - 1 - k / (a.redline * 1.1) * Hr; dp.line([(0, y), (W, y)], fill=(225, 225, 225)); dp.text((2, y - 10), str(k), fill=(120, 120, 120))
    for tt, rr, dd in zip(t, rpm, d):
        c = (0, 160, 0) if dd > 1500 else (220, 0, 0) if dd < -1500 else (0, 0, 0)
        dp.point((X(tt), Hr - 1 - rr / (a.redline * 1.1) * Hr), fill=c)
    step = 2 if t[-1] - t[0] < 80 else 5
    for k in np.arange(np.ceil(t[0] / step) * step, t[-1], step):
        dp.line([(X(k), Hr - 12), (X(k), Hr)], fill=(0, 0, 255)); dp.text((X(k) + 2, Hr - 12), f'{k:g}', fill=(0, 0, 255))
    out = Image.new('RGB', (W, Hs + Hr)); out.paste(im, (0, 0)); out.paste(pan, (0, Hs)); out.save(a.png)
    np.save(a.png + '.npy', np.stack([t, f, rms, S]))
    print('saved', a.png)

def flatten(x, t, f, f_ref, s0, s1):
    """resample x[s0:s1] so that the tracked frequency becomes f_ref (phase-integral time warp)"""
    ts = np.arange(s0, s1) / SR
    fi = np.interp(ts, t, f)
    phase = np.cumsum(fi) / SR                   # cycles elapsed
    n_out = int(phase[-1] / f_ref * SR)
    if n_out < 64: return None
    target_phase = np.arange(n_out) * f_ref / SR
    src_idx = np.interp(target_phase, phase, np.arange(len(ts)))
    return np.interp(src_idx, np.arange(len(ts)), x[s0:s1])

def xfade_join(parts, fade):
    out = parts[0]
    for p in parts[1:]:
        n = min(fade, len(out) // 2, len(p) // 2)
        k = np.linspace(0, np.pi / 2, n)
        mid = out[-n:] * np.cos(k) + p[:n] * np.sin(k)
        out = np.concatenate([out[:-n], mid, p[n:]])
    return out

def cmd_cut(a):
    x = load(a.input)
    cache = a.trackfile
    T = np.load(cache)
    t, f, rms = T
    f_ref = a.rpm / 60 * a.pulses
    rpm = f * 60 / a.pulses
    d = np.gradient(rpm) / np.gradient(t)
    spans = [tuple(map(float, s.split('-'))) for s in a.spans.split(',')]
    good = (np.abs(np.log(f / f_ref)) < np.log(1 + a.tol)) & (rms > rms.max() * a.minrms)
    if a.mode == 'on': good &= d > -800
    if a.mode == 'off': good &= d < 800
    inspan = np.zeros_like(good)
    for s0, s1 in spans: inspan |= (t >= s0) & (t <= s1)
    good &= inspan
    # runs of consecutive good hops
    parts = []; i = 0
    while i < len(good):
        if not good[i]: i += 1; continue
        j = i
        while j + 1 < len(good) and good[j + 1]: j += 1
        a0, a1 = int((t[i] - 0.01) * SR), int((t[j] + 0.01) * SR)
        if a1 - a0 > SR * 0.06:
            p = flatten(x, t, f, f_ref, max(0, a0), min(len(x), a1))
            if p is not None and len(p) > SR * 0.05:
                parts.append(p / (np.sqrt(np.mean(p ** 2)) + 1e-9))
        i = j + 1
    if not parts: print('no material near', a.rpm, 'rpm'); sys.exit(2)
    total = sum(len(p) for p in parts) / SR
    # whole cycles at the boundaries: trim each part to an integer number of firing periods
    per = SR / f_ref
    parts = [p[:max(int(per), int(np.floor(len(p) / per) * per))] for p in parts]
    fade = int(min(0.03, 4 / f_ref) * SR)
    y = xfade_join(parts, fade)
    while len(y) < a.len * SR * 1.1 and len(parts) > 0: y = xfade_join([y] + parts, fade)   # recycle short material
    y = y[:int(max(a.len, 0.5) * SR) + fade]
    # loop: crossfade the tail into the head over `fade`, then cut to a whole number of periods
    n = fade; k = np.linspace(0, np.pi / 2, n)
    head = y[:n] * np.sin(k) + y[-n:] * np.cos(k)
    y = np.concatenate([head, y[n:-n]])
    y = y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * 0.18
    pk = np.max(np.abs(y))
    if pk > 0.97: y *= 0.97 / pk
    with tempfile.NamedTemporaryFile(suffix='.f32', delete=False) as fh: fh.write(y.astype(np.float32).tobytes()); tmp = fh.name
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', tmp, '-c:a', 'libopus', '-b:a', '64k', a.out], check=True)
    os.unlink(tmp)
    print(json.dumps({'out': a.out, 'firingHz': round(f_ref, 2), 'rpm': a.rpm, 'parts': len(parts), 'material_s': round(total, 2), 'loop_s': round(len(y) / SR, 2)}))

def harmonicity(y, f_cyc):
    """energy within +-3 Hz of the engine-cycle harmonics (100 Hz - 3 kHz) over the energy there, divided by the share a
    flat spectrum would put in those windows: 1 = noise, > 2.5 = clearly pitched at f_cyc"""
    n = 1 << 15; seg = [y[i:i + n] for i in range(0, max(1, len(y) - n), n // 2)] or [np.pad(y, (0, n - len(y)))]
    P = sum(np.abs(np.fft.rfft(np.pad(q, (0, n - len(q))) * np.hanning(n))) ** 2 for q in seg)
    fr = np.fft.rfftfreq(n, 1 / SR); band = (fr > 100) & (fr < 3000)
    near = np.abs(fr / f_cyc - np.round(fr / f_cyc)) * f_cyc < 3
    share = np.sum(P[band & near]) / np.sum(P[band]); flat = np.sum(band & near) / np.sum(band)
    return share / flat

def cut_one(x, t, f, rms, conf, pulses, rpm_t, mode, length, tol=0.12, spans=None):
    f_ref = rpm_t / 60 * pulses
    rpm = f * 60 / pulses
    d = np.gradient(rpm) / np.gradient(t)
    good = (np.abs(np.log(f / f_ref)) < np.log(1 + tol)) & (rms > np.percentile(rms, 35)) & (conf > 0.55)
    if mode == 'on': good &= d > 250
    elif mode == 'off': good &= d < -250
    elif mode == 'steady': good &= np.abs(d) < 600
    if spans is not None:
        ins = np.zeros_like(good)
        for s0, s1 in spans: ins |= (t >= s0) & (t <= s1)
        good &= ins
    parts = []; i = 0
    while i < len(good):
        if not good[i]: i += 1; continue
        j = i
        while j + 1 < len(good) and good[j + 1]: j += 1
        a0, a1 = int((t[i] - 0.01) * SR), int((t[j] + 0.01) * SR)
        if a1 - a0 > SR * 0.07:
            p = flatten(x, t, f, f_ref, max(0, a0), min(len(x), a1))
            if p is not None and len(p) > SR * 0.06: parts.append(p / (np.sqrt(np.mean(p ** 2)) + 1e-9))
        i = j + 1
    if not parts: return None, 0, 0
    mat = sum(len(p) for p in parts) / SR
    per = SR / f_ref
    parts = [p[:max(int(per), int(np.floor(len(p) / per) * per))] for p in parts]
    # rank the runs by their own pitch clarity and keep the best ones
    f_cyc = rpm_t / 120
    sc = [harmonicity(p, f_cyc) for p in parts]
    order = np.argsort(sc)[::-1]
    keep = [parts[k] for k in order if sc[k] > 0.75 * sc[order[0]]][:12]
    fade = int(min(0.03, 4 / f_ref) * SR)
    y = xfade_join(keep, fade)
    while len(y) < length * SR * 1.1: y = xfade_join([y] + keep, fade)
    y = y[:int(length * SR) + fade]
    n = fade; k = np.linspace(0, np.pi / 2, n)
    y = np.concatenate([y[:n] * np.sin(k) + y[-n:] * np.cos(k), y[n:-n]])
    y = y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * 0.18
    pk = np.max(np.abs(y)); y = y * (0.97 / pk if pk > 0.97 else 1)
    return y, mat, harmonicity(y, f_cyc)

def write_ogg(y, out):
    with tempfile.NamedTemporaryFile(suffix='.f32', delete=False) as fh: fh.write(y.astype(np.float32).tobytes()); tmp = fh.name
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', tmp, '-c:a', 'libopus', '-b:a', '64k', out], check=True)
    os.unlink(tmp)

def cmd_auto(a):
    """--rpms 900:steady,2500,4000:on,... ; --name prefix ; --outdir ; writes <prefix>_<mode>_<rpm>.ogg and prints JSON"""
    x = load(a.input)
    t, f, rms, conf = np.load(a.trackfile)
    # octave calibration: harmonic-sum tracking can settle on half (or a third of) the firing frequency when a once-per-rev
    # component is strong (rotors, uneven cylinders). A recording that revs must get near the redline, so scale the track
    # until its loud, confident 98th percentile lands in the top half of the rev range.
    sel = (rms > np.percentile(rms, 35)) & (conf > 0.5)
    p98 = np.percentile(f[sel] * 60 / a.pulses, 98) if sel.any() else a.redline
    scale = 1.0
    for k in (1, 1.5, 2, 3):
        if p98 * k >= 0.55 * a.redline: scale = k; break
    if a.scale: scale = a.scale
    f = f * scale
    print(json.dumps({'p98_rpm': round(float(p98)), 'scale': scale}), flush=True)
    spans = [tuple(map(float, q.split('-'))) for q in a.spans.split(',')] if a.spans else None
    res = []
    for item in a.rpms.split(','):
        r, _, modes = item.partition(':')
        for mode in (modes or 'on+off').split('+'):
            y, mat, h = cut_one(x, t, f, rms, conf, a.pulses, float(r), mode, a.len, a.tol, spans)
            rec = {'rpm': float(r), 'mode': mode, 'material_s': round(mat, 2), 'harm': round(h, 2) if y is not None else 0}
            if y is not None and h >= a.minharm and mat >= 0.25:
                out = os.path.join(a.outdir, f'{a.name}_{mode}_{int(float(r))}.ogg'); write_ogg(y, out); rec['out'] = os.path.basename(out); rec['hz'] = round(float(r) / 60 * a.pulses, 2)
            res.append(rec); print(json.dumps(rec), flush=True)

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd'); ap.add_argument('input')
    ap.add_argument('--pulses', type=float, required=True); ap.add_argument('--idle', type=float, default=900); ap.add_argument('--redline', type=float, default=7500)
    ap.add_argument('--png'); ap.add_argument('--from', dest='frm', type=float, default=0); ap.add_argument('--to', type=float, default=0)
    ap.add_argument('--spans'); ap.add_argument('--rpm', type=float); ap.add_argument('--out'); ap.add_argument('--trackfile')
    ap.add_argument('--mode', default='any'); ap.add_argument('--len', type=float, default=2.0); ap.add_argument('--tol', type=float, default=0.14); ap.add_argument('--minrms', type=float, default=0.08)
    ap.add_argument('--rpms'); ap.add_argument('--name'); ap.add_argument('--outdir'); ap.add_argument('--minharm', type=float, default=2.0); ap.add_argument('--scale', type=float, default=0)
    a = ap.parse_args()
    {'track': cmd_track, 'cut': cmd_cut, 'auto': cmd_auto}[a.cmd](a)
