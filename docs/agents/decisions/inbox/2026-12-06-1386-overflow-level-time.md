# The Overflow rises on level time (#1386)

- **Date:** 2026-12-06
- **Context:** #1386 asked for the lava's level as a function of the seconds since `volcano:uncorked`.
- **Decision:** `volcanic/overflow.ts` drives it on level time (22-40 s) instead. The plug blows by the drop's floor
  (~20.5 s) whoever blows it, before the rise starts (`overflow.test.ts` pins it), so the enemies' footing (the biome's
  `standOn`, read per enemy per frame), the ride review and a run started part way all agree on the lava's height with no
  shared state. The full lake stands at 29, a car's height (`eyeHeight`) under the lowest rails (38.3 at the station).
  No flow from the exit hole: the track rides out through it, so lava there would be on the rails; three flows pour over
  the rim instead, clear of both holes.
- **Not in Boss Rush** (`LevelScene`'s `overflow`), like the other day-ride set pieces.
