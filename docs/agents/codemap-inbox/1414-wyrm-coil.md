# #1414 the Mine Wyrm's Coil

- `src/entities/bosses/`: the Wyrm's last phase wraps the track's `coil` span: pure `wyrmCoil.ts` (`buildCoil`: the spiral's frames along the span, widened round the helix's lower turn where the track runs under itself) and per-frame `wyrmCoil.hot.ts` (pose, pulses, segments, the heart held ahead of the car), pinned by `wyrmCoil.test.ts` (clearance from the car's path, near miss, heart framing, slack).
- `src/track/`: `TrackParams.coil` → `setPieces.ts` `withCoil` → `ArcTable.coil` (sample indices), like `dragUnder`; level 10's `mineTrack.ts` sets it from the `coil` to `brake` moments.
