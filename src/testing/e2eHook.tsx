/**
 * Test hook for automated smoke tests and agent playtests.
 *
 * Only active when the page is loaded with `?e2e=1`. It exposes a small
 * read/write surface on `window.__SC_TEST__` so a headless browser can:
 *   - jump straight into any level (skipping title / level select / audio unlock)
 *   - confirm the render loop is advancing (frame counter)
 *   - read basic renderer stats (draw calls, triangles) as a perf signal
 *   - list on-screen enemies with their projected size (readability checks)
 *   - freeze game time so a screenshot matches a query (setTimeScale)
 *   - play: autoFire at the nearest visible enemy, killNearest(n) for
 *     deterministic combat screenshots (fires one real shot, then resolves the
 *     hits through the bullet pool's own processHit path), endLevel() to reach
 *     the results screen (shareText(worldRank?) for what its share menu's Copy link copies, scoreCard(size) for its share image), stats() for score / kills / combo (tier, frenzy slow-mo) / shots / hits,
 *     primeCombo(n) to set up a long chain,
 *     enemyScreenPoints(n) to drive real pointer / touch input at enemies
 *   - count fire / hit / kill events, camera translation / trauma rotation and
 *     the weapon view-model's on-screen box (hit feedback checks)
 *   - read audio state (live SFX node count, slow-mo music duck, music crossfade buses, sounds dropped by a
 *     caught audio error: `dropped` / `lastDrop`), stress it (audioBurst: rapid SFX, every kill tier past the
 *     throttles) and render it offline
 *   - read the camera pose (title fly-by), shader program count and longest frame (first-shot hitch)
 *   - read startup timings (initTimings)
 *   - summon the level's boss now, read it (hp, exposed weak points, on-screen box) and hit it through processHit
 *   - read the graphics quality, its preset and the adaptive dpr steps
 *
 * A lazy chunk, never in the startup JS (#1113): `main.tsx` imports it only under `?e2e=1` and installs the API
 * before React mounts, and GameCanvas lazy-loads <E2EFrameProbe> under the same flag. The flag and the counters the
 * game writes live in `e2eState.ts`; game modules import those, never this file.
 */
import { useEffect } from 'react'
import { dailyKey, dailyLevel, dailySeed, type DailyStreak } from '@/levels/daily'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { medalRun, useGameStore } from '@/store/useGameStore'
import type { RideVariant, RunMode } from '@/types/game'
import { tourStages } from '@/levels/grandTour'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import { callIndexAt } from '@/levels/barkerCall'
import { bendAt, readsTheWind } from '@/combat/crosswind'
import { projectLead } from '@/combat/AimSystem'
import { windNow } from '@/combat/crosswind.hot'
import { FULL_CHARGE } from '@/levels/jellyCharge'
import { BALLOON_COLOR_NAMES } from '@/entities/enemies/enemyPalette'
import { eventBus } from '@/core/EventBus'
import { ENEMY_SILHOUETTE, REFERENCE_VIEWPORT_H, projectedPx } from '@/entities/enemies/enemyReadability'
import type { EnemyWave, RideBeat } from '@/types/level'
import { levelWeather, WEATHER_LOOKS, weatherSeconds } from '@/levels/environments/shared/weatherPulse'
import type { GamePhase, LeaderboardEntry, ScoreEntry } from '@/types/game'
import { getCollisionTargets, isEnemyTarget, processHit, type CollisionTarget } from '@/combat/CollisionManager'
import { nearestIceOnSegment } from '@/combat/projectiles/bulletMotion.hot'
import { fireAtNDC, showShotAtNDC } from '@/combat/useShooting'
import { gameTime } from '@/core/gameClock'
import { startupTimings, type StartupPhase } from '@/core/startupMarks'
import { useSettingsStore } from '@/store/useSettingsStore'
import { qualityProfile, type GraphicsQuality, type QualityProfile } from '@/canvas/graphicsQuality'
import { getAdaptiveSteps } from '@/canvas/useRenderBudget'
import { COMBO_TIERS, TOP_TIER, comboMultiplier } from '@/combat/comboTiers'
import { setTimeScaleOverride } from '@/combat/slowMo.hot'
import { INTRO_HANDOFF_SECONDS, INTRO_SECONDS } from '@/core/introShot'
import { getPointerState } from '@/input/pointerInput'
import { audioContext, initAudio, isAudioReady, isMusicDucked, isPauseMixOn } from '@/audio/AudioEngine'
import { loadArcade, sfx, type VoiceStats } from '@/audio/sfx'
import { droppedSounds } from '@/audio/soundGuard'
import { musicState, type MusicFade } from '@/audio/musicBus'
import { scrimPlayer } from '@/audio/musicEngine'
import type { AudioRenderRequest, AudioRenderResult } from './audioRender'
import { currentPhase, exposedWeakPoints, hpFraction, weakPointHp } from '@/entities/bosses/bossModel'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { clipboardText, sharePayload } from '@/ui/share'
import { setOnlineEndpointOverride } from '@/app/onlineLeaderboard'
import { scoreCardFileName, scoreCardRun, type CardSize } from '@/ui/scoreCard'
import { renderScoreCard } from '@/ui/scoreCardImage'
import { photoPose } from '@/canvas/ridePhotoPose.hot'
import { killCamStats } from '@/canvas/killCam'
import { activeWeapon, pickupRemaining } from '@/combat/weapons/weaponTypes'
import { rideProgress } from '@/track/rideProgress.hot'
import { OVERGROWTH_EVENT } from '@/levels/scoring'
import { rideDragLost } from '@/track/rideDrag.hot'
import { breakSpanAt } from '@/track/trackBreaks.hot'
import { WAVE_TELL_SECONDS } from '@/entities/spawning/waveSchedule'
import { RIG_MAX_PITCH_DEG, RIG_MAX_ROLL_DEG } from '@/track/cameraRig.hot'
import { STREAK_SPEED_THRESHOLD } from '@/track/windStreaks'
import { MAX_FOV_KICK_DEG } from '@/track/cameraFov.hot'
import { programsAfterWarmup } from '@/core/hitchLog'
import { collectOccluders, countSight, drawnCentre, judgeTarget, largestCluster, type SightCounts, type SightTarget, type SightVerdict } from './lineOfSight'
import { TOUCH_ASSIST_RADIUS_PX } from '@/combat/aimAssist'
import type { EnemyKilledEvent } from '@/combat/hitFeedback'
import { LONG_FRAME_MS } from '@/telemetry/telemetryReport'
import { bystanderCount } from '@/combat/bystanders'
import { belayHunting } from '@/combat/belayBoard'
import { BYSTANDER_PENALTY, GOLDEN_TARGET_ID, SHRINE_MASK, SLUICE_GLYPH_ID } from '@/levels/scoring'
import { RING_NOTCHES, SHELL_ID_PREFIX, STRIKER_PAD_ID } from '@/levels/environments/biomes/themePark/ringTheBell'
import {
  BOSS_PROJECTILE_PREFIX,
  countsInTally,
  e2eBoss,
  e2eBullets,
  e2eDeaths,
  e2eBigScreen,
  e2eFreeze,
  e2eFireworks,
  e2eGrid,
  e2eJellies,
  e2eGolemFeeds,
  e2eLevelSelect,
  e2eLevelTime,
  e2eParticles,
  e2ePickups,
  e2eRide,
  e2eStriker,
  e2eBridge,
  e2eWhale,
  e2eMoorings,
  e2eSluice,
  e2eSwitch,
  enemyRegistry,
  isBossId,
  isE2E,
  overgrowthTally,
  e2eMirrors,
  resetRunTally,
  runTally,
  e2eSquads,
  spawnDigest,
  waveProbe,
  type E2EBossStage,
  type E2EMammothState,
  type WaveProbe,
} from './e2eState'

/** `CRATE_ID_PREFIX` and `SHACKLE_ID_PREFIX` of `biomes/sky/airshipRelease.ts`, spelled out like `ICE_BLOCK_ID` below: importing them made that module a shared chunk (`airshipRelease.test.ts` pins them equal). */
const CRATE_ID_PREFIX = 'cargo-crate-'
const SHACKLE_ID_PREFIX = 'mooring-shackle-'

/** `ICE_BLOCK_ID` of `biomes/arctic/mammoth.ts`, spelled out: importing it would pull that module into a shared chunk (`mammoth.test.ts` pins them equal). */
const ICE_BLOCK_ID = 'mammoth-ice'

/**
 * `?e2e=1&gpuSync=1` (#608): each frame first waits for the GPU to finish the one before. Headless Chromium's old
 * headless mode (CI's headless shell) runs the page's frames far ahead of SwiftShader, queueing seconds of GL work,
 * and every screenshot waits for that queue to drain: 8-20 s a shot on the title, a minute more on the ui shard.
 */
const gpuSync = isE2E && new URLSearchParams(window.location.search).has('gpuSync')
const SYNC_PIXEL = new Uint8Array(4)

/** Blocks until the GPU has run every command sent so far (a readPixels from the default framebuffer). */
function waitForGpu(gl: THREE.WebGLRenderer) {
  const target = gl.getRenderTarget()
  gl.setRenderTarget(null)
  const ctx = gl.getContext()
  ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, SYNC_PIXEL)
  gl.setRenderTarget(target)
}

/** A level's weather pulse as `levels()` lists it: its kind, the level time its wave arrives, how long it lasts and the seconds from its wave to its height. */
export interface E2ELevelWeather {
  kind: string
  at: number
  seconds: number
  peak: number
}

function e2eWeather(waves: readonly EnemyWave[]): E2ELevelWeather | null {
  const weather = levelWeather(waves)
  return weather && { kind: weather.kind, at: weather.wave.spawnDelay ?? 0, seconds: weatherSeconds(weather.kind), peak: WEATHER_LOOKS[weather.kind].pulse.riseS }
}

export interface RideFeel {
  launch: number
  dip: number
  airtime: number
  lift: number
  rumble: number
}

