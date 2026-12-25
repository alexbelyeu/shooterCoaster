## 2026-12-25 — Every world has a rare visitor, so no level says so (#2630, builder)

**Context:** Shared JS was at its budget (7 B over on `main`) and the desert's and sky's chunks nearly so. With the last five worlds, all ten have a `World.rareSight`.
**Decision:** `LevelConfig.rareSight` and `environment.hasTrees` (only ever set with a `treeCount`) are gone, the server's limits allow the visitor's bonus on every level, and the desert's unused `trees`, its layout's one-use options and the sky's copy of the lawn's noise pay for the new meshes. No budget moves.
**Consequences:** a new world needs a `rareSight.ts`; `nightSight.test.ts` fails without one.
