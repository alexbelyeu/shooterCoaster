## 2026-12-23 — The Showstopper's sound folds its kills in, and our chunks' functions become arrows (Sound designer, #2367)

**Context:** A blast kills everything it touches in one instant. Ten kills at 5x are 40 voices of the same buffers in phase, over the 24-voice budget and louder than the blast itself. Every world chunk but four had under 100 B of room for its band's answer, and no budget may move.
**Decision:** Kills and boss hits within 0.35 s of a blast (a kill sounds only after its 80 ms pop, longer in slow-mo) are part of it: four crackle after it at −12 dB without their combo tiers, the rest are silent. The bytes come from terser's `unsafe_arrows` in the link-names pass, on our own chunks only (about 40 to 100 B gz each).
**Consequences:** Never turn `unsafe_arrows` on for `three` or `r3f`, or in the main `terserOptions`: three calls inlined functions with `new` (WebGLState's colour and depth buffers), which throws on an arrow. The build fails if one of ours does.
