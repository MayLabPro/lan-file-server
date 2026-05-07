#!/usr/bin/env bash
set -euo pipefail

PORT="${1:-3000}"
echo "[File Server] Trying to stop server on port $PORT ..."

collect_listen_pids() {
  if command -v lsof >/dev/null 2>&1; then
    lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true
    return
  fi

  if command -v ss >/dev/null 2>&1; then
    ss -ltnp "sport = :$PORT" 2>/dev/null | awk -F 'pid=' 'NF>1{print $2}' | awk -F ',' '{print $1}' | sort -u
    return
  fi

  if command -v netstat >/dev/null 2>&1; then
    netstat -ltnp 2>/dev/null | awk -v p=":$PORT" '$4 ~ p {print $7}' | awk -F '/' '{print $1}' | sed '/^$/d' | sort -u
    return
  fi
}

PIDS="$(collect_listen_pids)"

if [[ -z "${PIDS// }" ]]; then
  echo "[File Server] No listening process found."
  exit 0
fi

STOPPED=0
while IFS= read -r PID; do
  [[ -z "$PID" ]] && continue
  CMDLINE="$(ps -p "$PID" -o command= 2>/dev/null || true)"
  if [[ "$CMDLINE" == *node* && "$CMDLINE" == *server.js* ]]; then
    kill "$PID" 2>/dev/null || true
    sleep 0.3
    if ps -p "$PID" >/dev/null 2>&1; then
      kill -9 "$PID" 2>/dev/null || true
    fi
    echo "[File Server] Stopped PID: $PID"
    STOPPED=$((STOPPED + 1))
  fi
done <<< "$PIDS"

if [[ "$STOPPED" -eq 0 ]]; then
  echo "[File Server] Found listener, but not this server.js process."
fi

echo "[File Server] Done."
