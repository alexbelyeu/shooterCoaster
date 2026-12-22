## 2026-12-22 — The nightly's phone pacing is a report outside the verdict (Builder, #2288)

**Context:** every gate rides at a landscape size, so level 1 reached 35% with nothing to shoot on an upright phone and no check went red.
**Decision:** three extra nightly parts (`phone`, `phone-mid`, `phone-late`) play every level's pacing at 390x844 with no ceilings, and `prod-smoke.yml` leaves them out of `nightlyParts.cjs`'s verdict.
**Consequences:** a phone regression shows only in the parts' logs and `pacing.json` until the Director sets ceilings; the parts then need gates in `pacingCheck` and their names in the verdict call.
