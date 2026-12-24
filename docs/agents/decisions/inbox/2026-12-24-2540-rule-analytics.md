## 2026-12-24 — A start under a called house rule is `level_start` `from: 'rule'` (builder, #2540)

**Context:** rides under a called house rule (#2516) sent the same `level_start` as plain campaign rides.
**Decision:** they send `from: 'rule'`, whichever screen started them, as a Daily Run sends `daily`.
**Consequences:** the screen that started such a ride isn't recorded. `level_complete` and `level_quit` stay unmarked, as they are for dailies: both are at the two-property cap. Completion rates per level mix in these rides.