export interface SCTestApi {
  frames: number
  /** Rolling average frame time in ms (last ~120 frames). */
  avgFrameMs: number
  /** Longest frame in ms since a test last set this to 0 (first-shot hitch check, the throttled ride). */
  maxFrameMs: number
  /** Frames of telemetry's `LONG_FRAME_MS` (100) or more since a test last set this to 0 (the throttled ride, #536). */
  longFrames: number
  /** Shader programs the renderer has compiled so far (a rise mid-play is a compile hitch). */
  programs: () => number
  /**
   * Every frame since the level's warm-up finished that compiled programs past its count (#536): a shader
   * the warm-up missed. Cleared when a level's warm-up starts.
   */
  programGrowth: ProgramGrowth[]
  /** The renderer's live GPU textures (render targets included) and geometries (`renderer.info.memory`). */
  gpuMemory: () => { textures: number; geometries: number }
  /** Active camera's world position and unit view direction (title fly-by check). */
  cameraPose: () => { position: [number, number, number]; forward: [number, number, number] } | null
  /** Linear RGBA of the scene's Points `name`'s first point drawn over opaque grey with its centre on a 1x1 float target's pixel centre (#344). */
  pointCentreColour: (name: string) => [number, number, number, number] | null
  drawCalls: number
  triangles: number
  /** Every level in play order, its `nextLevel` and whether the unlock rule opens it now. */
  levels: () => { id: string; name: string; maxScore: number; nextLevel: string | null; unlocked: boolean; weather: E2ELevelWeather | null; overgrowth: boolean }[]
  /** Start a level; `seed` pins the run seed (enemy spawns), else `?seed=` or a fresh one; `variant` a Night Ride (#829). */
  startLevel: (id: string, seed?: number, variant?: RideVariant) => void
  /** Start the Grand Tour on stage `stage` (0-based) with `score` carried in, as a stage's end moves it on (#1299). */
  startTourStage: (stage: number, score: number) => void
  /** The current run's `runVariant`: day, or the level's Night Ride. */
  variant: () => RideVariant
  /** `restartRun`, as Replay / R / the pause menu's Restart do: a warm level goes straight to the countdown (#674). */
  restartLevel: () => void
  /** This run's enemies (#1058): how many came into play and how many the model player (`autoFire(true, rate)`) killed,
   *  golden balloons, bystanders and boss weak points apart. Reset by `startLevel` / `restartLevel`. */
  /** `squads`: level 7's spotter squads (#1404): how many there are, how many called the car (`spotted`), climbed out after (`fled`) or went `blind`. */
  runTally: () => { spawned: number; killed: number; basePoints: number; airbursts: number[]; drakeCatches: string[]; squads: { all: number; spotted: number; fled: number; blind: number } }
  /** Charge the Jelly (#1374): this run's charging hits and full-charge pops, and each live charged jelly's charge (1 or 2) by id. Reset with `runTally`. */
  jellies: () => { charges: number; pops: number; charged: Record<string, number> }
  /** Each lava golem fed by fire imps this run (#1611), its feeds by id. */
  golemFeeds: () => Record<string, number>
  /** `<count>:<hash>` of the latest run's spawn positions (formation members: their seeded slots); null until a spawner has generated them. */
  spawnDigest: () => string | null
  /** Level time (s) now, when the next wave still to come is due (null once all are in) and the spawner's last wave tick (s); null with no level. */
  nextWave: () => WaveProbe | null
  /** Seconds of level time a `wave:incoming` tell is due before its wave (`WAVE_TELL_SECONDS`). */
  waveTellSeconds: number
  /** Every `wave:incoming` (tell) and `wave:announce` (arrival) since load; a tell is on time when `lastTick < due - waveTellSeconds <= levelTime`. */
  waveEvents: { kind: 'incoming' | 'announce'; label: string; ms: number; levelTime: number | null; due: number | null; lastTick: number | null }[]
  phase: () => string
  /** Jump to a UI phase (e.g. `levelSelect`) without clicking through the screens before it. */
  setPhase: (phase: GamePhase) => void
  /** Replace the saved best scores / stars (persisted to localStorage like real saves). */
  setSavedScores: (scores: Record<string, ScoreEntry>) => void
  /** Replace the local leaderboards (and `lastInitials`), persisted like real saves. */
  setLeaderboards: (boards: Record<string, LeaderboardEntry[]>, lastInitials?: string) => void
  leaderboards: () => { boards: Record<string, LeaderboardEntry[]>; lastInitials: string }
  /** Point the results screen's online board at `endpoint` (the smoke stubs it with `page.route`); null turns it off again. */
  onlineBoard: (endpoint: string | null) => void
  /** The Daily Run: today's UTC key, seed and level, the current run's mode, the saved daily bests and the streak. */
  daily: () => {
    dateKey: string
    seed: number
    level: string
    runMode: RunMode
    savedDaily: Record<string, ScoreEntry>
    streak: DailyStreak
  }
  /**
   * Enemies whose centre is inside the view frustum, largest first, with screen
   * position (CSS px, origin top-left) and projected silhouette size in px.
   * Occlusion by terrain is not considered.
   */
  enemies: () => E2EEnemyOnScreen[]
  errors: string[]
  /**
   * Every phase or level change since load (#933), oldest first, at most `RUN_LOG_MAX`: the page time (ms), the frame,
   * and the top of the stack that made it, so a check that finds the page in another run can say what started it.
   */
  runLog: { ms: number; frame: number; phase: GamePhase; level: string | null; from: string }[]
  /** Counts of 'weapon:fire' / 'enemy:hit' / 'enemy:killed' since load, and of each labelled kill bonus's popup (`Echo!`, #1410). */
  combat: { fired: number; hits: number; kills: number; bonuses: Record<string, number> }
  /** Camera translation off the track pose this frame, and the max seen.
   *  Feedback is rotation-only (issue #65), so this must stay exactly 0. */
  cameraTranslation: { current: number; max: number }
  /** Kill / world-event trauma camera rotation this frame and the max seen (largest of
   *  pitch / yaw / roll, degrees). Kill trauma decays to 0 within 250 ms. */
  cameraTrauma: { current: number; max: number }
  /** Coaster camera weight (#123) applied this frame and the max seen since load:
   *  bank and pitch (degrees, signed; maxima are absolute), the speed + drop FOV widening,
   *  the smoothed ride speed (0–1), the wind-streak opacity (#27) and the caps from the source constants (degrees; `streakSpeed` is the speed the streaks start at).
   *  Ride feel (#697): the launch shove, drop dip, airtime float and chain lift (0–1, before Screen shake), the rail
   *  rumble (degrees, after it), and the peak of each since load (`feelMax`). */
  cameraWeight: {
    roll: number; pitch: number; fovKick: number; maxRoll: number; maxPitch: number; maxFovKick: number
    speed: number; streaks: number; maxStreaks: number
    caps: { roll: number; pitch: number; fovKick: number; streakSpeed: number }
    feel: RideFeel
    feelMax: RideFeel
  }
  /** Track set-pieces (#332): the level's tunnels as track fractions (`spans`), the one the car is in (-1: none) and how
   *  deep (`tunnelDepth`, 0–1), set by the coaster camera. */
  tunnel: { spans: { from: number; to: number }[]; index: number; depth: number }
  /** Dark sections (#752): the level's as track fractions, how dark the ride is now (0–1) and the muzzle flash's light
   *  intensity, set by `DarkSections` each frame. */
  darkSection: { spans: { from: number; to: number }[]; depth: number; flash: number }
  /** The level's weather pulse (#798), set by `Weather` each frame: its strength (0–1), streaks drawn and the fog now
   *  against the biome's own. null on a level without weather. */
  weather: { kind: string; envelope: number; streaks: number; fogNear: number; fogFar: number; baseFogNear: number; baseFogFar: number } | null
  /** First-person weapon view-model on screen (CSS px, origin top-left):
   *  bounding box of its projected bounds and the muzzle tip. null before the
   *  first level frame. */
  weapon: E2EWeaponOnScreen | null
  /** Freeze transient feedback (muzzle flash, hitmarker) at its peak for screenshots. */
  holdFeedback: boolean
  /** Seconds every live bullet flies per frame instead of the frame time, and no bullet expires;
   *  0 freezes them (e.g. a fresh one at the muzzle), null is normal play. */
  bulletStep: number | null
  /** Bullets hit only collision targets whose id starts with this (`'boss:'`: the boss step's real bullet, which a regular
   *  enemy crossing its path must not take, #1046); null is normal play. */
  bulletsHitOnly: string | null
  /** Seconds the level timer and game clock advance per playing frame instead of the frame time; null is normal play. */
  timerStep: number | null
  /** Most seconds the level timer and game clock advance per playing frame (a slower frame counts as this much); null
   *  is normal play. Lets the smoke sample the same moment of a level on any runner; `timerStep` overrides it. */
  timerStepMax: number | null
  /** Level time the timer, game clock and ride stop at, exactly, on the frame that reaches it (#487): the smoke's ride
   *  stops there on any runner, not wherever its poll catches it (10.2-10.7 s on CI). null is normal play. */
  stopAtLevelTime: number | null
  /** True holds the level timer (no time runs out, no wave or boss comes due) while the game clock, enemies, effects and
   *  combo keep running: the smoke's checks then see one moment of the level however long they take on a slow runner. */
  holdLevelTime: boolean
  /** Seconds the coaster rides per second of level time (in steps of at most 3/60 s, the game's per-frame ride cap);
   *  null rides the frame time. With `timerStepMax` it puts the ride at the same track point for a level time on any runner;
   *  the camera's look, rig and shake run on the level time with it. */
  rideRate: number | null
  /** Seconds since the title appeared, held: the title camera's pose stays there (the poster render, `npm run og -- --poster`). null runs it. */
  titleTime: number | null
  /** Idle ms before the title's attract mode (#419); null (every `?e2e=1` page starts so) never enters it. */
  titleAttractIdleMs: number | null
  /** Drawn bullets (#165): count, largest screen radius (fraction of canvas height) now and since load, newest one's CSS px point. */
  bullets: () => E2EBullets
  /** Fire one real shot through NDC (x, y), like a click there. False if not fired (phase, fire delay). */
  fireShot: (x: number, y: number) => boolean
  /**
   * Deterministic scene totals, independent of camera/frustum culling:
   * every visible mesh's triangles (x instance count) and object count, plus a
   * breakdown for objects with a `name` (e.g. `track`, `track-towers`).
   */
  sceneStats: () => SceneStats | null
  /** Every 100 ms (real time, at most once per rendered frame) aim at the nearest
   *  live on-screen enemy and fire a real bullet through the pool. With `hitsPerSecond` (#925: the pacing step and the
   *  ride review) it plays as a player instead, on the game clock so any runner gets the same run: that many hits a game
   *  second on the nearest targets `sight()` counts shootable, the shot's look with no colliding bullet (`showShotAtNDC`) and each hit through processHit, the only path that hits.
   *  `onSettle` (the pacing step, #1273): no frame fires; the settled stepper calls `playerFire()` once the step has settled. */
  autoFire: (enabled: boolean, hitsPerSecond?: number, onSettle?: boolean) => void
  /**
   * The player mode's hits due by the game clock, now (`autoFire(true, rate, true)`). On a frame, the hits landed on the
   * first frame after a step, while the React work that step started (an enemy's fly-in ending, a wait ending: its target
   * registers in an effect) had landed or not depending on the runner: a target in sight on one run was not yet a
   * target on another, the hit went elsewhere, and level 6's Medusa fight ran late enough on CI to stall (#1273).
   */
  playerFire: () => void
  /** Kill the n nearest live enemies (on-screen ones first; never a boss weak point, see bossHit). Fires one real shot
   *  at the first on-screen victim (bullet, muzzle flash, weapon recoil; may be
   *  throttled by the fire delay), then resolves each victim through
   *  processHit — the bullet pool's own hit path (enemy:hit, hit flash, kill pop;
   *  enemy:killed follows ~80 ms later). Returns how many were hit. */
  killNearest: (n: number) => number
  /** Hit the nearest live bystander (on-screen ones first) through processHit, the bullet pool's own path (#518).
   *  Returns its id and the full `BYSTANDER_PENALTY` (what a hit takes off a score that can pay it), or null when none is live. */
  shootBystander: () => { id: string; penalty: number } | null
  /** Belay duty (#1391): false stops pests going for climbers, so the smoke's ride finds a climber still on its wall at the bystander check; true (the default) otherwise. */
  belayHunting: boolean
  /** Hit the world's hidden golden target (#1304) through processHit, as a bullet would; false when it isn't out. It is no
   *  enemy to the hook: `killNearest`, `autoFire`, `sight()`'s counts and the run tally leave it alone (`sight().goldenTarget`). */
  hitGoldenTarget: () => boolean
  stats: () => SCTestStats
  /** Viewport (CSS px) positions of up to n live on-screen enemies (no boss weak points), nearest
   *  first, so a test can tap / click real input at them. */
  enemyScreenPoints: (n: number) => { x: number; y: number }[]
  /** Set the live combo chain to `count` kills, the last one now (game time), so the next kill extends it. */
  primeCombo: (count: number) => void
  /** Force the results phase. */
  endLevel: () => void
  /** The lazy medals chunk (`levels/medals.ts`) has loaded: the medal calls below throw until it has, so a step waits on this first (#1201). */
  medalsReady: () => boolean
  /** The medal ids the current run has won so far (`levels/medals.ts` `medalsWon`, #879). */
  medalsWon: () => string[]
  /** A level's medal ids in order, and the saved medals to put in the store (and so localStorage). */
  levelMedalIds: (levelId: string) => string[]
  setSavedMedals: (medals: Record<string, string[]>) => void
  /** Board up `n` stand-in worlds past the last on the level select opened next (#1191: its wall at ten worlds); 0 clears them. */
  setExtraWorlds: (n: number) => void
  /** The longest chain any medal asks for (`levels/medals.ts`): a run primed to it wins its level's combo medal. */
  longestComboMedal: number
  /** What the results share menu's Copy link puts on the clipboard for the current level and score (`text url`), or null (and always null in the portal build, which has no Share). */
  /** `worldRank` (0-based): the line a run on the World top 10 shares (#445). */
  shareText: (worldRank?: number | null) => string | null
  /** The results Share image (#272) for the current level and run, drawn as the share menu draws it: its pixel size,
   *  PNG data URL and download name, or null with no level. */
  scoreCard: (size: CardSize) => Promise<{ width: number; height: number; png: string; fileName: string; photo: boolean } | null>
  /** Override the game time scale (0 freezes camera + enemies; 1 hands it back to the slow-mo envelopes, `combat/slowMo.hot.ts`). */
  setTimeScale: (s: number) => void
  /** Pins the intro's tour (#328, #675) at this progress (0 = the reveal, 1 = the seat) in any phase short of the results, until set back to null. */
  introAt: number | null
  /** The coaster camera's shot (#328): riding, the intro's tour or the results orbit. The tour's progress (0–1),
   *  height over the seat, distance and look angle (degrees) off the seat's pose, angle off the landmark and height over
   *  the ground; `marks` the progress of its four shots (#675); `goOffset` is the tour's distance off the seat on its
   *  last frame (GO); `seconds` how long the last intro ran before it handed over to the countdown (#674) and
   *  `skipped` whether a tap or key ended it; `length` is `INTRO_SECONDS`, the tour's fixed length, and `handoff`
   *  `INTRO_HANDOFF_SECONDS`, when Ready comes up (the countdown plays over its last `COUNTDOWN_LEAD_SECONDS`). */
  intro: {
    mode: 'ride' | 'tour' | 'orbit'
    length: number
    handoff: number
    progress: number; height: number; seatOffset: number; seatAngle: number; anchorAngle: number; clearance: number
    marks: { reveal: number; landmark: number; track: number; landing: number } | null
    goOffset: number | null
    orbitSeconds: number
    seconds: number | null
    skipped: boolean
  }
  /** Photo mode's orbit (#828), written by `track/PhotoCamera` each frame while it is on: radians, world units, the
   *  camera's distance from the pivot (the seat's eye at the pause) and its height over the terrain. */
  photo: { on: boolean; yaw: number; pitch: number; radius: number; offset: number; clearance: number }
  /** The on-ride photo (#701), set by `RidePhoto`: its marker as a track fraction (`at`); whether this run's moment is
   *  taken, the enemy parts it kept and the ms writing it took (`poseMs`); once developed behind the results, its size and
   *  its JPEG's bytes. All but `at` and `flashed` read `photoPose` and the photo's store. */
  ridePhoto: {
    at: number | null; readonly taken: boolean; readonly parts: number; readonly poseMs: number
    readonly width: number; readonly height: number; readonly bytes: number | null
    /** The flash started its animation (set by `RidePhoto`; the smoke clears it). */
    flashed: boolean
  }
  /** The kill-cam (#1309): this run's clip once its boss is down (frames, the kill's index, the frame's size) and the
   *  capture's cost since the page loaded (frames drawn into the ring, their mean ms). */
  killCam: {
    readonly frames: number; readonly killIndex: number | null; readonly width: number
    readonly captures: number; readonly captureMs: number
  }
  /** Set to a track fraction (0–1) to jump the coaster there on its next frame. */
  rideTo: number | null
  /** Set to a speed (0–1 between the level's min and max velocity) to put the coaster at it on its next frame. */
  rideSpeed: number | null
  /** The coaster's track fraction (0–1) on its last frame (`rideProgress()` in `track/rideProgress.hot.ts`). */
  readonly rideProgress: number
  /** The current level's v2 ride beats (`TrackParams.rideV2.beats`: a track fraction and the second it lands on); [] without one. */
  rideBeats: () => readonly RideBeat[]
  /** On a v2 ride, the track fraction 1.5 s before its top speed (`rideV2.ts` `planFastestLeadT`), set by `CoasterCamera`; null otherwise. */
  rideFastest: number | null
  // ── View / aspect (issue #66) ──
  /** Active camera projection vs the canvas's on-screen box (squash checks). */
  view: () => E2EView | null
  /** Graphics quality setting (`?quality=` sets it), its preset, and the `auto` step-downs taken (always 0 under `?e2e=1`). */
  graphics: () => { quality: GraphicsQuality; profile: QualityProfile; adaptiveSteps: number; reducedMotion: boolean }
  /** Audio state: unlocked yet, live gameplay SFX nodes (must stay flat while
   *  shooting / killing, 0 after level exit), music low-pass ducked (slow-mo). */
  audio: () => E2EAudio
  /** SFX stress (#115), in one JS turn while the audio clock ticks: rapid
   *  shots + layered kills, then a stinger (the wave tell). Kills step down through every combo tier, spaced past the SFX
   *  throttles, so `killsPlayed` should equal `kills`. Unlocks audio if needed. */
  audioBurst: (shots: number, kills: number) => Promise<E2EAudio & { killsPlayed: number }>
  /** Whether pointer input has the trigger held (released on blur / tab hide). */
  triggerHeld: () => boolean
  /** The shared aim point (CSS px), whichever device moved it last (pointer or gamepad, #819). */
  aimPoint: () => { x: number; y: number }
  /** Offline render of the game's own music / SFX code (`npm run audio:render`, `testing/audioRender.ts`).
   *  Only on the title screen before audio unlocks: the engines build in the offline context while it runs. */
  renderAudio: (req: AudioRenderRequest, seed?: number) => Promise<AudioRenderResult>
  /** The current level's shader warm-up (`canvas/ShaderWarmup.tsx`): finished?, how long it took
   *  from level mount, and the renderer's program count after it. null before the first level. */
  shaderWarmup: { levelId: string; done: boolean; ms: number; programs: number } | null
  /** The current level's lazy scene has loaded, mounted and warmed up: `startLevel` enters `playing` before that (#464). */
  levelReady: () => boolean
  /** ms from navigation to each startup phase (`core/startupMarks.ts`). */
  initTimings: () => Partial<Record<StartupPhase, number>>
  // ── Boss (issue #181) ──
  /**
   * Bring the level's boss in now (tell, then arrival on the next frames) instead of at its level time.
   * Held for this run until its BossSpawner mounts (the level scene is a lazy chunk), never taken by the last run's.
   */
  summonBoss: () => void
  /** The level's boss: stage, hp, exposed weak points on screen, the body's on-screen box. */
  boss: () => E2EBoss
  /**
   * What the rider can shoot right now (#925, `lineOfSight.ts`): live enemies, exposed boss weak points and props (the sun mirror, #1362) inside the view,
   * at least `MIN_ENEMY_PX` and not behind the world, plus those hidden (`occluded`) or too small (`tiny`). `bossFramed`:
   * the boss is in its fight and one of its weak points is shootable. Walks and raycasts the scene: sample it, not per frame.
   */
  sight: () => E2ESight
  /** The Hall of Mirrors (#1369): its panels, the shattered ones and the balloons' reflections drawn this frame; all 0 on a level without one. */
  mirrors: () => { panels: number; shattered: number; reflections: number }
  /** Shoots the first reflection drawn (through processHit, as a bullet would): whether there was one. Its panel shatters. */
  shootReflection: () => boolean
  /** n hits on the boss's exposed weak points (nearest first), each through processHit. Returns how many landed. */
  bossHit: (n: number) => number
  /** Breaks the track's breakable span (#1498) under lap fraction `t`, as a rock landing there does. Whether one broke. */
  breakTrackAt: (t: number) => boolean
  /** One hit on each of the boss's live projectiles (the Yeti's snowballs), through processHit. Returns how many landed. */
  projectileHit: () => number
  /** Seconds the boss moves per frame instead of the frame's game time, also with game time frozen (the level timer
   *  holds while it rises into place); null is normal play. */
  bossStep: number | null
  /** Counts of 'boss:spawn' / 'boss:hit' / 'boss:defeated' since load, and of each boss's tell event (`BossSpec.tell.event`) by name. */
  bossEvents: { spawn: number; hit: number; defeated: number; tell: Record<string, number> }
  // ── Combo-streak fireworks (issue #182) ──
  /** The level's firework pool (theme park only): mounted?, launches / bursts since mount, live now, the newest burst on screen. */
  fireworks: () => E2EFireworks
  // ── Cut the rope bridge (issue #1417) ──
  /** Level 8's rope bridge: null unless mounted; ropes cut (two let it go), the level second it let go, riders cut loose and away. */
  bridge: () => E2EBridge | null
  // ── Ring the Bell (issue #1368) ──
  /** Level 1's High Striker: null unless mounted (the day ride); the puck, the bell, its shells, and what is on screen now. */
  striker: () => E2EStriker | null
  /** Hit the striker's pad through processHit (no accuracy counted) until the bell rings; false when the pad isn't up (outside its window, or rung). */
  ringBell: () => boolean
  /** Level 9's Slip the Moorings (#1399): lines cut, release time, crates falling and shot; null off level 9. */
  moorings: () => typeof e2eMoorings | null
  /** Shoot every mooring shackle up now through processHit (no accuracy counted); true when the ship was released. */
  slipMoorings: () => boolean
  /** Level 8's sluice gate and shrine (#1416): null unless mounted (the day ride); the gate's hits, the sheet, the masks, and what is on screen now. */
  sluice: () => E2ESluice | null
  /** Hit the sluice gate's glyph through processHit (no accuracy counted) until it shuts; false when it isn't up (outside its window, or shut). */
  shutFalls: () => boolean
  /** Hit a shell in flight through processHit, as a bullet would; false when none is up. */
  shootShell: () => boolean
  // ── The Big Screen (issue #1409) ──
  /** Level 7's Big Screen: null unless mounted; the drone on air, what the screen shows, feed pictures drawn and cuts. */
  bigScreen: () => E2EBigScreen | null
  /** Hit the drone on air through processHit, as a bullet would; false when no drone carries the feed. */
  shootFeedDrone: () => boolean
  // ── Free the Whale (issue #1380) ──
  /**
   * Level 3's netted whale: null unless mounted; its floats shot and whether that freed it (the floats are props `sight()`
   * counts), and its ram on the Kraken under the sea (#1486): `rammed` once it lands, `ramHeld` while the eye is held open.
   */
  whaleRescue: () => { shot: number; floats: number; freed: boolean; rammed: boolean; ramHeld: boolean } | null
  /** Frees the whale for this run as its fourth float would (the store's `whaleFreed`), so the Kraken's ram comes. */
  freeWhale: () => void

