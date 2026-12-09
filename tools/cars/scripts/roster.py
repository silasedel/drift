# The car roster: real names, classes, blurbs, real-world specs, paints and model credits for every car in the game.
# mkmanifest.py lays this over its older per-car data (ids are kept, so saves and leaderboards keep working).
# Specs are the stock road car unless the blurb says otherwise; sources in CREDITS.md ("Specs"). Garage order = ORDER.
#   spec.tune.gears / final: the real gearbox (ratios as published); torquePeak / powerPeak / torqueLow / boost*: the
#   shape of the real torque curve (fractions of the redline, see Vehicle.torqueAt)
SM = 'User download, source-models/'
IN = 'User download, source-models/incoming/'
LIB = 'Southline library: Models/Cars/'

ORDER = ['ae86', 's13', 'e30', 'fc3s', 'gr86', 'brz', 's14', 'missile', 'z33',          # street
         'spindle', 'kaiju', 'ronin', 'brawler', 'rival', 'sturm',                   # sports
         'veloce', 'tempesta',                                                        # super
         'skoll']                                                                     # hyper
STARTER = 'ae86'

def P(*a): return [(n, h, f) for n, h, f in a]

R = {
 # ------------------------------------------------------------------------------------------------ street
 'ae86': dict(name='Toyota Sprinter Trueno GT-APEX (AE86)', cls='street', plate='2XMW089',
   blurb='Featherweight 1980s hatchback with a 7600 rpm twin-cam four. Little power and little grip: carry speed, flick it in, keep it singing.',
   source=IN + 'toyota-ae86-sprinter-trueno-zenki/source/AE86.fbx',
   credit="Sketchfab download 'Toyota AE86 Sprinter Trueno (Zenki)' (archive toyota-ae86-sprinter-trueno-zenki.zip); the archive carries no license file or author name",
   resembles='1983-85 Toyota Sprinter Trueno GT-APEX 3-door (AE86, 4A-GE 1.6 twin-cam)',
   spec=dict(drivetrain='RWD', powerKW=96, torqueNm=149, massKg=940, redline=7600, idle=900, cylinders=4, turbo=False, engine='i4', layout='front', weightFront=0.53,
             gears=5, topKmh=190, zeroTo100=8.5, tireF='185/60R14', tireR='185/60R14',
             tune=dict(gears=[3.587, 2.022, 1.384, 1.0, 0.861], final=4.3, torquePeak=0.68, powerPeak=0.87, torqueLow=0.5)),
   paints=P(('High Tech Two-Tone White', '#eeeeea', 'solid'), ('Silver Metallic', '#a9adb1', 'metallic'), ('Black', '#0b0b0c', 'solid'), ('Red', '#b5141c', 'solid'), ('Light Blue Metallic', '#6f8fae', 'metallic'), ('Champagne Gold', '#b7a27a', 'metallic'))),
 's13': dict(name='Nissan 180SX Type X (RPS13)', cls='street', plate='4TDX867',
   blurb='Pop-up-lamp fastback with the SR20DET turbo four. The benchmark first drift car: neutral, predictable, easy to hold sideways.',
   source=IN + 'nissan-180sx-free/source/180sx.zip -> NISSAN.FBX',
   credit="Sketchfab download 'Nissan 180SX (free)'; readme: converted and edited by AutoNGraphic (vk.com/autongraphic), parts from the LossTunes workshop; it credits GTAinside, ImVehFT, DK22Pac, MadDriver, Firemonkeys Studios and Need for Speed / Electronic Arts (game-derived parts). No license file. Livery removed, brand stickers dropped.",
   resembles='Nissan 180SX Type X (RPS13, SR20DET) with aero and a GT wing',
   spec=dict(drivetrain='RWD', powerKW=151, torqueNm=274, massKg=1240, redline=7500, idle=850, cylinders=4, turbo=True, engine='i4', layout='front', weightFront=0.55,
             gears=5, topKmh=235, zeroTo100=6.8, tireF='205/60R15', tireR='205/60R15',
             tune=dict(gears=[3.321, 1.902, 1.308, 1.0, 0.759], final=4.083, torquePeak=0.53, powerPeak=0.8, torqueLow=0.55, boostAt=0.3, boostBand=0.2, boostLow=0.6, spool=2.6)),
   paints=P(('Super Red', '#b3121a', 'solid'), ('Crystal White', '#ecedea', 'solid'), ('Super Black', '#0a0a0b', 'solid'), ('Dark Green Pearl', '#1f3b33', 'pearl'), ('Silver', '#a5a9ad', 'metallic'), ('Yellowish Silver', '#c7c0a6', 'metallic'))),
 'e30': dict(name='BMW M3 (E30)', cls='street', plate='2NTU770',
   blurb='Box-flared homologation special with a 2.3 sixteen-valve four that loves the top end. Light, balanced and talkative: slides gently rather than violently.',
   source=IN + 'free-bmw-m3-e30/source/E30_Final01.blend',
   credit="Sketchfab download 'Free BMW M3 E30' (archive free-bmw-m3-e30.zip); the archive carries no license file or author name. Emblems and caliper logos removed.",
   resembles='1986-91 BMW M3 (E30, S14 2.3 16v four)',
   spec=dict(drivetrain='RWD', powerKW=143, torqueNm=230, massKg=1200, redline=7250, idle=900, cylinders=4, turbo=False, engine='i4', layout='front', weightFront=0.53,
             gears=5, topKmh=235, zeroTo100=6.9, tireF='205/55R15', tireR='205/55R15',
             tune=dict(gears=[3.72, 2.40, 1.77, 1.26, 1.0], final=3.25, torquePeak=0.655, powerPeak=0.93, torqueLow=0.6)),
   paints=P(('Henna Red', '#9b1218', 'solid'), ('Alpine White', '#ededea', 'solid'), ('Diamond Black', '#121316', 'metallic'), ('Brilliant Red', '#c01a1c', 'solid'), ('Lachs Silver', '#b2aea6', 'metallic'), ('Macao Blue', '#24365e', 'metallic'))),
 'fc3s': dict(name='Mazda RX-7 GT-X (FC3S)', cls='street', plate='4DDK151',
   blurb='Second-generation rotary coupe: a turbo twin-rotor that spins smoothly to seven grand, near 50:50 balance and a light, progressive tail.',
   source=IN + '1992-mazda-rx-7-fc3s/source/1992 Mazda RX-7 FC3S.obj',
   credit="Sketchfab download '1992 Mazda RX-7 FC3S' (archive 1992-mazda-rx-7-fc3s.zip); an older low-poly game-style model (texture names refer to Initial D); no license file or author name. Badges painted out of the texture.",
   resembles='1989-91 Mazda RX-7 GT-X (FC3S series 5, 13B-T twin-rotor turbo)',
   spec=dict(drivetrain='RWD', powerKW=151, torqueNm=270, massKg=1290, redline=7000, idle=850, cylinders=2, turbo=True, engine='rotary', layout='front', weightFront=0.505,
             gears=5, topKmh=235, zeroTo100=6.7, tireF='205/60R15', tireR='205/60R15',
             tune=dict(gears=[3.475, 2.002, 1.366, 1.0, 0.756], final=4.1, torquePeak=0.5, powerPeak=0.93, torqueLow=0.55, boostAt=0.28, boostBand=0.2, boostLow=0.6, spool=2.6)),
   paints=P(('Crystal White', '#ecedea', 'solid'), ('Blaze Red', '#b3141b', 'solid'), ('Brilliant Black', '#0b0b0c', 'solid'), ('Silver Stone', '#a6aaae', 'metallic'), ('Shadow Blue', '#263b5c', 'metallic'), ('Sparkle Green', '#2b4a3c', 'metallic'))),
 'gr86': dict(name='Toyota GR86 RZ (ZN8, aero kit)', cls='street', plate='9KPW409',
   blurb='Modern 2.4 boxer coupe in a wide aero kit. Low and light with a Torsen diff and modest tires: playful, easy to rotate, happy to hang the tail out.',
   source=IN + '2023-toyota-gr86-rz-xeno-gt-spec-aero-kit/source/FINAL_MODEL_Xeno3.zip -> FINAL_MODEL_Xeno3.fbx',
   credit="Sketchfab download '2023 Toyota GR86 RZ Xeno GT-Spec Aero Kit' (archive 2023-toyota-gr86-rz-xeno-gt-spec-aero-kit.zip); game-derived model (material names follow a racing game's naming); no license file or author name. Badges, maker plates and wheel logos removed.",
   resembles='2022+ Toyota GR86 RZ (ZN8, FA24 2.4 flat-four) with a GT-style wide aero kit',
   spec=dict(drivetrain='RWD', powerKW=173, torqueNm=250, massKg=1275, redline=7400, idle=800, cylinders=4, turbo=False, engine='flat4', layout='front', weightFront=0.53,
             gears=6, topKmh=226, zeroTo100=6.3, tireF='215/40R18', tireR='215/40R18',
             tune=dict(gears=[3.626, 2.188, 1.541, 1.213, 1.0, 0.767], final=4.1, torquePeak=0.5, powerPeak=0.946, torqueLow=0.72)),
   paints=P(('Track bRed', '#c0141b', 'solid'), ('Halo White', '#eeeeeb', 'solid'), ('Raven Black', '#0c0c0e', 'solid'), ('Neptune Blue', '#1d3f8c', 'metallic'), ('Steel Gray', '#5b6066', 'metallic'), ('Trueno Blue', '#2c6fc0', 'metallic'))),
 'brz': dict(name='Subaru BRZ tS', cls='street', plate='6TYZ040',
   blurb='The GR86 twin on tS dampers and Brembos: the same 2.4 boxer, a touch more rear grip and calm. Stable at the limit, still happy to slide.',
   source=IN + '2024-subaru-brz-ts/source/FINAL_MODEL_22.zip -> FINAL_MODEL_22.fbx',
   credit="Sketchfab download '2024 Subaru BRZ tS' (archive 2024-subaru-brz-ts.zip); game-derived model (material names follow a racing game's naming); no license file or author name. Badges and maker plates removed.",
   resembles='2024 Subaru BRZ tS (ZD8, FA24 2.4 flat-four)',
   spec=dict(drivetrain='RWD', powerKW=170, torqueNm=249, massKg=1291, redline=7400, idle=800, cylinders=4, turbo=False, engine='flat4', layout='front', weightFront=0.53,
             gears=6, topKmh=226, zeroTo100=6.3, tireF='215/40R18', tireR='215/40R18',
             tune=dict(gears=[3.626, 2.188, 1.541, 1.213, 1.0, 0.767], final=4.1, torquePeak=0.5, powerPeak=0.946, torqueLow=0.72)),
   paints=P(('WR Blue Pearl', '#1e4fa8', 'pearl'), ('Crystal White Pearl', '#eceeec', 'pearl'), ('Crystal Black Silica', '#0d0e10', 'metallic'), ('Ignition Red', '#b8141c', 'solid'), ('Magnetite Gray', '#4c5157', 'metallic'), ('Ice Silver', '#aeb2b6', 'metallic'))),
 's14': dict(name="Nissan Silvia K's Aero (S14 Kouki)", cls='street', plate='4MZU025',
   blurb='Late-90s Silvia with the ball-bearing SR20DET and the factory aero. Longer and calmer than the S13: slides are wide, smooth and easy to hold.',
   source=IN + '1998-nissan-silvia-ks-aero-s14/source/FINAL_MODEL_S14.zip -> FINAL_MODEL_S14.fbx',
   credit="Sketchfab download '1998 Nissan Silvia K's Aero (S14)' (archive 1998-nissan-silvia-ks-aero-s14.zip); game-derived model (material names follow a racing game's naming); no license file or author name. Badges, plates and wheel logos removed.",
   resembles="1996-98 Nissan Silvia K's Aero (S14 kouki, SR20DET)",
   spec=dict(drivetrain='RWD', powerKW=184, torqueNm=275, massKg=1240, redline=7500, idle=850, cylinders=4, turbo=True, engine='i4', layout='front', weightFront=0.55,
             gears=5, topKmh=240, zeroTo100=6.2, tireF='205/55R16', tireR='205/55R16',
             tune=dict(gears=[3.321, 1.902, 1.308, 1.0, 0.759], final=4.083, torquePeak=0.64, powerPeak=0.85, torqueLow=0.55, boostAt=0.3, boostBand=0.2, boostLow=0.6, spool=2.8)),
   paints=P(('Pale Blue Metallic', '#6d8fb0', 'metallic'), ('Super Black', '#0a0a0b', 'solid'), ('Pearl White', '#ecece8', 'pearl'), ('Super Red', '#b3121a', 'solid'), ('Dark Green Pearl', '#1f3b33', 'pearl'), ('Sonic Silver', '#a7abaf', 'metallic'))),
 'missile': dict(name='Nissan Silvia Spec-R (S15)', cls='street', plate='4MDA432',
   blurb='The last Silvia, here in a wide-body drift kit: SR20DET, six-speed, helical diff. Short, stiff and precise; flicks in on a thought and holds angle all day.',
   resembles='Nissan Silvia S15 Spec-R (SR20DET) with a wide-body drift kit'),
 'z33': dict(name='Nissan 350Z (Z33)', cls='street', plate='3PCR159',
   blurb='Big naturally aspirated 3.5 V6 in a stiff, heavy-ish coupe. Torque everywhere: mild understeer on the way in, long steady power slides on the way out.',
   source=IN + 'nissan-350z/source/FINAL_MODEL.zip -> FINAL_MODEL.fbx',
   credit="Sketchfab download 'Nissan 350Z' (archive nissan-350z.zip); game-derived model (material names follow a racing game's naming); no license file or author name. Badges removed.",
   resembles='2003-05 Nissan 350Z (Z33, VQ35DE 3.5 V6)',
   spec=dict(drivetrain='RWD', powerKW=214, torqueNm=371, massKg=1450, redline=6600, idle=700, cylinders=6, turbo=False, engine='v6', layout='front', weightFront=0.53,
             gears=6, topKmh=250, zeroTo100=5.8, tireF='225/45R18', tireR='245/45R18',
             tune=dict(gears=[3.794, 2.324, 1.624, 1.271, 1.0, 0.794], final=3.538, torquePeak=0.73, powerPeak=0.94, torqueLow=0.76)),
   paints=P(('Le Mans Sunset', '#d0571b', 'pearl'), ('Chrome Silver', '#a9aeb3', 'metallic'), ('Super Black', '#0a0a0b', 'solid'), ('Daytona Blue', '#1f3f8a', 'metallic'), ('Redline', '#b3141b', 'solid'), ('Ultra Yellow', '#e9b812', 'metallic'))),
 # ------------------------------------------------------------------------------------------------ sports
 'spindle': dict(name='Mazda RX-7 Type RS (FD3S)', cls='sports', plate='7MLU045',
   blurb='Twin-rotor sequential turbo in a featherweight 50:50 coupe, here in an R Magic aero kit. Razor turn-in, a torque dip at the turbo changeover, then a scream to 8000.',
   resembles='Mazda RX-7 Type RS (FD3S, 13B-REW sequential twin turbo) with an R Magic body kit'),
 'kaiju': dict(name='Toyota Supra RZ (A80)', cls='sports', plate='2VRM099',
   blurb='Twin-turbo 3.0 straight six in a long grand tourer. Stable and a bit heavy; once the second turbo is in, the torque swings the tail at will.',
   resembles='1993-98 Toyota Supra RZ (A80, 2JZ-GTE sequential twin turbo)'),
 'ronin': dict(name='Nissan Skyline GT-R V-spec II (R34)', cls='sports', plate='5XVB352',
   blurb='Twin-turbo RB26 and ATTESA all-wheel drive that stays rear-driven until the rears slip. Huge traction; drifts with the fronts pulling it straight.',
   resembles='Nissan Skyline GT-R V-spec II (R34, RB26DETT, ATTESA E-TS Pro) in a Sunline Racing livery'),
 'brawler': dict(name='Ford Mustang Dark Horse', cls='sports', plate='8FVE302',
   blurb='Modern 5.0 V8 fastback: 500 hp, big torque everywhere and a heavy nose. Easy, lazy power slides that go on as long as the straight.',
   resembles='2024 Ford Mustang Dark Horse (S650, 5.0 Coyote V8)'),
 'rival': dict(name='BMW M3 GTR (E46)', cls='sports', plate='2SUX979',
   blurb='The 4.0 V8 homologation special (specs of the road-legal Strassenversion) in its famous silver and blue: stiff, a big wing and linear power. Razor-sharp and grippy.',
   resembles='BMW M3 GTR (E46, P60 4.0 V8) in the Need for Speed Most Wanted livery'),
 'sturm': dict(name='Porsche 911 GT3 RS (992)', cls='sports', plate='2YUH923',
   blurb='Rear-engined 4.0 flat six to 9000 rpm with a giant wing. Enormous traction and downforce; lift mid-corner and the tail comes round like a pendulum.',
   resembles='2023 Porsche 911 GT3 RS (992, 4.0 flat-six)'),
 # ------------------------------------------------------------------------------------------------ super / hyper
 'veloce': dict(name='Ferrari F40 (LB-Works)', cls='super', plate='7XLN032',
   blurb='Twin-turbo V8 mid-engine legend under a wide-body kit. Feather light, nothing below 3500 rpm and then all the boost at once: quick hands required.',
   resembles='1987 Ferrari F40 with a Liberty Walk (LB-Works) wide-body kit (2.9 twin-turbo V8)'),
 'tempesta': dict(name='Lamborghini Aventador SVJ 63 Roadster', cls='super', plate='8JNM877',
   blurb='Naturally aspirated 6.5 V12 to 8700 rpm, all intakes and wing. Huge grip and a rear-biased four-wheel drive: wide, heavy and spectacular sideways.',
   resembles='2019 Lamborghini Aventador SVJ 63 Roadster (6.5 V12, rear-biased AWD; the 63 livery)'),
 'skoll': dict(name='Koenigsegg Jesko Attack', cls='hyper', plate='4GKF186',
   blurb='Twin-turbo 5.0 V8, 1600 hp on E85, a nine-speed multi-clutch box and 1400 kg of downforce. Traction-limited below 150 km/h: boost arrives like a switch.',
   resembles='Koenigsegg Jesko Attack (5.0 twin-turbo V8, 1600 hp on E85)'),
}

