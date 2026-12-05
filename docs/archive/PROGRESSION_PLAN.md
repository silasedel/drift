> **Historical.** This is a plan the user marked LATER, and it has not been built. See [ROADMAP.md](ROADMAP.md) for the current state.

# DRIFT WORLD — Cash, Upgrades & Unlocks (plan)

Status: **draft for review**. Nothing here is built yet.

## The idea in one line
You start with one cheap, slow car. Driving earns **cash ($)**. You spend it on **upgrades** for your car or to **buy** the other cars.

The money is in-game dollars only. It's never real-world money and it can never be bought.

## Earning cash

| Source | Amount (starting values, to tune) |
|---|---|
| Drift score | **$1 per 10 points** at the end of a run |
| Medal bonus | Bronze **$500**, Silver **$1,500**, Gold **$4,000**, paid once per map per medal |
| Finishing a run | **$250**, plus $100 per mile driven |
| Personal best on a map | **+$500** |
| Multiplayer race | **$300** to finish, plus **$1,000 / $600 / $300** for 1st / 2nd / 3rd |
| Free driving (practice Lot, Airfield) | **$1 per 20 points**, no medals |
| First run of the day | **x2 cash** |

Pacing target: the 2nd car after about 20 minutes of play, a mid car after about 1–2 hours, and the hypercars after a long while.

## Cars
- **Starter (free):** a stock, low-power front-engine coupe with mild tires. That's the "super lame mid car". It could be a detuned Missile (S15) on stock parts, or a new cheap car model.
- Every other car is **locked**, with a price by class:

| Class | Price | Cars |
|---|---|---|
| Street | **$8,000–15,000** | AE86 (starter, free), 180SX, Laurel, E30 M3, RX-7 FC, Altezza, GR86, BRZ tS, S14, S14 Rocket Bunny, S15, S2000, 350Z |
| Sports | **$25,000–90,000** | RX-7 FD, Supra A80, R32, R33, R34, GR Supra, Mustang Dark Horse, Mustang RTR, M3 GTR, Corvette ZR1, GT-R R35, 911 GT3 RS |
| Super | **$150,000–300,000** | F40, Aventador SVJ |
| Hyper | **$1,000,000+** | Jesko |
| EV | **$90,000–150,000** | Model S Plaid (the class is open for more electric cars) |

- A bought car starts on **stock parts** and is upgraded on its own.

## The starter car and the first half hour (user direction)
- **Starter:** one basic car. Its color is locked and it can't be painted.
- **Early rewards come fast.** Within the first few runs you can afford:
  - **Paint:** unlocking paint for your car (about $1,000).
  - **First upgrades:** cheap ones like street tires and an intake (about $1,500 each).
  - **The next car:** a noticeably better car comes soon after (about $8,000).
- After that the pace slows into a long-term grind for the bigger upgrades and the fast cars.

## The tuning shop (user direction: "a really cool thing in the shop")
The garage scene doubles as the **tuning shop**. It's a place where you visibly customize the car, not just a menu of numbers:
- **Part shown on the car:** when you pick a part, the camera moves to where it goes: the engine bay for the engine, turbo and supercharger, a wheel for tires and brakes, under the car for suspension.
- **3D part preview:** the part appears as a 3D model on the workbench or the car. For example, a turbocharger model is already in the garage as a prop.
- **Before/after preview:** stat bars show what changes, and a short rev or sound clip plays for engine, turbo and supercharger parts.
- **Paint:** colors, finishes (gloss, metallic, matte, pearl) and a live preview on the car.

## Upgrades (per car)

| Part | Levels | Effect |
|---|---|---|
| Engine | 0–5 | +power, revs: intake, exhaust, cams, internals, stroker |
| **Forced induction: choose one** | — | **Turbocharger** (single, then big single, then twin): big top-end power with lag and a spool and blow-off sound. **Supercharger** (roots or twin-screw): instant power with a supercharger whine. You can swap later. |
| Turbo / supercharger stage | 0–3 | more boost |
| Tires | 0–4 | +grip: street → sport → semi-slick → drift-spec |
| Suspension | 0–3 | sharper turn-in, less body roll |
| Brakes | 0–3 | shorter stops |
| Weight reduction | 0–3 | lighter car |
| Drift kit (steering angle) | 0–2 | more steering lock, easier big angles |
| Differential | 0–2 | open → LSD → locked |

- **Costs:** each level costs more, scaled by the car's class. Example for a Street car: Engine L1 $2,000 → L5 $20,000.
- **Rating:** the car's stat bars and an overall **rating number** update with upgrades, so you can see how strong a car is.
- **Undo:** you can uninstall parts for a full refund of what you paid.

