## 2026-12-27 — A boss and his encore's prizes burst into one thing, his world's (builder, #2859)

**Context:** Every encore ended in the same gold paper and most bosses fell in the same confetti, all flat unlit boxes.
**Decision:** Each world names what it is full of once, as `burst` in its `encore.ts`; the prizes and the boss's fall (`fallOf`) are made from it. The paper stays the fair's. Pieces get their shape and shade in the glow mesh's vertex shader from an instanced attribute, not from a mesh per shape, so there is no extra draw call.
**Consequences:** A glow piece is 24 triangles, not 12, and the mesh is drawn only as far as its last slot is filled, so an ordinary kill costs about what it did (at most 11,520 with all ten slots full). `mote`, `drop` and `confetti` pieces are rounded or shaded in every other effect too. A new world gives its encore a `burst`; its glow layers stay at 40 pieces or fewer (`encore.test.ts`).
