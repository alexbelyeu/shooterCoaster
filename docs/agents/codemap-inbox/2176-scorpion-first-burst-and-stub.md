`src/entities/bosses/` — the Giant Scorpion's first burst and its bare stub (#2176): pure `scorpionMotion.hot.ts`
`firstRiseHeld` keeps the first burst buried and every part shut (`retract`) while the rider's look is pitched down the
last drop steeper than `FIRST_RISE.slope`, at most `FIRST_RISE.maxS` (0.6 s), and `GiantScorpion.tsx` holds its strike
clock for that long, so the fight keeps its order (level 2's first claw window went from 48% to 75% central in
`boss aim`). `stubStand` raises the bare stub's body so its stinger stands `STUB_STAND.clear` over the sand behind it (at
most `rearMax`), and `weakPointSeen` tests the top of each weak point's hit sphere: on level 2's final turn the stub
backed onto a dune flank, its stinger sank into the sand at 44 s and it burrowed again in the middle of the view.
Pinned by `scorpionMotion.test.ts` "firstRiseHeld and stubStand".
`src/effects/` — the fireworks' bus events are in `fireworkEvents.ts`, apart from `fireworks.ts`, so `LevelAudio` importing them no
longer puts the show in the shared JS: it ships in world-themePark (#2176).
