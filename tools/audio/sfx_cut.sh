#!/bin/bash
# [sfx] Cut a one-shot out of a longer recording: span, high-pass (drops the engine's rumble under a turbo sound), 4 ms fade
# in, a fade out over the last 35%, peak-normalized to PEAK dBFS, Ogg Opus mono 48 kHz 64 kbps (the game's one-shot format).
#   tools/audio/sfx_cut.sh IN FROM TO HP_HZ PEAK_DB OUT.ogg
set -euo pipefail
IN="$1"; FROM="$2"; TO="$3"; HP="$4"; PEAK="$5"; OUT="$6"
DUR=$(echo "$TO - $FROM" | bc -l); FO=$(printf "%.4f" "$(echo "$DUR * 0.35" | bc -l)"); FS=$(printf "%.4f" "$(echo "$DUR - $FO" | bc -l)"); DUR=$(printf "%.3f" "$DUR")
AF="highpass=f=$HP:p=2,highpass=f=$HP:p=2,afade=t=in:d=0.004,afade=t=out:st=$FS:d=$FO:curve=exp"
MAX=$(ffmpeg -v info -ss "$FROM" -to "$TO" -i "$IN" -ac 1 -ar 48000 -af "$AF,volumedetect" -f null - 2>&1 | sed -n 's/.*max_volume: \(-*[0-9.]*\) dB/\1/p')
G=$(echo "$PEAK - ($MAX)" | bc -l)
ffmpeg -v error -y -ss "$FROM" -to "$TO" -i "$IN" -ac 1 -ar 48000 -af "$AF,volume=${G}dB" -c:a libopus -b:a 64k "$OUT"
echo "$OUT: ${DUR}s, peak $MAX dB -> $PEAK dB (gain $G dB)"
