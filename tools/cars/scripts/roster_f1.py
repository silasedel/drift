# [f1] The 2011 Formula 1 car (Dec 3): same fields as roster.py (R / INFO / garage ORDER), merged into it by the marked
# [f1] block at the end of roster.py, so every mkmanifest.py run keeps it. Prepared GLB: tools/cars/cfg/f1.json (prep.py,
# source tools/cars/scripts/f1_src.py, clean textures tools/cars/scripts/f1_livery.py), points in tools/cars/cfg/extra_f1.json.
# Its own class ('formula'): no plates (a single-seater has none). Specs: the 2011 regulations and the published figures of
# the season's cars (sources in CREDITS.md, "Specs, Formula 1 car"); the team's own gear ratios are not published, so the
# seven ratios are spread by cars.js from the top speed.
IN = 'User download, source-models/incoming/'

def P(*a): return [(n, h, f) for n, h, f in a]

AFTER = [('f1', 'tesla')]      # last in the garage: the formula class sorts after the EV class

R = {
 'f1': dict(name='Grand Prix Car (2011)', cls='formula', plate=None,
   blurb='A 2011 single-seater: 640 kg with its driver, a 2.4 V8 screaming to 18,000 rpm, slicks and enough downforce to out-corner anything else here. It grips, brakes and turns like nothing else, and it will not drift.',
   source=IN + '2011-redbull-rb7/source/rb7.glb (-> rb7_uv0.blend, tools/cars/scripts/f1_src.py)',
   credit=None,   # credited in CREDITS.md / public/credits.txt only (the in-game credits list reads the manifest's credit)
   resembles='2011-season Formula 1 car (2.4 L naturally aspirated V8, 18,000 rpm limit); the model is of that season\'s championship-winning car, shown without its livery',
   spec=dict(drivetrain='RWD', powerKW=560, torqueNm=310, massKg=640, redline=18000, idle=4500, cylinders=8, turbo=False, engine='v8', layout='mid', weightFront=0.46,
             gears=7, topKmh=330, zeroTo100=2.6, tireF='245/660R13', tireR='325/660R13',
             tune=dict(torquePeak=0.8, powerPeak=0.97, torqueLow=0.6)),
   # [car4] factory paint: the team's matte navy, so the livery's red / yellow accents (paintKey keeps them) sit on navy, not on red
   paints=P(('Matte Navy', '#1e2a4a', 'matte'), ('Racing Red', '#b3101b', 'metallic'), ('Racing Silver', '#aeb3b8', 'metallic'),
            ('Racing Green', '#0f3d27', 'metallic'), ('Papaya Orange', '#e5650f', 'metallic'), ('Gunmetal', '#3d4249', 'metallic'))),
}

INFO = {
 'f1': dict(engine='2.4 L V8 (naturally aspirated, 90 deg, 18,000 rpm limit)', gearbox='7-speed seamless-shift sequential', years='2011', powerRpm=17500, torqueRpm=14500,
            fact='At racing speed its wings and floor press it onto the track with more than its own weight in downforce.'),
}


def merge(roster):
    """lay the F1 car over roster.py's tables (called from the marked [f1] block at the end of roster.py)"""
    for k, v in R.items(): roster.R.setdefault(k, v)
    for k, v in INFO.items(): roster.INFO.setdefault(k, v)
    for k, after in AFTER:
        if k in roster.ORDER: continue
        i = roster.ORDER.index(after) + 1 if after in roster.ORDER else len(roster.ORDER)
        roster.ORDER.insert(i, k)
