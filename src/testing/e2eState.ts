/**
 * The e2e flag and the counters the game writes for the test hook (`e2eHook.tsx`), in the startup JS.
 *
 * Game modules import from here, never from `e2eHook.tsx`: the hook itself (`window.__SC_TEST__`, its readers, the
 * frame probe) is a lazy chunk `main.tsx` loads only under `?e2e=1` (#1113), so players never download it. Every
 * writer here is a no-op when the flag is off: the counters start empty, and `e2eDefaults.ts`, in the hook's chunk, fills them.
 */
import * as THREE from 'three'
import type { Roost } from '@/entities/enemies/batRoost'
import type { ArcTable } from '@/track/arcLength'
import { gameTime } from '@/core/gameClock'
import type { E2EState, E2EWriters } from './e2eDefaults'
import type { SCTestApi } from './e2eHook'

declare global {
  interface Window {
    __SC_TEST__?: SCTestApi
  }
}

export const isE2E =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('e2e')

export type E2EBossStage = 'none' | 'waiting' | 'incoming' | 'active' | 'defeated' | 'done'

/** The writers' bodies, filled by `e2eDefaults.ts` under the flag, so players download only the calls. */
export const e2eWriters = {} as E2EWriters
const writer = <K extends keyof E2EWriters>(name: K) => (...args: Parameters<E2EWriters[K]>): void => {
  // TypeScript can't pair a generic key's arguments with its function.
  if (isE2E) (e2eWriters[name] as (...args: Parameters<E2EWriters[K]>) => unknown)(...args)
}
export const registerE2EEnemy = writer('enemy')
export const unregisterE2EEnemy = writer('enemyGone')
/** An enemy gone unscored (`onEscape`: one that slipped away, a climber topped out): a miss, kept in the kill count's total (#2101). */
export const recordE2EEscape = writer('escape')
export const recordE2EOvergrowth = writer('overgrowth')
/** A lava bomb shot in the air: its kills (their points are the tally's `bonus`). */
export const recordAirburst = writer('airburst')
/** How a drake's catch of a lava bomb went. */
export const recordDrakeCatch = writer('drakeCatch')
export const recordE2EJellyCharge = writer('jellyCharge')
/** A jelly left charged bursts: no shot lands on that frame, so the run's tally takes the kill here. */
export const recordE2EJellyLeft = writer('jellyLeft')
export const recordE2EGolemFeed = writer('golemFeed')
export const recordE2ESquads = writer('squads')
export const recordE2ESpawns = writer('spawns')
export const registerE2EWaves = writer('waves')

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
export const runTally = {} as E2EState['runTally']

/**
 * Test hook (`__SC_TEST__.belayHunting`, the smoke's ride): false and no pest claims a climber (`combat/belayBoard.ts`), so one
 * stays on its wall to be checked. Here, not in the board, so the board stays in the gym's world chunk (#1682).
 */
export const belayHunting = { on: true }

/** The level timer's elapsed seconds, reported by GameTimer every playing frame (for `stopAtLevelTime`). */
export let e2eLevelTime = 0
export let e2ePace = 1
export function noteE2ELevelTime(seconds: number, pace: number) {
  if (!isE2E) return
  e2eLevelTime = seconds
  e2ePace = pace
}

/** Level time for a playing frame of `delta` seconds: the frame time, unless a test set `timerStep` / `timerStepMax` / `stopAtLevelTime`. */
export const levelTimeStep = (delta: number): number => (isE2E ? e2eWriters.levelTimeStep(delta) : delta)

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
export const e2eRideSeconds = (delta: number): number | null => (isE2E ? e2eWriters.rideSeconds(delta) : null)

/** Idle ms before the title's attract mode: `idleMs` in the game, the test's `titleAttractIdleMs` under e2e (null: never). */
export function e2eAttractIdleMs(idleMs: number): number | null {
  return isE2E ? (window.__SC_TEST__?.titleAttractIdleMs ?? null) : idleMs
}

/** The title camera's time when a test holds it (`titleTime`), else null. */
export function e2eTitleTime(): number | null {
  return isE2E ? (window.__SC_TEST__?.titleTime ?? null) : null
}

/** The mounted spawner's wave schedule. */
export interface WaveProbe {
  levelTime: number
  due: number | null
  lastTick: number | null
  /** Level 10's roosts by wave index, and the track table their caps index (#1994). */
  roosts: Map<number, Roost>
  table: ArcTable | null
}

/** Written by BulletPool every playing frame when the e2e flag is on; read through `bullets()`. */
export const e2eBullets = {} as E2EState['e2eBullets']

/** Written by `effects/Fireworks.tsx` when the e2e flag is on; read through `fireworks()`. */
export const e2eFireworks = {} as E2EState['e2eFireworks']

/**
 * Written by level 3's Free the Whale (`biomes/ocean/NettedWhale.tsx`, #1380) and the Kraken's ram (`Kraken.tsx`, #1486:
 * `rammed` once it lands, `ramHeld` while it holds the eye open) when the e2e flag is on; read through `whaleRescue()`.
 */
export const e2eWhale = {} as E2EState['e2eWhale']

/**
 * Level 4's Mammoth (`biomes/arctic/Mammoth.tsx`, #1383) sets `window.__scMammoth` to this on mount when the e2e flag is on, and `mammoth()`
 * reads it: a window property rather than a module value, so the shared chunk (the shared JS budget) carries none of it.
 */
