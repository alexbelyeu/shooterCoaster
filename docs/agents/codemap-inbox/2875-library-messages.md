`e2e/`, `scripts/`

- `scripts/errorTags.mjs`: `shortFiberErrors` also cuts the messages of react-use-measure and react-dom's stray form submit (`FIBER_FILE`) to their first sentence (`errorTags.test.ts`, #2875).
- `e2e/steps/ride.mjs` `repairCheck`: the wait for the mended bot is judged on game time (`REPAIR_REBUILD_WITHIN`), not on the runner's 30 s (#2875).
