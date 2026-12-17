## 2026-12-17 — Level 6's stare rats drawn 3x, not moved nearer (Builder, #1904)

**Context:** QA of #1900: the six rats her stare turns to stone were ~10 px flecks at 1x, ~850 units out on the pit floor
(the nearest floor her stare's view shows), and read as rubble.
**Decision:** A new `EnemyWave.scale` draws a formation wave larger; the stare rats are drawn at 3x (hit spheres too), spaced
1.5x wider so they don't overlap, and moved 50–100 units further ahead so the larger bodies clear the bottom of the screen.
Moving them nearer was ruled out: nearer floor is out of her stare's view, and #1900 found rats nearer run under the car
before the stone reaches them. Wall ledges would have needed a new placement for one wave.
**Consequences:** The stare rats are giant rats, readable as stone statues at 1x; their larger hit spheres make the shatter
easier, which the flat bonus (`STONE_GAZE.shatterBonus`) already keeps out of the score band.
