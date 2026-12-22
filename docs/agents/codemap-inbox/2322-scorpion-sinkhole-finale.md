- `src/entities/bosses/`: the Giant Scorpion's stinger is only ever fought in the sinkhole (#2322): once the claws and tail break it burrows,
  its furrow running to the funnel (`GiantScorpion.tsx` `burrowFrom`, stinger shut), and the final lift opens it (`SINKHOLE.diveFromT` / `narrowDiveFromT`).
  The bare stub on the sand (`stubStand`, `STUB_SLOT`) is gone. The funnel sits at (-620, 380), further ahead of the rider's turn, sooner.
  Its fall is pure `scorpionSinkhole.ts` `FALL`, `fallLift`, `fallPitch`: thrown up whole out of the throat, then dragged under, the hole
  open past the run's end. Pinned by `scorpionSinkhole.test.ts`. Level 2's boss arrives at 34 s (was 32).
