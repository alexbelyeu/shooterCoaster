## 2026-12-19 — Boss defeat cue 2.5 dB lower in every world (Sound designer, #1978)

**Context:** Level 1's boss mix held its short-term max at −12.9 LUFS (target −15…−13) in the 3 s after the defeat, where the
defeat cue, the score's sting and the kills all land. Each world's defeat is baked peak-normalised (`bake.ts`), so trimming a
part inside the cue (its crash, its brass) changed nothing: only the catalog level moves it.
**Decision:** `ARCADE_SOUNDS.bossDefeat` goes from −10 to −12.5 dB (`src/audio/sfxDesign.ts`), for every world. The score's
sting carries the moment a bar later; the cue is the impact under it.
**Consequences:** level 1's boss mix measures −13.2 LUFS short-term max. Other worlds' boss mixes only get quieter at the
defeat; raise it back per world only with a render that shows the sting still clear of −13.
