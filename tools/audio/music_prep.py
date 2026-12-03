"""Prepare a music track for Drift World.

  python3 tools/audio/music_prep.py IN.(mp3|wav|flac) OUT.ogg [--lufs -16] [--bpm 128] [--min-loop 40]

1. Loudness: two-pass ffmpeg loudnorm to the same integrated loudness for every track (default -16 LUFS, true peak
   -1.5 dBTP), encoded as stereo Ogg Opus at 128 kbps.
2. Loop points: tempo from the autocorrelation of the onset envelope (or --bpm), then every bar-aligned pair
   (start, start + n bars) is scored by how alike the audio is just after the two points (normalized cross-correlation
   of the next 1.5 s, low band and full band), refined to the sample. The longest loop among the best-matching ones
   wins. Prints JSON {loopStart, loopEnd, bpm, bars, score} measured on the decoded OUT file (what the browser plays).
"""
import argparse, json, re, subprocess, sys
import numpy as np

SR = 48000

def run(cmd): return subprocess.run(cmd, capture_output=True, text=True, check=True)

def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)

def encode(inp, out, lufs):
    m = run(['ffmpeg', '-hide_banner', '-i', inp, '-af', f'loudnorm=I={lufs}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-']).stderr
    j = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
    af = (f"loudnorm=I={lufs}:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}"
          f":measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    run(['ffmpeg', '-v', 'error', '-y', '-i', inp, '-vn', '-af', af, '-ar', str(SR), '-ac', '2', '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on', out])
    return j

def tempo(x):
    hop = 480; n = 2048; w = np.hanning(n)
    fr = np.array([np.abs(np.fft.rfft(x[i:i + n] * w)) for i in range(0, len(x) - n, hop)])
    flux = np.maximum(0, np.diff(np.log1p(fr * 10), axis=0)).sum(1); flux -= flux.mean()
    fps = SR / hop; N = len(flux); f = np.maximum(flux, 0)
    # every tempo is scored by its best-phase beat grid over the whole track: a slightly wrong tempo drifts off the beats
    best, bpm = -1, 120
    for b in np.arange(70, 180.01, 0.1):
        beat = 60 / b * fps; k = np.arange(0, (N - 1) / beat - 1)
        ph = np.arange(0, beat, 1.0)
        idx = np.round(ph[:, None] + k[None, :] * beat).astype(int)
        sc = f[idx].mean(1).max()
        if sc > best + 1e-9: best, bpm = sc, b
    # prefer the 100-160 BPM octave when half/double scores nearly as well
    for m in (2, 0.5):
        b2 = bpm * m
        if 95 <= b2 <= 165 and not (95 <= bpm <= 165):
            bpm = b2
    return bpm, flux, fps

def onset_phase(flux, fps, bpm):
    beat = 60 / bpm; ph = np.arange(0, beat, 0.005)
    sc = [np.sum(np.interp(np.arange(p, len(flux) / fps, beat), np.arange(len(flux)) / fps, flux)) for p in ph]
    return ph[int(np.argmax(sc))]

def sim(x, a, b, n):
    u, v = x[a:a + n], x[b:b + n]
    if len(u) < n or len(v) < n: return -1
    return float(np.dot(u, v) / (np.linalg.norm(u) * np.linalg.norm(v) + 1e-9))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('inp'); ap.add_argument('out')
    ap.add_argument('--lufs', type=float, default=-16); ap.add_argument('--bpm', type=float); ap.add_argument('--min-loop', type=float, default=40)
    ap.add_argument('--no-encode', action='store_true')
    a = ap.parse_args()
    if not a.no_encode: encode(a.inp, a.out, a.lufs)
    x = decode(a.inp if a.no_encode else a.out)
    bpm, flux, fps = tempo(x)
    if a.bpm: bpm = a.bpm
    bar = 4 * 60 / bpm; ph = onset_phase(flux, fps, bpm)
    dur = len(x) / SR; n = int(1.5 * SR)
    from scipy.signal import butter, sosfilt
    lo = sosfilt(butter(4, 250, 'low', fs=SR, output='sos'), x)
    starts = np.arange(ph, min(dur * 0.5, 90), bar)
    cands = []
    for s0 in starts:
        for k in range(int(a.min_loop / bar), int((dur - s0 - 2) / bar) + 1):
            e0 = s0 + k * bar; A, B = int(s0 * SR), int(e0 * SR)
            sc = 0.5 * sim(x, A, B, n) + 0.5 * sim(lo, A, B, n)
            cands.append((sc, k, s0, e0))
    cands.sort(reverse=True)
    top = cands[0][0]
    pick = max([c for c in cands if c[0] > top - 0.03], key=lambda c: c[1])
    sc, k, s0, e0 = pick
    # sample refine: shift the end within +-12 ms for the best match with the start
    A = int(s0 * SR); bestd, bests = 0, -2
    for d in range(-int(0.012 * SR), int(0.012 * SR) + 1, 4):
        v = sim(x, A, int(e0 * SR) + d, int(0.2 * SR))
        if v > bests: bests, bestd = v, d
    e0 = (int(e0 * SR) + bestd) / SR
    print(json.dumps({'file': a.out, 'bpm': round(bpm, 2), 'bars': int(k), 'loopStart': round(s0, 4), 'loopEnd': round(e0, 4), 'score': round(sc, 3), 'seam': round(bests, 3), 'dur': round(dur, 2)}))
