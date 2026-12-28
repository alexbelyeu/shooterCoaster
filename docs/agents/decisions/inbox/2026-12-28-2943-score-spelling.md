## 2026-12-28 — Shipped scores spell notes and voices short (Builder, #2943)

**Context:** After #2959 a world's score text was still 1.3 to 2.1 KB gz of its chunk, much of it octave digits, sharps and voice names.
**Decision:** The build writes a black key as one letter (`C#5` → `H5`), drops the octave of a note that is the nearest one to the note before it in its bar,
and names voices `a`, `b`, … Under the score's first line `short`, the parser reads that. A score's source can't use it: `H4` there is still an error.
Voices a night rule names (`nightVoices`) keep their names. The score ships as a template literal, where a line break is one byte, not two.
**Consequences:** Roughly 100 to 160 B gz back in each of the arctic, the jungle, the sky and the park. Code that looks a voice up by name must add that name to `nightVoices`.
Carrying the octave over the bar line was tried too: it won bytes in the sky and the park and none in arctic or jungle.

## 2026-12-28 — The jungle, the park and the sky read constant objects field by field too (Builder, #2943)

**Context:** #2851 left aliases such as `const T = GUARDIAN_THROAT` and `const { lead } = BLIMP_FLOOR` in the jungle and the park.
**Decision:** They are gone: `GUARDIAN_THROAT.mouthZ`, or `const lead = BLIMP_FLOOR.lead`.
**Consequences:** About 250 B gz back in the jungle and in the park, 120 in the sky. The sky's `ISLAND_COLORS` is a constant a colour (`ISLAND_TURF`, …): terser kept the object whole though every use read a field.
`BLIMP_LAYOUT` is still destructured: it is in a shared chunk, so its fields can't become numbers.
