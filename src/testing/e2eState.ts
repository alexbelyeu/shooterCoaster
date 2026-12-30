/**
 * The e2e flag and the counters the game writes for the test hook (`e2eHook.tsx`), in the startup JS.
 *
 * Game modules import from here, never from `e2eHook.tsx`: the hook itself (`window.__SC_TEST__`, its readers, the
 * frame probe) is a lazy chunk `main.tsx` loads only under `?e2e=1` (#1113), so players never download it. Every
 * writer here is a no-op, or a field nobody reads, when the flag is off.
 */
import * as THREE from 'three'
import type { EnemyType, RideBeat } from '@/types/level'
import type { LivePickup } from '@/combat/pickups/Pickups'
import type { Junction, SwitchPose } from '@/track/mechanics'
import type { TrackCurve } from '@/track/curves/TrackCurve'
import type { E2EBigScreen } from './hooks/bigScreen'
import type { BossState } from '@/entities/bosses/bossModel'
import type { Squad } from '@/entities/spawning/surveillance'
import type { Roost, RoostBat } from '@/entities/enemies/batRoost'
import type { DeathStyle } from '@/effects/deathStyles'
import type { ArcTable } from '@/track/arcLength'
import type { IntroTour } from '@/track/introTour'
import { hashString } from '@/utils/rng'
import { gameTime } from '@/core/gameClock'
import type { SCTestApi } from './e2eHook'
import type { ChampionState } from '@/levels/environments/shared/champion'

declare global {
  interface Window {
    __SC_TEST__?: SCTestApi
  }
}

export const isE2E =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('e2e')

export type E2EBossStage = 'none' | 'waiting' | 'incoming' | 'active' | 'defeated' | 'done'


/**
 * Live enemy objects, registered by EnemyBase only when the e2e flag is on. `bonus` is the hidden golden target (#1304),
 * no enemy; `scale` the enemy drawn at that share of its type's size (`EnemyProps.scale`); `colour` a wave balloon's (#1367).
 */
export const enemyRegistry = new Map<string, { type: E2EEnemyType; object: THREE.Object3D; scale: number; colour?: number }>()
export type E2EEnemyType = EnemyType | 'goldenBalloon' | 'bonus'
export function registerE2EEnemy(id: string, type: E2EEnemyType, object: THREE.Object3D, scale = 1, colour?: number) {
  if (!isE2E) return
  enemyRegistry.set(id, { type, object, scale, colour })
  if (countsInTally(id)) runTally.spawned.add(id)
}

/**
 * The run's enemies (#1058 `killShare`): each that came into play, and each the model player (`autoFire`'s player mode)
 * killed. Golden balloons and the hidden golden target (outside `maxScore`), bystanders and the boss's weak points are left out. `basePoints`: every kill's and boss hit's
 * points before the combo multiplier (weak points, goldens and tricks in), the score `maxScore` is the kill-everything total of. `airbursts`:
 * the kills of each lava bomb shot in the air (#1377). `drakeCatches`: each drake's catch of a bomb and how it ended (#1387). `scoreBy`:
 * the run's score by where it came from (#1746): kills' base points, the combo's share of them, trick shots (`tricks`, each call and its game second), boss parts, each kill label, bonuses, shatters,
 * belay saves and bystander penalties (#2011). `midPop`: the points of kills scored on the hit whose pop has not yet ended in
 * `enemy:killed` (one the run's end cuts short never does).
 * Reset by `startLevel` and `restartLevel`.
 */
