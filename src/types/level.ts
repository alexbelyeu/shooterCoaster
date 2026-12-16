import type { PickupWeaponId } from '@/combat/weapons/weaponTypes'
import type { Gust } from '@/combat/crosswind'

/** Every biome id, the one list (#509): anything per biome is a `Record<BiomeType, …>`, so a missing one fails `tsc -b`. */
export const BIOME_TYPES = ['themePark', 'desert', 'ocean', 'arctic', 'volcanic', 'gym', 'city', 'jungle', 'sky', 'mine'] as const
export type BiomeType = (typeof BIOME_TYPES)[number]
export type BossType = 'goldenBlimp' | 'kraken' | 'giantScorpion' | 'yeti' | 'magmaTitan' | 'medusa' | 'helicopter' | 'templeGuardian' | 'stormRoc' | 'mineWyrm'
export type EnemyType = 'balloon' | 'balloonAnimal' | 'crow' | 'scorpion' | 'shark' | 'jellyfish' | 'flyingFish' | 'snowman' | 'snowmanScout' | 'snowmanBrute' | 'emberWisp' | 'lavaGolem' | 'fireImp' | 'infernalDrake' | 'climber' | 'rat' | 'dustBunny' | 'lanternfly' | 'hoverDrone' | 'billboardBot' | 'repairDrone' | 'toucan' | 'skua' | 'snapjaw' | 'templeSpider' | 'kiteRaider' | 'stormPuff' | 'bat' | 'ghostLantern' | 'skeletonMiner'

/**
 * A wall (#453), climbable unless it is a `perch`: from `origin`, its bottom-left corner, along unit `right` and `up`; it
 * faces `right × up`.
 */
export interface WallSurface {
  id: string
  origin: { x: number; y: number; z: number }
  right: { x: number; y: number; z: number }
  up: { x: number; y: number; z: number }
  width: number
  height: number
  /** Only fliers land on it (a swarm, `placeWallSwarm`): a roof's underside, say. Nobody climbs it (#948). */
  perch?: boolean
  /**
   * Inside a dark section, walled off from the world outside (level 8's temple passage, #1238): a swarm whose stretch of
   * the ride is in a dark section lands only on these, since `placeWallSwarm` doesn't test sight through stone.
   */
  dark?: boolean
}

/** What every track has, whatever its curve. */
interface TrackBase {
  /** The trig curves' size; for every curve, the structure's scale (`trackDimensions.ts`). */
  scalar: number
  color1: number
  color2: number
  /** Running-rail radius at trackScale 1 (default 0.35); multiplied by trackScale. See src/track/trackDimensions.ts */
  railRadius?: number
  /** Arc-length spacing between cross ties at trackScale 1 (default 10); multiplied by trackScale. */
  tieSpacing?: number
  /** Arc-length spacing between support towers at trackScale 1 (default 50); multiplied by trackScale. */
  towerSpacing?: number
  /** Rings the rails are built from along the whole track (default 1000). */
  segments?: number
  /** The track's own colours also glow at this strength (default 0): `color2` spine and ties read ahead in a dark level. */
  glow?: number
  /** Set-pieces (#332): stretches where the track runs through a lit tube (`src/track/setPieces.ts`). */
  tunnels?: readonly TunnelSpec[]
  /** The on-ride photo (#701): the track fraction where the flash fires; without it, 85% of the way through the run (`photoMarker.ts`). */
  photo?: number
  /** Dark sections (#752): stretches ridden in the dark, the level's light and fog dimmed (`src/track/darkSection.hot.ts`). */
  darkSections?: readonly DarkSectionSpec[]
  /**
   * Dragged Under (#1376): the track fractions where a sea boss hauls the rails under, from the plunge to the climb out
   * (`setPieces.ts` `withDragUnder`, read by `entities/bosses/Kraken.tsx`); none when unset.
   */
  dragUnder?: { from: number; to: number }
  /** The Coil (#1414): the track fractions a boss wraps its body round (`setPieces.ts` `withCoil`, read by `entities/bosses/wyrmCoil.ts`). */
  coil?: { from: number; to: number }
  /** Special ride mechanics (#699, `src/track/mechanics.ts`): they set a v2 ride's zones and stops; only a junction runs on either ride. */
  mechanics?: readonly RideMechanic[]
}