# real specs for the cars that kept their models (merged over mkmanifest's spec: only the keys given change)
SPEC = {
 'missile': dict(powerKW=184, torqueNm=275, massKg=1240, redline=7500, idle=850, gears=6, topKmh=245, zeroTo100=5.8, weightFront=0.55, tireF='215/45R17', tireR='215/45R17',
                 tune=dict(gears=[3.626, 2.2, 1.541, 1.213, 1.0, 0.767], final=4.083, torquePeak=0.64, powerPeak=0.85, torqueLow=0.55, boostAt=0.28, boostBand=0.2, boostLow=0.6)),
 'spindle': dict(powerKW=206, torqueNm=314, massKg=1280, redline=8000, idle=850, gears=5, topKmh=255, zeroTo100=5.2, weightFront=0.5, tireF='235/45R17', tireR='235/45R17',
                 tune=dict(gears=[3.483, 2.015, 1.391, 1.0, 0.719], final=4.3, torquePeak=0.625, powerPeak=0.81, torqueLow=0.55, boostAt=0.25, boostBand=0.3, boostLow=0.55)),
 'kaiju': dict(powerKW=206, torqueNm=431, massKg=1510, redline=6800, idle=750, gears=6, topKmh=250, zeroTo100=5.1, weightFront=0.53, tireF='235/45R17', tireR='255/40R17',
               tune=dict(gears=[3.827, 2.36, 1.685, 1.312, 1.0, 0.793], final=3.266, torquePeak=0.53, powerPeak=0.82, torqueLow=0.6, boostAt=0.25, boostBand=0.22, boostLow=0.6)),
 'ronin': dict(drivetrain='AWD', powerKW=206, torqueNm=392, massKg=1560, redline=8000, idle=900, gears=6, topKmh=265, zeroTo100=5.0, weightFront=0.57, tireF='245/40R18', tireR='245/40R18',
               tune=dict(gears=[3.827, 2.36, 1.685, 1.312, 1.0, 0.793], final=3.545, torquePeak=0.55, powerPeak=0.85, torqueLow=0.55, boostAt=0.3, boostBand=0.2, boostLow=0.6, rearSplit=0.85)),
 'brawler': dict(powerKW=373, torqueNm=567, massKg=1800, redline=7500, idle=750, gears=6, topKmh=270, zeroTo100=4.4,
                 tune=dict(gears=[3.25, 2.23, 1.61, 1.24, 1.0, 0.63], final=3.73)),
 'rival': dict(powerKW=280, torqueNm=495, massKg=1350, redline=7500, zeroTo100=None, topKmh=285, weightFront=0.5,
               tune=dict(torquePeak=0.6, powerPeak=0.93, torqueLow=0.7)),
 'sturm': dict(),
 'veloce': dict(massKg=1235, tune=dict(gears=[2.769, 1.882, 1.4, 1.065, 0.77], final=2.727)),
 'tempesta': dict(drivetrain='AWD', tune=dict(rearSplit=0.8)),
 'skoll': dict(),
}