export const runTally = { spawned: new Set<string>(), killed: new Set<string>(), escaped: new Set<string>(), basePoints: 0, midPop: 0, airbursts: [] as number[], tricks: [] as { call: string; at: number }[], drakeCatches: [] as string[], scoreBy: {} as Record<string, number> }
export const countsInTally = (id: string) => {
  const type = enemyRegistry.get(id)?.type
  return !id.startsWith('bystander-') && !isBossId(id) && type !== 'goldenBalloon' && type !== 'bonus'
}
/** This run's creepers (#1415, level 8's Overgrowth): grown across the rails, cut at the knot, torn through by the car. */
export const overgrowthTally = { grown: 0, cut: 0, snagged: 0 }
export const recordE2EOvergrowth = (kind: keyof typeof overgrowthTally) => { if (isE2E) overgrowthTally[kind]++ }

/** A lava bomb shot in the air: its kills (their points are the tally's `bonus`). */
export function recordAirburst(kills: number): void {
  if (isE2E) runTally.airbursts.push(kills)
}

/** How a drake's catch of a lava bomb went. */
export function recordDrakeCatch(how: string): void {
  if (isE2E) runTally.drakeCatches.push(how)
}
export function resetRunTally() {
  overgrowthTally.grown = 0
  overgrowthTally.cut = 0
  overgrowthTally.snagged = 0
  runTally.spawned.clear()
  runTally.killed.clear()
  runTally.escaped.clear()
  runTally.basePoints = 0
  runTally.midPop = 0
  for (const k of Object.keys(runTally.scoreBy)) delete runTally.scoreBy[k]
  runTally.airbursts.length = 0
  runTally.tricks.length = 0
  runTally.drakeCatches.length = 0
  e2eJellies.charge.clear()
  e2eGolemFeeds.clear()
  e2eJellies.charges = 0
  e2eJellies.pops = 0
  e2eJellies.left = 0
  e2eFreeze.statues = 0
  e2eFreeze.shatters = 0
  e2eFreeze.blocked = 0
  e2eFreeze.standing.clear()
}

/**
 * Test hook (`__SC_TEST__.belayHunting`, the smoke's ride): false and no pest claims a climber (`combat/belayBoard.ts`), so one
 * stays on its wall to be checked. Here, not in the board, so the board stays in the gym's world chunk (#1682).
 */
export const belayHunting = { on: true }

/** Charge the Jelly (#1374), written by `Jellyfish.tsx` when the e2e flag is on: each live jelly's charge, and this run's charging hits, full-charge pops and jellies left charged that burst (#3070). */
export const e2eJellies = { charge: new Map<string, number>(), charges: 0, pops: 0, left: 0 }
export function recordE2EJellyCharge(id: string, charge: number, popped: boolean) {
  if (!isE2E) return
  if (popped) {
    e2eJellies.pops++
    e2eJellies.charge.delete(id)
  } else {
    e2eJellies.charges++
    e2eJellies.charge.set(id, charge)
  }
}

/** A jelly left charged bursts: no shot lands on that frame, so the run's tally takes the kill here. */
export function recordE2EJellyLeft(id: string) {
  if (!isE2E) return
  e2eJellies.left++
  e2eJellies.charge.delete(id)
  if (countsInTally(id)) runTally.killed.add(id)
}

/** This run's lava golems fed by fire imps (#1611): each golem's feeds, by id. */
export const e2eGolemFeeds = new Map<string, number>()

export function recordE2EGolemFeed(id: string, feeds: number) {
  if (isE2E) e2eGolemFeeds.set(id, feeds)
}

/** This run's drone squads with a spotter (#1404, Spotted!), by wave index: set by EnemySpawner as it builds them, read by `runTally()`. */
export const e2eSquads = new Map<number, Squad>()
export function recordE2ESquads(squads: ReadonlyMap<number, Squad>) {
  if (!isE2E) return
  e2eSquads.clear()
  for (const [wave, squad] of squads) e2eSquads.set(wave, squad)
}

/** An enemy gone unscored (`onEscape`: one that slipped away, a climber topped out): a miss, kept in the kill count's total (#2101). */
export function recordE2EEscape(id: string) {
  if (isE2E) runTally.escaped.add(id)
}
export function unregisterE2EEnemy(id: string) {
  if (!isE2E) return
  enemyRegistry.delete(id)
  e2eJellies.charge.delete(id)
}