  // ── The Mammoth in the Glacier (issue #1383) ──
  /** Level 4's mammoth: null unless mounted; its block's hits, when it burst free, whether it is running, snowmen flung, the block on screen now. */
  mammoth: () => E2EMammoth | null
  /** Hit the block through processHit (no accuracy counted) up to `hits` times, stopping when it bursts; the hits landed (0 when it isn't up: outside its window, or burst). */
  crackMammoth: (hits: number) => number
  // ── Death effects (issue #29) ──
  /** Death effects since mount, live now, the newest one's style (enemy type, 'bossPart' or 'custom') and origin on screen. */
  deaths: () => E2EDeaths
  // ── Ambient particles (issue #37) ──
  /** The biome particle field: mounted?, always-on and boost-only points, boost strength 0..1 now. */
  particles: () => typeof e2eParticles
  /** Level 7's Grid Down (#1406): null unless mounted; the share of the city lit, the run's light's darkness, the arc's flash, relit after the boss. */
  grid: () => Omit<typeof e2eGrid, 'mounted'> | null
  // ── Weapon pickups (issue #185) ──
  /** The run's gun: the active weapon id, the pickup's id (null with none) and its remaining fraction 1 → 0. */
  weaponState: () => { active: string; pickup: string | null; remaining: number }
  /** The level's pickups: id, track parameter, collected? (and popped), and where it is on screen (CSS px, NDC). */
  pickups: () => E2EPickup[]
  // ── Shoot-to-switch junction (issue #702) ──
  /**
   * The level's switch sign (null on a level without a junction): its track t, the junction's fork and merge, the route it
   * is set to, still open?, where it is on screen, and which way the camera rides now (`shared` outside the junction).
   */
  trackSwitch: () => E2ESwitch | null
  // ── Overgrowth (issue #1415) ──
  /** This run's creepers (level 8): grown, cut at the knot, snagged (the car tore through), and the seconds of ride the snags cost. Reset with `runTally`. */
  overgrowth: () => { grown: number; cut: number; snagged: number; lostSeconds: number }
}

