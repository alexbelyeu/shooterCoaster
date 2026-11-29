#!/usr/bin/env bash
# Prints a path to a headless-capable Chromium for e2e/smoke.mjs.
#
# GitHub Actions: Playwright's own browser is installed by the workflow, so this
# script isn't needed there.
# Claude cloud sessions: the Playwright CDN is blocked by the network allowlist,
# but the npm registry is not, so we pull @sparticuz/chromium (a Chromium build
# shipped inside an npm package) into a cache dir outside the repo.
#
# Usage:  export SC_CHROME="$(scripts/ensure-browser.sh)"
#         export SC_CHROME="$(scripts/ensure-browser.sh --match-ci)"   # pacing / review figures as CI measures them
#
# --match-ci (#1107): the pacing run is the same on every runner of one browser build, but its figures move with the
# Chromium version (a float a V8 release rounds differently flips a kill, and the run goes on from there). The image's
# pre-installed Chrome (158 in Nov 2026) read level 2 at 8% where CI's Playwright Chromium (145) reads 14%. This prints
# @sparticuz/chromium 147 instead, which gave CI's lines exactly on #1123 (level2 and level4: share, kills, score, boss
# time); it runs ~2x slower than the image's browser, so use it for pacing and review figures, not every smoke.
set -euo pipefail

if [ "${1:-}" = "--match-ci" ]; then
  CACHE="${SC_BROWSER_CACHE:-${HOME}/.cache/sc-chromium}-ci"
  mkdir -p "$CACHE"
  if [ ! -d "$CACHE/node_modules/@sparticuz/chromium" ]; then
    (cd "$CACHE" && { [ -f package.json ] || npm init -y >/dev/null; } && npm i @sparticuz/chromium@147.0.2 --no-audit --no-fund >/dev/null 2>&1)
  fi
  (cd "$CACHE" && node -e "import('@sparticuz/chromium').then(async m => console.log(await m.default.executablePath()))")
  exit 0
fi

# 0. Pre-installed Chromium (Claude cloud images ship one at PLAYWRIGHT_BROWSERS_PATH,
#    default /opt/pw-browsers, with a stable `chromium` symlink).
PW_DIR="${PLAYWRIGHT_BROWSERS_PATH:-/opt/pw-browsers}"
if [ -x "$PW_DIR/chromium" ]; then
  echo "$PW_DIR/chromium"
  exit 0
fi
if ls "$PW_DIR"/chromium-*/chrome-linux*/chrome >/dev/null 2>&1; then
  ls "$PW_DIR"/chromium-*/chrome-linux*/chrome | head -1
  exit 0
fi

# 1. Playwright-managed browser already present?
if ls "${HOME}/.cache/ms-playwright"/chromium*/chrome-linux*/chrome >/dev/null 2>&1; then
  ls "${HOME}/.cache/ms-playwright"/chromium*/chrome-linux*/chrome | head -1
  exit 0
fi

# 2. Try the normal Playwright install (works on unrestricted networks).
if npx --yes playwright install chromium >/dev/null 2>&1 \
  && ls "${HOME}/.cache/ms-playwright"/chromium*/chrome-linux*/chrome >/dev/null 2>&1; then
  ls "${HOME}/.cache/ms-playwright"/chromium*/chrome-linux*/chrome | head -1
  exit 0
fi

# 3. Fallback: Chromium from the npm registry.
CACHE="${SC_BROWSER_CACHE:-${HOME}/.cache/sc-chromium}"
mkdir -p "$CACHE"
if [ ! -d "$CACHE/node_modules/@sparticuz/chromium" ]; then
  (cd "$CACHE" && [ -f package.json ] || npm init -y >/dev/null; cd "$CACHE" && npm i @sparticuz/chromium --no-audit --no-fund >/dev/null 2>&1)
fi
(cd "$CACHE" && node -e "import('@sparticuz/chromium').then(async m => console.log(await m.default.executablePath()))")