# "car nerd" card in the garage (manifest `info`): engine, gearbox, model years, the rpm of peak power / torque, one fun fact.
# Field names are the contract for every car (later batches fill the same keys):
#   engine: str, gearbox: str, years: str, powerRpm: int, torqueRpm: int|str, fact: str
INFO = {
 'ae86': dict(engine='1.6 L twin-cam inline-4 (4A-GE)', gearbox='5-speed manual', years='1983-1985', powerRpm=6600, torqueRpm=5200,
              fact='The tofu-delivery hero car: a cheap commuter hatch that became the most famous drift car in the world.'),
 's13': dict(engine='2.0 L turbo inline-4 (SR20DET)', gearbox='5-speed manual', years='1991-1998', powerRpm=6000, torqueRpm=4000,
             fact='Sold for eight years with pop-up lamps; the Silvia front swap onto it made the famous "Sil-Eighty".'),
 'e30': dict(engine='2.3 L 16-valve inline-4 (S14)', gearbox='5-speed dogleg manual', years='1986-1991', powerRpm=6750, torqueRpm=4750,
             fact='Built so BMW could go touring-car racing; it became the most successful touring car of all time.'),
 'fc3s': dict(engine='1.3 L twin-rotor turbo (13B-T)', gearbox='5-speed manual', years='1985-1992', powerRpm=6500, torqueRpm=3500,
              fact='Its rear suspension steers the rear wheels a little by itself (DTSS bushes).'),
 'gr86': dict(engine='2.4 L flat-4 (FA24)', gearbox='6-speed manual', years='2021-', powerRpm=7000, torqueRpm=3700,
              fact='Toyota and Subaru build it together; the engine is a Subaru boxer.'),
 'brz': dict(engine='2.4 L flat-4 (FA24)', gearbox='6-speed manual', years='2024-', powerRpm=7000, torqueRpm=3700,
             fact='The tS adds STI-tuned dampers and Brembo brakes; the power stays the same.'),
 's14': dict(engine='2.0 L turbo inline-4 (SR20DET)', gearbox='5-speed manual', years='1996-1998', powerRpm=6400, torqueRpm=4800,
             fact='The kouki got a ball-bearing turbo and the sharper "angry eye" headlights.'),
 'missile': dict(engine='2.0 L turbo inline-4 (SR20DET)', gearbox='6-speed manual', years='1999-2002', powerRpm=6400, torqueRpm=4800,
                 fact='The last Silvia ever made; it was never officially sold in America.'),
 'z33': dict(engine='3.5 L V6 (VQ35DE)', gearbox='6-speed manual', years='2003-2008', powerRpm=6200, torqueRpm=4800,
             fact='Its VQ V6 made Ward\'s 10 Best Engines list fourteen years running.'),
 'spindle': dict(engine='1.3 L twin-rotor sequential twin-turbo (13B-REW)', gearbox='5-speed manual', years='1992-2002', powerRpm=6500, torqueRpm=5000,
                 fact='Two turbos take turns: the second spools in at about 4500 rpm.'),
 'kaiju': dict(engine='3.0 L twin-turbo inline-6 (2JZ-GTE)', gearbox='6-speed manual', years='1993-2002', powerRpm=5600, torqueRpm=3600,
               fact='Its iron-block six is famous for holding over 1000 hp on stock internals.'),
 'ronin': dict(engine='2.6 L twin-turbo inline-6 (RB26DETT)', gearbox='6-speed manual', years='1999-2002', powerRpm=6800, torqueRpm=4400,
               fact='Officially 280 PS under a Japanese gentlemen\'s agreement; dyno sheets said more.'),
 'brawler': dict(engine='5.0 L V8 (Coyote)', gearbox='6-speed manual', years='2024-', powerRpm=7250, torqueRpm=4900,
                 fact='The most powerful naturally aspirated 5.0 Mustang Ford had built.'),
 'rival': dict(engine='4.0 L V8 (P60B40)', gearbox='6-speed sequential', years='2001', powerRpm=7000, torqueRpm=5500,
               fact='So dominant in American Le Mans racing that the rules were rewritten after one season.'),
 'sturm': dict(engine='4.0 L flat-6 (naturally aspirated)', gearbox='7-speed dual-clutch (PDK)', years='2022-', powerRpm=8500, torqueRpm=6300,
               fact='The wing tops the roof line and can make 860 kg of downforce.'),
 'veloce': dict(engine='2.9 L twin-turbo V8', gearbox='5-speed manual', years='1987-1992', powerRpm=7000, torqueRpm=4000,
                fact='The last Ferrari approved by Enzo Ferrari himself; the first road car past 200 mph.'),
 'tempesta': dict(engine='6.5 L V12 (naturally aspirated)', gearbox='7-speed automated manual (ISR)', years='2019-2021', powerRpm=8500, torqueRpm=6750,
                  fact='Its active aero (ALA) shuffles air between the wing sides to help it turn.'),
 'skoll': dict(engine='5.0 L twin-turbo V8', gearbox='9-speed multi-clutch (LST)', years='2022-', powerRpm=7800, torqueRpm=5100,
               fact='Its gearbox can jump from any gear to any other almost instantly.'),
}

