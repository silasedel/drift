# Conventions (standing rules)

These are the user's standing rules. Follow them unless the user says otherwise in the conversation.

## Game content

- **Realistic physics only.** Don't add artificial helpers, and keep changes small and measured. Never make the rears
  looser on normal throttle, braking or shifting. See [PHYSICS.md](PHYSICS.md).
- **No in-game credits.** Sources are recorded in `CREDITS.md` and `public/credits.txt`, and the menu has no credits page.
- **Cars use real names, but carry no logos or badges** (strip them: `tools/cars/scripts/badgestrip.py`, `glbtexedit.py`).
- **Plates are blank** except for a centered DRIFT WORLD logo: no numbers, state text or stickers (`plates.py`).
- **The driver model stays exactly as downloaded**, with its own head, suit and markings, and **helmet on** (in every car).
  Only its seating and pose are fitted per car (`driverfit.js`).
- **The default paint is the car's iconic color**, and it goes first in the manifest (`paints[0]`).
- **Visual target: hyper-real at 60 fps.** MacBook Air-class laptops (base Apple M-series, Intel/AMD iGPUs) must hold 60 on
  the `medium` / `mhigh` tiers, which is what Auto starts them on (`autoTier` in `src/core/renderer.js`).
- **American spelling** in everything user-facing and in docs (tire, color, center, meter).
- All downloaded models are the user's licensed assets: use them freely. Move model zips out of `~/Downloads` into
  `source-models/` after use.

## Testing

- **Tests are always muted**: use `?mute` (or `?dev`) in the URL and launch Chromium with `--mute-audio`. Never play sound
  on the user's machine.
- Run only one headless Chromium at a time, under `/tmp/dw_headless.lock`. See [TESTING_AND_PUBLISHING.md](TESTING_AND_PUBLISHING.md).
- Prefer the Node rigs in `dev/` for physics, because they don't need a browser.

## Security

- The leaderboard uses **only a public/anon key** (Supabase `anon`, or the public restful-api.dev object). **Never** put a
  `service_role` or any other secret key in the client or the repo.
- Don't commit `.env`, certificates (`.cert/` is gitignored) or credentials.

## Git

- Commit messages are detailed. Say what changed, why (quote the user's ask), and the before and after numbers the rigs
  measured. End with the trailer:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```
- Publish to GitHub Pages after each big change (`dev/smoke/publish.sh`).
- **When several agents share the working tree, commit only your own hunks** through a temporary index. That way you never
  stage or reset someone else's edits:
  ```bash
  export GIT_INDEX_FILE=/tmp/myidx
  git read-tree HEAD
  git update-index --add --cacheinfo 100644,$(git hash-object -w path/to/file),path/to/file   # per file
  # (for part of a file: write your version of it to a temp file, hash-object -w that, same --cacheinfo)
  T=$(git write-tree); C=$(git commit-tree $T -p HEAD -F msg.txt); git update-ref refs/heads/main $C
  unset GIT_INDEX_FILE; git reset -q HEAD -- path/to/file   # sync the real index; the working tree is untouched
  ```
- **Car-files lock:** take `/tmp/dw_carfiles.lock` (with `mkdir`, and `rmdir` it when done) before editing
  `public/drift/cars/manifest.json`, `docs/car_specs.json`, `src/drift/carspecs.js`, `src/drift/cars.js`,
  `src/drift/audio.js`, `src/drift/driverfit.js`, `CREDITS.md` or `public/credits.txt`.
- Tag new code with a bracketed work-stream tag in its comments (`// [mytag] ...`) so the feature can be found with grep.
- Don't move or rename asset or source files. Paths are referenced across code, tools and manifests.
