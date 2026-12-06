#!/usr/bin/env bash
# The builder's pre-push checks in one command and one line when green (builder.md step 7): unit tests,
# lint, typecheck + build, bundle budget. Capped at 270 s in all (CLAUDE.md "Context budget": a longer
# foreground command misses the prompt cache), so it takes no smoke or review: run those after it,
# each under its own `timeout 270`. Stops at the first failure and prints its errors and tail
# (scripts/quiet.sh); full logs in /tmp/sc-logs. Exit 124: the cap was hit, run the steps one by one.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
budget=270
start=$(date +%s)
steps=("npm test" "npm run lint" "npm run build" "npm run check:bundle")
for s in "${steps[@]}"; do
  left=$(( budget - ($(date +%s) - start) ))
  if [ "$left" -le 5 ]; then echo "ship-check: out of time before \`$s\` (cap ${budget} s): run the rest one by one"; exit 124; fi
  # shellcheck disable=SC2086
  out=$(bash "$here/quiet.sh" timeout "$left" $s)
  code=$?
  if [ "$code" -ne 0 ]; then
    printf '%s\n' "$out"
    echo "ship-check: FAILED at \`$s\` (exit $code$([ "$code" -eq 124 ] && echo ', hit the time cap'))"
    exit "$code"
  fi
done
echo "ship-check: all ${#steps[@]} passed in $(( $(date +%s) - start )) s (${steps[*]})"
