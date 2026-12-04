## 2026-12-02 — The Rogue Wave's sharks ride the wave's shared shape, not a placement (Builder, #1375)

**Context:** Level 3's Rogue Wave must show sharks inside its face, riding it at the car. A formation line lands ~700
units ahead along the track, past where the wave is, so no ordinary placement puts sharks in its face.
**Decision:** A wave marked `surf` makes its sharks surf: `EnemySpawner` places them along the crest and `Shark` moves
them each frame from `rogueWaveNow` (`rogueWave.hot.ts`), the shape the wave's own mesh draws, so they never drift out
of the water. Surfers still alive when the crest has passed under the car get away (`onEscape`), as a diver does. The
wave stands only under the car to its measured clearance; the rails down the camelback's far side go through its back
as it rolls in (out of sight behind its crest), since a 60-unit swell can't clear rails 17 units up.
**Consequences:** A `surf` wave needs the level's `environment.rogueWave` (the spawner throws without it). Changing the
camelbacks or `crestSeconds` moves the wave: `rogueWave.test.ts` holds its clearance and timing. A surf wave takes the
same seeded draws as the line formation it replaced (three a shark): with fewer, every later wave's jitter moved and
level 3's bloom put four in one aim circle at 25–32 s, failing `pacing (level3)`.
