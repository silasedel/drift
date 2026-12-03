#!/usr/bin/env python3
# [new2] Paint real registrations / brand marks out of the new airfield textures (each box filled with the median colour of a
# 6 px ring round it), at the size the game uses (2048):
#   python3 -I clean_new2_tex.py <scratch dir>   -> <scratch>/eclipse_col.png, <scratch>/catering_col.png
import sys, os
from PIL import Image
import numpy as np
Image.MAX_IMAGE_PIXELS = None
TMP = sys.argv[1]; os.makedirs(TMP, exist_ok=True)
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
LIB = '/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models/Airport'

def clean(src, out, boxes, size=2048):
    im = Image.open(src); mode = 'RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB'
    a = np.asarray(im.convert(mode).resize((size, size), Image.LANCZOS)).copy()
    for x0, y0, x1, y1 in boxes:
        r = 6; ring = np.concatenate([a[max(0, y0 - r):y0, x0:x1].reshape(-1, a.shape[2]), a[y1:y1 + r, x0:x1].reshape(-1, a.shape[2]),
                                      a[y0:y1, max(0, x0 - r):x0].reshape(-1, a.shape[2]), a[y0:y1, x1:x1 + r].reshape(-1, a.shape[2])])
        a[y0:y1, x0:x1] = np.median(ring, axis=0).astype(a.dtype)
    Image.fromarray(a, mode).save(out); print('cleaned', out, len(boxes), 'boxes')

# Eclipse 550 livery: the registration (N...AD) on both sides of the rear fuselage
clean(f'{D}/source-models/incoming/eclipse-550-se/textures/Eclipse5_1.png', f'{TMP}/eclipse_col.png',
      [(80, 290, 345, 355), (950, 738, 1256, 816)])
# catering truck (library Airport Truck 1): grille badge, refrigeration-unit maker label, body-builder stickers
clean(f'{LIB}/Airport Truck 1 - Animated Catering Lift Truck/textures/Truck Color.png', f'{TMP}/catering_col.png',
      [(282, 1286, 378, 1322), (776, 1488, 888, 1518), (782, 1514, 822, 1536), (244, 1784, 300, 1804), (768, 1950, 820, 1970), (844, 1946, 888, 1964), (976, 1946, 1018, 1964)])
