## 2026-12-24 — The reduced-motion view holds its heading further from the vertical (builder, #2557)

**Context:** Level 1's loop lets the car out 26 units to one side, so its look never comes nearer the vertical than a 0.09 horizontal share. `comfortLook` held the heading only under 0.05: with reduced camera motion (#1823) the heading followed the sideways lean, swung round and faced backwards for the rest of the run.
**Decision:** `HEADING_HOLD` is 0.12. A loop with a wider sideways lean needs a smaller offset, not a higher hold.
**Consequences:** The other nine rides' peak view rates are unchanged. `comfortView.test.ts` rides every shipped level and fails if the held view ever faces backwards while the car is upright.
