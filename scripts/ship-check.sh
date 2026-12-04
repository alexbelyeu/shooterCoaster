#!/usr/bin/env bash
# The builder's pre-push checks in one command, one line on success (builder.md step 7):
# unit tests, lint, typecheck + build, bundle budget, then any narrow checks given:
#   bash scripts/ship-check.sh                       # the four
#   bash scripts/ship-check.sh --shard level3        # + that smoke shard
#   bash scripts/ship-check.sh --review level3       # + the ride review (npm run review)
# Stops at the first failure and prints its errors and tail (scripts/quiet.sh); full logs in /tmp/sc-logs.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
steps=("npm test" "npm run lint" "npm run build" "npm run check:bundle")
while [ $# -gt 0 ]; do
  case "$1" in
    --shard) steps+=("node e2e/smoke.mjs --shard $2"); shift 2 ;;
    --review) steps+=("npm run review -- --level $2"); shift 2 ;;
    *) echo "ship-check: unknown option $1"; exit 2 ;;
  esac
done
start=$(date +%s)
for s in "${steps[@]}"; do
  # shellcheck disable=SC2086
  out=$(bash "$here/quiet.sh" $s)
  code=$?
  if [ "$code" -ne 0 ]; then
    printf '%s\n' "$out"
    echo "ship-check: FAILED at \`$s\` (exit $code)"
    exit "$code"
  fi
done
echo "ship-check: all ${#steps[@]} passed in $(( $(date +%s) - start )) s (${steps[*]})"
