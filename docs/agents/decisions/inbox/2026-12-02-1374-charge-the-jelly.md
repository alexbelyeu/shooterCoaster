## 2026-12-02 — Charge the Jelly: three hits a jelly, a lone hit scores nothing, maxScore at every pop (builder, #1374)

**Context:** Level 3's special mechanic: every hit swells a jellyfish and doubles its worth, the third pops it at four
times its base, and a charged jelly left alone dives.
**Decision:** A jelly's charge (`jellyCharge.ts`) runs 0 → 1 → 2 on hits and the third hit pops it at 4× (72). A hit
before the pop is absorbed in `EnemyBase` (`absorbHit`), so it still counts as a hit (accuracy, the hitmarker and
`enemy:hit`) and the kill counts once in the combo. A charged jelly dives a second after its last hit on its own clock,
in place of the sea dive's "seen" clock, so one being shot never sinks under the rider's fire; one shot and away scores
nothing, which is the price of leaving it. The glow is a material per charge × colour made at load (one shader program,
all warmed), not a per-jelly material or a uniform written per draw. `maxScore` holds every jelly popped at full charge
(level 3 3530 → 6972, its bloom thinned to lines of four jellies and shark lines of three), so most of it is now the jellies.
**Consequences:** Level 3's jellies take three times the shots; `killNearest` hits a victim until it is gone, so the
smoke's "kill" steps still kill. Another level can turn the mechanic on with `jellyCharge: true` if it has jellyfish.
