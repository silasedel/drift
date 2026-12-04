# Roadmap: open items and known issues

This is a short list. `docs/REQUESTS.md` has the full audit of every request, but it dates from Dec 3 and some of its
IN PROGRESS / PARTIAL items have been done since. Check the code and `git log` before acting on it.

## Known issues

- **Leaderboard backend.** The live board is the shared object on `api.restful-api.dev`, which allows only about 50 requests a
  day per IP. Moving to Supabase needs the owner to sign in and create the project; see `docs/LEADERBOARD_SETUP.md`.
  Use only the anon key (see CONVENTIONS.md).
- **Sakura Pass, the 29 deg grass bank:** a stopped car can still stay put on it, even after `0990e1f` (cars on steep ground
  now roll or slide).
- **Volcano Island cliff "float":** reported, but not reproduced. The car may seem to hang off the cliff edge
  (`airStep` in `game.js`).
- **Uncommitted `[stab]` GPU-recovery work** in the working tree, from an earlier session and unverified. In
  `src/drift/game.js`, `recoverGPU()` reloads the scene after a WebGL context restore, and `start()` trims the garage's warm cars
  before a map loads. `src/drift/assets.js` only moves the `boat_fishing` prop entry. Test it (lose the context with
  `WEBGL_lose_context`) before you commit or drop it.
- **Performance:** there may be more to gain on MacBook Air-class laptops (medium / mhigh), especially on the heavy maps
  (Sakura Pass, Volcano Island, Night City).

## Not built yet (the user's ideas)

- More Sakura Pass features: a **torii gate run**, a **snow-shed tunnel**, a **summit viewpoint** and a **lantern section**.
- Career and progression: coins, upgrades, unlocks and priced locked cards. This is planned, not built
  (`docs/PROGRESSION_PLAN.md`, marked LATER).

## Older open items from REQUESTS.md (verify first)

- The F40's tail lenses look glazed (REQUESTS 4.23).
- The starter car's white front bumper should be body color (4.24).
- The menu song was chosen by an agent and the user hasn't approved it (3.14).
- The crash sound plays every sample to its full length, with no fade-out (3.7).
