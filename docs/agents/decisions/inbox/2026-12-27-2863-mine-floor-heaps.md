## 2026-12-27 — Level 10's ore heaps are placed by hand, not scattered (Builder, #2863)

**Context:** `floorDressing` scattered heaps of ore over the cave's floor, but on the shipped level it placed none: `segmentDistance` is NaN for a beam that stands straight up, so every site failed its clearance check. Its test passed because it gave the function an empty list. With the check mended it lays about 700 lumps, 8,400 triangles, and the scene has about 2,000 to spare.
**Decision:** Remove it. Four spoil heaps stand at fixed places by the ride (`HEAPS`), and the rubble between slabs is drawn in the floor's shader.
**Consequences:** Nothing a player saw is lost. `world-mine` has almost no room left, so the next addition to level 10 needs a cut or a Director's raise. `segmentDistance` still returns NaN for a zero-length segment.
