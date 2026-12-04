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
AFTER = [('chaser', 'markii')]

R = {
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
