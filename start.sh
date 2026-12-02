#!/usr/bin/env bash
# ============================================================
# Louisiana Schools × Investment — one-command launcher
# ============================================================
# Boots the Next.js frontend (and optionally regenerates the
# data pipeline on the way through).
#
#   ./start.sh          → install deps if needed, then `npm run dev`
#   ./start.sh build    → also rebuild the data pipeline first
#   ./start.sh prod     → production build + serve
#   ./start.sh fresh    → wipe node_modules and reinstall
#   ./start.sh data     → ONLY regenerate the JSON dataset
#
# Open http://localhost:3000 when it says "Ready".
# ============================================================

set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
FRONTEND="$ROOT/nexusdevdays"
BACKEND="$ROOT/backend"

bold()  { printf "\033[1m%s\033[0m\n" "$*"; }
green() { printf "\033[32m%s\033[0m\n" "$*"; }
red()   { printf "\033[31m%s\033[0m\n" "$*"; }
gray()  { printf "\033[2m%s\033[0m\n" "$*"; }

need() { command -v "$1" >/dev/null 2>&1 || { red "✗ '$1' is required but not installed."; exit 1; }; }
need node
need npm

ensure_deps() {
  if [ ! -d "$FRONTEND/node_modules" ]; then
    bold "Installing frontend dependencies…"
    (cd "$FRONTEND" && npm install)
    green "✓ npm install done"
  fi
}

run_backend_pipeline() {
  if [ ! -d "$BACKEND/.venv" ]; then
    bold "Setting up Python venv for backend…"
    (cd "$BACKEND" && python3 -m venv .venv && \
      .venv/bin/pip install --quiet -r requirements.txt)
    green "✓ venv ready"
  fi
  bold "Refreshing data pipeline (backend)…"
  (cd "$BACKEND" && source .venv/bin/activate && \
    python3 scripts/process_data.py && \
    python3 scripts/parse_intervention.py && \
    python3 scripts/fetch_census_data.py && \
    python3 scripts/fetch_led_investments.py && \
    python3 scripts/build_master_school_dataset.py && \
    python3 scripts/build_ml_features.py && \
    python3 scripts/build_frontend_dataset.py && \
    python3 scripts/validate.py)
  cp "$BACKEND/data/processed/frontend_dataset.json" \
     "$FRONTEND/public/data/backend_dataset.json"
  green "✓ backend dataset regenerated"
}

run_frontend_transform() {
  bold "Transforming dataset for frontend…"
  (cd "$FRONTEND" && node scripts/build-from-backend.mjs)
  green "✓ frontend JSON files written"
}

case "${1:-dev}" in
  dev)
    ensure_deps
    bold "Starting dev server (http://localhost:3000)…"
    gray "Tip: press ⌘K in the app to open the data chatbot."
    cd "$FRONTEND" && npm run dev
    ;;

  build)
    ensure_deps
    run_backend_pipeline
    run_frontend_transform
    bold "Starting dev server (http://localhost:3000)…"
    cd "$FRONTEND" && npm run dev
    ;;

  data)
    ensure_deps
    run_backend_pipeline
    run_frontend_transform
    green "✓ All data regenerated."
    ;;

  prod)
    ensure_deps
    bold "Building production bundle…"
    (cd "$FRONTEND" && npm run build)
    green "✓ Build OK. Serving on http://localhost:3000"
    cd "$FRONTEND" && npm run start
    ;;

  fresh)
    bold "Wiping frontend node_modules…"
    rm -rf "$FRONTEND/node_modules" "$FRONTEND/.next"
    ensure_deps
    bold "Starting dev server…"
    cd "$FRONTEND" && npm run dev
    ;;

  *)
    cat <<EOF
Usage: ./start.sh [command]

  (no args) dev   start the Next.js dev server (default)
  build           regenerate the dataset, then start dev
  data            regenerate the dataset only (no server)
  prod            production build, then \`npm run start\`
  fresh           wipe node_modules + .next, reinstall, then dev
EOF
    exit 1
    ;;
esac
