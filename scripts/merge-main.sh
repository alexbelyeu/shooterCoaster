#!/usr/bin/env bash
# Merge origin/main into the current branch: never a rebase, never a force-push.
# The doc files .gitattributes marks `merge=union` merge by keeping both sides' lines (both
# versions of a row both edited stay: delete the stale one if it matters). Applied through
# .git/info/attributes too, so a branch cut before those lines landed gets it.
# Prints one line: up to date, merged cleanly, or the files still conflicting (exit 1:
# resolve them keeping both sides' behaviour, `git add` them, `git commit --no-edit`).
set -uo pipefail
git fetch -q origin main || { echo "merge-main: git fetch failed"; exit 2; }
attrs="$(git rev-parse --git-common-dir)/info/attributes"
mkdir -p "$(dirname "$attrs")"
git show origin/main:.gitattributes 2>/dev/null | grep -v '^#' | grep 'merge=union' | while read -r line; do
  grep -qxF "$line" "$attrs" 2>/dev/null || echo "$line" >>"$attrs"
done
main=$(git rev-parse --short origin/main)
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "merge-main: uncommitted changes in tracked files; commit or stash them first"
  exit 2
fi
if git merge-base --is-ancestor origin/main HEAD; then echo "merge-main: already up to date with origin/main ($main)"; exit 0; fi
if out=$(git merge --no-edit -q origin/main 2>&1); then
  echo "merge-main: merged origin/main ($main) cleanly"
  exit 0
fi
conflicts=$(git diff --name-only --diff-filter=U)
if [ -z "$conflicts" ]; then
  echo "merge-main: git merge failed without conflicts:"
  printf '%s\n' "$out" | tail -n 5
  exit 2
fi
echo "merge-main: merged origin/main ($main); conflicts left in:"
printf '%s\n' "$conflicts" | sed 's/^/  /'
exit 1
