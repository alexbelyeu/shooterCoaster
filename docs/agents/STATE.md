# State of the game

_Rewritten by the Director on 2026-12-07 (eighth Director run, `main` @ 4a6d97d3). The
Director rewrites this weekly; the Maintainer edits it when fixing things._

## Summary

Week 7 (30 Nov – 6 Dec) merged ~110 commits, fewer than week 6's ~185. Alex's #1347 ("x100 more fun within the
existing 10 levels") turned the week into set pieces: at least two in every world, plus an enemy behaviour of its own
per level (#1607). Alex's "Music is shit" (#1430) rescored every world as a different record (#1437–#1444, #1243,
#1442) through a producer's brief (#1433) and a variety gate (#1434). The cost was collisions: 18 open PRs, 13 of them
back with Fix, mostly conflicts between PRs on the same level (21 hand-backs on the night of 6 Dec). Alex's answers:
one open PR per level (decision 2026-12-07), a cap on conflict hand-backs, and leaner CI. Builders have been braked for
weekly usage since 7 Dec 04:03 UTC (#1740); Alex expects the brake to lift on Thursday.

**Alex played all ten levels on 7 Dec** (#1728–#1736). Music is good on levels 1–8 and scores are fine on 1, 2 and 6.
The defects: the Golden Blimp and the gym's rats sink into the ground; level 1's lawn looks like Minecraft; level 4
scores 17k against ~5k elsewhere; level 7 shows "91 of 88 hit"; the Kraken is fought unseen underwater; you can shoot
the Medusa's face in her finale; level 9 feels half built (bare green islands, a bird for a boss); level 10 is boring
(its Blimp placeholder boss, Echo's strobing rings, its score). Each note is now a build issue (#1737, #1738,
#1745–#1758). The production nightly has been red since 3 Dec (#1203).

## What exists

### Levels (`src/levels/LevelRegistry.ts`, `shippedLevels.ts`)

Every level: 60 s, waves on `levels/pacing.ts`, boss at ~40 s whose defeat ends the run, a 10 s intro tour, a ride-kit
v2 spline, three medals, a #1347 set piece or more, an enemy behaviour of its own (#1607), its own score.

| Level | Finale | Week 7's set pieces on `main` | Alex, 7 Dec → issues |
|---|---|---|---|
| 1 Theme Park | Golden Blimp, now towing the car | Runaway Wheel (#1372), the tow | Blimp in the ground, Minecraft lawn → #1737 (waits on #1501), #1738 |
| 2 Desert | Giant Scorpion in its sinkhole (#1365) | carrion crows (#1366), sand wakes | Scorpion hard to hit far off on curves → #1749 (P2) |
| 3 Ocean | Kraken, Dragged Under (#1376) | Free the Whale (#1380), Rogue Wave (#1375), the whale rams (#1486) | Fought unseen underwater; water → #1747, #1748 (wait on the Maelstrom #1378) |
| 4 Antarctica | Yeti | the Thaw, the Mammoth, Flash Freeze, brute throws, shallows | **17k score**, the snowball confusing → #1746 (waits on #1692) |
| 5 Inferno | Magma Titan (the surge in QA, #1744) | the plug, the Overflow, drakes and bombs, imps feed the golem | Weak points unclear → #1750 (P2) |
| 6 Climbing Gym | Medusa with the stone gaze (#1395) | belay duty (#1391), the fire alarm (#1392) | Rats clip, chalk unclear, Medusa's jaw, face shootable → #1751, #1752 |
| 7 Neon Metropolis | Helicopter climbing out (#1408) | Spotted!, Grid Down, the Big Screen, the Rooftops | "91 of 88 hit", too easy → #1745, #1753 |
| 8 Jungle Ruins | Temple Guardian | Shut the falls, the rope bridge (rules) | No note; four set-piece PRs sent back (#1519, #1542, #1549) |
| 9 Sky Harbour | Storm Roc breaks the rails (#1498) | Slip the Moorings, crosswind tells | Half built, a bird for a boss, music → #1754, #1755, #1757 |
| 10 Haunted Mine | placeholder Golden Blimp; the Mine Wyrm in draft (PR #1718) | its ride, geode and lake, Echo, bat roosts, skeleton miners | Boring, strobing rings, music → #1756, #1758; Ghost Shift #1411 |

Modes: campaign, Night Ride (levels 1–6 at 3★), Daily Run (levels 1–3, World board and ghost), Boss Rush
(eight bosses, 3★ everywhere). Level select is a 5 × 2 wall of boards already full at ten (#1191).

### Systems

- **Track**: every level on v2 splines through `createTrackCurve`; the ride kit (`src/track/elements/`,
  `rideV2.ts`, `mechanics.ts`: launch, drop track, jump gap, backwards, junctions, dark sections, tunnels),
  `rideComfort.ts` gate, track data out of the startup JS (#979).
- **Gates**: the PR smoke as shards plus a `pacing (<level>)` job per level a PR can change (#761, #1023,
  #1090); `pacing` plays the run as a player and measures shootable-in-sight time, boss framing and
  challenge (#925, #1058); `npm run review` sheets; deterministic across runners of one Chromium (#1107,
  `--match-ci`).
- **Enemies / bosses**: 20 enemy types, all in `docs/art/ENEMIES.md`'s style; drones and billboard bots in
  one instanced draw (#1112); eight bosses (Blimp, Scorpion, Kraken, Yeti, Titan, Medusa, Helicopter,
  Temple Guardian; level 9 reuses the Blimp as a placeholder). The Blender spike (#1041) recorded "don't adopt".
- **Audio**: picked themes for title and levels 1–7 (level 8 plays level 3's), boss sections and stings,
  win / lose results cuts, ride sounds, per-biome acoustics.
- **App**: PWA install and offline (#1003, `src/sw/`), remappable input (#1002), haptics (#996), lazy
  menus and screens, a failed chunk reloads (#908).
- **Backend / telemetry**: leaderboard (campaign, Daily, Daily ghost column #1043). **Telemetry still
  dead**: `/api/telemetry` doesn't answer until Alex runs `supabase/migrations/0002_telemetry.sql` and
  `0003` (`docs/TELEMETRY.md`); M4's phone criterion needs it.
- **Deploys**: `deploy.yml` once a day after 05:00 UTC, started by the control center, or at once while
  the deploy check is red (#1015, #1047); the nightly tests the deployed commit (#1118).

## Numbers

_Not re-measured on 7 Dec: the sandbox smoke could not reach a level inside its 270 s cap, and the builders are
braked for usage. The figures below are from 30 Nov; Alex's playtest of every level stood in for this week's look._

`npm run verify` on `main` @ 06dcf2e, 2026-11-30 (this sandbox, SwiftShader; frame ms relative only):
**2703 unit tests in 233 files, lint, build, bundle and Lighthouse green** (SEO / A11y / BP 100,
Performance 43 mobile / 59 desktop, report only). The full smoke ran the title, UI, Daily, Boss Rush and
level 1's steps green but was stopped at ~25 min (it would not finish in the session); the ride step then
ran on levels 2–8, all PASS. The deep steps are covered by production's nightly, green on 29 Nov.

| Scene (ride at 10 s) | Draw calls | Triangles | Scene objs / tris | Enemies on screen / readable / largest px | avg frame ms |
|---|---|---|---|---|---|
| level2 | 123 | 173,586 | 131 / 175,899 | 24 / 12 / 25 | 187 |
| level3 | 82 | 164,885 | 64 / 144,948 | 30 / 29 / 30 | 205 |
| level4 | 205 | 199,717 | 180 / 199,334 | 30 / 29 / 43 | 219 |
| level5 | 145 | 115,691 | 110 / 116,798 | 32 / 29 / 44 | 214 |
| level6 | 40 | 193,237 | 74 / 183,228 | 2 / 2 / 20 | 210 |
| level7 | 35 | 191,801 | 21 / 192,240 | 30 / 30 / 27 (far: none visible in the shot) | 212 |
| level8 | 60 | 180,821 | 62 / 187,826 | 12 / 12 / 28 | 184 |

Level 1's line wasn't printed before the stop (its shots were). Level 4 is the heaviest at 205 draws.
Bundle: **total 665 KB gz (budget 668), largest chunk 168 (260), startup 360 (budget 380 → 365 today)**;
`LevelScene` 104 KB gz, world chunks 5–13 KB gz outdoors, the gym 30.

## Known bugs and visual problems (ranked)

1. **Production nightly red since 3 Dec** (#1203): level 4's boss step over its window (#1692), the pacing job's
   45 min timeout (#1739), the gamepad check flaky on slow runners (#1543).
2. **Alex's 7 Dec notes** (table above): ground clipping (#1737, #1751), scoring (#1745, #1746), the Kraken unseen
   (#1747), the Medusa's face shootable (#1752), level 9 unfinished (#1754, #1755), level 10's rings (#1756).
3. **PR pile-up**: 13 PRs back with Fix, several on the same level; the mechanic registry split (#1726), the e2e hook
   split (#1621) and per-mechanic score limits (#1622) remove the shared lines they collide on.
4. **Bundle**: shared JS at its 530 KB gz budget; #1742 (in QA) frees 3.4 KB, the Mine Wyrm moves the Blimp out
   (themePark chunk raised to 19 for it); the ambience beds (#1523) wait for that room.
5. **Telemetry dead** until Alex runs `supabase/migrations/0002`/`0003`: no real-player frame data for the phone criterion.

## Tech debt / architecture notes

- `LevelScene` (104 KB gz) carries every world's enemies and bosses on every run (#1188).
- One React component + `useFrame` per enemy for most types; `EnemySpawner.tsx` mixes timing, placement
  and rendering (#294, parked).
- `budgets.json`'s `_comment` fields have grown to paragraphs per level (the pacing one is ~5 KB of
  history): the history belongs in DECISIONS and PRs; the comments should say what each field means.
- Two issues still carry the `studio-status` label (#57 live, #78 stale since 23 Oct).

## Half-done / placeholders

- Level 10's boss: the Golden Blimp until the Mine Wyrm (PR #1718, draft) lands; the Singing Geode (#1413) and the Coil
  (#1414) wait on it.
- Level 9: the dressing (#1754) and a boss of its own (#1755); the clouds parting (PR #1556) and crosswind (PR #1469)
  are back with Fix.
- Level 8: Overgrowth, the Bloom and Swallowed (PRs #1519, #1542, #1549) are back with Fix; share 13% of 10% (#1504).
- Sound revamp (#1432): every world has its own score; the ambience beds (PR #1523) and each world's own cues (#1447)
  are still to land, and levels 9 and 10 are being rescored again (#1757, #1758).