export interface E2ESwitch {
  t: number
  from: number
  to: number
  hard: boolean
  riding: 'easy' | 'hard' | 'shared'
  /** The sign still takes a shot: its target is registered, which it is until the car first passes it in the run (#779). */
  open: boolean
  /** The run's kill-count total: a hard-route wave joins it when it arrives (#720). */
  totalEnemies: number
  /** Enemies gone unscored so far this run, which the kill count's total leaves out. */
  escaped: number
  /** The level's hard-route wave (`EnemyWave.route` 'hard', from its roster's `branch`): banner, size and second; null without one. */
  branchWave: { label: string; count: number; at: number } | null
  x: number
  y: number
  ndcX: number
  ndcY: number
  onScreen: boolean
  distance: number
}

export interface E2EPickup {
  id: string
  t: number
  collected: boolean
  gone: boolean
  x: number
  y: number
  ndcX: number
  ndcY: number
  onScreen: boolean
  distance: number
}

export interface E2EDeaths {
  mounted: boolean
  spawned: number
  live: number
  lastStyle: string
  last: { x: number; y: number; onScreen: boolean } | null
}

export interface E2EFireworks {
  mounted: boolean
  launched: number
  bursts: number
  rocketsLive: number
  burstsLive: number
  /** Newest burst's centre in CSS px, onScreen = inside the canvas and in front of the camera. */
  lastBurst: { x: number; y: number; onScreen: boolean } | null
}

export interface E2EBigScreen {
  droneId: string | null
  mode: 'live' | 'static' | 'card'
  inView: boolean
  renders: number
  cuts: number
  kills: number
}

export interface E2EBridge {
  cuts: number
  cutAt: number | null
  fell: number
  escaped: number
}

export interface E2EStriker {
  /** The puck's height in notches now, and the notches that ring the bell; the level time it rang, or null. */
  notches: number
  ringAt: number
  rungAt: number | null
  /** Shells launched, shot, burst unshot at their apex, in flight now; fizzled: launches the bell wasn't rung for. */
  launched: number
  shot: number
  burst: number
  live: number
  fizzled: number
  /** Whether the pad is a target now and in the view; shells in flight in the view. */
  padOnScreen: boolean
  shellsOnScreen: number
}

export interface E2EMammoth {
  hits: number
  freedAt: number | null
  running: boolean
  flung: number
  blockOnScreen: boolean
  /** Whether the mammoth's body is in the view now (the frustum; terrain may still hide it). */
  onScreen: boolean
}

export interface E2ESluice {
  /** The glyph's hits and the hits that shut the gate; the level time it shut, or null; how far down the sheet has run dry (0–1.08). */
  hits: number
  hitsToShut: number
  shutAt: number | null
  dryFront: number
  /** Whether the shrine's masks are live, how many were shot, and splashes through the curtain this run. */
  masksLive: boolean
  masksShot: number
  splashes: number
  /** Whether the glyph is a target now and in the view; live masks in the view. */
  glyphOnScreen: boolean
  masksOnScreen: number
}

export interface E2EBoss {
  stage: E2EBossStage
  hpFraction: number | null
  weakPointsLeft: number
  /** The phase being fought (`currentPhase`); null before the boss. */
  phase: number | null
  /** Exposed weak points: id, hp left, CSS px (origin top-left), NDC, and whether inside the viewport. */
  exposed: { id: string; hp: number; x: number; y: number; ndcX: number; ndcY: number; onScreen: boolean }[]
  /** Projected bounds of the body (CSS px) and its width / height as fractions of the canvas. */
  box: { minX: number; minY: number; maxX: number; maxY: number; widthFrac: number; heightFrac: number } | null
  /** Its live projectiles (the Yeti's snowballs): NDC and whether inside the viewport. */
  projectiles: { ndcX: number; ndcY: number; onScreen: boolean }[]
  /** The bus event its tell sends (`BossSpec.tell.event`), counted in `bossEvents.tell`; null for none. */
  tellEvent: string | null
}

type ScrimState = ReturnType<typeof import('@/audio/scrim/player').scrimState>

export interface E2EAudio {
  ready: boolean
  /** The score player's chunk has loaded (`audio/musicEngine.ts`): only after the first gesture starts the music. */
  engineLoaded: boolean
  /** Long-lived SFX nodes (the arcade engine's voice pool, buses and wind): must not grow while playing. */
  sfxNodes: number
  /** The arcade engine's voice pool: budget, live now, the most at once, stolen / dropped by priority. */
  sfxVoices: VoiceStats | null
  musicDucked: boolean
  /** The pause mix is on: music −12 dB, SFX silent. */
  pauseMix: boolean
  /** Sounds dropped by a caught audio error since load (must stay 0). */
  dropped: number
  lastDrop: string | null
  /** Music buses still connected (`audio/musicBus.ts`) with their gain now, and the last few gain ramps. */
  music: { buses: { name: string; gain: number; fading: boolean }[]; fades: MusicFade[] }
  /** The score engine's tracks (current last), each paused or not with its song position, its long-lived node count,
   *  and whether its scheduler timer runs; null until it has loaded. */
  scrim: ScrimState | null
}

export interface E2EView {
  /** `camera.aspect` of the active (gameplay) camera; null if not perspective. */
  cameraAspect: number | null
  /** Width / height of the canvas element as laid out on screen (CSS px). */
  canvasAspect: number
  canvasWidth: number
  canvasHeight: number
  /** Drawing-buffer size in device pixels and the renderer's pixel ratio. */
  bufferWidth: number
  bufferHeight: number
  dpr: number
  /** Vertical and horizontal field of view in degrees. */
  fov: number | null
  hFov: number | null
}

export interface SceneStats {
  objects: number
  triangles: number
  byName: Record<string, { objects: number; triangles: number }>
  /** scene.environment (the baked sky env map), or null when none is set */
  environment: { name: string; intensity: number; bakeMs: number | null } | null
}

export interface SCTestStats {
  score: number
  kills: number
  combo: number
  timeRemaining: number
  phase: string
  liveEnemies: number
  /** Live enemies in front of the camera and inside the viewport (not occlusion-tested). */
  onScreenEnemies: number
  /** Live bystanders (#518) on screen, as `onScreenEnemies`, and how many were shot this run. */
  onScreenBystanders: number
  /** How many bystanders the current level's roster brings (0: none to check). */
  levelBystanders: number
  bystandersHit: number
  /** Belay duty (#1391): climbers saved from a pest this run, and whippers (a pest reached its climber). */
  climbersSaved: number
  whippers: number
  shotsFired: number
  hits: number
  bestCombo: number
  /** Current combo tier multiplier (1, 2, 3, 5). */
  multiplier: number
  timeScale: number
  /** The top-tier slow-mo is running. */
  frenzy: boolean
  runSeed: number
  currentLevel: string | null
}

export interface E2EBullets {
  drawn: number
  screenFrac: number
  maxScreenFrac: number
  newest: { x: number; y: number } | null
}

export interface E2EWeaponOnScreen {
  visible: boolean
  minX: number
  minY: number
  maxX: number
  maxY: number
  tipX: number
  tipY: number
  /** Gun pivot (receiver centre) on screen: pivot → tip is the barrel's direction. */
  pivotX: number
  pivotY: number
  /** Aim point of the last shot (where the tracer ends). */
  shotX: number
  shotY: number
  /** Viewport the box was measured in. */
  width: number
  height: number
}

export interface E2ESight extends SightCounts {
  /** The level timer's elapsed seconds, unrounded (the store's `timeRemaining` moves in whole seconds). */
  levelTime: number
  bossStage: E2EBossStage
  bossFramed: boolean
  /** The shootable enemies by type (#928: how long a wave's own enemies last). */
  byType: Record<string, number>
  /** The most shootable enemies inside one aim-assist circle (#1058, `bunching`). */
  bunch: number
  /** The active boss's phase and each weak point of it left standing, with why it is or isn't shootable (#1273); null with no boss in play. */
  boss: E2EBossSight | null
  /** The world's hidden golden target (#1304): how the rider sees it, or null when it isn't out (none here, or hit). */
  goldenTarget: SightVerdict | null
  /** The Barker's Call paying now (#1367): its colour and how many of the shootable balloons are that colour; null when none is. */
  barker: { colour: string; called: number } | null
  /** The gust blowing now (#1398, `crosswind.ts`): the wind's signed strength across the view (+ right), 0 between gusts. */
  wind: number
  /** The player's "Read the Wind!" hits so far this page (`autoFire` with a rate leads into a gust). */
  windReads: number
  /** Charge the Jelly (#1374): how many of the shootable jellyfish are charged now. */
  chargedJellies: number
  /** Lava golems on screen that fire imps have fed (#1611). */
  fedGolems: number
  /** Flash Freeze this run (#1381): statues left, shattered and the player mode's shots ice stopped; all 0 on any other level. */
  freeze: { statues: number; shatters: number; blocked: number }
}

/** A boss weak point's sight: `retracted` (shut for now, `BossFrame.retract`), `unregistered` (exposed, yet no live collision target: never registered, or its part unmounted). */
export type BossPartVerdict = SightVerdict | 'retracted' | 'unregistered'

export interface E2EBossSight {
  phase: number
  parts: { id: string; hp: number; verdict: BossPartVerdict }[]
}

export interface E2EEnemyOnScreen {
  id: string
  type: string
  x: number
  y: number
  px: number
  distance: number
}
/** One frame that compiled shader programs after its level's warm-up (#536). */
export interface ProgramGrowth {
  /** Level timer seconds (the last playing frame's). */
  levelTime: number
  phase: GamePhase
  added: number
  total: number
  /** Bus events since the frame before: what appeared. */
  events: string[]
}

/** Bus events since the frame probe's last frame, for naming what a program compile came with. */
const frameEvents = new Set<string>()
let lastPrograms = 0

function noteProgramGrowth(api: SCTestApi, programs: number) {
  const warmup = api.shaderWarmup
  const added = programsAfterWarmup(programs, lastPrograms, warmup?.done ? warmup.programs : null)
  if (added > 0) {
    api.programGrowth.push({
      levelTime: e2eLevelTime,
      phase: useGameStore.getState().phase,
      added,
      total: programs,
      events: [...frameEvents],
    })
  }
  lastPrograms = programs
  frameEvents.clear()
}

/** Camera + viewport captured by <E2EFrameProbe> so non-React test calls can aim/project. */
let probeCamera: THREE.Camera | null = null
let probeSize = { width: 1280, height: 720 }
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()

function readSwitch(): E2ESwitch | null {
  const cam = probeCamera
  const s = e2eSwitch.state
  if (!cam || !s) return null
  cam.getWorldPosition(_w)
  const { position, t } = s.pose
  const { from, to, branch } = s.junction
  const ride = rideProgress()
  let riding: E2ESwitch['riding'] = 'shared'
  if (ride > from + 0.1 * (to - from) && ride < to - 0.1 * (to - from)) {
    const easy = s.main.getPointAt(ride).distanceTo(_w)
    riding = branch.getPointAt((ride - from) / (to - from)).distanceTo(_w) < easy ? 'hard' : 'easy'
  }
  _v.copy(position).project(cam)
  const ahead = _toPickup.copy(position).sub(_w).dot(cam.getWorldDirection(_camDir)) > 0
  return {
    t,
    from,
    to,
    hard: useGameStore.getState().route === 'hard',
    riding,
    open: s.open(),
    totalEnemies: useGameStore.getState().totalEnemies,
    escaped: runTally.escaped.size,
    branchWave: readBranchWave(),
    x: ((_v.x + 1) / 2) * probeSize.width,
    y: ((1 - _v.y) / 2) * probeSize.height,
    ndcX: _v.x,
    ndcY: _v.y,
    onScreen: ahead && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1,
    distance: position.distanceTo(_w),
  }
}

function readBranchWave(): E2ESwitch['branchWave'] {
  const level = useGameStore.getState().currentLevel
  const wave = (level ? getLevelConfig(level)?.enemies : undefined)?.find((e) => e.route === 'hard')
  return wave ? { label: wave.waveLabel ?? '', count: wave.count, at: wave.spawnDelay ?? 0 } : null
}