/** Hash of the current run's spawn positions (all waves + golden balloons), set by EnemySpawner. */
export let spawnDigest: string | null = null
export function recordE2ESpawns(positions: readonly { x: number; y: number; z: number }[]) {
  if (!isE2E) return
  const text = positions.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join(';')
  spawnDigest = `${positions.length}:${hashString(text).toString(16)}`
}

/** The level timer's elapsed seconds, reported by GameTimer every playing frame (for `stopAtLevelTime`). */
export let e2eLevelTime = 0
let e2ePace = 1
export function noteE2ELevelTime(seconds: number, pace: number) {
  if (!isE2E) return
  e2eLevelTime = seconds
  e2ePace = pace
}
/** This frame's step under `stopAtLevelTime`, worked out once: the timer and the ride read the same one whichever runs first. */
const stopStep = { frame: NaN, delta: NaN, step: 0 }
// A hair past the stop, so the timer's remaining seconds round down to the stop's whole second.
const STOP_EPSILON = 1e-6

/** Level time for a playing frame of `delta` seconds: the frame time, unless a test set `timerStep` / `timerStepMax` / `stopAtLevelTime`. */
export function levelTimeStep(delta: number): number {
  const api = isE2E ? window.__SC_TEST__ : undefined
  const step = api?.timerStep ?? (api?.timerStepMax != null ? Math.min(delta, api.timerStepMax) : delta)
  if (api?.stopAtLevelTime == null) return step
  // The animation frame's timestamp is the same for every useFrame callback of one frame.
  const frame = Number(document.timeline.currentTime)
  if (frame !== stopStep.frame || delta !== stopStep.delta) {
    const left = (api.stopAtLevelTime - e2eLevelTime) / e2ePace
    stopStep.frame = frame
    stopStep.delta = delta
    stopStep.step = left <= 0 ? 0 : Math.min(step, left + STOP_EPSILON)
  }
  return stopStep.step
}

/** True while a test steps the level (`timerStep`, the settled stepper): nothing drawn may follow a wall clock, the audio's included. */
export function levelStepped(): boolean {
  return isE2E && window.__SC_TEST__?.timerStep != null
}

/**
 * Seconds a frame of `delta` ages the shot's look (muzzle flash, its light in a dark section, recoil, kill pop) and a scene's
 * own stepped motion (the fair's rides and fireworks, level 8's creepers, a set piece's age, #2211): the level's
 * step while a test steps the level (`timerStep`, the settled stepper), else the frame time. On the frame time a held frame
 * drew a shot's 0.11 s flash or not by how fast the runner drew the frames before it, and level 7's flicker probe read
 * 3 spikes locally and 13-19 on CI (#2200).
 */
export function feedbackSeconds(delta: number): number {
  return levelStepped() ? levelTimeStep(delta) : delta
}

/**
 * The clock a scene's ambient motion runs on (mist, waterfalls, sky, water, fire, fireworks, swaying trees): the game clock
 * (`gameTime`, stepped with the level) while a test steps the level (`timerStep`, the settled stepper), else `elapsed`, the
 * frame clock's seconds. On the frame clock a held frame drew the mist or the falls wherever the runner's wall time had taken
 * them, and level 8's flicker probe read 6 to 10 spikes in one region on the same code (#2211).
 */
export function sceneSeconds(elapsed: number): number {
  return levelStepped() ? gameTime() : elapsed
}

/** True while a test holds the level timer (`holdLevelTime`); never in normal play. */
export function levelTimeHeld(): boolean {
  return isE2E && window.__SC_TEST__?.holdLevelTime === true
}

/** True while a test holds the load back on purpose (`holdLoad`); never in normal play. */
export function loadHeld(): boolean {
  return isE2E && window.__SC_TEST__?.holdLoad === true
}

