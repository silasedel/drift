# FULL LOCK prop conversion specs (library -> GLB). See conv.py for the fields.
M = "/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/Models/"
SV = "/Users/silasedel/Downloads/Apps_Games/GTA 6/Southline/public/assets/vehicles/cars/"
UV = 'Southline Models library (user-verified free for any use, Sketchfab download)'
UNK = 'Southline Models library (source/licence not recorded: check before shipping)'
CS = M + "Traffic Cones/Traffic Cone Set 1 - Cones And Barrier Posts Set/Traffic Cone Set 1.blend"
CT = {".": {"color": "Traffic Cones 1 1 Color.png", "normal": "Traffic Cones 1 1 Normal.png"}}
IP = M + "Prop Packs/Industrial Props Pack 1 - Shipping Containers Shelves Machines And Pallets/Industrial Props Pack 1.blend"
def ip(mat, f): return {mat: {"orm_unity": f + " Metallic Smoothness.png"}}
IPC = 'Industrial Props Pack 1 (factory-props.zip, Sketchfab) - ' + UV
LP = M + "Street Lamps/Street Lamp Pack 1 - Abandoned Street Lights Pack/source/fab.fbx"
LPT = {"pillars": {"color": "pillars_albedo.jpeg", "normal": "pillars_normal.png", "rough": "pillars_roughness.jpeg", "metal_v": 0.6}}
R2 = M + "Rocks/Rock 2 - Seven Mossy Brown Rocks/Rock 2.blend"
R1 = M + "Rocks/Rock 1 - Large Brown Boulder Cluster/Rock 1.blend"
PH = 'Poly Haven (CC0)'
F13 = M + "Fences/Fence 13 - Chain-Link Fence Panel Set/Fence 13.fbx"
SPECS = [
 # --- lot / track furniture
 dict(name='cone', src=CS, keep=r'^Traffic_Cone_2_2\.002$', height=0.71, tris=752, maxtex=512, texmat=CT, emit={'.': [0, 0, 0, 0]}, tags=['lot', 'track'], credit='Traffic Cone Set 1 - ' + UNK),
 dict(name='cone_tall', src=CS, keep=r'^Traffic_Cone_3_2\.001$', height=0.94, tris=752, maxtex=512, texmat=CT, emit={'.': [0, 0, 0, 0]}, tags=['lot', 'track'], credit='Traffic Cone Set 1 - ' + UNK),
 dict(name='cone_small', src=CS, keep=r'^Traffic_Cone_1_1\.001$', height=0.49, tris=752, maxtex=512, texmat=CT, emit={'.': [0, 0, 0, 0]}, tags=['lot', 'track'], credit='Traffic Cone Set 1 - ' + UNK),
 dict(name='cone_plain', src=CS, keep=r'^Traffic_Cone_2_1\.001$', height=0.74, tris=752, maxtex=512, texmat=CT, emit={'.': [0, 0, 0, 0]}, tags=['lot', 'track'], credit='Traffic Cone Set 1 - ' + UNK),
 dict(name='delineator', src=CS, keep=r'^Bollard_1\.001$', height=1.1, tris=434, maxtex=512, texmat=CT, emit={'.': [0, 0, 0, 0]}, tags=['lot', 'track'], credit='Traffic Cone Set 1 - ' + UNK),
 dict(name='channelizer', src=CS, keep=r'^Vertical_Panel_1\.001$', height=1.15, tris=400, maxtex=512, texmat=CT, emit={'.': [0, 0, 0, 0]}, tags=['lot', 'track'], credit='Traffic Cone Set 1 - ' + UNK),
 dict(name='jersey_barrier', src=M + "Barriers/Barrier 2 - Twelve Jersey Concrete Road Barriers/Barrier 2.blend", keep=r'^Cube\.016$', height=0.85, tris=1400, maxtex=1024, texmat={'.': {'metal_v': 0.0, 'rough_v': 0.85}}, tags=['lot', 'redrock', 'barrier'], credit='Barrier 2 (concrete-barriers.zip, Sketchfab) - ' + UV),
 dict(name='jersey_striped', src=M + "Fences/Fence 1 - Striped Concrete Barrier/Fence 1.glb", rotz=90, height=0.81, tris=442, maxtex=1024, tags=['lot', 'barrier'], credit='Fence 1 - ' + UNK),
 dict(name='container_a', src=IP, keep=r'^Container_01$', nonuniform=[0.92, 1.07, 1.0], tris=1000, maxtex=1024, texmat=ip('Container 02', 'Containers Container 02'), tags=['lot', 'ring'], credit=IPC),
 dict(name='container_b', src=IP, keep=r'^Container_02$', nonuniform=[0.92, 0.903, 1.0], tris=1000, maxtex=1024, texmat=ip('Container 01', 'Containers Container 01'), tags=['lot', 'ring'], credit=IPC),
 dict(name='crate', src=IP, keep=r'^Crate_01$', tris=192, maxtex=512, texmat=ip('Crate', 'Crate Crate'), tags=['lot', 'ring'], credit=IPC),
 dict(name='pallet', src=IP, keep=r'^Pallet_01$', length=1.2, tris=348, maxtex=512, texmat=ip('Misc 01', 'Misc 01 Misc 01'), tags=['lot'], credit=IPC),
 dict(name='pallet_stack', src=IP, keep=r'^(Pallet_01|Crate_0[13])$', maxtex=1024, texmat={**ip('Misc 01', 'Misc 01 Misc 01'), **ip('Crate', 'Crate Crate')},
      arrange=[dict(keep='^Pallet_01$', pos=[0, 0, 0.19 * i], rotz=[0, 3, -2, 90, 91, -1][i], scale=0.82) for i in range(6)], tags=['lot'], credit=IPC),
 dict(name='crate_stack', src=IP, keep=r'^(Pallet_01|Crate_0[13])$', maxtex=1024, texmat={**ip('Misc 01', 'Misc 01 Misc 01'), **ip('Crate', 'Crate Crate')},
      arrange=[dict(keep='^Pallet_01$', pos=[0, 0, 0], rotz=90, scale=[1.1, 0.95, 0.82]), dict(keep='^Crate_01$', pos=[-0.3, 0.02, 0.155], rotz=4, scale=0.72), dict(keep='^Crate_03$', pos=[0.42, -0.02, 0.155], rotz=-3, scale=0.7), dict(keep='^Crate_01$', pos=[-0.22, 0.0, 0.825], rotz=-12, scale=0.6)], tags=['lot', 'ring'], credit=IPC),
 dict(name='barrel', src=IP, keep=r'^Cylinder\.015$', height=0.9, tris=420, maxtex=512, texmat={'Barrel': {'orm_unity': 'Barrels + Tools Barrel + Tools Metallic Smo.png'}}, tags=['lot', 'ring'], credit=IPC),
 dict(name='generator', src=IP, keep=r'^Generator_02$', tris=2500, maxtex=1024, texmat=ip('Big Generator', 'Generator Big Generator'), tags=['lot', 'ring'], credit=IPC),
 dict(name='work_light', src=IP, keep=r'^IndusLight_0[12]$', lamp={'head': 0.3, 'kind': 'work light'}, tris=1500, maxtex=512, texmat=ip('Misc 01', 'Misc 01 Misc 01'), tags=['lot', 'ring'], credit=IPC),
 dict(name='pipe_run', src=IP, keep=r'^Pipes_01$', tris=576, maxtex=1024, rotz=90, texmat=ip('Pipes 01', 'Pipes Pipes 01'), tags=['ring'], credit=IPC),
 dict(name='pipe_bend', src=IP, keep=r'^Pipes_03$', tris=768, maxtex=1024, texmat=ip('Pipes 01', 'Pipes Pipes 01'), tags=['ring'], credit=IPC),
 dict(name='pipe_valve', src=IP, keep=r'^Pipes_07$', tris=1000, maxtex=512, texmat=ip('Pipes 02', 'Pipes Pipes 02'), tags=['ring'], credit=IPC),
 dict(name='strip_light', src=IP, keep=r'^Light_01$', tris=386, maxtex=512, texmat=ip('Lamps', 'Lamps Lamps'), tags=['ring', 'lot'], credit=IPC),
 dict(name='fence_chainlink', src=F13, keep=r'^Fance$', tris=1200, maxtex=1024, meta={'alpha': 'blend'}, alpha='.', texmat={'.': {"color": "Alpha_BaseColor.png", "color_alpha": True, "normal": "01_DefaultMaterial_Normal.png", "rough": "01_DefaultMaterial_Roughness.png", "metal": "01_DefaultMaterial_Metallic.png"}}, tags=['lot', 'ring'], credit='Fence 13 - ' + UV),
 dict(name='fence_timber', src=M + "Fences/Fence 9 - Wooden Farm Fence/source/Untitled 5.fbx", maxtex=1024, texmat={'.': {"color": "Untitled_5_DefaultMaterial_BaseColor.png", "normal": "Untitled_5_DefaultMaterial_Normal.png", "rough": "Untitled_5_DefaultMaterial_Roughness.png", "metal_v": 0.0}}, tags=['valley', 'heights'], credit='Fence 9 (wooden farm fence, Sketchfab) - licensed by the user'),
 # --- lamps
 dict(name='utility_pole', src=LP, keep=r'^pillar_02$', pivot_pole=True, tris=1500, maxtex=1024, texmat=LPT, tags=['valley', 'lot'], credit='Street Lamp Pack 1 (Sketchfab) - licensed by the user'),
 dict(name='lamp_wood', src=LP, keep=r'^pillar_01$', pivot_pole=True, lamp={'head': 0.5, 'drop': 0.12}, tris=1300, maxtex=1024, texmat=LPT, tags=['valley', 'lot'], credit='Street Lamp Pack 1 (Sketchfab) - licensed by the user'),
 dict(name='lamp_arm', src=M + "Street Lamps/Street Lamp Set 1 - Eight Black Cast Pole Lamps/Street Lamp Set 1.blend", keep=r'^polySurface102$', height=7.6, pivot_pole=True, lamp={'mat': 'Light'}, tris=804, rough=0.45, metal=0.6, emit={'Light': [1.0, 0.82, 0.55, 6.0]}, tags=['valley', 'lot', 'heights'], credit='Street Lamp Set 1 - ' + UV),
 # --- buildings
 dict(name='warehouse_quonset', src=M + "Hangars/Hangar 2 - Rusty Barrel-Vault Hangar With Faded Number/Hangar 2.glb", tris=10000, maxtex=1024, rough=0.8, tags=['lot', 'building'], credit='Hangar 2 - ' + UV),
 # --- rocks

 dict(name='boulder_a', src=R2, keep=r'rock01$', tris=800, maxtex=1024, hue={'.': [0.0, 0.35, 1.05]}, tags=['valley', 'heights'], credit='rock_moss_set_01 - ' + PH),
 dict(name='boulder_b', src=R2, keep=r'rock04$', tris=800, maxtex=1024, hue={'.': [0.0, 0.35, 1.05]}, tags=['valley', 'heights'], credit='rock_moss_set_01 - ' + PH),
 dict(name='boulder_c', src=R2, keep=r'rock02$', tris=800, maxtex=1024, hue={'.': [0.0, 0.35, 1.05]}, tags=['valley', 'heights'], credit='rock_moss_set_01 - ' + PH),
 dict(name='redrock_a', src=R1, hidden=True, keep=r'_LOD3$', scale=3.2, tris=1500, maxtex=1024, hue={'.': [-0.025, 1.3, 1.0]}, tags=['redrock'], credit='namaqualand_boulder_02 - ' + PH),
 dict(name='redrock_c', src=R1, hidden=True, keep=r'_LOD3$', maxtex=2048, tris=2500, hue={'.': [-0.025, 1.3, 1.0]},
      arrange=[dict(keep='_LOD3$', pos=[0, 0, -0.5], rot=[0, 0, 0], scale=[6.5, 8.0, 7.0]), dict(keep='_LOD3$', pos=[1.0, -0.5, 4.2], rot=[0, 0, 100], scale=[4.6, 5.5, 5.5]), dict(keep='_LOD3$', pos=[-1.2, 0.6, 7.8], rot=[0, 0, 215], scale=[3.0, 3.6, 4.2])], tags=['redrock'], credit='namaqualand_boulder_02 - ' + PH, note='stacked butte'),
 # --- buildings / industrial
 dict(name='garage', src=M + "Prop Packs/Military Base Pack 1 - Outpost Watchtower Garage Fuel Tank Barrels And Fences/Military Base Pack 1.glb", keep=r'^Garage$', tris=0, maxtex=1024, emit={'Light': [1.0, 0.9, 0.7, 4.0]}, tags=['lot', 'building'], credit='Military Base Pack 1 - ' + UV),
 dict(name='hangar_barrel', src=M + "Hangars/Hangar 2 - Rusty Barrel-Vault Hangar With Faded Number/Hangar 2.glb", tris=12000, maxtex=2048, tags=['airfield', 'building'], credit='Hangar 2 - ' + UV),
 dict(name='hangar_arched', src=M + "Hangars/Hangar 1 - Arched-Roof Airfield Hangar With Brick End Towers/Hangar 1.glb", tris=12000, maxtex=2048, tags=['airfield', 'building'], credit='Hangar 1 - ' + UV),
 dict(name='tower_dark', src=M + "Buildings/Building 14 - Tall Dark Office Tower With Red Top Band/Building 14.glb", tris=6000, maxtex=1024, tags=['city'], credit='Building 14 - ' + UNK),
 dict(name='tower_ribbed', src=M + "Buildings/Building 22 - Slim Ribbed Balcony Office Tower/Building 22.glb", tris=6000, maxtex=1024, tags=['city'], credit='Building 22 - ' + UNK),
 dict(name='tower_slim', src=M + "Buildings/Building 10 - Slim Residential High-Rise/Building 10.blend", tris=6000, maxtex=1024, tags=['city'], credit='Building 10 - ' + UNK),
 dict(name='tower_glass', src=M + "Buildings/Building 24 - Tall Curved Glass Residential Tower With Balconies/Building 24.glb", tris=6000, maxtex=1024, tags=['city'], credit='Building 24 - ' + UNK),
 dict(name='tower_blue', src=M + "Buildings/Building 25 - Curved Blue-Glass High-Rise On Plaza Plinth/Building 25.glb", tris=6000, maxtex=1024, tags=['city'], credit='Building 25 - ' + UNK),
 dict(name='palm_coconut', src=M + "Trees/Palm Tree 2 - Tall Slim Coconut Palm/Palm Tree 2.blend", tris=2500, maxtex=1024, tags=['island'], credit='Palm Tree 2 - ' + UNK),
 dict(name='palm_green', src=M + "Trees/Palm Tree 9 - Bright Green Tropical Palm/Palm Tree 9.blend", tris=2500, maxtex=1024, tags=['island'], credit='Palm Tree 9 - ' + UNK),
 dict(name='banyan', src=M + "Trees/Banyan Tree 1 - Compact Banyan Tree/Banyan Tree 1.blend", tris=5000, maxtex=1024, tags=['island'], credit='Banyan Tree 1 - ' + UNK),
 dict(name='tree_fluffy', src=M + "Trees/Tree 1 - Fluffy Grey-Green Tree/Tree 1.blend", tris=5000, maxtex=1024, tags=['sakura'], credit='Tree 1 - ' + UNK),
 dict(name='torii', src="/Users/silasedel/Downloads/Apps_Games/Drift World/source-models/japanese-torii-gate/source/torii.fbx", height=8.5, tris=3000, maxtex=1024, texmat={'.': {'color': 'torii_torii_BaseColor.png', 'normal': 'torii_torii_Normal.png', 'rough': 'torii_torii_Roughness.png'}}, tags=['sakura'], credit='japanese-torii-gate.zip (user download, Sketchfab)'),
 dict(name='stone_lantern', src="/Users/silasedel/Downloads/Apps_Games/Drift World/source-models/japanese-stone-lantern/source/stone_lantern.fbx", height=1.9, tris=1500, maxtex=512, texmat={'^stone$': {'color': 'stone_lantern_stone_BaseColor.png', 'normal': 'stone_lantern_stone_Normal.png', 'rough': 'stone_lantern_stone_Roughness.png'}, '^wood$': {'color': 'stone_lantern_wood_BaseColor.png', 'normal': 'stone_lantern_wood_Normal.png', 'rough': 'stone_lantern_wood_Roughness.png'}, '^wood_lantern$': {'color': 'stone_lantern_wood_lantern_BaseColor.png', 'normal': 'stone_lantern_wood_lantern_Normal.png', 'rough': 'stone_lantern_wood_lantern_Roughness.png'}, '^paper$': {'color': 'stone_lantern_paper_BaseColor.png', 'normal': 'stone_lantern_paper_Normal.png', 'rough': 'stone_lantern_paper_Roughness.png'}}, emit={'paper': [1.0, 0.75, 0.4, 3.0]}, tags=['sakura'], credit='japanese-stone-lantern.zip (user download, Sketchfab)'),
 dict(name='sakura_tree', src="/Users/silasedel/Downloads/Apps_Games/Drift World/source-models/sakura-tree-01-low-poly-model/source/Sakura/Sakura.fbx", height=8, tris=6000, weld=0, maxtex=1024, alpha='(?i)sakura', texmat={'(?i)sakura': {'color': 'Sakura.png', 'normal': 'Bark001_2K_JPG_Normal.png', 'alpha': 'Sakura_Opacity.png', 'rough_v': 0.8, 'metal_v': 0.0}, '(?i)bark': {'color': 'Bark001_2K_JPG.png', 'normal': 'Bark001_2K_JPG_Normal.png', 'rough_v': 0.85, 'metal_v': 0.0}}, tags=['sakura', 'tree'], credit='sakura-tree-01-low-poly-model.zip (user download, Sketchfab)'),
 dict(name='fuel_tank', src=M + "Tanks/Tank 2 - Horizontal Steel Fuel Tank On Skid Frame/Tank 2.blend", tris=3000, maxtex=1024, tags=['lot', 'ring'], credit='Tank 2 - ' + UV),
 dict(name='kit_b', src=M + "Modular Kits/Modular Kit 3 - Industrial Factory Wall Floor Roof And Pipe Pieces/Modular Kit 3.blend", keep=r'^Factory_modularKit_35$', tris=1050, maxtex=1024, tags=['ring'], credit='Modular Kit 3 - ' + UV),
 dict(name='kit_d', src=M + "Modular Kits/Modular Kit 3 - Industrial Factory Wall Floor Roof And Pipe Pieces/Modular Kit 3.blend", keep=r'^Factory_modularKit_29$', tris=1500, maxtex=1024, tags=['ring'], credit='Modular Kit 3 - ' + UV),
 # --- trees
]
TP = M + "Trees/Tree Pack 1 - Low-Poly Forest Tree And Rock Pack/Tree Pack 1.blend"
TPT = {'Trunk 01': {'color': 'Tree Trunk 01 Color.png'}, 'Trunk 02': {'color': 'Tree Trunk 02 Color.png'}, 'Branches 01': {'color': 'Tree Branches 01 Color.png', 'alpha': 'Tree Branches 01 Alpha.png', 'normal': 'Tree Branches 01 Normal.png', 'rough_v': 0.75},
       'Branches 02': {'color': 'Tree Branches 02 Color.png', 'alpha': 'Tree Branches 02 Alpha.png', 'rough_v': 0.75, 'nonormal': True},
       'Atlas': {'color': 'Background Tree Atlas Color.png', 'alpha': 'Background Tree Atlas Alpha.png', 'normal': 'Background Tree Atlas Normal.png', 'rough_v': 0.8}}
