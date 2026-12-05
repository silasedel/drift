"""[sfx] Spectrogram sheet of rendered WAVs: python3 tools/audio/spec_sheet.py OUT.png a.wav b.wav ...
Each row: 0-10 kHz spectrogram (log frequency axis above 500 Hz is linear here for readability: 0-10 kHz linear) of one file,
its name top-left, white tick lines every second, a dB scale shared by all rows (so rows can be compared by brightness)."""
import sys, subprocess, numpy as np
from PIL import Image, ImageDraw
from scipy.signal import spectrogram
SR = 48000; FMAX = 10000; W = 1100; H = 200
specs = []
for p in sys.argv[2:]:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    f, t, Z = spectrogram(x, SR, nperseg=2048, noverlap=2048 - 384)
    k = f < FMAX; specs.append((p, t, 10 * np.log10(Z[k] + 1e-14)))
hi = max(np.percentile(L, 99.9) for _, _, L in specs); lo = hi - 75
rows = []
for p, t, L in specs:
    v = np.clip((L - lo) / (hi - lo), 0, 1)
    rgb = np.stack([np.clip(v * 2.2 - 0.6, 0, 1), np.clip(v * 1.6 - 0.2, 0, 1) ** 1.5, np.clip(0.4 + v * 1.2 - v * v * 1.5, 0, 1) * (v > 0.05)], -1)
    im = Image.fromarray((rgb[::-1] * 255).astype(np.uint8)).resize((W, H))
    d = ImageDraw.Draw(im); dur = t[-1]
    for s in range(1, int(dur) + 1): xx = int(s / dur * W); d.line([(xx, H - 6), (xx, H)], fill=(255, 255, 255))
    for fk in (2000, 4000, 6000, 8000): yy = int(H - fk / FMAX * H); d.line([(0, yy), (8, yy)], fill=(255, 255, 255)); d.text((10, yy - 6), f'{fk // 1000}k', fill=(200, 200, 200))
    d.rectangle([0, 0, 260, 12], fill=(0, 0, 0)); d.text((2, 0), p.split('/')[-1], fill=(255, 255, 0))
    rows.append(im)
out = Image.new('RGB', (W, (H + 2) * len(rows)), (40, 40, 40))
for i, r in enumerate(rows): out.paste(r, (0, i * (H + 2)))
out.save(sys.argv[1]); print('wrote', sys.argv[1], f'(top {hi:.1f} dB, floor {lo:.1f} dB)')
