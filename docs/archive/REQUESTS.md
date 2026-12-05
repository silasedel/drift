# DRIFT WORLD: every request, audited

This list covers every request in the chat transcript (230 user messages, Dec 1 to 4), checked against the code in `src/` and the git history up to `6a1a5b7`.
Audited Dec 3 (local time). A status line reports what the code does. A commit claiming a fix doesn't count on its own.

**Statuses**
- **DONE**: the code is there. Commit and file are given.
- **DONE\***: code is there, but the result is visual or feel-based, so it can't be confirmed from code alone. The user needs to look at it.
- **PARTIAL**: some of the request is done. The note says what's missing.
- **NOT DONE**
- **IN PROGRESS**: an agent is working on it now.
- **SUPERSEDED / REVERTED**: a later request replaced it, or the code was rolled back.
- **LATER**: the user said to plan it but not build it yet.

Physics baseline: `6fcec24` rolled `vehicle.js` and `cars.js` back to `d448974`. That undid the real-skidpad grip from `d149a28`, `e306b86`, `1c76001` and the bot in `5804c71`. `8df2926` (drift hold) and `6a1a5b7` (sensitivity) sit on top of the rollback.

---

## 1. Physics and handling
1. Acceleration a bit higher on all cars (#36). **SUPERSEDED.** Raised in `1f43ecd`, then the user said it was too high (#39) and it was eased in `e8914c9`.
2. Get rid of "too slippery" and "burning out", and go back to the earlier grip (#39). **DONE\***: `e8914c9`.
3. Faster reverse (#39). Reverse locked up unless you spammed the key (#41). **DONE**: `a9a920b` (reverse fix).
4. Auto gearbox shifts too late and hits the redline (#32, #39). **DONE**: `e8914c9` (earlier shifts).
5. Auto/manual gearbox toggle, auto by default (#32). **DONE**: `drift/game.js` DEFAULT_SETTINGS `transmission:'auto'`, Settings → Transmission.
6. Explain e-brake vs. normal brake for drifting, with controls on keys and phone (#32). **DONE**: answered in chat; the handbrake is on the phone pad and on Space.
7. Steering ratio that feels fair (#39). **IN PROGRESS** (physics agent, see 1.17).
8. Make it a bit easier to get into a good drift (#36, #54). **IN PROGRESS** (physics agent).
9. Cars shouldn't slide out under normal turning. Track and hypercar grip should be strong, the rear shouldn't swing (#39, #52, #70, #73, #121, #140, #145, #150, #179, #227). **IN PROGRESS**: rolled back to the `d448974` grip in `6fcec24`. #227 (the latest) says the rears are far too loose after the skidpad rework.
10. Same turning radius at high speed. Fronts grip and actually follow the turn at speed (#63, #68, #78, #87, #88, #90, #119, #145, #151, #172, #180, #199). **IN PROGRESS**: tied to the steering-sensitivity work in `6a1a5b7`. `d1c3baa`, `1414d9a`, `0942b0e` and `fc2ef8c` came before it.
11. Accelerating with the wheels already turned should keep front traction. Grip and turning at each speed should depend on the car (#179). **PARTIAL**: per-car steer lock and specs are in (`8a7e111`). The traction-on-launch part was in the reverted skidpad work. Physics agent.
12. Remove traction control; tires slightly more grippy (#143). **DONE**: `ae02fd6`. `vehicle.js` has no TC (kept by the rollback).
13. Gas keeps pushing during a drift. A handbrake tap with gas held shouldn't scrub speed (#140, #206). **DONE\***: `c868085`, `4105337` (kept by the rollback).
14. Brake and handbrake too strong mid-drift; they spin the car (#150, #168). **DONE\***: `e24a747`.
15. More control inside a drift; less momentum carry (#64, #179, #191). **IN PROGRESS** (physics agent).
16. No artificial "drift lock". Steer more to tighten, a light countersteer holds, steer out to exit (#215, #217, #200, #225, #227, #228). **IN PROGRESS**: `8df2926` is the first pass. #227/#228 say only a *subtle* countersteer should be needed.
17. Steering sensitivity higher on every device. A tap does a little; holding builds (#32, #36, #50, #52, #55, #180, #199, #227, #228). **IN PROGRESS**: `6a1a5b7`.
18. Steering assist should still let you drift, but stop spins and under-drift into walls (#152). **PARTIAL**: `f91132c`/`7d92909` assist catch survives. The assist angle-hold removal (`d149a28`) was reverted. Physics agent.
19. **Steering assist OFF by default (#38). NOT DONE**: `drift/game.js:35` has `steerAssist: 0.65` (MEDIUM). `fa1203a` deliberately made new players start on MEDIUM, against the request.
20. Handbrake shouldn't over-rotate. Research whether it's realistic (#63). **IN PROGRESS** (physics agent).
21. Real per-car stats and feel, researched (#173, #179, #198). **DONE**: `c6b57bc` `docs/car_specs.json`, `8a7e111`, `e4a9c57` (real AWD systems).
22. Shifting into 2nd at an angle shouldn't break the rears loose (#227). **IN PROGRESS** (physics agent).

## 2. Steering, input and phone controller
1. Phone as a controller for desktop (#1). **DONE**: `drift/pad.js`, `drift/remote*`.
2. Pairing works without the same Wi-Fi, e.g. on cellular (#28, #29, #32). **DONE**: `73ffcbb` public MQTT relay.
3. Phone pairing works from the GitHub site for anyone (#43, #45). **DONE**: `73ffcbb`.
4. QR code never loads; phone says connected but only steering works (#49, #53, #60). **DONE**: `4722024` (throttle, brake, handbrake restored).
5. Phone haptics (#32, #228). **IN PROGRESS** (pad agent, iOS). `drift/pad.js` has a HAPTIC hook and a VIBRATION setting.
6. Phone pedals animate when pushed (#32). **DONE**: `drift/ui/pedals.js` press tint and art.
7. Bigger handbrake button with a generous hitbox (#36). It should pull back like a real lever instead of expanding (#46). **DONE**: `pedals.js` `makeHandbrake` "hold-to-pull lever", large `.hb-zone`.
8. Phone dash looks like a car; later smaller and back to the original top bar so the wheel is full size (#36, #46, #47). **DONE**: `b01d864`.
9. Tilt steering: big tilt means aggressive steering, with no dead feel (#47). Tighter max steer by default (#60). Exponential response: gentle near center, harsher past 25–35°, 45° very sharp (#168, #207). **DONE**: `69c2dc4`, `1142d47`, `6a1a5b7` (full lock at 30°). The overall level is still being tuned (in progress).
10. Reduce input delay (#48). **DONE\***: relay and filter work in `b01d864`/`4722024`. No measurement since.
11. Keyboard steering more sensitive and consistent (#32, #36, #50). **IN PROGRESS** (see 1.17).
12. Mouse/trackpad steering mode when no phone is paired (#179). Much higher sensitivity, about 2x angle at the edge (#201). **DONE**: `f58c111`, `443bfec`, `6a1a5b7`.
13. Connect the phone (QR) from pause or Settings (#38). **DONE**: `drift/ui/menus.js:986` CONNECT PHONE in the pause menu.
14. Phone browser fullscreen if possible (#36). **DONE**: `pad.js:276` `requestFullscreen({navigationUI:'hide'})`. iOS Safari doesn't support it, which is a platform limit.
15. Phone works as a menu controller (D-pad + select/back) (#209). **SUPERSEDED**: built in `a0282d0`. The user asked to remove it (#228). **IN PROGRESS** (pad agent).
16. No double-tap zoom on the phone (#228). **IN PROGRESS** (pad agent).
17. Device setting (Auto / Computer / Phone-Tablet) and better detection for detachable tablets (#226). **DONE**: `94cce3e`, `menus.js:1184`.
18. Phone tilt turns the show car's front wheels in the garage (#204). **DONE**: `9819e60`.
19. Remove the HUD control hints; controls live only in Settings (#36). **DONE**: `1f43ecd`.

## 3. Audio and music
1. Remove the car sound during loading and selection; idle only when the car is on screen (#31). **DONE\***: wave 2/3 audio gating. Not re-checked.
2. Real recorded sounds, not synthesized. Realistic pops and hits (#36, #39). **DONE**: `1f43ecd`, `e8914c9` recorded engine loops and impact pools (`drift/audio.js` POOLS).
3. Per-car engine and pop character. Pops and shifts differ by car (#36, #41, #63, #78, #180). **DONE\***: `a9a920b`, `f761660` (per-car sets), `0dffd7a` (Tesla EV voice).
4. Acceleration pitch not too high (#41). **DONE\***: part of `f761660`.
5. Spatial panning for hits and reverb or echo by surroundings and map (#41). **DONE**: `a9a920b`. `drift/audio.js` has slap-back delays and a per-map reverb.
6. Clean audio, no clipping or odd EQ (#41). **DONE\***.
7. **Crash sound only while actually crashing, cut off smoothly at a pause in the waveform (#180). PARTIAL**: `5e5cb5a` added a debounce (MIN_GAP). `_one()` in `drift/audio.js:585` still plays every crash sample to its full length, with no fade or stop when contact ends.
8. Per-car loudness that matches reality (Tesla quiet, SVJ loud); songs loudness-matched; music +volume (#216). **DONE**: `a52db9b` (SONG_DB, MUSIC_LEVEL).
9. Music pauses with the pause menu (#216). **DONE**: `a52db9b`, `game.js` pause → `pauseMusic`.
10. Song ends with the level, and the next map plays its own song (#218, #226). **DONE**: `a52db9b`.
11. Garage song with a good loop point (#106). **DONE**: `a66e7a1`, then "Let It Flow" (`audio.js` MUSIC_LISTS.garage).
12. Music slots: menu, garage, one song per map; a volume/off setting (#181, #182). **DONE**: `5e5cb5a`, `798de97`.
13. The user's song picks for each map (#193, #194, #195, #192): Sakura "Thank God You Left", Island "Lawd Ito", Red Rock "Speedy The Spider", Glacier "Tethered to the Sky", Valley "The New World", Harbor "Dark Tech Beat", Lot "ELFL", Airfield "AGST", City "Blue Steel", Coast "Malibu", Ring "Callisto 8", circuits silent. **DONE**: `drift/audio.js` MUSIC_LISTS. All 13 files are in `public/drift/audio/`.
14. **Menu song: a calm, loopable, menu-feeling track (#183, #194). PARTIAL**: "Future Chillout Beat" was picked by the agent. The user never chose or approved a menu song.
15. Menu song starts only on PRESS ANY KEY, with a whoosh and the beat dropping as the menu flies in (#209, #222). **DONE**: `3b534b8`, `e1fce93` (`drift/ui/intro.js`).
16. The same phonk song replayed on every map (#208). **DONE**: `798de97`.
17. The song-picker tool should scroll smoothly; close extra tabs (#183, #189). **DONE**: session housekeeping.

## 4. Garage and cars
1. Five, then more, real drift cars from the user's models, selectable, with stats that actually apply (#12, #32, #44, #46, #176). **DONE**: 29 cars in `public/drift/cars/manifest.json`.
2. Use the Jesko-style hypercar (#14). **DONE**: `skoll` Koenigsegg Jesko Attack.
3. Remove the first two lame cars, then Corsa Lama and Kaido Kite (#46, #57). **DONE**: `b01d864`, `fb8ec29`.
4. Show stats with no minus/compare deltas; the user's new stat list and order (#58). **DONE**: `62ffb96`.
5. DRIFT WORLD license plates: plain white, logo centered, no corny names, on every car (#44, #175, #185). **DONE**: `539c0f2` (all 29 cars).
6. Tesla plate in the right place (#199). **DONE**: `539c0f2` (trunk-lid recess).
7. Real car names (#171, #172). **DONE**: manifest names.
8. Add a Tesla and a Corvette, plus other iconic drift cars, about 20 or more (#168, #172, #176, #188). **DONE**: `94eeb09`, `f47dc8f`.
9. Exaggerated but realistic 1–10 ratings, e.g. Tesla drift very low (#198). **DONE**: `539c0f2`.
10. Classes: plain names (street, sports…), Tesla in an EV class, GT-R and Corvette not "super" (#186, #205). **DONE**: `9819e60`, manifest `class` (`street`, `sports`, `super`, `hyper`, `ev`).
11. Car grid of pictures instead of scrolling; cards at 50% saturation; name and photo only (#168, #186). **DONE**: `1bcb7b1`, `drift/ui/menus.js:802`, `style.css:760` `saturate(0.5)`.
12. Basic specs under the name, advanced specs separate: HP, weight, engine (#177, #185). **DONE**: `1bcb7b1`, `675e5c1`.
13. The card never resizes; no trivia line; no red highlight on the tab; rating panel bigger, specs shorter (#185, #213). **DONE**: `539c0f2`, `675e5c1`.
14. Fix the card being cut off (#187). **DONE\***: `539c0f2` (tabs not clipped).
15. No lag swapping cars; preload everything (#30, #166, #185). **DONE**: `cb199c0`, `539c0f2`.
16. Driver and car appear in the same frame (#212). **DONE**: `25dd848`.
17. Better-looking driver in white; hands on the wheel, back on the seat, feet on the pedals, fitted per car (#185, #212). **DONE\***: `539c0f2`, `25dd848` (`drift/driver.js`). Each car's fit needs a visual check.
18. Drag to spin the car (#212). **DONE**: `09ade71`.
19. Full-resolution cars in the garage, not compressed or blurry (#124, #141). **PARTIAL**: `fda843a` set render scale 1. The user reported blur again in #141, after that commit, and no later fix targets it. `3ba423d` added a 2K texture cap.
20. A realistic garage scene: hanging lights on cables, no glare, textured turntable (#159, #164). **DONE**: `0fb8613`, `6f0c146` (`drift/garage.js`).
21. Wheels wobbling visually (S15 and others) (#68). **DONE**: `ef10605`.
22. Headlights and dim running tail lights always on; brighter brake lights (#41, #87). **DONE**: `85457ec`, `carmodel.js:582`.
23. **Ferrari tail lights have a glaze over them (#41). NOT DONE**: no commit touches the F40 tail lenses.
24. **Starter car's white front bumper looks cringy; paint it body color (#159). NOT DONE**: no commit addresses it.
25. Exhaust smoke comes exactly from the tips (#41). **DONE**: `a9a920b` (exhaust tips from the manifest).
26. Headlights: no floating dot in front; beams visible in fog (#180). **DONE**: `420379c` (`drift/carbeams.js`).
27. Car lights flickering (#208). **DONE**: `6e8f69d` (lenses crack only at 25 km/h or more; scrapes no longer flicker them).
28. Visual car damage: dents, scrapes (#172, #179, #180). **DONE**: `420379c` (`drift/cardamage.js`, wired in `game.js:248`).

## 5. Maps (each)
### General / all maps
1. Five maps, then two per tier: practice, easy, medium, hard, extreme, plus two circuits (#12, #69, #72). **DONE**: `drift/maps.js`: lot/airfield, valley/harbor, heights/coast, redrock/city, sakura/island, circuit/cota.
2. Each map its own biome; real roads, scenery changes (#15, #69). **DONE**.
3. Maps twice as long; some loop (#32). **DONE**: `fd3d86e`.
4. Wider roads; extra room on tight hairpins (#54, #69, #72). **DONE**: `adbb2d6` (+20%), `ef10605`.
5. No trees in the middle of the road; no invisible wall at the end (#32). **DONE\***.
6. Varied, non-zigzag layouts (#36). **DONE\***.
7. **The two maps in each tier get different times of day (#74). PARTIAL**: both Extremes are low-sun. Sakura is a sunset (`looks.js:94`) and Volcano Island is golden hour, with sun elevation 8° (`looks.js:168`, `3312828`). The other pairs differ.
8. Curbs and red-white stripes only on circuits (#179). **DONE**: `9cc5108`, `maps.js` `kerbs:false` except circuits.
9. Fewer bollards; only where real; per-place cone types (#78, #179). **DONE**: `5433166`, `9cc5108`.
10. Curve warning signs in each country's style (#174). **DONE**: `9e61e3e`.
11. Use the user's real models (lights, signs, buildings, street furniture) everywhere (#103, #105, #128). **DONE\***: many asset commits (`6c455a9`, `eba952f`, `92c900a`).
12. Off-track auto reset at about 8 m from the road (#108, #190, #217). **DONE**: `e1e5f63` (8 m for 1 s, true nearest point).
13. Respawn a few metres before the fall, on a straight (#190). **DONE**: `9cc5108`.
14. Accurate ditch, hill and rock hitboxes; no getting stuck, no jitter, no climbing (#146, #148, #160, #161, #179, #190). **PARTIAL**: `75dc72e`, `3194ea8`, `9cc5108`, `e1e5f63`. The stuck detector still misses a car pinned nose-first against a barrier with the gas held.
15. Water: tip over the edge, realistic splash, visible sinking, respawn (#131, #179, #218). **DONE**: `b61e938`, `9cc5108`, `e355f4c` (`drift/waterfall.js`).
16. Mirrors work and look good (#160, #179). **DONE**: `9cc5108` (`drift/curvemirror.js`).
17. Every map photoreal and cinematic: "Minecraft shaders", Forza look (#24, #32, #39, #41, #63, #102, #119, #142, #143). **DONE\***: `d59249b`, `3312828`, `2e6eaf9` lighting and atmosphere passes. This can only be judged by eye.
18. Practice maps: no timer, no points, no top score (#55, #200). **DONE**: `adbb2d6`, `5ecef5a`, `lbui.js:17`.
19. Lap maps other than circuits: 2 laps, then done (#71, #179). **DONE**: `maps.js` island `laps: 2`.
20. Map loading image matches the map (#41). **DONE**: `6974891`.

### The Lot (practice)
21. No timer or points (#55). **DONE**: `adbb2d6`.
22. **The neon skyline backdrop is still painted, not modelled. PARTIAL** (from the old tracker queue; this ties to the #143 realism asks).

### Airfield (practice)
23. Abandoned runway practice map (#74). **DONE**: `3a6a9e7`.

### Skyreach Valley (easy)
24. Keep it (#74). **DONE**. **PARTIAL**: the canyon shade renders flat grey (tracker queue, lighting).

### Harbor Yard (easy)
25. Foggy, cinematic port; daytime with fog (#76, #103). **DONE**: `19e8028`, `e0b008d`.
26. Use the user's real container models, in common colors only (#87, #97, #107, #113). **DONE**: `c8fae4b`, `eba952f`.
27. Container stacks to drift around, a turnaround, a container section (#97). **DONE**: `19e8028` (THE STACK), `f691fd8` (container canyon and box tunnel).
28. Moon looked bad, glitches and shaking (#97). **DONE**: `19e8028` (daytime, no apron shake).
29. Shape less simple; dock section raised a few feet above the water; another interesting element (#215, #224). **DONE**: `f691fd8` (2.45 km route, raised quay).
30. Water edge you can fall off, sink, respawn; buoys; cranes (#128, #129, #131, #132). **DONE**: `b61e938`, `eba952f`, `dress_harbor.js:515`.
31. Correct card image (#87, #90). **DONE**: `4652682`.
32. **Container walls repeat (tracker). PARTIAL**: not addressed.

### Glacier Pass (medium, formerly "Heights")
33. Rename the Heights (#76). **DONE**: `1f7b1d2`.
34. Subtle falling snow (#32). Smaller, thinner, more flakes (#179, #190). **DONE**: `9cc5108` (`fx/snowfall.js`: half size, 2x count).
35. Hyper-real snow and atmosphere on both snow maps (#120). **DONE\***: `3312828`, `8d9d80c`.
36. Trees covered only at the top; flat repetitive mountain faces; billboards blocked by trees; breeze stripes look fake (#158). **DONE\***: `27cc2fc`.
37. **The road turns blue in shade (tracker). PARTIAL**: not addressed.

### Coastal Cliffs (medium)
38. California coast, sunset; match the ChatGPT mockup's lighting and terrain (#74, #76, #117). **DONE\***: `3e6e006`, `568198d`, `c385334`.
39. Realistic California rock edges; realistic lighthouse beams (not 2D); longer, with one or two more varied turns (#224). **DONE**: `18ff3ab` (Big Sur bluffs, Fresnel lens beam, 3.0 km).
40. Better lighthouse model (#132). **DONE**: `638880a`.

### Red Rock (hard)
41. Southern Utah canyon country (#224). **DONE**: `d3fe1da`.
42. Make the off-road sides look real (#135). **DONE**: `793df57`.
43. Rubber delineators bend, can be run over, and slow you only slightly depending on speed (#41, #50). **DONE**: `a9a920b`, `f7b923d`, `8335a7a`.
44. Remove the flat flying pieces; add subtle orange dust (#172). **DONE**: `8bb5ac8`.
45. Fix or remove the floating arches (#172). **DONE**: `8bb5ac8` (removed).

### Night City (hard)
46. Hyper-realistic LA night underground scene. No rain, no puddles. Closed-off side streets, not concrete walls. Real streets (#69, #72, #97, #98). **DONE\***: `19e8028`, `maps.js:294` `wet: 0`, `dress_city.js` barricade closures.
47. Real buildings, trash cans, bus stops (#105). **DONE**: `6c455a9`, `92c900a`.
48. Remove the crosswalks and poles in the middle; brighter; real street lights (#133). **DONE**: `92c900a`.
49. Redo the tunnel completely with real light models (#134, #174). **DONE\***: `92c900a`. The old tracker still listed "real light fixtures" as in progress.
50. Fill the flat concrete areas with buildings, grass, trees and real ground textures (#173). **DONE\***: `8673c27`.
51. **Window grids don't match the building facades; the lamps have no light cones in the air (tracker). PARTIAL**: not addressed.

### Sakura Pass (extreme, Japan)
52. Cinematic sunset Japanese mountain touge with cherry blossoms and tunnels (#69, #72). **DONE**: `0490ecf`, `74e046f`.
53. On the mountain edge, not in a gorge; drops with rail only in parts; remove the US slow sign; no pink snow; no cherries through pines; better tunnel (#108). **DONE\***: `7b9bc82`. The slow sign is now the Japanese `jp_slow` (徐行) sign (`dress_sakura.js:479`), which still needs user confirmation.
54. Sky issue, purple/orange car glow, flat-lit cherry trees, 2D-looking trees (#147, #149, #160). **DONE\***: `6cd99ef`, `65828a8`, `82e10c0`.
55. Tunnel looked terrible: use the user's caged lights; generic beams; half-cut rail (#160). **DONE\***: `82e10c0`.
56. Bush on the cliff edge; sky clipping line (#179). **DONE**: `9cc5108` (no plants on convex lips, sky zenith fix).
57. Tunnel lights blink on as you approach (#179, #190). **DONE**: `6e8f69d`.
58. Remove the bollards on the bridge; fix the side gaps on the bridge (#179, #190, #217). **DONE**: `1d1dbcd`, `b5da241`.
59. **Red downward arrow markers (矢羽根) if the location fits; the user asked for an answer first (#179). PARTIAL**: Japanese curve arrow boards were added (`1d1dbcd`), but not the downward snow-pole arrows. There's no record of the user getting an answer.
60. Fake 2D mountains and towns off the ledges instead of low water (#217). **DONE**: `7ca9409`.
61. Smoke-like lines in the tunnel (#217). **DONE**: `3a30ff8`.
62. One or two more arches/torii (#217). **DONE**: `40ec255`.
63. **Replace the US "ROAD CLOSED" barricade at the finish with a Japanese one, and replace the town's plain boxes with Japanese houses (tracker). NOT DONE**.

### Volcano Island (extreme)
64. Volcano island with the track around it (#76). Use the volcano scan for its shape only, retextured hi-res (#102). **DONE\***: `7f494ac`, `7a25ef7`.
65. Remove the image backdrop; realistic volcano, lava rock, shoreline, ground texture, slow clouds; palms flicker (AA) (#99). **DONE\***: `7f494ac`, `e5ce8ed`.
66. Trees too dense and popping in (#137). **DONE\***: `638880a`.
67. Harder route: an inlet up the volcano, a guard-less pier over the water (#151). **DONE**: `582c360`.
68. Distant islands and boats (#179, #191). **DONE**: `b2b0729`, `fe0d26d` (`dress_island.js:381`, `:477`).
69. Lava rock and dirt over the road, or poking through it; sharper lava rock (#179, #221). **DONE\***: `b2b0729`, `fe0d26d`.
70. **Overpass/jetty road should have lane markings (#179). NOT VERIFIED**: no commit mentions it. The island road config only has a global `centre:'double'`.
71. **Volcano climb texture is repetitive and low-res (#179). PARTIAL**: `7a25ef7` rebuilt the lava flow. No commit targets the climb surface texture.
72. Rounded pier edge with a small lip that bumps you (#179, #218). **DONE**: `b2b0729`, `fe0d26d`.
73. A new final section instead of the long straight; a jump over a broken-road gap; another hard turn (#179, #221). **DONE**: `b2b0729` (Lava Canyon), `fe0d26d` (Fissure Jump).
74. Less distant fog; fix the glitching shoreline and its odd shape (#220). **DONE**: `e355f4c`.

### Circuits (Skyreach Circuit, Lone Star Circuit)
75. A real F1-style circuit that's intricate, not a square (#36, #38, #73). **DONE**: `1f43ecd`, `85131c5`.
76. A second, harder circuit based on Austin (COTA) with flatter surroundings (#73, #74). **DONE**: `85131c5` (Lone Star).
77. Distant mountain ridges look fake (#73). **PARTIAL**: `85131c5` changed them, but the tracker still says the Skyreach Circuit mountain backdrop is painted.
78. Barrier bounce realistic and barriers more detailed; detailed water-filled barriers (#73, #180). **DONE**: `85131c5`, `95897ad`.
79. Circuits show best lap time, not score; no music (#192, #223). **DONE**: `764c376`, MUSIC_LISTS `circuit:[]`.

### The Ring (space)
80. Two laps; redesign; then hide it (#71, #72, #76). **SUPERSEDED**: hidden in `1f7b1d2`, removed from the boards in `764c376`.

## 6. Rendering and visuals
1. Photoreal look with strong atmosphere and shaders (see 5.17). **DONE\***.
2. Less dotted or fringy foliage; solid, high-res assets (#32). **DONE\***: `e5ce8ed`, `65828a8` (impostors).
3. Smoke more realistic and less opaque; it shouldn't drift in front of the car (#32, #36, #39). Smoke shouldn't hit the camera; it should hug the ground (#122). **DONE**: `e8914c9`, `ee8f631`.
4. Exhaust light and flames realistic (#32). **DONE\***: `a9a920b`.
5. Realistic, varied sparks with physics (#36, #39). **DONE\***: `e8914c9`.
6. Fog too dense; atmosphere usable at every setting (#39). **DONE**: `e8914c9`.
7. Background trees fade in instead of popping from silhouette (#39). **DONE\***: `638880a`, impostor work.
8. Puddles splash (#87). **DONE**: `85457ec` (wet-road spray).
9. Lights turn on with a visible flash as you approach (#87, #179, #190). **DONE**: `8bb5ac8`, `60dbfa7`, `6e8f69d`.
10. Anti-aliasing: less grainy, layered or crispy (#118, #172, #179). **DONE\***: `e5ce8ed`, `8bb5ac8`.
11. Car flashes black with a green outline (#172). **DONE**: `8bb5ac8` (NaN source fixed).
12. Cross-hatching in the car shadows (#179). **DONE\***: `8bb5ac8` (door AO pattern removed).
13. Brighter shadows (#127). **DONE**: `2d44595`.
14. Realistic motion blur on fast-moving things (#135, #136). **PARTIAL**: camera motion blur exists (`core/photoreal.js:441`, `3312828`, `60dbfa7`). The user says it isn't visible (#227).
15. Speed- and distance-based motion blur at the screen edges (road, trees, fences); none on the sky (#180, #227). **IN PROGRESS** (blur agent).
16. A sharp, unblurred box around the back of the car (#191). **DONE\***: `60dbfa7`.
17. Higher follow cameras; wider windshield (hood) camera (#63). **DONE**: `e551b5e`.
18. **Medium option for the secondary low/high settings (#39). PARTIAL**: Shadows, Reflections and Motion blur have MED. "Tire smoke" is still LOW/HIGH only (`drift/ui/menus.js:1218`).
19. Keep the quality above medium; crisp image (#66). **DONE**: `cb5bcc9`.
20. **Odd overlap in a screenshot (#179) and "fix these buttons" (#150). UNVERIFIABLE**: they refer to screenshots. The results overlap was fixed in `f58c111`.

## 7. UI, menus, HUD and leaderboard
1. Pick the map first, with a garage button (#36). **DONE**: `1f43ecd`.
2. Map cards: same size, a bit taller than wide, full-bleed image, outlined text, no tier headers, no hover description, PLAY button, 1–4 bars, "Practice" label, no side scrolling (#81, #82). **DONE**: `4ab3751`, `eacc586`.
3. Stack each tier's two maps on top of each other (#74). **DONE**: `.mp-col` in `drift/ui/style.css:1264`.
4. Short descriptions that aren't cut off with an ellipsis (#224). **DONE**: `764c376`.
5. Remove CONNECT PHONE from the main menu; show a bigger, cooler QR card bottom right reading "Scan to pair phone"; remove credits (#75, #77). **DONE**: `menus.js:576`, `3d7d8f8`.
6. Make the bottom-right HUD element look cooler (#36). **DONE\***: `1f43ecd`.
7. Remove the OFF-ROAD message (#73). **DONE**: `hud.js:253`. Only the chain-lost toast is left.
8. Map cards show distance (miles) and corners, with no laps or stars (#157). **DONE**: `d393582`.
9. Remove bronze/silver/gold; explain scoring (#168). **DONE**: `69c2dc4`.
10. Gold medal for #1 on the leaderboard (#179). **DONE**: `f58c111`, `753f762`.
11. Countdown only at the start of a run, without the description or map banner (#125). **DONE**: `747383e`.
12. NEXT MAP goes to the actual next map (#98). **DONE**: `316cf27`.
13. Public online leaderboard with name entry, a profanity filter, and top places (#68). **DONE**: `ef10605`, `drift/namefilter.js`. The backend is the free `api.restful-api.dev` shared object (`leaderboard.js:59`). Supabase isn't configured, which is a robustness risk.
14. Ask the name once on first launch; submit automatically after; show rank, not a form (#105, #159, #174). **DONE**: `8b2aabe`, `2bfa9df`, `6e0cc68`.
15. Simple leaderboard of name and score, nothing per car (#225). **DONE**: `764c376`.
16. Remove the Ring from the leaderboard (#222). **DONE**: `764c376`.
17. Multiplayer: lobby codes, live ghost cars, lobby badge, name tags (#105). **DONE**: `6e0cc68`, `drift/mp.js`.
18. Host picks Ghost (half-transparent, same spot) or Realistic (collisions, side by side) (#110). **DONE**: `d8ae867`.
19. Host start loads everyone, everyone starts together, smooth opponents (#150). **DONE**: `4343077`.
20. "In lobby" badge stays after leaving (#160). **DONE**: `4da26a6`.

## 8. Loading and intro
1. The loading screen is the main title art with a loading bar; menus appear when loading finishes (#29). **DONE**: wave 2/3.
2. Loading bar is one color with a slight gradient and no shine (#67). **DONE**: `cb5bcc9`.
3. The loading screen appears instantly on click (#167). **DONE**: `d2b61d2`.
4. Smooth progress (a "fake" bar is fine), holding back, then a cut straight into a ready world at 100% that never flashes the menu (#167, #179, #199, #202). **DONE**: `f58c111`, `0d4c803` (holds at 97%).
5. Intro: when loading finishes, a big swoop-in of the logo, buttons and QR with motion blur, and a small zoom on the background, synced to the first hit of the song (#196). **DONE**: `e1fce93` (`drift/ui/intro.js` uses blur and a push-in).

## 9. Collisions, damage and resets
1. Accurate hitboxes on poles and road objects (#39). **DONE**: `e8914c9`.
2. Bollards and marker posts: rubber, bend, thump, spring back or break realistically; they shouldn't stop you dead (#41, #50). **DONE**: `a9a920b`, `f7b923d`, `8335a7a`.
3. Metal signs bend or slow you, not stop you dead (#179). **DONE**: `95897ad`.
4. Guardrails never break, but dent and mark (#179). **DONE**: `95897ad`.
5. Scrape marks exactly where you hit, depth-dependent, in your paint color (#209). **DONE**: `f91d591`.
6. Guardrail posts hovering above the ground (#190). **DONE**: `9cc5108`.
7. Fell through the ground (#190). **DONE\***: `9cc5108` ("4 m under" reset), `e1e5f63`.
8. Water falls (see 5.15). **DONE**.

## 10. Performance and stability
1. Laggy when swapping cars (#30). **DONE**: `cb199c0`.
2. 60 FPS on an average laptop, 120 on the user's Mac; never drop on crashes or drifts (#65, #71). **DONE\***: `4ab35d2`, `316cf27`. **PARTIAL**: Intel integrated GPUs auto-pick LOW, per the tracker.
3. Freezes and a black screen mid-drift (#96). **DONE**: `316cf27` (GPU reset recovery), `3ba423d`.
4. Page crashed on clicking Drive or Garage (#202). **DONE\***: `3ba423d` (bounded warm-up, texture cap, leak fix).
5. Efficient and smooth on average laptops for multiplayer (#150). **DONE\***: `4343077`.
6. **Run at high priority on the computer (#179). NOT DONE**: a browser page can't raise its own OS priority. Tell the user, or add a note to the Mac launcher (`Play Drift World.command` could use `nice`/`taskpolicy`).
7. Close or minimize CPU hogs; quiet the fans; free up RAM (#59, #114, #203). **DONE**: session housekeeping, not code.

## 11. Publishing and meta rules (standing)
1. Flight game "DRIFTLINE II", jet model, ChatGPT prompts (#0–#8). **SUPERSEDED**: the user pivoted to a drift game (#12).
2. Name ideas; ChatGPT prompts with aspect ratio and transparency; prompts in a copyable box (#13, #18, #19, #83, #162). **DONE**: `docs/archive/DRIFT_CHATGPT_PROMPTS.md`.
3. Move duplicate assets to a game folder; delete or move model zips from Downloads after use (#20, #32, #155). **DONE**: `~/Downloads` has no `.zip` files left. Models are in `source-models/`.
4. All downloaded models are licensed; use them freely; no credits page (#33, #75). **DONE** (memory rule; the credits page was removed from the menu).
5. Public GitHub as a playable website, not a download (#32, #40). **DONE**: GitHub Pages, README link (`a1c28d4`).
6. Rename the repo to "drift" (#111). **DONE**: `origin` is `github.com/silasedel/drift`.
7. Update GitHub after every big change (#144). Standing rule. `origin/main` = `6a1a5b7`, so nothing is unpushed.
8. Mute audio when testing (#10, #163). Standing rule (memory).
9. Keep the Mac awake during long work (#40, #76, #93, #226). Standing rule (memory, `request_keep_awake`).
10. Be efficient with tokens; fewer agents (#37, #39). Standing rule.
11. Career: coins, upgrades (turbo or supercharger, engine, tires, paint), buying and unlocking cars, locked grid cards with a price, fast early progress, a "get everything" mode (#160, #164, #168, #176). **LATER**: plan only, in `docs/archive/PROGRESSION_PLAN.md`.
12. Answer the legality question about real car models (#169–#171). **DONE**: answered in chat.
