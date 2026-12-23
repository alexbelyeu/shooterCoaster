## 2026-12-22 — level8 flicker ceiling 9 -> 13 for the jungle's daylight (Director, #2379)

**Context:** #2355 lights level 8's near-black ground (PR #2368, approved by QA). CI's `pacing (level8)` then reads 11
flicker spikes in its worst region (high-mid 2/8 and lower 6/8) against `flickerSpikesMax` 9; `main` reads 7 there on two
nightlies. Softer sun patches changed nothing and removing them won one spike, so passing would mean a darker day.
The Director rode `main` (bfe6ef1f) and the branch (b004fd4a) in the ride review with one browser (the image's Chromium, not
CI's), seed 1337: 186 spikes over all regions on `main`, 185 on the branch; spikes with a one-sample blink (0.1 s) in
them, 46 and 48; worst region 13 and 9. The daylight moves the spikes between regions and adds no flicker overall.
**Decision:** level8 `flickerSpikesMax` 9 -> 13: CI's 11 + 2, the rule #2218 set for a deterministic run. Darkening the
scene is refused: a readable jungle is VISION.md's look and the point of #2355.
**Consequences:** the worst region depends on the browser build (7 or 13 on the same `main` code), so compare a branch with
`main` in one browser before asking for a flicker raise. About 47 one-sample blinks a ride are there with or without the
daylight; this raise doesn't explain them. No bundle budget changes: `world-jungle` stays at 32.5 KB.
