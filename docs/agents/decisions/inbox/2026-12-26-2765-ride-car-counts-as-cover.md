## 2026-12-26 — The ride car hides what it covers (Builder, #2765)

**Context:** The gun hangs on the camera, so `sight()` skips it. The front of the car you ride in is as near the eye, but a target behind it can't be seen.
**Decision:** The car is a mesh of the world, placed by the seat, and `sight()` counts it as an occluder. A livery that changes a level's kills, score or chain on seed 1337 is made smaller, not marked `seeThrough`.
**Consequences:** Level 4's sled is slimmer and lower than the other two cars. A new livery needs a ride review against `main` on desktop and phone.
