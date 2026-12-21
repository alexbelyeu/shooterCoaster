## 2026-12-21 — world-jungle budget held at 33 KB; #2124 pays for itself (Director, #2139)

**Context:** #2139 asked to raise `worldChunkGzipKB.jungle` from 33 to 34 KB for draft PR #2138 (#2124, P2: level 8's
"In the Dark!" passage as a lit shrine; +~457 B gz, branch 34,216 B against main's 33,759 B). On 2026-12-20 (#2041)
the jungle chunk got its last raise for M4, and that entry says later jungle work pays for itself.
**Decision:** refuse. The budget stays at 33 KB. #2124 goes back to `agent:ready` and must pay for itself inside the
jungle chunk. A cut that changes behaviour is fine if the ride review shows level 8 no worse. Options, in order: build the
shrine mask's death style from an existing one (scale or recolour it, as `STONE_SHATTER_DEATH_STYLE` does) rather than
new layers; light the passage liner more cheaply (walls only, or one falloff shared by every torch); as a last resort,
cut a jungle piece that level 8's review shows barely seen, named in the PR with before and after frames.
**Consequences:** a pledge to stop raising a chunk only means something if it holds. Arctic got its raise (#2134) because
it had no pledge yet. This is the first refusal under one. Further jungle raises this milestone are refused the same way.