TPC = 'Tree Pack 1 - ' + UNK
def tp(name, x0, x1, h, y0=40, y1=60, rx=r'^Tree_(Branches|Trunk)_0', **kw):
    return dict(name=name, src=TP, keep=rx, box=[x0, y0, -100, x1, y1, 100], height=h, maxtex=1024, weld=0, texmat=TPT, alpha='Branches|Atlas', tags=['valley', 'heights', 'tree'], credit=TPC, **kw)
O4 = M + "Trees/Oak Tree 4 - Pair Of Pale-Green Oaks/Oak Tree 4.blend"
SPECS += [
 tp('pine_a', -29, -19, 22, hue={'Branches': [0.0, 1.1, 0.72]}), tp('pine_b', -41, -29, 17, hue={'Branches': [0.0, 1.1, 0.72]}), tp('pine_c', -50, -41, 11, hue={'Branches': [0.0, 1.1, 0.72]}), tp('birch_autumn', -19, -8, 12),
 tp('pine_a_lod', -50, -41, 22, 30, 40, r'^Background_Tree_Atlas'), tp('pine_b_lod', 28, 41, 17, 30, 40, r'^Background_Tree_Atlas'), tp('pine_c_lod', -28, -18, 11, 30, 40, r'^Background_Tree_Atlas'),
 tp('conifer_card_a', -3, 8, 28, 30, 40, r'^Background_Tree_Atlas'), tp('conifer_card_b', 10, 22, 16, 30, 40, r'^Background_Tree_Atlas'),
 dict(name='oak', src=O4, box=[-100, -2.6, -100, 100, 100, 100], height=10, tris=4200, dec_mat='Bark', weld=0, maxtex=1024, alpha='Leaf', texmat={'.': {'rough_v': 0.8}}, hue={'Leaf': [0.02, 1.7, 0.55]}, tags=['valley', 'tree'], credit='Oak Tree 4 - ' + UNK),
 dict(name='oak_autumn', src=O4, box=[-100, -2.6, -100, 100, 100, 100], height=11.5, rotz=140, tris=4200, dec_mat='Bark', weld=0, maxtex=1024, alpha='Leaf', texmat={'.': {'rough_v': 0.8}}, hue={'Leaf': [-0.1, 1.7, 0.6]}, tags=['valley', 'tree'], credit='Oak Tree 4 - ' + UNK),

 dict(name='oak_big', src=M + "Trees/Oak Tree 3 - Gnarled Spreading Oak/Oak Tree 3.blend", height=12, tris=2700, dec_mat='(?i)bark', weld=0, maxtex=1024, alpha='(?i)leaf', texmat={'(?i)leaf': {'alpha': 'Oak Leaf Alpha.png', 'rough_v': 0.75}}, tags=['valley', 'tree'], credit='Oak Tree 3 - ' + UNK),
 dict(name='billboard', src=M + "Billboards/Billboard 1 - Single-Sided Metal Billboard On Pole With Platform/Billboard 1.blend", drop=r'^Alpha$', rotz=-90, tris=0, maxtex=1024, alpha='$^', face={'axis': 'y', 'sign': -1, 'min_area': 4.0}, tags=['lot', 'valley', 'redrock'], credit='Billboard 1 - ' + UV, note="advert panel = material 'Face' (UV 0..1, upright for three.js textures with default flipY): set .map / .emissiveMap"),
 dict(name='redrock_b', src=R1, hidden=True, keep=r'_LOD3$', nonuniform=[3.4, 5.2, 9.5], rotz=35, tris=1500, maxtex=2048, hue={'.': [-0.025, 1.3, 1.0]}, tags=['redrock'], credit='namaqualand_boulder_02 - ' + PH, note='tall formation (non-uniformly scaled scan)'),
 dict(name='redrock_c', src=R1, hidden=True, keep=r'_LOD3$', nonuniform=[6.5, 7.5, 5.0], rotz=120, tris=1500, maxtex=2048, hue={'.': [-0.025, 1.3, 1.0]}, tags=['redrock'], credit='namaqualand_boulder_02 - ' + PH, note='wide outcrop (non-uniformly scaled scan)'),
 dict(name='agave', src=M + "Plants/Shrub 2 - Blue Agave Rosette/Shrub 2.blend", dropmat='(?i)shadow|ground', length=1.5, tris=400, alpha='.', hue={'.': [-0.38, 0.38, 0.75]}, weld=0, maxtex=512, tags=['redrock', 'plant'], credit='Shrub 2 - ' + UNK),
 dict(name='bush_dry', src=M + "Plants/Shrub 1 - Round Green Cliff Shrub/Shrub 1.blend", height=1.2, weld=0, maxtex=1024, alpha='.', hue={'.': [-0.06, 0.6, 0.95]}, meta={'alphaTest': 0.4}, tags=['redrock', 'valley', 'plant'], credit='Shrub 1 - ' + UNK),
]
GEN = 'generated for FULL LOCK (procedural mesh; textures from this pack / Southline Sign Set 6 atlas)'
def gen(name, kind, tags, **kw): return dict(name=name, script='gen_props.py', kind=kind, tags=tags, credit=GEN, **kw)
SPECS += [
 gen('guardrail', 'guardrail', ['valley', 'heights', 'barrier']), gen('guardrail_end', 'guardrail_end', ['valley', 'heights', 'barrier']),
 gen('reflector_post', 'reflector_post', ['valley', 'heights']), gen('snow_pole', 'snow_pole', ['heights']),
 gen('chevron_right', 'chevron', ['sign']), gen('chevron_left', 'chevron', ['sign'], left=True),
 gen('chevron_board_right', 'chevron_board', ['sign']), gen('chevron_board_left', 'chevron_board', ['sign'], left=True),
 gen('sign_curve_right', 'sign', ['sign'], which='curve'), gen('sign_curve_left', 'sign', ['sign'], which='curve', left=True),
 gen('sign_winding', 'sign', ['sign'], which='winding'), gen('sign_speed', 'sign', ['sign'], which='speed'), gen('sign_slow', 'sign', ['sign'], which='slow'),
 gen('barrier_water_red', 'water_barrier', ['lot', 'barrier'], color=[0.62, 0.035, 0.025]), gen('barrier_water_white', 'water_barrier', ['lot', 'barrier'], color=[0.78, 0.78, 0.76]),
 gen('tyre', 'tyre', ['lot']), gen('tyre_stack', 'tyre_stack', ['lot'], count=4), gen('tyre_stack_tall', 'tyre_stack', ['lot'], count=6, seed=8),
 gen('light_mast', 'light_mast', ['lot', 'lamp']), gen('light_pole_tech', 'light_pole_tech', ['ring', 'lamp']),
 gen('hazard_block', 'hazard_block', ['ring', 'barrier']), gen('barrier_metal', 'barrier_metal', ['ring', 'barrier']),
 gen('sign_frame', 'sign_frame', ['lot', 'ring']), gen('wall_panel', 'wall_panel', ['heights', 'valley']),
 gen('cactus', 'cactus', ['redrock', 'plant'], variant=0, sharp=80), gen('cactus_small', 'cactus', ['redrock', 'plant'], variant=1, sharp=80),
]

