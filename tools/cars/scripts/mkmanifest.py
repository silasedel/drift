# measure.json (prep.py) + static car data -> public/drift/cars/manifest.json, and copies car.glb into place.
#   python3 mkmanifest.py <work_dir> <project_root> [--merge] [--no-spec] [ids...]   (--no-spec: keep the old specs of the original ten)
#   --merge: cars not named keep their current manifest entry (dims, wheels, lamps...) and only get the static data
#   (name, class, blurb, spec, paints, plate, credit) from here and roster.py; named cars are rebuilt from measure.json.
import json, os, sys, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import roster
W, P = sys.argv[1], sys.argv[2]
MERGE = '--merge' in sys.argv
ONLY = [a for a in sys.argv[3:] if not a.startswith('--')]
DST = os.path.join(P, 'public', 'drift', 'cars')
LIB = 'Southline library: Models/Cars/'
NOLIC = 'author and license not recorded (Southline Models/catalog.csv: source unknown, license unknown; CREDITS.md has no per-model entry)'
CARS = [
 dict(id='kite', blurb='Light turbo four with a short wheelbase and modest power: the forgiving one. Easy to initiate, easy to catch.', name='Kaido Kite TR', cls='sedan',
      source=LIB + 'Sedans/Sedan 9 - Korean Sport Sedan/Sedan 9.blend', credit="User's Southline model library, 'Sedan 9 - Korean Sport Sedan'; " + NOLIC,
      resembles='2022 Hyundai Elantra N (compact 2.0 turbo sport sedan; front-drive in reality, set up here as a rear-drive drift build)',
      spec=dict(drivetrain='RWD', powerKW=206, torqueNm=392, massKg=1480, redline=6800, idle=850, cylinders=4, turbo=True, engine='i4', layout='front', weightFront=0.57,
                gears=6, topKmh=250, zeroTo100=5.4, tireF='245/35R19', tireR='245/35R19'),
      paints=[('Tidewater Blue', '#5d96d8', 'solid'), ('Pit Lane Gray', '#6c7278', 'metallic'), ('Night Shift Black', '#0a0b0d', 'pearl'), ('Paper Crane White', '#eceeec', 'solid'), ('Redline Pearl', '#b01219', 'pearl'), ('Night Harbor Blue', '#1b3c88', 'metallic')]),
 dict(id='brawler', blurb='Modern 5.0 V8 fastback. Big torque everywhere, long slides on the throttle, heavy nose.', name='Harlan Brawler GT', cls='muscle',
      source=LIB + 'Coupes/Coupe 2 - American V8 Muscle/Coupe 2.blend', credit="User's Southline model library, 'Coupe 2 - American V8 Muscle'; " + NOLIC,
      resembles='2024 Ford Mustang Dark Horse (S650, 5.0 V8 fastback)',
      spec=dict(drivetrain='RWD', powerKW=373, torqueNm=567, massKg=1790, redline=7500, idle=750, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.54,
                gears=6, topKmh=267, zeroTo100=4.4, tireF='255/40R19', tireR='275/40R19'),
      paints=[('Stormfront Blue', '#22344f', 'metallic'), ('Stoplight Red', '#b8141a', 'solid'), ('Loud Blue', '#1b76d0', 'solid'), ('Blackout', '#0a0b0d', 'metallic'), ('Whiteout Pearl', '#eceeed', 'pearl'), ('Deep Woods Green', '#1e4a30', 'metallic')]),
 dict(id='sledge', blurb='Big-block classic on tall sidewalls. Soft, slow steering and a tidal wave of torque: huge lazy drifts.', name="Dixon Sledge '70", cls='classic',
      source=LIB + 'Coupes/Coupe 4 - 1970 American Muscle Coupe/FINAL_MODEL_SS.fbx', credit="User's Southline model library, 'Coupe 4 - 1970 American Muscle Coupe': user-provided download, licensed by the user (confirmed Nov 17 in Models/catalog.csv); original author not named",
      resembles='1970 Chevrolet Chevelle SS 454 (LS6 big-block hardtop)',
      spec=dict(drivetrain='RWD', powerKW=336, torqueNm=678, massKg=1750, redline=6000, idle=800, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.57,
                gears=4, topKmh=210, zeroTo100=6.1, tireF='F70-14', tireR='F70-14'),
      paints=[('Cherry Cola', '#8a1620', 'solid'), ('Quarter Mile Blue', '#17305c', 'metallic'), ('Asphalt Black', '#08090a', 'solid'), ('Backroad Green', '#1f3d2b', 'metallic'), ('High Noon Yellow', '#e9b616', 'solid'), ('Burnout Silver', '#a9adb0', 'metallic')]),
 dict(id='sturm', blurb='Rear-engined flat-six that revs to 9000. Enormous traction and a pendulum tail: precise or punishing.', name='Kessler Sturm RS', cls='sports',
      source=LIB + 'Supercars/Super Car 4 - Rear-Engine Track Coupe/Super Car 4.blend', credit="User's Southline model library, 'Super Car 4 - Rear-Engine Track Coupe'; " + NOLIC,
      resembles='2023 Porsche 911 GT3 RS (992, rear-engined 4.0 flat-six track coupe)',
      spec=dict(drivetrain='RWD', powerKW=386, torqueNm=465, massKg=1450, redline=9000, idle=900, cylinders=6, turbo=False, engine='flat6', layout='rear', weightFront=0.39,
                gears=7, topKmh=296, zeroTo100=3.2, tireF='275/35R20', tireR='335/30R21'),
      paints=[('Curbstone Red', '#c2141b', 'solid'), ('Switchback Silver', '#a4a8ac', 'metallic'), ('Slipstream Blue', '#1c6cc0', 'solid'), ('Green Flag', '#2c8a3c', 'solid'), ('Yellow Flag', '#f0c20c', 'solid'), ('Guardrail White', '#e8e8e3', 'solid')]),
 dict(id='roan', blurb='Light 1960s pony coupe with a small-block V8 on skinny tires. Modest grip, friendly breakaway: slides at any speed.', name="Dixon Roan '65", cls='classic',
      source=LIB + 'Coupes/Coupe 5 - 1965 American Pony Coupe/FINAL_MODEL_65.fbx', credit="User's Southline model library, 'Coupe 5 - 1965 American Pony Coupe': user-provided download, licensed by the user (confirmed Nov 17 in Models/catalog.csv); original author not named",
      resembles='1965 Ford Mustang hardtop (289 HiPo small-block V8)',
      spec=dict(drivetrain='RWD', powerKW=202, torqueNm=423, massKg=1300, redline=6500, idle=800, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.55,
                gears=4, topKmh=200, zeroTo100=7.0, tireF='205/70R14', tireR='205/70R14'),
      paints=[('Barn Door Red', '#a3161c', 'solid'), ('Diner Cream', '#e9e6da', 'solid'), ('Blue Ribbon', '#16346e', 'metallic'), ('Pine Hollow Green', '#22402f', 'metallic'), ('Butter Yellow', '#e6d27a', 'solid'), ('Lacquer Black', '#08090a', 'solid')]),
 dict(id='lama', blurb='1980s flat-twelve wedge with side strakes and a wide tail. Smooth power and a long wheelbase make big, stable arcs.', name="Corsa Lama '86", cls='super',
      source=LIB + 'Supercars/Super Car 6 - Classic Wedge Mid-Engine Sports Coupe/Super Car 6.blend', credit="User's Southline model library, 'Super Car 6 - Classic Wedge Mid-Engine Sports Coupe'; " + NOLIC,
      resembles='1986 Ferrari Testarossa (mid-engined 4.9 flat-twelve)',
      spec=dict(drivetrain='RWD', powerKW=287, torqueNm=490, massKg=1506, redline=6800, idle=900, cylinders=12, turbo=False, engine='v12', layout='mid', weightFront=0.41,
                gears=5, topKmh=290, zeroTo100=5.3, tireF='225/50R16', tireR='255/50R16'),
      paints=[('Sunset Strip Red', '#c4161c', 'solid'), ('Boardwalk White', '#eeeeea', 'solid'), ('Cassette Black', '#0a0a0b', 'solid'), ('Neon Lemon', '#f2c010', 'solid'), ('Mirrorball Silver', '#a8acb0', 'metallic'), ('Synth Blue', '#1d4f8f', 'metallic')]),
 dict(id='tempesta', blurb='Flagship V12 wedge, all intakes and wing. Huge naturally aspirated power that builds to a scream: wide, heavy and spectacular sideways.', name='Tauro Tempesta', cls='super',
      source=LIB + 'Supercars/Super Car 1 - Italian V12 Roadster/Super Car 1.blend', credit="User's Southline model library, 'Super Car 1 - Italian V12 Roadster'; author not recorded, Southline Models/catalog.csv marks it 'looks extracted from a racing game; personal use only'",
      resembles='Lamborghini Aventador SVJ Roadster (6.5 V12; all-wheel drive in reality, set up here as a rear-drive drift build)',
      spec=dict(drivetrain='RWD', powerKW=566, torqueNm=720, massKg=1575, redline=8700, idle=950, cylinders=12, turbo=False, engine='v12', layout='mid', weightFront=0.43,
                gears=7, topKmh=350, zeroTo100=2.9, tireF='255/30R20', tireR='355/25R21'),
      paints=[('Toxic Lime', '#8fc31f', 'pearl'), ('Lava Flow Orange', '#e2620e', 'pearl'), ('Wasp Yellow', '#f2c40f', 'solid'), ('Storm Cloud Matte', '#5a5d61', 'matte'), ('Salt Flat White', '#eceeed', 'solid'), ('Blacklight Violet', '#3a1d5c', 'candy')]),
 dict(id='veloce', blurb='Wide-body 1980s twin-turbo V8, mid-engined and feather light. Nothing, nothing, then all the boost at once: quick hands required.', name="Corsa Veloce '87", cls='super',
      source="User download 'Old Ferrarri Lookin Drift Car.zip' -> source/lb-works_ferrari_f40_-__free.glb", credit='User-supplied model download (wide-body 1980s supercar, GLB export); the archive carries no license or readme and names no author',
      resembles='1987 Ferrari F40 with a Liberty Walk (LB-Works) wide-body kit (mid-engined 2.9 twin-turbo V8)',
      spec=dict(drivetrain='RWD', powerKW=352, torqueNm=577, massKg=1250, redline=7750, idle=1000, cylinders=8, turbo=True, engine='v8', layout='mid', weightFront=0.42,
                gears=5, topKmh=324, zeroTo100=4.1, tireF='245/40R17', tireR='335/35R17'),
      paints=[('Pit Wall Red', '#c4161c', 'solid'), ('Sodium Yellow', '#f2bf10', 'solid'), ('Wide Body White', '#eef0ee', 'pearl'), ('Soot Black', '#0a0a0b', 'solid'), ('Coastline Blue', '#1f5fa8', 'metallic'), ('Wastegate Gray', '#3a3d42', 'metallic')]),
 dict(id='skoll', blurb='Mid-engined twin-turbo V8 with 1600 hp. The fastest and hardest to tame: boost arrives like a switch.', name='Valdr Skoll', cls='hyper',
      source="User download 'Jesko-Looking Hypercar.zip' -> source/FINAL_MODEL_AT.zip -> FINAL_MODEL_AT.fbx", credit='User-supplied model download (hypercar, FBX with textures); the archive carries no license or readme and names no author',
      resembles='Koenigsegg Jesko Attack (mid-engined 5.0 twin-turbo V8 hypercar, 1600 hp on E85)',
      spec=dict(drivetrain='RWD', powerKW=1193, torqueNm=1500, massKg=1420, redline=8500, idle=950, cylinders=8, turbo=True, engine='v8', layout='mid', weightFront=0.43,
                gears=9, topKmh=480, zeroTo100=2.5, tireF='265/35R20', tireR='325/30R21'),
      paints=[('Forge Orange', '#d9600f', 'pearl'), ('Permafrost White', '#e9ebee', 'pearl'), ('Bare Weave Gray', '#2b2e33', 'metallic'), ('Cold Sea Blue', '#0e3a7a', 'candy'), ('Blood Moon', '#8c0f1c', 'candy'), ('Raw Alloy', '#b9bec4', 'metallic')]),
]
EXTRA = json.load(open(os.path.join(W, 'cfg', 'extra.json'))) if os.path.exists(os.path.join(W, 'cfg', 'extra.json')) else {}
r3 = lambda v: round(float(v), 3)
SRC = 'User download, source-models/'
CARS += [
 dict(id='missile', blurb='Wide-body turbo four built for one job. Light, short and eager: flicks in on a thought and holds angle all day.', name='Kaido Missile S', cls='coupe',
      source=SRC + 'nissan-silvia-s15-custom/source/s15.fbx', credit='User-supplied model download (custom wide-body coupe, FBX); licensed by the user',
      resembles='Nissan Silvia S15 Spec-R with a wide-body drift kit (SR20DET turbo four)',
      spec=dict(drivetrain='RWD', powerKW=257, torqueNm=430, massKg=1210, redline=7600, idle=950, cylinders=4, turbo=True, engine='i4', layout='front', weightFront=0.54,
                gears=6, topKmh=245, zeroTo100=4.9, tireF='235/40R18', tireR='265/35R18'),
      paints=[('Primer Silver', '#9aa0a6', 'metallic'), ('Zip Tie White', '#ecece8', 'solid'), ('Touge Teal', '#12787c', 'metallic'), ('Hot Pink Slip', '#d81b72', 'solid'), ('Midnight Run Purple', '#2c1a55', 'candy'), ('Clutch Kick Orange', '#e8590c', 'solid')]),
 dict(id='spindle', blurb='Twin-rotor turbo that revs to nine thousand. Featherweight and perfectly balanced: precise, peaky and very quick to rotate.', name='Hoshi Spindle RE', cls='coupe',
      source=SRC + '2010-r-magic-fd-armor-mazda-rx-7-fd3s/source/FINAL_MODEL_RMAGIC.fbx', credit='User-supplied model download (tuner wide-body rotary coupe, FBX with textures); licensed by the user',
      resembles='Mazda RX-7 FD3S with an R-Magic body kit (13B twin-rotor turbo)',
      spec=dict(drivetrain='RWD', powerKW=294, torqueNm=420, massKg=1260, redline=9000, idle=1000, cylinders=2, turbo=True, engine='rotary', layout='front', weightFront=0.5,
                gears=5, topKmh=270, zeroTo100=4.5, tireF='255/35R18', tireR='285/30R18'),
      paints=[('Apex Seal Black', '#0b0c0e', 'metallic'), ('Rotor Red', '#b5121b', 'solid'), ('Brap Yellow', '#f0c419', 'solid'), ('Dorito Orange', '#e06a12', 'pearl'), ('Rising Sun White', '#eeeeea', 'pearl'), ('Port Blue', '#1a4f9c', 'metallic')]),
 dict(id='ronin', blurb='Twin-turbo straight six in a square-shouldered coupe, converted to rear drive. Stable, torquey and happy at big angle.', name='Kaido Ronin R', cls='coupe',
      source=SRC + '2006-sunline-racing-nissan-skyline-gt-r-r34/source/FINAL_MODEL_R6.fbx', credit='User-supplied model download (tuner straight-six coupe, FBX with textures); licensed by the user',
      resembles='Nissan Skyline GT-R R34 (Sunline Racing); all-wheel drive in reality, set up here as a rear-drive drift build',
      spec=dict(drivetrain='RWD', powerKW=368, torqueNm=560, massKg=1540, redline=8200, idle=950, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.55,
                gears=6, topKmh=290, zeroTo100=4.3, tireF='265/35R18', tireR='265/35R18'),
      paints=[('Wangan Blue', '#1f3f9a', 'pearl'), ('Shift Light White', '#ededea', 'solid'), ('Gunsmoke Gray', '#4a4e54', 'metallic'), ('Midnight Oil Purple', '#2a1e4a', 'candy'), ('Tail Light Red', '#b3121a', 'solid'), ('Ink Black', '#09090b', 'solid')]),
 dict(id='kaiju', blurb='Big single-turbo straight six in a long grand tourer. Lazy off boost, monstrous on it: smoke for the whole straight.', name='Hoshi Kaiju 3.0', cls='coupe',
      source=SRC + 'toyota-supra-a80-1993/source/supra.obj', credit='User-supplied model download (1990s grand tourer, OBJ); licensed by the user',
      resembles='1993 Toyota Supra A80 (2JZ straight six, single-turbo drift build)',
      spec=dict(drivetrain='RWD', powerKW=441, torqueNm=720, massKg=1520, redline=7400, idle=900, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.53,
                gears=6, topKmh=300, zeroTo100=3.9, tireF='255/35R18', tireR='295/30R18'),
      paints=[('Lava Lamp Orange', '#e4570f', 'pearl'), ('Bubble Era White', '#efefea', 'pearl'), ('Stock Block Silver', '#a6aaae', 'metallic'), ('Monster Green', '#1f6b3a', 'metallic'), ('Deep End Blue', '#14357c', 'metallic'), ('Tar Black', '#0a0a0b', 'solid')]),
 dict(id='rival', blurb='Race-bred V8 coupe in its famous silver and blue war paint. Razor-sharp turn-in, linear power and a wing that means it.', name='Kessler Rival GT', cls='sports',
      source=SRC + '2005-bmw-m3-e46-gtr-nfs-most-wanted/source/FINAL_MODEL_MW.fbx', credit='User-supplied model download (silver and blue liveried V8 race coupe, FBX with textures); licensed by the user',
      resembles='BMW M3 GTR (E46) in the Need for Speed Most Wanted livery (4.0 V8)',
      spec=dict(drivetrain='RWD', powerKW=331, torqueNm=480, massKg=1280, redline=8200, idle=950, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.5,
                gears=6, topKmh=295, zeroTo100=3.8, tireF='265/35R18', tireR='285/35R18'),
      paints=[('Blacklist Silver', '#f4f4f2', 'metallic'), ('Pursuit Ice', '#bcd4ee', 'metallic'), ('Heat Level Gold', '#e6c36a', 'metallic'), ('Roadblock Red', '#e58a84', 'metallic'), ('Safehouse Green', '#a9d6b0', 'metallic'), ('Night Chase Gray', '#8a8d92', 'metallic')]),
]
# [roster] real names, classes, specs and the new cars come from roster.py (ids unchanged)
ORDER = roster.ORDER
for c in CARS:
    r = roster.R.get(c['id'])
    if not r: continue
    for k in ('name', 'blurb', 'resembles', 'source', 'credit', 'plate'):
        if k in r: c[k] = r[k]
    if 'cls' in r: c['cls'] = r['cls']
    sp = dict(c['spec']); add = {} if '--no-spec' in sys.argv else roster.SPEC.get(c['id'], {})
    for k, v in add.items():
        if k == 'tune': sp['tune'] = {**sp.get('tune', {}), **v}
        elif v is None: sp.pop(k, None)
        else: sp[k] = v
    c['spec'] = sp
