## 2026-12-04 — Slip the Moorings: lines in the ship's mesh, raiders bail with the cargo (Builder, #1399)

**Context:** level 9 measured exactly its `scene.objects` ceiling (22) before the set piece, so the airship's lines and
shackles as two instanced meshes failed the perf gate (24). Bailing the four raiders out on release (22 s, the busy run
into the corkscrew) lifted the ride review's bunching p90 from 2 to 3, over `challenge`.
**Decision:** `sky/Moorings.tsx` merges the lines and shackles into the airship's own geometry and rewrites their
vertices in the ship's frame each frame (one draw, the shackles lose their metal sheen for a bright brass vertex colour);
the raiders bail out with the first crate (`airshipRelease.ts` `bailOutAt`, 33 s), into the helix's thin stretch.
**Consequences:** splitting the lines back into their own meshes needs a `scene` budget raise from the Director first;
moving the bail-out earlier brings the bunching back.
