import json, shutil, glob, os, re, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = "/Users/silasedel/Library/Application Support/Claude/scratch-workspaces/a2432c3f-704a-48a2-8201-54e53d82f100/f0a1068f-9464-4c58-b7e3-43eb8e799611/scratch-2026-12-01-8f04da"
dst = P + '/public/drift/tex'; os.makedirs(dst, exist_ok=True)
meta = json.load(open(W + '/out/tex/_meta.json'))
for f in glob.glob(W + '/out/tex/*.jpg') + glob.glob(W + '/out/tex/*.png') + glob.glob(W + '/out/tex/*.webp'): shutil.copy2(f, dst)
lines = []
for k, v in meta.items():
    extra = ', mask: true' if v.get('mask') else ''
    lines.append(f"  {k}: {{ tile: {v['tile']:g}, px: {v['size']}{extra} }},   // {v['note']}")
js = P + '/src/drift/assets.js'; s = open(js).read()
s = re.sub(r"/\*TEX-BEGIN\*/.*?/\*TEX-END\*/", lambda m: "/*TEX-BEGIN*/\n" + "\n".join(lines) + "\n  /*TEX-END*/", s, flags=re.S)
cells = {'strip_a': (22,14,1018,355,0.38), 'strip_b': (25,415,1019,696,0.32), 'strip_c': (31,708,1004,1040,0.36),
         'clump_a': (1152,23,1459,423,0.55), 'clump_b': (1620,26,1982,423,0.55), 'clump_c': (1060,541,1318,1005,0.7), 'clump_d': (1406,554,1673,1006,0.7), 'clump_e': (1727,537,2026,1006,0.7),
         'weed_a': (13,1284,329,1594,0.3), 'weed_b': (352,1235,683,1594,0.32), 'weed_c': (737,1255,1018,1594,0.3), 'weed_d': (689,1663,1006,2020,0.32),
         'blade_a': (1094,1061,1159,2013,0.5), 'blade_b': (1280,1047,1366,2044,0.5), 'blade_c': (1484,1034,1551,2042,0.5), 'blade_d': (1691,1050,1752,2043,0.5), 'blade_e': (1897,1068,1950,1990,0.5)}
cl = []
for k, (x0, y0, x1, y1, h) in cells.items():
    cl.append(f"  {k}: {{ uv: [{x0/2048:.4f}, {1-y1/2048:.4f}, {x1/2048:.4f}, {1-y0/2048:.4f}], aspect: {(x1-x0)/(y1-y0):.3f}, height: {h} }},")
s = re.sub(r"/\*CARDS-BEGIN\*/.*?/\*CARDS-END\*/", lambda m: "/*CARDS-BEGIN*/\n" + "\n".join(cl) + "\n  /*CARDS-END*/", s, flags=re.S)
open(js, 'w').write(s)
src = ["FULL LOCK environment textures. <name>_col.jpg albedo (sRGB), <name>_nrm.jpg OpenGL normal (+Y up), <name>_arm.jpg (R AO, G roughness, B metalness).",
       "All derived from the user's Southline library (Models/ = the user's own downloads, public/assets/city/pbr = Poly Haven CC0)",
       "or generated in code; built by the env-asset pipeline (texlib.py / build_tex.py). tile = metres one repeat was authored for.", ""]
for k, v in meta.items(): src.append(f"{k:14s} {v['size']}px  tile {v['tile']:g} m  <- {v['source']}" + (f"  [{v['note']}]" if v['note'] else ''))
src.append("grass_cards.webp  2048 RGBA atlas (strips / clumps / weeds / blades; cells in src/drift/assets.js GRASS_CARDS) <- Southline ground/grass_cards.png (Models/Textures/Grass Cards 1-4)")
open(dst + '/SOURCES.txt', 'w').write("\n".join(src) + "\n")
print('published', len(meta), 'sets')