const _toPickup = new THREE.Vector3()
const _camDir = new THREE.Vector3()

function readPickups(): E2EPickup[] {
  const cam = probeCamera
  if (!cam) return []
  cam.getWorldPosition(_w)
  return e2ePickups.list.map((p) => {
    _v.copy(p.position).project(cam)
    const ahead = _toPickup.copy(p.position).sub(_w).dot(cam.getWorldDirection(_camDir)) > 0
    return {
      id: p.id,
      t: p.t,
      collected: p.popAge >= 0,
      gone: p.position.y < -9000,
      x: ((_v.x + 1) / 2) * probeSize.width,
      y: ((1 - _v.y) / 2) * probeSize.height,
      ndcX: _v.x,
      ndcY: _v.y,
      onScreen: ahead && p.popAge < 0 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1,
      distance: p.position.distanceTo(_w),
    }
  })
}

function readDeaths(): E2EDeaths {
  const d = e2eDeaths
  let last: E2EDeaths['last'] = null
  if (d.hasLast && probeCamera) {
    _v.copy(d.last).project(probeCamera)
    const onScreen = _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1
    last = { x: ((_v.x + 1) / 2) * probeSize.width, y: ((1 - _v.y) / 2) * probeSize.height, onScreen }
  }
  return { mounted: d.mounted, spawned: d.spawned, live: d.live, lastStyle: d.lastStyle, last }
}

function readFireworks(): E2EFireworks {
  const f = e2eFireworks
  let lastBurst: E2EFireworks['lastBurst'] = null
  if (f.hasLast && probeCamera) {
    _v.copy(f.last).project(probeCamera)
    const onScreen = _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1
    lastBurst = { x: ((_v.x + 1) / 2) * probeSize.width, y: ((1 - _v.y) / 2) * probeSize.height, onScreen }
  }
  const { mounted, launched, bursts, rocketsLive, burstsLive } = f
  return { mounted, launched, bursts, rocketsLive, burstsLive, lastBurst }
}

function readStriker(): E2EStriker | null {
  const s = e2eStriker
  if (!s.mounted) return null
  let padOnScreen = false
  let shellsOnScreen = 0
  for (const t of getCollisionTargets()) {
    if (t.id !== STRIKER_PAD_ID && !t.id.startsWith(SHELL_ID_PREFIX)) continue
    if (!probeCamera || !onScreenNDC(t, probeCamera, _aim)) continue
    if (t.id === STRIKER_PAD_ID) padOnScreen = true
    else shellsOnScreen += 1
  }
  const { notches, ringAt, rungAt, launched, shot, burst, live, fizzled } = s
  return { notches, ringAt, rungAt, launched, shot, burst, live, fizzled, padOnScreen, shellsOnScreen }
}

function readMammoth(): E2EMammoth | null {
  const m = (window as unknown as { __scMammoth?: E2EMammothState }).__scMammoth
  if (!m) return null
  const block = getCollisionTargets().find((t) => t.id === ICE_BLOCK_ID)
  const blockOnScreen = !!block && !!probeCamera && onScreenNDC(block, probeCamera, _aim)
  let onScreen = false
  if (probeCamera) {
    probeCamera.getWorldDirection(_fwd)
    _aim.fromArray(m.at)
    if (_v.copy(_aim).sub(probeCamera.position).dot(_fwd) > 0) {
      _aim.project(probeCamera)
      onScreen = _aim.z < 1 && Math.abs(_aim.x) <= 1 && Math.abs(_aim.y) <= 1
    }
  }
  const { hits, freedAt, running, flung } = m
  return { hits, freedAt, running, flung, blockOnScreen, onScreen }
}

function readSluice(): E2ESluice | null {
  const s = e2eSluice
  if (!s.mounted) return null
  let glyphOnScreen = false
  let masksOnScreen = 0
  for (const t of getCollisionTargets()) {
    if (t.id !== SLUICE_GLYPH_ID && !t.id.startsWith(SHRINE_MASK.idPrefix)) continue
    if (!probeCamera || !onScreenNDC(t, probeCamera, _aim)) continue
    if (t.id === SLUICE_GLYPH_ID) glyphOnScreen = true
    else masksOnScreen += 1
  }
  const { hits, hitsToShut, shutAt, dryFront, masksLive, masksShot, splashes } = s
  return { hits, hitsToShut, shutAt, dryFront, masksLive, masksShot, splashes, glyphOnScreen, masksOnScreen }
}

function readBullets(): E2EBullets {
  const b = e2eBullets
  let newest: E2EBullets['newest'] = null
  if (b.hasNewest && probeCamera) {
    _v.copy(b.newest).project(probeCamera)
    if (_v.z < 1) newest = { x: ((_v.x + 1) / 2) * probeSize.width, y: ((1 - _v.y) / 2) * probeSize.height }
  }
  return { drawn: b.drawn, screenFrac: b.screenFrac, maxScreenFrac: b.maxScreenFrac, newest }
}

const _box = new THREE.Box3()
const _corner = new THREE.Vector3()

function readBoss(): E2EBoss {
  const h = e2eBoss.handle
  const out: E2EBoss = {
    stage: e2eBoss.stage, hpFraction: null, weakPointsLeft: 0, phase: null, exposed: [], box: null, projectiles: [], tellEvent: e2eBoss.tellEvent,
  }
  if (!h) return out
  const state = h.state()
  out.hpFraction = hpFraction(state)
  out.weakPointsLeft = state.hp.filter((hp) => hp > 0).length
  out.phase = currentPhase(state)
  const cam = probeCamera
  if (!cam) return out
  const { width, height } = probeSize
  for (const w of exposedWeakPoints(state)) {
    const part = h.parts.get(w.id)
    if (!part) continue
    part.getWorldPosition(_v).project(cam)
    out.exposed.push({
      id: w.id,
      hp: weakPointHp(state, w.id),
      x: ((_v.x + 1) / 2) * width,
      y: ((1 - _v.y) / 2) * height,
      ndcX: _v.x,
      ndcY: _v.y,
      onScreen: _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1,
    })
  }
  for (const p of e2eBoss.projectiles?.() ?? []) {
    _v.copy(p).project(cam)
    out.projectiles.push({ ndcX: _v.x, ndcY: _v.y, onScreen: _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1 })
  }
  _box.setFromObject(h.body)
  if (_box.isEmpty()) return out
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let i = 0; i < 8; i++) {
    _corner.set(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z).project(cam)
    if (_corner.z > 1) continue
    const x = Math.min(Math.max(((_corner.x + 1) / 2) * width, 0), width)
    const y = Math.min(Math.max(((1 - _corner.y) / 2) * height, 0), height)
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  if (minX < maxX) out.box = { minX, minY, maxX, maxY, widthFrac: (maxX - minX) / width, heightFrac: (maxY - minY) / height }
  return out
}

const isBossTarget = (t: CollisionTarget) => isBossId(t.id)

function bossHit(n: number): number {
  let landed = 0
  for (let i = 0; i < n; i++) {
    let best: CollisionTarget | null = null
    let bestD = Infinity
    for (const t of getCollisionTargets()) {
      if (!isBossTarget(t)) continue
      const d = probeCamera ? t.getPosition().distanceToSquared(probeCamera.position) : 0
      if (d < bestD) {
        bestD = d
        best = t
      }
    }
    if (!best) break
    processHit(best)
    landed++
  }
  return landed
}

function projectileHit(): number {
  const live = [...getCollisionTargets()].filter((t) => t.id.startsWith(BOSS_PROJECTILE_PREFIX))
  for (const t of live) processHit(t)
  return live.length
}

function enemiesOnScreen(): E2EEnemyOnScreen[] {
  const cam = probeCamera
  if (!cam) return []
  const fov = cam instanceof THREE.PerspectiveCamera ? cam.fov : 80
  const out: E2EEnemyOnScreen[] = []
  cam.getWorldPosition(_w)
  for (const [id, { type, object }] of enemyRegistry) {
    if (type === 'bonus') continue // the hidden golden target (#1304) stands in for no enemy
    object.getWorldPosition(_v)
    const distance = _v.distanceTo(_w)
    _v.project(cam)
    if (_v.z > 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) continue
    out.push({
      id,
      type,
      x: ((_v.x + 1) / 2) * probeSize.width,
      y: ((1 - _v.y) / 2) * probeSize.height,
      px: projectedPx(ENEMY_SILHOUETTE[type] ?? 50, distance, probeSize.height, fov),
      distance,
    })
  }
  return out.sort((a, b) => b.px - a.px)
}

const AUTOFIRE_INTERVAL_MS = 100
let autoFireEnabled = false
let lastAutoFire = 0
const _fwd = new THREE.Vector3()

/** Dead/unmounted enemies report a parking position far below the world. */
function isMounted(t: CollisionTarget) {
  return t.getPosition().y > -9000
}

function squadTally() {
  const states = [...e2eSquads.values()].map((q) => q.state)
  const count = (...of: string[]) => states.filter((st) => of.includes(st)).length
  return { all: states.length, spotted: count('spotted', 'fled'), fled: count('fled'), blind: count('blind') }
}

const NO_SIGHT: E2ESight = { levelTime: 0, shootable: 0, occluded: 0, tiny: 0, ids: [], bossStage: 'none', bossFramed: false, byType: {}, bunch: 0, boss: null, goldenTarget: null, barker: null, wind: 0, windReads: 0, chargedJellies: 0, fedGolems: 0, freeze: { statues: 0, shatters: 0, blocked: 0 } }

/** The call the game pays on (the store's level timer, as `Balloon` scores it) and its shootable balloons. */
function barkerSight(shootable: readonly string[]): E2ESight['barker'] {
  const { barkerCalls: calls, timeRemaining } = useGameStore.getState()
  const i = calls ? callIndexAt(calls, RUN_SECONDS - timeRemaining) : -1
  if (!calls || i < 0) return null
  const colour = calls[i].colour
  const called = shootable.filter((id) => { const e = enemyRegistry.get(id); return e?.type === 'balloon' && e.colour === colour }).length
  return { colour: BALLOON_COLOR_NAMES[colour], called }
}

function readSight(): E2ESight {
  const cam = probeCamera
  const scene = probeScene
  if (!cam || !scene) return { ...NO_SIGHT, levelTime: e2eLevelTime, bossStage: e2eBoss.stage }
  const skip = new Set<THREE.Object3D>(e2eFreeze.standing)
  for (const { object } of enemyRegistry.values()) skip.add(object)
  if (e2eBoss.handle) {
    skip.add(e2eBoss.handle.body)
    // A weak point is a target, not an occluder: the Kraken's eye (its pupil and glint stand past its hit radius) hid itself.
    for (const part of e2eBoss.handle.parts.values()) skip.add(part)
  }
  const targets = getCollisionTargets().filter((t) => isLive(t) || isSetPieceTarget(t)).map(sightTarget)
  const golden = getCollisionTargets().find(isBonus)
  const occluders = collectOccluders(scene, cam, skip)
  const counts = countSight(targets, cam, occluders)
  const bossFramed = e2eBoss.stage === 'active' && counts.ids.some((id) => isBossId(id))
  const byType: Record<string, number> = {}
  for (const id of counts.ids) {
    const type = enemyRegistry.get(id)?.type
    if (type) byType[type] = (byType[type] ?? 0) + 1
  }
  return {
    ...counts, levelTime: e2eLevelTime, bossStage: e2eBoss.stage, bossFramed, byType, bunch: bunching(targets, counts.ids, cam),
    boss: bossSight(targets, cam, occluders),
    goldenTarget: golden ? judgeTarget(sightTarget(golden), cam, occluders) : null,
    barker: barkerSight(counts.ids),
    wind: windNow(),
    windReads,
    chargedJellies: counts.ids.filter((id) => e2eJellies.charge.has(id)).length,
    fedGolems: counts.ids.filter((id) => e2eGolemFeeds.has(id)).length,
    freeze: { statues: e2eFreeze.statues, shatters: e2eFreeze.shatters, blocked: e2eFreeze.blocked },
  }
}

