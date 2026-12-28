## 2026-12-28 — The HUD says a thing once (builder, #2985)

**Context:** Calls, cards and popups were added one issue at a time. The table of all of them (`docs/art/HUD.md`) shows ×5 on every kill's points while the combo meter reads ×5 (about 90% of a default run), two lines saying "don't shoot climbers" at one hit, and a milestone called on top of the Frenzy card.

**Decision:** A popup shows the points it paid, multiplier included, and never the multiplier: that is the meter's. A bystander hit's popup is the only reminder of the rule after the first start. The Frenzy card outranks a milestone's call on every ride, not only the first.

**Consequences:** Scores, stars and leaderboard limits are unchanged. A saved climber's popup used to show its base points beside the multiplier; it now shows what was added to the score. New HUD elements get a row in the table.
