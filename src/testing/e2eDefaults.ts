/**
 * What the counters in `e2eState.ts` start as. In the hook's chunk, which `main.tsx` loads before React mounts and only under
 * `?e2e=1`, so players never download it (#3328): without the flag the counters are empty objects nobody writes or reads.
 */
import * as THREE from 'three'
import { RUN_SECONDS } from '@/levels/pacing'
import { useGameStore } from '@/store/useGameStore'
import { withPreviewWorlds } from './previewWorlds'
import { hashString } from '@/utils/rng'
import type { EnemyType, LevelConfig, RideBeat } from '@/types/level'
import type { LivePickup } from '@/combat/pickups/Pickups'
import type { Junction, SwitchPose } from '@/track/mechanics'
import type { TrackCurve } from '@/track/curves/TrackCurve'
import type { E2EBigScreen } from './hooks/bigScreen'
import type { BossState } from '@/entities/bosses/bossModel'
import type { RoostBat } from '@/entities/enemies/batRoost'
import type { DeathStyle } from '@/effects/deathStyles'
import type { IntroTour } from '@/track/introTour'
import type { ChampionState } from '@/levels/environments/shared/champion'
import type { Squad } from '@/entities/spawning/surveillance'
import {
  runTally, e2eBullets, e2eFireworks, e2eWhale, e2eStriker, e2eBigScreen, e2eGrid, e2eBridge, e2eMoorings, e2eCatch, e2eSluice, e2eChampion, e2eGeode, e2eRoosts, e2eParticles, e2eRide, e2eMirrors, e2eLevelSelect, e2ePickups, e2eSwitch, e2eFreeze, e2eTour, e2eEncore, e2eDeaths, e2eMisses, e2eBoss, type E2EBossStage, e2eLevelTime, e2ePace, e2eWriters, isBossId, type WaveProbe,
} from './e2eState'

const defaults = {
  runTally: { spawned: new Set<string>(), killed: new Set<string>(), escaped: new Set<string>(), basePoints: 0, midPop: 0, airbursts: [] as number[], tricks: [] as { call: string; at: number }[], drakeCatches: [] as string[], scoreBy: {} as Record<string, number> },
  e2eBullets: {
    drawn: 0,
    screenFrac: 0,
    maxScreenFrac: 0,
    hasNewest: false,
    newest: new THREE.Vector3(),
  },
  e2eFireworks: {
    mounted: false,
    launched: 0,
    bursts: 0,
    rocketsLive: 0,
    burstsLive: 0,
    hasLast: false,
    last: new THREE.Vector3(),
  },
  e2eWhale: { mounted: false, shot: 0, floats: 0, freed: false, rammed: false, ramHeld: false },
  e2eStriker: {
    run: null as { striker: { rungAt: number | null }; shells: readonly { state: string }[] } | null,
    /** The puck's height in notches now. */
    notches: () => 0,
    /** Shells shot and burst unshot at their apex; fizzled: launches the bell wasn't rung for. */
    shot: 0,
    burst: 0,
    fizzled: 0,
  },
  e2eBigScreen: { read: null } as { read: (() => E2EBigScreen) | null },
  e2eGrid: {
    city: null as { litAt: (x: number, z: number) => number; pitch: number; reach: number } | null,
    dusk: 0,
    flash: 0,
    relit: false,
    districts: 0,
  },
  e2eBridge: {
    mounted: false,
    /** Ropes cut (two let it go), the level second it let go or null, and its riders cut loose and gone off the near end. */
    cuts: 0,
    cutAt: null as number | null,
    fell: 0,
    escaped: 0,
  },
  e2eMoorings: {
    mounted: false,
    /** Lines cut, the level second the ship was released (null while moored), crates falling now and crates shot. */
    cut: 0,
    releasedAt: null as number | null,
    falling: 0,
    shot: 0,
  },
  e2eCatch: {
    mounted: false,
    /** The level seconds the climber peeled off and was caught (null until then), and where the catch is now. */
    fellAt: null as number | null,
    caughtAt: null as number | null,
    stage: 'waiting' as 'waiting' | 'falling' | 'caught' | 'lowered',
  },
  e2eSluice: {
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
  },
  e2eChampion: { state: null as ChampionState | null },
  e2eGeode: {
    mounted: false,
    /** The level seconds its crystal sang, or null. */
    sangAt: null as number | null,
    /** Its crystal's hit point (where it is shot), set on mount. */
    at: null as THREE.Vector3 | null,
  },
  e2eRoosts: {
    seats: new Map<RoostBat, THREE.Object3D>(),
  },
  e2eParticles: { mounted: false, points: 0, boostPoints: 0, boost: 0 },
  e2eRide: { beats: [] } as { beats: readonly RideBeat[] },
  e2eMirrors: { shattered: [] as readonly boolean[], reflections: 0 },
  e2eLevelSelect: {
    extraWorlds: 0,
    worlds: (levels: readonly LevelConfig[]): readonly LevelConfig[] => withPreviewWorlds(levels, e2eLevelSelect.extraWorlds),
  },
  e2ePickups: { list: [] } as { list: readonly LivePickup[] },
  e2eSwitch: { state: null } as {
    state: { pose: SwitchPose; main: TrackCurve; junction: Junction; open: () => boolean } | null
  },
  e2eFreeze: { statues: 0, shatters: 0, blocked: 0, standing: new Set<THREE.Object3D>() },
  e2eTour: { current: null as IntroTour | null, seatDir: new THREE.Vector3() },
  e2eEncore: { up: null as number | null },
  e2eDeaths: {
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
  },
  e2eMisses: { puffs: 0, last: new THREE.Vector3() },
  e2eBoss: { summon: null, stage: 'none', told: false, tellEvent: null, handle: null, projectiles: null, aboard: null, crown: null } as {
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
  },
}
export type E2EState = typeof defaults

