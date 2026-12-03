# [b2] Second batch of cars (Dec 3): same fields as roster.py (R / INFO / garage ORDER), merged into it by the marked block
# at the end of roster.py, so every mkmanifest.py run (--merge or not) keeps these cars. Prepared GLBs: tools/cars/cfg/<id>.json
# (prep.py), points in tools/cars/cfg/extra_b2.json. Specs are the stock road car unless the blurb says otherwise (body kits
# do not change the numbers); sources in CREDITS.md ("Specs, batch 2").
#   spec.tune.gears / final: the real gearbox; torquePeak / powerPeak / torqueLow / boost*: the torque curve's shape
#   (fractions of the redline, Vehicle.torqueAt). spec.electric: single-speed motor drive (Vehicle.torqueAt / step).
IN = 'User download, source-models/incoming/'
GAME = "game-derived model (material and texture names follow a racing game's naming); no license file or author name"

def P(*a): return [(n, h, f) for n, h, f in a]

# garage order: each id goes in right after the id named (the original order stays as it is around them)
AFTER = [('laurel', 's13'), ('altezza', 'fc3s'), ('s14rb', 's14'), ('s2000', 'missile'),
         ('r32', 'kaiju'), ('r33', 'r32'), ('a90', 'ronin'), ('rtr', 'brawler'),
         ('c6', 'rival'), ('r35', 'c6'), ('tesla', 'skoll')]   # [roster] Corvette / GT-R are sports cars; the Tesla opens the EV class (after hyper)

