---
name: shooter-coaster-level-design
description: This skill should be used when building, modifying, or debugging levels in the ShooterCoaster game. It covers track configuration, enemy model design, spawn systems, InstancedMesh decorations, landmark placement, terrain-following, terrain-conforming features, procedural shaders, and the common pitfalls that cause visual bugs. Use when adding new levels, creating new enemy types, adding decorations, fixing scaling/positioning issues, or improving visual quality of existing levels.
---

# Shooter Coaster Level Design

## Overview

Procedural knowledge for building levels in the Three.js on-rails shooter coaster game. Covers the full pipeline from track configuration through enemy design, decorations, landmarks, terrain-conforming features, and procedural shaders. Distilled from extensive iteration across 5 biomes (theme park, desert, ocean, arctic, volcanic).

## When to Use

- Adding a new level or biome
- Creating or overhauling enemy models
- Adding or fixing decorations (InstancedMesh systems)
- Debugging visual issues (floating objects, invisible enemies, stretched geometry, content clustering, terrain clipping, z-fighting)
- Adjusting track scale, spawn radii, or landmark placement
- Improving material quality (specular, iridescence, procedural shaders)
- Building terrain-conforming features (rivers, paths, lava flows)

## Quick Reference — Critical Rules

1. **Track max extent = `varC * 13 * scalar`** — landmarks go BEYOND this, content fills up to 2x this
2. **Never use height-via-scale trick** — `CylinderGeometry(r, r, 1, N)` + `scale.set(1, h, 1)` creates hexagonal sticks. Bake height into geometry.
3. **Ground enemies must sample `heightFn` every frame** via `TerrainContext` — not just at spawn
4. **Paired InstancedMesh callbacks need shared config** — pre-compute random values in `useMemo` arrays
5. **Enemy colors must contrast with terrain** — dark-on-dark = invisible. Every enemy's read colours keep `MIN_DELTA_E` / `MIN_DELTA_E_PROTAN` (`src/entities/enemies/colourVision.ts`, OKLab, checked under deuteranopia, protanopia and normal vision) from its biome's sky, ground, sea or walls: a new enemy puts its read colours in `enemyPalette.ts` and adds itself to `enemyColourVision.test.ts`, which fails for any enemy type it doesn't check. Wrap every lit enemy material in `withRim()` (`enemyRim.ts`: fresnel rim + reduced fog)
6. **Add `specular` to MeshPhongMaterial** — flat matte looks like plastic
7. **Scatter radii must extend beyond track extent** — otherwise outer track sections are empty
8. **CircleGeometry needs 24+ segments** — 8 segments = visible octagon
9. **Tree slope rejection must be tight for mountains** — `PI/6` for volcanic/arctic vs `PI/4` for flat biomes
10. **Enemy scale must be 8-20x** when geometry uses small units (radius 2-5) — see Enemy Scaling section
11. **Landmarks must be massive** — double your first intuitive size estimate
12. **Decoration Y offset must be 3-8 units** above terrain — values < 1 cause z-fighting (exception: contact shadows, see Ground-Hugging Decals)
13. **Terrain-conforming geometry must use safeHeight()** — never flat planes. See Terrain-Conforming Features section (same exception)
14. **Procedural shaders must use domain warping** — single-direction flow creates stripe artifacts. See Shader section

## Key Files

