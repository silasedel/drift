# [evrace] EVs, rally/unique cars and race cars (Dec 3): same fields as roster.py (R / INFO / garage ORDER), merged into it
# by the marked [evrace] block at the end of roster.py, so every mkmanifest.py run keeps them. Prepared GLBs: tools/cars/cfg/<id>.json
# (prep.py), clean-up (badges and lettering painted out, emblem geometry removed) in tools/cars/cfg/post_evrace.json
# (tools/cars/scripts/post_evrace.py), points in tools/cars/cfg/extra_evrace.json. Specs are the stock car (race cars:
# the homologated car without balance-of-performance restrictors); sources in docs/car_specs.json and CREDITS.md.
# Classes: 'ev', 'rally' (rally and one-off cars), 'gt' (GT3 / GT4 race cars), 'prototype' (Le Mans prototypes), and the
# Lexus in 'sports'. Race cars carry no plates. credit is None: the credits live in CREDITS.md / public/credits.txt only.
#   spec.tune: the real gearbox where published (gears / final), the torque curve's shape, the AWD split (rearSplit);
#   spec.electric: motor drive (Vehicle.torqueAt); the Taycan's two-speed rear box is gears [1st, 2nd] over the 8.05 reduction.
IN = 'User download, source-models/incoming/'

def P(*a): return [(n, h, f) for n, h, f in a]

AFTER = [('ioniq5n', 'tesla'), ('taycan', 'ioniq5n'), ('nevera', 'taycan'), ('lc500', 'a90'),
         ('delta', 'nevera'), ('sti', 'delta'), ('hoonicorn', 'sti'),
         ('zgt4', 'hoonicorn'), ('m4gt3', 'zgt4'), ('amggt3', 'm4gt3'), ('lc70', 'amggt3'), ('r18', 'lc70')]