/** Seconds the coaster rides on a playing frame of `delta` seconds when a test set `rideRate`, else null. */
export function e2eRideSeconds(delta: number): number | null {
  const rate = isE2E ? window.__SC_TEST__?.rideRate : null
  return rate == null ? null : levelTimeStep(delta) * rate
}

/** Idle ms before the title's attract mode: `idleMs` in the game, the test's `titleAttractIdleMs` under e2e (null: never). */
export function e2eAttractIdleMs(idleMs: number): number | null {
  return isE2E ? (window.__SC_TEST__?.titleAttractIdleMs ?? null) : idleMs
}

/** The title camera's time when a test holds it (`titleTime`), else null. */
export function e2eTitleTime(): number | null {
  return isE2E ? (window.__SC_TEST__?.titleTime ?? null) : null
}

/** The mounted spawner's wave schedule, set by EnemySpawner. */
export interface WaveProbe {
  levelTime: number
  due: number | null
  lastTick: number | null
  /** Level 10's roosts by wave index, and the track table their caps index (#1994). */
  roosts: Map<number, Roost>
  table: ArcTable | null
}
export let waveProbe: (() => WaveProbe) | null = null
export function registerE2EWaves(probe: typeof waveProbe) {
  if (isE2E) waveProbe = probe
}

/** Written by BulletPool every playing frame when the e2e flag is on; read through `bullets()`. */
export const e2eBullets = {
  drawn: 0,
  screenFrac: 0,
  maxScreenFrac: 0,
  hasNewest: false,
  newest: new THREE.Vector3(),
}

/** Written by `effects/Fireworks.tsx` when the e2e flag is on; read through `fireworks()`. */
export const e2eFireworks = {
  mounted: false,
  launched: 0,
  bursts: 0,
  rocketsLive: 0,
  burstsLive: 0,
  hasLast: false,
  last: new THREE.Vector3(),
}

/**
 * Written by level 3's Free the Whale (`biomes/ocean/NettedWhale.tsx`, #1380) and the Kraken's ram (`Kraken.tsx`, #1486:
 * `rammed` once it lands, `ramHeld` while it holds the eye open) when the e2e flag is on; read through `whaleRescue()`.
 */
export const e2eWhale = { mounted: false, shot: 0, floats: 0, freed: false, rammed: false, ramHeld: false }

/**
 * Level 4's Mammoth (`biomes/arctic/Mammoth.tsx`, #1383) sets `window.__scMammoth` to this on mount when the e2e flag is on, and `mammoth()`
 * reads it: a window property rather than a module value, so the shared chunk (the shared JS budget) carries none of it.
 */
export interface E2EMammothState {
  run: { state: { hits: number; freedAt: number | null }; pose: { scale: number; running: boolean }; flung: number }
  root: { current: THREE.Group | null }
}

/** Written by level 1's High Striker (`biomes/themePark/HighStriker.tsx`, #1368) when the e2e flag is on; read through `striker()`. */
export const e2eStriker = {
  run: null as { striker: { rungAt: number | null }; shells: readonly { state: string }[] } | null,
  /** The puck's height in notches now. */
  notches: () => 0,
  /** Shells shot and burst unshot at their apex; fizzled: launches the bell wasn't rung for. */
  shot: 0,
  burst: 0,
  fizzled: 0,
}

/** Level 7's Big Screen (`biomes/city/BigScreen.tsx`, #1409) sets this while mounted under the e2e flag; `bigScreen()` calls it. A probe, not fields, to keep the shared chunk small. */
export const e2eBigScreen: { read: (() => E2EBigScreen) | null } = { read: null }

/**
 * Written by level 7's Grid Down (`biomes/city/GridDown.tsx`, #1406) when the e2e flag is on; read through `grid()`: the
 * city (null unless mounted) whose blocks `litShare` counts, how far the run's light has gone dark (`DUSK`), the arc's flash, and whether the
 * boss has fallen and the power is coming back.
 */
