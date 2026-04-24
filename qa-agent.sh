#!/usr/bin/env bash
# Flare QA Test Agent – start script
# Runs the agent in the background, logs to server/test-agent.log

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SERVER_DIR="$SCRIPT_DIR/server"
LOG="$SERVER_DIR/test-agent.log"
PID_FILE="$SERVER_DIR/test-agent.pid"

# ── stop old instance if running ──────────────────────────────────────────────
if [[ -f "$PID_FILE" ]]; then
  OLD_PID=$(cat "$PID_FILE")
  if kill -0 "$OLD_PID" 2>/dev/null; then
    echo "Stopping old test-agent (pid $OLD_PID)..."
    kill "$OLD_PID"
  fi
  rm -f "$PID_FILE"
fi

case "${1:-start}" in
  start)
    echo "Starting Flare QA Test Agent (logs → $LOG)"
    cd "$SERVER_DIR"
    nohup node test-agent.js >> "$LOG" 2>&1 &
    echo $! > "$PID_FILE"
    echo "Agent PID: $(cat "$PID_FILE")"
    echo "Tail the log:  tail -f $LOG"
    ;;
  stop)
    echo "Agent stopped."
    ;;
  once)
    echo "Running a single test pass..."
    cd "$SERVER_DIR"
    node test-agent.js --once
    ;;
  status)
    if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
      echo "Agent is RUNNING (pid $(cat "$PID_FILE"))"
    else
      echo "Agent is NOT running"
    fi
    ;;
  logs)
    tail -f "$LOG"
    ;;
  *)
    echo "Usage: $0 {start|stop|once|status|logs}"
    ;;
esac
