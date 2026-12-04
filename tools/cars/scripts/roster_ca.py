# [cA] Car batch A (Dec 3): same fields as roster.py (R / INFO / garage ORDER), merged into it by the marked [cA] block at
# the end of roster.py, so every mkmanifest.py run keeps these cars. Prepared GLBs: tools/cars/cfg/<id>.json (prep.py),
# post steps (badge islands, texture paint-outs, livery strip) in each config's "post" note and tools/cars/cfg/texedits_ca.json,
# points in tools/cars/cfg/extra_ca.json. Specs are the stock road car unless the blurb says otherwise; sources in
# docs/car_specs.json. Model credits are in CREDITS.md / public/credits.txt only (credit=None here).
#   spec.tune.gears / final: the real gearbox; torquePeak / powerPeak / torqueLow / boost*: the torque curve's shape
#   (fractions of the redline, Vehicle.torqueAt)
IN = 'User download, source-models/incoming/'

def P(*a): return [(n, h, f) for n, h, f in a]

# garage order: each id goes in right after the id named
AFTER = [('mx5', 'ae86'), ('z432', 'mx5'), ('markii', 'laurel'), ('e36', 'e30'),
         ('p930', 'a90'), ('gt500', 'rtr'), ('viper', 'c6')]

R = {
 # ------------------------------------------------------------------------------------------------ street
 'mx5': dict(name='Mazda MX-5 Miata (NA, 1.6)', cls='street', plate='3MXA916',
   blurb='The 1989 original: a 960 kg roadster with a 116 hp twin-cam four, 50:50-ish balance and quick, talkative steering. Very little power, so carry speed and lean on the chassis; the tail comes round gently on a lift.',
   source=IN + 'mazda-miata-mx-5-na/source/miata.fbx', credit=None,
   resembles='1989-93 Mazda MX-5 Miata (NA, B6-ZE 1.6 twin-cam four, 5-speed)',
   spec=dict(drivetrain='RWD', powerKW=85, torqueNm=136, massKg=960, redline=7200, idle=850, cylinders=4, turbo=False, engine='i4', layout='front', weightFront=0.52,
             gears=5, topKmh=197, zeroTo100=8.8, tireF='185/60R14', tireR='185/60R14',
             tune=dict(gears=[3.136, 1.888, 1.33, 1.0, 0.814], final=4.3, torquePeak=0.76, powerPeak=0.9, torqueLow=0.62)),
   paints=P(('Classic Red', '#c0121a', 'solid'), ('Crystal White', '#ecece6', 'solid'), ('Mariner Blue', '#1d3a7a', 'solid'), ('Brilliant Black', '#0b0b0c', 'solid'),
            ('Silver Stone Metallic', '#a7abaf', 'metallic'), ('British Racing Green', '#1c3b2a', 'pearl'))),
 'z432': dict(name='Nissan Fairlady Z432 (PS30)', cls='street', plate='4ZDP432',
   blurb="1969's homologation Z: the Skyline GT-R's S20 twin-cam 24-valve six on triple carburetors, 1040 kg, a limited-slip diff and skinny bias-ply tires. Little grip, a howling top end and a tail that floats out early and stays easy to catch.",
   source=IN + '1972-nissan-fairlady-z-432-datsun-z432/source/FINAL_MODEL_432.zip -> FINAL_MODEL_432.fbx', credit=None,
   resembles='1969-73 Nissan Fairlady Z432 (PS30, S20 2.0 DOHC 24-valve inline-6, triple Mikuni-Solex 40PHH)',
   spec=dict(drivetrain='RWD', powerKW=118, torqueNm=177, massKg=1040, redline=7800, idle=1000, cylinders=6, turbo=False, engine='i6', layout='front', weightFront=0.53,
             gears=5, topKmh=210, zeroTo100=8.0, tireF='6.95H14', tireR='6.95H14',
             tune=dict(gears=[2.957, 1.858, 1.311, 1.0, 0.852], final=4.444, torquePeak=0.72, powerPeak=0.9, torqueLow=0.55)),
   paints=P(('Grand Prix Maroon', '#6b1a20', 'solid'), ('918 Orange', '#d4581c', 'solid'), ('White', '#e9e8e2', 'solid'), ('Silver Metallic', '#a8acb0', 'metallic'),
            ('Safari Gold', '#b8902e', 'metallic'), ('Dark Green', '#1f3a2c', 'solid'))),
 'markii': dict(name='Toyota Mark II Tourer V (JZX100, drift build)', cls='street', plate='8DRF100',
   blurb='The long-wheelbase four-door that rules Japanese drifting, built the usual way: the 1JZ-GTE on a big single turbo (about 400 PS), a 2-way diff, a stripped shell with a cage and a swan-neck wing. Lag, then a wall of boost; long and stable once it is sideways.',
   source=IN + 'toyota-mark-ii-jzx100-drift/source/1995 Toyota Mark II Drift Custom.zip -> 1995 Toyota Mark II Drift Custom.obj', credit=None,
   resembles='1996-2000 Toyota Mark II Tourer V (JZX100) as a typical D1-style street drift build: 1JZ-GTE 2.5 on a big single turbo (~294 kW), R154 5-speed, shorter 4.1 final drive, stripped and caged (representative build, not one specific car)',
   spec=dict(drivetrain='RWD', powerKW=294, torqueNm=510, massKg=1400, redline=7500, idle=900, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.54,
             gears=5, topKmh=240, zeroTo100=4.9, tireF='235/40R18', tireR='265/35R18',
             tune=dict(gears=[3.251, 1.955, 1.31, 1.0, 0.753], final=4.1, torquePeak=0.6, powerPeak=0.88, torqueLow=0.5, boostAt=0.42, boostBand=0.2, boostLow=0.5, spool=2.2)),
   paints=P(('Super White II', '#ecece8', 'solid'), ('Silver Metallic', '#a8acb0', 'metallic'), ('Black', '#0b0b0c', 'solid'), ('Dark Blue Mica', '#1c2a4a', 'pearl'),
            ('Gray Metallic', '#5a5e63', 'metallic'), ('Dark Red Mica', '#5a1219', 'pearl'))),
 'e36': dict(name='BMW M3 (E36, 3.0)', cls='street', plate='5EMK930',
   blurb='The first six-cylinder M3: a 286 PS 3.0 that pulls from low down and revs past 7000, near 50:50 balance and a 25% limited-slip diff. Calm and grippy at nine-tenths, then a long, progressive slide that is easy to hold.',
   source=IN + '1993-bmw-m3-coupe-e36/source/FINAL_MODEL_e36.zip -> FINAL_MODEL_e36.fbx', credit=None,
   resembles='1992-95 BMW M3 coupe (E36, European S50B30 3.0 inline-6 with VANOS, 5-speed)',
   spec=dict(drivetrain='RWD', powerKW=210, torqueNm=320, massKg=1460, redline=7200, idle=850, cylinders=6, turbo=False, engine='i6', layout='front', weightFront=0.51,
             gears=5, topKmh=250, zeroTo100=6.0, tireF='225/45R17', tireR='245/40R17',
             tune=dict(gears=[4.2, 2.49, 1.66, 1.24, 1.0], final=3.15, torquePeak=0.5, powerPeak=0.97, torqueLow=0.72)),
   paints=P(('Dakar Yellow', '#e8c21a', 'solid'), ('Estoril Blue', '#1f3c8c', 'metallic'), ('Avus Blue', '#2a4d8c', 'pearl'), ('Mugello Red', '#b3121a', 'solid'),
            ('Alpine White', '#ecece6', 'solid'), ('Cosmos Black', '#0d0e10', 'metallic'))),
 # ------------------------------------------------------------------------------------------------ sports
 'p930': dict(name='Porsche 911 Turbo 3.0 (930)', cls='sports', plate='6PTB930',
   blurb='The original "widowmaker": a 3.0 air-cooled flat-six with one big turbo and no intercooler, 61% of the weight over the rear wheels and a four-speed box. Nothing below 3500 rpm, then everything at once; lift mid-corner and the tail swings like a pendulum.',
   source=IN + 'free-1975-porsche-911-930-turbo/source/911_scene.blend', credit=None,
   resembles='1975-77 Porsche 911 Turbo 3.0 (930, single KKK turbo, no intercooler, 4-speed 930 gearbox)',
   spec=dict(drivetrain='RWD', powerKW=191, torqueNm=343, massKg=1140, redline=6800, idle=950, cylinders=6, turbo=True, engine='flat6', layout='rear', weightFront=0.39,
             gears=4, topKmh=250, zeroTo100=5.5, tireF='185/70R15', tireR='215/60R15',
             tune=dict(gears=[2.25, 1.304, 0.893, 0.656], final=4.0, torquePeak=0.59, powerPeak=0.81, torqueLow=0.5, boostAt=0.5, boostBand=0.15, boostLow=0.45, spool=1.6)),
   paints=P(('Guards Red', '#c3161c', 'solid'), ('Grand Prix White', '#ecece6', 'solid'), ('Black', '#0b0b0c', 'solid'), ('Silver Metallic', '#a8acb0', 'metallic'),
            ('Minerva Blue Metallic', '#1d2f55', 'metallic'), ('Copper Brown Metallic', '#6b3a22', 'metallic'))),
 'gt500': dict(name='Ford Mustang Shelby GT500 (2020)', cls='sports', plate='7SGT760',
   blurb='The supercharged 5.2 Predator V8: 760 hp, 847 Nm and a seven-speed dual-clutch, in a 1.9 t car with 56% on the nose. Traction is the limit in every low gear; it pushes on the way in and smokes the rears on the way out.',
   source=IN + '2020-ford-mustang-shelby-gt500/source/Final_Model.zip -> Final_Model.fbx', credit=None,
   resembles='2020 Ford Mustang Shelby GT500 (S550, Predator 5.2 supercharged cross-plane V8, Tremec 7-speed DCT)',
   spec=dict(drivetrain='RWD', powerKW=567, torqueNm=847, massKg=1900, redline=7500, idle=750, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.56,
             gears=7, topKmh=290, zeroTo100=3.6, tireF='305/30R20', tireR='315/30R20',
             tune=dict(gears=[3.14, 2.05, 1.43, 1.06, 0.84, 0.69, 0.56], final=3.73, torquePeak=0.67, powerPeak=0.97, torqueLow=0.78, shiftTime=0.08)),
   paints=P(('Velocity Blue', '#1d4f9c', 'metallic'), ('Race Red', '#b3121a', 'solid'), ('Oxford White', '#ecebe6', 'solid'), ('Shadow Black', '#0b0b0c', 'solid'),
            ('Twister Orange', '#d65a1a', 'pearl'), ('Grabber Lime', '#8fc31f', 'solid'))),
 'viper': dict(name='Dodge Viper SRT-10 ACR (2009)', cls='sports', plate='8VPR600',
   blurb='An 8.4 V10 with 760 Nm, Cup tires, a big wing and splitter, and no stability control at all. Huge grip and braking, a clutch that bites like a trap and a rear that lets go suddenly when it goes: fast, raw and unforgiving.',
   source=IN + '2009-dodge-viper-acr/source/2009 Dodge Viper ACR.glb', credit=None,
   resembles='2008-10 Dodge Viper SRT-10 ACR (ZB II, 8.4 V10, Tremec 6-speed, aero package and two-way adjustable dampers)',
   spec=dict(drivetrain='RWD', powerKW=447, torqueNm=760, massKg=1546, redline=6250, idle=750, cylinders=10, turbo=False, engine='v10', layout='front', weightFront=0.5,
             gears=6, topKmh=306, zeroTo100=3.6, tireF='295/30R18', tireR='345/30R19',
             tune=dict(gears=[2.26, 1.58, 1.19, 1.0, 0.77, 0.63], final=3.07, torquePeak=0.8, powerPeak=0.98, torqueLow=0.8)),
   paints=P(('Viper Red', '#b3121a', 'solid'), ('Viper Black', '#0b0b0c', 'solid'), ('Viper Very Orange', '#e05a12', 'solid'), ('Viper Snakeskin Green', '#33622c', 'pearl'),
            ('Viper Violet', '#3a1d5c', 'pearl'), ('Viper Bright White', '#ecece8', 'solid'))),
}

