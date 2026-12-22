## 2026-12-22 — A hit that works a set piece keeps the chain; it is not a link (Builder, #2255)

**Context:** Cutting level 8's rope bridge took about a second of fire and cost the default player a 70 chain.
**Decision:** A `kind: 'prop'` target's `onHit` returns whether the hit worked the set piece, and `processHit` restarts a live chain's window on true, as a boss's open weak point does (#2170), with no link added. The return value is required by the type because "still registered" isn't enough: a prop can be registered while shut, and the mammoth's ice takes several hits.
**Consequences:** Level 8's review holds its chain through the bridge (13160 to 13385) and level 5's score rises (10338 to 11800); levels 2 and 6 don't move. The two `kind: 'bonus'` targets that score nothing (Ring the Bell's pad, the sluice glyph) still neither link nor keep the chain.
