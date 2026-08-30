#!/bin/bash
# macOS: double-click this file to launch the app.
# (First time: right-click → Open, to bypass Gatekeeper.)
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Install the LTS from https://nodejs.org, then double-click again."
  read -r -p "Press Enter to close…"
  exit 1
fi
node scripts/launch.mjs
read -r -p "Press Enter to close…"
