# [fun] FUN class (Dec 9): odd and silly rides (the Slingshot and the CT680 added Dec 8), real vehicles with their real specs. Same fields as roster.py (R / INFO /
# garage ORDER), merged into it by the marked [fun] block at the end of roster.py. Prepared GLBs: tools/cars/cfg/<id>.json.
# Mods are limited to what an owner could really fit (cars.js / modtiers.js FUN_MODS).
IN = 'User download, source-models/incoming/'

def P(*a): return [(n, h, f) for n, h, f in a]

AFTER = [('keitruck', None), ('golfcart', 'keitruck'), ('gokart', 'golfcart'), ('quad', 'gokart'), ('slingshot', 'quad'), ('cybertruck', 'slingshot'), ('rv', 'cybertruck'), ('ct680', 'rv')]

R = {
 'keitruck': dict(name='Honda Acty Truck (K-truck)', cls='fun', plate='1KEI086', credit=None,
   blurb='The Japanese farm truck: a 656 cc three-cylinder under the seat, rear-wheel drive and 700 kg. Tiny tires, a tall body and no power, so every slide happens slowly and on purpose.',
   source=IN + 'simple-kei-truck/source/kei truck.zip -> kei_truck.fbx',
   resembles='1990s Honda Acty Truck (HA4, kei class, midship 656 cc three-cylinder, rear-wheel drive)',
   spec=dict(drivetrain='RWD', powerKW=28, torqueNm=57, massKg=700, redline=7000, idle=950, cylinders=3, turbo=False, engine='i3', layout='mid', weightFront=0.45,
             gears=5, topKmh=120, zeroTo100=20.0, tireF='145R12 (LT)', tireR='145R12 (LT)'),
   paints=P(('Taffeta White', '#e8e8e2', 'solid'), ('Farm Blue', '#3f6e9e', 'solid'), ('Silver', '#a7abae', 'metallic'), ('Rust Red', '#8e2a1e', 'solid'))),
 'golfcart': dict(name='Club Car Onward 4 Passenger', cls='fun', plate=None, credit=None,
   blurb='A 48-volt golf cart with room for four: 3.3 horsepower rated (13 at peak) to the rear wheels, 19 mph flat out, rear drum brakes only and a single speed. It will drift, gently, if you lift off and yank the wheel.',
   source=IN + 'club-car-onward-4-passenger-ptv/source/onward_4_passenger_ptv_non_lifted.glb',
   resembles='Club Car Onward 4 Passenger PTV (48 V electric, rear-wheel drive, non-lifted)',
   spec=dict(drivetrain='RWD', electric=True, powerKW=9.6, torqueNm=45, massKg=485, redline=4500, idle=0, cylinders=0, turbo=False, engine='electric', layout='rear', weightFront=0.42,
             gears=1, topKmh=31, zeroTo100=None, tireF='18x8.5-8', tireR='18x8.5-8', tune=dict(gears=[1.0], final=12.4, reverse=1, shiftTime=0)),
   paints=P(('Champagne', '#d8c79a', 'metallic'), ('Club White', '#ececea', 'solid'), ('Forest Green', '#24452f', 'metallic'), ('Black', '#121314', 'solid'))),
 'gokart': dict(name='Racing Kart (125 cc)', cls='fun', plate=None, credit=None,
   blurb='A tube-frame racing kart with a 125 cc two-stroke on a solid rear axle: no differential, no suspension, the seat a few centimetres off the tarmac. It kicks out the rear by lifting a wheel; full of grip, savage when it lets go.',
   source=IN + 'go-kart/source/b38770b6f84d47c48e22753644d09784.obj',
   resembles='Senior racing kart (125 cc TaG two-stroke, direct drive, solid rear axle)',
   spec=dict(drivetrain='RWD', powerKW=22, torqueNm=22, massKg=165, redline=14000, idle=3000, cylinders=1, turbo=False, engine='i4', layout='mid', weightFront=0.42,
             gears=1, topKmh=115, zeroTo100=6.6, tireF='10x4.50-5 (slick)', tireR='11x7.10-5 (slick)', tune=dict(gears=[1.0], final=6.8, reverse=1, shiftTime=0)),
   paints=P(('Kart Red', '#c4161c', 'solid'), ('Kart Blue', '#1e4fb0', 'solid'), ('Fluo Yellow', '#d8e020', 'solid'), ('Black', '#111213', 'solid'))),
 'quad': dict(name='Sport ATV (450 cc)', cls='fun', plate=None, credit=None,
   blurb='A 450 cc single-cylinder sport quad: 184 kg, five speeds, knobbly tires and a solid rear axle. The rider sits high over a narrow track: slide it and it is happy, grip it hard into a tight turn and it goes up on two wheels.',
   source=IN + 'quad-bikemotion/source/TC.fbx',
   resembles='450 cc sport ATV (single-cylinder four-stroke, 5-speed, chain-driven solid rear axle)',
   spec=dict(drivetrain='RWD', powerKW=33, torqueNm=46, massKg=184, redline=11000, idle=1600, cylinders=1, turbo=False, engine='i4', layout='mid', weightFront=0.42,
             gears=5, topKmh=120, zeroTo100=6.0, tireF='AT21x7-10', tireR='AT20x10-9'),
   paints=P(('Race Blue', '#1f4fa8', 'solid'), ('Lime', '#7cc02a', 'solid'), ('Orange', '#e0601c', 'solid'), ('Black', '#121314', 'solid'))),
 'cybertruck': dict(name='Tesla Cybertruck Cyberbeast', cls='fun', plate='CYB3R', credit=None,
   blurb='A three-ton stainless wedge with three motors and 845 hp: faster to 100 than most supercars, then the weight takes over. It slides like a freight train and tows one too.',
   source=IN + 'fortnite-cybertruck/source/Cyber Truck.zip -> Cyber Truck.obj',
   resembles='Tesla Cybertruck Cyberbeast (tri-motor all-wheel drive, 630 kW, stainless steel exoskeleton)',
   spec=dict(drivetrain='AWD', electric=True, powerKW=630, torqueNm=1400, massKg=3104, redline=18000, idle=0, cylinders=0, turbo=False, engine='electric', layout='front', weightFront=0.5,
             gears=1, topKmh=209, zeroTo100=2.9, tireF='285/65 R20', tireR='285/65 R20', rearSteer=dict(max=10, fadeKmh=70), tune=dict(gears=[1.0], final=12.0, reverse=4, rearSplit=0.62, shiftTime=0)),
   paints=P(('Original', '#a9adb0', 'stainless'))),   # [cyb] bare stainless only: the exoskeleton is not painted (carpaint.js 'stainless')
 'rv': dict(name='Fleetwood Bounder RV (1986)', cls='fun', plate='NRG2H8', credit=None,
   blurb='A 1986 motorhome on a Chevrolet P30 chassis: a 7.4 litre big-block V8, a three-speed automatic and nearly seven tonnes. It leans like a ship and drifts like one too, if you can get it moving.',
   source=IN + 'breaking-bad-rv/source/RV.zip -> RV.fbx',
   resembles='1986 Fleetwood Bounder class A motorhome (Chevrolet P30, 454 cu in big-block V8, TH400 three-speed automatic)',
   spec=dict(drivetrain='RWD', powerKW=172, torqueNm=515, massKg=6800, redline=4600, idle=650, cylinders=8, turbo=False, engine='v8', layout='front', weightFront=0.45,
             gears=3, topKmh=125, zeroTo100=34.0, tireF='8R19.5 (LT)', tireR='8R19.5 (LT, dual)', tune=dict(gears=[2.48, 1.48, 1.0], final=4.56, reverse=2.08)),
   paints=P(('Cream / Brown Stripe', '#e2d8bf', 'solid'), ('Polar White', '#f2f1ec', 'solid'), ('Desert Tan', '#b08f5e', 'solid'), ('Sea Mist', '#93ad9c', 'solid'))),
 'slingshot': dict(name='Polaris Slingshot Grand Touring LE (2018)', cls='fun', plate='SLNG18', credit=None,
   blurb='Two wheels in front, one belt-driven wheel at the back and nothing over your head: a 2.4 litre GM four, a five-speed manual and under 800 kg. The single rear tire lets go early and the open cockpit makes every slide feel twice as fast.',
   source=IN + '2018-polaris-slingshot-grand-touring-le/source/Slingshot_Grand_Touring_LE_2018.glb',
   resembles='2018 Polaris Slingshot Grand Touring LE (three-wheel autocycle, 2.4 L GM Ecotec I4, 5-speed manual, belt drive to the single rear wheel)',
   spec=dict(drivetrain='RWD', powerKW=129, torqueNm=225, massKg=785, redline=7000, idle=800, cylinders=4, turbo=False, engine='i4', layout='front', weightFront=0.58,
             gears=5, topKmh=201, zeroTo100=5.5, tireF='225/45R18', tireR='255/35R20'),
   paints=P(('Cloud Grey', '#4a4e52', 'metallic'), ('Titanium Grey', '#6b6f73', 'metallic'), ('Gloss Black', '#0e0f10', 'solid'), ('Indy Red', '#a4161c', 'metallic'))),
 'ct680': dict(name='Caterpillar CT680 (6x4 tractor)', cls='fun', plate='8CT680', credit=None,
   blurb='A vocational day-cab tractor with no trailer: a 13 litre inline-six diesel, 2300 Nm, eighteen gears and over eight tonnes, governed at 75 mph. Both rear axles drive; it takes a whole lot to get the tail out, and then a whole lot more to get it back.',
   source=IN + 'caterpillar-ct680/source/Caterpillar_CT680_HQ.glb',
   resembles='Caterpillar CT680 day cab 6x4 tractor (Cat C13 13 L turbodiesel inline-six, Eaton Fuller 18-speed manual, tandem drive axles)',
   spec=dict(drivetrain='RWD', powerKW=350, torqueNm=2300, massKg=8600, redline=2100, idle=600, cylinders=6, turbo=True, engine='i6', layout='front', weightFront=0.58,
             gears=18, topKmh=120, zeroTo100=None, tireF='11R22.5', tireR='11R22.5 (dual, two axles)',
             tune=dict(gears=[7.3, 5.16, 3.74, 2.73, 1.95, 1.38, 1.0, 0.73], final=3.55, reverse=13.4,   # skip-shifting an unladen tractor: every other ratio of the Eaton box
                       torquePeak=0.57, powerPeak=0.86, launchRpm=1100, shiftTime=0.3, engineInertia=0.6, cgH=1.05, cdA=5.5, noPops=True)),
   paints=P(('Burgundy', '#5e1420', 'metallic'), ('Highway Yellow', '#e8b012', 'solid'), ('Fleet White', '#ecebe6', 'solid'), ('Black', '#101112', 'solid'))),
}

