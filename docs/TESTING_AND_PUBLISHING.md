# Testing and publishing

## Build

```bash
npm run build          # vite build -> dist/ (index.html and flight.html; base './' so it works under /drift/)
npm run dev            # dev server on :5173, hmr off (several tools may drive the page; reload by hand)
npx vite preview --outDir <dir> --port 5195    # serve a build for the smoke suite
```

`vite.config.js` also adds a dev-only `POST /__shot?name=x` endpoint, which saves a data-URL frame to `dev/shots/x.jpg`.
Preview pages and QA helpers live in `dev/` (`dev/qa/qa.js`, `dev/garage_shots.js`, `dev/*.html`).

## Physics checks (no browser)

Run the Node rigs in `dev/`; see [PHYSICS.md](PHYSICS.md). They are fast and silent and need nothing but `node`.

## Headless smoke suite (`dev/smoke/`)

| Script | Checks |
|---|---|
| `smoke.mjs [mapIds]` | Every map loads to countdown or play. Writes `shot_<id>.jpg` and prints `ERRORS <n>` |
| `garage3.mjs` | Garage page, 12 car changes. Prints `showroom true` and `garage errors <n>` |
| `nextmusic.mjs` | Menu song, then the map song through results and NEXT MAP |
| `gate2.mjs [patch] [urlSuffix]` | The PRESS ANY KEY gate and the intro hit timing against the music |
| `grid.mjs` | The car grid page and its thumbnails |

The rules:
- **Always muted.** Pages open with `?mute` and Chromium launches with `--mute-audio`. `nextmusic.mjs` and `gate2.mjs` leave out
  `?mute` because they inspect the music state, so `--mute-audio` is what keeps them silent. Never test with sound on.
- **Only one headless Chromium at a time**, machine-wide, because several agents share the GPU. Take the lock first:
  ```bash
  until mkdir /tmp/dw_headless.lock 2>/dev/null; do sleep 0.3; done
  trap 'rmdir /tmp/dw_headless.lock' EXIT
  ```
- The scripts import `playwright-core`, which is **not** in `package.json` or the repo's `node_modules` (on this Mac it
  only exists inside the global `playwright` 1.58.2, which ESM imports can't reach). Before the first run, install it with
  `npm i --no-save playwright-core@1.58.2` in the repo root. Its Chromium is already in `~/Library/Caches/ms-playwright`;
  otherwise run `npx playwright-core install chromium-headless-shell`. The scripts expect the game at `http://localhost:5195`. `smoke.mjs` and `garage3.mjs` take another port with
  `--port N` or the `PORT` environment variable (several agents can each serve their own build:
  `PORT=5488 node dev/smoke/smoke.mjs sakura` or `node dev/smoke/smoke.mjs --port 5488 sakura`).
- Screenshots land in the current folder. Run the scripts from a scratch folder, or delete the `.jpg` files afterwards.

Example run against a fresh build:

```bash
npx vite build --outDir /tmp/dw_out && (npx vite preview --outDir /tmp/dw_out --port 5195 --strictPort &)
until mkdir /tmp/dw_headless.lock 2>/dev/null; do sleep 0.3; done
node dev/smoke/smoke.mjs; node dev/smoke/garage3.mjs
rmdir /tmp/dw_headless.lock
```

## Publish (GitHub Pages)

The live site is https://silasedel.github.io/drift/, served from the `gh-pages` branch of https://github.com/silasedel/drift.git.
The project rule is to publish after each big change.

`dev/smoke/publish.sh` does the whole flow (`dev/smoke/publish.sh test` stops after the tests):

1. It builds `main` HEAD in a **clean folder**, a separate clone at `/tmp/dwbuild` (one-time setup:
   `git clone https://github.com/silasedel/drift.git /tmp/dwbuild && cd /tmp/dwbuild && npm ci`). This keeps other agents'
   uncommitted edits in the working tree out of the build.
2. It serves that build on port 5195 and runs `smoke.mjs`, `garage3.mjs`, `nextmusic.mjs` and `gate2.mjs` under the headless
   lock. It aborts unless the output has `ERRORS 0`, `showroom true` and `garage errors 0`.
3. It runs **`git push origin <HEAD>:main`**.
4. It copies the build into a fresh folder, adds **`.nojekyll`** (so GitHub serves files that start with `_`), commits it as a
   new `gh-pages` root and **force-pushes** it.
5. It **polls the live page** every 10 s (up to 10 min) until the new `index-<hash>.js` name shows up in
   `https://silasedel.github.io/drift/`.
6. It replaces the repo's local `dist/` with the published build, so `server.js` serves what is live.

Players with the old version cached should **press Cmd+Shift+R** (Ctrl+Shift+R on Windows/Linux) to reload. Mention this
when you announce a deploy.
