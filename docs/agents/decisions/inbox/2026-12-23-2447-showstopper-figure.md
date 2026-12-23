## 2026-12-23 — A Showstopper's figure rides with the player (Builder, #2447)

**Context:** The figure hung in the world at the nearest target hit, 90-260 units off. The canopy or the kills' own bursts covered it, the ride passed it, and a few kills in a row took its pool slots, so on levels 2, 3 and 8 it was gone within a frame or two.

**Decision:** The figure hangs 15 units in front of the rider and moves with them for its 1.4 s, moved in from the screen's edge so all of it shows. It is drawn at half as wide again as the blast's circle, so it reads round a wave card. Its pool slots are the last to be reused. Level 6's hand is solid chalk instead of dust puffs, and level 2's dust devil is paler than the tomb's walls.

**Consequences:** The figure no longer marks the blast's exact edge or depth. What it hits is unchanged (`BLAST_RADIUS`, `blastTargets`).
