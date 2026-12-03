# DRIFT WORLD — request tracker

Every change the user has asked for, and where it stands. Updated by the lead.
Statuses: **done** · **in progress** (an agent is on it) · **queued** (planned, not started) · **later** (on hold until the user says go).

## Being worked on right now
| Request | Status |
|---|---|
| Front tires grip more and tighter turns, on every car | in progress (physics) |
| Car flashing black with a green outline | in progress (rendering) |
| Smoother, less "crispy" image | in progress (rendering) |
| Red Rock: flat pieces flying across → subtle orange dust | in progress (rendering) |
| Red Rock arches floating → redo properly or remove | in progress (rendering) |
| Real car names, real specs and driving feel for every car | in progress (roster) |
| 8 new cars (AE86, 180SX, S14, FC3S, 350Z, E30, GR86, BRZ) | in progress (roster) |
| 13 more cars (Tesla Plaid, Laurel C33, R32, LB R35, GR Supra, Mustang RTR, C6 ZR1, Altezza/IS300, S2000, R33, RB S14, R34 duplicate check) | in progress (cars 2) |
| Realistic license plates with the DRIFT WORLD logo, no car names | in progress (roster) |
| Garage car-select grid for ~30 cars (class tabs, thumbnails, real stats) | in progress (roster) |
| Night City: fill the flat areas with buildings, grass, trees and real ground | in progress (city) |
| Night City tunnel: real light fixtures | in progress (city) |
| Curve signs on sharp turns, in each country's real style | in progress (city + signs) |
| Accelerating with the wheels turned keeps front traction; per-car steering and grip by speed | in progress (physics) |
| Rear swings out less, countersteer saves work, sustained drifts easier, less momentum slide | in progress (physics) |
| Less pixelated / layered look; no cross-hatching in car shadows | in progress (rendering) |
| Lights visible from far away (no popping or blinking on, incl. Sakura tunnel) | in progress (rendering) |
| Volcano Island: no dirt or lava rock over the road, sharper lava rock, overpass lane lines, volcano climb texture, distant islands, boats, rounded pier edge, new final section | in progress (island) |
| Signs and poles bend instead of stopping you; guardrails dent but never break; smooth rock collisions | in progress (collisions) |
| Water falls: tip over the edge, realistic splash, visible sinking | in progress (collisions) |
| Fewer bollards (none on the Sakura bridge), right cone types per place, curbs only on circuits | in progress (collisions) |
| Curve mirrors reflect properly; Sakura bush on the cliff edge and sky seam; smaller, more snowflakes | in progress (collisions) |
| Results screen overlap; gold medal for #1; mouse/trackpad steering; smoother loading bar; 2-lap maps | in progress (UI) |

| Steering much more sensitive (Koenigsegg too); tap = small, hold = builds; controlled, adjustable drifts | in progress (physics) |
| Per-car engine sounds researched and accurate; crash sounds stop when the crash ends | in progress (audio) |
| Music: menu, garage, and a playlist per map (tropical island, phonk Sakura, country Red Rock...), music volume/off in Settings | in progress (audio) — waiting for the user's picks |
| Car damage (dents, scrapes, sagging bumper, cracked lights); headlight dot fixed; volumetric headlight beams | in progress (damage) |
| Motion blur: no sharp box around the car | in progress (rendering) |
| Lights still look like they turn on as you approach | in progress (rendering) |
| Respawn a few meters before the fall on a straight bit; auto reset when far off the road; no falling through the ground | in progress (collisions) |
| Guardrail and sign posts sunk into the ground; Sakura bridge side gaps; circuit water barriers detailed | in progress (collisions) |
| Garage: no lag swapping cars, toggle highlight, fixed-size card, better driver, plates on all 29 cars, 50% saturation cards with name and photo only, plain class names, tabs not clipped | in progress (garage) |
## Recently done (live)
| Request | Notes |
|---|---|
| 29 cars with real names and specs, car grid and spec sheet | — |
| Curve signs in each country's style | — |
| Car no longer flashes black; smoother image; Red Rock dust; arches removed | — |
| Results layout, gold medal for #1, mouse/trackpad steering, smoother loading bar, 2 laps on Volcano Island | — |
| Brake mid-drift no longer spins you out | — |
| Leaderboard posts automatically: your rank plus #1 / top 5 / top 10 / personal best callouts | — |
| Phone tilt steering progressive (gentler near center, sharper toward full lock) | — |
| Bronze/silver/gold medals and stars removed | — |
| Garage car swaps without lag; map loading screen appears instantly | — |
| Garage: hanging lights, no glare, textured turntable, real props | — |
| Sakura Pass: tunnels with caged lights, sky line fixed, rails, Japanese mirrors and signs | — |
| Volcano Island: Extreme route, volcano rim, pier over the water | — |
| Glacier Pass: snow on every bough, detailed cliffs, billboards cleared, wispy drifting snow | — |
| Harbor Yard: real containers in six colors, ship, buoys, crane, open water edge with sinking | — |
| Multiplayer: lobby codes, Ghost/Realistic modes, group start, smooth opponents | — |
| No traction control; realistic brakes; off-road walls; stuck auto-reset; R reset | — |
| Performance pass for laptops; instant loading; shader warm-up | — |
| Skies from ChatGPT (Coastal Cliffs, Harbor Yard, Night City, The Lot, Skyreach Circuit) | — |

## Queued (next round of polish)
- **Sakura Pass:** replace the US "ROAD CLOSED" barricade at the finish with a Japanese one; replace the coastal town's simple boxes with Japanese houses.
- **Night City:** window grids don't match each building's facade; lamps have no light cones in the air.
- **Lighting:** Skyreach Valley canyon shade goes flat gray; Glacier Pass road turns blue in shade.
- **Painted backdrops:** The Lot's neon skyline and the Skyreach Circuit mountain backdrop.
- **Harbor Yard:** the container walls repeat.
- **Stuck detector:** also catch a car stopped nose-first against a barrier with the gas held.
- **Tire smoke setting:** apply without a page reload.
- **Multiplayer:** joiners briefly see their own mode before the host's.
- **Harbor Yard water:** sits only 1.3 m below the quay edge.
- **Laptops with Intel integrated graphics:** they auto-pick low; get them to medium.
- **Downloads:** compress the GLB models (install gltfpack) to roughly halve them.
- **Steering assist at MEDIUM:** check it doesn't add spins.

## Later (waiting for the user)
- **Career:** cash, upgrades, tuning shop (turbo or supercharger, engine, tires, paint) and buying cars. Plan: docs/PROGRESSION_PLAN.md.
- **Visual crash damage:** dents, loose bumpers, cracked lights. Estimated as one focused session.
- **Free Play mode:** everything unlocked; part of Career.