/** Today's speed rule (`ridePhysics.ts`): the car rolls by its slope between these speeds. */
interface RuleRide {
  ride?: undefined
  rideV2?: undefined
  rollerSpeed: number
  minRollerSpeed: number
}

/** The v2 ride (#696): gravity, speed zones and beats solved to land on their seconds (`rideV2.ts`, set by `rideV2`). */
interface V2Ride {
  ride: 'v2'
  rideV2?: RideV2Spec
}

/** How a track is ridden: today's rule, or the v2 ride, which needs none of the rule's speeds (#757). */
type TrackRide = RuleRide | V2Ride

/** A closed trig loop (`TrigCurve`), shaped by `varA` / `varB` / `varC`. */
export type TrigTrackParams = TrackBase & TrackRide & TrigCurveFields

interface TrigCurveFields {
  curve: 'curve1'
  varA: number
  varB: number
  varC: number
}

/** An authored spline (`SplineCurve`, #514). */
export type SplineTrackParams = TrackBase & TrackRide & SplineCurveFields

interface SplineCurveFields {
  curve: 'spline'
  /**
   * The points in world units, in ride order; the loop closes from the last to the first. A point's `up`
   * rolls the track there (banks, inversions; `src/track/elements/` builds them, #698).
   */
  controlPoints: readonly { x: number; y: number; z: number; up?: { x: number; y: number; z: number } }[]
}

/** A level's track: build its curve with `createTrackCurve`, never a curve factory picked by hand. */
export type TrackParams = TrigTrackParams | SplineTrackParams

/**
 * A special ride mechanic (#699, `src/track/mechanics.ts`) from `from` to `to`, shares of the lap's arc length (not across the seam):
 * - station: the car stands at `from` (0) for the countdown; GO launches it over fins toward `speed` by `to`.
 * - dropTrack: the car stops at `from` for `seconds`, then its piece of track free-falls with it to the track below at `to`.
 * - jumpGap: no rails from `from` to `to`, a ballistic flight built for `speed`, which a booster from `boostFrom` sets.
 *   A `breakable` one (#1498) has rails over the gap, a hump the car rides over, until something breaks them
 *   (`trackBreaks.hot.ts`: level 9's Kite Fortress drops a rock on it); its path is the same either way.
 * - backwards: turntables at `from` and `to` (a stop of `seconds`, then a launch to `speed`); the car faces back between.
 * - junction (#702): a harder way round from the fork at `from` to the merge at `to` through `points` (world units, in ride
 *   order), on a spline track. A switch sign before the fork sets the run's route: shoot it to take this way. One per
 *   track, its sign after the lap's start; the branch gets no towers or scenery clearance (`docs/RIDE-KIT.md`).
 * - tow (#1370): no rails from `from` to `to`; the car hangs on a cable `cable` units long, carried at `speed` (a
 *   `carry` zone) under a slow swing, and is set back on the rails at `to`. Level 1's Golden Blimp carries it.
 */
export type RideMechanic =
  | { kind: 'station'; from: number; to: number; speed: number }
  | { kind: 'dropTrack'; from: number; to: number; seconds: number }
  | { kind: 'jumpGap'; from: number; to: number; speed: number; boostFrom: number; breakable?: boolean }
  | { kind: 'backwards'; from: number; to: number; seconds: number; speed: number }
  | { kind: 'junction'; from: number; to: number; points: readonly { x: number; y: number; z: number }[] }
  | { kind: 'tow'; from: number; to: number; speed: number; cable: number }

/** A stop (#699): the car halts at share `at` of the lap's arc length for `seconds` (not warped by the beats' solver). */
export interface RideHold {
  at: number
  seconds: number
}

/**
 * A stretch of track that drives the car (#696), from `from` to `to` as shares of the lap's arc length (0..1; `to` < `from`
 * wraps over the seam). Speeds are world units per second, `accel` world units per second².
 */
