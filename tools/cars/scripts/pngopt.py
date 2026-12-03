# pngopt.py <file.png>: re-save with maximum zlib compression (Blender writes scaled textures nearly uncompressed)
import sys
from PIL import Image
p = sys.argv[1]
im = Image.open(p); im.load()
if im.mode == 'RGBA' and im.getextrema()[3][0] == 255: im = im.convert('RGB')     # opaque: drop the alpha channel
im.save(p, optimize=True, compress_level=9)
