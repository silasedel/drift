"""Spectrogram contact sheet of engine loops: python3 tools/audio/loop_sheet.py OUT.png a.ogg b.ogg ...
Each row: 0-2.5 kHz spectrogram of one loop played twice (so the seam is in the middle), name on the left."""
import sys, subprocess, numpy as np
from PIL import Image, ImageDraw
from scipy.signal import spectrogram
SR = 48000
rows = []
for p in sys.argv[2:]:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64); x = np.concatenate([x, x])
    f, t, Z = spectrogram(x, SR, nperseg=4096, noverlap=4096 - 480)
    k = f < 2500; L = 10 * np.log10(Z[k] + 1e-12); lo, hi = np.percentile(L, 50), np.percentile(L, 99.8)
    im = Image.fromarray((np.clip((L - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8)[::-1]).resize((700, 110)).convert('RGB')
    d = ImageDraw.Draw(im); d.rectangle([0, 0, 150, 12], fill=(0, 0, 0)); d.text((2, 0), p.split('/')[-1], fill=(255, 255, 0)); d.line([(350, 0), (350, 110)], fill=(255, 0, 0))
    rows.append(im)
out = Image.new('RGB', (700, 112 * len(rows)))
for i, r in enumerate(rows): out.paste(r, (0, i * 112))
out.save(sys.argv[1])
