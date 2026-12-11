# Level 8: the Guardian's Swallowed phase retimes its fight (#1419)

- **Chest and eyes at 3 hp each (was 4), the heart (the old brow) at 10.** The fight now has a dive (1.5 s, no target) and a
  ride into the throat before its last phase; with 4 hp a glyph the eyes broke too late for the head to be down before the
  car reached it, and the boss ran past the run's end. `maxScore` is unchanged (the heart scores 0, as the brow did).
- **`SPEED.run` 45 → 38** on the finale, so the straight the head lies across lasts long enough for the dive, the throat
  and the heart (lips about 55.6 s, the brake corner about 58 s), and the run ends within 3 s of the kill.
- **The heart is open as soon as the head is down** (no closed approach): the dive is the phase's one blind stretch,
  which keeps `bossFramedShare` over 0.6. A player can break it from outside the mouth; the throat is still ridden.
- **Eyes broken with the car under 300 of the heart** (too late to dive and be down before the lips): it fights standing
  with its heart on its brow, today's fight. A car that reaches the heart unbroken sees it sink away and rear up at its site.
- The throat uses its own copy of the stone material with the rim all but out (same shader program, no new warm-up), so
  its walls stay dark round the heart.
- **The throat's dark section is gated** (`DarkSectionSpec.gated`, `DARK_GATE`): fixed on the track, it would dim the sky
  for 3–4 s at the straight's end whenever the head is not there (eyes unbroken or broken late, a miss, the heart shot from
  down the straight). The Guardian eases the gate to 1 while its head lies across the rails and drops it when the head
  shatters; it resets to 0 when the boss or the level unmounts.
- **The heart is hit as drawn** (`heartRadius`): 30 in the throat, 75 (the old brow glyph's) on its brow, set each frame
  through `BossFrame.resize`, which re-registers the weak point's target when its radius changes.
