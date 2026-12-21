# #2104 level 7: fill rings and the towers' wall

- `src/levels/LevelRegistry.ts` level 7: `FILL_RING` (three drones, spread 6) sits in the paced roster at 2, 5, 11, 19 (high, 180 ahead, where the drop's turn hides the rings) and 24 s, so the frame doesn't empty between waves; the V comes at 1 s. Pinned by `LevelRegistry.test.ts` (maxScore 4060, 2–4 enemies a second).
- `src/levels/environments/biomes/city/rides.ts`: level 7's golden target at 25.5 s, 20 left and 35 up, shootable ~3 s down the street.
- `src/levels/environments/biomes/city/cityShaders.ts` tower facade: a dim frame round the panes and lit corners (≥ 1.5 px), dimmer in Grid Down, so near windows and the neon blades read as on a wall, not floating panels.
