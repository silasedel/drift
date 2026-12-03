#!/bin/bash
# Double-click to build and start DRIFT WORLD, then open it in your browser.
cd "$(dirname "$0")" || exit 1
if ! command -v npm >/dev/null 2>&1; then echo "Node.js is needed: install it from https://nodejs.org and run this again."; read -r -p "Press Return to close."; exit 1; fi
[ -d node_modules ] || npm install || { read -r -p "Install failed. Press Return to close."; exit 1; }
(sleep 4 && open "http://localhost:8080") &
npm run play
