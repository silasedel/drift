#!/bin/zsh
# build main HEAD, run the muted smoke suite under the headless lock, publish to main + gh-pages, swap repo dist
#   dev/smoke/publish.sh          build, test, push main, deploy gh-pages, wait until live, replace ./dist
#   dev/smoke/publish.sh test     build and test only (nothing is pushed)
# Needs a clean build clone at /tmp/dwbuild (git clone https://github.com/silasedel/drift.git /tmp/dwbuild && cd /tmp/dwbuild
# && npm ci) and playwright-core in this repo's node_modules. See docs/TESTING_AND_PUBLISHING.md.
set -e
S="$(cd "$(dirname "$0")" && pwd)"     # SMOKE_DIR: this folder (dev/smoke)
R="$(cd "$S/../.." && pwd)"            # REPO: the repo root
H=$(git -C "$R" rev-parse main); echo "HEAD $H"
cd /tmp/dwbuild; git fetch -q "$R" main; git checkout -q --detach $H
rm -rf /tmp/dwbuild_out; npx vite build --outDir /tmp/dwbuild_out 2>&1 | tail -1; echo $H > /tmp/dwbuild_head
lsof -ti :5195 | xargs kill 2>/dev/null || true
npx vite preview --outDir /tmp/dwbuild_out --port 5195 --strictPort >/dev/null 2>&1 & PV=$!
sleep 3
until mkdir /tmp/dw_headless.lock 2>/dev/null; do sleep 0.3; done
trap 'rmdir /tmp/dw_headless.lock 2>/dev/null; kill $PV 2>/dev/null' EXIT INT TERM
cd "$S"
rm -f /tmp/dw_smoke_res.json   # [preload2] smoke.mjs records what each map loads (SMOKE_RES) for the preload.json check below
OUT=$( { SMOKE_RES=/tmp/dw_smoke_res.json node smoke.mjs; node garage3.mjs; node nextmusic.mjs; node gate2.mjs patch ''; } 2>&1 ); echo "$OUT"
rmdir /tmp/dw_headless.lock 2>/dev/null || true; kill $PV 2>/dev/null || true
echo "$OUT" | grep -q "^ERRORS 0" || { echo "FAIL smoke"; exit 1; }
echo "$OUT" | grep -q "showroom true" || { echo "FAIL garage"; exit 1; }
echo "$OUT" | grep -q "garage errors 0" || { echo "FAIL garage errors"; exit 1; }
# [preload2] the background download's per-map lists (public/drift/preload.json) against what the smoke run saw each map
# load: stale lists are fixed in the build that gets deployed (no browser, a second or two). Never fails the release.
node "$R/dev/preload_check.mjs" --res /tmp/dw_smoke_res.json --dist /tmp/dwbuild_out --fix 2>&1 || true
[ "$1" = "test" ] && exit 0
git -C "$R" push -q origin $H:main
rm -rf /tmp/ghp; mkdir /tmp/ghp; cp -R /tmp/dwbuild_out/. /tmp/ghp/; cd /tmp/ghp; touch .nojekyll
git init -q -b gh-pages; git add -A; git -c user.name="Silas Edel" -c user.email=silasedel@users.noreply.github.com commit -qm "Deploy $H"
git push -qf https://github.com/silasedel/drift.git gh-pages
JS=$(grep -o 'index-[A-Za-z0-9_-]*\.js' /tmp/dwbuild_out/index.html | head -1); echo "waiting for $JS"
for i in {1..60}; do curl -s "https://silasedel.github.io/drift/?$RANDOM" | grep -q "$JS" && { echo LIVE $JS; break; }; sleep 10; done
rm -rf "$R/dist.new"; cp -R /tmp/dwbuild_out "$R/dist.new"; rm -rf "$R/dist.old"; mv "$R/dist" "$R/dist.old"; mv "$R/dist.new" "$R/dist"; rm -rf "$R/dist.old"
echo PUBLISHED $H
