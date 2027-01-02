# Level 7 tuning kit (#3386): not for main, scratch only

Picks the `RESERVES` of `level7.ts` by simulating the four rides at four hits a second, instead of a 3 minute ride per guess.

Set up, from the worktree of `agent/3386-level7-targets`: copy this folder to your scratchpad, then
`sed -i "s#@TUNE@#<scratchpad folder>#g; s#@REPO@#<worktree>#g" *.mjs *.sh`, `git apply scratch.patch`,
`cp rideReviewLib.mjs <worktree>/scripts/`, `npx vite build`, and
`npx esbuild src/levels/configs/level7.ts --bundle --format=esm --alias:@=./src --outfile=<scratchpad folder>/l7lib.mjs`.
Undo the patch and the script before committing. With the patch a page reads its reserves from `--inj <file>.json` (no rebuild per try),
`review.json` has `seen` (each target in sight: id, distance, x, y), and a `--no-fire` ride forces the frenzy's slow-mo and blinds the squads, as a firing ride does.

1. Harvest when each candidate is in sight: `lib.sh` with `--no-fire --every 60 --seconds 39 --tag -c0 --inj c0.json`, the same for `c1`, each desktop and `--phone`;
   and `--tag -lib` with no `--inj` at `--seed 99`, desktop and `--phone`.
2. Ride a start config for the model's error: `--every 60 --hits 4 --tag -b7 --inj b7.json`, desktop and `--phone`, seeds 1337 and 99 (and b6).
3. `node opt5.mjs <rng seed> 0 <seconds> b7,b7,b6 b7 .003 <out>` writes `<out>.json`. Printed: long shots and bunching, then thin share / gaps per ride (desktop 99, desktop 1337, phone 99, phone 1337).
4. `run.sh <out> "--seed 777" "--hits 4" "--phone" "--phone --hits 4"` rides it for real.

Ids count a wave's repair drone too (`repairCrew`), so `waveOf` adds it. The bunching term is `bun` in `sim.mjs` (a 56 px circle, over 3): the real gate reads higher, so count over 2 or widen it.
