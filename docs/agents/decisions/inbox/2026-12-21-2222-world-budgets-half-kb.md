## 2026-12-21 — World chunk budgets 0.5–1 KB lower, in half-KB steps (Builder, #2222)

**Context:** #2222's six slices took every world's chunk at least 1.0 KB gz under its `worldChunkGzipKB` budget.
Left where they were, the ceilings would let the bytes creep back.
**Decision:** each world's budget is main's measure plus 0.5 KB, rounded up to the next half KB (volcanic 30 → 29, the
other nine down 0.5); `jsTotalGzipKB` follows as the sum, 810 → 804.5. Whole KB would have left most worlds where they were.
**Consequences:** a world has 0.5–0.8 KB of room, so new set pieces still trim to pay for themselves. Raising one
stays the Director's call. PR #2248 (desert) measures 26.45 KB with main merged, 56 B under the new 26.5.
