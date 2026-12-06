# 2026-12-04 — #1566: on the broken shelf, enemies stand in the sea's shallows, not on the floe tops

- Snowmen walk 90-180 units a second (brutes 50-85) and a floe is ~35 across, with no floes within ~55 of the track, so a
  height that follows the floe under each point would step them up and down several times a second. Instead `shelfFloor`
  stands everything on the broken shelf 1 unit under the sea's surface (`STAND_Y`): feet in the water between the floes, in a
  floe's snow on one (a floe's top is 1.5 over the water), never hovering over black water.
- The lift and the floes rise together with the sea: each point and each floe eases up over the second after the sea
  reaches it (`seaIn`, the same reach the shader draws), the floes from just over the snow, so nothing pops at the split.
- The Yeti stands through the same `standOn` (`LevelScene`'s `bossGround`, the spawner hands it to the boss).
