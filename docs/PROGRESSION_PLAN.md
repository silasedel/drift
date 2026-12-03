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
| Street | **$8,000–15,000** | Missile, Rival, Spindle |
| Sports | **$25,000–45,000** | Ronin, Kaiju, Brawler |
| Super | **$90,000–150,000** | Sturm, Veloce |
| Hyper | **$300,000+** | Tempesta, Skoll |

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
