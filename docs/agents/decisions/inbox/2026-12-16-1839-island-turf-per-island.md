## 2026-12-16 — Sky Harbour's turf is one mesh of per-island hills, not relief in the shared island geometry (Builder, #1839)

**Context:** Every island is an instance of one unit `islandGeometry()`, but what stands on each one (`skyDressing.ts`) is
seeded per island, so a height field in the shared geometry can't keep a flat spot under each prop.
**Decision:** The instanced islands draw only the keel and the turf band (`islandGeometry(false)`); their tops are one
merged mesh built per island from the layout and the dressing (`islandTurf.ts` `skyTurf`), in the lawn shader
(`shared/lawn.ts` `createIslandTurfMaterial`, one more draw). The turf only rises over the island's top, never dips, and
falls flat over every prop's footprint, the lighthouse, the mast and the rails' strip, so nothing on it can float or sink.
The Kite Fortress's carried islands and the Storm Roc's rocks keep the flat-topped `islandGeometry()`.
**Consequences:** Anything new standing on an island's turf must be in the dressing (with a `footprint`) or a spot in
`skyTurf`, or a hill can bury its foot. The lawn shader lives in `shared/lawn.ts`, out of the title's startup chunk.
