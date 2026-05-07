#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${PORT:-3000}"
HOST="${HOST:-0.0.0.0}"
STORAGE_ROOT="${1:-$SCRIPT_DIR/storage}"
MAX_UPLOAD_BYTES="${MAX_UPLOAD_BYTES:-}"

echo "[File Server] Working Dir: $SCRIPT_DIR"
echo "[File Server] Storage Root: $STORAGE_ROOT"
echo "[File Server] Host: $HOST"
echo "[File Server] Port: $PORT"
if [[ -n "$MAX_UPLOAD_BYTES" ]]; then
  echo "[File Server] Max Upload Bytes: $MAX_UPLOAD_BYTES"
fi

if [[ ! -d node_modules ]]; then
  echo "[File Server] Installing dependencies..."
  npm install
fi

if [[ "${AUTO_OPEN_BROWSER:-1}" == "1" ]]; then
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:$PORT" >/dev/null 2>&1 || true
  elif command -v open >/dev/null 2>&1; then
    open "http://localhost:$PORT" >/dev/null 2>&1 || true
  fi
fi

ARGS=(server.js --host "$HOST" --storage "$STORAGE_ROOT")
if [[ -n "$MAX_UPLOAD_BYTES" ]]; then
  ARGS+=(--max-upload-bytes "$MAX_UPLOAD_BYTES")
fi

node "${ARGS[@]}"
