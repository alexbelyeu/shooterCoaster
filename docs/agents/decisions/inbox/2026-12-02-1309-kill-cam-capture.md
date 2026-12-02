## 2026-12-02 — The kill-cam keeps the drawn frames, sampled only where game time moved (Builder, #1309)

**Context:** The kill-cam replays the boss's defeat on the results. The ghost recording (#844) holds only the aim, so
the replay can't be re-simulated; reading frames back costs a copy per kept frame (~0.2 s each under the CI runners'
software GL, a GPU-side blit on a player's machine).
**Decision:** Copy the drawn frame (`drawImage` of the drawing buffer in an `addAfterEffect`, `RidePhoto`'s read path)
into a ring of small 2D canvases made on `boss:spawn`, on a clock of real playing seconds (what the player saw,
slow-mo included), and keep a frame only when game time moved since the last one: a frozen or held frame (a debug
freeze, the smoke's settled steps) shows nothing new. The canvases live in the game store for the run and are zeroed
by every `startRun` and the level's unmount.
**Consequences:** A level costs nothing until its boss comes. The smoke's settled-step runs (pacing, boss) keep one
frame a step instead of one a frame, so the capture doesn't stretch them. Keeping every frame regardless of game time,
or reading back with `preserveDrawingBuffer`, would undo both.
