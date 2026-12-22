- `src/entities/bosses/`: the Giant Scorpion's sinkhole has two places, `scorpionSinkhole.ts` `HOLES` (x, z, and `fromT`, the track fraction its dive
  may start from, [wide, upright phone]) (#2335). `SINKHOLE` holds the one funnel's shape only. `GiantScorpion.tsx` moves that funnel (`seatFunnel`) and
  `SINKHOLE_HOLE` from the first to the second once the ride reaches `HOLES[1].fromT` with the stinger alive (`sim.hole`), hp kept; `offSinkhole` keeps clutter
  off both. The first is at (-730, 262), the funnel 250 wide (was 190), the stinger 9 hits. The fall rears it up in the throat (`FALL.back`, `FALL.slide`,
  `fallPitch`), slid towards the middle of the rider's look. Pinned by `scorpionSinkhole.test.ts`.
