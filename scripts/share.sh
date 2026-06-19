#!/usr/bin/env bash
#
# share.sh — expose the Portfolio Manager on a private, login-gated public URL.
#
# What it does:
#   1. Ensures deps are installed, the DB schema exists, and demo data is seeded.
#   2. Starts the Next.js server (dev by default) on $PORT if it isn't running.
#   3. Opens a public tunnel and prints the URL to open on your phone.
#
# Privacy / login:
#   • The app itself is login-gated (JWT auth) — nobody sees your data without
#     credentials. Demo: demo@portfolio.app / demo1234
#   • By default this uses an account-less Cloudflare quick tunnel. The app login
#     is your private gate.
#   • For an EXTRA password gate in front of the app, set NGROK_AUTHTOKEN and
#     BASIC_AUTH="user:pass" and the script uses ngrok with HTTP basic-auth.
#
# Requirements: outbound network egress must be allowed in this environment.
# (Cloudflare quick tunnels need *.trycloudflare.com / *.argotunnel.com;
#  ngrok needs *.ngrok.com / *.ngrok-agent.com.)
#
# Usage:
#   ./scripts/share.sh                # cloudflared quick tunnel (no account)
#   BASIC_AUTH=me:secret NGROK_AUTHTOKEN=xxx ./scripts/share.sh   # ngrok + basic auth
#
set -euo pipefail

PORT="${PORT:-3000}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="$ROOT/bin"
cd "$ROOT"
mkdir -p "$BIN"

log() { printf '\033[1;34m▸ %s\033[0m\n' "$*"; }
err() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; }

# --- 1. one-time setup ----------------------------------------------------
if [ ! -d node_modules ]; then
  log "Installing dependencies…"
  npm install --no-audit --no-fund
fi
if [ ! -f prisma/dev.db ] && [ "${DATABASE_URL:-file:./dev.db}" = "file:./dev.db" ]; then
  log "Creating database schema…"
  npx prisma db push --skip-generate
  log "Seeding demo data…"
  npm run db:seed || true
fi

# --- 2. start the app if not already serving ------------------------------
if curl -s -o /dev/null --max-time 3 "http://localhost:$PORT/login"; then
  log "App already serving on :$PORT"
else
  log "Starting Next.js on :$PORT…"
  (npm run dev > "$ROOT/.share-server.log" 2>&1 &)
  for _ in $(seq 1 30); do
    if curl -s -o /dev/null --max-time 2 "http://localhost:$PORT/login"; then break; fi
    sleep 1
  done
  if ! curl -s -o /dev/null --max-time 2 "http://localhost:$PORT/login"; then
    err "Server did not come up — see .share-server.log"
    exit 1
  fi
  log "App is up on :$PORT"
fi

# --- 3a. ngrok path (extra basic-auth gate) -------------------------------
if [ -n "${NGROK_AUTHTOKEN:-}" ]; then
  if ! command -v ngrok >/dev/null 2>&1; then
    log "Downloading ngrok…"
    curl -sL "https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.tgz" | tar -xz -C "$BIN"
    export PATH="$BIN:$PATH"
  fi
  ngrok config add-authtoken "$NGROK_AUTHTOKEN" >/dev/null 2>&1 || true
  AUTH_FLAG=()
  if [ -n "${BASIC_AUTH:-}" ]; then AUTH_FLAG=(--basic-auth "$BASIC_AUTH"); log "Extra gate: HTTP basic-auth enabled"; fi
  log "Opening ngrok tunnel… (URL appears below; Ctrl-C to stop)"
  exec ngrok http "$PORT" "${AUTH_FLAG[@]}"
fi

# --- 3b. cloudflared quick tunnel (account-less, default) -----------------
CF="$BIN/cloudflared"
if [ ! -x "$CF" ]; then
  log "Downloading cloudflared…"
  curl -sL --max-time 120 -o "$CF" \
    "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"
  chmod +x "$CF"
fi

LOGF="$ROOT/.share-tunnel.log"
: > "$LOGF"
log "Opening Cloudflare tunnel…"
"$CF" tunnel --url "http://localhost:$PORT" --no-autoupdate > "$LOGF" 2>&1 &
CF_PID=$!
trap 'kill $CF_PID 2>/dev/null || true' EXIT

URL=""
for _ in $(seq 1 30); do
  URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOGF" | head -1 || true)"
  [ -n "$URL" ] && break
  if grep -q "not in allowlist\|403 Forbidden" "$LOGF"; then
    err "Egress blocked: this environment's network policy does not allow tunnels."
    err "Recreate the session with a permissive network policy, then re-run."
    exit 2
  fi
  sleep 1
done

if [ -z "$URL" ]; then
  err "Could not obtain a tunnel URL. Log tail:"; tail -15 "$LOGF" >&2; exit 1
fi

printf '\n\033[1;32m╭───────────────────────────────────────────────╮\033[0m\n'
printf '\033[1;32m│  Private (login-gated) URL — open on your phone │\033[0m\n'
printf '\033[1;32m╰───────────────────────────────────────────────╯\033[0m\n'
printf '\n   \033[1;36m%s\033[0m\n\n' "$URL"
printf '   Login: demo@portfolio.app / demo1234\n'
printf '   (App login gates all data. Ctrl-C to stop sharing.)\n\n'

wait $CF_PID
