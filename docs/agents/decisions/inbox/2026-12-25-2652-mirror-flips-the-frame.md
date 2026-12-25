## 2026-12-25 — The Mirror Ride flips the drawn frame, never the world (Builder, #2652)

**Context:** The Mirror Ride shows a whole ride left for right on all ten levels. A mirrored projection matrix would turn every triangle's winding round; CSS on the canvas would leave the on-ride photo and the kill-cam the wrong way round, since both copy the canvas.
**Decision:** `PostEffects` adds a one-line `mainUv` effect ahead of the others, so the canvas itself holds the flipped frame. The world, its cameras and every NDC in it stay as on the plain ride. Whatever crosses between the world and the screen multiplies x by `mirrorX()` (`src/combat/mirror.ts`): the aim, popups, the windsock, the radar, side splats, sound pans, the photo-mode drag. The gun is mirrored in the scene, so it comes out unmirrored.
**Consequences:** New code that places DOM over a projected point, or turns a pointer into an aim, must use `mirrorX()`. `lastShot` is in the scene's NDC, not the screen's.