# "car nerd" card (manifest `info`), same keys as roster.INFO
INFO = {
 'mx5': dict(engine='1.6 L twin-cam inline-4 (B6-ZE)', gearbox='5-speed manual', years='1989-1993', powerRpm=6500, torqueRpm=5500,
             fact='Its designers tuned the exhaust note and the shifter feel as carefully as the suspension; the gear lever moves just 45 mm.'),
 'z432': dict(engine='2.0 L DOHC 24-valve inline-6 (S20)', gearbox='5-speed manual', years='1969-1973', powerRpm=7000, torqueRpm=5600,
              fact='The name counts the engine: 4 valves per cylinder, 3 carburetors, 2 camshafts. Only about 420 were built.'),
 'markii': dict(engine='2.5 L turbo inline-6 (1JZ-GTE VVT-i), big single turbo', gearbox='5-speed manual (R154)', years='1996-2000', powerRpm=6600, torqueRpm=4500,
                fact='Stock it made 280 PS on a single CT15 turbo; drifters swap in bigger turbos because the iron-block 1JZ shrugs them off.'),
 'e36': dict(engine='3.0 L inline-6 (S50B30, VANOS)', gearbox='5-speed manual', years='1992-1995', powerRpm=7000, torqueRpm=3600,
             fact='The first M3 with six cylinders, and the first BMW engine to vary its intake cam timing (VANOS).'),
 'p930': dict(engine='3.0 L air-cooled turbo flat-6', gearbox='4-speed manual', years='1975-1977', powerRpm=5500, torqueRpm=4000,
              fact='It has only four gears because the 911 gearbox of the day could not take the turbo\'s torque with five.'),
 'gt500': dict(engine='5.2 L supercharged V8 (Predator)', gearbox='7-speed dual-clutch (Tremec TR-9070)', years='2020-2022', powerRpm=7300, torqueRpm=5000,
               fact='The most powerful street-legal Ford of its day; its 2.65 L blower sits in the valley of the V8.'),
 'viper': dict(engine='8.4 L V10 (naturally aspirated)', gearbox='6-speed manual (Tremec TR6060)', years='2008-2010', powerRpm=6100, torqueRpm=5000,
               fact='In 2008 the ACR lapped the Nurburgring in 7:22.1, a record for a production car at the time.'),
}


def merge(roster):
    """lay batch A over roster.py's tables (called from the marked [cA] block at the end of roster.py)"""
    for k, v in R.items(): roster.R.setdefault(k, v)
    for k, v in INFO.items(): roster.INFO.setdefault(k, v)
    for k, after in AFTER:
        if k in roster.ORDER: continue
        i = roster.ORDER.index(after) + 1 if after in roster.ORDER else len(roster.ORDER)
        roster.ORDER.insert(i, k)
