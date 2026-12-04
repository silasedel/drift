# the racer's normal maps without the embossed lettering and logos (the jacket's wings and slogans, the trousers' badge):
# blurred so only the panels, seams' bulges and folds stay, then renormalized. The colors are plain material colors in
# driver.js (no printed graphics at all).
#   python3 tools/driver/racer_textures.py source-models/incoming/race-driver/textures public/drift/driver
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
src, out = sys.argv[1], sys.argv[2]
for name, f, sig, size in [('racer_top_n', 'outfit-racing-02-v2-m-top-N.jpeg', 3.2, 512), ('racer_bottom_n', 'outfit-racing-02-v2-m-bottom-N.jpeg', 2.4, 512),
                           ('racer_shoe_n', 'outfit-racing-02-v2-m-footwear-N.jpeg', 1.2, 512), ('racer_glove_n', 'body-athletic-m-N.jpeg', 0.8, 512)]:
    a = np.asarray(Image.open(f'{src}/{f}').convert('RGB').resize((size, size), Image.LANCZOS)).astype(np.float32) / 255 * 2 - 1
    for c in range(3): a[..., c] = nd.gaussian_filter(a[..., c], sig)
    a[..., 2] = np.maximum(a[..., 2], 0.2)
    a /= np.linalg.norm(a, axis=-1, keepdims=True) + 1e-6
    Image.fromarray(((a * 0.5 + 0.5) * 255 + 0.5).clip(0, 255).astype(np.uint8)).save(f'{out}/{name}.jpg', quality=90)
    print(name)
