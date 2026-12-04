#!/bin/bash
# Double-click to build and start DRIFT WORLD, then open it in your browser.
#
# [prio] Priority, without sudo and without changing any system setting (everything below ends when the browser quits):
#  - Google Chrome, when it is installed: if Chrome is not running yet it is started with flags that stop it throttling the
#    game (--disable-background-timer-throttling, --disable-renderer-backgrounding, --disable-backgrounding-occluded-windows:
#    no slowdown when another window covers it or it loses focus) and --force_high_performance_gpu (Macs with two GPUs use
#    the fast one). If Chrome is already open those flags cannot be added; the game opens in a new tab as usual.
#  - The browser's processes (main, GPU, renderers) are moved to the best latency and throughput QoS tiers (taskpolicy -t 0
#    -l 0: macOS never coalesces their timers or throttles them like a background app). Raising the Unix priority (a negative
#    nice) needs root on macOS, so that is not done; instead this script's own game server runs at a lower priority
#    (nice 5) so it never competes with the browser for the CPU.
#  - Undo: quit the browser (the tiers and flags go with its processes). Nothing persists. To skip all of it, run with
#    DW_PLAIN=1 (plain `open` in your default browser, as before).
# The game itself asks for the fast GPU (WebGL powerPreference 'high-performance') and holds a screen wake lock while a run is on.
cd "$(dirname "$0")" || exit 1
if ! command -v npm >/dev/null 2>&1; then echo "Node.js is needed: install it from https://nodejs.org and run this again."; read -r -p "Press Return to close."; exit 1; fi
[ -d node_modules ] || npm install || { read -r -p "Install failed. Press Return to close."; exit 1; }
URL="http://localhost:8080"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

boost() {   # best QoS tiers for every process of the browser (pattern: pgrep -f)
  local pids; pids=$(pgrep -f "$1") || return 0
  for p in $pids; do taskpolicy -t 0 -l 0 -p "$p" 2>/dev/null; done
  echo "Priority: $(echo "$pids" | wc -l | tr -d ' ') browser processes on the top latency / throughput tiers."
}

launch() {
  # wait for the server (the build comes first), at most 3 minutes
  for _ in $(seq 1 180); do curl -s -o /dev/null "$URL" && break; sleep 1; done
  if [ -n "$DW_PLAIN" ]; then open "$URL"; return; fi
  if [ -x "$CHROME" ]; then
    if pgrep -xq "Google Chrome"; then
      open -a "Google Chrome" "$URL"
    else
      nohup taskpolicy -t 0 -l 0 "$CHROME" --new-window \
        --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows \
        --force_high_performance_gpu "$URL" >/dev/null 2>&1 &
      disown
    fi
    sleep 6; boost "Google Chrome"
  else
    open "$URL"
    sleep 6; boost "Safari|com.apple.WebKit.WebContent|com.apple.WebKit.GPU"
  fi
}

launch &
npm run build || { read -r -p "Build failed. Press Return to close."; exit 1; }
exec nice -n 5 node server.js
