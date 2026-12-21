## 2026-12-21 — A boss fight keeps the chain; its hits are not links (Builder, #2170)

**Context:** The default player lost a 2×+ chain mid-fight on every level: weak-point hits were not kills, so the window ran out between parts.
**Decision:** A hit on an open weak point restarts a live chain's window but adds no link (`keepChain`), and the chain's clock holds whenever the standing boss has no weak point open (`COMBO_HOLD.boss`, as #2128 did for its arrival). Counting each hit as a link would make a boss's hp a combo farm and move each level's score by its boss's hp. A hazard's `breakCombo` (a Yeti snowball let by, the Titan's surge) still breaks it.
**Consequences:** Review scores rose 3–27% (the band check holds); the ride review exits 1 when the default player's chain lapses with the boss active.
