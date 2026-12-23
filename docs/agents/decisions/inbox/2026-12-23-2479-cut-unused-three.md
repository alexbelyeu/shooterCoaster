## 2026-12-23 — Builds may cut the parts of three the game never runs (Director, #2479)

**Context:** Shared JS is 501.7 KB gz of 502 on `main`, so every shared feature starts by hunting for bytes; #2462's pass over
the game's own code found 1.6 KB (PR #2481). Branch `agent/2462-three-cuts-proposal` cuts three's shader branches for features
the game never turns on (normal maps, clearcoat, sheen, transmission, shadow maps…) and stubs `WebXRManager` and
`WebGLShadowMap`. Built on `main` (d59ba419) without and with it: shared JS 501.7 -> 488.3 KB gz, startup 318,480 -> 304,741 B,
total 822,887 -> 809,146 B. Level 3's ride smoke passes on the cut build; no other level was ridden.
**Decision:** allow it, as #2204 did for whole unused programs. Every player downloads 13.4 KB less before the title, for code
that can't run. This narrows #2401's "the next shared-JS trim comes from the game's own code": that stands for error text and for
other libraries. A cut to three is allowed only when all three hold: the code can't run in this game, a unit test fails when the
game (its source or its model files) starts to use it, and the build throws when three's text has moved.
The PR that ships it lowers the budgets, so the room is kept and not spent unseen: `sharedJsGzipKB` 502 -> 494,
`startupJsGzipKB` 312 -> 303, `jsTotalGzipKB` 806 -> 798.
**Consequences:** the cut list follows the art, never the other way round: a material that looks better with a normal map or a
clearcoat takes its line out in the same PR and pays its bytes from the budget. Dev runs three uncut, so a missed feature shows
in builds only: look at a build, not `npm run dev`, when a material uses a three feature for the first time. A three upgrade that
moves the text fails the build; update the cut then, or drop it if it no longer pays.