export interface SpeedZone {
  /** launch: pushes up to `speed` (default `accel`: `speed` / 2, so ~2 s from rest); lift: never slower than `speed`, a chain;
   * brake: slows down to `speed` (default `accel`: the ride's gravity); carry: exactly `speed`, gravity or not (a tow's cable). */
  kind: 'launch' | 'lift' | 'brake' | 'carry'
  from: number
  to: number
  speed: number
  accel?: number
  /** brake only: coast until it must brake at `accel` to be down to `speed` at `to` (a stop's approach, #699). */
  stop?: boolean
}

/** A storyboard beat (#696): the car reaches share `at` of the lap's arc length (past 1: a later lap) `second` seconds after GO. */
export interface RideBeat {
  at: number
  second: number
}

/** The v2 ride (#696): defaults in `rideV2.ts` `RIDE_V2_DEFAULTS`. */
export interface RideV2Spec {
  zones?: readonly SpeedZone[]
  /** Stops in the ride (a drop track's top, a turntable); `mechanics` add their own. */
  holds?: readonly RideHold[]
  /** In ride order; the solver speeds up or slows down the ride between beats so each lands within `BEAT_TOLERANCE_SECONDS`. */
  beats?: readonly RideBeat[]
  /** World units per second². */
  gravity?: number
  /** Air and rolling drag: the speed lost per second is `drag` × speed². */
  drag?: number
  /** The car never rolls slower than this (world units per second), so a crest can't stall it. */
  crawl?: number
}

/** A tunnel from track fraction `from`, `length` world units of arc long; it may not cross the track's seam (t = 1). */
export interface TunnelSpec {
  from: number
  length: number
  /** A glass tube (level 3's, under the sea, #865): see-through between its ribs, no dark ride inside. */
  glass?: boolean
  /**
   * The fair's mirror maze (level 1's Hall of Mirrors, #1369): framed mirror panels down both walls, the tube's balloons
   * showing in them as reflections a shot shatters (`track/mirrorMaze.ts`, `MirrorMaze.tsx`).
   */
  mirror?: boolean
}

/**
 * A dark section (#752): from track parameter `from` to `to` (the ride's t, as `rideProgress` reports it), the light easing
 * down over `ramp` of t after `from` and back up over the `ramp` before `to`; it may not cross the track's seam. While
 * dark, a shot's muzzle flash lights what is ahead of and below the rider's view within `flashReach` world units. `look` is how it is dark
 * (`DarkSections.tsx` `LOOKS`): `blacklight` (the default, the gym's cave), `ice` (level 4's ice cave, a blue glow) or `cloud` (level 9's dip through the cloud deck, a whiteout). `reach`, when a set-piece
 * is built over it (level 4's vault, #911), is how far from the centreline (XZ) that reaches: `trackClearance.ts` keeps props out, as a tunnel's.
 */
export interface DarkSectionSpec {
  from: number
  to: number
  ramp: number
  flashReach: number
  look?: DarkLook
  reach?: number
  /** A floor it is ridden over (level 2's passage through the Pyramid, #937), `below` the rails and `halfWidth` either side of
   *  them: a `darkFloor` wave's walkers stand on it (`spawning/darkFloor.ts`). */
  floor?: { below: number; halfWidth: number }
  /** Dark only as far as `DARK_GATE` says, set by what darkens it (level 8's Guardian's throat, #1419, only while its head is there). */
  gated?: boolean
}

export type DarkLook = 'blacklight' | 'ice' | 'cloud'

/**
 * How a wave arrives; anything but `scatter` (the default) is laid out ahead of the rider by `spawnPlacement.ts`. A `column`
 * is single file down the rails' own line, held there: the one shape that fits a tunnel or a hole the rider sees straight
 * through (#937: level 5's lava tube and the volcano's exit hole), so it keeps the track's clearance, not the air's.
 */
export type Formation = 'scatter' | 'v' | 'line' | 'school' | 'spiral' | 'ring' | 'column'

/** Relative to the rider's track position at activation, in world units. */
export interface FormationOrigin {
  /** Arc distance ahead along the track. */
  ahead: number
  /** + = right of travel; later groups alternate sides. */
  side: number
  /** Height above the track. */
  up: number
}

export type WeatherKind = 'sandstorm' | 'blizzard'