OB = dict(src=M + "Trees/Oak Tree 3 - Gnarled Spreading Oak/Oak Tree 3.blend", height=12, tris=2700, dec_mat='(?i)bark', weld=0, maxtex=1024, alpha='(?i)leaf', texmat={'(?i)leaf': {'alpha': 'Oak Leaf Alpha.png', 'rough_v': 0.75}}, tags=['valley', 'tree'], credit='Oak Tree 3 - ' + UNK)
def car(name, key, tris=7000, **kw): return dict(name=name, script='conv_car.py', src=SV + key + '.glb', tris=tris, **kw, tags=['lot', 'vehicle'], credit='Southline web vehicle set (' + key + ') <- Models/Cars - see Southline CREDITS.md / catalog.csv')
SPECS += [dict(name='oak_big_autumn', **OB, hue={'(?i)leaf': [-0.15, 1.2, 1.2]}), dict(name='oak_big_gold', **{**OB, 'height': 10.5, 'rotz': 70}, hue={'(?i)leaf': [-0.095, 1.2, 1.35]}), dict(name='oak_big_red', **{**OB, 'height': 9.5, 'rotz': 200}, hue={'(?i)leaf': [-0.2, 0.95, 0.9]}),
          car('car_van', 'van1', paint=[0.62, 0.63, 0.62]), car('car_sedan', 'sedan1', paint=[0.05, 0.07, 0.12]), car('car_suv', 'suv1', paint=[0.18, 0.02, 0.02]), car('car_hatch', 'hatch1', paint=[0.3, 0.32, 0.34])]