function sightTarget(t: CollisionTarget): SightTarget {
  const radius = Math.sqrt(t.radiusSq)
  const enemy = enemyRegistry.get(t.id)
  const type = enemy?.type
  const body = enemy ? drawnCentre(enemy.object, new THREE.Vector3()) : null
  return {
    id: t.id,
    position: t.getPosition().clone(),
    // A drawn-small enemy (`EnemyProps.scale`, #1369) at its own size; `radius` is already its hit radius.
    size: type && type !== 'bonus' && ENEMY_SILHOUETTE[type] !== undefined ? ENEMY_SILHOUETTE[type] * enemy.scale : 2 * radius,
    radius,
    ...(body ? { body } : {}),
  }
}

/** The phase's weak points left standing and each one's verdict, so a fight that stalls names why (#1273). */
function bossSight(targets: readonly SightTarget[], cam: THREE.Camera, occluders: readonly THREE.Mesh[]): E2EBossSight | null {
  const handle = e2eBoss.handle
  if (e2eBoss.stage !== 'active' || !handle) return null
  const state = handle.state()
  const phase = currentPhase(state)
  const parts: E2EBossSight['parts'] = []
  state.spec.weakPoints.forEach((w, i) => {
    const hp = state.hp[i]
    if (w.phase !== phase || hp <= 0) return
    const target = targets.find((t) => isBossId(t.id) && t.id.endsWith(`:${w.id}`))
    const verdict: BossPartVerdict = state.retracted.has(w.id) ? 'retracted' : target ? judgeTarget(target, cam, occluders) : 'unregistered'
    parts.push({ id: w.id, hp, verdict })
  })
  return { phase, parts }
}

/**
 * The most shootable enemies (boss weak points and props apart) inside one aim-assist circle (#1058): `TOUCH_ASSIST_RADIUS_PX` of a
 * `REFERENCE_VIEWPORT_H` tall view, like `MIN_ENEMY_PX`, so the review's 960×540 and the smoke's 1280×720 measure alike.
 */
function bunching(targets: readonly SightTarget[], shootable: readonly string[], cam: THREE.Camera): number {
  // It measures enemies: a prop the shot sets off (the sun mirror, a lava bomb, Free the Whale's floats, #1377, #1380) is shootable but no second enemy.
  const props = new Set(getCollisionTargets().filter((t) => t.kind === 'prop').map((t) => t.id))
  const ids = new Set(shootable.filter((id) => !isBossId(id) && !props.has(id)))
  const half = REFERENCE_VIEWPORT_H / 2
  const aspect = probeSize.width / probeSize.height
  const points = targets
    .filter((t) => ids.has(t.id))
    .map((t) => {
      _v.copy(t.position).project(cam)
      return { x: _v.x * half * aspect, y: _v.y * half }
    })
  return largestCluster(points, TOUCH_ASSIST_RADIUS_PX)
}

/** Weapon pickups, a junction's switch, bystanders and the hidden golden target are targets too, but no enemy. */
function isLive(t: CollisionTarget) {
  return isEnemyTarget(t) && isMounted(t)
}

/**
 * A set piece's own target the sight counts as shootable: a prop, or level 8's sluice glyph and shrine masks and level 9's cargo crates (bonus
 * targets, #1527). Not every bonus: level 1's High Striker pad and shells drew the model player's hits off the enemies
 * (the pacing step killed 96 of 163, not 105, and read bunching p90 3), nor the hidden golden target.
 */
function isSetPieceTarget(t: CollisionTarget) {
  return t.kind === 'prop' || t.id === SLUICE_GLYPH_ID || t.id.startsWith(SHRINE_MASK.idPrefix) || t.id.startsWith(CRATE_ID_PREFIX)
}

/** The hidden golden target (#1304), while it is out. */
function isBonus(t: CollisionTarget) {
  return t.id === GOLDEN_TARGET_ID && isMounted(t)
}

/** NDC of a target if it is in front of the camera and inside the viewport. */
function onScreenNDC(t: CollisionTarget, camera: THREE.Camera, out: THREE.Vector3): boolean {
  camera.getWorldDirection(_fwd)
  _v.copy(t.getPosition()).sub(camera.position)
  if (_v.dot(_fwd) <= 0) return false
  out.copy(t.getPosition()).project(camera)
  return out.z < 1 && Math.abs(out.x) <= 1 && Math.abs(out.y) <= 1
}

/** Live normal enemies, on-screen first, then nearest. Boss weak points are left out: `bossHit` is the one
 *  way a test damages a boss, so a slow run that reaches the boss's level time doesn't kill a part by accident. */
function liveTargetsByDistance(camera: THREE.Camera | null) {
  const list: { t: CollisionTarget; d: number; visible: boolean }[] = []
  const ndc = new THREE.Vector3()
  for (const t of getCollisionTargets()) {
    if (!isLive(t) || isBossTarget(t)) continue
    const d = camera ? t.getPosition().distanceToSquared(camera.position) : 0
    const visible = camera ? onScreenNDC(t, camera, ndc) : false
    list.push({ t, d, visible })
  }
  // On-screen first, then nearest.
  list.sort((a, b) => Number(b.visible) - Number(a.visible) || a.d - b.d)
  return list
}

const _aim = new THREE.Vector3()
/** Hits a game second for `autoFire`'s player mode, and the game time its last hit was due. */
let playerRate: number | null = null
/** The settled stepper fires (`playerFire`), not the frame. */
let playerOnSettle = false
let lastPlayerHit = 0
/** `killNearest`'s most hits on one victim: a jellyfish at full charge pops on its third (#1374). */
const KILL_NEAREST_MAX_HITS = FULL_CHARGE
/** A long frame's hits are capped: a player doesn't land a burst after a stall. */
const PLAYER_MAX_HITS_A_FRAME = 4

let windReads = 0

