- `src/entities/bosses/`: in a view narrower than it is tall (`scorpionMotion.hot.ts` `NARROW.aspect`, #2286) the Giant Scorpion
  leaves `PERCH`'s slots beside the ride: pure `standNarrow` stands it on the rider's look so that its open weak points, not its
  body (`GiantScorpion.tsx` `openMiddle`), are in the middle, stepping to the nearest clear, seen spot when its own is blocked. It
  dives into the sinkhole only once the turn brings that into the narrow view (`sinkholeAhead`). A wide view keeps the old path.
  Pinned by `scorpionMotion.test.ts` "standNarrow"; measured by `npm run review -- --level level2 --size 390x844` (`boss aim`).