## Screens
- **Garage** (the new realistic garage scene): three tabs.
  - **CARS:** buy and select. Locked cars show their price.
  - **UPGRADE:** parts list with level, cost and a before/after stat preview.
  - **PAINT:** free colors.
- **Results screen:** the cash breakdown counts up ($ for score, medals, best, distance), then your new total.
- **HUD:** your cash total shows in menus only, not while driving.
- **Main menu:** your cash shows in the corner.

## Multiplayer and leaderboards
- **Leaderboards** show the car and its rating next to each score.
- **Hosts can set a car rule** in multiplayer races: "Any car", "Stock only", or "Max rating ###". Optional, for later.

## Saving
- Cash, owned cars and upgrades are saved **on this device**, like scores.
- An optional **save code** to copy your progress to another device could come later.
- **Existing players** get a one-time welcome grant of **$15,000**. Cars you've already driven are not auto-unlocked.

## Build order (once approved)
1. Save data (cash, owned cars, upgrade levels) and the cash payout on the results screen.
2. Locked cars and buying in the garage.
3. Upgrade parts wired into the car physics: power, grip, weight, brakes, steering angle, differential.
4. Rating number and stat preview.
5. Multiplayer payouts and the host's car rule.
6. Tuning the prices and payouts by playtesting.

## Update: user direction, Dec 3 afternoon

### Two ways to play
- **Career (default):** start with the basic car, earn cash and unlock things.
- **Free Play:** a toggle on the main menu. Every car and every upgrade is available and nothing costs anything. It's for "just pick a car and drive" and for family or guests. Leaderboards record which mode a score was set in.

### Pace
- **One specific car should be quick to get.** Mid cars take about 30–45 minutes of play, the best drift cars about 1–2 hours.
- **Getting everything takes a long time.** Owning every car and maxing every car is a long-term goal, measured in tens of hours.
- **Payouts:** there's a "first time on a map" bonus, and cash scales with drift score, so a better driver earns faster.

### Tires (more options)
| Tire | Effect | Price band |
|---|---|---|
| Street (stock) | balanced, lets go early | — |
| Sport | more grip | $ |
| Semi-slick | most grip, harder to drift | $$ |
| **Drift spec** | keeps more grip while sliding, so long, controllable drifts are easier | $$ |
| **Drift spec, rear only** (mix-and-match front/rear) | the classic setup: grippy front, slidey but controllable rear | $$ |

### Car select: a grid instead of scrolling
- **A grid of car pictures:** about 20 cars as large thumbnail images, grouped by class.
- **Owned cars:** full color, and clicking one selects it and opens the tuning shop (upgrades, paint).
- **Locked cars:** shown at half color with a lock icon and the price on the card. Clicking one opens **"Buy for $X"**, or "Not enough cash: $Y more".
- **Thumbnails:** rendered automatically in the garage for each car and paint, so they always match.

### Scoring: replaces the medals (bronze/silver/gold removed today)
How you get points (shown in a short "HOW SCORING WORKS" card on first launch, and in Settings → Help):
- **Drift points:** you earn points every second you're sideways. More angle and more speed earn faster.
- **Chain multiplier:** linking drifts without straightening up raises the multiplier, x1 → x2 → x3…
- **Penalties:** hitting a wall or spinning out ends the chain and loses the points from the current drift.

What you're chasing, instead of stars:
- **Personal best per map** (only shown once you've set one), plus the **leaderboard rank**.
- **Cash** in Career.
- **Optional:** per-map drift ranks (D, C, B, A, S) shown after a run, calculated from how your score compares to the leaderboard. They're never shown as a target before you've driven the map.

### More cars (target ~20)
- **Current 10:** kaiju (Supra), brawler, missile (S15), spindle (FD RX-7), ronin (R34), rival (E46), sturm (911), veloce (F40-style), tempesta (Aventador), skoll (Jesko-style).
- **Wanted:** about 10 more, mostly real drift icons. See the "models wanted" list below.

### Models wanted (user to download)
Find these as GLB or FBX, ideally with PBR textures and separate wheels, with no logos needed:
1. Toyota AE86 Trueno or Levin, the starter car candidate
2. Nissan 180SX or Silvia S13
3. Nissan Silvia S14 (Kouki)
4. Mazda RX-7 FC3S
5. Nissan 350Z or 370Z
6. BMW E30 or E36 M3
7. Toyota Chaser JZX100 or Mark II
8. Toyota GR86 or Subaru BRZ
9. Ford Mustang (modern GT), a muscle drift car
10. Nissan Laurel C33 or Cefiro A31, a cheap sedan drift car
11. Lexus IS300 / Altezza or Toyota GT86, optional
12. Formula Drift style widebody builds of any of the above, optional

If a car has both a stock and a widebody version, both are useful. Stock can be the base car and widebody the top body kit upgrade.
