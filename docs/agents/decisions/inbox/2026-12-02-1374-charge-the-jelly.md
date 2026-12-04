## 2026-12-02 — Charge the Jelly: three hits a jelly, a lone hit scores nothing, maxScore at every pop (builder, #1374)

**Context:** Level 3's special mechanic: every hit swells a jellyfish and doubles its worth, the third pops it at four
times its base, and a charged jelly left alone dives.
**Decision:** A jelly's charge (`jellyCharge.ts`) runs 0 → 1 → 2 on hits and the third hit pops it at 4× (72). A hit
before the pop is absorbed in `EnemyBase` (`absorbHit`), so it still counts as a hit (accuracy, the hitmarker and
`enemy:hit`) and the kill counts once in the combo. A charged jelly dives a second after its last hit on its own clock,
in place of the sea dive's "seen" clock, so one being shot never sinks under the rider's fire; one shot and away scores
nothing, which is the price of leaving it. The glow is a material per charge × colour made at load (one shader program,
all warmed), not a per-jelly material or a uniform written per draw. `maxScore` holds every jelly popped at full charge
(level 3 3530 → 5388), so most of it is now the jellies. The waves are thinned so the model player, three shots a jelly,
doesn't leave creatures stacked in one aim circle (`challenge` bunching p90 3): lift lines of five jellies (were seven),
shark lines of three or four spread 6, flying-fish lines of eight (were twelve), the bloom's lines of four jellies spread 8.
The bloom ends on flying fish and a shark line, the last jelly line out at ~26 s: a jelly still charging when the
Kraken arrives draws three of the hits its pads need, and the pacing player then lost the eye at ~52 s unbeaten. Even
then the pads' retractions left the eye too little time before the ride turns away at ~52 s, so the Kraken's head now
surfaces the moment its last pad falls, where it waited 0.6 s (pacing step, `--match-ci`: not beaten before; beaten at
53 s after, a 15.0 s fight). Pads of 3 hp also passed, but at exactly the 12 s `challenge` floor.
**Consequences:** Level 3's jellies take three times the shots; `killNearest` hits a victim until it is gone, so the
smoke's "kill" steps still kill. Another level can turn the mechanic on with `jellyCharge: true` if it has jellyfish.