export const e2eGrid = {
  city: null as { litAt: (x: number, z: number) => number; pitch: number; reach: number } | null,
  dusk: 0,
  flash: 0,
  relit: false,
  districts: 0,
}

/** Written by level 8's rope bridge (`biomes/jungle/RopeBridge.tsx`, #1417) and its riders when the e2e flag is on; read through `bridge()`. */
export const e2eBridge = {
  mounted: false,
  /** Ropes cut (two let it go), the level second it let go or null, and its riders cut loose and gone off the near end. */
  cuts: 0,
  cutAt: null as number | null,
  fell: 0,
  escaped: 0,
}

/** Written by level 9's moorings (`biomes/sky/Moorings.tsx`, #1399) when the e2e flag is on; read through `moorings()`. */
export const e2eMoorings = {
  mounted: false,
  /** Lines cut, the level second the ship was released (null while moored), crates falling now and crates shot. */
  cut: 0,
  releasedAt: null as number | null,
  falling: 0,
  shot: 0,
}

/** Written by level 6's catch (`biomes/gym/TheCatch.tsx`, #1393) when the e2e flag is on; read through `theCatch()`. */
export const e2eCatch = {
  mounted: false,
  /** The level seconds the climber peeled off and was caught (null until then), and where the catch is now. */
  fellAt: null as number | null,
  caughtAt: null as number | null,
  stage: 'waiting' as 'waiting' | 'falling' | 'caught' | 'lowered',
}

/** Written by level 8's sluice gate and shrine (`biomes/jungle/SluiceShrine.tsx`, #1416) when the e2e flag is on; read through `sluice()`. */
export const e2eSluice = {
  mounted: false,
  /** The glyph's hits so far and the hits that shut the gate; when it shut (level seconds) and how far the sheet has run dry. */
  hits: 0,
  hitsToShut: 0,
  shutAt: null as number | null,
  dryFront: 0,
  /** The level seconds the sheet is all dry and the masks may wake (`shutAt` + `DRY_S`), or null before the gate shuts. */
  dryAt: null as number | null,
  /** Whether the shrine's masks are live, how many were shot, and splashes through the curtain this run. */
  masksLive: false,
  masksShot: 0,
  splashes: 0,
  /** The glyph's centre (where it is shot), set on mount and moved as the slab drops (#2080). */
  glyph: null as THREE.Vector3 | null,
}

/** The world's champion (`canvas/ChampionFight.tsx`, #2648): its fight as it runs, null on a level without one; read through `champion()`. */
export const e2eChampion = { state: null as ChampionState | null }

/** Written by level 10's Singing Geode (`biomes/mine/SingingGeode.tsx`, #1413) when the e2e flag is on; read through `geode()`. */
export const e2eGeode = {
  mounted: false,
  /** The level seconds its crystal sang, or null. */
  sangAt: null as number | null,
  /** Its crystal's hit point (where it is shot), set on mount. */
  at: null as THREE.Vector3 | null,
}

/**
 * Level 10's roosts (#1610, #1994), written under the e2e flag: `seats` by `Bat.tsx` (the mesh each roosting bat is drawn through, whose world matrix the wing
 * shader reads the fold from). Read through `roosts()`.
 */
export const e2eRoosts = {
  seats: new Map<RoostBat, THREE.Object3D>(),
}

/** Written by `shared/ParticleField.tsx` when the e2e flag is on; read through `particles()`. */
export const e2eParticles = { mounted: false, points: 0, boostPoints: 0, boost: 0 }

/** Written by `canvas/LevelScene.tsx` when the e2e flag is on: the running level's v2 ride beats (its ride is in its world's chunk, #960); read through `rideBeats()`. */
export const e2eRide: { beats: readonly RideBeat[] } = { beats: [] }

/** Written by `track/MirrorMaze.tsx` when the e2e flag is on (#1369): whether each panel is shattered, the reflections drawn this frame. */
export const e2eMirrors = { shattered: [] as readonly boolean[], reflections: 0 }

