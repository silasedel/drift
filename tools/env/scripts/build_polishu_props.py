#!/usr/bin/env python3
# [polishU] Library models for the older-map polish pass (The Lot, Airfield, Harbor Yard, Night City) -> public/drift/props/.
# Registered by hand in the [polishU] block of src/drift/assets.js. One Blender job at a time (nice, 2 threads).
#   python3 -I build_polishu_props.py [group ...]     groups: tower semi (default all)
import sys, os, json, subprocess

WANT = set(sys.argv[1:]) or {'tower', 'semi'}
D = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
S = D + '/tools/env/scripts'; OUT = D + '/public/drift/props'
LIB = '/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models'
BL = ['nice', '-n', '15', 'blender', '-b', '-t', '2', '--factory-startup', '--disable-autoexec']

def conv(name, **spec):
    spec = dict(name=name, out=f'{OUT}/{name}.glb', **spec)
    r = subprocess.run(BL + ['-P', f'{S}/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
    print(name, *[l for l in r.stdout.splitlines() if l.startswith(('RESULT', 'CONVERT-ERROR', 'TEX-MISSING', 'ARRANGE-MISS'))][-3:], flush=True)

if 'tower' in WANT:
    # Control Tower 2 (concrete shaft, glass cab, gallery rails, antennas): a small regional tower, 24 m to the cab roof;
    # replaces the Airfield's box-built tower
    conv('af_tower', src=f'{LIB}/Airport/Control Tower 2 - Concrete Shaft Tower With Glass Cab/Control Tower 2.glb', height=24, maxtex=1024, alpha='$^')

if 'semi' in WANT:
    # Truck 5 (long-nose semi tractor): Harbor Yard's container trucks in the yard behind the stacks, nose to +Z, 7.2 m long
    conv('hb_semi', src=f'{LIB}/Cars/Trucks/Truck 5 - Long-Nose Semi Tractor/Truck 5.fbx', length=7.2, rotz=0, tris=16000, maxtex=1024, alpha='$^', rough=0.45, metal=0.3)