| File | Purpose |
|------|---------|
| `src/types/level.ts` | `BIOME_TYPES` (the one list of biome ids; `BiomeType` derives from it), EnemyType, EnemyWave interfaces |
| `src/levels/configs/<levelId>.ts` | One level's config (track, waves, environment); `LevelRegistry.ts` lists them, `configs/shared.ts` holds what several use |
| `src/utils/terrainNoise.ts` | Per-biome terrain noise configs |
| `src/entities/enemies/SharedEnemyAssets.ts` | All shared enemy geometries + materials |
| `src/entities/enemies/*.tsx` | Individual enemy components |
| `src/levels/environments/biomes/<biome>/world.ts` | A world's chunk (#862): its biome, the enemy components its levels spawn and its boss; `EnemySpawner` / `BossSpawner` mount from it |
| `src/entities/enemies/enemyComponents.ts` | `ENEMY_COMPONENTS`: every enemy type → component, for tests and the turntable only (`bossComponents.ts` the same for bosses) |
| `src/entities/spawning/` | Spawn logic: `waveEnemies.ts` deals the waves, `wavePlacement.ts` places them, `EnemySpawner.tsx` mounts them; collision radii in `enemyRadii.ts` (`ENEMY_RADII`) |
| `src/dev/turntable/subjects.ts` | Turntable subject per enemy and boss (`npm run turntable`) |
| `src/entities/spawning/formations.ts`, `formationWave.ts`, `formationMotion.ts` | Formation waves (`formation: 'v' \| 'line' \| 'school' \| 'spiral' \| 'ring' \| 'column'` on an `EnemyWave`; a `column` is single file down the rails' line, held, the one shape that fits a tunnel or a hole in a wall the rider sees straight through, and the only one not lifted clear of the ground): seeded slots at load, placed when the wave activates: each group in view of where the rider will be once it has flown in, later groups spread over the arc the rider covers until the next wave (`rideAheadOfWaves`, from `rideProfile`), kept on / above `groundFn` and outside the 40-unit near field, with an entry path. Each placement carries a `motion` intent: an enemy that moves on its own should follow `useMarch(props.motion)` (`entities/enemies/useMarch.ts`: the group's heading, and `moving()`, false until the rider reaches the group) so its group keeps its shape and is still there when the rider arrives (see `Crow.tsx`), and stay at its slot on `{ kind: 'hold' }` (see `Balloon.tsx`) |
| `src/levels/environments/BiomeEnvironment.tsx` | Thin host: atmosphere, terrain mesh, water, trees, then the biome's `Decorations` + `Features`. No per-biome code here |
| `src/levels/environments/biomeRegistry.ts` | `BIOMES: Record<BiomeType, BiomeDefinition>` — one entry per biome |
| `src/levels/environments/biomes/themePark/layout.ts` | Worked example of track-aware placement: stalls along the track, string lights, bunting and an arch across it, all pure and unit-tested against the real track (`layout.test.ts`) |
| `src/levels/environments/biomes/<biome>/` | Per-biome module: `config.ts` (terrain `COLOR_RAMP`, `TREES` config), `Decorations.tsx` (InstancedMesh scatter), `Features.tsx` (landmarks, terrain features, events), `index.ts` (the `BiomeDefinition`) |
| `src/levels/environments/shared/` | Biome-agnostic helpers: `types.ts` (`BiomeDefinition`), `terrainMesh.ts` (terrain builder + colour-ramp sampler), `TreeField.tsx` + `treeWind.ts` (instanced trees; their materials sway in gusts via `withTreeWind`, so tree instance matrices must stay translate + scale, never rotated; `BiomeTreeConfig.fill` adds unlit light when trees go black next to bright ground, as on the arctic), `OceanWater.tsx` (the sea, Ocean's `BiomeDefinition.Water`, which `BiomeEnvironment` draws on a `hasWater` level: a Standard material patched with ripples, Fresnel, sun glint and a colour by seabed depth from `waterSurface.ts`'s height texture of the terrain grid; one draw call out to the horizon) + `waterWaves.ts` (its wave GLSL: anything floating on the water, like `biomes/ocean` foam rings, must use it), `StaticInstances.tsx` (the one static InstancedMesh: precomputed matrices, or `{x, y, z, yaw, scale?}` placements; build a matrix by hand with `yawScaleMatrix.ts`), `Atmosphere.tsx` (sky/lights/fog/env-map wiring), `scatter.ts` (`scatterPositions(createRng(<fixed seed>), …)`, `hslToRgb`; all layout randomness comes from `@/utils/rng` with a fixed seed so the world is identical every visit, never `Math.random`), `trackScatter.ts` (`scatterNearTrack` biases props toward the ride; `settleOnGround` sits them on the drawn terrain with no floating edge — see `biomes/arctic/IceCrystals.tsx`), `safeHeight.ts`, `trackClearance.ts` (`buildTrackIndex`: is anything of the track within r in XZ? — towers reach the ground, so test 2D), `paintedParts.ts` (vertex-coloured parts merged into one geometry: `painted(geo, colour, position, rotation)`, `paintedAt(geo, colour, pose(position, rotation, scale))` for scale or a mirroring matrix, `mergePainted`), `ringedRock.ts` (`buildRingedRock`: a rock as a stack of jittered rings, banded vertex colours, pointed or flat cap — sea stacks, mesas), `ContactShadows.tsx` + `contactShadows.ts` (soft contact shadows: call `useContactShadows(useMemo(() => casters, …))` with a prop's footprint and it joins the level's one shadow mesh, terrain-following, no z-fighting), `Weather.tsx` (a wave's weather pulse, `EnemyWave.weather`: fog + view-space streaks, envelope from `stepBoost`, `weatherPulse.ts`), `ParticleField.tsx` (ambient particles wrapping around the camera, one draw call, half the points on touch; set as `BiomeDefinition.particles` from `particlePresets.ts`, whose test bounds keep every field subtle; a point's layer never changes, so a `boost` fades extra points in and out instead of moving any), `noiseGlsl.ts` (`gradientNoiseGlsl`: gnoise / voronoi / `fbm` with an `FBM_OCTAVES` define, used by lava and smoke; `valueNoiseGlsl`: sin-free `hash` / `vnoise` for the sky and aurora, which keep their own fbm). A `BiomeDefinition` can set `terrainGlow` to bake emissive ground (volcanic: beside the lava rivers); it applies to the default terrain material only. `BiomeDefinition.createTerrainMaterial` swaps the terrain material (keep `vertexColors`; see `biomes/desert/sandRipples.ts` for an `onBeforeCompile` patch — terrain vertex colours are linear-space, so hue masks must use linear ratios; a custom material ignores `terrainGlow`). Decorations and Features both receive `heightFn`, `groundFn` (terrain as drawn), `track` (the dense `ArcTable`, the only track input) and `atmosphere`; Features also get `fogRef` |
| `src/levels/environments/atmosphere.ts` | Per-biome sky/sun/hemisphere/fog config and post colour `grade` (`ATMOSPHERES`; the grade is applied by `src/canvas/post/ColourGradeEffect.ts`); optional `lampGlow` / `enemyRimLift` for night, `sunlit` for level 7's sunrise. The turned-over rides' presets live in `nightPreset.ts` (`atmosphereFor(biome, runVariant)`) |
| `src/levels/environments/SkyDome.tsx` | Procedural sky dome shader (gradient, sun, fbm clouds), follows camera |
| `src/levels/environments/LavaShader.ts` | Procedural GLSL lava material (domain warping + Voronoi) |
| `src/levels/environments/landmarkDimensions.ts` | Pyramid and rock-arch sizes (`PYRAMID_REACH`, `ARCH_REACH`, `archFeet`). Anything that keeps clear of, occludes or shadows a landmark derives its footprint from here, never a copied number |
| `src/levels/environments/Volcano.tsx` | Volcano landmark component; shapes in pure `volcanoGeometry.ts` (rock + rim with a baked `glow` attribute, lava streaks) |
| `src/audio/scores/` | Each level's music: `<levelId>.scrim`, brought by the world's `biomes/<biome>/scores.ts` (`World.scores`, #2684); its key in `SCORE_KEYS` (`src/audio/sfxDesign.ts`), so the arcade SFX play in tune |
| `src/canvas/SceneManager.tsx` | Wires config to spawner + environment |

## Enemy Scaling Reference

Geometry with small unit sizes (radius 2-5) needs large entity scale to be visible:

| Category | Example | Scale |
|----------|---------|-------|
| Flying swarm | EmberWisp, Crow, Scorpion | 8x |
| Ground standard | FireImp | 8x |
| Ground hulk | LavaGolem | 9x |
| Boss / large flying | InfernalDrake | 20x |
| Exception | Snowman (geometry already large) | 1.3x (scout 0.9x, brute 1.8x) |

Rule of thumb: if you're unsure, 8x is the safe default for normal enemies. Boss enemies need 15-20x.

## Landmark Sizing Reference

Landmarks must be dramatically larger than intuition suggests:

- Volcano cone: radius 1200, height 1600
- Position: ~2400 units from origin (not further, or it feels disconnected)
- General rule: double whatever size feels "right" on paper, then verify visually

## Terrain-Conforming Features (Rivers, Paths, Lava Flows)

This is the hardest visual problem. Features that sit on terrain (lava rivers, paths, water channels) must follow terrain exactly.

### Why Flat Planes Fail
The terrain mesh uses 128 segments over the terrain size (e.g., 12000 units = ~94 unit cells). Between terrain vertices, the GPU interpolates linearly, but `heightFn()` returns exact noise values. Any geometry sampling `heightFn` will disagree with the rendered terrain surface between grid points — causing features to clip in and out of the terrain. The desert, arctic and mine also draw blocks of cells as one where it is level or far from the rails (`thin`, #2904).

### The safeHeight() Pattern (Required)
Use the shared helper in `src/levels/environments/shared/safeHeight.ts` (max of a
3x3 neighbourhood ±`half` around the point, plus `yOffset`):
```typescript
import { safeHeight } from '../../shared/safeHeight'
const y = safeHeight(heightFn, x, z, TERRAIN_CELL * 0.6, 8) // 8+ units above the max neighbor
```
Good for a narrow strip on gentle ground. On a wide feature or steep ground the row's max floats it
tens of units over the slope (the old lava rivers hung up to 126 units over the drawn ground).

### Draping on the Drawn Ground (wide features)
`biomes/volcanic/lavaRivers.ts` drapes the lava rivers on `groundFn` (the terrain as drawn): a grid of
quads across the river, each vertex 1.5 over the ground, then each triangle raised by its worst deficit
against `groundFn` sampled inside it (the contact shadows' lift-by-deficit), and a negative `polygonOffset`
on the transparent, `depthWrite: false` material. `lavaRivers.test.ts` holds it between 0 and 25 units
over the ground. Lay a long straight feature so it never runs down the rider's line of sight: from the
coaster a strip along the view stands up the screen like a wall (#331; the rivers are arcs that cross
the ride's spokes, and the test checks every half second of the ride).

### Construction Rules (safeHeight strips)
1. **Build custom BufferGeometry** — each vertex samples `safeHeight(x, z, terrainCellSize)`
2. **Use 120+ segments** along the length for smooth terrain following
3. **Both edges of a strip share the same Y** per row — prevents twisting
4. **Y offset of 8+ units** above the max neighborhood sample
5. **No vertex shader displacement** on terrain-conforming geometry — it fights the conforming
6. **Use `depthWrite: false`** on the material to avoid z-fighting artifacts

### Exception: Ground-Hugging Decals (Contact Shadows)
Contact shadows (`shared/contactShadows.ts`) must touch the ground, so they break rules 4 and 12 on purpose: an 8-unit
lift makes a shadow float off the ground. `buildContactShadowGeometry` samples `groundFn` (the terrain as drawn) on a fine
grid, lifts it only `SHADOW_LIFT` (0.6), then raises each triangle by its worst deficit against the drawn terrain inside the
cell (lift-by-deficit), and the material is transparent with `depthWrite: false` and a negative `polygonOffset`. That
combination is what keeps a 0.6 lift from z-fighting. Don't lift the shadows to 3-8 units, and don't copy the 0.6 lift to
opaque or depth-writing geometry: without the polygon offset it z-fights. To add a shadow, register the prop's footprint
with `useContactShadows` (its scales must come from a `useMemo`, not an rng inside a ref callback) and leave the mesh alone.

## Procedural Shaders (Lava, Water, etc.)

### Anti-Patterns That Create "Bacon Stripes"
- All noise layers using the same `flowUV` (UV + linear time offset) — creates coherent horizontal bands
- `if/else` color ramp with hard thresholds — creates visible stripe boundaries
- Single noise function for the heat/intensity channel — too smooth, too directional

### Techniques That Produce Organic Results
1. **Domain warping (2 layers)** — use noise output to distort the UV coordinates fed to other noise layers. First warp feeds into second warp for extra turbulence
2. **Voronoi cellular noise** — `F2 - F1` distance creates irregular polygon-shaped plates with hot cracks between cells. Great for lava crust, ice cracks, dried mud
3. **Per-octave rotation in FBM** — `mat2(0.8, 0.6, -0.6, 0.8)` rotates ~37° each octave, prevents axis-aligned banding
4. **Overlapping smoothstep color ramp** — replace `if/else` with cascading `mix(color, nextColor, smoothstep(lo, hi, heat))` calls with overlapping ranges
5. **Crack-based heat** — Voronoi edge distance drives where hot material shows through cooled crust, plus subsurface turbulence visible through cracks

### Shader File Pattern
See `src/levels/environments/LavaShader.ts` for the full working example:
- `createLavaMaterial(flowSpeed, intensity)` factory returns a `ShaderMaterial`
- Caller drives `uTime` uniform in `useFrame`
- Two instances: rivers (flow 0.08, intensity 1.7, `channel`: a bright core and dark crusted banks) and volcano streaks (flow 0.12, intensity 1.8)
- **UVs: `uv.x` 0..1 across the strip, `uv.y` = distance along it in strip widths** (see `lavaRivers.ts`, `volcanoGeometry.ts`). A 0..1 `uv.y` over a long strip stretches the crust cells into one bright line that aliases into a dotted yellow streak
- Far away the shader fades its cracks to an average heat (`fwidth`), so distant lava is a solid orange band instead of sparkle

## Workflow: Adding a New Level

### Biome Registration (all required)
1. `src/types/level.ts` — add to the `BIOME_TYPES` tuple (`BiomeType` and every test or tool that walks the biomes read it)
2. `src/utils/terrainNoise.ts` — add a `BIOME_TERRAIN_CONFIGS` entry (frequency, amplitude, octaves, ridgeMode, baseY, flatRadius,
   `meshSize`: the terrain mesh's side); an interior sets `authoredFloor: true` and gives its `BiomeDefinition` a `floor`,
   and every caller gets a level's ground from `groundOf` (`worlds.ts`), never `createHeightFunction` directly
3. `src/levels/environments/biomes/<biome>/` — new folder (copy the closest existing biome):
   - `config.ts` — `COLOR_RAMP` (terrain vertex colours by height + `cliffColor` on slopes)
     and `TREES` (`BiomeTreeConfig`: tree types, `maxCount` cap, scatter radii, slope
     rejection angle — `PI/6` for mountains, `PI/4` for flat biomes; `null` = no trees)
   - `Decorations.tsx` — InstancedMesh scatter (gets `heightFn`, `groundFn`, `track`;
     use `shared/trackScatter.ts` to frame the ride or `shared/scatter.ts` for open
     ground, and `shared/trackClearance.ts` to stay off the track); dispose every
     geometry/material in a `useEffect` cleanup
   - `Features.tsx` — landmarks, terrain-conforming features, biome events (gets
     `heightFn`, `groundFn`, `track`, `atmosphere`, `fogRef`)
   - `index.ts` — export the `BiomeDefinition`; set `particles` to a preset from
     `shared/particlePresets.ts` (add one there for a new biome: two layers, counts,
     sizes and alphas inside the bounds its test checks; `boost` ties a burst of extra
     points to a bus event, like the volcano's `eruption:start` embers). `BiomeEnvironment`
     renders it; never mount a `ParticleField` by hand in `Features.tsx`
   Keep each file under ~400 lines; split big decoration sets into sibling components.
3b. `src/levels/environments/biomeRegistry.ts` — add the biome to `BIOMES` (the
   `Record<BiomeType, …>` type makes a missing entry a compile error).
3c. `src/levels/environments/atmosphere.ts` — add an `ATMOSPHERES` entry: sky dome
   gradient (zenith/horizon/ground), sun disc/glow, clouds, sun light, hemisphere
   light, fog near/far, `envIntensity`, and a colour `grade` (exposure, white balance,
   shadow/highlight tints, contrast, saturation, vignette) that sets the biome's mood.
   Fog colour is always `sky.horizon`. The turned-over ride is a whole second
   `AtmosphereConfig` in `nightPreset.ts`, read through `atmosphereFor(biome, runVariant)`. A world dark
   already turns its lights up instead (`LIT_RIDES`, #2769: level 7's Sunrise Ride, level 10's Day Shift). The rest
   have a Night Ride (`NIGHT_ATMOSPHERES`, #829): a moon in the sun slot, a blue hemisphere fill, shorter fog, a cool vignetted grade,
   plus `lampGlow` (lights the biome's lamps and rides through their existing materials,
   `shared/lampGlow.ts`; the Pyramid's torches, #880) and `enemyRimLift` (scales every enemy rim, `enemyRim.ts`
   `setRimLift`). Judge a night frame like Inferno: emissive edges and rim light, not a brighter sky.
4. (Nothing to add to `BiomeEnvironment.tsx` — it renders whatever the registry entry defines.)
5. `src/audio/scores/<levelId>.scrim` — the level's score, brought by the world's `biomes/<biome>/scores.ts` (`World.scores`), plus
   its key in `SCORE_KEYS` (`src/audio/sfxDesign.ts`) and the biome's room in `BIOME_REVERB`
   (`npm run new-world` does all three; format in `docs/audio/SCORE-FORMAT.md`)
6. `src/levels/configs/<levelId>.ts` — add level definition (biome, waves, track config, nextLevel chain) and list it in `LevelRegistry.ts`
   and, optionally, `combat` (`bulletColor` / `bulletSize`, read by `SceneManager`; never
   special-case a level id in scene code)

### Pacing (every level, #452)
Every run is `RUN_SECONDS` (60) long. A level lists its roster in `paceLevel({ waves, boss })` and
`src/levels/pacing.ts` times it: the waves spread over the first 45 s by `weight` (default 1; the
first at 0 s, the last in by 33 s so it has flown in by 35 s), the boss at 40 s, so its fight
(~20 s) ends the run. A level without a boss names a `finale` wave instead, which arrives at the
boss's time. Never type seconds per wave. Density: 2–4 enemies a second of the 40 s before the
finale (~100–150 enemies; Theme Park, the bar, keeps its 50-balloon waves; a ground or sea level is held by its draw-call budget) (`LevelRegistry.test.ts` checks it). A boss must be
beatable in its window at 2 hits a second (the smoke's `boss` step measures it). The ride is not
timed by the run: a lap takes 99–228 s (`track/ridePhysics.ts`, pinned in its test).

### Enemy Registration (all required)
1. `src/types/level.ts` — add to `EnemyType` union
2. `src/entities/enemies/SharedEnemyAssets.ts` — geometry + material singletons (with specular/iridescence)
   - A material animated per instance (the crow's wings flap in its vertex shader from its own uniform) is built per enemy, so also export a stand-in built the same way, with the same `customProgramCacheKey`, for `ShaderWarmup` to compile (`CROW_FEATHER_MAT`); and give the mesh a hit-flash material with the same vertex patch (`setFlashMaterial` in `hitFlash.ts`, the crow's `CROW_FLINCH_MAT`), or it snaps to its rest pose while it flashes
3. `src/entities/enemies/NewEnemy.tsx` — R3F component using `<EnemyBase>` wrapper
   - Its random draws (speed, heading, phase, colour) come from `useEnemyRandom(props.id, rng => …)` (`enemyRandom.ts`: seeded by the run seed and its id, so a run replays the same; return the `rng` too if it keeps drawing as it moves), never `Math.random` (`sc/no-math-random`)
4. `src/entities/enemies/enemyReadability.ts` — add `ENEMY_SILHOUETTE` (world-unit size after scale; drives the ≥12 px readable-spawn rule)
5. `src/entities/spawning/enemyPlacement.ts` — add its `ENEMY_PLACEMENT` rule, the one table of per-enemy placement: `surface` (`air` / `ground` / `water`, what formations settle it on; water uses `WATER_Y`; `wall` with `scatter: 'wall'` for climbers, which start at the foot of the level's `walls` and never take a formation, or `scatter: 'swarm'` for a cluster on one wall (`swarmSlots` / `placeWallSwarm`: placed when the wave activates on the wall the rider sees most; needs the ride's `walls`, `LevelRide.walls`; it takes the lanternfly's `HOP.margin` / `HOP.standoff`)) and `scatter`: a band (radius from the origin, height above the terrain or the water) for scatter waves, or `'trackside'` for every ground enemy (a band of them round the origin is out of view once the ride leaves it, #469; `enemyPlacement.test.ts`) and a sea enemy that should float beside the ride (seeded slots 60–400 to the side; on the ground one per even step from 700 arc units ahead over the arc the rider covers until the next wave (at least to 2200, at most 3/4 of a lap), each on the side of the track in view on its approach; 300–3600 on water: `TRACKSIDE` in `tracksideSlots.ts`; placed when the wave activates, on `groundFn`, or at `WATER_Y` on the nearest sea within the band that is in view on its approach; half of a water wave lands within 1500 ahead so it is on screen as it arrives). A ground trackside wave sizes itself to the ride (`rideProfile`); a water one covers the ride until its next wave only if its band is sized to the level's ride speed (Ocean ~250 units/s) and wave gaps
6. `src/levels/scoring.ts` — add its score to `SCORE_VALUES`
7. `src/levels/environments/biomes/<biome>/world.ts` — add the component to the `enemies` of every world whose levels
   spawn it (`EnemySpawner` mounts from the running level's world; `worlds.test.ts` fails a missing one), and to
   `ENEMY_COMPONENTS` in `src/entities/enemies/enemyComponents.ts` (the map tests and the turntable use)
8. `src/entities/spawning/enemyRadii.ts` — add its collision radius to `ENEMY_RADII`
9. `src/dev/turntable/subjects.ts` — add its turntable subject to `ENEMY_SUBJECTS` (`tsc -b` fails without it):
   - `front`: turntable yaw (radians) that shows the rider's view of it (its face; the climber's back)
   - `motion: at(span, from?)`: the motion strip, four frames over `span` game seconds from `from` (default
     `REST_TIME`); make `span` one cycle of its main motion (`cycle(hz)` for a `sin(t * hz)` bob or flap)
   - `animated`: false only when nothing in it moves once its travel is cancelled (the script then doesn't fail
     its identical frames)
   - `holdHeading: 'model'` when its first inner group takes a random or orbiting heading, so it keeps facing
     `front` (`'root'` is for bosses turned towards the rider); `stage: 'wall'` draws it on a climbing wall

   Then `npm run turntable -- --only <id>` and look at `<id>-angles.png` / `<id>-motion.png`. A boss goes in
   `BOSS_SUBJECTS` the same way.

### Special Features (if needed)
- **Eruption/weather events**: Add `isEruption?: boolean` (or similar) to `EnemyWave`, emit via `eventBus` in spawner, listen in the biome's `Features.tsx` (see `biomes/volcanic/Features.tsx`). A sandstorm or blizzard is already one: set `weather: 'sandstorm' | 'blizzard'` on the wave (`shared/Weather.tsx`, looks in `shared/weatherPulse.ts`); a wave that needs its own rise / hold / fade sets `weatherPulse` (level 4's blizzard builds for 7 s to the airtime crest), never the shared look. A desert level can add `mechanics: { haboob: true }` (#1363, level 2): a dust wall rolls in from GO to its sandstorm wave's start and leaves the run in the desert's `AtmosphereConfig.dusk` (`biomes/desert/haboob.hot.ts`, on level time so a Boss Rush stage starts in the dusk). A city level can add `mechanics: { gridDown: true }` (#1406, level 7's Grid Down): the power fails in a rolling blackout from the airtime crest and comes back on when the boss falls. The pure module is `biomes/city/grid.ts`; `biomes/city/gridLights.ts` holds the shared uniforms and `gridLitGlsl`, which every city material on the mains reads, and `createTowerMaterial({ generator: true })` / `createNeonMaterial({ generator: true })` opt a landmark (the hero tower's crown) out of the blackout
- **Standing on a twist** (`BiomeDefinition.standOn(ground, mechanics)`): what the enemies and the boss stand on once a mechanic the run mounts turns the biome's twist on, undefined otherwise. An arctic level can add `mechanics: { shelfBreak: true }` (#1384, level 4): at the airtime crest the ice shelf (the flat floor the arctic terrain's `ravines` cut, `BIOME_TERRAIN_CONFIGS.arctic.ravines`: a `Ravine` is a floor along a segment with walls back into the noise, `inRavines`) cracks into floes and black water, and the snowmen and the Yeti rise to the sea (`biomes/arctic/shelfBreak.ts`, per-frame half `shelfBreak.hot.ts`); a volcanic level's `mechanics.overflow` (#1386) is the other. The height `standOn` returns is read every frame on level time (`levelTime()`, `useGameStore.ts`), so it allocates nothing; segment maths is `segmentDistance` / `alongSegment` in `utils/terrainNoise.ts`. The terrain, the track and the props keep the ground.
- **World-event shake**: `eventBus.emit(CAMERA_TRAUMA_EVENT, amount, durationMs)` (`src/combat/screenShake.hot.ts`); it is rotation-only trauma. Never write `camera.position` (the smoke fails any translation off the track pose)
- **Terrain-conforming features**: Follow the safeHeight() pattern above
- **Custom shaders**: Create separate `*Shader.ts` file with `create*Material()` factory, drive uniforms in `useFrame`
- **Tunnels** (`TrackParams.tunnels`, `docs/LEVEL-KIT.md` "Set-pieces: tunnels"): placement is pure `track/setPieces.ts`, the mesh `track/tunnelGeometry.ts`. It may not cross the seam, needs portal room at each end and may not overlap another. A bare tunnel is ~2 s with nothing shootable inside, which the `pacing` gate counts as dead time: place it between waves and re-run `--steps pacing`, or fill it. Level 1's Hall of Mirrors (#1369) fills it: a `tunnel` wave (`EnemyWave.tunnel`) hangs balloons in the tube (`placeInTube`, no ride window of its own), and `TunnelSpec.mirror` lines the walls with mirrors (`track/MirrorMaze.tsx`) whose reflections are `decoy` targets: no score, a miss, and the real target on the same shot always wins (`collideSegment`)
- **Other set-pieces over the track** (a cave, an arcade): give its dark section a `reach` (`DarkSectionSpec`, how far from the centreline it stands), as level 4's ice cave does (#911). `setPieces.ts` `withDarkSections` puts it on the arc table and `trackClearance.ts` keeps every prop out, so no prop needs its own clearance for it
- **Landmark components**: Create in `src/levels/environments/` (render them from the biome's `Features.tsx`), accept optional custom material props

## Common Pitfalls

| Symptom | Cause | Fix |
|---------|-------|-----|
| Enemies invisible | Scale too small (1-3x) | Use 8x minimum for small-geometry enemies |
| Enemies invisible | Colors match terrain | Ensure contrast with biome colors |
| Enemies read as grey blobs | Biome lighting too dim for the albedo | Emissive lift in the shadow tint + `withRim()`; check the `<level>-enemy.png` smoke close-up |
| Feature clips through terrain | Using flat PlaneGeometry | Build custom BufferGeometry with safeHeight() |
| Feature clips through terrain | Y offset too small | Use 8+ units above max 3x3 neighborhood |
| Decorations flicker/z-fight | Y offset < 1 unit | Use 3-8 unit offset above heightFn |
| Shader looks striped/"bacon" | All noise on same flowUV | Add domain warping + per-octave rotation |
| Shader bands visible | Hard if/else color ramp | Use overlapping smoothstep transitions |
| Landmark feels tiny | Undersized geometry | Double initial size estimate |
| Landmark feels disconnected | Placed too far (>3000) | Keep within ~2400 units of origin |
| Hexagonal stick geometry | height-via-scale trick | Bake height into CylinderGeometry constructor |
| Grounded object floats / sinks on ridged terrain | Placed on `heightFn`, but the drawn mesh is linear between grid vertices (up to ~55 units off on Arctic) | Sample `groundFn` (`drawnTerrain`, `src/utils/thinTerrain.ts`) for things that must touch the visible ground (see `src/track/supportTowers.ts`) |
| A junction's branch (#702) runs through scenery or the ground | Towers, `trackClearance.ts` / `trackScatter.ts` and enemy placement see only the main curve; the branch gets no towers | Prove the branch clear in the level's own test, as `gymTrack.test.ts` does; one junction per track, its sign after t 0 (`checkMechanics`, `docs/RIDE-KIT.md`) |
| Prop or ride intersects the track or a support tower | Placed by radius from the origin, ignoring the track | Plan positions against `buildTrackIndex(track)` (2D clearance) and unit-test them, as `themePark/layout.test.ts` does |
| Level blows its draw-call budget | One `<mesh>` per prop part (a Ferris wheel was 88 draws) | InstancedMesh per part, or `paintedParts.ts` to merge a multi-coloured prop into one geometry |
| A wave blows the draw-call budget | One `<mesh>` per enemy part × 25+ enemies on screen (Arctic scouts were 12 draws each, 393 for the level) | Merge the parts that share a material and move together with `placedParts` in `shared/paintedParts.ts` (one colour) or `mergePainted` (vertex-coloured parts, one material); only animated parts stay separate meshes |
| Terrain holes/spikes | Missing noise config | Add entry to terrainNoise.ts |
| No music plays | No score for the level | Add `scores/<levelId>.scrim` to the world's `biomes/<biome>/scores.ts` and its key to `SCORE_KEYS` (`sfxDesign.ts`) |
| Enemies don't spawn | Missing spawner registration | Walk the Enemy Registration checklist above: its world's `enemies` (`biomes/<biome>/world.ts`) and `ENEMY_COMPONENTS`, `ENEMY_RADII` (`enemyRadii.ts`), `ENEMY_PLACEMENT` and `SCORE_VALUES` |
