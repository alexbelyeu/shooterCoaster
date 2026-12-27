## 2026-12-27 — A boss and his encore's prizes burst into one thing, his world's (builder, #2859)

**Context:** Every encore ended in the same gold paper and most bosses fell in the same confetti, all flat unlit boxes.
**Decision:** Each world names what it is full of once, as `burst` in its `encore.ts`; the prizes and the boss's fall (`fallOf`) are made from it. The paper stays the fair's. Pieces get their shape and shade in the glow mesh's vertex shader from an instanced attribute, not from a mesh per shape, so there is no extra draw call.
**Consequences:** Four times the triangles in the glow mesh (48 a piece, about 2,300 idle and 23,000 with all ten slots live). `mote`, `drop` and `confetti` pieces are rounded or shaded in every other effect too. A new world gives its encore a `burst`; its glow layers stay at 40 pieces or fewer (`encore.test.ts`).
