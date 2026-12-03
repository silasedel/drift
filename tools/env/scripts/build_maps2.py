#!/usr/bin/env python3
# Harbor Yard / Night City library conversions (2026-12 rework). Runs conv.py on each spec, writes out/props/<name>.glb,
# copies it to public/drift/props and registers it in manifest.json and the inlined PROPS table in src/drift/assets.js.
#   python3 tools/env/scripts/build_maps2.py [name-regex] [--force]
import json, os, re, subprocess, sys, shutil
from concurrent.futures import ThreadPoolExecutor
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ROOT = os.path.dirname(os.path.dirname(W))
B = '/Applications/Blender.app/Contents/MacOS/Blender'; O = W + '/out/props'; os.makedirs(O, exist_ok=True)
M = "/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models/"
CARS = "/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/public/assets/vehicles/cars/"
LIB = 'Southline Models library (user-licensed)'
def bld(name, path, tris, **k): return dict(name=name, src=M + path, tris=tris, maxtex=k.pop('maxtex', 1024), tags=['city', 'building'], credit=path.split('/')[1] + ' - ' + LIB, **k)
S6 = M + "Signs/Sign Set 6 - Road Sign Collection/Sign Set 6.glb"
def sign(name, obj): return dict(name=name, src=S6, keep='^' + obj.replace('.', r'\.') + '$', height=2.9, tris=400, maxtex=512, tags=['city', 'sign'], credit='Sign Set 6 - ' + LIB)
# parked cars (car_suv, car_van, car_sedan, car_sedan2, car_hatch) are built by make_parked_car.py from the Southline web cars
P1 = M + "Prop Packs/Street Props Pack 1 - Bus Stop Benches Bins Mailbox Dumpster And Manholes/Street Props Pack 1.glb"
P2 = M + "Prop Packs/Street Props Pack 2 - Town Square Signs Subway Entrance Parking Valet And Kiosks/Street Props Pack 2.glb"
def fu(name, src, keep, tris, **k): return dict(name=name, src=src, keep=keep, tris=tris, maxtex=k.pop('maxtex', 512), tags=['city', 'street'], credit=('Street Props Pack 1' if src == P1 else 'Street Props Pack 2') + ' - ' + LIB, **k)
SPECS = [
 fu('fu_trashcan', P1, r'^TrashCanCap$', 1500), fu('fu_trashsmall', P1, r'^TrashCommercial$', 1200),
 fu('fu_bench', P1, r'^ParkBenchLong$', 2000), fu('fu_stormdrain', P1, r'^StormDrain$', 600),
 fu('fu_dumpster', P1, r'^(Dumpster|LidLeft|LidRight)$', 2400),
 fu('fu_kiosk', P2, r'^information$', 1400), fu('fu_bench2', P2, r'^bench_double$', 1800),
 fu('fu_clock', P2, r'^clock$', 2000), fu('fu_subway', P2, r'^subway$', 5000, maxtex=1024), fu('fu_planter', P2, r'^planter$', 162), fu('fu_parking', P2, r'^public_parking$', 98),
 dict(name='fu_pole', src=M + 'Utility Poles/Utility Pole 1 - Utility Pole With Crossarms (2K textures)/source/Utility Pole.fbx', height=11.5, tris=1600, maxtex=1024, tags=['city', 'street'], credit='Utility Pole 1 - ' + LIB),
 dict(name='fu_mailbox', src=M + 'Mailboxes/Mailbox 3 - Grey Street Drop Mailbox/Mailbox 3.fbx', height=1.25, tris=1500, maxtex=512, tags=['city', 'street'], credit='Mailbox 3 - ' + LIB),
 bld('bld_sf1', 'Storefronts/Storefront 1 - Blue-Gray Two-Story Bookshop Front With Hanging Signs/Storefront 1.glb', 6000),
 bld('bld_b23', 'Buildings/Building 23 - Green Stucco Five-Story Apartment With Orange Base/Building 23.glb', 12000),
 sign('sg_stop', 'Cube.080'), sign('sg_speed', 'Cube.054'), sign('sg_oneway', 'Cube.089'), sign('sg_noparking', 'Cube.044'), sign('sg_donotenter', 'Cube.049'),
 sign('sg_nouturn', 'Cube.063'), sign('sg_signal', 'Cube.069'), sign('sg_pedestrian', 'Cube.076'), sign('sg_slow', 'Cube.065'), sign('sg_chevron', 'Cube.055'),
 dict(name="st_dockbollard", src=M + "Bollards/Bollard 1 - Rusty Cast-Iron Dock Bollard/Bollard 1.blend", height=0.62, tris=2000, maxtex=512, tags=["harbor"], credit="Bollard 1 - " + LIB),
 bld('bld_off4', "Office Buildings/Office Building 4 - Seven-Story Dark Grid Block With Roof Plant Boxes/Office Building 4.glb", 2100),
 bld('bld_off5', "Office Buildings/Office Building 5 - Angular Dark Office Block With Shop Strip Base/Office Building 5.glb", 1800),
 bld('bld_off6', "Office Buildings/Office Building 6 - Tall Stepped Dark Mid-Rise With Curved Corner/Office Building 6.glb", 2000),
 bld('bld_off9', "Office Buildings/Office Building 9 - Cheap Four-Story Glass Strip Office/Office Building 9.glb", 200),
 bld('bld_off7', "Office Buildings/Office Building 7 - Black Glass Fourteen-Story With Light Podium And Plaza Slab/Office Building 7.glb", 9100),
 bld('bld_off11', "Office Buildings/Office Building 11 - Stepped Art Deco Stripe Tower/Office Building 11.glb", 4000),
 bld('bld_b28', "Buildings/Building 28 - Dark Grimy Brick Two-Story Fire Station With Roof Units/Building 28.glb", 3800),
 bld('bld_b18', "Buildings/Building 18 - Weathered Concrete High-Rise On Round Base/Building 18.glb", 4100),
 bld('bld_sf6', "Storefronts/Storefront 6 - Small Brick Gun Shop With Barred Windows And Roof Units/Storefront 6.glb", 3200),
 dict(name='st_lamp', src=M + "Street Lamps/Street Lamp Set 1 - Eight Black Cast Pole Lamps/Street Lamp Set 1.glb", keep=r'^polySurface69$', height=6.2, tris=1500, maxtex=512, tags=['city', 'lamp'], credit='Street Lamp Set 1 - ' + LIB),
 dict(name='st_lamp2', src=M + "Street Lamps/Street Lamp Set 1 - Eight Black Cast Pole Lamps/Street Lamp Set 1.glb", keep=r'^polySurface60$', height=6.2, tris=1300, maxtex=512, tags=['city', 'lamp'], credit='Street Lamp Set 1 - ' + LIB),
 dict(name='st_signal', src=M + "Traffic Lights/Traffic Light 1 - Vintage Signal Poles/Traffic Light 1.glb", box=[-11.5, -11.5, -1, -3.5, -3.5, 12], tris=6000, maxtex=512, tags=['city'], credit='Traffic Light 1 - ' + LIB),
 dict(name='st_hydrant', src=M + "Fire Hydrants/Fire Hydrant 1 - Worn Yellow Hydrant With Blue Top/Fire Hydrant 1.glb", height=0.78, tris=1200, maxtex=512, tags=['city'], credit='Fire Hydrant 1 - ' + LIB),
 dict(name='st_meter', src=M + "Parking Meters/Parking Meter 2 - Plain Grey Street Meter/Parking Meter 2.glb", height=1.45, tris=1400, maxtex=512, tags=['city'], credit='Parking Meter 2 - ' + LIB),
 dict(name='st_shelter', src=M + "Bus Shelters/Bus Shelter 2 - Modern Long Glass Bus Shelter/Bus Shelter 2.glb", tris=2800, maxtex=1024, tags=['city'], credit='Bus Shelter 2 - ' + LIB),
 dict(name='st_manhole', src=M + "Sewer Grates/Manhole 4 - Embossed Water-Utility Round Cover/Manhole 4.glb", tris=500, maxtex=512, tags=['city'], credit='Manhole 4 - ' + LIB),
 dict(name='st_barricade', src=M + "Signs/Sign Set 7 - Road Closed Barricade/Sign Set 7.glb", height=1.55, tris=2500, maxtex=1024, tags=['city', 'barrier'], credit='Sign Set 7 - ' + LIB),
]
rx = next((a for a in sys.argv[1:] if not a.startswith('--')), '.'); force = '--force' in sys.argv
def run(sp):
    name = sp['name']
    if not re.search(rx, name): return None
    out = f'{O}/{name}.glb'
    if os.path.exists(out) and not force: return 'skip ' + name
    spec = {k: v for k, v in sp.items() if k not in ('tags', 'credit')}; spec['out'] = out
    r = subprocess.run([B, '-b', '--factory-startup', '--disable-autoexec', '-P', W + '/scripts/conv.py', '--', json.dumps(spec)], capture_output=True, text=True)
    res = [l for l in r.stdout.splitlines() if l.startswith('RESULT ')]
    if not res: return f'FAIL {name}\n' + '\n'.join((r.stdout + r.stderr).splitlines()[-10:])
    d = json.loads(res[0][7:]); d.update({'tags': sp['tags'], 'credit': sp['credit']}); json.dump(d, open(f'{O}/{name}.json', 'w'))
    return f"ok {name:14s} size {d['size']} tris {d['tris0']}->{d['tris']} {d['bytes']/1e6:.2f}MB"