function playerFireTick(camera: THREE.Camera, rate: number) {
  const now = gameTime()
  const due = Math.min(PLAYER_MAX_HITS_A_FRAME, Math.floor((now - lastPlayerHit) * rate))
  if (due <= 0) return
  lastPlayerHit = Math.max(lastPlayerHit + due / rate, now - 1 / rate)
  if (useGameStore.getState().phase !== 'playing') return
  const shootable = new Set(readSight().ids)
  camera.getWorldPosition(_w)
  const victims = getCollisionTargets()
    .filter((t) => shootable.has(t.id))
    .map((t) => ({ t, d: t.getPosition().distanceToSquared(_w) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, due)
  if (!victims.length) return
  // The shot's look only: a real bullet, throttled on wall-clock time, would land extra hits
  // that depend on the runner's speed. processHit is the one path that hits here.
  // In a gust (#1398) the player leads into the wind (aims upwind of the target by its bend, so the tracer bows onto it),
  // and a target far enough for the bend to pass outside it is a read.
  const wind = windNow()
  if (onScreenNDC(victims[0].t, camera, _aim)) {
    projectLead(victims[0].t.getPosition(), camera, wind, _aim)
    showShotAtNDC(_aim.x, _aim.y, victims.length, wind)
  }
  const live = getCollisionTargets()
  // A hit can kill more than its target (a lava bomb's airburst, #1377): every enemy gone after the hits is a kill.
  const enemies = live.filter(isEnemyTarget)
  for (const { t, d } of victims) {
    // Flash Freeze (#1381): the bullets' own rule, along the eye→victim line: ice met before the victim takes the shot.
    // A shattered statue unregisters at once, so the next victim's line is tested against what still stands.
    const p = t.getPosition()
    const blocked = nearestIceOnSegment(_w.x, _w.y, _w.z, p.x, p.y, p.z, live, 1, 1)
    if (blocked >= 0) {
      e2eFreeze.blocked++
      processHit(live[blocked])
      continue
    }
    const read = readsTheWind(wind, bendAt(Math.sqrt(d), wind), Math.sqrt(t.radiusSq))
    if (read) windReads++
    processHit(t, true, useGameStore.getState().frenzy !== 'off', read)
  }
  // A kill unregisters its target at once (`EnemyBase.kill`).
  for (const t of enemies) if (countsInTally(t.id) && !live.includes(t)) runTally.killed.add(t.id)
}

function autoFireTick(camera: THREE.Camera) {
  if (playerRate) {
    if (!playerOnSettle) playerFireTick(camera, playerRate)
    return
  }
  const now = performance.now()
  if (now - lastAutoFire < AUTOFIRE_INTERVAL_MS) return
  if (useGameStore.getState().phase !== 'playing') return
  let best: CollisionTarget | null = null
  let bestD = Infinity
  for (const t of getCollisionTargets()) {
    if (!isLive(t) || !onScreenNDC(t, camera, _aim)) continue
    const d = t.getPosition().distanceToSquared(camera.position)
    if (d < bestD) {
      bestD = d
      best = t
    }
  }
  if (!best) return
  onScreenNDC(best, camera, _aim)
  if (fireAtNDC(_aim.x, _aim.y, camera)) lastAutoFire = now
}

const RUN_LOG_MAX = 40

/** Appends phase / level changes to `runLog`; the subscriber runs inside the store's `set`, so its stack names the caller. */
function logRunChanges(api: SCTestApi) {
  useGameStore.subscribe((next, prev) => {
    if (next.phase === prev.phase && next.currentLevel === prev.currentLevel) return
    const from = (new Error().stack ?? '').split('\n').slice(2, 6).map((l) => l.trim()).join(' < ')
    api.runLog.push({ ms: Math.round(performance.now()), frame: api.frames, phase: next.phase, level: next.currentLevel, from })
    if (api.runLog.length > RUN_LOG_MAX) api.runLog.shift()
  })
}

export function installE2EApi() {
  if (!isE2E || window.__SC_TEST__) return
  eventBus.taps.add((event) => frameEvents.add(event))
  // The medal table loads with the screens, not with this hook: a step that calls a medal API waits on `medalsReady()` first (#1201).
  let medals: typeof import('@/levels/medals') | null = null
  void import('@/levels/medals').then((m) => (medals = m))
  // Throw rather than answer "no medals" while the chunk is on its way: a slow runner's failure then says so.
  const loadedMedals = () => {
    if (!medals) throw new Error('the medals chunk (@/levels/medals) has not loaded yet')
    return medals
  }
  const api: SCTestApi = {
    frames: 0,
    avgFrameMs: 0,
    maxFrameMs: 0,
    longFrames: 0,
    programs: () => probeGl?.info.programs?.length ?? 0,
    gpuMemory: () => ({ textures: probeGl?.info.memory.textures ?? 0, geometries: probeGl?.info.memory.geometries ?? 0 }),
    cameraPose: readCameraPose,
    pointCentreColour,
    drawCalls: 0,
    triangles: 0,
    levels: () => {
      const { isLevelUnlocked } = useGameStore.getState()
      return getAllLevels().map((l) => ({
        id: l.id, name: l.name, maxScore: l.maxScore, nextLevel: l.nextLevel, unlocked: isLevelUnlocked(l.id),
        weather: e2eWeather(l.enemies), overgrowth: !!l.overgrowth,
      }))
    },
    startLevel: (id: string, seed?: number, variant?: RideVariant) => {
      resetRunTally()
      useGameStore.getState().startRun(id, { seed, variant })
    },
    startTourStage: (stage, score) => {
      resetRunTally()
      useGameStore.getState().startRun(tourStages(getAllLevels())[stage].levelId, { mode: { mode: 'grandTour', stage, score } })
    },
    variant: () => useGameStore.getState().runVariant,
    restartLevel: () => {
      resetRunTally()
      useGameStore.getState().restartRun('results')
    },
    runTally: () => ({ spawned: runTally.spawned.size, killed: runTally.killed.size, basePoints: Math.round(runTally.basePoints), airbursts: [...runTally.airbursts], drakeCatches: [...runTally.drakeCatches], squads: squadTally() }),
    golemFeeds: () => Object.fromEntries(e2eGolemFeeds),
    jellies: () => ({ charges: e2eJellies.charges, pops: e2eJellies.pops, charged: Object.fromEntries(e2eJellies.charge) }),
    levelReady: () => {
      const { sceneReady, currentLevel } = useGameStore.getState()
      return sceneReady && api.shaderWarmup?.levelId === currentLevel
    },
    setPhase: (phase: GamePhase) => useGameStore.getState().setPhase(phase),
    setSavedScores: (scores: Record<string, ScoreEntry>) => useGameStore.setState({ savedScores: scores }),
    setLeaderboards: (boards, lastInitials) =>
      useGameStore.setState(lastInitials === undefined ? { leaderboards: boards } : { leaderboards: boards, lastInitials }),
    leaderboards: () => {
      const s = useGameStore.getState()
      return { boards: s.leaderboards, lastInitials: s.lastInitials }
    },
    onlineBoard: (endpoint) => setOnlineEndpointOverride(endpoint),
    daily: () => {
      const dateKey = dailyKey(new Date())
      const s = useGameStore.getState()
      return {
        dateKey,
        seed: dailySeed(dateKey),
        level: dailyLevel(dateKey),
        runMode: s.runMode,
        savedDaily: s.savedDaily,
        streak: s.dailyStreak,
      }
    },
    spawnDigest: () => spawnDigest,
    nextWave: () => waveProbe?.() ?? null,
    waveTellSeconds: WAVE_TELL_SECONDS,
    waveEvents: [],
    audio: readAudio,
    audioBurst,
    renderAudio: (req, seed) => import('./audioRender').then((m) => m.renderAudio(req, seed)),
    phase: () => useGameStore.getState().phase,
    enemies: enemiesOnScreen,
    errors: [],
    runLog: [],
    combat: { fired: 0, hits: 0, kills: 0, bonuses: {} },
    cameraTranslation: { current: 0, max: 0 },
    cameraTrauma: { current: 0, max: 0 },
    cameraWeight: {
      roll: 0, pitch: 0, fovKick: 0, maxRoll: 0, maxPitch: 0, maxFovKick: 0, speed: 0, streaks: 0, maxStreaks: 0,
      feel: { launch: 0, dip: 0, airtime: 0, lift: 0, rumble: 0 },
      feelMax: { launch: 0, dip: 0, airtime: 0, lift: 0, rumble: 0 },
      caps: { roll: RIG_MAX_ROLL_DEG, pitch: RIG_MAX_PITCH_DEG, fovKick: MAX_FOV_KICK_DEG, streakSpeed: STREAK_SPEED_THRESHOLD },
    },
    tunnel: { spans: [], index: -1, depth: 0 },
    darkSection: { spans: [], depth: 0, flash: 0 },
    weather: null,
    weapon: null,
    holdFeedback: false,
    bulletStep: null,
    bulletsHitOnly: null,
    timerStep: null,
    timerStepMax: null,
    stopAtLevelTime: null,
    holdLevelTime: false,
    get belayHunting() {
      return belayHunting.on
    },
    set belayHunting(on: boolean) {
      belayHunting.on = on
    },
    rideRate: null,
    titleTime: null,
    titleAttractIdleMs: null,
    bullets: readBullets,
    fireShot: (x: number, y: number) => (probeCamera ? fireAtNDC(x, y, probeCamera) : false),
    shaderWarmup: null,
    programGrowth: [],
    initTimings: startupTimings,
    sceneStats: () => null,
    autoFire: (enabled: boolean, hitsPerSecond?: number, onSettle = false) => {
      autoFireEnabled = enabled
      lastAutoFire = 0
      playerRate = enabled && hitsPerSecond ? hitsPerSecond : null
      playerOnSettle = onSettle
      lastPlayerHit = gameTime()
    },
    playerFire: () => {
      if (playerRate && probeCamera) playerFireTick(probeCamera, playerRate)
    },
    killNearest: (n: number) => {
      const victims = liveTargetsByDistance(probeCamera).slice(0, Math.max(0, n))
      const first = victims[0]
      if (first?.visible && probeCamera && onScreenNDC(first.t, probeCamera, _aim)) {
        fireAtNDC(_aim.x, _aim.y, probeCamera)
      }
      // A kill: a target that takes more than one hit (a charging jellyfish, #1374) is hit until it is gone.
      for (const { t } of victims) {
        for (let hits = 0; hits < KILL_NEAREST_MAX_HITS && getCollisionTargets().includes(t); hits++) processHit(t)
      }
      return victims.length
    },
    hitGoldenTarget: () => {
      const target = getCollisionTargets().find(isBonus)
      if (target) processHit(target)
      return !!target
    },
    shootBystander: () => {
      let best: CollisionTarget | null = null
      let bestRank = Infinity
      for (const t of getCollisionTargets()) {
        if (t.kind !== 'bystander' || !isMounted(t)) continue
        const d = probeCamera ? t.getPosition().distanceToSquared(probeCamera.position) : 0
        const rank = probeCamera && onScreenNDC(t, probeCamera, _aim) ? d : d + 1e12
        if (rank < bestRank) {
          bestRank = rank
          best = t
        }
      }
      if (!best) return null
      processHit(best)
      return { id: best.id, penalty: BYSTANDER_PENALTY }
    },
    stats: () => {
      const s = useGameStore.getState()
      let liveEnemies = 0
      let onScreenEnemies = 0
      let onScreenBystanders = 0
      for (const t of getCollisionTargets()) {
        if (t.kind === 'bystander' && isMounted(t) && probeCamera && onScreenNDC(t, probeCamera, _aim)) onScreenBystanders++
        if (!isLive(t)) continue
        liveEnemies++
        if (probeCamera && onScreenNDC(t, probeCamera, _aim)) onScreenEnemies++
      }
      return {
        score: Math.round(s.score),
        kills: s.kills,
        combo: s.combo.count,
        timeRemaining: s.timeRemaining,
        phase: s.phase,
        liveEnemies,
        onScreenEnemies,
        onScreenBystanders,
        levelBystanders: bystanderCount((s.currentLevel ? getLevelConfig(s.currentLevel)?.enemies : undefined) ?? []),
        bystandersHit: s.bystandersHit.length,
        climbersSaved: s.climbersSaved,
        whippers: s.whippers,
        shotsFired: s.shotsFired,
        hits: s.hits,
        bestCombo: s.bestCombo,
        multiplier: s.combo.multiplier,
        timeScale: s.timeScale,
        frenzy: s.frenzy !== 'off',
        runSeed: s.runSeed,
        currentLevel: s.currentLevel,
      }
    },
    enemyScreenPoints: (n: number) => {
      if (!probeCamera) return []
      const out: { x: number; y: number }[] = []
      const ndc = new THREE.Vector3()
      for (const { t, visible } of liveTargetsByDistance(probeCamera)) {
        if (!visible || out.length >= n) break
        onScreenNDC(t, probeCamera, ndc)
        out.push({
          x: ((ndc.x + 1) / 2) * window.innerWidth,
          y: ((1 - ndc.y) / 2) * window.innerHeight,
        })
      }
      return out
    },
    primeCombo: (count: number) =>
      useGameStore.setState({ combo: { count, multiplier: comboMultiplier(count), lastKillTime: gameTime() } }),
    endLevel: () => {
      autoFireEnabled = false
      useGameStore.getState().setPhase('results')
    },
    medalsReady: () => medals !== null,
    medalsWon: () => {
      const s = useGameStore.getState()
      return s.currentLevel ? loadedMedals().medalsWon(s.currentLevel, medalRun(s)) : []
    },
    get longestComboMedal() {
      return loadedMedals().LONGEST_COMBO_MEDAL
    },
    levelMedalIds: (levelId) => loadedMedals().levelMedals(levelId).map((m) => m.id),
    setSavedMedals: (medals) => useGameStore.setState({ savedMedals: medals }),
    setExtraWorlds: (n) => {
      e2eLevelSelect.extraWorlds = n
    },
    shareText: (worldRank: number | null = null) => {
      const s = useGameStore.getState()
      // The portal build has no Share (#254): its bundle must not carry the share link (scripts/portal/rules.mjs).
      if (__PORTAL_BUILD__) return null
      const card = s.currentLevel ? scoreCardRun({ ...s, levelId: s.currentLevel, mode: s.runMode, worldRank }) : null
      return card ? clipboardText(sharePayload(card, 'copy')) : null
    },
    scoreCard: async (size: CardSize) => {
      const s = useGameStore.getState()
      const card = s.currentLevel ? scoreCardRun({ ...s, levelId: s.currentLevel, mode: s.runMode }) : null
      if (!card) return null
      const photo = s.ridePhoto
      const blob = await renderScoreCard(card, size, photo?.blob ?? null)
      const bitmap = await createImageBitmap(blob)
      const png = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
      const out = { width: bitmap.width, height: bitmap.height, png, fileName: scoreCardFileName(card.levelId, card.score), photo: photo !== null }
      bitmap.close()
      return out
    },
    setTimeScale: (s: number) => setTimeScaleOverride(s === 1 ? null : s),
    introAt: null,
    intro: { mode: 'ride', length: INTRO_SECONDS, handoff: INTRO_HANDOFF_SECONDS, progress: 0, height: 0, seatOffset: 0, seatAngle: 0, anchorAngle: 0, clearance: 0, marks: null, goOffset: null, orbitSeconds: 0, seconds: null, skipped: false },
    photo: { on: false, yaw: 0, pitch: 0, radius: 0, offset: 0, clearance: 0 },
    ridePhoto: {
      at: null,
      flashed: false,
      get taken() { return photoPose.taken },
      get parts() { return photoPose.count },
      get poseMs() { return photoPose.ms },
      get width() { return useGameStore.getState().ridePhoto?.width ?? 0 },
      get height() { return useGameStore.getState().ridePhoto?.height ?? 0 },
      get bytes() { return useGameStore.getState().ridePhoto?.blob.size ?? null },
    },
    killCam: {
      get frames() { return useGameStore.getState().killCam?.frames.length ?? 0 },
      get killIndex() { return useGameStore.getState().killCam?.killIndex ?? null },
      get width() { return useGameStore.getState().killCam?.width ?? 0 },
      get captures() { return killCamStats.captures },
      get captureMs() { return killCamStats.captures ? killCamStats.ms / killCamStats.captures : 0 },
    },
    rideTo: null,
    rideSpeed: null,
    get rideProgress() { return rideProgress() },
    rideFastest: null,
    rideBeats: () => e2eRide.beats,
    sight: readSight,
    mirrors: () => ({ ...e2eMirrors }),
    shootReflection: () => {
      const reflection = getCollisionTargets().find((t) => t.kind === 'decoy' && isMounted(t))
      if (reflection) processHit(reflection)
      return reflection !== undefined
    },
    graphics: () => {
      const { quality, reducedMotion } = useSettingsStore.getState()
      return { quality, profile: qualityProfile(quality), adaptiveSteps: getAdaptiveSteps(), reducedMotion }
    },
    triggerHeld: () => getPointerState().down,
    aimPoint: () => {
      const p = getPointerState()
      return { x: p.x, y: p.y }
    },
    summonBoss: () => { e2eBoss.summon = useGameStore.getState().runId },
    boss: readBoss,
    view: readView,
    bossHit,
    breakTrackAt: breakSpanAt,
    projectileHit,
    bossStep: null,
    bossEvents: { spawn: 0, hit: 0, defeated: 0, tell: {} },
    fireworks: readFireworks,
    bridge: () => {
      const { mounted, cuts, cutAt, fell, escaped } = e2eBridge
      return mounted ? { cuts, cutAt, fell, escaped } : null
    },
    striker: readStriker,
    whaleRescue: () => (e2eWhale.mounted ? { shot: e2eWhale.shot, floats: e2eWhale.floats, freed: e2eWhale.freed, rammed: e2eWhale.rammed, ramHeld: e2eWhale.ramHeld } : null),
    freeWhale: () => useGameStore.getState().freeWhale(),
    moorings: () => (e2eMoorings.mounted ? { ...e2eMoorings } : null),
    slipMoorings: () => {
      for (const t of getCollisionTargets().filter((c) => c.id.startsWith(SHACKLE_ID_PREFIX))) processHit(t, false)
      return e2eMoorings.releasedAt !== null
    },
    ringBell: () => {
      for (let i = 0; i <= RING_NOTCHES; i++) {
        const pad = getCollisionTargets().find((t) => t.id === STRIKER_PAD_ID)
        if (!pad) return i > 0 // the ringing hit takes the pad down
        processHit(pad, false)
      }
      return false
    },
    mammoth: readMammoth,
    crackMammoth: (hits) => {
      for (let i = 0; i < hits; i++) {
        const block = getCollisionTargets().find((t) => t.id === ICE_BLOCK_ID)
        if (!block) return i // the bursting hit takes the block down
        processHit(block, false)
      }
      return hits
    },
    sluice: readSluice,
    shutFalls: () => {
      for (let i = 0; i <= e2eSluice.hitsToShut; i++) {
        const glyph = getCollisionTargets().find((t) => t.id === SLUICE_GLYPH_ID)
        if (!glyph) return i > 0 // the shutting hit takes the glyph down
        processHit(glyph, false)
      }
      return false
    },
    shootShell: () => {
      const shell = getCollisionTargets().find((t) => t.id.startsWith(SHELL_ID_PREFIX))
      if (shell) processHit(shell)
      return !!shell
    },
    bigScreen: () => {
      return e2eBigScreen.read?.() ?? null
    },
    shootFeedDrone: () => {
      const drone = getCollisionTargets().find((t) => t.id === e2eBigScreen.read?.().droneId)
      if (drone) processHit(drone)
      return !!drone
    },
    deaths: readDeaths,
    particles: () => ({ ...e2eParticles }),
    grid: () => {
      if (!e2eGrid.mounted) return null
      const { litShare, dusk, flash, relit, districts } = e2eGrid
      return { litShare, dusk, flash, relit, districts }
    },
    weaponState: () => {
      const { weapon } = useGameStore.getState()
      const now = gameTime()
      return { active: activeWeapon(weapon, now).id, pickup: weapon.id, remaining: pickupRemaining(weapon, now) }
    },
    pickups: readPickups,
    trackSwitch: readSwitch,
    overgrowth: () => ({ ...overgrowthTally, lostSeconds: rideDragLost() }),
  }
  eventBus.on('boss:spawn', () => { api.bossEvents.spawn += 1 })
  eventBus.on('boss:hit', () => { api.bossEvents.hit += 1 })
  eventBus.on('boss:defeated', () => { api.bossEvents.defeated += 1 })
  for (const event of new Set(Object.values(BOSS_SPECS).map((s) => s.tell.event))) {
    if (event !== undefined) eventBus.on(event, () => { api.bossEvents.tell[event] = (api.bossEvents.tell[event] ?? 0) + 1 })
  }
  eventBus.on(OVERGROWTH_EVENT, (kind: unknown) => {
    if (kind === 'grow') overgrowthTally.grown += 1
    else if (kind === 'cut') overgrowthTally.cut += 1
    else if (kind === 'snag') overgrowthTally.snagged += 1
  })
  eventBus.on('weapon:fire', () => { api.combat.fired += 1 })
  eventBus.on('enemy:hit', () => { api.combat.hits += 1 })
  eventBus.on('score-popup:screen', (e: unknown) => {
    const { label } = e as { label?: string }
    if (label) api.combat.bonuses[label] = (api.combat.bonuses[label] ?? 0) + 1
  })
  eventBus.on('enemy:killed', (e: unknown) => {
    api.combat.kills += 1
    const { score, multiplier } = e as EnemyKilledEvent
    runTally.basePoints += score / multiplier
  })
  const onWave = (kind: 'incoming' | 'announce') => (label: unknown) => {
    const w = waveProbe?.()
    api.waveEvents.push({ kind, label: String(label), ms: performance.now(), levelTime: w?.levelTime ?? null, due: w?.due ?? null, lastTick: w?.lastTick ?? null })
  }
  eventBus.on('wave:incoming', onWave('incoming'))
  eventBus.on('wave:announce', onWave('announce'))
  window.addEventListener('error', (e) => api.errors.push(String(e.error?.stack ?? e.message)))
  window.addEventListener('unhandledrejection', (e) => api.errors.push(String(e.reason)))
  window.__SC_TEST__ = api
  logRunChanges(api)
}

/** Spin (max 20 ms) until AudioContext.currentTime moves, which it does mid-task. */
function waitForAudioTick() {
  const ctx = audioContext()
  const t0 = ctx.currentTime
  const deadline = performance.now() + 20
  while (ctx.currentTime === t0 && performance.now() < deadline) { /* spin */ }
}

/** Spin (max 100 ms) until AudioContext.currentTime has moved `seconds`. */
function waitForAudioTime(seconds: number) {
  const ctx = audioContext()
  const t0 = ctx.currentTime
  const deadline = performance.now() + 500
  while (ctx.currentTime - t0 < seconds && performance.now() < deadline) { /* spin */ }
}

const BURST_WEAPONS = ['blaster', 'spread', 'rapid', 'piercing'] as const
/** Kills a little apart on the audio clock, as a real fight's are. */
const BURST_KILL_SPACING_S = 0.035
/** The first kill's chain: a step above the top tier, falling to the 1× tier by the last. */
const BURST_TOP_COMBO = COMBO_TIERS[TOP_TIER].minCount + 1

async function audioBurst(shots: number, kills: number) {
  if (!isAudioReady()) await initAudio()
  const { currentLevel } = useGameStore.getState()
  await sfx().prepare(currentLevel, (currentLevel ? getLevelConfig(currentLevel)?.biome : undefined) ?? 'themePark')
  ;(await loadArcade()).resetVoiceStats()
  const s = sfx()
  const killsBefore = s.killsPlayed()
  for (let i = 0; i < shots; i++) {
    s.fire(i % 2 === 1, BURST_WEAPONS[i % BURST_WEAPONS.length])
    if (i < kills) {
      waitForAudioTime(BURST_KILL_SPACING_S)
      const combo = Math.ceil(((kills - i) / kills) * BURST_TOP_COMBO)
      s.hit(combo, null)
      s.kill(combo, 'pop', null)
    }
    waitForAudioTick()
  }
  const killsPlayed = s.killsPlayed() - killsBefore
  s.waveIncoming()
  return { ...readAudio(), killsPlayed }
}

function readAudio(): E2EAudio {
  const d = droppedSounds()
  return {
    ready: isAudioReady(),
    engineLoaded: scrimPlayer() !== null,
    sfxNodes: sfx().nodeCount(),
    sfxVoices: sfx().voices(),
    musicDucked: isMusicDucked(),
    pauseMix: isPauseMixOn(),
    dropped: d.count,
    lastDrop: d.last,
    music: isAudioReady() ? musicState() : { buses: [], fades: [] },
    scrim: scrimPlayer()?.scrimState() ?? null,
  }
}

const _poseDir = new THREE.Vector3()
const _posePos = new THREE.Vector3()

function readCameraPose() {
  const cam = probeCamera
  if (!cam) return null
  cam.getWorldDirection(_poseDir)
  const p = cam.getWorldPosition(_posePos)
  return { position: [p.x, p.y, p.z] as [number, number, number], forward: [_poseDir.x, _poseDir.y, _poseDir.z] as [number, number, number] }
}

function pointCentreColour(name: string): [number, number, number, number] | null {
  const gl = probeGl
  const source = probeScene?.getObjectByName(name)
  if (!gl || !(source instanceof THREE.Points)) return null
  // The first vertex's attributes, at the origin
  const geometry = new THREE.BufferGeometry()
  const attributes = source.geometry.attributes as Record<string, THREE.BufferAttribute>
  for (const [key, attr] of Object.entries(attributes)) {
    const values = new Float32Array(attr.itemSize)
    if (key !== 'position') for (let c = 0; c < attr.itemSize; c++) values[c] = attr.getComponent(0, c)
    geometry.setAttribute(key, new THREE.BufferAttribute(values, attr.itemSize))
  }
  const scene = new THREE.Scene()
  scene.add(new THREE.Points(geometry, source.material))
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 100)
  camera.position.set(0, 0, 10)
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType })
  const prevTarget = gl.getRenderTarget()
  const prevClear = gl.getClearColor(new THREE.Color())
  const prevAlpha = gl.getClearAlpha()
  gl.setRenderTarget(target)
  gl.setClearColor(0x808080, 1)
  gl.clear()
  gl.render(scene, camera)
  const px = new Float32Array(4)
  gl.readRenderTargetPixels(target, 0, 0, 1, 1, px)
  gl.setRenderTarget(prevTarget)
  gl.setClearColor(prevClear, prevAlpha)
  target.dispose()
  geometry.dispose()
  return [px[0], px[1], px[2], px[3]]
}

