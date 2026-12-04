#!/usr/bin/env python3
# [garage] Library models for the showroom garage (src/drift/garage.js) -> public/drift/garage/<name>.glb + manifest.json.
# Uses conv.py (see its header for the spec fields). One quiet Blender job at a time:
#   python3 tools/env/scripts/garage_props.py [name-regex] [--force]
import json, os, re, subprocess, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(W))
OUT = os.path.join(ROOT, 'public', 'drift', 'garage')
B = '/Applications/Blender.app/Contents/MacOS/Blender'
M = "/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models/"
IP = M + "Prop Packs/Industrial Props Pack 1 - Shipping Containers Shelves Machines And Pallets/Industrial Props Pack 1.blend"
IPC = 'Industrial Props Pack 1 (factory-props.zip, Sketchfab) - Southline Models library (user-verified free for any use, Sketchfab download)'
I4 = M + "Interiors/Interior 4 - Open-Top Garage Workshop/Interior 4.blend"
I4C = 'Interior 4 - Open-Top Garage Workshop - Southline Models library (user download)'
INC = os.path.join(ROOT, 'source-models', 'incoming') + '/'
UD = "User download (licensed by the user)"
def ip(mat, f): return {mat: {"orm_unity": f + " Metallic Smoothness.png"}}
SPECS = [
 # Poly Haven covered car (CC0): the second car under a tarp
 dict(name='covered_car', src=M + "Cars/Other/Covered Car 1 - Black Tarp Over Parked Sedan/Covered Car 1.glb", rotz=0, tris=9000, maxtex=1024, credit='Covered Car 1 - Poly Haven covered_car (CC0)'),
 # Industrial Props Pack 1: shelving, workbench, lockers, hand truck, gas bottle, compressor-size generator, wall vent
 dict(name='shelf_tall', src=IP, keep=r'^Shelves_01$', tris=5000, maxtex=1024, texmat=ip('Shelves', 'Shelves Shelves'), credit=IPC),
 dict(name='shelf_low', src=IP, keep=r'^Shelves_02$', tris=2600, maxtex=1024, texmat=ip('Shelves', 'Shelves Shelves'), credit=IPC),
 dict(name='workbench', src=IP, keep=r'^Plane\.095$', tris=3200, maxtex=1024, texmat=ip('Tables', 'Tables Tables'), credit=IPC),
 dict(name='lockers', src=IP, keep=r'^Locker_0[12]$', dropmat='TD Checker', tris=1400, maxtex=1024, texmat={'Lockers': {'orm_unity': 'Lockers + Bathroom Lockers Metallic Smoothn.png'}}, credit=IPC),
 dict(name='hand_truck', src=IP, keep=r'^Forklift_02$', tris=2400, maxtex=512, texmat=ip('Carts', 'Carts Carts'), credit=IPC),
 dict(name='gas_bottle', src=IP, keep=r'^Cylinder\.017$', tris=1200, maxtex=512, texmat={'Barrel': {'orm_unity': 'Barrels + Tools Barrel + Tools Metallic Smo.png'}}, credit=IPC),
 dict(name='wall_vent', src=IP, keep=r'^Vent_01$', tris=374, maxtex=512, texmat={'Vent': {'orm_unity': 'Vents + Chair Vent + Chair Metallic Smoothn.png'}}, credit=IPC),
 dict(name='drum', src=IP, keep=r'^Cylinder\.015$', height=0.9, tris=900, maxtex=512, texmat={'Barrel': {'orm_unity': 'Barrels + Tools Barrel + Tools Metallic Smo.png'}}, credit=IPC),
 # Interior 4 (garage workshop): a tire for the rack, jack stands, a trash can
 dict(name='tire', src=I4, keep=r'^BackLeftWheel VR1$', length=0.66, tris=2400, maxtex=1024, credit=I4C),
 dict(name='jack_stand', src=I4, keep=r'^JackStand', box=[10, 1.5, -1, 12.5, 4, 8], height=0.44, tris=2400, maxtex=1024, credit=I4C),
 dict(name='trash_can', src=I4, keep=r'^Trashcan$', height=0.82, tris=1800, maxtex=1024, credit=I4C),
 # single props
 dict(name='gas_can', src=M + "Gas Cans/Gas Can 1 - Worn Red Plastic Fuel Can/Gas Can 1.glb", tris=1600, maxtex=512, credit='Gas Can 1 - Southline Models library'),
 # [garage] the user's garage downloads (source-models/incoming, licensed by the user)
 dict(name='lift_2post', src=INC + "car-lift/source/unz/models/carLift.glb", texdir=INC + "car-lift/textures", height=3.7, tris=14000, maxtex=1024, hue={'^(rack|arrival)': [0, 0.1, 0.62], '^lift': [0, 0.75, 0.85]}, credit=UD + ' (car-lift)'),
 dict(name='tool_cabinet', src=INC + "tool-chest/source/unz/model/model.fbx", texdir=INC + "tool-chest/textures", height=1.05, rotz=90, tris=9000, maxtex=2048,
      texmat={'Tools': {'color': 'Tools_chest_albedo.jpeg', 'normal': 'Tools_chest_normal.png', 'rough': 'Tools_chest_roughness.jpg', 'metal': 'Tools_chest_metallic.jpeg'}}, credit=UD + ' (tool-chest)'),
 dict(name='top_chest', src=INC + "metal-tool-chest/source/unz/metal_tool_chest_4k.gltf", tris=6000, maxtex=1024, credit=UD + ' (metal-tool-chest, Poly Haven)'),
 dict(name='tire_rack', src=INC + "rusty-tire-rack/source/TireRack_Export.fbx", texdir=INC + "rusty-tire-rack/textures", newmat=True, height=2.0, tris=1540, maxtex=1024,
      texmat={'.': {'color': 'TireRack_Copias_DefaultMaterial_BaseColor.png', 'normal': 'TireRack_Copias_DefaultMaterial_Normal.png', 'rough_v': 0.6, 'metal_v': 0.6}}, credit=UD + ' (rusty-tire-rack)'),
 dict(name='tire_pile', src=INC + "dirty-old-tires/source/TirePile.fbx", texdir=INC + "dirty-old-tires/textures", height=0.62, tris=6000, maxtex=1024,
      texmat={'.': {'color': 'Tire01_Low_Tire01_BaseColor.png', 'normal': 'Tire01_Low_Tire01_Normal.png', 'rough': 'Tire01_Low_Tire01_Roughness.png', 'metal_v': 0.0}}, credit=UD + ' (dirty-old-tires)'),
 dict(name='fluor_lamp', src=INC + "fluorescent-light-fixtures-4x-4096px2/source/Fluorescent Lamps.fbx", texdir=INC + "fluorescent-light-fixtures-4x-4096px2/textures", keep=r'^Fluorescent Lamp 02$', tris=2400, maxtex=1024,
      texmat={'Lamp 02': {'color': 'Fluorescent_Lamp_02_BaseColor.png', 'normal': 'Fluorescent_Lamp_02_Normal.png', 'rough': 'Fluorescent_Lamp_02_Roughness.png', 'metal': 'Fluorescent_Lamp_02_Metallic.png'}}, credit=UD + ' (fluorescent-light-fixtures)'),
 # then: garage_cover_fix.py (the scan's +x side was a hole: it is rebuilt as the mirror of the good side)
 dict(name='covered_scan', src=INC + "sedan-car-covered-with-a-gray-car-cloth-3d-scan/source/Car covered with cloth.glb", tris=12000, maxtex=2048, clip={"axis": 2, "min": -0.72, "max": 9},
      texmat={'.': {'color': '/private/tmp/claude-501/-Users-silasedel-Library-Application-Support-Claude-scratch-workspaces-a2432c3f-704a-48a2-8201-54e53d82f100-f0a1068f-9464-4c58-b7e3-43eb8e799611-scratch-2026-12-01-8f04da/1ef082b9-bdab-4045-ac87-7d1af7d6f60a/scratchpad/scan_cloth.jpg', 'rough_v': 0.85, 'metal_v': 0.0}}, credit=UD + ' (sedan car covered with a gray car cloth, 3D scan)'),
 # [garage] round 2 downloads
 dict(name='turbo', src=INC + "basic-turbo-charger/source/TurboCharger_Model.fbx", texdir=INC + "basic-turbo-charger/textures", height=0.2, tris=8000, maxtex=1024,
      texmat={'.': {'color': 'TurboCharger_Model_Turbo_BaseColor.png', 'normal': 'TurboCharger_Model_Turbo_Normal.png', 'rough': 'TurboCharger_Model_Turbo_Roughness.png', 'metal': 'TurboCharger_Model_Turbo_Metalness.png'}}, credit=UD + ' (basic-turbo-charger)'),
 dict(name='battery_charger', src=INC + "battery-charger/source/battery charger.fbx", texdir=INC + "battery-charger/textures", height=0.36, tris=7000, maxtex=1024,
      texmat={'body': {'color': '/private/tmp/claude-501/-Users-silasedel-Library-Application-Support-Claude-scratch-workspaces-a2432c3f-704a-48a2-8201-54e53d82f100-f0a1068f-9464-4c58-b7e3-43eb8e799611-scratch-2026-12-01-8f04da/1ef082b9-bdab-4045-ac87-7d1af7d6f60a/scratchpad/charger_body_col.png', 'normal': 'battery_charger_body.001_Normal.png', 'rough': 'battery_charger_body.001_Roughness.png', 'metal': 'battery_charger_body.001_Metallic.png'},
              'items': {'color': 'battery_charger_items_BaseColor.png', 'normal': 'battery_charger_items_Normal.png', 'rough': 'battery_charger_items_Roughness.png', 'metal': 'battery_charger_items_Metallic.png'},
              'wire': {'color': 'battery_charger_wire_BaseColor.png', 'normal': 'battery_charger_wire_Normal.png', 'rough': 'battery_charger_wire_Roughness.png', 'metal': 'battery_charger_wire_Metallic.png'}}, credit=UD + ' (battery-charger; maker label painted out)'),
 dict(name='air_compressor', src=INC + "air-compressor/source/air_compressor.fbx", texdir=INC + "air-compressor/textures", tris=10000, maxtex=1024,
      texmat={'body': {'color': '/private/tmp/claude-501/-Users-silasedel-Library-Application-Support-Claude-scratch-workspaces-a2432c3f-704a-48a2-8201-54e53d82f100-f0a1068f-9464-4c58-b7e3-43eb8e799611-scratch-2026-12-01-8f04da/1ef082b9-bdab-4045-ac87-7d1af7d6f60a/scratchpad/comp_body_col.png', 'normal': 'air_compressor_low_body_Normal.png', 'rough': 'air_compressor_low_body_Roughness.png', 'metal': 'air_compressor_low_body_Metallic.png'},
              'metal': {'color': 'air_compressor_low_metal_low_BaseColor.png', 'normal': 'air_compressor_low_metal_low_Normal.png', 'rough': 'air_compressor_low_metal_Roughness.png', 'metal': 'air_compressor_low_metal_low_Metallic.png'},
              'plastic': {'color': '/private/tmp/claude-501/-Users-silasedel-Library-Application-Support-Claude-scratch-workspaces-a2432c3f-704a-48a2-8201-54e53d82f100-f0a1068f-9464-4c58-b7e3-43eb8e799611-scratch-2026-12-01-8f04da/1ef082b9-bdab-4045-ac87-7d1af7d6f60a/scratchpad/comp_plastic_col.png', 'normal': 'air_compressor_low_plastic_low_Normal.png', 'rough': 'air_compressor_low_plastic_Roughness.png', 'metal': 'air_compressor_low_plastic_Metallic.png'},
              'rubber': {'color': 'air_compressor_low_rubber_BaseColor.png', 'normal': 'air_compressor_low_rubber_Normal.png', 'rough': 'air_compressor_low_rubber_Roughness.png', 'metal_v': 0.0}}, credit=UD + ' (air-compressor; maker name and label painted out)'),
 dict(name='parts_shelf', src=INC + "1950s-mafia-garage-aged-car-parts-shelf/source/Shelf.fbx", texdir=INC + "1950s-mafia-garage-aged-car-parts-shelf/textures", height=2.0, tris=488, maxtex=1024,
      texmat={'.': {'color': '/private/tmp/claude-501/-Users-silasedel-Library-Application-Support-Claude-scratch-workspaces-a2432c3f-704a-48a2-8201-54e53d82f100-f0a1068f-9464-4c58-b7e3-43eb8e799611-scratch-2026-12-01-8f04da/1ef082b9-bdab-4045-ac87-7d1af7d6f60a/scratchpad/pshelf_col.jpg', 'normal': 'Shelf_GR_1001_normal.png', 'rough': 'Shelf_GR_1001_roughness.jpg', 'metal': 'Shelf_GR_1001_metallic.jpg'}}, credit=UD + ' (1950s garage car parts shelf; grime toned down)'),
 dict(name='shop_door', src=INC + "shop-door-malume-auto-parts/source/Door_Shop_Malume Auto Parts.glb", texdir=INC + "shop-door-malume-auto-parts/textures", tris=1622, maxtex=1024,
      texmat={'Painted': {'color': '/private/tmp/claude-501/-Users-silasedel-Library-Application-Support-Claude-scratch-workspaces-a2432c3f-704a-48a2-8201-54e53d82f100-f0a1068f-9464-4c58-b7e3-43eb8e799611-scratch-2026-12-01-8f04da/1ef082b9-bdab-4045-ac87-7d1af7d6f60a/scratchpad/shopdoor_col.jpg'}}, credit=UD + ' (shop door; shop name and all lettering painted out)'),
 dict(name='step_ladder', src=M + "Ladders/Ladder 1 - Yellow Step Ladder/Ladder 1.blend", height=1.6, tris=3000, maxtex=1024, credit='Ladder 1 - Southline Models library'),
]
if __name__ == '__main__':
    rx = next((a for a in sys.argv[1:] if not a.startswith('--')), '.'); force = '--force' in sys.argv
    os.makedirs(OUT, exist_ok=True)
    man_p = os.path.join(OUT, 'manifest.json')
    man = {p['name']: p for p in json.load(open(man_p))} if os.path.exists(man_p) else {}
    for sp in SPECS:
        name = sp['name']
        if not re.search(rx, name): continue
        out = os.path.join(OUT, name + '.glb')
        if os.path.exists(out) and not force and name in man: continue
        spec = {k: v for k, v in sp.items() if k != 'credit'}; spec['out'] = out
        r = subprocess.run(['nice', '-n', '15', B, '-b', '-t', '2', '--factory-startup', '--disable-autoexec', '-P', os.path.join(W, 'scripts', 'conv.py'), '--', json.dumps(spec)], capture_output=True, text=True)
        res = [l for l in r.stdout.splitlines() if l.startswith('RESULT ')]
        if not res: print('FAIL', name, '\n'.join((r.stdout + r.stderr).splitlines()[-10:]), flush=True); continue
        d = json.loads(res[0][7:]); d['credit'] = sp.get('credit', '')
        man[name] = {k: d.get(k) for k in ('name', 'size', 'tris', 'bytes', 'credit')}
        print(f"ok {name:14s} size {d['size']} tris {d['tris0']}->{d['tris']} {d['bytes'] / 1e6:.2f}MB", flush=True)
        json.dump(sorted(man.values(), key=lambda p: p['name']), open(man_p, 'w'), indent=1)
