# Adding content

See also `tools/README.md`. The asset scripts are kept for reference, and many still hold absolute paths to the folders
they were run from (the Southline library, an old scratch workspace), so adjust the paths before reusing one. Blender
scripts run headless: `blender -b --factory-startup --disable-autoexec -P <script> -- <args>`. Run the Python tools in
`tools/cars/scripts` with `python3 -P`, because that folder has an `inspect.py` that shadows the stdlib module.

**Lock:** take `/tmp/dw_carfiles.lock` (`until mkdir /tmp/dw_carfiles.lock 2>/dev/null; do sleep 0.3; done`, and
`rmdir` it when done) before editing any of these: `public/drift/cars/manifest.json`, `docs/car_specs.json`,
`src/drift/carspecs.js`, `src/drift/cars.js`, `src/drift/audio.js`, `src/drift/driverfit.js`, `CREDITS.md` or `public/credits.txt`.

## A car

1. **Source.** The user's licensed download goes in `source-models/` (gitignored). Move the zip out of `~/Downloads` after use.
2. **Prep.** Write a config in `tools/cars/cfg/<id>.json` and run `tools/cars/scripts/prep.py` (Blender). It produces `car.glb`
   in the game frame (forward -Z) plus `measure.json`, with the node layout `body / hub_XX -> steer_XX -> wheel_XX` and
   materials renamed `<role>:<orig>` (paint, glass, lamp_head, tire, ...). Some cars need a source step first (`pre_m4.py`,
   `pre_z32.py`) or clean-up afterwards (`post_evrace.py`, `glbkill.py`, `glbtexedit.py`).
3. **No logos or badges.** Strip maker badges, lettering and emblems with `badgestrip.py` (geometry) and `glbtexedit.py`
   (textures). Real car names are fine; logos on the car are not.
4. **Roster and manifest.** Add the car to a roster file (`tools/cars/scripts/roster*.py`: `roster.py`, `roster_b2.py`,
   `roster_ca.py`, `roster_evrace.py`, `roster_f1.py`, `roster_c3.py`). The entry needs its real name, `cls`, blurb, real
   spec (gearbox, torque-curve shape) and `paints`, plus `AFTER` for where it goes. Then run `mkmanifest.py <work_dir>
   <project_root> --merge <id>` to write `public/drift/cars/manifest.json` and copy `car.glb` to `public/drift/cars/<id>/`.
   - **Manifest order is the garage order.** `game.cars()` lists them as they appear in the file.
   - **`class` picks the garage tab** (`CLASS_ORDER` in `ui/menus.js`): street, sports, rally, muscle, super, hyper, ev,
     gt, prototype, formula.
   - **`paints[0]` is the default paint.** Make it the car's iconic color (for example, Isle of Man Green for the M4).
   - Exhaust and driver points go in `tools/cars/cfg/extra*.json`.
5. **Plates.** Every plate is the same blank plate carrying only a centered DRIFT WORLD logo, with no numbers or text
   (`plates.py` renders `public/drift/art/plate_*.jpg`). Add the car's mount points to `tools/cars/cfg/plates.json` and
   run `platefit.py <root> --write <id>` (under the car-files lock). Race cars have no plates.
6. **Physics.** Add the real specs, with sources, to `docs/car_specs.json`, then run `node dev/carspecs.mjs` to regenerate
   `src/drift/carspecs.js`. Add a `TUNE` entry in `cars.js` only for what the specs can't give. Run `node dev/rate.mjs
   --cars=<id>` and paste its line into `STATS`. See [PHYSICS.md](PHYSICS.md).
7. **Driver.** Add a `DRIVER_FIT` entry in `src/drift/driverfit.js` (seat crease, backrest, wheel center, radius and rake,
   pedal point; `helmet` and `neck` where needed). Measure the cabin with `dev/driverfit.html`. The figure itself stays exactly as downloaded.
8. **Audio voice.** In `src/drift/audio.js`, give the car a `VOICES` entry (or a `VOICE_OF` alias, or let `SOUND_LIKE` match its
   engine by name), plus `CAR_SMP` loops if recordings exist, level trims in `CAR_DB` / `CAR_CAL`, and `SHIFT_KIND` for sequential or DCT boxes.
9. **Thumbnail.** In the console on `/?dev`, run `(await import('/dev/garage_shots.js')).thumbs(['<id>'])`, then
   `python3 -P tools/cars/scripts/thumbs.py <root> <id>` to write `public/drift/cars/<id>/thumb.webp` (640x400).
10. **Credits.** Add the model's source to `CREDITS.md` and `public/credits.txt` only. There is no in-game credits screen.

## A map

1. Add an entry to `MAPS` in `src/drift/maps.js` with `id`, `name`, `sub`, `difficulty`, `song`, `track` (points, `stats`,
   `loop`, `post` sculpt hooks), `road` (barrier, shoulder, kerbs), `env`/`biome` (often spread from an existing map, with
   `like` / `audioLike`) and `targets` (bronze, silver, gold). Add flags as needed: `free` for practice, `loop` for laps,
   `air` for jumps, `waterFall`.
2. Add its id to `MAP_ORDER`, which sets both the menu order and NEXT MAP.
3. Scenery: write `src/drift/dress_<map>.js` and call it from the per-map dispatch at the end of `dress.js`
   (`if (id === '<map>') await dress<Map>(level, A)`). Use `dress_kit.js` and `dress_util.js` for shared building blocks and
   `dress_signs.js` for road signs to the local standard. Set the per-map look in `looks.js`.
4. Art (optional): loading screens, sky and backdrop in `public/drift/art/`. Missing files fall back gracefully.
5. Test it headless: `node dev/td_drive.mjs run --map=<id>` and `node dev/cornercheck.mjs run --maps=<id>`, then the smoke
   suite (`node dev/smoke/smoke.mjs <id>`).

## A song

1. Run `python3 tools/audio/music_prep.py IN.mp3 public/drift/audio/music_<slot>.ogg [--bpm N]`. It normalizes to -16 LUFS,
   encodes Ogg Opus at 128 kbps, and prints `{loopStart, loopEnd, bpm, bars, score}`.
2. In `src/drift/audio.js`, add `song('music_<slot>', loopStart, loopEnd)` to `MUSIC_LISTS[<mapId | menu | garage>]`. A
   `loopEnd` of 0 loops the whole song. The menu song also needs `hitOffset` and `bpm`, because the title drop syncs to its first downbeat.
3. Measure the loop's loudness (ffmpeg ebur128) and set the trim in `SONG_DB` (-16 minus the loop's LUFS, adjusted by ear).
4. Add the song's source to `CREDITS.md` and `public/drift/audio/CREDITS.md`.

## Props and textures

`tools/env/scripts`:
- `conv.py` converts a library or downloaded model into a prop GLB, driven by specs in `prop_specs.py`, and `build_props.py`
  runs it.
- `gen_props.py` builds procedural props.
- `build_tex.py` / `texlib.py` build PBR texture sets.
- `build_import_props.py` with `register_import_props.py` is the newer path for the user's downloads. It writes the
  `PROPS.push` blocks between markers in `src/drift/assets.js` and the matching entries in `public/drift/props/manifest.json`.

Build output lands in `tools/env/out/` before it is published into `public/drift/props` and `public/drift/tex`. Props that
should move when hit are registered in `propphys.js`, and breakaway posts in `impacts.js`.