export interface EnemyWave {
  type: EnemyType
  count: number
  /** Level-timer seconds, whole: the stored timer the spawner reads only changes once a second. */
  spawnDelay?: number
  waveLabel?: string
  /** A bus event the wave waits for (not before its second), its members flying in from its `WaveRelease.at` (level 5's Eruption: `UNCORKED.event`). */
  releasedBy?: string
  /** A weather pulse that blows in with the wave (#798): the spawner emits `weather:start`, the look and its rise / hold / fade
   *  are `WEATHER_LOOKS` (`levels/environments/shared/weatherPulse.ts`). A level's waves use one kind. */
  weather?: WeatherKind
  /** The weather's rise / hold / fade in game seconds from its `weather:start`, where it isn't its look's (level 4's
   *  blizzard builds to the airtime crest, #1384). Read from the level's first weather wave (`levelWeather`). */
  weatherPulse?: { riseS: number; holdS: number; fadeS: number }
  formation?: Formation
  /** Overrides the formation's default anchor. */
  formationOrigin?: FormationOrigin
  /** Scales the formation's spacing, a trackside wave's far side or a swarm's disc (default 1): a wider spread puts fewer members in one aim-assist circle (#1059). */
  formationSpread?: number
  /**
   * Bystanders who come with the wave (#518): people, not targets, so a wall type (`ENEMY_PLACEMENT`) on the level's
   * `walls`. Shooting one costs `BYSTANDER_PENALTY` and the combo; they are never kills, `maxScore` or the kill count.
   */
  bystanders?: { type: EnemyType; count: number }
  /**
   * Only a run on this route meets the wave (#720): 'hard', a run that shot its track's junction switch. It arrives on the
   * branch (`spawnPlacement.ts` `HardRoute`) while the car rides it; on the easy route it never spawns and never joins the
   * kill count. `maxScore` counts it: the harder way is the way to three stars.
   */
  route?: 'hard'
  /**
   * The wave stands on the floor of the dark section the rider is in or comes to next (#937: scorpions in the Pyramid's
   * passage), along it ahead of the rider (`spawning/darkFloor.ts`): a ground walker, no formation, on a track with a
   * `DarkSectionSpec.floor`.
   */
  darkFloor?: boolean
  /**
   * The wave hangs over the biome's raised top (`BiomeDefinition.perch`, #945: level 6's dust round the Flame through the
   * roll across it), from just above it to its `rise` (`spawning/perch.ts`): a ground walker, no formation.
   */
  perch?: boolean
  /** Sharks riding the level's Rogue Wave (#1375, `environment.rogueWave`): spread along its crest, in its face until it passes under the car. */
  surf?: boolean
  /**
   * The wave spills from the biome's moving landmark (`BiomeDefinition.spill`, #1372: prize balloons flung from level 1's
   * runaway Ferris wheel), from wherever it is when the wave arrives (`spawning/spill.ts`): no formation.
   */
  spill?: boolean
  /**
   * The wave breaks out of the biome's slots (`BiomeDefinition.breakOut`, #1382: level 4's snowmen frozen in the ice cave's
   * walls), each member leaping to the floor ahead as the rider comes to its slot (`spawning/breakOut.ts`): a ground walker,
   * no formation. Level 10's ghost lanterns lift out of the cavern's cold lanterns this way as the Ghost Shift lights them (#1411).
   */
  breakOut?: boolean
  /**
   * The wave hangs inside the tube of the tunnel the rider is in or comes to next (#1369: level 1's balloons in the Hall of
   * Mirrors), still and drawn small enough to fit it (`track/mirrorMaze.ts` `placeInTube`): an air enemy, no formation.
   */
  tunnel?: boolean
  /**
   * The wave hangs asleep under the caps of the biome's timber sets ahead of the rider (#1610: level 10's bat roosts,
   * `BiomeDefinition.roost`, `entities/enemies/batRoost.ts`): a shot nearby wakes it into a swarm at the car, a sleeper
   * shot alone pays `QUIET`. Bats only, no formation.
   */
  roost?: boolean
  /**
   * How many of a trackside ground wave's members travel under the sand first (#1361, level 2's sand wakes,
   * `spawning/sandWake.ts`): a furrow ploughing to the member's slot, shot at its head for `UNEARTHED`'s bonus, surfacing
   * there as a walker if missed. A member with no clear path walks from the start; `maxScore` counts each wake's bonus.
   */
  wakes?: number
  /**
   * The wave crosses the run-out of level 2's dune slip (#1364, `biomes/desert/duneSlip.ts`): its members stand at the
   * dune's foot, placed against the ride from the wave's start, and the cornice's crack over them is a target; shot, the
   * slide buries them for `BURIED`'s bonus each. Scorpions, no formation; one wave, on level 2 (`duneSlip.test.ts`).
   */
  slip?: boolean
  /**
   * How many of a trackside ground wave's members sit on the biome's crash pads instead (#1394, level 6, `BiomeDefinition.pads`): shoot a
   * pad's buckle and its rats fly, worth `FLIPPED` more each while in the air; `maxScore` counts each one's bonus.
   */
  pads?: number
  /**
   * The wave comes in the dark (#1410, level 10's Echo, `combat/echo.ts`): `maxScore` counts an "Echo!" (`ECHO_KILL`) on
   * each member, shot while a ping shows it. Any bat a ping shows pays it; this marks the ones the ride brings to the dark.
   */
  echo?: boolean
  /**
   * The wave hunts as one squad with a spotter (#1404, level 7's Spotted!, `entities/spawning/surveillance.ts`): its first member
   * carries a searchlight; once its beam finds the car the squad flees, and shot first it leaves the squad blind, each
   * blind kill paying `BLIND`. Hover drones only (`LevelRegistry.test.ts`).
   */
  spotter?: boolean
  /**
   * Repair drones that come with a billboard bot wave (#1613, level 7, `entities/enemies/botRepair.hot.ts`): placed among its
   * bots, each rebuilds up to `REPAIR.kits` of them shot down near it; `maxScore` counts the drones and every bot they can
   * rebuild (`scoring.ts` `addedBy`). Billboard bot waves only (`LevelRegistry.test.ts`).
   */
  repairCrew?: number
  /**
   * Thunderheads (#1401, level 9): the wave's storm puffs drift together in threes, faster on a gust, and three that touch
   * merge into a thunderhead that throws bolts past the car (`entities/enemies/puffMerge.ts`); `maxScore` counts each wave's
   * thunderheads shot (`thunderheadBonus`). Storm puffs only.
   */
  merge?: boolean
  /** The wave crosses level 8's rope bridge (#1417, `biomes/jungle/ropeBridge.ts`): cut, its riders fall as kills; uncut, they get away. Temple spiders only. */
  bridge?: boolean
}

