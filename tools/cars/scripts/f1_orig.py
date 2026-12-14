# [car3] The 2011 Formula 1 car's own textures, logos and all (the sponsor livery, tire and rim lettering, the cockpit
# sticker), flipped into the orientation of the images packed in rb7.glb (the archive's textures/ PNGs are stored upside
# down, see f1_livery.py) and sized for prep.py's `tex` overrides (it does not rescale them).
#   python3 -P f1_orig.py <source textures dir> <out dir>
# f1o_body.png is the whole body atlas: the painted panels take the garage paint through the manifest paintKey (the team's
# navy texels become the chosen color, every logo, number and name keeps its own colors), carbon and metal parts their own texels.
import os, sys
from PIL import Image
SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
for n, name, size in (('13', 'f1o_body', 2048), ('3', 'f1o_tire', 1024), ('1', 'f1o_rims', 512), ('2', 'f1o_generic', 2048), ('17', 'f1o_cockpit', 256)):
    im = Image.open(os.path.join(SRC, 'gltf_embedded_%s.png' % n)).convert('RGB').transpose(Image.FLIP_TOP_BOTTOM)
    if max(im.size) > size: im = im.resize((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.png'), optimize=True); print(name, im.size)
