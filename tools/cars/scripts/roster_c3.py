# [c3] Cars, batch 3 (Dec 4): BMW M4 Competition (G82), Nissan Fairlady Z / 300ZX Twin Turbo (Z32), Toyota Chaser Tourer V
# (JZX100). Same fields as roster.py (R / INFO / garage ORDER), merged into it by the marked [c3] block at the end of roster.py,
# so every mkmanifest.py run keeps these cars. Prepared GLBs: tools/cars/cfg/<id>.json (prep.py; the M4 and Z32 go through a
# source step first, named in the config's "pre" note), post steps in each config's "post" note and tools/cars/cfg/texedits_c3.json,
# points (exhausts, driver) in tools/cars/cfg/extra_c3.json. Stock road cars; sources in docs/car_specs.json. Model credits are
# in CREDITS.md / public/credits.txt only (credit=None here). No plate numbers (plate=None): the plates are the blank shared
# DRIFT WORLD plate (tools/cars/cfg/plates.json, platefit.py).
#   spec.tune.gears / final: the real gearbox; torquePeak / powerPeak / torqueLow / boost*: the torque curve's shape
#   (fractions of the redline, Vehicle.torqueAt)
IN = 'User download, source-models/incoming/'

def P(*a): return [(n, h, f) for n, h, f in a]

# garage order: each id goes in right after the id named (the manifest itself is ordered by the garage rating, see cars.js STATS)
AFTER = [('chaser', 'markii'), ('z32', 'z33'), ('m4', 'gt500')]

R = {
 'm4': dict(name='BMW M4 Competition (G82)', cls='sports', plate=None,
   blurb='The S58 3.0 twin-turbo six makes 510 PS and 650 Nm from 2750 rpm, through an eight-speed automatic and an Active M Differential, in a 1.7 t coupe. Huge grip and traction until the rears go, and then the torque keeps pushing: easy to start sliding, hard to hold steady.',
   source=IN + '2021-bmw-m4-competition/source/BMW M4 2021 v1.fbx', credit=None,
   resembles='2021 BMW M4 Competition coupe (G82, S58 3.0 twin-turbo inline-6, ZF 8HP 8-speed M Steptronic, Active M Differential, rear-wheel drive)',
   spec=dict(drivetrain='RWD', powerKW=375, torqueNm=650, massKg=1725, redline=7200, idle=750, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.53,
             gears=8, topKmh=250, zeroTo100=3.9, tireF='275/35R19', tireR='285/30R20',
             tune=dict(gears=[5.0, 3.2, 2.143, 1.72, 1.313, 1.0, 0.823, 0.64], final=3.154, torquePeak=0.38, powerPeak=0.87, torqueLow=0.85, boostAt=0.15, boostBand=0.12, boostLow=0.7, spool=3.8, shiftTime=0.12)),
   paints=P(('Isle of Man Green Metallic', '#1d4a3b', 'metallic'), ('Sao Paulo Yellow', '#e9bd12', 'solid'), ('Toronto Red Metallic', '#8c141b', 'metallic'),
            ('Brooklyn Grey Metallic', '#8b9092', 'metallic'), ('Portimao Blue Metallic', '#1c4b9a', 'metallic'), ('Black Sapphire Metallic', '#0c0d10', 'metallic'))),
 'z32': dict(name='Nissan Fairlady Z / 300ZX Twin Turbo (Z32)', cls='sports', plate=None,
   blurb='The 1989 Fairlady Z Twin Turbo: a 3.0 VG30DETT V6 with two turbos, 280 PS on the Japanese papers, a viscous LSD and Super HICAS rear steer in a wide, low 1.5 t coupe. Stable and grippy; it slides willingly on a lift or the handbrake, but its weight and long nose make it a moderate drifter, not a natural one.',
   source=IN + 'nissan-fairlady-z32-yamasita-inital-d-wangan/source/Car537201.zip -> Car537201.fbx', credit=None,
   resembles='1989-2000 Nissan Fairlady Z Version S Twin Turbo 2-seater (Z32 / 300ZX, VG30DETT 3.0 twin-turbo V6, 5-speed, viscous LSD, Super HICAS)',
   spec=dict(drivetrain='RWD', powerKW=206, torqueNm=388, massKg=1510, redline=7000, idle=750, cylinders=6, turbo=True, engine='v6', layout='front', weightFront=0.56,
             gears=5, topKmh=250, zeroTo100=5.6, tireF='225/50R16', tireR='245/45R16',
             tune=dict(gears=[3.214, 1.925, 1.302, 1.0, 0.752], final=3.692, torquePeak=0.51, powerPeak=0.91, torqueLow=0.55, boostAt=0.3, boostBand=0.18, boostLow=0.6, spool=2.8)),
   paints=P(('Super Red', '#b0161c', 'solid'), ('Pearl White', '#ecebe4', 'pearl'), ('Black Pearl', '#0c0c0e', 'pearl'), ('Deep Blue Pearl', '#1c2b55', 'pearl'),
            ('Platinum Silver Metallic', '#a8acb0', 'metallic'), ('Yellow Pearl', '#e0b52a', 'pearl'))),
 'chaser': dict(name='Toyota Chaser Tourer V (JZX100)', cls='street', plate=None,
   blurb='The four-door the Japanese drift scene was built on: the 1JZ-GTE 2.5 turbo six (280 PS, 378 Nm from 2400 rpm), the R154 five-speed, a Torsen LSD and a long 2.73 m wheelbase. Smooth boost and a stable, predictable chassis: easy to throw in and happy to hold a long slide.',
   source=IN + 'toyota-chaser/source/Toyota_Chaser.blend', credit=None,
   resembles='1996-2001 Toyota Chaser Tourer V (JZX100, 1JZ-GTE VVT-i 2.5 single-turbo inline-6, R154 5-speed, Torsen LSD, rear-wheel drive)',
   spec=dict(drivetrain='RWD', powerKW=206, torqueNm=378, massKg=1470, redline=7000, idle=800, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.54,
             gears=5, topKmh=245, zeroTo100=6.2, tireF='225/50R16', tireR='225/50R16',
             tune=dict(gears=[3.251, 1.955, 1.31, 1.0, 0.753], final=3.909, torquePeak=0.34, powerPeak=0.89, torqueLow=0.6, boostAt=0.28, boostBand=0.18, boostLow=0.6, spool=2.6)),
   paints=P(('Super White II', '#ecece8', 'solid'), ('Silver Metallic', '#a8acb0', 'metallic'), ('Black', '#0b0b0c', 'solid'), ('Dark Blue Mica', '#1c2a4a', 'pearl'),
            ('Gray Metallic', '#5a5e63', 'metallic'), ('Dark Red Mica', '#5a1219', 'pearl'))),
}