# ---- [b2] second batch of cars (roster_b2.py: Altezza, S2000, S14 Rocket Bunny, Laurel, R32, R33, GR Supra, Mustang RTR,
# Corvette ZR1, GT-R R35, Model S Plaid): merged into R / INFO / ORDER here so every mkmanifest run keeps them
try:
    import roster_b2 as _b2, sys as _sys
    _b2.merge(_sys.modules[__name__])
except ImportError:
    pass
# ---- [b2] end
# ---- [f1] the 2011 Formula 1 car (roster_f1.py): its own 'formula' class, last in the garage, no plates
try:
    import roster_f1 as _f1, sys as _sys
    _f1.merge(_sys.modules[__name__])
except ImportError:
    pass
# ---- [f1] end
# ---- [evrace] EVs, rally / one-off cars, GT race cars and Le Mans prototypes (roster_evrace.py): classes 'ev', 'rally',
# 'gt' and 'prototype' (the Lexus is 'sports'); race cars carry no plates
try:
    import roster_evrace as _er, sys as _sys
    _er.merge(_sys.modules[__name__])
except ImportError:
    pass
# ---- [evrace] end
# ---- [cA] car batch A (roster_ca.py: MX-5 NA, Fairlady Z432, Mark II JZX100 drift build, M3 E36, 911 Turbo 930,
# Shelby GT500, Viper ACR): merged into R / INFO / ORDER here so every mkmanifest run keeps them
try:
    import roster_ca as _ca, sys as _sys
    _ca.merge(_sys.modules[__name__])
except ImportError:
    pass
# ---- [cA] end
# ---- [c3] car batch 3 (roster_c3.py: BMW M4 Competition G82, Fairlady Z / 300ZX Twin Turbo Z32, Chaser Tourer V JZX100):
# merged into R / INFO / ORDER here so every mkmanifest run keeps them
try:
    import roster_c3 as _c3, sys as _sys
    _c3.merge(_sys.modules[__name__])
except ImportError:
    pass
# ---- [c3] end
# ---- [fun] FUN class: kei truck, golf cart, kart, quad, Cybertruck, RV (roster_fun.py)
try:
    import roster_fun as _fn, sys as _sys
    _fn.merge(_sys.modules[__name__])
except ImportError:
    pass
# ---- [fun] end
