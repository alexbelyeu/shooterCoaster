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
| **The Showstopper's look** (`World.showstopper`, #2366): a figure of its own in `effects/worldDeathStyles/<world>.ts`, nameable from the blast alone | **What it hits**, its size and its input (`combat/showstopper.ts`) |
| **The prize gun** (`World.gun`, #2411, all ten worlds since #2425): which gun only this world hands out, and its `biomes/<world>/gun.ts` (name, colour, icon, the shot's numbers; its colour at least 30° of hue off Spread's, Rapid's and Piercing's) | **How it hits**: the shots (`burst`, `chain`, `line`, `row`, `column`, and `ice`, which smashes Flash Freeze's statues), what they spare and the drawn links; its ring (the ride's second) |
| **What comes out only after dark** (`World.nightSight`, #2510, levels 1 to 6, 8 and 9; optional): one sight that moves, reads at once in the dark and answers a shot, in `biomes/<world>/nightSight.ts` (its visits, each in front of the rider for 2 s or more on a phone too and over before the boss, its mesh, its motion, its burst: `nightBurst` for lights in its colours), and the level's `nightDescription`, its board's line with the Night Ride on | **When and how it runs** (`canvas/NightSights.tsx`): on a campaign Night Ride alone, a `prop` target that pays `NIGHT_SIGHT` a visit. Look at `npm run review -- --level <id> --night --no-fire --every 0.5`, and again with `--phone` |
| **A rare visitor** (`World.rareSight`, #2561, #2624, levels 1, 4, 6, 7 and 10; optional; on a Night Ride the night sight comes instead, `runSight`): the same data as a night sight, in `biomes/<world>/rareSight.ts`, in front of the rider for 3 s or more, and `rareSight: true` on the level | **When it comes** (`rareSightOut`): a campaign run on one seed in four, never before the level has a saved result, never in the Daily. Look at `npm run review -- --level <id> --rare --seed 1 --no-fire --every 0.5`, and again with `--phone` |
| **A champion** (`World.champion`, #2648, levels 1, 5 and 10; optional) | data in `biomes/<world>/champion.ts` (`shared/champion.ts` has the rule, `canvas/ChampionFight.tsx` runs it): one big character, 200+ units tall, that comes between 18 and 30 s, keeps ahead of the car for 4 to 7 s and falls to 3 hits a second with about a second to spare, never to 2. It shows how hurt it is by itself, has an idea no other world's has (a Special mechanic term below), and leaves in character. Never while the world's night sight or rare visitor is out, nor before the golden target is passed (`champion.test.ts` holds all of it). `champion: true` on the level, `CHAMPION.score` in its `maxScore`, `node scripts/gen-level-limits.mjs`, a turntable subject (`ChampionPose.tsx`), a brief in `docs/art/ENEMIES.md` |
| **A rare visitor** (`World.rareSight`, #2561, #2624, #2630; every world has one; on a Night Ride the night sight comes instead, `runSight`): the same data as a night sight, in `biomes/<world>/rareSight.ts`, in front of the rider for 3 s or more | **When it comes** (`rareSightOut`): a campaign run on one seed in four, never before the level has a saved result, never in the Daily. Look at `npm run review -- --level <id> --rare --seed 1 --no-fire --every 0.5`, and again with `--phone` |
| **How it answers a long chain** (`World.chainLight`, #2619, levels 2, 3 and 7; optional): a `lit` uniform and what it builds to at 25, 50, 75 and 100 links, read by materials the world already draws. Each step shows wherever the ride looks, in no enemy's colours, and darkens what lies between its lights so targets stand out as before | **When it builds and dies down** (`shared/chainLight.hot.ts`, `BiomeEnvironment`). Look with the e2e hook's `primeCombo(0 / 25 / 50 / 100)` at one held second, wide and upright |
| **Bosses** (spec + choreography) | **Boss framework** (weak points, phases, retract, projectiles, tell, HUD): `bossModel.ts` |
| **Music** (its own row in the sound bible's world table, #1430) | **Score slot, key table, layers lint** |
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

**Where a level's mechanics live** (#1726): a set piece, bonus target or twist one level opts in to is a module in its
world's folder, `biomes/<biome>/mechanics/<id>.ts` (its file name is its id). It exports `mechanic`, a `LevelMechanic`
(`src/levels/levelMechanics.ts`: the `Component` to mount, which gets the level's config for it and the world's
`MechanicProps`, and `dayOnly` / `notInBossRush`), and adds its config type by declaration merging:
`declare module '@/types/level' { interface LevelMechanicConfigs { <id>: <config type> } }`. The level opts in with
`mechanics: { <id>: <config> }` in its config. The world's `world.ts` gathers the folder, `LevelScene` and
`BiomeEnvironment` mount what the level lists, so a new mechanic touches only its world's folder, its level's config and
its own tests. Its pure rules stay in plain modules beside it (`mammoth.ts`, `shelfBreak.ts`), as before. A mechanic timed
or placed from a wave reads the level's `waves` (the haboob, the dune slip); one that needs what its biome's Features
draws shares it through a small module (`volcanic/volcanoShared.ts`: the cone's flood light, the flows' material; the jungle's
`sluice.ts` `mountedSluice`, which runs the curtain dry). One placed from the track's own mechanics reads `trackParams` (the
rope bridge closes at the jump's booster). A mechanic's static dressing can stay in its Features' merged mesh, which reads
the mounted mechanics' configs (`BiomeFeaturesProps.mechanics`: the jungle's stone takes the sluice gate's and the bridge's
posts), so mounting it adds no draw. Every level's mechanics are on the registry (#1877): none is a field of `LevelConfig`, its `environment` or `LevelRide`, nor a prop of `BiomeEnvironment` or `BiomeFeaturesProps`, and a mechanic's config type lives in its own world (level 3's `SeaArchSpec` in `ocean/seaArch.ts`), not in `src/types/level.ts`.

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
A fresh scaffold leaves `npm run build` green and every unit test but the ones its printed list names (#1972: the Variety rows, the `#about` length, the score twin, and for an interior the track corridor until the hall fits the ride).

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
   `paceLevel` ending on a finale wave, `maxScore` from `SCORE_VALUES` and a run's worth of trick shots (`16 * 35`, #2459); its row in
   `LevelRegistry.test.ts`'s finales table and its pinned lap in `track/ridePhysics.test.ts` `LAPS`;
   `node scripts/gen-level-limits.mjs` (the server's limits). **(by hand)** The track (inside the
   extent formula, or an authored spline from a blockout like the gym's; its `LAPS` pin follows; a generated ride,
   `scripts/gen-ride-levels.mjs`, goes in the world's `rides.ts` (`world.ts` hands it on as `rides`; `shippedLevels.ts` finds it there), never the registry,
   which is startup JS, #960), the
   world's own roster and boss; then `maxScore`, the finales row and `gen-level-limits` again, and its row in the
   [Variety table](#variety-table) and its Planned table (`none` until its brief; `levelVariety.test.ts` fails a level without them), its boss mechanic, special mechanic
   and mid-run event none another level has.
4. Enemies **(by hand)**: a new enemy's model in its biome's `<biome>EnemyAssets.ts`, the world's `world.ts` (each enemy and the boss its
   levels spawn: `worlds.test.ts` fails a missing one; its `warmup` lists the enemy's warmables, which is how ShaderWarmup finds them), `enemyComponents.ts` / `bossComponents.ts` (the turntable's),
   `ENEMY_PLACEMENT`, `SCORE_VALUES`, `deathStyles.ts`, `sfxDesign.ts`, the turntable's `subjects.ts`.
   Its four medals in `src/levels/medals.ts` `LEVEL_MEDALS` (#879; `medals.test.ts` fails a level without them,
   or one a 60 s run can't win): **(script)** writes three starter medals any starter roster wins (a 75 chain,
   70% over 30 shots, a clean Frenzy) and the fourth, Hidden Gold (#1304), with a placeholder `goldenTarget` spot on the ride;
   rename the three for the world and swap in its boss and a set piece no other level has (`setPiece`, #2463; the test fails until it has both), give Hidden Gold's line the
   world's name, and **(by hand)** place the golden target with `npm run review -- --level <id>` (`golden target: shootable`
   at least 0.8 s, after 5 s and before any boss's tell; a kit ride's spot goes in its `rides.ts`).
5. Music. **(script)** `scores/<levelId>.scrim`, a copy of `--score-from`'s score (level1 by default), in
   `scores/index.ts`, with that score's key in `SCORE_KEYS`. **(by hand)** A new row in the sound bible's
   world sound table (a genre, groove and lead no other world has, #1430), then a score from it that
   replaces the copy and its `SCORE_KEYS` row, with before / after renders on a `Listen:` issue.
   **(script)** `biomes/<biome>/ambience.ts` (a placeholder wind) and `biomes/<biome>/cues.ts` (level 1's `FANFARE`), both on
   `World.ambience` in `world.ts`. **(by hand)** Draw both from the world's brief (sound bible "World briefs"): the cue set in the
   score's instruments and key, no cue voiced with another world's instruments (`cues.test.ts`, which skips a set still on `FANFARE`).
   A bank baked without the world's ambience (the title, the results, a world not loaded yet) plays `FANFARE` too.
6. Gates. **(script)** A shard in `e2e/shards.mjs` and `ALL_SHARDS` in `scripts/ciPlan.cjs` (the smoke matrix); `budgets.json`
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
`node scripts/levelVariety.mjs --update` drops it (it never adds one). Every level also owns an enemy behaviour no
other level has (#1607): its Enemy behaviours cell has a term no other row has, `formation-*` terms being shared by design
and never counting, unless the baseline's `"Enemy behaviours: no own"` lists it (none today), which shrinks the same
way. A new idea gets a new term here, in the same
PR; a term means one idea, so equal ideas compare equal: never coin a synonym to dodge a collision.

The second table, **Planned**, is what each level's brief (`docs/levels/<id>.md`) adds in the checked columns and its
build issues will ship. It has no baseline: the test fails a planned idea that another level has, planned or shipped. A
brief writes its level's planned row; the PR that ships an idea moves its term to the shipped row (and out of Planned
once the brief's ideas are all built, `none`). The ten briefs were reconciled on 2 Dec 2026 (#1360): see the end of
the section.

Common to every level, so in no cell: GO's station launch, the 60 s run, the golden target (#1304), the pickups (the second ring
is the world's own gun where it has one, #2411), and a
boss that arrives on a tell with weak points that shut between windows (#1059).

Vocabulary:

- **Ride elements**: `lift-hill`, `second-lift`, `first-drop`, `airtime-hill`, `camelbacks` (two or more airtime hills),
  `helix`, `corkscrew`, `heartline-roll`, `zero-g-roll` (over a crest, the rails rolling round the rider's heart), `climbing-turn`, `esses`, `slalom`, `serpentine`, `head-chopper` (a structure
  `helix`, `corkscrew`, `vertical-loop` (right over, upside down at the top: level 1, #2557), `heartline-roll`, `climbing-turn`, `esses`, `slalom`, `serpentine`, `head-chopper` (a structure
  low over the rails), `near-miss` (something else passing close by the rider), `tunnel` (a lit tube, `TrackParams.tunnels`),
  `glass-tunnel` (under water), `dark-ride` (a `darkSection` through a building or cave), `whiteout` (a `darkSection`
  with the `cloud` look), `splashdown`, `wall-climb` (a chain straight up a wall), `jump-gap`, `drop-track`, `turntable`,
  `backwards`, `tow` (carried off the rails on a cable, #1370).
- **Enemy behaviours**: `floats`, `flaps-and-dives`, `flees-if-ignored`, `soars`, `drifts-figure-eight`, `flutters`,
  `dodges` (shies off a near-miss shot), `formation-v`, `formation-ring`, `formation-line`, `formation-spiral`,
  `formation-column`, `scuttles-trackside`, `walks-dark-floor`, `bobs-on-water`, `swims-surface`, `leaps-from-water`, `surfs-the-wave`,
  `waddles-trackside`, `hops-trackside`, `walks-trackside`, `rolls-trackside`, `scurries-trackside`, `rears-trackside`,
  `perches` (over a raised top), `swarms-wall`, `answers-kill` (comes down to another enemy's kill, a lure: level 2's
  crows round a shot scorpion, #1366), `flees-a-predator` (waits hidden till a predator of the level comes near, then bursts away from it as targets: level 3's flying-fish shoal ahead of a hunting shark, #1614), `catches-bombs` (takes the world's weapon and carries it: level 5's drakes and the
  lava bombs, #1387), `merges` (drifts together with others of its wave and combines into one bigger target that hits
  back: level 9's storm puffs into thunderheads, #1401), `throws-allies` (picks up a nearby ally and hurls it at the car, a shootable in
  flight: level 4's brutes throw snowmen, #1609), `breaks-out-of-walls` (frozen in a wall, seen before it moves, then
  leaps out as the car comes, #1382), `startles-roost` (hangs asleep in a roost that a shot nearby wakes into
  a swarm at the car; a sleeper shot alone pays a bonus: level 10's bats under the drift's timber, #1610),
  `carries-another` (flies another enemy in and drops it ahead of the car, a shootable in flight: level 8's toucans drop
  spider clutches on the rails, #1612), `splits-on-kill` (popped, it lets go of smaller targets that scatter: level 1's
  balloon animals, three loose balloons each, #1608), `feeds-another` (goes to another enemy
  and is swallowed, making it bigger, tougher and worth what it ate: level 5's imps feed the lava golems, #1611),
  `repairs-others` (flies to an ally shot down and rebuilds it unless shot first: level 7's repair drones and the
  billboard bots, #1613), `races-alongside` (rides a rail beside the track, keeping up with the car to swing at it: level
  10's skeleton miners, #1339), `lunges-at-car` (sways in place, flares, then darts at the car and back: level 10's ghost
  lanterns, #1338), `loops-underneath` (rises from below and circles under the track: level 9's sky mantas, #1344).
- **Boss mechanic**: `bursts-a-roost` (the roost clinging to it pours round it as its back breaks and as it plunges: level 10's
  Mine Wyrm, #2563), `keeps-pace` (stays ahead of the moving rider), `relocates` (keeps changing spot in view through the
  fight, by picking a new place or on the clock), `closes-in` (the rider's own damage brings it on: level 8's Guardian comes
  back nearer with an eye broken and, both broken, lunges onto the rails; missed, it backs off to its site, #2289),
  `wades-across` (strides over the rails ahead from one side of the view to the other: level 8's Guardian, its chest
  broken, then an eye, #2507), `weave` (sweeps across the view and dips), `towed-targets`, `open-on-strike` (a part takes hits only while it
  strikes), `sink-and-resurface`, `slam` (a limb slams down near the rider), `throws-projectiles` (shootable ones),
  `roar-opens-chest`, `pound-beat` (its heart open on a ground-pounding beat), `snake-swarm`, `searchlight-sweep`,
  `dives-at-rider`, `tows-the-car` (carries the car off its rails), `sinkhole` (the ground under the fight caves in),
  `drags-under` (pulls the track under a surface and is fought from below), `boards-the-train` (lands on the train and
  comes along it at the rider), `chases-the-car` (comes after the car down the track), `stops-the-car` (holds the car
  still, or to a crawl, for its phase), `climbs-out` (leads the car out of the arena to a new one above), `swallows-the-car` (the car
  rides inside it), `breaks-the-rails` (breaks the track ahead and the car jumps the gap), `hauls-the-islands` (drags the scenery over and round the rails), `hunts-by-sound` (blind,
  goes for where the rider last made a noise), `coils-round-the-track` (wraps the track and the car rides through its
  coils), `shields-itself` (holds up cover the rider breaks before it can be hurt: level 4's Yeti and his slab of ice,
  #2414).
- **Special mechanic**: `golden-balloons` (bonus targets outside `maxScore`), `bystanders` (people not to shoot, #518),
  `route-choice` (shoot the junction's switch for the hard route, #702), `shut-the-falls` (shoot the sluice glyph on the falls' lip and the curtain runs dry, opening a shrine of bonus masks behind it, #1416), `sun-mirror` (shoot it on the drop and sunlight
  lights the dark ride, #1362), `free-the-whale` (shoot the four floats of a ghost net in the glass tunnel and the netted whale swims free, #1380), `frees-the-beast` (shoot a creature free of what holds it and it tramples the enemies in its path: level 4's mammoth cracked out of the glacier leads the car through the brutes, #1383), `test-of-strength` (hold fire on one pad to drive a puck up against its own slide and ring the bell before the crest; the prize is a volley of bonus shells outside `maxScore`: level 1's High Striker, #1368), `drops-cargo` (pick off three separate shackles from the corkscrew and the airship drifts over the helix, dropping crates and bailing raiders, kills counted in `maxScore`: level 9, #1399), `save-the-faller` (shoot the bolt that holds a falling person's rope in a short window and they are caught, not lowered off; a rescue, not scenery set off: level 6's catch, #1393), `uncork` (shoot the plug's seams and the level's mid-run event starts from the shot, early and with a bonus; left alone it starts late on its own: level 5's volcano plug, #1379), `mirror-decoys` (targets' reflections in mirror
  panels: a shot one shatters its panel and scores nothing, #1369), `barkers-call` (a called kind of target pays
  more), `grows-when-hit` (a target swells and is
  worth more with every hit until it pops), `kills-leave-cover` (a kill stays as an obstacle that blocks the shot until
  it is shattered), `area-kill` (one shot kills the group round where it bursts), `protect-the-people` (enemies hunt
  people the rider defends), `squad-leader` (kill a squad's leader and the squad goes blind), `track-snags` (targets on
  the track that slow the car when missed), `crosswind` (the world bends every shot), `echo` (every shot shows what is
  in the dark), `sand-wakes` (scorpions plough in under the sand; shoot the head of the wake before it surfaces,
  #1361), `dune-slip` (shoot the crack under a dune's cornice and a sheet of sand pours down its face and buries the pack
  at its foot, #1364), `crash-pads` (shoot a pad's buckle and the rats on it fly; shoot them in the air, #1394),
  `rope-bridge` (cut the ropes of the bridge a pack is crossing and it falls into the gorge: level 8, #1417),
  `lets-air-out` (a champion that shrinks and speeds up with every hit, till it whizzes off: level 1's balloon giraffe, #2648),
  `drop-the-king` (shoot the bearers from under a throne and it tips, then falls: level 5's golem king, #2648),
  `open-wings` (a champion wrapped in its own wings between screeches, each hit while they are spread shaking one of its young loose: level 10's bat matriarch, #2648),
  `singing-geode` (shoot the crystal and its one note shows the whole dark and calls the boss early: level 10, #1413).
- **Mid-run event**: `sandstorm`, `blizzard` (weather pulses, #798), `whale-breach`, `rogue-wave` (one swell rolls at
  the ride with sharks surfing its face and passes under the car's crest, #1375), `eruption`, `runaway-ride` (a ride
  tears loose and crosses the world), `haboob` (weather that blows in once and leaves the rest of the run in its light),
  `maelstrom` (the sea turns round one point), `ice-breakup` (the ground breaks into drifting floes that carry enemies),
  `overflow` (the ground floods toward the rails), `evacuation` (the place sounds an alarm and empties), `blackout` (the
  lights fail and the enemies are the only lights), `world-grows` (the world grows in over the track), `floor-opens`
  (the floor goes and the rest of the run hangs over the drop), `ghost-shift` (the dead machinery starts working round
  the car).

| Level | Ride elements | Enemy behaviours | Boss mechanic | Special mechanic | Mid-run event | Sources |
|---|---|---|---|---|---|---|
| `level1` Theme Park | lift-hill, first-drop, tunnel, camelbacks, head-chopper, near-miss, vertical-loop, second-lift, tow | floats, formation-v, formation-ring, formation-line, splits-on-kill | keeps-pace, weave, towed-targets, tows-the-car | golden-balloons, barkers-call, mirror-decoys, test-of-strength, lets-air-out | runaway-ride | `parkTrack.ts` storyboard; `LevelRegistry.ts` level1 (`goldenBalloons`, `barkerCall`, the tube's `tunnel` wave, the `balloonAnimal` waves: `balloonSplit.ts`, `BalloonAnimal.tsx`); Runaway Wheel: `themePark/runawayWheel.ts`, `RunawayWheel.tsx`; Hall of Mirrors: `mirrorMaze.ts`, `MirrorMaze.tsx`; High Striker: `themePark/ringTheBell.ts`; Golden Blimp: `blimpMotion.hot.ts`, `GoldenBlimp.tsx` (tows-the-car, #1426: "Hold on!" before the tow, it grapples the car and flies ahead of and above it; its two gas cells and the gondola show only once it has the car, so it is beaten over the tow, and beaten it sags on the cable to the tow's end before it falls); the rare visitor, a rubber duck as big as a house over the park (#2624): `biomes/themePark/rareSight.ts`; the champion (#2648): `champion.ts` in its biome |
| `level2` Desert | lift-hill, first-drop, dark-ride, head-chopper, climbing-turn, jump-gap, esses, airtime-hill, slalom, second-lift | flaps-and-dives, formation-v, scuttles-trackside, walks-dark-floor, answers-kill, formation-ring, formation-line | relocates, open-on-strike, sinkhole | sand-wakes, sun-mirror, dune-slip | haboob | `desertTrack.ts` storyboard; `LevelRegistry.ts` level2 (crows' Vs, `darkFloor` scorpions, `wakes` scorpions: `sandWake.ts`, `weather: 'sandstorm'`, `mechanics.haboob`); the dune slip: `desert/duneSlip.ts`; crows' carrion: `carrion.hot.ts`; `desert/SunMirror.tsx` (pure: `sunMirror.ts`); `desert/haboob.hot.ts` (the wall, the storm, the dusk); Giant Scorpion: `scorpionMotion.hot.ts` (`pickPerch`, `scorpionShut`), `scorpionSinkhole.ts` (the funnel beside the final lift) |
| `level3` Ocean | lift-hill, first-drop, splashdown, glass-tunnel, airtime-hill, corkscrew, near-miss, second-lift, helix | bobs-on-water, swims-surface, leaps-from-water, surfs-the-wave, formation-line, flees-a-predator, formation-column | relocates, sink-and-resurface, slam, drags-under | grows-when-hit, free-the-whale | whale-breach, rogue-wave, maelstrom | `oceanTrack.ts` storyboard (`DRAG`); `LevelRegistry.ts` level3 (`jellyfishLine`, `shoal`, `surfers`, `flyingFish`, `fishShoal` + `hunter`, `mechanics.whale`, `mechanics.rogueWave`: `rogueWave.ts`, `mechanics.maelstrom`: `maelstrom.ts`, `jellyCharge`: `src/levels/jellyCharge.ts`); Kraken: `krakenMotion.hot.ts` (`pickSpot`, `headFrame`, `slamBend`, `padShut`, `gripFrame`, `headUnder`, `eyeShut`) |
| `level4` Antarctica | lift-hill, first-drop, near-miss, dark-ride, climbing-turn, airtime-hill, helix, zero-g-roll | waddles-trackside, formation-line, breaks-out-of-walls, flaps-and-dives, formation-ring, flees-if-ignored, throws-allies | relocates, throws-projectiles, roar-opens-chest, boards-the-train, shields-itself | frees-the-beast, kills-leave-cover | ice-breakup, blizzard | `arcticTrack.ts` storyboard; `LevelRegistry.ts` level4 (`snowmen`, `skuas`, `weather: 'blizzard'`, `mechanics.shelfBreak`: `shelfBreak.ts`, #1384, the brutes' snowmen `withWavesAt`, the cave's `breakOut` wave: the Thaw, `iceCaveThaw.ts`), `Skua.tsx`; the Mammoth in the Glacier: `arctic/Mammoth.tsx` (pure: `mammoth.ts`, #1383); brutes' throws: `bruteThrow.hot.ts`; Yeti: `yetiMotion.hot.ts` (`YETI_STANDS`, `YETI_SLAB`, `YETI_THROW`, `chestRetracted`), `yetiBoard.hot.ts`; the rare visitor, a penguin looping the loop on a rocket sledge (#2624): `biomes/arctic/rareSight.ts` |
| `level5` Inferno | tunnel, lift-hill, drop-track, near-miss, camelbacks, turntable, backwards | drifts-figure-eight, formation-spiral, formation-column, hops-trackside, walks-trackside, soars, formation-v, formation-line, catches-bombs, feeds-another, formation-ring | relocates, pound-beat, chases-the-car | area-kill, uncork, drop-the-king | eruption, overflow | `infernoTrack.ts` storyboard; `LevelRegistry.ts` level5 (`releasedBy` wave, from the plug's hole; `lavaBombs`: the lava bombs, #1377, `biomes/volcanic/LavaBombs.tsx`; `lavaBombs.caught`: the drakes catch them, #1387), `volcanic/plug.ts` (the plug and when it blows, #1379), `docs/art/ENEMIES.md` motion sets; Magma Titan: `titanMotion.hot.ts` (`pickRiverSpot`, `TITAN_BEAT`, `titanShut`), the surge `titanSurge.hot.ts` (#1389), `bossSpecs.ts` `MAGMA_TITAN` (`endsRun`); the champion (#2648): `champion.ts` in its biome |
| `level6` Climbing Gym | head-chopper, heartline-roll, dark-ride, wall-climb, jump-gap, drop-track, helix, serpentine | rolls-trackside, perches, scurries-trackside, swarms-wall, formation-v | open-on-strike, snake-swarm, stops-the-car | bystanders, route-choice, protect-the-people, save-the-faller, crash-pads | evacuation | `gymTrack.ts` storyboard; `LevelRegistry.ts` level6 (`perch`, `bystanders`, `branch`, `pads`), `crashPads.ts`; belay duty: `combat/belay.ts`, `belayBoard.ts`; the catch: `gym/theCatch.ts`, `gym/theCatch.hot.ts`, `gym/TheCatch.tsx`; `gym/fireAlarm.hot.ts` (the alarm's timeline at the drop's stop), `gym/FireAlarm.tsx`, the climbers lowering off (`climbMotion.hot.ts` `lowerPose`); `dustBunnyMotion.hot.ts`, `ratMotion.hot.ts`, `hopGlideMotion.ts`; Medusa: `medusaMotion.hot.ts` (`snakeShut`, `SNAKE_SLOTS`; her stare `gazeReach`, the stone `effects/petrify.ts`, its shader `petrifyShader.ts`; the crawl `gym/stoneCrawl.hot.ts`); the rare visitor, a paper aeroplane through the dark bouldering room (#2624): `biomes/gym/rareSight.ts` |
| `level7` Neon Metropolis | lift-hill, first-drop, head-chopper, airtime-hill, helix, second-lift, wall-climb | drifts-figure-eight, formation-v, formation-ring, walks-trackside, repairs-others | keeps-pace, searchlight-sweep, climbs-out | squad-leader | blackout | `cityTrack.ts` storyboard; `LevelRegistry.ts` level7 (`spotter` drone waves: `entities/spawning/surveillance.ts`; `mechanics.gridDown`: `city/grid.ts`, `GridDown.tsx`), `hoverDroneMotion.ts`, `billboardBotMotion.ts`; repair drones: `botRepair.hot.ts`, `RepairDrone.tsx`; Helicopter: `helicopterMotion.hot.ts` (`anchorAt`, `beamSpot`, `HUB_LUNGE`, `climbFloor`); the Big Screen (the surprise, #1409): `bigScreen.hot.ts`, `BigScreen.tsx`; the rare visitor, a neon koi down the dark avenue (#2561): `biomes/city/rareSight.ts` |
| `level8` Jungle Ruins | lift-hill, first-drop, dark-ride, head-chopper, airtime-hill, jump-gap, helix | flaps-and-dives, flees-if-ignored, formation-v, formation-ring, formation-spiral, rears-trackside, swarms-wall, carries-another, formation-line | slam, throws-projectiles, wades-across, closes-in, swallows-the-car | track-snags, shut-the-falls, rope-bridge | world-grows | `jungleTrack.ts` storyboard; `LevelRegistry.ts` level8 (`bridge` spiders), `Toucan.tsx`, `Snapjaw.tsx`; Temple Guardian: `guardianMotion.hot.ts` (`GUARDIAN_SLAM`, `GUARDIAN_RUBBLE_FLIGHT`, `nextStance`), `guardianThroat.ts` (Swallowed, #1419); Overgrowth: `jungle/overgrowth.ts`; the Bloom: `jungle/bloom.ts`, `Bloom.tsx` (#1418); the Guardian's amber dusk: `guardianDusk` in `jungle/bloom.ts` (#2621); Shut the falls: `jungle/sluice.ts`, `SluiceShrine.tsx`; `jungle/RopeBridge.tsx` (pure: `ropeBridge.ts`, state: `ropeBridge.hot.ts`) |
| `level9` Sky Harbour | lift-hill, first-drop, whiteout, near-miss, jump-gap, airtime-hill, corkscrew, helix | drifts-figure-eight, dodges, merges, formation-v, formation-ring, formation-line, formation-spiral, loops-underneath | keeps-pace, dives-at-rider, throws-projectiles, breaks-the-rails, hauls-the-islands | crosswind, drops-cargo | floor-opens | `skyTrack.ts` storyboard; the clouds part: `cloudParting.ts` (#1400); `LevelRegistry.ts` level9 (`crosswind`, `mechanics.moorings`: `sky/Moorings.tsx`, pure: `sky/airshipRelease.ts`), `combat/crosswind.ts`, `KiteRaider.tsx`, `StormPuff.tsx` (thunderheads: `puffMerge.ts`); `SkyManta.tsx`; Kite Fortress (id `stormRoc`): `stormRocMotion.hot.ts` (`flyManoeuvre`, `SWOOP`, `CARRY`, `rocAnchor`, `ROC_THROW`) |
| `level10` Haunted Mine | lift-hill, first-drop, serpentine, near-miss, helix, dark-ride | flutters, formation-v, formation-ring, formation-spiral, startles-roost, races-alongside, lunges-at-car | hunts-by-sound, coils-round-the-track, bursts-a-roost | echo, singing-geode, open-wings | ghost-shift | `mineTrack.ts` (the dark from the drift to the run's end); `biomes/mine/ghostShift.ts` (the Ghost Shift); `LevelRegistry.ts` level10 (`echo` waves, the shift's `breakOut` ghost lanterns; Echo: `combat/echo.ts`, `biomes/mine/EchoPings.tsx`; Mine Wyrm: `wyrmMotion.hot.ts` (`huntAt`, `pickLungeTarget`: strikes at the newest echo, `clampToFrame`), `MineWyrm.tsx`, #1337; `roost` bats under the drift's sets, `batRoost.ts`), `Bat.tsx`, `SkeletonMiner.tsx`, `GhostLantern.tsx`; the Singing Geode: `biomes/mine/singingGeode.ts`; the rare visitor, a canary of light over the lake (#2561): `biomes/mine/rareSight.ts`; the champion (#2648): `champion.ts` in its biome |
| `level1` Theme Park | lift-hill, first-drop, tunnel, camelbacks, head-chopper, near-miss, vertical-loop, second-lift, tow | floats, formation-v, formation-ring, formation-line, splits-on-kill | keeps-pace, weave, towed-targets, tows-the-car | golden-balloons, barkers-call, mirror-decoys, test-of-strength | runaway-ride | `parkTrack.ts` storyboard; `LevelRegistry.ts` level1 (`goldenBalloons`, `barkerCall`, the tube's `tunnel` wave, the `balloonAnimal` waves: `balloonSplit.ts`, `BalloonAnimal.tsx`); Runaway Wheel: `themePark/runawayWheel.ts`, `RunawayWheel.tsx`; Hall of Mirrors: `mirrorMaze.ts`, `MirrorMaze.tsx`; High Striker: `themePark/ringTheBell.ts`; Golden Blimp: `blimpMotion.hot.ts`, `GoldenBlimp.tsx` (tows-the-car, #1426: "Hold on!" before the tow, it grapples the car and flies ahead of and above it; its two gas cells and the gondola show only once it has the car, so it is beaten over the tow, and beaten it sags on the cable to the tow's end before it falls); the rare visitor, a rubber duck as big as a house over the park (#2624): `biomes/themePark/rareSight.ts` |
| `level2` Desert | lift-hill, first-drop, dark-ride, head-chopper, climbing-turn, jump-gap, esses, airtime-hill, slalom, second-lift | flaps-and-dives, formation-v, scuttles-trackside, walks-dark-floor, answers-kill, formation-ring, formation-line | relocates, open-on-strike, sinkhole | sand-wakes, sun-mirror, dune-slip | haboob | `desertTrack.ts` storyboard; `LevelRegistry.ts` level2 (crows' Vs, `darkFloor` scorpions, `wakes` scorpions: `sandWake.ts`, `weather: 'sandstorm'`, `mechanics.haboob`); the dune slip: `desert/duneSlip.ts`; crows' carrion: `carrion.hot.ts`; `desert/SunMirror.tsx` (pure: `sunMirror.ts`); `desert/haboob.hot.ts` (the wall, the storm, the dusk); Giant Scorpion: `scorpionMotion.hot.ts` (`pickPerch`, `scorpionShut`), `scorpionSinkhole.ts` (the funnel beside the final lift); the rare visitor, a camel caravan upside down in the sky over the first lift (#2630): `biomes/desert/rareSight.ts` |
| `level3` Ocean | lift-hill, first-drop, splashdown, glass-tunnel, airtime-hill, corkscrew, near-miss, second-lift, helix | bobs-on-water, swims-surface, leaps-from-water, surfs-the-wave, formation-line, flees-a-predator, formation-column | relocates, sink-and-resurface, slam, drags-under | grows-when-hit, free-the-whale | whale-breach, rogue-wave, maelstrom | `oceanTrack.ts` storyboard (`DRAG`); `LevelRegistry.ts` level3 (`jellyfishLine`, `shoal`, `surfers`, `flyingFish`, `fishShoal` + `hunter`, `mechanics.whale`, `mechanics.rogueWave`: `rogueWave.ts`, `mechanics.maelstrom`: `maelstrom.ts`, `jellyCharge`: `src/levels/jellyCharge.ts`); Kraken: `krakenMotion.hot.ts` (`pickSpot`, `headFrame`, `slamBend`, `padShut`, `gripFrame`, `headUnder`, `eyeShut`); the rare visitor, a message in a bottle as big as a boat, behind the Rogue Wave (#2630): `biomes/ocean/rareSight.ts` |
| `level4` Antarctica | lift-hill, first-drop, near-miss, dark-ride, climbing-turn, airtime-hill, helix, zero-g-roll | waddles-trackside, formation-line, breaks-out-of-walls, flaps-and-dives, formation-ring, flees-if-ignored, throws-allies | relocates, throws-projectiles, roar-opens-chest, boards-the-train, shields-itself | frees-the-beast, kills-leave-cover | ice-breakup, blizzard | `arcticTrack.ts` storyboard; `LevelRegistry.ts` level4 (`snowmen`, `skuas`, `weather: 'blizzard'`, `mechanics.shelfBreak`: `shelfBreak.ts`, #1384, the brutes' snowmen `withWavesAt`, the cave's `breakOut` wave: the Thaw, `iceCaveThaw.ts`), `Skua.tsx`; the Mammoth in the Glacier: `arctic/Mammoth.tsx` (pure: `mammoth.ts`, #1383); brutes' throws: `bruteThrow.hot.ts`; Yeti: `yetiMotion.hot.ts` (`YETI_STANDS`, `YETI_SLAB`, `YETI_THROW`, `chestRetracted`), `yetiBoard.hot.ts`; the rare visitor, a penguin looping the loop on a rocket sledge (#2624): `biomes/arctic/rareSight.ts` |
| `level5` Inferno | tunnel, lift-hill, drop-track, near-miss, camelbacks, turntable, backwards | drifts-figure-eight, formation-spiral, formation-column, hops-trackside, walks-trackside, soars, formation-v, formation-line, catches-bombs, feeds-another, formation-ring | relocates, pound-beat, chases-the-car | area-kill, uncork | eruption, overflow | `infernoTrack.ts` storyboard; `LevelRegistry.ts` level5 (`releasedBy` wave, from the plug's hole; `lavaBombs`: the lava bombs, #1377, `biomes/volcanic/LavaBombs.tsx`; `lavaBombs.caught`: the drakes catch them, #1387), `volcanic/plug.ts` (the plug and when it blows, #1379), `docs/art/ENEMIES.md` motion sets; Magma Titan: `titanMotion.hot.ts` (`pickRiverSpot`, `TITAN_BEAT`, `titanShut`), the surge `titanSurge.hot.ts` (#1389), `bossSpecs.ts` `MAGMA_TITAN` (`endsRun`); the rare visitor, a phoenix out of the lava lake past the arch (#2630): `biomes/volcanic/rareSight.ts` |
| `level6` Climbing Gym | head-chopper, heartline-roll, dark-ride, wall-climb, jump-gap, drop-track, helix, serpentine | rolls-trackside, perches, scurries-trackside, swarms-wall, formation-v | open-on-strike, snake-swarm, stops-the-car | bystanders, route-choice, protect-the-people, save-the-faller, crash-pads | evacuation | `gymTrack.ts` storyboard; `LevelRegistry.ts` level6 (`perch`, `bystanders`, `branch`, `pads`), `crashPads.ts`; belay duty: `combat/belay.ts`, `belayBoard.ts`; the catch: `gym/theCatch.ts`, `gym/theCatch.hot.ts`, `gym/TheCatch.tsx`; `gym/fireAlarm.hot.ts` (the alarm's timeline at the drop's stop), `gym/FireAlarm.tsx`, the climbers lowering off (`climbMotion.hot.ts` `lowerPose`); `dustBunnyMotion.hot.ts`, `ratMotion.hot.ts`, `hopGlideMotion.ts`; Medusa: `medusaMotion.hot.ts` (`snakeShut`, `SNAKE_SLOTS`; her stare `gazeReach`, the stone `effects/petrify.ts`, its shader `petrifyShader.ts`; the crawl `gym/stoneCrawl.hot.ts`); the rare visitor, a paper aeroplane through the dark bouldering room (#2624): `biomes/gym/rareSight.ts` |
| `level7` Neon Metropolis | lift-hill, first-drop, head-chopper, airtime-hill, helix, second-lift, wall-climb | drifts-figure-eight, formation-v, formation-ring, walks-trackside, repairs-others | keeps-pace, searchlight-sweep, climbs-out | squad-leader | blackout | `cityTrack.ts` storyboard; `LevelRegistry.ts` level7 (`spotter` drone waves: `entities/spawning/surveillance.ts`; `mechanics.gridDown`: `city/grid.ts`, `GridDown.tsx`), `hoverDroneMotion.ts`, `billboardBotMotion.ts`; repair drones: `botRepair.hot.ts`, `RepairDrone.tsx`; Helicopter: `helicopterMotion.hot.ts` (`anchorAt`, `beamSpot`, `HUB_LUNGE`, `climbFloor`); the Big Screen (the surprise, #1409): `bigScreen.hot.ts`, `BigScreen.tsx`; the rare visitor, a neon koi down the dark avenue (#2561): `biomes/city/rareSight.ts` |
| `level8` Jungle Ruins | lift-hill, first-drop, dark-ride, head-chopper, airtime-hill, jump-gap, helix | flaps-and-dives, flees-if-ignored, formation-v, formation-ring, formation-spiral, rears-trackside, swarms-wall, carries-another, formation-line | slam, throws-projectiles, wades-across, closes-in, swallows-the-car | track-snags, shut-the-falls, rope-bridge | world-grows | `jungleTrack.ts` storyboard; `LevelRegistry.ts` level8 (`bridge` spiders), `Toucan.tsx`, `Snapjaw.tsx`; Temple Guardian: `guardianMotion.hot.ts` (`GUARDIAN_SLAM`, `GUARDIAN_RUBBLE_FLIGHT`, `nextStance`), `guardianThroat.ts` (Swallowed, #1419); Overgrowth: `jungle/overgrowth.ts`; the Bloom: `jungle/bloom.ts`, `Bloom.tsx` (#1418); the Guardian's amber dusk: `guardianDusk` in `jungle/bloom.ts` (#2621); Shut the falls: `jungle/sluice.ts`, `SluiceShrine.tsx`; `jungle/RopeBridge.tsx` (pure: `ropeBridge.ts`, state: `ropeBridge.hot.ts`); the rare visitor, a golden idol's head rolling down the temple's dark passage (#2630): `biomes/jungle/rareSight.ts` |
| `level9` Sky Harbour | lift-hill, first-drop, whiteout, near-miss, jump-gap, airtime-hill, corkscrew, helix | drifts-figure-eight, dodges, merges, formation-v, formation-ring, formation-line, formation-spiral, loops-underneath | keeps-pace, dives-at-rider, throws-projectiles, breaks-the-rails, hauls-the-islands | crosswind, drops-cargo | floor-opens | `skyTrack.ts` storyboard; the clouds part: `cloudParting.ts` (#1400); `LevelRegistry.ts` level9 (`crosswind`, `mechanics.moorings`: `sky/Moorings.tsx`, pure: `sky/airshipRelease.ts`), `combat/crosswind.ts`, `KiteRaider.tsx`, `StormPuff.tsx` (thunderheads: `puffMerge.ts`); `SkyManta.tsx`; Kite Fortress (id `stormRoc`): `stormRocMotion.hot.ts` (`flyManoeuvre`, `SWOOP`, `CARRY`, `rocAnchor`, `ROC_THROW`); the rare visitor, a postman on a bicycle under a balloon, over the first lift (#2630): `biomes/sky/rareSight.ts` |
| `level10` Haunted Mine | lift-hill, first-drop, serpentine, near-miss, helix, dark-ride | flutters, formation-v, formation-ring, formation-spiral, startles-roost, races-alongside, lunges-at-car | hunts-by-sound, coils-round-the-track, bursts-a-roost | echo, singing-geode | ghost-shift | `mineTrack.ts` (the dark from the drift to the run's end); `biomes/mine/ghostShift.ts` (the Ghost Shift); `LevelRegistry.ts` level10 (`echo` waves, the shift's `breakOut` ghost lanterns; Echo: `combat/echo.ts`, `biomes/mine/EchoPings.tsx`; Mine Wyrm: `wyrmMotion.hot.ts` (`huntAt`, `pickLungeTarget`: strikes at the newest echo, `clampToFrame`), `MineWyrm.tsx`, #1337; `roost` bats under the drift's sets, `batRoost.ts`), `Bat.tsx`, `SkeletonMiner.tsx`, `GhostLantern.tsx`; the Singing Geode: `biomes/mine/singingGeode.ts`; the rare visitor, a canary of light over the lake (#2561): `biomes/mine/rareSight.ts` |

| Planned | Boss mechanic | Special mechanic | Mid-run event | Brief and build issues |
|---|---|---|---|---|
| `level1` Theme Park | none | none | none | `level1.md`: all shipped (the Runaway Wheel, #1372; the Barker's Call, #1367; the tow, #1370) |
| `level2` Desert | none | none | none | `level2.md`: all shipped (sand wakes, #1361, planned as `hidden-trace`; the haboob, #1363; the dune slip, #1364; the sinkhole, #1365) |
| `level3` Ocean | none | none | none | `level3.md`: all shipped (Charge the Jelly, #1374; the Rogue Wave, #1375; Dragged Under, #1376; the Maelstrom, #1378; Free the Whale, #1380) |
| `level4` Antarctica | none | none | none | `level4.md`: all shipped (Flash Freeze, #1381; the shelf breaks, #1384; the Yeti boards the train, #1385) |
| `level5` Inferno | none | none | none | `level5.md`: all shipped (lava bombs, #1377; the Overflow, #1386; the drakes' catch, #1387; the Titan's surge, #1389, its booster #1743) |
| `level6` Climbing Gym | none | none | none | `level6.md`: all shipped (belay duty, #1391; the fire alarm, #1392; the catch, #1393; the stone gaze, #1395, its crawl and stone pests #1627) |
| `level7` Neon Metropolis | none | none | none | `level7.md`: all shipped (Spotted!, #1404; Grid Down, #1406; the Helicopter climbs out, #1408) |
| `level8` Jungle Ruins | none | none | none | `level8.md`: all shipped (Overgrowth, #1415; Shut the falls, #1416; the rope bridge, #1417; the Bloom, #1418; Swallowed, #1419) |
| `level9` Sky Harbour | none | none | none | `level9.md`: all shipped (crosswind, #1398; the clouds part, #1400; the boss breaks the finale's spans, #1498, its islands leaving the skyline #1531) |
| `level10` Haunted Mine | none | none | none | `level10.md`: all shipped (Echo, #1410; the Mine Wyrm's hunt, #1337, and coil, #1414; the Ghost Shift, #1411; the Singing Geode, #1413) |

**Reconciled, 2 Dec 2026 (#1360).** Where two briefs shared an idea, the level it fits less gave way:

- Boss, `stops-the-car` (levels 4 and 6): the Yeti's Deep Freeze and the Medusa's stone gaze both held the car still
  for a phase. Stopping things with a look is the Medusa's myth, and level 4's kills already freeze; the Yeti now
  `boards-the-train` from the floes (#1385).
- Boss, `swallows-the-car` (levels 8 and 10): the Guardian's mouth is the temple's own door, and level 8's brief had
  already asked the Wyrm not to take the car; the Wyrm keeps hunting by sound and its last phase coils round the
  geode's helix with the car riding through it (#1414). Taking the track ahead instead would have been level 9's.
- Special, `area-kill` (levels 3, 4 and 5): Live Water's shock, Flash Freeze's shatter and the lava bombs each killed
  the group round one shot. A bomb is what bursts; the Ocean's jellyfish now charge, swelling and worth more with
  every hit (#1374), and level 4's statues stay as ice that blocks the shot until shattered, with no chain (#1381).
- Mid-run, `blackout` (levels 7 and 10): a lit city going dark is the bigger change, and the mine's dark already has
  its mechanic (`echo`). The cavern is now simply unlit, and the mine's event is the Ghost Shift, its dead lamps and
  machinery starting up round the car (#1411).

Kept apart on purpose, with what keeps them so: the sinkhole (2) and the maelstrom (3) are both funnels, one under the
boss in sand, one an event in the sea; the ice breakup (4) leaves drifting floes that carry enemies, the clouds parting
(9) leave nothing under the car; the haboob (2) is weather and a red dusk, the
Guardian's waking (8, #2621) a clear amber one under a green zenith with no dust or storm in it, the Inferno's ash storm (5) violet, the blackout (7) the city's power and a dark
that shows the enemies up; the sand wake (2) is shot as the trace itself, the echo (10) only shows.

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
