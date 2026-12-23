- `src/entities/bosses/`: at every size the Giant Scorpion now stands on the rider's look (#2354): `scorpionMotion.hot.ts` `standOnLook` (was `standNarrow`)
  with a `STAND` view each for a wide frame, an upright phone and the furrow; `PERCH`'s slots beside the ride are only its fallback. Gone with the old wide path:
  `plantStrike` / `holdPlant` / `PLANT_SIDE`, `perchBehind`, `SEEN_PERCH`, `STRIKE_HOLD.reperchS` (`pickSeenPerch` and `leadLook` stay for the Yeti).
- `src/entities/bosses/`: from its last claw and tail segment to the sinkhole it ploughs on ahead of the rider, stinger over the furrow (`scorpionSinkhole.ts`
  `PLOUGH`, `sinkDepth`; `GiantScorpion.tsx` `ploughing`), then makes for the hole as it opens. The stinger is shut until then and shots glance off it (`glances`).
  Claws 7 hits (were 5). Pinned by `scorpionMotion.test.ts` "keeps up with the look…" and `scorpionSinkhole.test.ts` "ploughs…".