/** A whale breaching across the ride (Ocean, #793), where and when the level puts it; the breach's own shape is `BREACH` in `biomes/ocean/whaleBreach.ts`. */
export interface WhaleBreachSpec {
  /** Level seconds at the ride's own pace (`rideProfile`): it runs on ride distance, so slow-mo slows it with the car. */
  startSeconds: number
  /** Out along the rider's heading at mid-breach, past the drawn terrain's edge. */
  lead: number
  /** Turned off that heading (radians, toward the ride's left). */
  aim: number
  /** Free the Whale (#1380): it also hangs in a ghost net beside the glass tunnel, its floats shot to free it (`whaleRescue.ts`). */
  rescue?: true
}

/**
 * A whirlpool that opens in the sea mid-run (Ocean's Maelstrom, #1378): its eye at (`x`, `z`), off the rails, starting to
 * open at `openSeconds` and full at `fullSeconds` (level seconds at the ride's own pace), open to the end of the run; the
 * Kraken's first tentacle rises out of its eye. Its shape is `FUNNEL` in `biomes/ocean/maelstrom.ts`.
 */
export interface MaelstromSpec {
  x: number
  z: number
  openSeconds: number
  fullSeconds: number
}

/** Ocean's Rogue Wave (#1375): one swell that rolls at the ride and passes under its crest; its shape is `ROGUE_WAVE` in `biomes/ocean/rogueWave.hot.ts`. */
export interface RogueWaveSpec {
  /** Level seconds at the ride's own pace when the car tops the crest the wave passes under (it runs on ride distance, like the whale). */
  crestSeconds: number
}

