## 2026-12-28 — Sky Harbour's bay is cut from the drawing, not the floor (builder, #2908)

**Context:** The bay by the station takes a third of Harbour Island's south shore. Cutting it from `skyFloor` too made four towers reach down to the cloud sea; the lattice's triangle budget then respaced every tower of the ride and left the jump's islands with none.
**Decision:** `skyFloor` keeps the island whole. The three towers over the bay stand on loose rocks (`BAY_ROCKS`) at that height.
**Consequences:** A change of ride or tower spacing can move a tower off its rock: `skyDressing.test.ts` fails and says where to move it.