INFO = {
 'keitruck': dict(engine='656 cc SOHC three-cylinder (E07A), midship', gearbox='5-speed manual', years='1988-1999', powerRpm=5500, torqueRpm=5000,
                  fact='Kei rules cap the truck at 3.4 m long and 660 cc; the engine sits under the bed, ahead of the rear axle.'),
 'golfcart': dict(engine='48 V AC electric motor', gearbox='Single-speed reduction', years='2017-', powerRpm=None, torqueRpm=0,
                  fact='Street-legal as a low-speed vehicle in many US states, capped at 25 mph.'),
 'gokart': dict(engine='125 cc single-cylinder two-stroke (TaG)', gearbox='Direct drive, centrifugal clutch', years='-', powerRpm=11500, torqueRpm=10000,
                fact='No differential: the solid rear axle is why a kart lifts its inside rear wheel to turn.'),
 'quad': dict(engine='449 cc single-cylinder four-stroke', gearbox='5-speed manual, chain drive', years='-', powerRpm=9000, torqueRpm=7500,
              fact='A solid rear axle again: both rear wheels turn at the same speed, so it slides the moment it turns hard.'),
 'cybertruck': dict(engine='Three electric motors (one front, two rear)', gearbox='Single-speed reductions', years='2023-', powerRpm=None, torqueRpm=0,
                    fact='The body is the structure: 3 mm cold-rolled stainless panels too stiff to stamp, so every panel is flat.'),
 'rv': dict(engine='7.4 L big-block V8 (454)', gearbox='3-speed automatic (TH400)', years='1986', powerRpm=4000, torqueRpm=2400,
            fact='A class A motorhome is built on a bare truck chassis: the body, cabin and all, is added by the coachbuilder.'),
 'slingshot': dict(engine='2.4 L GM Ecotec inline-four (LE9)', gearbox='5-speed manual, belt final drive', years='2015-2019', powerRpm=6200, torqueRpm=4700,
                   fact='Three wheels make it a motorcycle in law: in many states you drive it with a motorcycle endorsement, in some with a helmet.'),
 'ct680': dict(engine='12.5 L Cat C13 ACERT inline-six turbodiesel', gearbox='Eaton Fuller 18-speed manual', years='2011-2016', powerRpm=1800, torqueRpm=1200,
               fact='The eighteen speeds are a five-speed box with a range and a splitter: the driver moves through them with two switches on the gear knob.'),
}

def merge(roster):
    """lay the [fun] cars over roster.py's tables (called from the marked block at the end of roster.py)"""
    for k, v in R.items(): roster.R.setdefault(k, v)
    for k, v in INFO.items(): roster.INFO.setdefault(k, v)
    for k, after in AFTER:
        if k in roster.ORDER: continue
        i = roster.ORDER.index(after) + 1 if after in roster.ORDER else len(roster.ORDER)
        roster.ORDER.insert(i, k)