SPECS += [
 dict(name='bush', src=M + "Plants/Shrub 1 - Round Green Cliff Shrub/Shrub 1.blend", height=1.2, weld=0, maxtex=1024, alpha='.', meta={'alphaTest': 0.4}, tags=['valley', 'heights', 'plant'], credit='Shrub 1 - ' + UNK),
 dict(name='fern', src=M + "Plants/Fern 1 - Four Lush Fern Plants With Alpha Cards/Fern 1.blend", keep=r'^fern_02_a$', weld=0, maxtex=1024, alpha='.', texmat={'.': {'alpha': 'Fern 02 Alpha.png', 'rough_v': 0.7, 'nonormal': True}}, meta={'alphaTest': 0.4}, tags=['valley', 'plant'], credit='fern_02 - ' + PH),
 dict(name='fern_b', src=M + "Plants/Fern 1 - Four Lush Fern Plants With Alpha Cards/Fern 1.blend", keep=r'^fern_02_d$', weld=0, maxtex=1024, alpha='.', texmat={'.': {'alpha': 'Fern 02 Alpha.png', 'rough_v': 0.7, 'nonormal': True}}, meta={'alphaTest': 0.4}, tags=['valley', 'plant'], credit='fern_02 - ' + PH),
]

# [isl] volcanic boulders for Volcano Island: Poly Haven scans (the user's library copies) desaturated and darkened to basalt
PHM = "/Users/silasedel/Downloads/Apps_Games/BusinessRabbitHole/17-filet/assets/rb2/"
SPECS += [
 dict(name='basalt_a', src=PHM + "lib/models/boulder_01/boulder_01.gltf", tris=900, maxtex=1024, quality=80, hue={'.': [0.0, 0.18, 0.42]}, tags=['island', 'rock'], credit='boulder_01 - ' + PH),
 dict(name='basalt_b', src=PHM + "lib/models/rock_face_01/rock_face_01.gltf", tris=1200, maxtex=1024, height=2.6, quality=80, hue={'.': [0.0, 0.15, 0.4]}, tags=['island', 'rock'], credit='rock_face_01 - ' + PH),
 dict(name='basalt_c', src=PHM + "lib/models/rock_09/rock_09.gltf", tris=900, maxtex=1024, height=1.1, quality=80, hue={'.': [0.0, 0.15, 0.4]}, tags=['island', 'rock'], credit='rock_09 - ' + PH),
 dict(name='basalt_shore', src=PHM + "sara/models/coast_rocks_01/coast_rocks_01.gltf", tris=5000, maxtex=1024, quality=80, hue={'.': [0.0, 0.2, 0.45]}, tags=['island', 'rock'], credit='coast_rocks_01 - ' + PH),
 dict(name='lavarock', src="/Users/silasedel/Downloads/DriftWorld_Incoming/model/source/unz/shareModel.obj", tris=6000, maxtex=2048, height=1.7,
      texmat={'.': {'color': 'tex_u1_v1_diffuse.jpg', 'normal': 'tex_u1_v1_normal.jpg', 'rough_v': 0.88}}, texdir="/Users/silasedel/Downloads/DriftWorld_Incoming/model/source/unz",
      tags=['island', 'rock'], credit='vesicular lava rock photoscan (user download, DriftWorld_Incoming/model)'),
 dict(name='lavaflow', src="/Users/silasedel/Downloads/DriftWorld_Incoming/lava-flow-pbr-3d-scan/source/unz/lavaA2.fbx", tris=8000, maxtex=2048,
      texmat={'.': {'color': 'lavaA.jpg', 'rough_v': 0.8, 'metal_v': 0.0}}, emit={'.': [0, 0, 0, 0]}, texdir="/Users/silasedel/Downloads/DriftWorld_Incoming/lava-flow-pbr-3d-scan/source/unz", hue={'.': [0.0, 0.12, 0.55]},
      tags=['island', 'rock'], credit='pahoehoe lava flow 3D scan (user download, DriftWorld_Incoming/lava-flow-pbr-3d-scan)'),
 dict(name='boulder_moss', src="/Users/silasedel/Downloads/DriftWorld_Incoming/mossy-beach-boulder-photoscan/source/unz/MossyBoulder.obj", tris=2400, maxtex=2048, height=1.6,
      texmat={'.': {'color': 'MossyBoulder_Bake1_PBR StoA_Diffuse.png', 'rough_v': 0.9}}, emit={'.': [0, 0, 0, 0]}, texdir="/Users/silasedel/Downloads/DriftWorld_Incoming/mossy-beach-boulder-photoscan/source/unz",
      tags=['coast', 'sakura', 'rock'], credit='mossy beach boulder photoscan (user download, DriftWorld_Incoming/mossy-beach-boulder-photoscan)'),
]
# [cc] Coastal Cliffs: a Malibu-style Mexican fan palm (the library's HD model at its LOD3, 13 materials merged to 4), a hillside house
FP7 = M + "Trees/Fan Palm 7 - Mexican Fan Palm HD (1010)/source/inner_Washingtonia robusta HD V2_Malibu style mat 100/zzz_LODs/LOD3/"
SPECS += [
 dict(name='palm_fan', src=FP7 + "Washingtonia robusta HD V2_Malibu style mat 100_LOD3.fbx", texdir=FP7, height=17, tris=5000, weld=0, maxtex=1024, webp=False, dropmat='(?i)spines',
      mergemat={'(?i)leaf 0[23]': 'Wash leaf 01', '(?i)leaf stalk 0[36]': 'Wash leaf stalk 01', '(?i)cut stalk|crownshaft': 'Wash cut stalk 01'}, tags=['coast', 'tree'], credit='Fan Palm 7 - Mexican Fan Palm HD (Washingtonia robusta, LOD3) - ' + UNK),
 dict(name='house_coast', src=M + "Buildings/Building 26 - Blue Two-Story Gabled House With Porch/Building 26.blend", tris=7000, maxtex=1024, mergemat={'(?i)glass': 'Misc'}, hue={'(?i)siding': [0.47, 0.3, 1.35]}, tags=['coast', 'building'], credit='Building 26 - Blue Two-Story Gabled House With Porch (siding recoloured cream) - ' + UNK),
]
# [assets] Sakura Pass: the three cherry trees of CherryBlossoms.blend (cherry-blossom-trees.zip, user download), prepped by
# prep_cherry.py (blossom cards rebuilt as 4-triangle bent cards and grown 1.3x, bark decimated) into source-models/_prep/
CHP = "/Users/silasedel/Downloads/Apps_Games/Drift World/source-models/_prep/"
CHT = {'(?i)bark': {'rough_v': 0.85, 'metal_v': 0.0}, '(?i)foliage': {'rough_v': 0.7, 'metal_v': 0.0}}
CHC = 'cherry-blossom-trees.zip (user download, licensed by the user)'
SPECS += [
 dict(name='cherry_a', src=CHP + 'cherry_a.blend', height=8.5, weld=0, maxtex=1024, alpha='(?i)foliage', ds='(?i)foliage', texmat=CHT, tags=['sakura', 'tree'], credit=CHC, meta={'alphaTest': 0.3}),
 dict(name='cherry_b', src=CHP + 'cherry_b.blend', height=8.0, weld=0, maxtex=1024, alpha='(?i)foliage', ds='(?i)foliage', texmat=CHT, tags=['sakura', 'tree'], credit=CHC, meta={'alphaTest': 0.3}),
 dict(name='cherry_big', src=CHP + 'cherry_big.blend', height=11.5, weld=0, maxtex=1024, alpha='(?i)foliage', ds='(?i)foliage', texmat=CHT, tags=['sakura', 'tree'], credit=CHC, meta={'alphaTest': 0.3}),
]
# [assets] California / Mexican fan palms (user downloads, DriftWorld_Incoming/realistic-hd-*): the HD models at their LOD3, leaves
# and stalk materials merged so one instance is 3-4 draws; full crowns and skirts kept (decimated only where the LOD3 is heavy)
IN = "/Users/silasedel/Downloads/DriftWorld_Incoming/"
FIL = IN + "realistic-hd-california-fan-palm-2025/source/Washingtonia filifera HD_Urban 2 mat 100/zzz_LODs/LOD3/"
FIC = IN + "realistic-hd-california-fan-palm-2525/source/Washingtonia filifera HD_Urban 2 curved mat 100/zzz_LODs/LOD3/"
R81 = IN + "realistic-hd-mexican-fan-palm-810/source/Washingtonia robusta HD V2_Malibu style mat 50/zzz_LODs/LOD3/"
R10 = IN + "realistic-hd-mexican-fan-palm-1010/source/Washingtonia robusta HD V2_Malibu style mat 100/zzz_LODs/LOD3/"
PMM = {'(?i)leaf 0[23]': 'Wash leaf 01', '(?i)leaf stalk 0[2-9]': 'Wash leaf stalk 01', '(?i)cut stalk 0[2-9]|crownshaft': 'Wash cut stalk 01'}
PLC = '(user download, licensed by the user)'
SPECS += [
 dict(name='palm_cal', src=FIL + "Washingtonia filifera HD_Urban 2 mat 100_LOD3.fbx", texdir=FIL, height=14.5, tris=7500, weld=0, maxtex=1024, webp=False, mergemat=PMM, tags=['coast', 'island', 'city', 'tree'], credit='realistic-hd-california-fan-palm-2025 (Washingtonia filifera HD, LOD3) ' + PLC),
 dict(name='palm_cal_b', src=FIC + "Washingtonia filifera HD_Urban 2 curved mat 100_LOD3.fbx", texdir=FIC, height=14.0, tris=7500, weld=0, maxtex=1024, webp=False, mergemat=PMM, tags=['coast', 'island', 'city', 'tree'], credit='realistic-hd-california-fan-palm-2525 (Washingtonia filifera HD, curved, LOD3) ' + PLC),
 dict(name='palm_mex', src=R81 + "Washingtonia robusta HD V2_Malibu style mat 50_LOD3.fbx", texdir=R81, height=14.0, tris=9000, weld=0, maxtex=1024, webp=False, dropmat='(?i)spines', mergemat=PMM, tags=['coast', 'island', 'city', 'tree'], credit='realistic-hd-mexican-fan-palm-810 (Washingtonia robusta HD V2, LOD3) ' + PLC),
 dict(name='palm_mex_tall', src=R10 + "Washingtonia robusta HD V2_Malibu style mat 100_LOD3.fbx", texdir=R10, height=19.5, tris=9000, weld=0, maxtex=1024, webp=False, dropmat='(?i)spines', mergemat=PMM, tags=['coast', 'island', 'city', 'tree'], credit='realistic-hd-mexican-fan-palm-1010 (Washingtonia robusta HD V2, LOD3) ' + PLC),
]
# [assets] far versions of the fan palms (dress_kit.instProp opts.lod: chunks past lodDist swap to these)
for _n in ('palm_cal', 'palm_cal_b', 'palm_mex', 'palm_mex_tall'):
    _b = next(x for x in SPECS if x['name'] == _n); SPECS.append(dict(_b, name=_n + '_lod', tris=1600, maxtex=512, tags=[t for t in _b['tags'] if t != 'tree'] + ['lod']))
