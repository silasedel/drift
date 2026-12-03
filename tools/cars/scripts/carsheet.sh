#!/bin/sh
# carsheet.sh <id> [prefix]  -> review/<prefix><id>.jpg from dev/shots/c_<id>_*.jpg
W="/private/tmp/claude-501/-Users-silasedel-Library-Application-Support-Claude-scratch-workspaces-a2432c3f-704a-48a2-8201-54e53d82f100-f0a1068f-9464-4c58-b7e3-43eb8e799611-scratch-2026-12-01-8f04da/1ef082b9-bdab-4045-ac87-7d1af7d6f60a/scratchpad/cars-work"
P="/Users/silasedel/Library/Application Support/Claude/scratch-workspaces/a2432c3f-704a-48a2-8201-54e53d82f100/f0a1068f-9464-4c58-b7e3-43eb8e799611/scratch-2026-12-01-8f04da"
id=$1; cd "$P/dev/shots"
python3 "$W/scripts/sheet.py" "$W/review/car_$id.jpg" 3 640 360 c_${id}_front34.jpg c_${id}_rear34.jpg c_${id}_side.jpg c_${id}_wheelF.jpg c_${id}_chase.jpg c_${id}_tail.jpg