R = {
 # ------------------------------------------------------------------------------------------------ EV
 'ioniq5n': dict(name='Hyundai Ioniq 5 N', cls='ev', plate='8NKT214', credit=None,
   blurb='Two motors, 609 hp on N Grin Boost and 2.2 t, with tricks no other EV has: N e-shift acts out an eight-speed box with real shift jolts, N Active Sound+ plays a turbo four through the speakers, and N Drift Optimizer sends most of the torque rearward and kicks it like a dropped clutch. A heavy car that genuinely wants to slide.',
   source=IN + '2024-hyundai-ioniq-5-n/source/FINAL_MODEL.zip -> FINAL_MODEL.fbx',
   resembles='2024 Hyundai Ioniq 5 N (dual-motor all-wheel drive, 448 kW with N Grin Boost, N e-shift, N Active Sound+, N Drift Optimizer)',
   spec=dict(drivetrain='AWD', electric=True, powerKW=448, torqueNm=770, massKg=2200, redline=21000, idle=0, cylinders=0, turbo=False, engine='electric', layout='front', weightFront=0.53,
             gears=1, topKmh=260, zeroTo100=3.4, tireF='275/35 R21 (Pirelli P Zero)', tireR='275/35 R21 (Pirelli P Zero)',
             tune=dict(gears=[1.0], final=10.65, reverse=4, rearSplit=0.78, shiftTime=0)),
   paints=P(('Performance Blue Matte', '#5f7f9e', 'matte'), ('Performance Blue', '#4f7598', 'solid'), ('Soultronic Orange Pearl', '#c9581f', 'pearl'),
            ('Atlas White', '#e9eae6', 'solid'), ('Abyss Black Pearl', '#101215', 'pearl'), ('Ecotronic Gray Pearl', '#5d6266', 'pearl'))),
 'taycan': dict(name='Porsche Taycan Turbo GT (Weissach package)', cls='ev', plate='7PWG508', credit=None,
   blurb='The fastest Taycan, stripped of its rear seats and given a fixed wing: 1034 hp in launch overboost, a two-speed gearbox on the rear motor and rear-axle steering. Planted, precise and enormously quick; heavy, so it slides only when you mean it.',
   source=IN + '2025-porsche-taycan-turbo-gt-weissach-package/source/FINAL_MODEL_25W.zip -> FINAL_MODEL_25W.fbx',
   resembles='2025 Porsche Taycan Turbo GT with Weissach package (dual-motor all-wheel drive, two-speed rear transmission, 760 kW overboost)',
   spec=dict(drivetrain='AWD', electric=True, powerKW=760, torqueNm=1340, massKg=2220, redline=19000, idle=0, cylinders=0, turbo=False, engine='electric', layout='front', weightFront=0.48,
             gears=2, topKmh=305, zeroTo100=2.2, tireF='265/35 R21 (Pirelli P Zero Trofeo RS)', tireR='305/30 R21 (Pirelli P Zero Trofeo RS)',
             tune=dict(gears=[1.933, 1.0], final=8.05, reverse=4, rearSplit=0.65, shiftTime=0.12)),
   paints=P(('Purple Sky Metallic', '#4b2f7a', 'metallic'), ('GT Silver Metallic', '#a9acaf', 'metallic'), ('Ice Grey Metallic', '#8f969b', 'metallic'),
            ('Carrara White Metallic', '#e8e8e4', 'metallic'), ('Jet Black Metallic', '#111214', 'metallic'), ('Carmine Red', '#9c1020', 'solid'))),
 'nevera': dict(name='Rimac Nevera R', cls='ev', plate='3RMV771', credit=None,
   blurb='Four motors, one per wheel, and 2107 hp: the quickest-accelerating road car there is, 0-100 km/h in 1.81 s. The R adds a fixed wing and Cup 2R tires. Torque vectoring makes 2.2 t feel light, but there is no hiding that much power at the rear on a lift.',
   source=IN + 'rimac-nevera-r-2025-wwwvecarzcom/source/2025_rimac_nevera_r.glb',
   resembles='2025 Rimac Nevera R (four-motor all-wheel drive with torque vectoring, 1571 kW)',
   spec=dict(drivetrain='AWD', electric=True, powerKW=1571, torqueNm=2340, massKg=2200, redline=21000, idle=0, cylinders=0, turbo=False, engine='electric', layout='mid', weightFront=0.47,
             gears=1, topKmh=412, zeroTo100=1.8, tireF='275/35 R20 (Michelin Pilot Sport Cup 2 R)', tireR='315/30 R21 (Michelin Pilot Sport Cup 2 R)',
             tune=dict(gears=[1.0], final=6.4, reverse=4, rearSplit=0.6, shiftTime=0)),
   paints=P(('Forest Green Matte', '#2b4234', 'matte'), ('Silver Metallic', '#a8acb0', 'metallic'), ('Gloss White', '#ebebe8', 'solid'),
            ('Carbon Black', '#0d0e10', 'metallic'), ('Deep Blue Metallic', '#1b2f5c', 'metallic'), ('Signal Orange', '#d4561b', 'pearl'))),
 # ------------------------------------------------------------------------------------------------ sports
 'lc500': dict(name='Lexus LC 500 (Artisan Spirits Black Label GT)', cls='sports', plate='6LXA932', credit=None,
   blurb='Lexus\'s grand tourer with the free-revving 5.0 V8 and a ten-speed automatic, here in the Artisan Spirits Black Label GT aero kit: splitter, side blades and a swan-neck wing. Heavy and long, a Torsen rear and a lovely engine: it slides wide, slow and smooth.',
   source=IN + '2017-lexus-lc-500-artisan-spirits-black-label-gt/source/FINAL_MODEL_5.zip -> FINAL_MODEL_5.fbx',
   resembles='2017-2020 Lexus LC 500 (2UR-GSE 5.0 V8) with the Artisan Spirits Black Label GT body kit (a road-car tuner kit, not the Super GT race car)',
   spec=dict(drivetrain='RWD', powerKW=351, torqueNm=540, massKg=1935, redline=7300, idle=650, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.52,
             gears=10, topKmh=270, zeroTo100=4.7, tireF='245/40RF21', tireR='275/35RF21',
             tune=dict(gears=[4.923, 3.153, 2.349, 1.879, 1.462, 1.193, 1.0, 0.792, 0.640, 0.598], final=2.937, torquePeak=0.66, powerPeak=0.97, torqueLow=0.72)),
   paints=P(('Structural Blue', '#1c3f8f', 'pearl'), ('Ultra White', '#ecece8', 'solid'), ('Caviar', '#0c0d0f', 'metallic'),
            ('Radiant Red Contrast Layering', '#9e1018', 'candy'), ('Nebula Gray Pearl', '#6e7276', 'pearl'), ('Flare Yellow', '#e4b51c', 'pearl'))),
 # ------------------------------------------------------------------------------------------------ rally / one-off
 'delta': dict(name='Lancia Delta HF Integrale Evoluzione II', cls='rally', plate='4DTA582', credit=None,
   blurb='The last of the six-time world rally champions: a boxy five-door with a 2.0 turbo four, permanent all-wheel drive split 47:53 and a Torsen rear. Short, nose-heavy and alive on a lift: flick it, catch it, keep the turbo spinning.',
   source=IN + 'free-lancia-delta-hf-integrale-evo-2/source/Integrale HF.zip -> Integrale HF.fbx',
   resembles='1993-94 Lancia Delta HF Integrale Evoluzione II (2.0 16v turbo, permanent four-wheel drive)',
   spec=dict(drivetrain='AWD', powerKW=158, torqueNm=314, massKg=1340, redline=6500, idle=850, cylinders=4, turbo=True, engine='i4', layout='front', weightFront=0.6,
             gears=5, topKmh=220, zeroTo100=5.7, tireF='205/45 R16', tireR='205/45 R16',
             tune=dict(gears=[3.5, 2.176, 1.519, 1.132, 0.929], final=3.111, torquePeak=0.4, powerPeak=0.88, torqueLow=0.55, boostAt=0.3, boostBand=0.18, boostLow=0.55, spool=2.2, rearSplit=0.53)),
   paints=P(('Rosso Monza', '#b3141b', 'solid'), ('Bianco', '#ecece6', 'solid'), ('Giallo Ginestra', '#e8bb12', 'solid'),
            ('Verde York', '#1f3b2c', 'metallic'), ('Blu Lancia', '#1c2f5a', 'metallic'), ('Nero', '#0b0b0c', 'solid'))),
 'sti': dict(name='Subaru Impreza WRX STI (GD, widebody)', cls='rally', plate='5SBR306', credit=None,
   blurb='The hawk-eye STI with the EJ257 boxer\'s off-beat rumble, a driver-controlled centre diff split 41:59 and a rally-style wide-body, lamp pod and wing. Grippy and forgiving; a lift or a handbrake swings it, the turbo pulls it straight.',
   source=IN + '2006-subaru-impreza-wrx-sti-nfs-mobile-widebody/source/FINAL_NFM.zip -> FINAL_NFM.fbx',
   resembles='2006-07 Subaru Impreza WRX STI (GD, EJ257 2.5 turbo boxer four, DCCD all-wheel drive) with a rally-style wide-body kit',
   spec=dict(drivetrain='AWD', powerKW=224, torqueNm=407, massKg=1495, redline=7000, idle=800, cylinders=4, turbo=True, engine='flat4', layout='front', weightFront=0.59,
             gears=6, topKmh=255, zeroTo100=5.0, tireF='225/45 R17', tireR='225/45 R17',
             tune=dict(gears=[3.636, 2.375, 1.761, 1.346, 0.971, 0.756], final=3.9, torquePeak=0.57, powerPeak=0.86, torqueLow=0.55, boostAt=0.38, boostBand=0.18, boostLow=0.5, spool=2.4, rearSplit=0.59)),
   paints=P(('WR Blue Pearl', '#1f4ea6', 'pearl'), ('Crystal Gray Metallic', '#5a5f65', 'metallic'), ('Satin White Pearl', '#e9eae5', 'pearl'),
            ('Obsidian Black Pearl', '#0c0d10', 'pearl'), ('Garnet Red Pearl', '#7c1219', 'pearl'), ('Urban Gray Metallic', '#8a8e92', 'metallic'))),
 'hoonicorn': dict(name='Ford Mustang "Hoonicorn" (1965, V2)', cls='rally', plate=None, credit=None,
   blurb='A 1965 Mustang coupe rebuilt as an all-wheel-drive gymkhana weapon: a 6.7 L V8 on two turbos and methanol, 1400 hp, a six-speed sequential and a hydraulic handbrake. All-wheel drive, but built to slide: it goes sideways on the throttle at any speed and keeps going.',
   source=IN + 'hoonicorn-ken-block/source/hoonicorn-_a_tribute_to_ken_block_updated.glb',
   resembles='The 1965 Ford Mustang "Hoonicorn" V2 gymkhana car (410 cu in / 6.7 L twin-turbo methanol V8, all-wheel drive), here in a plain livery',
   spec=dict(drivetrain='AWD', powerKW=1044, torqueNm=1695, massKg=1360, redline=7800, idle=1200, cylinders=8, turbo=True, engine='v8', layout='front', weightFront=0.52,
             gears=6, topKmh=270, zeroTo100=2.0, tireF='295/35 R18 (Toyo Proxes R888R)', tireR='295/35 R18 (Toyo Proxes R888R)',
             tune=dict(torquePeak=0.6, powerPeak=0.9, torqueLow=0.6, boostAt=0.3, boostBand=0.2, boostLow=0.45, spool=2.6, rearSplit=0.65, shiftTime=0.06)),
   paints=P(('Primer Gray', '#8b8f93', 'matte'), ('Raven Black', '#0b0b0c', 'solid'), ('Wimbledon White', '#e6e3d8', 'solid'),
            ('Silver Smoke Gray', '#9a9fa3', 'metallic'), ('Rangoon Red', '#a3141b', 'solid'), ('Gloss Black', '#0e0f11', 'metallic'))),
 # ------------------------------------------------------------------------------------------------ GT race cars
 'zgt4': dict(name='Nissan Z GT4', cls='gt', plate=None, credit=None,
   blurb='Nismo\'s customer GT4 racer built on the new Z: the 3.0 twin-turbo V6 at 450 hp, 1410 kg, slicks, a wing and race ABS. Less downforce than a GT3, so it slides a little before it lets go, but it is a grip car.',
   source=IN + '2023-nissan-z-gt4/source/FINAL_MODEL_GT4.zip -> FINAL_MODEL_GT4.fbx',
   resembles='2023 Nissan Z GT4 (VR30DDTT 3.0 twin-turbo V6), in a plain livery',
   spec=dict(drivetrain='RWD', powerKW=336, torqueNm=600, massKg=1410, redline=7000, idle=1000, cylinders=6, turbo=True, engine='v6', layout='front', weightFront=0.53,
             gears=6, topKmh=260, zeroTo100=3.9, tireF='racing slick (GT4, 18 in)', tireR='racing slick (GT4, 18 in)',
             tune=dict(torquePeak=0.5, powerPeak=0.93, torqueLow=0.7, boostAt=0.25, boostBand=0.2, boostLow=0.6, spool=3.2)),
   paints=P(('Everest White', '#ececea', 'solid'), ('Gun Metallic', '#4a4e54', 'metallic'), ('Passion Red Tri-coat', '#a1131b', 'candy'),
            ('Seiran Blue', '#1e3e7a', 'metallic'), ('Boulder Gray', '#8d8f8c', 'pearl'), ('Ikazuchi Yellow', '#e9c01c', 'pearl'))),
 'm4gt3': dict(name='BMW M4 GT3 EVO', cls='gt', plate=None, credit=None,
   blurb='BMW\'s 2025 GT3 car: the M4 coupe on a 2.9 m wheelbase with the P58 twin-turbo straight six (up to 590 hp before balance-of-performance), a six-speed sequential, slicks and a big swan-neck wing. Long, stable and huge on the brakes; it does not want to drift.',
   source=IN + '2025-bmw-m4-gt3-evo-g82/source/FINAL_MODEL_GT325.zip -> FINAL_MODEL_GT325.fbx',
   resembles='2025 BMW M4 GT3 EVO (G82, P58 3.0 twin-turbo straight six), in a plain livery',
   spec=dict(drivetrain='RWD', powerKW=434, torqueNm=700, massKg=1300, redline=7500, idle=1100, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.48,
             gears=6, topKmh=290, zeroTo100=3.2, tireF='racing slick 30/68-18', tireR='racing slick 31/71-18',
             tune=dict(torquePeak=0.55, powerPeak=0.92, torqueLow=0.72, boostAt=0.22, boostBand=0.2, boostLow=0.6, spool=3.4)),
   paints=P(('Alpine White', '#ecedea', 'solid'), ('Black Sapphire Metallic', '#101215', 'metallic'), ('Brooklyn Grey', '#8c9092', 'metallic'),
            ('Portimao Blue', '#1d4c9c', 'metallic'), ('Toronto Red', '#a5141c', 'metallic'), ('Isle of Man Green', '#14453a', 'metallic'))),
 'amggt3': dict(name='Mercedes-AMG GT3 (2020 Evo)', cls='gt', plate=None, credit=None,
   blurb='A front-mid 6.2 V8 without turbos, a rear transaxle, 1285 kg, slicks and a wing the width of the car: the GT3 that won at the Nurburgring 24 h. Short wheelbase and a lot of torque, so it turns in sharply and needs a careful right foot on the way out.',
   source=IN + '2020-mercedes-benz-amg-gt3/source/FNIAL_MODEL_GT3.zip -> FNIAL_MODEL_GT3.fbx',
   resembles='2020 Mercedes-AMG GT3 Evo (M159 6.2 naturally aspirated V8, transaxle), in a plain livery',
   spec=dict(drivetrain='RWD', powerKW=404, torqueNm=600, massKg=1285, redline=7500, idle=1100, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.47,
             gears=6, topKmh=285, zeroTo100=3.4, tireF='racing slick 30/68-18', tireR='racing slick 31/71-18',
             tune=dict(torquePeak=0.66, powerPeak=0.93, torqueLow=0.78)),
   paints=P(('Polar White', '#ebebe7', 'solid'), ('Obsidian Black', '#0c0d0f', 'metallic'), ('Magno Selenite Grey', '#5f6366', 'matte'),
            ('AMG Green Hell Magno', '#3d6b2e', 'matte'), ('Solarbeam Yellow', '#e8b81a', 'solid'), ('Jupiter Red', '#b5121b', 'solid'))),
 # ------------------------------------------------------------------------------------------------ Le Mans prototypes
 'lc70': dict(name='Courage LC70 (2006)', cls='prototype', plate=None, credit=None,
   blurb='An open-cockpit Le Mans prototype from the small French constructor Courage, with a Mugen-built naturally aspirated V8 screaming behind the driver. Light, low and all downforce at speed; twitchy over kerbs and fragile, and it will not drift.',
   source=IN + '2006-courage-lc70/source/courage_ic70_2006__www_vecarz_com.glb',
   resembles='2006 Courage LC70 LMP1 (Mugen V8, naturally aspirated), in a plain livery',
   spec=dict(drivetrain='RWD', powerKW=450, torqueNm=520, massKg=900, redline=9500, idle=2500, cylinders=8, turbo=False, engine='v8', layout='mid', weightFront=0.44,
             gears=6, topKmh=320, zeroTo100=3.0, tireF='racing slick (LMP1, 18 in)', tireR='racing slick (LMP1, 18 in)',
             tune=dict(torquePeak=0.75, powerPeak=0.95, torqueLow=0.7)),
   paints=P(('French Racing Blue', '#1d3f9e', 'metallic'), ('Race White', '#ebebe8', 'solid'), ('Carbon Black', '#0d0e10', 'metallic'),
            ('Signal Red', '#b3121a', 'solid'), ('Silver', '#a9adb0', 'metallic'), ('Racing Green', '#173f2b', 'metallic'))),
 'r18': dict(name='Audi R18 TDI (2011)', cls='prototype', plate=None, credit=None,
   blurb='The closed-cockpit diesel that won Le Mans in 2011: a 3.7 V6 TDI with one big variable-geometry turbo, 900 Nm, 900 kg and more downforce than anything but the Formula 1 car. Eerily quiet, a turbine whoosh instead of a roar; it brakes and corners like it is on rails.',
   source=IN + '2011-audi-r18-ultra/source/ts_audi_r18_2011.glb',
   resembles='2011 Audi R18 TDI LMP1 (3.7 L 120-degree V6 TDI, single VTG turbo); the 2012 R18 ultra is its lighter evolution. Plain livery',
   spec=dict(drivetrain='RWD', powerKW=397, torqueNm=900, massKg=900, redline=5000, idle=1200, cylinders=6, turbo=True, engine='v6', layout='mid', weightFront=0.45,
             gears=6, topKmh=330, zeroTo100=2.9, tireF='racing slick (Michelin, LMP1, 18 in)', tireR='racing slick (Michelin, LMP1, 18 in)',
             tune=dict(torquePeak=0.5, powerPeak=0.88, torqueLow=0.75, boostAt=0.2, boostBand=0.25, boostLow=0.65, spool=2.8)),
   paints=P(('Ice Silver Metallic', '#b4b8bc', 'metallic'), ('Matte Black', '#151618', 'matte'), ('Brilliant Red', '#b5121b', 'solid'),
            ('Arctic White', '#ececea', 'solid'), ('Daytona Gray Pearl', '#3e4246', 'pearl'), ('Nardo Gray', '#7d8083', 'solid'))),
}