have = {c['id'] for c in CARS}
for k, r in roster.R.items():
    if k not in have and 'spec' in r: CARS.append(dict(id=k, **r))
CARS = [c for c in CARS if c['id'] in ORDER]          # roan, sledge, kite and lama are retired (their files stay on disk)
CARS.sort(key=lambda c: ORDER.index(c['id']))
OLD = {}
if MERGE and os.path.exists(os.path.join(DST, 'manifest.json')):
    OLD = {e['id']: e for e in json.load(open(os.path.join(DST, 'manifest.json')))['cars']}
out = []
def static(c):
    return {'name': c['name'], 'class': c['cls'], 'blurb': c['blurb'], 'source': c['source'], 'credit': c['credit'], 'resembles': c['resembles'],
            'spec': c['spec'], 'paints': [p[1] for p in c['paints']], 'paintInfo': [{'name': p[0], 'hex': p[1], 'finish': p[2]} for p in c['paints']], 'plate': c.get('plate'), 'info': roster.INFO.get(c['id'])}
for c in CARS:
    if MERGE and c['id'] not in ONLY and c['id'] in OLD:
        e = dict(OLD[c['id']]); e.update(static(c)); e.pop('plateTag', None)
        x = EXTRA.get(c['id'], {})
        for k in ('materials', 'lampGain', 'roleMap', 'notes', 'driver', 'lampAtlas', 'lampSpots', 'plates', 'split'):
            if k in x: e[k] = x[k]
        out.append(e); continue
    if ONLY and c['id'] not in ONLY and not os.path.exists(os.path.join(DST, c['id'], 'car.glb')): continue
    mp = os.path.join(W, 'out', c['id'], 'measure.json')
    if not os.path.exists(mp): continue
    m = json.load(open(mp)); x = EXTRA.get(c['id'], {})
    os.makedirs(os.path.join(DST, c['id']), exist_ok=True)
    if not ONLY or c['id'] in ONLY: shutil.copyfile(os.path.join(W, 'out', c['id'], 'car.glb'), os.path.join(DST, c['id'], 'car.glb'))
    wh = m['wheels']
    # symmetric, exact: x = +-track/2 per axle, z = +-wheelbase/2, y = wheel radius above the ground plane
    tf = 0.5 * (wh[1][0] - wh[0][0]); tr = 0.5 * (wh[3][0] - wh[2][0]); wb2 = 0.5 * m['wheelbase']
    wheels = [[r3(wh[0][0]), r3(wh[0][1]), r3(wh[0][2])], [r3(wh[1][0]), r3(wh[1][1]), r3(wh[1][2])], [r3(wh[2][0]), r3(wh[2][1]), r3(wh[2][2])], [r3(wh[3][0]), r3(wh[3][1]), r3(wh[3][2])]]
    rF = 0.5 * (m['wheelR'][0] + m['wheelR'][1]); rR = 0.5 * (m['wheelR'][2] + m['wheelR'][3])
    wF = 0.5 * (m['wheelW'][0] + m['wheelW'][1]); wR = 0.5 * (m['wheelW'][2] + m['wheelW'][3])
    sym = lambda p: None if not p or not p[0] or not p[1] else [[-r3(0.5 * (p[1][0] - p[0][0])), r3(0.5 * (p[0][1] + p[1][1])), r3(0.5 * (p[0][2] + p[1][2]))], [r3(0.5 * (p[1][0] - p[0][0])), r3(0.5 * (p[0][1] + p[1][1])), r3(0.5 * (p[0][2] + p[1][2]))]]
    head = x.get('headlights') or sym(m['headlights']) or []
    tail = x.get('taillights') or sym(m['taillights']) or []
    e = {
        'id': c['id'], 'name': c['name'], 'class': c['cls'], 'blurb': c['blurb'], 'source': c['source'], 'credit': c['credit'], 'resembles': c['resembles'],
        'tris': m['tris'], 'bytes': os.path.getsize(os.path.join(DST, c['id'], 'car.glb')),
        'dims': {'length': m['dims']['length'], 'width': x.get('width', m.get('bodyWidth', m['dims']['width'])), 'height': m['dims']['height'], 'wheelbase': r3(m['wheelbase']),
                 'trackF': r3(m['trackF']), 'trackR': r3(m['trackR']), 'wheelRadius': r3(0.5 * (rF + rR)), 'wheelWidth': r3(0.5 * (wF + wR)),
                 'wheelRadiusF': r3(rF), 'wheelRadiusR': r3(rR), 'wheelWidthF': r3(wF), 'wheelWidthR': r3(wR),
                 'front': r3(-m['front']), 'rear': r3(-m['rear']), 'widthMirrors': m['dims']['width'],
                 'groundClearance': m.get('groundClearance'), 'noseClearance': m.get('noseClearance'), 'tailClearance': m.get('tailClearance')},
        'wheels': wheels,
        'exhausts': x.get('exhausts', []), 'headlights': head, 'taillights': tail,
        'lampGlow': {'head': x.get('headGlow') or sym(m.get('headGlow')) or head, 'tail': x.get('tailGlow') or sym(m.get('tailGlow')) or tail,
                     'headColor': x.get('headColor', '#fff3e0'), 'size': x.get('glowSize', 0.42)},
        'spec': c['spec'],
        'paints': [p[1] for p in c['paints']],
        'paintInfo': [{'name': p[0], 'hex': p[1], 'finish': p[2]} for p in c['paints']],
        'plate': c.get('plate'), 'info': roster.INFO.get(c['id']),
    }
    for k in ('materials', 'lampGain', 'roleMap', 'notes', 'driver', 'lampAtlas', 'lampSpots', 'plates', 'split'):
        if k in x: e[k] = x[k]
    out.append(e)
json.dump({'version': 1, 'starter': roster.STARTER, 'frame': 'forward -Z, right +X, up +Y; origin on the ground under the mid-wheelbase; meters', 'wheelOrder': ['FL', 'FR', 'RL', 'RR'], 'cars': out},
          open(os.path.join(DST, 'manifest.json'), 'w'), indent=1)
print('manifest:', [(e['id'], e['tris'], round(e['bytes'] / 1e6, 2)) for e in out])
