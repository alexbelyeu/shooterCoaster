- `src/entities/bosses/`: in a view taller than it is wide (`cameraFov.hot.ts` `isNarrow`, #2286) the Giant Scorpion
  leaves `PERCH`'s slots beside the ride: pure `scorpionMotion.hot.ts` `standNarrow` stands it on the rider's look so that its open weak points, not its
  body (`GiantScorpion.tsx` `openSeen`), are in the middle, stepping to the nearest clear, seen spot when its own is blocked. It
  dives into the sinkhole only once the turn brings that into the narrow view (`HOLES[0].fromT`, its second value). A wide view keeps the old path.
  Pinned by `scorpionMotion.test.ts` "standNarrow"; measured by `npm run review -- --level level2 --size 390x844` (`boss aim`).
- `src/entities/bosses/`: `groundBurst.ts` is the burst of sand or snow, with its camera shake, that the Giant Scorpion and the Yeti share.
- `src/entities/bosses/`: the Giant Scorpion's `weakPointSeen` is now `openSeen` (it also finds the middle of the open parts), and its sight check is `bossAim.hot.ts` `pointInFrame`.
