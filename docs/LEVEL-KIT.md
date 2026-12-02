# The level kit — how ShooterCoaster grows to many worlds

_Design doc for epic #437 (Alex, 8 Nov 2026: "procedurally create many more levels: new
worlds, new enemies"). Owned by the Director; builders fix it where it is wrong, in the PR
that found out. The first world built through it is the Climbing Gym: Alex's own gym from his blockout
(#513 → #514, #517; `docs/levels/`)._

## The idea

The five levels were each hand-built, and each one taught the studio a rule it now keeps
(the track extent formula, the readable-spawn rule, one mesh per material, the 60 s pacing
template). The kit turns those rules into **data and templates**, so a new world is a
checklist and an afternoon, and every world inherits the good ride for free. "Procedural"
here means _generated from parameters by code we own_, with the look still authored: the
game should never read as random terrain with random enemies.

**The ride:** every world's ride is a storyboard of the elements in `docs/RIDE-KIT.md` (launch,
lift hill, drops, airtime, inversions, near misses, a dark section, a finale and the photo). A ride
without them is a level that isn't finished.

## What stays hand-authored, what is generated

| Hand-authored (the look, the memory) | Templated or generated (the rules, the plumbing) |
|---|---|
| The **palette, sky, light, fog, grade** (`atmosphere.ts` preset, `config.ts` colour ramp) | **Pacing**: wave times and the boss `at` from `RUN_SECONDS` and a template (#452, `src/levels/pacing.ts`) |
| The **hero landmark(s)** and set-piece (Pyramid, Volcano, the gym's Starr and Flame) | **Placement**: where a wave lands, from the camera's look direction at activation (#451, `spawnPlacement.ts`); trackside / water / wall bands per enemy (`ENEMY_PLACEMENT`) |
| **Enemy designs** (brief in `docs/art/ENEMIES.md`) and their death style and kill sound | **Enemy motion patterns**: fly, walk, swim, surface, climb (`climbMotion.ts`, #453) are shared modules an enemy picks |
| **Bosses** (spec + choreography) | **Boss framework** (weak points, phases, retract, projectiles, tell, HUD): `bossModel.ts` |
| **Music** (a theme round, Alex's pick) | **Score slot, key table, layers lint** |
| A world's **props** (what a cactus, a hold, a lamppost looks like) | **Scatter**: seeded placement off the track and its towers (`trackClearance.ts`, `StaticInstances`) |
| | **Track**: a curve family + per-world params inside the extent formula; the generator must pass the pacing metric (no stretch facing away for > 3 s) |
| | **Every registration**: level config, `nextLevel`, stars, `maxScore`, server limits, shard, `budgets.json`, `#about` copy, postcard stub, score slot: `npm run new-world` (#460); a new enemy's turntable subject stays by hand |
| | **Quality gates for free**: the level's smoke shard, `scene` ceilings, the `pacing` budget, `LevelRegistry.test.ts`, readability probe, turntable sheet |

## A world, concretely

A world is `src/levels/environments/biomes/<biome>/` (`config.ts`, `Decorations.tsx`,
`Features.tsx`, `index.ts` → `BiomeDefinition`) plus one `LevelConfig` in
`LevelRegistry.ts`. Two shapes of world:

- **Outdoor** (all five today): terrain from the shared noise with the biome's colour ramp,
  sky dome, optional water, trees, scatter props, landmarks placed by a pure `layout.ts`
  against the track's arc table.
- **Interior** (the gym, #517): a hall (floor, walls, ceiling, windows), light from strip
  lights and windows, fog for depth, props on the walls. It is an ordinary biome with a
  flat `floor` shaped by the hall (the gym's sunken Starr pit is in its `floor`, `gymFloor`; DECISIONS
  2026-11-11), the outdoor biomes unchanged.
- **From a blockout** (the gym, #513): when a world is a real place, its layout is data
  (`docs/levels/`, a JSON blockout of typed pieces in metres), scaled uniformly to landmark
  size, and the track is **authored**: a closed `spline` curve through control points built
  from the blockout's anchors (#514), with tests that it hits the place's ride moments. The
  trig curves stay for the generated worlds.

A **level** is a roster, not a schedule: which enemies, how many per wave, in what formation,
which boss; the pacing template gives the seconds. The ride is one lap ≈ one run.

An **enemy** is: a model (parts merged per material, in its world's asset module, below), a motion
pattern, a placement rule (`ENEMY_PLACEMENT`: surface + band), a score, a death style, a
kill sound, a turntable entry, a brief. New enemies come from new combinations first
(a climbing figurine = figurine model + climb motion + wall surface + chalk puff), and new
models only where the world needs a character nothing else gives.

**Where a world's cast lives** (#1188): a world's enemies and boss keep their geometry and materials in asset
modules only its own chunk imports, `src/entities/enemies/<world>EnemyAssets.ts` and
`src/entities/bosses/<boss>Assets.ts`, so they download with that world and never with the core or another world.
Each module exports a `*_WARMUP` list (`warmable.ts`) that the world's `world.ts` hands on as `World.warmup`, for
`ShaderWarmup` to compile. `SharedEnemyAssets.ts` (in the core) holds only what every world shares. A boss's
weak-point sizes go in `bossBodies.ts`, not in its motion module, which the core (it scores every boss) carries while the
motion module loads with its world. A Boss Rush loads the next stage's world while the current stage plays
(`LevelScene`, #1204), so a new world with a boss needs nothing more for it.

## The checklist for a new world

`npm run new-world -- <levelId> --name "<Name>" --biome <biome> [--interior] [--score-from <levelId>] [--dry-run]` (#460) does
every step marked **(script)** and prints the rest. `--dry-run` prints the plan and writes nothing; an id,
biome or score that already exists is refused, so a second run changes nothing. The plan is pure in
`scripts/newWorldPlan.mjs` (unit-tested); the templates are `scripts/new-world/`: the biome files in `{outdoor,interior}/`, the atmosphere / terrain / reverb entries in `<kind>/registrations.ts`, the postcard stub in `postcard.tsx`, all real TS that the build typechecks and lint checks.

1. Read `.claude/skills/shooter-coaster-level-design` (track extent formula, enemy scaling,
   z-fighting, terrain-following) and `docs/art/ENEMIES.md` (style).
2. Biome. **(script)** `biomes/<biome>/` from the outdoor template (noise terrain, trees, seeded boulders
   beside the track, a stand-in spire) or the interior one (a flat `floor`, `bounds` inside a box hall
   (`HALL` in its `config.ts`), crates); `BIOME_TYPES` (`src/types/level.ts`: the one list of biome ids, which `BiomeType`, the terrain and particle tests and the turntable's `?biome=` read, #509), `biomeRegistry.ts` (the tests' and dev pages' registry), `world.ts` and its `WORLD_CHUNKS` entry (`levels/environments/worlds.ts`, #862: the world's own lazy chunk, which the game reaches it through; it holds the biome, the enemies its levels spawn and its boss), the
   `atmosphere.ts` preset, `BIOME_TERRAIN_CONFIGS` (`utils/terrainNoise.ts`; an interior's is just `meshSize` and `authoredFloor: true`, which a test holds to its `floor`:
   `biomeHeightFunction` hands every caller its `floor`), `BIOME_REVERB` (`sfxDesign.ts`), a `theme.ts` accent and a `LevelPostcard`
   stub. **(by hand)** The look: palette, sky, light, fog, grade, the hero landmark in `Features.tsx`
   and its `hero` shot in `index.ts` (what the intro's 10 s tour passes on its way into the seat and the results orbit circles:
   the template's points at the stand-in spire's `LANDMARK_SITE`, or an interior's far wall; #328, #675; the tour's
   reveal and landmark pass are generated from it, and `hero.tour` swaps in hand-picked shots when they frame it badly),
   props in `Decorations.tsx` (seeded, off the track), contact-shadow footprints, the postcard art and
   accent; an interior sizes `HALL` around its track (its `BIOME_TERRAIN_CONFIGS` `meshSize` sizes the floor mesh if the
   default 6000 doesn't fit it).
3. Level. **(script)** `LevelRegistry.ts`: the level after the last one (its `nextLevel`, so the last
   level's star unlocks it), a starter `ride` on level1's curve family, a starter roster of balloons and crows through
   `paceLevel` ending on a finale wave, `maxScore` from `SCORE_VALUES`; its row in
   `LevelRegistry.test.ts`'s finales table and its pinned lap in `track/ridePhysics.test.ts` `LAPS`;
   `node scripts/gen-level-limits.mjs` (the server's limits). **(by hand)** The track (inside the
   extent formula, or an authored spline from a blockout like the gym's; its `LAPS` pin follows; a generated ride,
   `scripts/gen-ride-levels.mjs`, goes in the world's `rides.ts` (`world.ts` hands it on as `rides`; `shippedLevels.ts` finds it there), never the registry,
   which is startup JS, #960), the
   world's own roster and boss; then `maxScore`, the finales row and `gen-level-limits` again, and its row in the
   [Variety table](#variety-table) (`levelVariety.test.ts` fails a level without one), its boss mechanic, special mechanic
   and mid-run event none another level has.
4. Enemies **(by hand)**: a new enemy's model in its biome's `<biome>EnemyAssets.ts`, the world's `world.ts` (each enemy and the boss its
   levels spawn: `worlds.test.ts` fails a missing one; its `warmup` lists the enemy's warmables, which is how ShaderWarmup finds them), `enemyComponents.ts` / `bossComponents.ts` (the turntable's),
   `ENEMY_PLACEMENT`, `SCORE_VALUES`, `deathStyles.ts`, `sfxDesign.ts`, the turntable's `subjects.ts`.
   Its four medals in `src/levels/medals.ts` `LEVEL_MEDALS` (#879; `medals.test.ts` fails a level without them,
   or one a 60 s run can't win): **(script)** writes three starter medals any starter roster wins (a 20 chain,
   70% over 30 shots, a clean Frenzy) and the fourth, Hidden Gold (#1304), with a placeholder `goldenTarget` spot on the ride;
   rename the three for the world and swap one for a boss / golden / hard-route feat once it has one, give Hidden Gold's line the
   world's name, and **(by hand)** place the golden target with `npm run review -- --level <id>` (`golden target: shootable`
   at least 0.8 s, after 5 s and before any boss's tell; a kit ride's spot goes in its `rides.ts`).
5. Music. **(script)** `scores/<levelId>.scrim`, a copy of `--score-from`'s score (level1 by default), in
   `scores/index.ts`, with that score's key in `SCORE_KEYS`. **(by hand)** A theme round for Alex
   (`Listen:`); the winner replaces the copy and its `SCORE_KEYS` row.
6. Gates. **(script)** A shard in `e2e/shards.mjs` and the `ci.yml` smoke matrix; `budgets.json`
   `smokeSeconds.<id>` and `smokeRideMsPerFrame.<id>` (the previous level's), `scene.<id>` and `pacing.<id>` as `placeholder`s that
   two clean local smokes of the level fill from the higher of what they measured (CI fails on a placeholder); `#about` in `index.html` (a line naming the world and its enemies, the world count in the
   copy and meta descriptions; `indexHtml.test.ts`). **(by hand)** Rewrite the `#about` line once the
   world has its enemies and landmark; a `docs/agents/STATE.md` row.
7. Prove it **(by hand)**: `node e2e/smoke.mjs --shard <id>` twice (sets `scene.<id>`) and
   `--steps pacing --levels <id>` twice (sets `pacing.<id>`); a run with any other problem records nothing
   (`placeholder not set`), so fix it and run again; commit the budgets they wrote; look at the ride,
   enemy and combat shots; the turntable sheet for new enemies.

## Variety table

What each level is made of (#1347, #1359), so a level that repeats another shows up as two equal cells. Every PR that
changes a level updates its row; where two levels share a boss mechanic, a special mechanic or a mid-run event, one of
them changes (Alex, #1347). A design brief reads the table before it proposes anything, so it doesn't propose what
another level already has.

`scripts/levelVariety.test.ts` (in `npm test`) holds the table to this: a row for every level in `LevelRegistry.ts`,
every cell's terms from the vocabulary below (`none` when a level has nothing in that column), and no boss mechanic,
special mechanic or mid-run event shared by two levels unless `scripts/levelVariety.baseline.json` lists it. The
baseline is today's collisions and only shrinks: when a PR removes one, the test fails until
`node scripts/levelVariety.mjs --update` drops it (it never adds one). A new idea gets a new term here, in the same
PR; a term means one idea, so equal ideas compare equal: never coin a synonym to dodge a collision.

Common to every level, so in no cell: GO's station launch, the 60 s run, the golden target (#1304), the pickups, and a
boss that arrives on a tell with weak points that shut between windows (#1059).

Vocabulary:

- **Ride elements**: `lift-hill`, `second-lift`, `first-drop`, `airtime-hill`, `camelbacks` (two or more airtime hills),
  `helix`, `corkscrew`, `heartline-roll`, `climbing-turn`, `esses`, `slalom`, `serpentine`, `head-chopper` (a structure
  low over the rails), `near-miss` (something else passing close by the rider), `tunnel` (a lit tube, `TrackParams.tunnels`),
  `glass-tunnel` (under water), `dark-ride` (a `darkSection` through a building or cave), `whiteout` (a `darkSection`
  with the `cloud` look), `splashdown`, `wall-climb` (a chain straight up a wall), `jump-gap`, `drop-track`, `turntable`,
  `backwards`, `tow` (carried off the rails on a cable, #1370).
- **Enemy behaviours**: `floats`, `flaps-and-dives`, `flees-if-ignored`, `soars`, `drifts-figure-eight`, `flutters`,
  `dodges` (shies off a near-miss shot), `formation-v`, `formation-ring`, `formation-line`, `formation-spiral`,
  `formation-column`, `scuttles-trackside`, `walks-dark-floor`, `bobs-on-water`, `swims-surface`, `leaps-from-water`,
  `waddles-trackside`, `hops-trackside`, `walks-trackside`, `rolls-trackside`, `scurries-trackside`, `rears-trackside`,
  `perches` (over a raised top), `swarms-wall`.
- **Boss mechanic**: `keeps-pace` (stays ahead of the moving rider), `relocates` (moves to a new spot in view during the
  fight), `weave` (sweeps across the view and dips), `towed-targets`, `open-on-strike` (a part takes hits only while it
  strikes), `sink-and-resurface`, `slam` (a limb slams down near the rider), `throws-projectiles` (shootable ones),
  `roar-opens-chest`, `pound-beat` (its heart open on a ground-pounding beat), `snake-swarm`, `searchlight-sweep`,
  `dives-at-rider`.
- **Special mechanic**: `golden-balloons` (bonus targets outside `maxScore`), `bystanders` (people not to shoot, #518),
  `route-choice` (shoot the junction's switch for the hard route, #702), `mirror-decoys` (targets' reflections in mirror
  panels: a shot one shatters its panel and scores nothing, #1369).
- **Mid-run event**: `sandstorm`, `blizzard` (weather pulses, #798), `whale-breach`, `eruption`.

| Level | Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event | Sources |
|---|---|---|---|---|---|---|
| `level1` Theme Park | lift-hill, first-drop, tunnel, camelbacks, head-chopper, near-miss, second-lift, tow | floats, formation-v, formation-ring, formation-line | keeps-pace, weave, towed-targets | golden-balloons, mirror-decoys | none | `parkTrack.ts` storyboard; `LevelRegistry.ts` level1 (`goldenBalloons`, the tube's `tunnel` wave); Hall of Mirrors: `mirrorMaze.ts`, `MirrorMaze.tsx`; Golden Blimp: `blimpMotion.hot.ts`, `GoldenBlimp.tsx` |
| `level2` Desert | lift-hill, first-drop, dark-ride, head-chopper, climbing-turn, jump-gap, esses, airtime-hill, slalom | flaps-and-dives, formation-v, scuttles-trackside, walks-dark-floor | relocates, open-on-strike | none | sandstorm | `desertTrack.ts` storyboard; `LevelRegistry.ts` level2 (crows' Vs, `darkFloor` scorpions, `weather: 'sandstorm'`); Giant Scorpion: `scorpionMotion.hot.ts` (`pickPerch`, `scorpionShut`) |
| `level3` Ocean | lift-hill, first-drop, splashdown, glass-tunnel, camelbacks, corkscrew, near-miss, second-lift, helix | bobs-on-water, swims-surface, leaps-from-water, formation-line | relocates, sink-and-resurface, slam | none | whale-breach | `oceanTrack.ts` storyboard; `LevelRegistry.ts` level3 (`jellyfishLine`, `shoal`, `flyingFish`, `environment.whale`); Kraken: `krakenMotion.hot.ts` (`pickSpot`, `headFrame`, `slamBend`, `padShut`) |
| `level4` Antarctica | lift-hill, first-drop, near-miss, dark-ride, climbing-turn, airtime-hill, helix | waddles-trackside, formation-line, flaps-and-dives, formation-ring, flees-if-ignored | relocates, throws-projectiles, roar-opens-chest | none | blizzard | `arcticTrack.ts` storyboard; `LevelRegistry.ts` level4 (`snowmen`, `skuas`, `weather: 'blizzard'`), `Skua.tsx`; Yeti: `yetiMotion.hot.ts` (`YETI_ROAM`, `YETI_THROW`, `chestRetracted`) |
| `level5` Inferno | tunnel, lift-hill, drop-track, near-miss, camelbacks, turntable, backwards | drifts-figure-eight, formation-spiral, formation-column, hops-trackside, walks-trackside, soars, formation-v, formation-line | relocates, pound-beat | none | eruption | `infernoTrack.ts` storyboard; `LevelRegistry.ts` level5 (`isEruption` wave), `docs/art/ENEMIES.md` motion sets; Magma Titan: `titanMotion.hot.ts` (`pickRiverSpot`, `TITAN_BEAT`, `titanShut`), `bossSpecs.ts` `MAGMA_TITAN` tell `eruption:start` |
| `level6` Climbing Gym | head-chopper, heartline-roll, dark-ride, wall-climb, jump-gap, drop-track, helix, serpentine | rolls-trackside, perches, scurries-trackside, swarms-wall | open-on-strike, snake-swarm | bystanders, route-choice | none | `gymTrack.ts` storyboard; `LevelRegistry.ts` level6 (`perch`, `bystanders`, `branch`), `dustBunnyMotion.hot.ts`, `ratMotion.hot.ts`, `hopGlideMotion.ts`; Medusa: `medusaMotion.hot.ts` (`snakeShut`, `SNAKE_SLOTS`) |
| `level7` Neon Metropolis | lift-hill, first-drop, head-chopper, airtime-hill, helix | drifts-figure-eight, formation-v, formation-ring, walks-trackside | keeps-pace, searchlight-sweep | none | none | `cityTrack.ts` storyboard; `LevelRegistry.ts` level7, `hoverDroneMotion.ts`, `billboardBotMotion.ts`; Helicopter: `helicopterMotion.hot.ts` (`anchorAt`, `beamSpot`, `HUB_LUNGE`) |
| `level8` Jungle Ruins | lift-hill, first-drop, dark-ride, head-chopper, airtime-hill, jump-gap, helix | flaps-and-dives, flees-if-ignored, formation-v, formation-ring, formation-spiral, rears-trackside, swarms-wall | slam, throws-projectiles | none | none | `jungleTrack.ts` storyboard; `LevelRegistry.ts` level8, `Toucan.tsx`, `Snapjaw.tsx`; Temple Guardian: `guardianMotion.hot.ts` (`GUARDIAN_SLAM`, `GUARDIAN_RUBBLE_FLIGHT`) |
| `level9` Sky Harbour | lift-hill, first-drop, whiteout, near-miss, jump-gap, airtime-hill, corkscrew, helix | drifts-figure-eight, dodges, formation-v, formation-ring, formation-line, formation-spiral | keeps-pace, dives-at-rider, throws-projectiles | none | none | `skyTrack.ts` storyboard; `LevelRegistry.ts` level9, `KiteRaider.tsx`, `StormPuff.tsx`; Storm Roc: `stormRocMotion.hot.ts` (`rocAnchor`, `ROC_DIVE`, `ROC_THROW`) |
| `level10` Haunted Mine | lift-hill, first-drop, helix | flutters, formation-v, formation-ring, formation-spiral | keeps-pace, weave, towed-targets | none | none | `mineTrack.ts`; `LevelRegistry.ts` level10 (the Golden Blimp holds the boss slot until the Mine Wyrm, #1171), `Bat.tsx` |

## Set-pieces: tunnels

A tunnel (#332) is data: `TrackParams.tunnels`, each `{ from: <track t>, length: <arc units> }` (level 1's
`{ from: 0.18, length: 520 }` under the midway). Pure `src/track/setPieces.ts` `withTunnels` places it on the
arc table, so clearance, the camera and the e2e hook read it from there; `tunnelGeometry.ts` builds the mesh
and `TrackTunnels.tsx` draws it. `tunnelSpans` throws on (`setPieces.test.ts` places every level's tunnels, so `npm test` catches it):

- **the seam**: a tunnel and its portals (`portalDepth` at each end) must sit inside one lap, never across t = 1;
- **portal room**: the same margin at the track's start (`from` past `portalDepth` of arc);
- **overlap**: two tunnels need two portals' depth of open track between them.

Guidance: keep it short, about 2 s of ride at the speed the car has there (`ridePhysics.ts` `rideProfile`):
nothing outside is shootable from inside the tube, so it is time with nothing to shoot, which the `pacing` gate counts against the level's
`budgets.json` `pacing` ceilings (`longestGapSeconds`, `noTargetShare`). Put it between waves, not over one,
and run `node e2e/smoke.mjs --steps pacing --levels <id>` after placing it. The `speed` step (the `level1-steps` shard) shoots the
entry and the inside (`<id>-tunnel-entry.png`, `<id>-tunnel.png`).

## Candidate worlds (Director's ranking)

1. **Climbing Gym** (#438 → #513): Alex's gym from his blockout; rats, lanternflies, dust
   bunnies, climbers you must not shoot, the Medusa. First.
2. **Neon Metropolis** (#322, **level 7**, M4): night city, drones, billboard bots, helicopter. Deferred from
   M3; comes back through the kit.
3. **Jungle Ruins** (#869, **level 8**, M4): mist, temples, vines, toucans, spider swarms.
4. **Sky Harbour** (#1170, **level 9**, M4): floating islands over a cloud sea, kite raiders, storm puffs, the Storm Roc.
5. **Haunted Mine** (#1171, **level 10**, M4): interior #2, lanterns, a crystal cavern, bats, ghost lanterns, skeleton miners on carts, the Mine Wyrm.
6. **Night Ride variants** of existing worlds: a lighting / grade preset and emissive props
   over the same layout: the cheapest "new level" the kit can make once the gym's interior
   lighting exists.