# "car nerd" card (manifest `info`), same keys as roster.INFO
INFO = {
 'ioniq5n': dict(engine='Two electric motors (front 166 kW, rear 282 kW)', gearbox='Single-speed reduction; N e-shift acts out an 8-speed DCT', years='2024-', powerRpm=None, torqueRpm=0,
                 fact='N Active Sound+ plays a synthetic engine through the speakers, and N e-shift times its fake gear changes to it.'),
 'taycan': dict(engine='Two electric motors (front and rear)', gearbox='2-speed rear transmission, single-speed front', years='2024-', powerRpm=None, torqueRpm=0,
                fact='A Turbo GT with the Weissach package lapped the Nurburgring in 7:07.55, the fastest production EV there in 2024.'),
 'nevera': dict(engine='Four electric motors (one per wheel)', gearbox='Single-speed reductions, one per motor', years='2025-', powerRpm=None, torqueRpm=0,
                fact='Each wheel has its own motor, so the car can steer itself with torque, re-balancing the four wheels\' drive 100 times a second.'),
 'lc500': dict(engine='5.0 L V8 (2UR-GSE, naturally aspirated)', gearbox='10-speed automatic', years='2017-', powerRpm=7100, torqueRpm=4800,
               fact='It was the first luxury car sold with a ten-speed automatic.'),
 'delta': dict(engine='2.0 L turbo inline-4 (16v)', gearbox='5-speed manual', years='1993-1994', powerRpm=5750, torqueRpm=2500,
               fact='Lancia won six World Rally manufacturers\' titles in a row with the Delta, 1987 to 1992.'),
 'sti': dict(engine='2.5 L turbo flat-4 (EJ257)', gearbox='6-speed manual', years='2006-2007', powerRpm=6000, torqueRpm=4000,
             fact='The driver-controlled centre diff (DCCD) lets the driver lock it up on a dial for loose surfaces.'),
 'hoonicorn': dict(engine='6.7 L twin-turbo V8 (410 cu in, methanol)', gearbox='6-speed sequential', years='2016 (V2)', powerRpm=7000, torqueRpm=5200,
                   fact='The two turbos sit on top of the bonnet, their intakes and dumps sticking straight out of the hood.'),
 'zgt4': dict(engine='3.0 L twin-turbo V6 (VR30DDTT)', gearbox='6-speed sequential', years='2023-', powerRpm=6400, torqueRpm=3500,
              fact='Nismo developed it alongside the road Z; customer cars sold for about $230,000.'),
 'm4gt3': dict(engine='3.0 L twin-turbo inline-6 (P58)', gearbox='6-speed sequential', years='2025-', powerRpm=6500, torqueRpm=4000,
               fact='Its P58 race engine is derived from the road M3 and M4\'s S58 straight six.'),
 'amggt3': dict(engine='6.2 L V8 (M159, naturally aspirated)', gearbox='6-speed sequential transaxle', years='2019-2023 (Evo)', powerRpm=7000, torqueRpm=5000,
                fact='The engine sits behind the front axle and the gearbox at the rear, for near 50:50 balance.'),
 'lc70': dict(engine='Mugen V8 (naturally aspirated)', gearbox='6-speed sequential', years='2006-2007', powerRpm=9000, torqueRpm=7000,
              fact='Courage built its own chassis in Le Mans itself, a short drive from the circuit.'),
 'r18': dict(engine='3.7 L V6 TDI (120 deg, single turbo)', gearbox='6-speed sequential', years='2011', powerRpm=4500, torqueRpm=3000,
             fact='It won the 2011 Le Mans 24 Hours by 13.8 seconds, the second-closest finish in the race\'s history.'),
}


def merge(roster):
    """lay the [evrace] cars over roster.py's tables (called from the marked block at the end of roster.py)"""
    for k, v in R.items(): roster.R.setdefault(k, v)
    for k, v in INFO.items(): roster.INFO.setdefault(k, v)
    for k, after in AFTER:
        if k in roster.ORDER: continue
        i = roster.ORDER.index(after) + 1 if after in roster.ORDER else len(roster.ORDER)
        roster.ORDER.insert(i, k)