/** Canvas element captured by <E2EFrameProbe> for view(). */
let probeCanvas: HTMLCanvasElement | null = null
let probeGl: THREE.WebGLRenderer | null = null
let probeScene: THREE.Scene | null = null
let probeDpr = 1

function readView(): E2EView | null {
  const cam = probeCamera
  const canvas = probeCanvas
  if (!cam || !canvas) return null
  const r = canvas.getBoundingClientRect()
  const persp = cam instanceof THREE.PerspectiveCamera ? cam : null
  const hFov = persp
    ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2) * persp.aspect))
    : null
  return {
    cameraAspect: persp ? persp.aspect : null,
    canvasAspect: r.height > 0 ? r.width / r.height : 0,
    canvasWidth: r.width,
    canvasHeight: r.height,
    bufferWidth: canvas.width,
    bufferHeight: canvas.height,
    dpr: probeDpr,
    fov: persp ? persp.fov : null,
    hFov,
  }
}

/** Mount inside <Canvas>. Counts frames and samples renderer stats. */
export default function E2EFrameProbe() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const api = window.__SC_TEST__
    if (api) api.sceneStats = () => collectSceneStats(scene)
  }, [scene])
  useFrame((state, delta) => {
    const api = window.__SC_TEST__
    if (!api) return
    if (gpuSync) waitForGpu(gl)
    probeCamera = state.camera
    probeSize = state.size
    probeCanvas = state.gl.domElement
    probeGl = state.gl
    probeScene = state.scene
    probeDpr = state.viewport.dpr
    if (autoFireEnabled) autoFireTick(state.camera)
    // Post-processing renders several passes per frame, and three.js resets
    // gl.info on every render() call by default. Accumulate manually instead:
    // read last frame's totals, then reset before this frame renders.
    if (gl.info.autoReset) gl.info.autoReset = false
    api.frames += 1
    const ms = delta * 1000
    api.avgFrameMs = api.avgFrameMs === 0 ? ms : api.avgFrameMs + (ms - api.avgFrameMs) / 120
    if (ms > api.maxFrameMs) api.maxFrameMs = ms
    if (ms >= LONG_FRAME_MS) api.longFrames++
    api.drawCalls = gl.info.render.calls
    api.triangles = gl.info.render.triangles
    gl.info.reset()
    noteProgramGrowth(api, gl.info.programs?.length ?? 0)
  })
  return null
}

function collectSceneStats(scene: THREE.Scene): SceneStats {
  const env = scene.environment
  const stats: SceneStats = {
    objects: 0,
    triangles: 0,
    byName: {},
    environment: env
      ? { name: env.name, intensity: scene.environmentIntensity, bakeMs: (env.userData.bakeMs as number | undefined) ?? null }
      : null,
  }
  scene.traverseVisible((o) => {
    const m = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number }
    // A fleet's enemy (`enemyFleet.ts`) is on no layer while the fleet's instances draw it.
    if (!m.isMesh || !m.geometry || m.layers.mask === 0) return
    const g = m.geometry
    const verts = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
    const tris = Math.floor(verts / 3) * (m.isInstancedMesh ? (m.count ?? 1) : 1)
    // A depth prepass (the gym hall's, #1153) draws a mesh's own geometry again with no colour: not another object.
    if (!Array.isArray(m.material) && !m.material.colorWrite) return
    stats.objects += 1
    stats.triangles += tris
    if (m.name) {
      const key = m.name
      const e = (stats.byName[key] ??= { objects: 0, triangles: 0 })
      e.objects += 1
      e.triangles += tris
    }
  })
  return stats
}
