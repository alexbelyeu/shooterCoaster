## 2026-12-10 — The Kite Fortress keeps the Storm Roc's id and names (Builder, #1755)

**Context:** Steering #1735 replaced level 9's bird boss with the Kite Fortress, a box-kite mothership, keeping the
Roc's timeline, its rock carries (#1402, #1498) and `endsRun`. The `stormRoc` id is in `BossType`, the turntable, the
smoke's boss checks, Boss Rush and stored runs.
**Decision:** Only the model, its animation, its effects' colours and the display name changed. The id `stormRoc`, the
files (`StormRoc.tsx`, `stormRocAssets.ts`, `stormRocMotion.hot.ts`), the `ROC_` constants and the weak-point ids
(`wing-gem-*` are the storm lanterns, `chest-gem` the storm core, so `level9-boss-chest.png` keeps its name) stay.
The wing sails pitch about their middle spar, where the lanterns hang, and fold only on defeat, because weak points sit
in the root frame: a sail that swung would leave its lantern floating.
**Consequences:** "Roc" in code names this boss. A rename is a pure refactor for later, if it is ever worth the churn.