/** By name: a namespace import of `e2eState` would ship a table of its every export. */
const counters = { runTally, e2eBullets, e2eFireworks, e2eWhale, e2eStriker, e2eBigScreen, e2eGrid, e2eBridge, e2eMoorings, e2eCatch, e2eSluice, e2eChampion, e2eGeode, e2eRoosts, e2eParticles, e2eRide, e2eMirrors, e2eLevelSelect, e2ePickups, e2eSwitch, e2eFreeze, e2eTour, e2eEncore, e2eDeaths, e2eMisses, e2eBoss }
for (const key of Object.keys(defaults) as (keyof E2EState)[]) Object.assign(counters[key], defaults[key])

/**
 * Live enemy objects, registered by EnemyBase only when the e2e flag is on. `bonus` is the hidden golden target (#1304),
 * no enemy; `scale` the enemy drawn at that share of its type's size (`EnemyProps.scale`); `colour` a wave balloon's (#1367).
 */
export const enemyRegistry = new Map<string, { type: E2EEnemyType; object: THREE.Object3D; scale: number; colour?: number }>()
export type E2EEnemyType = EnemyType | 'goldenBalloon' | 'bonus'
export const countsInTally = (id: string) => {
  const type = enemyRegistry.get(id)?.type
  return !id.startsWith('bystander-') && !isBossId(id) && type !== 'goldenBalloon' && type !== 'bonus'
}

/** This run's creepers (#1415, level 8's Overgrowth): grown across the rails, cut at the knot, torn through by the car. */
export const overgrowthTally = { grown: 0, cut: 0, snagged: 0 }

/** Charge the Jelly (#1374), written by `Jellyfish.tsx` when the e2e flag is on: each live jelly's charge, and this run's charging hits, full-charge pops and jellies left charged that burst (#3070). */
export const e2eJellies = { charge: new Map<string, number>(), charges: 0, pops: 0, left: 0 }

/** This run's lava golems fed by fire imps (#1611): each golem's feeds, by id. */
export const e2eGolemFeeds = new Map<string, number>()

/** This run's drone squads with a spotter (#1404, Spotted!), by wave index: set by EnemySpawner as it builds them, read by `runTally()`. */
export const e2eSquads = new Map<number, Squad>()

/** Hash of the current run's spawn positions (all waves + golden balloons), set by EnemySpawner. */
export let spawnDigest: string | null = null
/** The mounted spawner's wave schedule, set by EnemySpawner. */
export let waveProbe: (() => WaveProbe) | null = null