export interface E2EMammothState {
  run: { state: { hits: number; freedAt: number | null }; pose: { scale: number; running: boolean }; flung: number }
  root: { current: THREE.Group | null }
}

/** Written by level 1's High Striker (`biomes/themePark/HighStriker.tsx`, #1368) when the e2e flag is on; read through `striker()`. */
export const e2eStriker = {} as E2EState['e2eStriker']

/** Level 7's Big Screen (`biomes/city/BigScreen.tsx`, #1409) sets this while mounted under the e2e flag; `bigScreen()` calls it. A probe, not fields, to keep the shared chunk small. */
export const e2eBigScreen = {} as E2EState['e2eBigScreen']

/**
 * Written by level 7's Grid Down (`biomes/city/GridDown.tsx`, #1406) when the e2e flag is on; read through `grid()`: the
 * city (null unless mounted) whose blocks `litShare` counts, how far the run's light has gone dark (`DUSK`), the arc's flash, and whether the
 * boss has fallen and the power is coming back.
 */
export const e2eGrid = {} as E2EState['e2eGrid']

/** Written by level 8's rope bridge (`biomes/jungle/RopeBridge.tsx`, #1417) and its riders when the e2e flag is on; read through `bridge()`. */
export const e2eBridge = {} as E2EState['e2eBridge']

/** Written by level 9's moorings (`biomes/sky/Moorings.tsx`, #1399) when the e2e flag is on; read through `moorings()`. */
export const e2eMoorings = {} as E2EState['e2eMoorings']

/** Written by level 6's catch (`biomes/gym/TheCatch.tsx`, #1393) when the e2e flag is on; read through `theCatch()`. */
export const e2eCatch = {} as E2EState['e2eCatch']

/** Written by level 8's sluice gate and shrine (`biomes/jungle/SluiceShrine.tsx`, #1416) when the e2e flag is on; read through `sluice()`. */
export const e2eSluice = {} as E2EState['e2eSluice']

/** The world's champion (`canvas/ChampionFight.tsx`, #2648): its fight as it runs, null on a level without one; read through `champion()`. */
export const e2eChampion = {} as E2EState['e2eChampion']

/** Written by level 10's Singing Geode (`biomes/mine/SingingGeode.tsx`, #1413) when the e2e flag is on; read through `geode()`. */
export const e2eGeode = {} as E2EState['e2eGeode']

/**
 * Level 10's roosts (#1610, #1994), written under the e2e flag: `seats` by `Bat.tsx` (the mesh each roosting bat is drawn through, whose world matrix the wing
 * shader reads the fold from). Read through `roosts()`.
 */
export const e2eRoosts = {} as E2EState['e2eRoosts']

/** Written by `shared/ParticleField.tsx` when the e2e flag is on; read through `particles()`. */
export const e2eParticles = {} as E2EState['e2eParticles']

/** Written by `canvas/LevelScene.tsx` when the e2e flag is on: the running level's v2 ride beats (its ride is in its world's chunk, #960); read through `rideBeats()`. */
export const e2eRide = {} as E2EState['e2eRide']

/** Written by `track/MirrorMaze.tsx` when the e2e flag is on (#1369): whether each panel is shattered, the reflections drawn this frame. */
export const e2eMirrors = {} as E2EState['e2eMirrors']

/** Set by the hook's `setExtraWorlds` (#1191): stand-in worlds the level select adds past the last (`withPreviewWorlds`), read as it opens. */
export const e2eLevelSelect = {} as E2EState['e2eLevelSelect']

/** Written by `combat/pickups/Pickups.tsx` when the e2e flag is on; read through `pickups()`. */
export const e2ePickups = {} as E2EState['e2ePickups']

/** Written by `track/TrackSwitch.tsx` when the e2e flag is on; read through `trackSwitch()`. */
export const e2eSwitch = {} as E2EState['e2eSwitch']

/**
 * Flash Freeze (#1381), this run: statues left by kills, shot to pieces, and the player mode's shots that ice stopped short
 * of the enemy it aimed at. Written by `entities/enemies/iceStatue.ts` and the e2e player; reset with the run tally; read
 * through `sight()`. `standing` holds the statues up now, which `sight()` neither counts nor treats as cover: the enemy
 * behind one is a shot away, the shot that shatters it.
 */
export const e2eFreeze = {} as E2EState['e2eFreeze']

/** The level's intro tour as built and the ride's direction at its seat (`CoasterCamera.tsx`), for `introSweep()`. */
export const e2eTour = {} as E2EState['e2eTour']

/** The encore (#2686): prizes up now, null while none is on. */
export const e2eEncore = {} as E2EState['e2eEncore']

/** Written by `effects/ParticleExplosion.tsx` when the e2e flag is on; read through `deaths()`. */
export const e2eDeaths = {} as E2EState['e2eDeaths']

/** The puffs of shots that missed (#2647) since the page loaded, kept out of `e2eDeaths`; read through `misses()`. */
export const e2eMisses = {} as E2EState['e2eMisses']

/** Written by BossSpawner / BossBase when the e2e flag is on; read through `boss()`. */
export const e2eBoss = {} as E2EState['e2eBoss']

export const isBossId = (id: string) => id.startsWith('boss:')

/** Target id prefix of a boss's projectiles: not `boss:`, so `bossHit` leaves them and they are shot like enemies. */
export const BOSS_PROJECTILE_PREFIX = 'boss-projectile:'
