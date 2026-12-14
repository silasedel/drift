#!/bin/bash
# [gi] Bake one map's global illumination end to end:  tools/bake/bake_map.sh <mapId> [--quick] [--port 5419] [--skip-export]
#   1. export   : headless Chromium (muted, under /tmp/dw_headless.lock) runs the map and writes its static scene
#                 (tools/bake/work/<map>/scene.json + scene.bin)
#   2. bake     : Blender Cycles bakes sky occlusion + sun bounce on the ground round the road, the road and probes along it
#   3. pack     : WebP maps + gi.json into public/drift/bake/<map>/ (lazy-loaded by src/run/lightmap.js)
# Needs a dev server for this project on the port (npx vite --port 5419). Per-map bake options: tools/bake/maps.json.
set -euo pipefail
cd "$(dirname "$0")/../.."
MAP="${1:?usage: bake_map.sh <mapId> [--quick] [--port N] [--skip-export]}"; shift
PORT=5419; QUICK=""; SKIP=""
while [ $# -gt 0 ]; do case "$1" in --quick) QUICK="--quick";; --port) PORT="$2"; shift;; --skip-export) SKIP=1;; esac; shift; done
WORK="tools/bake/work/$MAP"; OUT="public/drift/bake/$MAP"
mkdir -p "$WORK"
T0=$(date +%s)
if [ -z "$SKIP" ]; then
  echo "[gi] export $MAP"; node tools/bake/export_scene.mjs "$MAP" "$WORK" "$PORT"
fi
python3 tools/bake/map_opts.py "$MAP" "$WORK"
rm -f "$WORK/out/bake.json"
echo "[gi] bake $MAP"; blender -b --python tools/bake/bake_gi.py -- "$WORK" $QUICK 2>&1 | grep --line-buffered -E "^\[gi|Error|error|Traceback|line [0-9]+" || true
test -f "$WORK/out/bake.json" || { echo "[gi] bake failed"; exit 1; }
echo "[gi] pack $MAP"; python3 tools/bake/pack.py "$WORK" "$OUT"
echo "[gi] $MAP done in $(( $(date +%s) - T0 )) s"