/** This frame's step under `stopAtLevelTime`, worked out once: the timer and the ride read the same one whichever runs first. */
const stopStep = { frame: NaN, delta: NaN, step: 0 }
// A hair past the stop, so the timer's remaining seconds round down to the stop's whole second.
const STOP_EPSILON = 1e-6

const writers = {
  // What one world reports (#3328): its chunk ships only the call.
  sluice(run: object, dryFront: number, dryAt: number | null, masksLive: boolean, masksShot: number) {
    Object.assign(e2eSluice, run, { dryFront, dryAt, masksLive, masksShot })
  },
  sluiceMounted(hitsToShut: number, glyph: typeof e2eSluice.glyph) {
    Object.assign(e2eSluice, { mounted: true, hitsToShut, glyph })
  },
  bridgeMounted() {
    Object.assign(e2eBridge, { mounted: true, cuts: 0, cutAt: null, fell: 0, escaped: 0 })
  },
  moorings(run: { cut: readonly boolean[]; releasedAt: number | null }, crates: readonly { leftAt: number }[], falling: number) {
    Object.assign(e2eMoorings, { cut: run.cut.filter(Boolean).length, releasedAt: run.releasedAt, falling, shot: crates.filter((c) => c.leftAt < 0).length })
  },
  /** The Storm Roc's live bolts, and the rock it carries while that can be shot. */
  rocShots(pool: readonly { live: boolean; pos: THREE.Vector3 }[], rock: () => THREE.Vector3 | null) {
    e2eBoss.projectiles = () => {
      const live = pool.filter((b) => b.live).map((b) => b.pos)
      const mid = rock()
      return mid ? [...live, mid] : live
    }
  },
  grid(dusk: number, flash: number, relit: boolean, districts: number) {
    Object.assign(e2eGrid, { dusk, flash, relit, districts })
  },
  geodeMounted(at: NonNullable<typeof e2eGeode.at>) {
    Object.assign(e2eGeode, { mounted: true, sangAt: null, at })
  },
  geodeSang() {
    e2eGeode.sangAt = RUN_SECONDS - useGameStore.getState().timeRemaining
  },
  enemy(id: string, type: E2EEnemyType, object: THREE.Object3D, scale = 1, colour?: number) {
    enemyRegistry.set(id, { type, object, scale, colour })
    if (countsInTally(id)) runTally.spawned.add(id)
  },
  enemyGone(id: string) {
    enemyRegistry.delete(id)
    e2eJellies.charge.delete(id)
  },
  escape(id: string) { runTally.escaped.add(id) },
  overgrowth(kind: keyof typeof overgrowthTally) { overgrowthTally[kind]++ },
  airburst(kills: number) { runTally.airbursts.push(kills) },
  drakeCatch(how: string) { runTally.drakeCatches.push(how) },
  jellyCharge(id: string, charge: number, popped: boolean) {
    if (popped) {
      e2eJellies.pops++
      e2eJellies.charge.delete(id)
    } else {
      e2eJellies.charges++
      e2eJellies.charge.set(id, charge)
    }
  },
  jellyLeft(id: string) {
    e2eJellies.left++
    e2eJellies.charge.delete(id)
    if (countsInTally(id)) runTally.killed.add(id)
  },
  golemFeed(id: string, feeds: number) { e2eGolemFeeds.set(id, feeds) },
  squads(squads: ReadonlyMap<number, Squad>) {
    e2eSquads.clear()
    for (const [wave, squad] of squads) e2eSquads.set(wave, squad)
  },
  spawns(positions: readonly { x: number; y: number; z: number }[]) {
    const text = positions.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join(';')
    spawnDigest = `${positions.length}:${hashString(text).toString(16)}`
  },
  waves(probe: typeof waveProbe) { waveProbe = probe },
  levelTimeStep(delta: number): number {
    const api = window.__SC_TEST__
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
  },
  rideSeconds(delta: number): number | null {
    const rate = window.__SC_TEST__?.rideRate
    return rate == null ? null : writers.levelTimeStep(delta) * rate
  },
}
export type E2EWriters = typeof writers
Object.assign(e2eWriters, writers)

/** Empties the run's tallies. Called by `startLevel` and `restartLevel`. */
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
