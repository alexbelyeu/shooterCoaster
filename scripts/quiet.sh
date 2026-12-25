#!/usr/bin/env bash
# Run a noisy command without flooding the agent's context (CLAUDE.md "Context budget").
# The full output goes to a log file; you get one status line, and on failure the
# error/failure lines plus the tail. The exit code is the command's own.
#
#   bash scripts/quiet.sh npm test
#   bash scripts/quiet.sh node e2e/smoke.mjs --shard level1
#
# One turn's runs share a 270 s clock, because the prompt cache expires after 5 minutes without a turn:
# several `timeout 270` runs chained in one command, or sent as several calls in one message (they run one
# after another), passed it together (#2347: 22 misses, 3.5M tokens). The clock starts when the message was
# sent, read from the agent's transcript (`run-usage.cjs --turn-start`), so a `sleep` between two runs doesn't
# reset it (#2679). Outside an agent session, a run that starts within a second of the last one's end, in the
# same directory, is the same turn. Exit 124 means the clock ran out.
# QUIET_CAP sets the seconds; QUIET_CAP=0 turns it off, for the few runs that must be longer (`npm run verify`).
#
# Need more? grep -n / sed -n the log file it names. QUIET_TAIL (default 15 on success,
# 40 on failure) and QUIET_LOG_DIR (default /tmp/sc-logs) override the defaults.
set -u
dir="${QUIET_LOG_DIR:-/tmp/sc-logs}"
mkdir -p "$dir"
name="$(printf '%s' "$*" | tr -c 'A-Za-z0-9._-' '_' | cut -c1-60)"
log="$dir/$(date +%H%M%S)-$$-$name.log"

cap="${QUIET_CAP:-270}"
command -v timeout >/dev/null || cap=0
if [ "$cap" -gt 0 ]; then
  clock="$dir/turn-$(pwd | cksum | cut -d' ' -f1)"
  now=$(date +%s)
  turn_start=0 last_end=0
  [ -f "$clock" ] && read -r turn_start last_end <"$clock"
  [ $((now - last_end)) -le 1 ] || turn_start=$now
  if [ -n "${CLAUDE_CODE_SESSION_ID:-}" ]; then
    sent=$(node "$(dirname "${BASH_SOURCE[0]}")/run-usage.cjs" --turn-start 2>/dev/null)
    [[ "$sent" =~ ^[0-9]+$ ]] && turn_start=$sent
  fi
  left=$((cap - (now - turn_start)))
  if [ "$left" -le $((cap / 20)) ]; then
    echo "── $* → NOT STARTED: this message's earlier commands used its $cap s. Send it alone in your next message (a sleep doesn't reset the clock)."
    exit 124
  fi
  timeout -k 10 "$left" "$@" >"$log" 2>&1
  code=$?
  echo "$turn_start $(date +%s)" >"$clock"
else
  "$@" >"$log" 2>&1
  code=$?
fi
echo "── $* → exit $code · $(wc -l <"$log" | tr -d ' ') lines · full log: $log"
if [ "$code" -eq 124 ] && [ "$cap" -gt 0 ] && [ "$left" -lt "$cap" ]; then
  echo "── this run had $left s: the rest of this message's $cap s was already used. Send it alone, or split it."
fi
if [ "$code" -ne 0 ]; then
  echo "── error / failure lines (first 60):"
  grep -n -i -E '(error|fail|✗|✘|×|exception|assert|over budget|timed? ?out|stalled)' "$log" |
    grep -v -i -E '(^|[^0-9])0 (errors?|failed|failures?)|errors?[=:] ?0([^0-9]|$)' | head -n 60
  echo "── last ${QUIET_TAIL:-40} lines:"
  tail -n "${QUIET_TAIL:-40}" "$log"
else
  tail -n "${QUIET_TAIL:-15}" "$log"
fi
exit "$code"