/** A rock arch standing across the rails, the ride threading it (#865: level 3's corkscrew through a sea stack). */
export interface SeaArchSpec {
  /** Where the arch crosses the rails, in plan, and the rails' heading there (radians, `atan2(dx, dz)`). */
  x: number
  z: number
  heading: number
  /** The opening: its width at the waterline's centre and the underside of its crown, in world y. */
  span: number
  crownY: number
}

/**
 * Each level mechanic's config by its id (#1726): a mechanic module, `biomes/<biome>/mechanics/<id>.ts`, adds its own entry
 * by declaration merging (`declare module '@/types/level'`), so a new mechanic never edits this file.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- filled by each mechanic module's declaration merging
export interface LevelMechanicConfigs {}

/** The mechanics a level opts in to, each with its config (`LevelConfig.mechanics`). */
export type LevelMechanics = { readonly [K in keyof LevelMechanicConfigs]?: LevelMechanicConfigs[K] }

export interface LevelConfig {
  id: string
  name: string
  description: string
  order: number
  biome: BiomeType
  maxScore: number
  message: string
  nextLevel: string | null
  /**
   * The ride, when the registry carries it: level 1's (the run most players start first) and small hand-written tracks.
   * Every other ride comes with its world's chunk (`World.rides`, #960), so its data is never startup JS: read a level's
   * ride with `worlds.ts` `levelRide`, which has it once that chunk is in.
   */
  ride?: LevelRide
  enemies: EnemyWave[]
  starThresholds: [number, number, number] // 1-star, 2-star, 3-star percentages
  /** Finale: the boss arrives `at` seconds of level time after the start (its tell comes before). Spec in `entities/bosses/bossSpecs.ts`. */
  boss?: { type: BossType; at: number }
  /** Bonus golden balloons (`GOLDEN_BALLOON`), out for the whole ride and outside `maxScore`; none when unset. */
  goldenBalloons?: number
  /** The Barker's Call (#1367, `levels/barkerCall.ts`): a called balloon colour pays double, its bonus share in `maxScore`; level 1 only. */
  barkerCall?: boolean
  /** Overgrowth (#1415, `biomes/jungle/overgrowth.ts`): creepers grow across the rails, a cut one a bonus outside `maxScore`; level 8 only. */
  overgrowth?: boolean
  /** Crosswind (#1398, `combat/crosswind.ts`): the gusts that bend every shot, on the level timer; the bonus share in `maxScore`. */
  crosswind?: readonly Gust[]
  /** Charge the Jelly (#1374, `src/levels/jellyCharge.ts`): a jellyfish takes three hits, each doubling its worth, and dives if left; every one popped at full charge in `maxScore`; level 3 only. */
  jellyCharge?: boolean
  /**
   * Lava bombs (#1377, level 5, `biomes/volcanic/LavaBombs.tsx`): the crater throws one at each of these level seconds (whole
   * seconds, the stored timer's), to land beside the rails ahead of the rider; shot in the air it airbursts (`scoring.ts`
   * `AIRBURST`). A volcanic level only. `caught` (#1387): those of `at` a drake swoops on at its hang and carries, to fling at
   * the car unless shot (`lavaBomb.ts` `DRAKE_CATCH`).
   */
  lavaBombs?: { at: readonly number[]; caught?: readonly number[] }
  /**
   * Shut the falls (#1416, `biomes/jungle/sluice.ts`): the sluice gate on the waterfall's lip and the shrine behind its
   * curtain, on the day ride; level 8 only. Its masks are a bonus outside `maxScore`. Here, not on the ride, so
   * `scoreLimits` (built from the registry alone) counts them.
   */
  sluice?: true
  /** The level's mechanics by id, each a module in its world's `mechanics/` folder (`levels/levelMechanics.ts`, #1726). */
  mechanics?: LevelMechanics
  /** Weapon pickups floating over the track, 2–4 (`combat/pickups/pickupPlacement.ts`); default one of each. */
  pickups?: PickupWeaponId[]
  /** Per-level bullet look; unset fields fall back to BulletPool's defaults (red, size 10). */
  combat?: {
    bulletColor?: string
    bulletSize?: number
    /** Flash Freeze (#1381, `combat/flashFreeze.ts`): every kill leaves an ice statue that stops a shot until shattered; level 4 only. */
    freeze?: boolean
  }
  environment: {
    hasWater?: boolean
    hasTrees?: boolean
    treeCount?: number
    /** Opt-in: an ocean level's whale breach; none when unset. */
    whale?: WhaleBreachSpec
    /** Opt-in: an ocean level's Maelstrom; none when unset. */
    maelstrom?: MaelstromSpec
    /** Opt-in: an ocean level's Rogue Wave; none when unset. */
    rogueWave?: RogueWaveSpec
    /**
     * Opt-in: a desert level's haboob (#1363, `biomes/desert/haboob.hot.ts`), the dust wall in front of its sandstorm wave
     * and the dusk it leaves; timed from that wave (the level needs one, `LevelRegistry.test.ts`). None when unset.
     */
    haboob?: boolean
    /**
     * Opt-in: a volcanic level's Overflow (#1386, `biomes/volcanic/overflow.ts`): after its plug blows, the lava rises over
     * the plain round the rails, the trees catch and the enemies stand in it. Not in Boss Rush. None when unset.
     */
    overflow?: boolean
    /**
     * Opt-in: a city level's Grid Down (#1406, `biomes/city/grid.ts`), the blackout that rolls across the city from the
     * airtime crest and comes back on when the boss falls. None when unset.
     */
    gridDown?: boolean
    /** Opt-in: the Haunted Mine's Ghost Shift (#1411, `biomes/mine/ghostShift.ts`). */
    ghostShift?: boolean
    /**
     * Opt-in: Sky Harbour's Slip the Moorings (#1399, `biomes/sky/airshipRelease.ts`): three shackles tie the airship to its
     * mast; shot, it drifts over the helix and drops its cargo crates, and its raiders bail out (`mooringsMaxScore`).
     */
    moorings?: boolean
    /**
     * Opt-in: a sky level's clouds part (#1400, `biomes/sky/cloudParting.ts`), the cloud sea tearing open under its jump
     * gap's landing and full by its next beat (`shared/partingTimes.ts`; the ride needs both, `LevelRegistry.test.ts`).
     */
    cloudParting?: boolean
  }
}

