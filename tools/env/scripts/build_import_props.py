#!/usr/bin/env python3
# [imp] The user's December model downloads (source-models/incoming/*) -> game props in public/drift/props/ (registered in
# src/drift/assets.js, the [imp] block after the generated tables). Runs Blender one job at a time: nice -n 15 blender -b -t 2.
#   python3 -I build_import_props.py <scratch dir> [group ...]     groups: signs ships bollard cacti juniper sage (default all)
# Each prop prints its RESULT line from conv.py (size in three.js axes, tris, bytes).
import sys, os, json, subprocess, glob

TMP = sys.argv[1]; os.makedirs(TMP, exist_ok=True)
WANT = set(sys.argv[2:]) or {'signs', 'ships', 'bollard', 'cacti', 'juniper', 'sage'}
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
S = D + '/tools/env/scripts'; IN = D + '/source-models/incoming'; OUT = D + '/public/drift/props'
BL = ['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec']

def blender(script, *args):
    r = subprocess.run(BL + ['-P', f'{S}/{script}', '--', *args], capture_output=True, text=True)
    return r.stdout.splitlines()
def conv(name, **spec):
    spec = dict(name=name, out=f'{OUT}/{name}.glb', **spec)
    lines = blender('conv.py', json.dumps(spec))
    print(name, *[l for l in lines if l.startswith(('RESULT', 'CONVERT-ERROR', 'TEX-MISSING', 'ARRANGE-MISS'))][-3:], flush=True)

# ---- Japanese road signs (japanese-road-signs-28-road-signs-and-more): the pack is one FBX with the signs on a grid. Each
# 7.4k-tri round plate is planar-dissolved first (prep_decimate.py), then one sign assembly (plate, 2.5 m pole, clamps) is
# cut out by its grid cell. The plates' alpha links (a second copy of the face image) made the faces punch through: dropped.
if 'signs' in WANT:
    prep = f'{TMP}/jp_prep.blend'
    if not os.path.exists(prep):
        blender('prep_decimate.py', f'{IN}/japanese-road-signs-28-road-signs-and-more/source/Japanese_Road Signs_Pack.fbx', prep,
                json.dumps({'^(base|Base)': 160, 'Mirroir': 700, 'Poteau': 1200, '.': 120}), '1.0')
    for name, x, y, drop in (('jp_speed40', -4.9, 0, None), ('jp_speed50', -4.9, -1, None), ('jp_speed60', -4.9, -2, None),
                             ('jp_noentry', -3.7, -1, None), ('jp_stop', 0, -1, None), ('jp_slow', 0, 0, 'Text_Sign')):
        conv(name, src=prep, box=[x - 0.4, y - 0.5, -1, x + 0.4, y + 0.3, 6], drop=drop, maxtex=1024, alpha='$^', pivot_pole=True, mergemat={'^Fix': 'Support'})   # clamps share the pole's metal: 2 draws

# ---- saguaros (realistic-hd-saguaro-cactus-*): the LOD2 meshes (2-2.6k tris of ribbed stem; LOD0/1 are 0.1-1.6 M), real
# heights 2.4-8 m, flower crowns dropped (they bloom for a few weeks in May). Bark colour + normal maps at 1K.
SAGS = (('sag_a', 530, 'Standard mat 100'), ('sag_b', 2030, 'Standard no flower mat 100'), ('sag_c', 2930, 'Western no flower mat 75'),
        ('sag_d', 1930, 'Standard no flower mat 75'), ('sag_e', 1430, 'Western mat 75'), ('sag_f', 2730, 'Western no flower mat 25'),
        ('sag_g', 730, 'Totem mat 25'))
if 'cacti' in WANT:
    for name, n, v in SAGS:
        dd = f'{IN}/realistic-hd-saguaro-cactus-{n}/source/unz/zzz_LODs/LOD2'
        tm = {}
        for col in glob.glob(dd + '/*bark_0?_LOD2_Color.png'):
            k = col.split('_Carnegiea_gigantea_bark_')[1][:2]
            tm[f'bark 0?{int(k)}$'] = {'color': col, 'normal': col.replace('_LOD2_Color', '_n2_LOD2_Normal').replace(f'bark_{k}_LOD2', f'bark_{k}_n2_LOD2'), 'rough_v': 0.62, 'metal_v': 0}
        conv(name, src=glob.glob(dd + '/*.fbx')[0], texdir=dd, texmat=tm, dropmat='(?i)petal|flower|stamen|stigma|sepal|spine', alpha='$^', maxtex=1024, smooth=60, weld=0.0005)
    # two smaller cacti: a young two-armed saguaro (Cactus.glb, 30k -> 2.5k) and a chunky columnar one (Meshy, 22k -> 3k)
    conv('cactus_young', src=f'{IN}/cactus/source/Cactus.glb', height=2.6, tris=2600, maxtex=1024, alpha='$^', rough=0.6, metal=0)
    conv('cactus_organ', src=f'{IN}/realistic-saguaro-cactus-1-3d-model-free/source/Meshy_AI_Desert_Sentinel_1112063038_texture_glb.glb', height=2.3, tris=3000, maxtex=1024, alpha='$^', rough=0.62, metal=0)