# [assets] Harbor Yard: the user's mobile harbour crane (harbor-crane.zip; fictional "MRHTECH" livery), per-part decimated by
# prep_decimate.py (wheel sets 93k -> 3.5k, lattice boom planar-dissolved first) into source-models/_prep/crane_mhc.blend
SPECS += [
 dict(name='crane_mhc', src="/Users/silasedel/Downloads/Apps_Games/Drift World/source-models/_prep/crane_mhc.blend", pivot=[-0.49, 2.55], weld=0, maxtex=1024, alpha='$^', ds='(?i)base_mat|installations|platform|mast', clear_sockets=['Transmission Weight', 'Emission Color'], tags=['harbor'], credit='harbor-crane.zip (user download, licensed by the user)'),
]
# [assets] navigation buoy (harbor-navigation-buoy.zip, user download): the buoy only (its baked sea patch dropped), 11k -> 3.5k
SPECS += [
 dict(name='nav_buoy', src="/Users/silasedel/Downloads/Apps_Games/Drift World/source-models/_prep/buoy.blend", keep=r'^Navigation_Buoy$', weld=0, maxtex=1024, alpha='$^', clear_sockets=['Transmission Weight', 'Emission Color'], tags=['harbor', 'coast'], credit='harbor-navigation-buoy.zip (user download, licensed by the user)', meta={'waterline': 1.03}),
]
# [assets] Coastal Cliffs lighthouse on its rock (lighthouse.zip, user download): 17.5k tris, 74 m in the file -> 40 m
LH = "/Users/silasedel/Downloads/DriftWorld_Incoming/lighthouse/source/LightHouse/"
SPECS += [
 dict(name='lighthouse', src=LH + "LightHouse.fbx", texdir=LH, height=40, tris=12000, weld=0, maxtex=2048, alpha='(?i)glass', ds='(?i)glass',
      texmat={'(?i)^lighthouse': {'color': 'Lighthouse_color.png', 'rough_v': 0.6, 'metal_v': 0.0}, '(?i)bottom': {'color': 'Bottom_color.png', 'rough_v': 0.8, 'metal_v': 0.0}, '(?i)rock': {'color': 'Rock_color.png', 'rough_v': 0.9, 'metal_v': 0.0},
              '(?i)glass': {'color_v': [0.75, 0.85, 0.9], 'alpha': 'glass_alpha.jpg', 'rough_v': 0.1, 'metal_v': 0.0}}, lamp={'mat': '(?i)glass', 'kind': 'lighthouse'},
      tags=['coast', 'building'], credit='lighthouse.zip (user download, licensed by the user)'),
]
# [assets] Volcano Island roadside: the library's HD Chinese hibiscus (red flowers) at LOD4, materials merged, decimated
HIB = M + "Plants/Hibiscus 1 - Realistic HD Chinese Hibiscus Shrub/source/inner_Hibiscus rosa-sinensis HD_Small tree mat 25/zzz_LODs/LOD4/"
SPECS += [
 dict(name='hibiscus', src=HIB + "Hibiscus rosa-sinensis HD_Small tree mat 25_LOD4.fbx", texdir=HIB, tris=2200, weld=0, maxtex=512, alpha='(?i)petal|bud|leaf', ds='(?i)petal|bud|leaf',
      mergemat={'(?i)leaf 0[13-9]': 'Hibiscus rs leaf 02', '(?i)petal.*back|bud': 'Hibiscus petal 01', '(?i)twig|stalk': 'Hibiscus rs bark 01'}, tags=['island', 'plant'], credit='Hibiscus 1 - Realistic HD Chinese Hibiscus Shrub (LOD4) - Southline Models library (licensed by the user)'),
]
# [assets] Night City / Harbor Yard: buildings from the other game's web-ready set (pages-gta6/assets/models/buildings, Draco GLBs
# made from the Southline library); Blender imports the Draco meshes, conv.py decimates the heavy ones and re-exports plain GLB
PB = "/Users/silasedel/Downloads/Apps_Games/GTA 6/pages-gta6/assets/models/buildings/"
PBC = ' - Southline Models library via pages-gta6 web set (user-licensed)'
SPECS += [
 dict(name='bld_gridtower', src=PB + 'grid_tower.glb', tris=16000, weld=0, maxtex=1024, tags=['city', 'building'], credit='Office Building 1 - Tall Black Grid Glass Tower' + PBC),
 dict(name='bld_redband', src=PB + 'red_band_tower.glb', tris=12000, weld=0, maxtex=1024, tags=['city', 'building'], credit='red band tower' + PBC),
 dict(name='bld_podium', src=PB + 'podium_tower.glb', tris=8924, weld=0, maxtex=1024, tags=['city', 'building'], credit='Building 9 - Tall Podium Skyscraper' + PBC),
 dict(name='bld_oldbrick', src=PB + 'old_brick_towers.glb', tris=6817, weld=0, maxtex=1024, tags=['city', 'building'], credit='Office Building 10 - Old Brick And Orange Panel towers' + PBC),
 dict(name='bld_concrete', src=PB + 'concrete_tower.glb', weld=0, maxtex=1024, tags=['city', 'building'], credit='concrete tower' + PBC),
 dict(name='bld_diner', src=PB + 'strip_diner.glb', weld=0, maxtex=1024, tags=['city', 'harbor', 'building'], credit='Diner 3 - Long Low Strip Diner' + PBC),
 dict(name='bld_motel', src=PB + 'motel.glb', tris=9000, weld=0, maxtex=512, tags=['city', 'building'], credit='Motel 2 - Two-Building Roadside Motel' + PBC),
 dict(name='bld_gas', src=PB + 'gas_station.glb', weld=0, maxtex=512, dropmat='(?i)bathroom|sanitary|toilet|deposit|sweets|checker|coffee|fridge|fusible|^ice|management|office ceiling|refriger|camera|carpet|foods|lighters|shelving|others|marble|tiles 01|board|trash', mergemat={'(?i)metal 0[123]|metalplates': 'Metal', '(?i)concrete 01|plaster|bricksmall': 'Concrete', '(?i)door 01': 'Door', '(?i)sign\\.001': 'Sign', '(?i)tilesplain': 'Tiles'}, tags=['city', 'building'], credit='Gas Station 1 - Canopy Station With Convenience Store (fictional FUEL 24)' + PBC),
 dict(name='bld_hotel', src=PB + 'hotel_tower.glb', tris=20000, weld=0, maxtex=1024, tags=['city', 'building'], credit='Hotel 1 - Tall Beige Tower' + PBC),
 dict(name='bld_duplex', src=PB + 'brick_duplex.glb', weld=0, maxtex=1024, tags=['city', 'building'], credit='brick duplex' + PBC),
 dict(name='bld_garagerow', src=PB + 'garage_row.glb', weld=0, maxtex=1024, tags=['harbor', 'building'], credit='Building 2 - Long Mossy Warehouse Row' + PBC),
 dict(name='bld_hangarlong', src=PB + 'hangar_long.glb', weld=0, maxtex=1024, tags=['harbor', 'building'], credit='Hangar 4 - Long Gray Multi-Bay Hangar Block' + PBC),
]
# [assets] Harbor Yard fishing pier: the-wharf-fishing-harbor-wood (user download), cm -> m, 35k -> 14k tris
WH = "/Users/silasedel/Downloads/DriftWorld_Incoming/the-wharf-fishing-harbor-wood-39-mb/"
SPECS += [
 dict(name='wharf', src=WH + "source/Untitled 1/Untitled 1.obj", texdir=WH + "textures", scale=0.01, tris=14000, weld=0, maxtex=1024,
      texmat={'^Mat_1$': {'color': 'Untitled_1_Mat_1_BaseColor.png', 'normal': 'Untitled_1_Mat_1_Normal.png', 'rough_v': 0.85, 'metal_v': 0.0},
              '^Mat\\.1_1$': {'color': 'Untitled_1_Mat.1_1_BaseColor.png', 'normal': 'Untitled_1_Mat.1_1_Normal.png', 'rough': 'Untitled_1_Mat.1_1_Roughness.png', 'metal_v': 0.0},
              '^Mat\\.2_1$': {'color': 'Car_Tire_BaseColor.png', 'normal': 'Car_Tire_Normal.png', 'rough': 'Car_Tire_Roughness.png', 'metal_v': 0.0},
              '^Mat_2$': {'color': 'DefaultMaterial_baseColor.jpg', 'normal': 'DefaultMaterial_normal.jpg', 'rough_v': 0.85, 'metal_v': 0.0}},
      tags=['harbor', 'coast'], credit='the-wharf-fishing-harbor-wood-39-mb (user download, licensed by the user)'),
]
# [assets] Harbor Yard: the harbourside breakfast cafe (harbor-breakfast-building.zip; COLLADA converted to GLB with assimp into
# source-models/_prep/breakfast/), cm -> m; the street boxes with real postal / newspaper logos (mat11-13) are dropped
BF = "/Users/silasedel/Downloads/DriftWorld_Incoming/harbor-breakfast-building/textures/"
SPECS += [
 dict(name='bld_cafe', src="/Users/silasedel/Downloads/Apps_Games/Drift World/source-models/_prep/breakfast/breakfast.glb", texdir=BF, scale=0.01, tris=16000, weld=0, maxtex=512, dropmat='^mat1[123]$',
      texmat={f'^mat{k}$': {'color': f'mat{k}_albedo.jpeg', 'normal': f'mat{k}_normal.png', 'rough': f'mat{k}_roughness.jpeg', 'metal': f'mat{k}_metallic.jpeg'} for k in range(1, 17)},
      tags=['harbor', 'building'], credit='harbor-breakfast-building.zip (user download, licensed by the user)'),
]
_last = {}
for _s in SPECS:
    if not _s['name'].startswith(('kit_', 'car_')): _last[_s['name']] = _s   # car_*: Southline web cars need its runtime wheel assembly + vertex-colour shader; dropped
SPECS = list(_last.values())