/** Set by the hook's `setExtraWorlds` (#1191): stand-in worlds the level select adds past the last (`withPreviewWorlds`), read as it opens. */
export const e2eLevelSelect = { extraWorlds: 0 }

/** Written by `combat/pickups/Pickups.tsx` when the e2e flag is on; read through `pickups()`. */
export const e2ePickups: { list: readonly LivePickup[] } = { list: [] }

/** Written by `track/TrackSwitch.tsx` when the e2e flag is on; read through `trackSwitch()`. */
export const e2eSwitch: {
  state: { pose: SwitchPose; main: TrackCurve; junction: Junction; open: () => boolean } | null
} = { state: null }

/**
 * Flash Freeze (#1381), this run: statues left by kills, shot to pieces, and the player mode's shots that ice stopped short
 * of the enemy it aimed at. Written by `entities/enemies/iceStatue.ts` and the e2e player; reset with the run tally; read
 * through `sight()`. `standing` holds the statues up now, which `sight()` neither counts nor treats as cover: the enemy
 * behind one is a shot away, the shot that shatters it.
 */
export const e2eFreeze = { statues: 0, shatters: 0, blocked: 0, standing: new Set<THREE.Object3D>() }

/** The level's intro tour as built and the ride's direction at its seat (`CoasterCamera.tsx`), for `introSweep()`. */
export const e2eTour = { current: null as IntroTour | null, seatDir: new THREE.Vector3() }

/** The encore (#2686): prizes up now, null while none is on. */
export const e2eEncore = { up: null as number | null }

/** Written by `effects/ParticleExplosion.tsx` when the e2e flag is on; read through `deaths()`. */
export const e2eDeaths = {
  mounted: false,
  spawned: 0,
  live: 0,
  /** Pool meshes disposed since the page loaded: none while a run moves from world to world (#2395). */
  disposed: 0,
  lastStyle: null as DeathStyle | null,
  /** The newest enemy kill's burst (`emitKill`): ambient bursts (a repair drone's weld sparks) don't overwrite it (#1905). */
  killStyle: null as DeathStyle | null,
  hasLast: false,
  last: new THREE.Vector3(),
}

/** The puffs of shots that missed (#2647) since the page loaded, kept out of `e2eDeaths`; read through `misses()`. */
export const e2eMisses = { puffs: 0, last: new THREE.Vector3() }

/** Written by BossSpawner / BossBase when the e2e flag is on; read through `boss()`. */
export const e2eBoss: {
  /** The run `summonBoss()` was called in, until that run's BossSpawner takes it. */
  summon: number | null
  stage: E2EBossStage
  /** Its tell has run a frame (BossBase): a summoned boss stays `incoming` until then. */
  told: boolean
  /** The bus event its tell sends (`BossSpec.tell.event`), set by BossSpawner. */
  tellEvent: string | null
  handle: { body: THREE.Object3D; parts: ReadonlyMap<string, THREE.Object3D>; state: () => BossState } | null
  /** World positions of its live projectiles, set by a boss that throws them. */
  projectiles: (() => readonly THREE.Vector3[]) | null
  /** The car of the train it stands on (0 the front car), for a boss that boards it (the Yeti, #1385); null off the train. */
  aboard: number | null
  /** How far up the frame its crown stands (NDC, over 1 cut off by the top edge), for a boss that keeps itself whole in frame (the Yeti, #2172). */
  crown: number | null
} = { summon: null, stage: 'none', told: false, tellEvent: null, handle: null, projectiles: null, aboard: null, crown: null }

export const isBossId = (id: string) => id.startsWith('boss:')

/** Target id prefix of a boss's projectiles: not `boss:`, so `bossHit` leaves them and they are shot like enemies. */
export const BOSS_PROJECTILE_PREFIX = 'boss-projectile:'