# ---- juniper (juniper/, Tree IT ASCII FBX 6.1): read by fbx6_to_obj.py; the columnar crown squashed into the broad, low
# shape of a Utah juniper; branch cards alpha-tested with the pack's own alpha map
if 'juniper' in WANT:
    jd = f'{IN}/juniper/source/unz/juniper'
    subprocess.run(['python3', '-I', f'{S}/fbx6_to_obj.py', f'{jd}/juniper.fbx', f'{TMP}/juniper.obj'], check=True)
    conv('juniper', src=f'{TMP}/juniper.obj', texdir=jd, nonuniform=[2.4, 2.4, 1.0], height=3.8, maxtex=512,
         texmat={'^leaves': {'color': f'{jd}/juniper branch.png', 'alpha': f'{jd}/juniper branch_alpha.png', 'normal': f'{jd}/juniper branch_Normal.png', 'rough_v': 0.8, 'metal_v': 0},
                 '^bark': {'color': f'{jd}/bark05.png', 'normal': f'{jd}/bark05_normal.png', 'rough_v': 0.9, 'metal_v': 0}},
         alpha='^leaves', ds='^leaves', weld=0)

# ---- big sagebrush clump (dried-sagebrush/): four of the 280-tri sprigs, leaned out and turned, into one ~1 m bush
if 'sage' in WANT:
    arr = [{'keep': 'dried sagebrush', 'pos': [0, 0, 0], 'rot': [0, 0, 0], 'scale': 1.0}]
    for k, (dx, dy, lx, ly, rz, sc) in enumerate(((0.12, 0.02, 14, 4, 40, 0.92), (-0.1, 0.08, -10, 12, 150, 0.85), (0.02, -0.12, 6, -16, 260, 0.95))):
        arr.append({'keep': 'dried sagebrush', 'pos': [dx, dy, 0], 'rot': [lx, ly, rz], 'scale': sc})
    conv('rr_sagebrush', src=f'{IN}/dried-sagebrush/source/dried sagebrush.blend', arrange=arr, height=1.05, maxtex=1024, alpha='.', ds='.', weld=0)

# ---- steel safety bollard (industrial-traffic-barrier-pole-game-ready): 4K PBR -> 1K
if 'bollard' in WANT:
    bd = f'{IN}/industrial-traffic-barrier-pole-game-ready/textures'
    conv('bollard_steel', src=f'{IN}/industrial-traffic-barrier-pole-game-ready/source/unz/SM_IndustrialTrafficBarrierPole.fbx', maxtex=1024, alpha='$^',
         texmat={'.': {'color': f'{bd}/T_IndustrialTrafficBarrierPole_BaseColor.png', 'normal': f'{bd}/T_IndustrialTrafficBarrierPole_Normal.png',
                       'rough': f'{bd}/T_IndustrialTrafficBarrierPole_Roughness.png', 'metal': f'{bd}/T_IndustrialTrafficBarrierPole_Metallic.png'}})

# ---- ships. cargo-ship-09 (2.9 M tris, OBJ) -> a 180 m feeder container ship moored at the quay: the modelled deck cargo
# (12 container materials with stencilled codes) is dropped, the game stacks its own container_q liveries in the hold; the beam
# is narrowed to a plausible 29 m and the hull depth to ~22 m (the model is stubby); 33 materials merged to 8 (rust plate, hull, glass, lifeboat red, ...);
# decimated to 60k (near) and 14k (far, ship_container_lod). Bow toward +Z, origin at the keel (waterline ~13 m up).
# cargo-ship-v2-pbr (7.4k tris, 2K PBR) -> a 95 m rusty general-cargo coaster riding at anchor offshore.
if 'ships' in WANT:
    s9 = f'{IN}/cargo-ship-09/source/unz/Cargo Ship 09/Cargo Ship 09.obj'
    base = dict(src=s9, dropmat=r'acmat_(1[1-9])$', alpha='$^', ds='.',   # double sided: half the hull plates face inward in the source
                length=180, rotz=90, nonuniform=[0.8, 1, 0.72], rough=0.7, metal=0.2,
                mergemat={r'acmat_(0|2|3|4|5|7|10|22|25|26|27|28|32)$': 'acmat_24', r'acmat_(29|30)$': 'acmat_21', r'acmat_31$': 'acmat_8'})
    conv('ship_container', tris=60000, maxtex=1024, **base)
    conv('ship_container_lod', tris=14000, maxtex=512, **base)
    td = f'{IN}/cargo-ship-v2-pbr/textures'
    conv('ship_coaster', src=f'{IN}/cargo-ship-v2-pbr/source/Mesh.fbx', length=95, rotz=90, maxtex=512, alpha='$^', rough=0.75, metal=0.15,
         texmat={'^09': {'color': f'{td}/Details_diffuse.tga.png', 'normal': f'{td}/Details_n.png'}, '^07': {'color': f'{td}/Bottom_diffuse1.png', 'normal': f'{td}/Bottom_n3.png'},
                 '^08': {'color': f'{td}/Сabins_diffuse.tga.png', 'normal': f'{td}/Сabins_n2.png'}, '^wire': {'color': f'{td}/Area_diffuse.tga.png', 'normal': f'{td}/Area_n.png'},
                 '^(02|15)': {'color_v': [0.35, 0.33, 0.3]}},
         mergemat={'^(02|15)': '08 - Default'})