/** A level's track and what is built to it: `LevelConfig.ride`, or its world's chunk's (`World.rides`, #960). */
export interface LevelRide {
  track: TrackParams
  /** Walls its wall enemies (`ENEMY_PLACEMENT` surface `'wall'`) climb; required when it has any. */
  walls?: readonly WallSurface[]
  /** A sea arch over the rails (Ocean's Features); none when unset. */
  seaArch?: SeaArchSpec
  /** The world's hidden golden target (#1304, `entities/enemies/GoldenTarget.tsx`); every campaign level has one. */
  goldenTarget?: GoldenTargetSpot
  /**
   * Ring the Bell (#1368): the park's High Striker beside the lift and the fireworks battery it fires over the drop
   * (`biomes/themePark/ringTheBell.ts`, placed on level 1's ride). Its shells are a bonus outside `maxScore`.
   */
  highStriker?: true
  /** Level 5's plug (#1379, `biomes/volcanic/plug.ts`), whose blow-out releases the `UNCORKED.event` wave; needs a track down `INFERNO_TOWER`'s drop. */
  volcanoPlug?: true
  /** Level 10's Singing Geode (#1413, `biomes/mine/singingGeode.ts`): its crystal, shot on the geode straight, pays `GEODE_SINGS` (in `maxScore`). */
  singingGeode?: true
}

/**
 * Where a world hides its golden target: beside the rails where the ride is `at` seconds of level time into the run, `side`
 * world units to the right of the way the track runs there (negative: left) and `up` above the rail.
 */
export interface GoldenTargetSpot {
  at: number
  side: number
  up: number
}

/** A level with its ride in hand: what a run builds (`LevelScene`), and every level as tests see it (`shippedLevels.ts`). */
export type RiddenLevel = Omit<LevelConfig, 'ride'> & LevelRide
