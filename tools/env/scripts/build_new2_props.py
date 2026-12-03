#!/usr/bin/env python3
# [new2] The user's newest map models (source-models/incoming/*) and a few library pieces -> game props in public/drift/props/
# (registered by register_new2_props.py into the [new2] block of src/drift/assets.js and manifest.json). One Blender job at a time.
#   python3 build_new2_props.py <scratch dir> [group ...]     groups: jets plane gse arches neon trees (default all)
# Run clean_new2_tex.py <scratch dir> first (the Eclipse livery and the catering truck with their marks painted out).
import sys, os, json, subprocess

TMP = sys.argv[1]; os.makedirs(TMP, exist_ok=True)
WANT = set(sys.argv[2:]) or {'jets', 'plane', 'gse', 'arches', 'neon', 'trees'}
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
S = D + '/tools/env/scripts'; IN = D + '/source-models/incoming'; OUT = D + '/public/drift/props'
LIB = '/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models'
BL = ['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec']

def conv(name, **spec):
    spec = dict(name=name, out=f'{OUT}/{name}.glb', **spec)
    r = subprocess.run(BL + ['-P', f'{S}/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
    print(name, *[l for l in r.stdout.splitlines() if l.startswith(('RESULT', 'CONVERT-ERROR', 'TEX-MISSING', 'ARRANGE-MISS'))][-3:], flush=True)

if 'jets' in WANT:
    # Embraer Phenom 300 (79k tris with a full cabin): the cabin (seats, armrests, pillows, galley, cockpit seats, lav, table)
    # is dropped, the deployed airstair kept; real size (16.2 m span, 15.9 m long; the source is 1.15x), nose to +Z; its plain
    # colours baked to vertex colours: one material, one draw per instance.
    ph = dict(src=f'{IN}/embraer-phenom-300-private-jet-full-interior/source/Embraer Phenom 300 Private Jet (Full Interior).glb',
              drop=r'^(Seat|Armrest|Support|Moveable|Pillow|Component|obj_04|Group#29|Embraer Phenom 300$|G-__55(6419|6482|6392|6401|6410|6446|6428|6437|5573|5582|5591|6464|6473|6455))',
              rotz=90, length=16.2, flatten=True, rough=0.32, metal=0.15, alpha='$^')
    conv('jet_phenom', tris=32000, **ph)
    conv('jet_phenom_lod', tris=8000, **ph)
    # Eclipse 550 (920k tris): the white carpaint shell is a second skin under the livery shell (body_texture, whose faces
    # point inward: drawn double sided), so the carpaint shell, the cabin seats and the panel go; registration painted out.
    ec = dict(src=f'{IN}/eclipse-550-se/source/Eclipse 550 Se.glb', dropmat='^(carpaint|board|plastic_rough_black_plus)$', ds='^body_texture$', alpha='$^',
              texmat={'^body_texture$': {'color': f'{TMP}/eclipse_col.png', 'rough_v': 0.3, 'nonormal': True}},
              mergemat={'^(plastic_rough_grey_plus|metal_rough_plus)$': 'plastic_rough_black', '^(metal_yellow|chrome)$': 'metal_rough', '^light_white$': 'Wwhitepaint'})
    conv('jet_eclipse', tris=24000, maxtex=1024, **ec)
    conv('jet_eclipse_lod', tris=2500, maxtex=512, **ec)

if 'plane' in WANT:
    # single-engine light plane (plane/planedone.fbx, 30k): blue and white, its textures linked by hand; cabin and seats
    # dropped, windows opaque tinted glass; nose to +Z
    pd = f'{IN}/plane/textures'
    pl = dict(src=f'{IN}/plane/source/planedone.fbx.fbx', dropmat='^(interior|seats and stuff)$', rotz=180, alpha='$^',
              texmat={'^Main$': {'color': f'{pd}/Main_Base_Color.jpeg', 'metal': f'{pd}/Main_Metallic.jpg', 'rough_v': 0.4},
                      '^Altbody$': {'color': f'{pd}/Altbody_Base_Color.jpeg', 'rough': f'{pd}/Altbody_Roughness.jpg', 'metal_v': 0.0},
                      '^xtra$': {'color': f'{pd}/xtra_Base_Color.jpeg', 'rough': f'{pd}/xtra_Roughness.jpg', 'metal': f'{pd}/xtra_Metallic.jpg'},
                      '^windows$': {'color_v': [0.05, 0.07, 0.09], 'rough_v': 0.06, 'metal_v': 0.0}})
    conv('plane_light', tris=14000, maxtex=1024, **pl)
    conv('plane_light_lod', tris=3000, maxtex=512, **pl)

if 'gse' in WANT:
    # library: Airport Truck 1 (catering hi-lift truck, 58k; grille badge and maker labels painted out, cab interior dropped)
    # and Baggage Cart 1 (enclosed baggage dolly, 2k)
    at = f'{LIB}/Airport/Airport Truck 1 - Animated Catering Lift Truck'
    conv('gse_catering', src=f'{at}/Airport Truck 1.glb', drop='^(Dashboard|SteeringWheel)', rotz=180, tris=12000, maxtex=1024, alpha='$^',
         texmat={'^Truck$': {'color': f'{TMP}/catering_col.png'}})
    conv('gse_bagcart', src=f'{LIB}/Airport/Baggage Cart 1 - Enclosed Luggage Trolley/Baggage Cart 1.glb', maxtex=512, alpha='$^', rough=0.6, metal=0.1)

if 'arches' in WANT:
    # sandstone arch scans. longbow-arch: the alcove arch with its slickrock slope (119 x 78 m, 49 m high, 180k tris);
    # arsenic-arch: a 26 m cliff face with an arch window (a one-sided shell: drawn double sided, set against a riser).
    # Both face -Y in the source (three.js +Z). Near + far versions.
    lb = dict(src=f'{IN}/longbow-arch/source/unz/model.obj', texdir=f'{IN}/longbow-arch/source/unz', alpha='$^', rough=0.92, metal=0, weld=0.001)
    conv('arch_longbow', tris=45000, maxtex=2048, **lb)
    conv('arch_longbow_lod', tris=9000, maxtex=1024, **lb)
    ar = dict(src=f'{IN}/arsenic-arch/source/unz/Model.obj', texdir=f'{IN}/arsenic-arch/source/unz', dropmat='^Model_untextured$', ds='.', alpha='$^', rough=0.92, metal=0, weld=0.001)
    conv('arch_arsenic', tris=24000, maxtex=2048, **ar)
    conv('arch_arsenic_lod', tris=6000, maxtex=1024, **ar)

if 'neon' in WANT:
    # neon-sign: a projecting blade sign (OPEN on a chili pepper, red / green tubes), 12k -> 2.6k, 1.7 m tall, emission map
    nd = f'{IN}/neon-sign/textures'
    conv('neon_open', src=f'{IN}/neon-sign/source/neon_sign.fbx', newmat=True, height=1.7, tris=2600, maxtex=1024, alpha='$^',
         texmat={'.': {'color': f'{nd}/low_Neon_sign_BaseColor.png', 'emit': f'{nd}/low_Neon_sign_Emissive.png', 'emit_k': 1.0, 'normal': f'{nd}/low_Neon_sign_Normal.png',
                       'rough': f'{nd}/low_Neon_sign_Roughness.png', 'metal': f'{nd}/low_Neon_sign_Metallic.png'}})

if 'trees' in WANT:
    # city-pack-trees-props-and-containers: the broadleaf street trees (its Medium LODs, ~1k tris, alpha-cut leaf cards);
    # the containers (300-tri boxes with stencilled labels) are no better than Harbor Yard's six liveries and are not used
    cp = f'{IN}/city-pack-trees-props-and-containers/source/periphery_sketchfab.glb'
    for name, k in (('city_lime', 'tr_lime_Medium'), ('city_lime_b', 'tr_lime_b_Medium'), ('city_oak', 'tr_oak_Medium'), ('city_oak_b', 'tr_oak_b_Medium')):
        conv(name, src=cp, keep=f'^{k}$', maxtex=1024, alpha='^leaves', ds='^leaves', weld=0)
