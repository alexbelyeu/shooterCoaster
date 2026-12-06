## 2026-12-04 — An assisted shot reads the wind only when the tap itself led (Builder, #1473)

**Context:** In a gust, aim assist (`AimSystem` `findAssistTargetNDC`) snaps a touch tap onto the target's lead, so a tap
straight on a far kite bowed onto it and paid "Read the Wind!" (+10) though the player led nothing (QA on #1469). The
online leaderboard ranks touch and mouse runs together.

**Decision:** The assist still fires at the lead (assist helps a touch player hit in a gust as much as on a still level),
but the shot's kill pays "Read the Wind!" only when the raw tap was already upwind of the target's edge on screen
(`crosswind.ts` `tapLedTheWind`, the screen-space twin of `readsTheWind`'s "the straight line misses"). Unassisted shots
(mouse, assist off, a tap that snapped to nothing) keep `readsTheWind` alone. The level 9 brief says so.

**Consequences:** A touch player earns reads by leading as a mouse player does; the assist only refines the lead. The
pacing player and the `challenge` gate are unchanged (they model an unassisted lead). A new assisted shot type that should
read the wind has to set `AssistedShot.windReadable`.
