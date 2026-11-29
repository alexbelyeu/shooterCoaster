## 2026-11-29 — A depth prepass is not counted in the scene's objects and triangles (Builder, #1153)

**Context:** Level 6's hall solid fills the frame and its shading is the frame's cost. A depth-only copy of it drawn
first (`colorWrite: false`, polygon offset, `renderOrder -1`) lets the shaded pass run only on the nearest surface,
but counted as a mesh it adds the solid's ~27k triangles, putting `scene.level6` at ~210k against its 195k ceiling.
**Decision:** `sceneStats` (`src/testing/e2eHook.tsx`) skips any mesh whose material writes no colour. The `scene`
ceilings guard what a level adds to draw; a prepass re-draws geometry that is already counted, shares its buffers
and costs vertex work only. The draw-call ceiling still counts it (the smoke's `draws` is the renderer's own).
**Consequences:** Any later depth-only mesh is free in `scene` objects / triangles; one that is not a copy of a
counted mesh would hide real geometry from the gate, so a prepass only ever draws a mesh's own geometry.