R = {
 # ------------------------------------------------------------------------------------------------ street
 'laurel': dict(name='Nissan Laurel Medalist Club S (C33)', cls='street', plate='2TDG439',
   blurb='Late-80s four-door sedan with the RB20DET turbo six, a long wheelbase and a soft ride. Lazy, predictable slides that go on forever: the classic cheap drift sedan.',
   source=IN + 'nissan-laurel-c33-drift/source/1993 Nissan Laurel Drift Custom.zip -> 1993 Nissan Laurel Drift Custom.obj',
   credit="Sketchfab download '1993 Nissan Laurel Drift Custom' (archive 1993 Nissan Laurel Drift Custom.zip); an older low-poly game-style model; no license file or author name. The drift livery and its sponsor decals are replaced by solid paint.",
   resembles='1989-93 Nissan Laurel Medalist Club S (HCC33, RB20DET 2.0 turbo six) in a drift build',
   spec=dict(drivetrain='RWD', powerKW=151, torqueNm=265, massKg=1380, redline=7000, idle=750, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.55,
             gears=5, topKmh=210, zeroTo100=7.5, tireF='205/60R15', tireR='205/60R15',
             tune=dict(gears=[3.321, 1.902, 1.308, 1.0, 0.759], final=4.111, torquePeak=0.46, powerPeak=0.91, torqueLow=0.55, boostAt=0.3, boostBand=0.2, boostLow=0.6, spool=2.4)),
   paints=P(('Super Black', '#0b0b0c', 'solid'), ('Crystal White', '#ecece8', 'solid'), ('Dark Gray Metallic', '#4b4f55', 'metallic'), ('Silver Metallic', '#a9adb1', 'metallic'), ('Burgundy Pearl', '#5c1520', 'pearl'), ('Dark Blue Pearl', '#1c2a4a', 'pearl'))),
 'altezza': dict(name='Toyota Altezza RS200 (SXE10, TRD)', cls='street', plate='9XAJ607',
   blurb='Compact rear-drive sedan with a 7800 rpm 3S-GE Beams four and a six-speed, here in TRD aero. Neutral and balanced, but short on torque: keep it on the boil and kick the clutch.',
   source=IN + 'toyota-altezza-trd/source/Toyota_Altezza_TRD_2003.rar -> fbx/toyota_altezza.fbx',
   credit="Sketchfab download 'Toyota Altezza TRD' (archive Toyota_Altezza_TRD_2003.rar, FBX 6.1 converted with Blender's new FBX importer); no license file or author name. Interior emblems, wheel-cap logos and plates removed.",
   resembles='1998-2005 Toyota Altezza RS200 (SXE10, 3S-GE "Beams" 2.0) with TRD bumpers, skirts and wing; sold in the US as the Lexus IS',
   spec=dict(drivetrain='RWD', powerKW=154, torqueNm=216, massKg=1340, redline=7800, idle=800, cylinders=4, turbo=False, engine='i4', layout='front', weightFront=0.53,
             gears=6, topKmh=230, zeroTo100=7.3, tireF='215/45R17', tireR='215/45R17',
             tune=dict(gears=[3.874, 2.175, 1.484, 1.223, 1.0, 0.869], final=4.3, torquePeak=0.82, powerPeak=0.97, torqueLow=0.7)),
   paints=P(('White Pearl Crystal Shine', '#ecebe6', 'pearl'), ('Silver Metallic', '#aeb1b4', 'metallic'), ('Black', '#0c0c0d', 'solid'), ('Super Red IV', '#b8121b', 'solid'), ('Dark Blue Mica', '#1f2f55', 'pearl'), ('Gray Metallic', '#5d6166', 'metallic'))),
 's14rb': dict(name='Nissan Silvia S14 Rocket Bunny', cls='street', plate='9DCK853',
   blurb='The S14 kouki under a bolt-on Rocket Bunny Boss wide-body: same SR20DET, a wider track and fatter rear tires. A little more grip and calm than the stock car, the same easy slides.',
   source=IN + '2015-rocket-bunnys-nissan-silvia-s14-v2-boss/source/FINAL_MODEL_RB2.zip -> FINAL_MODEL_RB2.fbx',
   credit="Sketchfab download '2015 Rocket Bunny's Nissan Silvia S14 V2 Boss' (archive 2015-rocket-bunnys-nissan-silvia-s14-v2-boss.zip); " + GAME + ". Badges, plates and wheel badges removed.",
   resembles="1996-98 Nissan Silvia K's (S14 kouki, SR20DET) with a Rocket Bunny Boss wide-body kit (a body-kit variant of the S14)",
   spec=dict(drivetrain='RWD', powerKW=184, torqueNm=275, massKg=1250, redline=7500, idle=850, cylinders=4, turbo=True, engine='i4', layout='front', weightFront=0.55,
             gears=5, topKmh=235, zeroTo100=6.2, tireF='225/45R17', tireR='245/40R17',
             tune=dict(gears=[3.321, 1.902, 1.308, 1.0, 0.759], final=4.083, torquePeak=0.64, powerPeak=0.85, torqueLow=0.55, boostAt=0.3, boostBand=0.2, boostLow=0.6, spool=2.8)),
   paints=P(('Pearl White', '#ecece8', 'pearl'), ('Super Red', '#b3121a', 'solid'), ('Super Black', '#0a0a0b', 'solid'), ('Pale Blue Metallic', '#6d8fb0', 'metallic'), ('Sonic Silver', '#a7abaf', 'metallic'), ('Dark Green Pearl', '#1f3b33', 'pearl'))),
 's2000': dict(name='Honda S2000 (AP1, Pandem)', cls='street', plate='6XJX108',
   blurb='Featherweight roadster with a 9000 rpm VTEC four, here in a Pandem wide-body with a hardtop. Razor steering, a short wheelbase and a famously snappy tail: wring it out and be quick with the hands.',
   source=IN + '2018-honda-s2000-pandem-widebody-kit/source/FINAL_MODEL_4.zip -> FINAL_MODEL_4.fbx',
   credit="Sketchfab download '2018 Honda S2000 Pandem Widebody Kit' (archive 2018-honda-s2000-pandem-widebody-kit.zip); " + GAME + ". Badges, plates and wheel badges removed.",
   resembles='1999-2003 Honda S2000 (AP1, F20C 2.0 VTEC) with a Pandem wide-body kit and hardtop',
   spec=dict(drivetrain='RWD', powerKW=176, torqueNm=208, massKg=1260, redline=9000, idle=900, cylinders=4, turbo=False, engine='i4', layout='front', weightFront=0.5,
             gears=6, topKmh=240, zeroTo100=6.0, tireF='205/55R16', tireR='225/50R16',
             tune=dict(gears=[3.133, 2.045, 1.481, 1.161, 0.971, 0.811], final=4.1, torquePeak=0.83, powerPeak=0.92, torqueLow=0.7)),
   paints=P(('Berlina Black', '#0b0b0c', 'solid'), ('Grand Prix White', '#efeee8', 'solid'), ('New Formula Red', '#c0141c', 'solid'), ('Silverstone Metallic', '#a9acaf', 'metallic'), ('Monte Carlo Blue Pearl', '#1c2f6b', 'pearl'), ('Indy Yellow Pearl', '#e9c21a', 'pearl'))),
 # ------------------------------------------------------------------------------------------------ sports
 'r32': dict(name='Nissan Skyline GT-R (R32)', cls='sports', plate='2SSN953',
   blurb='"Godzilla": the RB26 twin-turbo six and ATTESA all-wheel drive that sends drive forward only when the rears slip. Rear-driven on the way in, pulled straight on the way out; a big handbrake or a boot of throttle still swings it.',
   source=IN + 'nissan-skyline-r32-gt-r/source/untitled.zip -> r32.obj',
   credit="Sketchfab download 'Nissan Skyline R32 GT-R' (archive untitled.zip, OBJ without textures); no license file or author name. Logos and number plates removed.",
   resembles='1989-94 Nissan Skyline GT-R (BNR32, RB26DETT, ATTESA E-TS)',
   spec=dict(drivetrain='AWD', powerKW=206, torqueNm=353, massKg=1430, redline=8000, idle=900, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.58,
             gears=5, topKmh=250, zeroTo100=5.6, tireF='225/50R16', tireR='225/50R16',
             tune=dict(gears=[3.214, 1.925, 1.302, 1.0, 0.752], final=4.111, torquePeak=0.55, powerPeak=0.85, torqueLow=0.55, boostAt=0.3, boostBand=0.2, boostLow=0.6, rearSplit=0.85)),
   paints=P(('Gun Grey Metallic', '#4b4f55', 'metallic'), ('Crystal White', '#ecece6', 'solid'), ('Black Pearl Metallic', '#0e0f12', 'pearl'), ('Red Pearl Metallic', '#8e1520', 'pearl'), ('Spark Silver Metallic', '#b0b3b6', 'metallic'), ('Dark Blue Pearl', '#1b2a4d', 'pearl'))),
 'r33': dict(name='Nissan Skyline GT-R V-spec (R33, Pandem)', cls='sports', plate='8XSP425',
   blurb='The longer, heavier R33 GT-R under a Pandem wide-body: RB26 twin turbo, ATTESA E-TS Pro and an active rear diff. Planted and stable, understeers if you are lazy; a handbrake entry and the throttle still hold it sideways.',
   source=IN + '2023-pandem-nissan-skyline-rocket-bunny-r33/source/FINAL_MODEL_P.zip -> FINAL_MODEL_P.fbx',
   credit="Sketchfab download '2023 Pandem Nissan Skyline Rocket Bunny R33' (archive 2023-pandem-nissan-skyline-rocket-bunny-r33.zip); " + GAME + ". Livery decals, badges and plates removed.",
   resembles='1995-98 Nissan Skyline GT-R V-spec (BCNR33, RB26DETT, ATTESA E-TS Pro) with a Pandem (Rocket Bunny) wide-body kit',
   spec=dict(drivetrain='AWD', powerKW=206, torqueNm=368, massKg=1540, redline=8000, idle=900, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.58,
             gears=5, topKmh=250, zeroTo100=5.4, tireF='245/45R17', tireR='245/45R17',
             tune=dict(gears=[3.214, 1.925, 1.302, 1.0, 0.752], final=4.111, torquePeak=0.55, powerPeak=0.85, torqueLow=0.55, boostAt=0.3, boostBand=0.2, boostLow=0.6, rearSplit=0.85)),
   paints=P(('Midnight Purple', '#2b1d48', 'pearl'), ('Champion Blue', '#1b4fa8', 'solid'), ('Spark Silver', '#aeb1b5', 'metallic'), ('Black Pearl', '#0d0d10', 'pearl'), ('White', '#ececea', 'solid'), ('Super Clear Red', '#b0121b', 'solid'))),
 'a90': dict(name='Toyota GR Supra 3.0 (A90, HKS)', cls='sports', plate='7ZDC578',
   blurb='Short-wheelbase turbo-six coupe with an active rear diff and 50:50 balance, here in an HKS aero kit and wing. Torque from 1600 rpm and quick to rotate: playful, a little snappy, a natural drifter.',
   source=IN + '2020-hks-gr-toyota-supra-a90/source/FINAL_MODEL_6.zip -> FINAL_MODEL_6.fbx',
   credit="Sketchfab download '2020 HKS GR Toyota Supra A90' (archive 2020-hks-gr-toyota-supra-a90.zip); " + GAME + ". Badges, plates and wheel badges removed.",
   resembles='2020 Toyota GR Supra 3.0 (A90, B58 3.0 turbo six, 8-speed automatic) with an HKS body kit',
   spec=dict(drivetrain='RWD', powerKW=250, torqueNm=495, massKg=1541, redline=7000, idle=700, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.5,
             gears=8, topKmh=250, zeroTo100=4.3, tireF='255/35R19', tireR='275/35R19',
             tune=dict(gears=[5.0, 3.2, 2.143, 1.72, 1.314, 1.0, 0.822, 0.64], final=3.15, torquePeak=0.64, powerPeak=0.86, torqueLow=0.85, boostAt=0.14, boostBand=0.12, boostLow=0.7, spool=4, shiftTime=0.1)),
   paints=P(('Renaissance Red 2.0', '#b0121c', 'metallic'), ('Absolute Zero White', '#eeefee', 'solid'), ('Nocturnal Black', '#0c0d0f', 'metallic'), ('Downshift Blue', '#1f5fb2', 'metallic'), ('Phantom Matte Gray', '#5a5d62', 'matte'), ('Lightning Yellow', '#f0c21a', 'solid'))),
 'rtr': dict(name='Ford Mustang RTR (S550)', cls='sports', plate='5YCC604',
   blurb="Vaughn Gittin Jr.'s RTR take on the 2015 Mustang GT: 5.0 Coyote V8, six-speed, RTR aero and wheels. Heavy nose and big torque: mild push on the way in, long lazy power slides on the way out.",
   source=IN + '2015-ford-mustang-rtr/source/FINAL_RTR.zip -> FINAL_RTR.fbx',
   credit="Sketchfab download '2015 Ford Mustang RTR' (archive 2015-ford-mustang-rtr.zip); " + GAME + ". Badges, plates and caliper badges removed.",
   resembles='2015 Ford Mustang RTR (S550 Mustang GT, 5.0 Coyote V8) with the RTR body kit; stock GT power (the RTR Spec 2 package is chassis and aero)',
   spec=dict(drivetrain='RWD', powerKW=324, torqueNm=542, massKg=1690, redline=7000, idle=700, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.53,
             gears=6, topKmh=250, zeroTo100=4.7, tireF='255/40R19', tireR='275/40R19',
             tune=dict(gears=[3.66, 2.43, 1.69, 1.32, 1.0, 0.65], final=3.73, torquePeak=0.61, powerPeak=0.93, torqueLow=0.7)),
   paints=P(('Race Red', '#b4141b', 'solid'), ('Oxford White', '#ecebe6', 'solid'), ('Shadow Black', '#0b0b0c', 'solid'), ('Magnetic Metallic', '#4d5156', 'metallic'), ('Competition Orange', '#d8571a', 'solid'), ('Deep Impact Blue', '#1d2d5c', 'metallic'))),
 # ------------------------------------------------------------------------------------------------ super
 'c6': dict(name='Chevrolet Corvette ZR1 (C6)', cls='sports', plate='2YPS468',
   blurb='The supercharged 6.2 V8 "Blue Devil": 638 hp, 819 Nm, carbon roof and fenders, a light rear transaxle car. Traction-limited in the low gears; the tail steps out the moment you ask.',
   source=IN + '2012-chevrolet-corvette-c6-zr1/source/2012 Chevrolet Corvette C6 ZR1.glb',
   credit="Sketchfab download '2012 Chevrolet Corvette C6 ZR1' (GLB); " + GAME + ". Badges and plates removed; wheels and calipers come as one part (the calipers turn with the wheel).",
   resembles='2009-13 Chevrolet Corvette ZR1 (C6, LS9 6.2 supercharged V8)',
   spec=dict(drivetrain='RWD', powerKW=476, torqueNm=819, massKg=1519, redline=6600, idle=750, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.51,
             gears=6, topKmh=330, zeroTo100=3.6, tireF='285/30R19', tireR='335/25R20',
             tune=dict(gears=[2.29, 1.61, 1.21, 1.0, 0.81, 0.67], final=3.42, torquePeak=0.58, powerPeak=0.98, torqueLow=0.8)),
   paints=P(('Torch Red', '#c3161d', 'solid'), ('Arctic White', '#eeeeea', 'solid'), ('Black', '#0b0b0c', 'solid'), ('Blade Silver Metallic', '#a9adb1', 'metallic'), ('Jetstream Blue Metallic', '#255d9c', 'metallic'), ('Crystal Red Tintcoat', '#6b0f17', 'candy'))),
 'r35': dict(name='Nissan GT-R (R35, LB-Works)', cls='sports', plate='8JVV658',
   blurb='Twin-turbo VR38 V6, a six-speed dual-clutch transaxle and rear-biased ATTESA all-wheel drive under a Liberty Walk wide-body and wing. Brutal traction and a heavy, grippy chassis; it drifts when you make it, with a handbrake and a lot of throttle.',
   source=IN + '2015-lb-works-nissan-gt-r-r35-ver1-wing/source/FINAL_MODEL_15LB.zip -> FINAL_MODEL_15LB.fbx',
   credit="Sketchfab download '2015 LB-Works Nissan GT-R R35 Ver.1 Wing' (archive 2015-lb-works-nissan-gt-r-r35-ver1-wing.zip); " + GAME + ". Livery decals, badges and plates removed.",
   resembles='2015 Nissan GT-R Premium (R35, VR38DETT 3.8 twin-turbo V6, ATTESA E-TS) with a Liberty Walk LB-Works wide-body kit',
   spec=dict(drivetrain='AWD', powerKW=406, torqueNm=632, massKg=1740, redline=7000, idle=750, cylinders=6, turbo=True, engine='v6', layout='front', weightFront=0.54,
             gears=6, topKmh=315, zeroTo100=3.0, tireF='255/40R20', tireR='285/35R20',
             tune=dict(gears=[4.056, 2.301, 1.595, 1.248, 1.001, 0.796], final=3.7, torquePeak=0.46, powerPeak=0.91, torqueLow=0.6, boostAt=0.25, boostBand=0.15, boostLow=0.65, spool=3.6, shiftTime=0.08, rearSplit=0.78)),
   paints=P(('Super Silver', '#b3b6b9', 'metallic'), ('Pearl White', '#ecebe5', 'pearl'), ('Jet Black', '#0c0c0e', 'pearl'), ('Solid Red', '#b5121a', 'solid'), ('Daytona Blue', '#1e3f8d', 'metallic'), ('Gun Metallic', '#4a4e54', 'metallic'))),
 'tesla': dict(name='Tesla Model S Plaid', cls='ev', plate='9CJW373',
   blurb='Three electric motors, 1020 hp and 2160 kg. Full torque from standstill, one gear, no rev limiter, and here no traction control: point it, floor it, and the heavy tail swings round on power alone.',
   source=IN + '2023-tesla-model-s-plaid/source/2023 Model S.glb',
   credit="Sketchfab download '2023 Tesla Model S Plaid' (GLB); no license file or author name. Badges, lettering and plates removed.",
   resembles='2023 Tesla Model S Plaid (tri-motor all-wheel drive, 19-inch wheels); traction and stability control off',
   spec=dict(drivetrain='AWD', electric=True, powerKW=760, torqueNm=1420, massKg=2162, redline=20000, idle=0, cylinders=0, turbo=False, engine='electric', layout='front', weightFront=0.48,
             gears=1, topKmh=322, zeroTo100=2.3, tireF='255/45R19', tireR='285/40R19',
             tune=dict(gears=[1.0], final=7.56, reverse=4, rearSplit=0.68, shiftTime=0)),
   paints=P(('Pearl White Multi-Coat', '#ecedec', 'pearl'), ('Solid Black', '#0b0b0c', 'solid'), ('Midnight Silver Metallic', '#4f5459', 'metallic'), ('Deep Blue Metallic', '#1f3460', 'metallic'), ('Red Multi-Coat', '#a3121b', 'candy'), ('Quicksilver', '#9fa3a7', 'metallic'))),
}