with ThreadPoolExecutor(4) as ex:
    for r in ex.map(run, SPECS):
        if r: print(r, flush=True)
# publish + register
man = json.load(open(ROOT + '/public/drift/props/manifest.json')); js = open(ROOT + '/src/drift/assets.js').read()
for sp in SPECS:
    n = sp['name']; f = f'{O}/{n}.json'
    if not os.path.exists(f): continue
    d = json.load(open(f)); shutil.copy2(f'{O}/{n}.glb', ROOT + '/public/drift/props/')
    e = {'name': n, 'size': [round(x, 2) for x in d['size']], 'tris': d['tris'], 'tags': d['tags'], 'kb': round(d['bytes'] / 1024), 'credit': d['credit']}
    if d.get('alpha'): e['alpha'] = 'test'
    man['props'] = [p for p in man['props'] if p['name'] != n] + [{**e, 'origin': 'ground-centre'}]
    line = '  ' + json.dumps(e, separators=(', ', ': ')) + ','
    js = re.sub(r'\n  \{"name": "' + n + r'",[^\n]*', '', js)
    js = js.replace('  /*PROPS-END*/', line + '\n  /*PROPS-END*/', 1)
json.dump(man, open(ROOT + '/public/drift/props/manifest.json', 'w'), indent=1); open(ROOT + '/src/drift/assets.js', 'w').write(js)
print('registered')
