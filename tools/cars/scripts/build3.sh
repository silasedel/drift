#!/bin/sh
# [car3] build3.sh <id> [out_root] [glbtex args...]: rebuild one car from its source with the logos kept.
#   prep.py (badges / logos / decals as role 'badge', the source's alpha cut-outs kept) -> glbmask.py -> the car's non-logo
#   post steps -> glbtex.py (default --max 2048 --max-normal 2048 --opaque). Output <out_root>/<id>/car.glb + measure.json.
# The old logo clean-ups (badgestrip.py, glbkill.py badge kills, texedits / badges.json / post_evrace.json paint-outs,
# wheelclean.py, sidewallclean.py) are no longer run.
id=$1; O=${2:-/tmp/b3}; shift; [ $# -gt 0 ] && shift
R="/Users/silasedel/Downloads/Apps_Games/Drift World"; cd "$R/tools/cars/scripts"
mkdir -p "$O/src"; CFG=../cfg/$id.json
case $id in
  m4)  [ -f "$O/src/m4.blend" ] || blender -b --disable-autoexec --factory-startup -P pre_m4.py -- "$R/source-models/incoming/2021-bmw-m4-competition/source/BMW M4 2021 v1.fbx" "$O/src/m4.blend" > "$O/src/m4.log" 2>&1
       python3 -c "import json,sys; c=json.load(open('$CFG')); c['src']='$O/src/m4.blend'; json.dump(c,open('$O/src/m4.json','w'))"; CFG="$O/src/m4.json";;
  z32) [ -f "$O/src/z32.blend" ] || blender -b --disable-autoexec --factory-startup -P pre_z32.py -- "$R/source-models/incoming/nissan-fairlady-z32-yamasita-inital-d-wangan/source/unz/Car537201.fbx" "$O/src/z32.blend" > "$O/src/z32.log" 2>&1
       python3 -c "import json,sys; c=json.load(open('$CFG')); c['src']='$O/src/z32.blend'; json.dump(c,open('$O/src/z32.json','w'))"; CFG="$O/src/z32.json";;
esac
rm -rf "$O/$id"
blender -b --disable-autoexec --factory-startup -P prep.py -- "$CFG" "$O/$id" > "$O/$id.log" 2>&1
grep -E "DONE|Traceback|Error" "$O/$id.log" | head -5
[ -f "$O/$id/car.glb" ] || { echo "build3: $id failed"; exit 1; }
python3 -P glbmask.py "$O/$id/car.glb" "$O/$id/masks.json"
case $id in
  chaser) A="$O/altezza/car.glb"; [ -f "$A" ] || A="$R/public/drift/cars/altezza/car.glb"
          python3 -P glbgraft.py "$O/chaser/car.glb" "$A" --mat '^interior:' --skip 'TRD' --box -0.66,0.2,-0.95,0.66,1.12,1.5 --offset 0,-0.03,-0.06 --name cabin ;;
  markii) python3 -P glbstrip.py "$O/markii/car.glb" '^paint:' ;;
  z32)    python3 -P texremap.py /private/tmp/claude-501/s/468825780325/scratchpad/cars2/backup/glb/z32.glb "$O/z32/car.glb" ../cfg/texedits_c3.json z32 "$O/z32_te.json" && python3 -P glbtexedit.py "$O/z32_te.json" "$O" ;;
esac
python3 -P glbtex.py "$O/$id/car.glb" --opaque ${@:---max 1024 --max-normal 1024}