# "car nerd" card (manifest `info`), same keys as roster.INFO
INFO = {
 'm4': dict(engine='3.0 L twin-turbo inline-6 (S58)', gearbox='8-speed automatic (ZF 8HP, M Steptronic)', years='2021-', powerRpm=6250, torqueRpm=2750,
            fact='The S58 shares its bore, stroke and forged crank with the race engine of the M4 GT3; its two mono-scroll turbos run up to 1.7 bar.'),
 'z32': dict(engine='3.0 L twin-turbo V6 (VG30DETT)', gearbox='5-speed manual', years='1989-2000', powerRpm=6400, torqueRpm=3600,
             fact='Its 280 PS set the figure Japanese makers then held to for fifteen years: the "gentlemen\'s agreement" power cap began with this car.'),
 'chaser': dict(engine='2.5 L turbo inline-6 (1JZ-GTE VVT-i)', gearbox='5-speed manual (R154)', years='1996-2001', powerRpm=6200, torqueRpm=2400,
                fact='It shares its chassis and drivetrain with the Mark II and Cresta Tourer V; the Chaser is the sportier-looking one of the three.'),
}


def merge(roster):
    """lay batch 3 over roster.py's tables (called from the marked [c3] block at the end of roster.py)"""
    for k, v in R.items(): roster.R.setdefault(k, v)
    for k, v in INFO.items(): roster.INFO.setdefault(k, v)
    for k, after in AFTER:
        if k in roster.ORDER: continue
        i = roster.ORDER.index(after) + 1 if after in roster.ORDER else len(roster.ORDER)
        roster.ORDER.insert(i, k)