# "car nerd" card (manifest `info`), same keys as roster.INFO
INFO = {
 'laurel': dict(engine='2.0 L turbo inline-6 (RB20DET)', gearbox='5-speed manual', years='1989-1993', powerRpm=6400, torqueRpm=3200,
                fact='Club S cars came with a viscous LSD and HICAS four-wheel steering, which drifters usually lock out.'),
 'altezza': dict(engine='2.0 L inline-4 (3S-GE "Beams", VVT-i)', gearbox='6-speed manual', years='1998-2005', powerRpm=7600, torqueRpm=6400,
                 fact='Its chronograph-style gauges and clear "Altezza" tail lamps started a whole aftermarket trend.'),
 's14rb': dict(engine='2.0 L turbo inline-4 (SR20DET)', gearbox='5-speed manual', years='1996-1998', powerRpm=6400, torqueRpm=4800,
               fact='Rocket Bunny flares bolt on over the cut stock arches: the kit is about 10 cm wider per side.'),
 's2000': dict(engine='2.0 L inline-4 (F20C, VTEC)', gearbox='6-speed manual', years='1999-2003', powerRpm=8300, torqueRpm=7500,
               fact='Its F20C made 125 hp per litre, a record for a naturally aspirated production engine.'),
 'r32': dict(engine='2.6 L twin-turbo inline-6 (RB26DETT)', gearbox='5-speed manual', years='1989-1994', powerRpm=6800, torqueRpm=4400,
             fact='It won every one of the 29 Japanese touring-car races it entered; the press called it "Godzilla".'),
 'r33': dict(engine='2.6 L twin-turbo inline-6 (RB26DETT)', gearbox='5-speed manual', years='1995-1998', powerRpm=6800, torqueRpm=4400,
             fact='Nissan advertised it with a 7:59 lap of the Nurburgring, 21 seconds quicker than the R32.'),
 'a90': dict(engine='3.0 L turbo inline-6 (B58)', gearbox='8-speed automatic (ZF)', years='2019-', powerRpm=5000, torqueRpm='1600-4500',
             fact='Developed together with the BMW Z4: the engine, gearbox and much of the chassis are shared.'),
 'rtr': dict(engine='5.0 L V8 (Coyote)', gearbox='6-speed manual', years='2015-2017', powerRpm=6500, torqueRpm=4250,
             fact='RTR stands for "Ready To Rock", the catch-phrase of drift champion Vaughn Gittin Jr.'),
 'c6': dict(engine='6.2 L supercharged V8 (LS9)', gearbox='6-speed manual', years='2009-2013', powerRpm=6500, torqueRpm=3800,
            fact='A window in the carbon hood shows off the top of the supercharger intercooler.'),
 'r35': dict(engine='3.8 L twin-turbo V6 (VR38DETT)', gearbox='6-speed dual-clutch transaxle', years='2015 (R35 since 2007)', powerRpm=6400, torqueRpm='3200-5800',
             fact='Each VR38 engine is hand-built by one craftsman, whose name plate is fixed to the engine.'),
 'tesla': dict(engine='Three electric motors (1 front, 2 rear)', gearbox='Single-speed reduction (7.56:1)', years='2021-', powerRpm=None, torqueRpm=0,
               fact='The two rear motors use carbon-sleeved rotors so they can spin past 20,000 rpm.'),
}


def merge(roster):
    """lay batch 2 over roster.py's tables (called from the marked block at the end of roster.py)"""
    for k, v in R.items(): roster.R.setdefault(k, v)
    for k, v in INFO.items(): roster.INFO.setdefault(k, v)
    for k, after in AFTER:
        if k in roster.ORDER: continue
        i = roster.ORDER.index(after) + 1 if after in roster.ORDER else len(roster.ORDER)
        roster.ORDER.insert(i, k)
