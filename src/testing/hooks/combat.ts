/** Shooting: the counters, bullets, the auto-fire and model player, kills on demand and the run's stats. */
import { projectLead } from '@/combat/AimSystem'
import { type CollisionTarget, getCollisionTargets, isEnemyTarget, processHit } from '@/combat/CollisionManager'
import { BELAY_SAVED_EVENT, type BelayEvent } from '@/combat/belayEvent'
import { BYSTANDER_HIT_EVENT, bystanderCount, type BystanderHitEvent } from '@/combat/bystanders'
import { COMBO_MILESTONE_EVENT, milestoneCall } from '@/combat/comboMilestones'
import { comboMultiplier } from '@/combat/comboTiers'
import { TRICKS, TRICK_POINTS } from '@/combat/trickShots'
import { useSettingsStore } from '@/store/useSettingsStore'
import { bendAt, readsTheWind } from '@/combat/crosswind'
import { windNow } from '@/combat/crosswind.hot'
import { BONUS_SCORED_EVENT, type BonusScoredEvent, type EnemyKilledEvent } from '@/combat/hitFeedback'
import { STATUE_SHATTERED_EVENT, type StatueShatteredEvent } from '@/combat/flashFreeze'
import { nearestIceOnSegment } from '@/combat/projectiles/bulletMotion.hot'
import { fireAtNDC, showShotAtNDC } from '@/combat/useShooting'
import { blastTargets, fireShowstopper } from '@/combat/showstopperBlast'
import { eventBus } from '@/core/EventBus'
import type { BossHitEvent } from '@/entities/bosses/BossBase'
import { comboTime, gameTime } from '@/core/gameClock'
import { mirrorX } from '@/combat/mirror'
import { getPointerState } from '@/input/pointerInput'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { FULL_CHARGE } from '@/levels/jellyCharge'
import { BYSTANDER_PENALTY } from '@/levels/scoring'
import { targetsHit, useGameStore } from '@/store/useGameStore'
import * as THREE from 'three'
import { COMBO_LAPSES } from '@/combat/comboRuntime.hot'
import { countsInTally } from '../e2eDefaults'
import { belayHunting, e2eBoss, e2eBullets, e2eFreeze, runTally } from '../e2eState'
import { chainAtRisk } from '../chainKeeper'
import { nearerTarget } from '../nearerTarget'
import { _aim, _v, _w, isBonus, isBossTarget, isLive, isMounted, onScreenNDC, probe, modelPlayer } from './shared'
import { readSight } from './sight'
import type { SCTestApi } from '../e2eHook'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Counts of 'weapon:fire' / 'enemy:hit' / 'enemy:killed' since load, and of each labelled kill bonus's popup (`Echo!`, #1410). */
    combat: { fired: number; hits: number; kills: number; bonuses: Record<string, number> }
    /** Freeze transient feedback (muzzle flash, hitmarker) at its peak for screenshots. */
    holdFeedback: boolean
    /** Seconds every live bullet flies per frame instead of the frame time, and no bullet expires;
     *  0 freezes them (e.g. a fresh one at the muzzle), null is normal play. */
    bulletStep: number | null
    /** Bullets hit only collision targets whose id starts with this (`'boss:'`: the boss step's real bullet, which a regular
     *  enemy crossing its path must not take, #1046); null is normal play. */
    bulletsHitOnly: string | null
    /** Drawn bullets (#165): count, largest screen radius (fraction of canvas height) now and since load, newest one's CSS px point. */
    bullets: () => E2EBullets
    /** Fire one real shot through NDC (x, y), like a click there. False if not fired (phase, fire delay). */
    fireShot: (x: number, y: number) => boolean
    /** Every 100 ms (real time, at most once per rendered frame) aim at the nearest
     *  live on-screen enemy and fire a real bullet through the pool. With `hitsPerSecond` (#925: the pacing step and the
     *  ride review) it plays as a player instead, on the game clock so any runner gets the same run: that many hits a game
     *  second on the nearest targets `sight()` counts shootable, the shot's look with no colliding bullet (`showShotAtNDC`) and each hit through processHit, the only path that hits.
     *  `onSettle` (the pacing step, #1273): no frame fires; the settled stepper calls `playerFire()` once the step has settled. */
    autoFire: (enabled: boolean, hitsPerSecond?: number, onSettle?: boolean) => void
    /** What autofire's real bullets did since it was last turned on: the frames it was due to fire, how many of those had an
     *  enemy on screen, and on how many it fired. All three are read on the same frame (#3107). */
    autoFireLog: { due: number; sighted: number; fired: number }
    /**
     * The player mode's hits due by the game clock, now (`autoFire(true, rate, true)`). On a frame, the hits landed on the
     * first frame after a step, while the React work that step started (an enemy's fly-in ending, a wait ending: its target
     * registers in an effect) had landed or not depending on the runner: a target in sight on one run was not yet a
     * target on another, the hit went elsewhere, and level 6's Medusa fight ran late enough on CI to stall (#1273).
     */
    playerFire: () => void
    /** A Showstopper (#2353): whether one is loaded; set it to load or empty it. */
    showstopper: boolean
    /** Whether the player has ever fired a Showstopper (#3267); set it false to have the next one loaded show its how-to line. */
    showstopperFired: boolean
    /** Whether the run is its rider's first (`levels/firstRide.ts`); set it false for the calls every later ride has. */
    firstRide: boolean
    /** Fires a loaded one round whichever enemy the rider can shoot puts the most of them in the blast; returns how many, 0 unfired
     *  with fewer than `atLeast`. `onBoss`: only round the boss's weak points open to shots, counting those. */
    fireShowstopper: (atLeast: number, onBoss?: boolean) => number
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
    /** Set the live combo chain to `count` kills, the last one now (the combo clock), so the next kill extends it. */
    primeCombo: (count: number) => void
    /** The showman's call for a chain of `milestone` (25, 50, 75, 100), as the store sends it (#2513); the chain stays as it is. Returns its words. */
    callMilestone: (milestone: number) => string
    /** The longest trick call on a target at (`screenX`, `screenY`), CSS px (#2513); it scores nothing. */
    callTrick: (screenX: number, screenY: number) => void
    /** Whether pointer input has the trigger held (released on blur / tab hide). */
    triggerHeld: () => boolean
    /** The shared aim point (CSS px), whichever device moved it last (pointer or gamepad, #819). */
    aimPoint: () => { x: number; y: number }
  }
}

export interface SCTestStats {
  score: number
  kills: number
  /** The results' and HUD's "N of M hit": `targetsHit` of `totalEnemies` (#1745). */
  targetsHit: number
  totalEnemies: number
  combo: number
  /** Chains lapsed this page (`COMBO_LAPSES`, #2170): a fall in `combo` without one is a hazard's break. */
  comboLapses: number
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

function readBullets(): E2EBullets {
  const b = e2eBullets
  let newest: E2EBullets['newest'] = null
  if (b.hasNewest && probe.camera) {
    _v.copy(b.newest).project(probe.camera)
    if (_v.z < 1) newest = { x: ((_v.x + 1) / 2) * probe.size.width, y: ((1 - _v.y) / 2) * probe.size.height }
  }
  return { drawn: b.drawn, screenFrac: b.screenFrac, maxScreenFrac: b.maxScreenFrac, newest }
}

const AUTOFIRE_INTERVAL_MS = 100
/** When the gun last fired, whoever pulled: autofire waits its interval from there, so the gun's own fire delay never refuses it. */
let lastShotAt = 0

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

/** Hits a game second for `autoFire`'s player mode, and the game time its last hit was due. */
let playerRate: number | null = null

/** The settled stepper fires (`playerFire`), not the frame. */
let playerOnSettle = false
let lastPlayerHit = 0
/** Its last pull, counted down from 0 so none is a real shot's (`lastShot.serial`). */
let playerPull = 0

/** `killNearest`'s most hits on one victim: a jellyfish at full charge pops on its third (#1374). */
const KILL_NEAREST_MAX_HITS = FULL_CHARGE

/** A long frame's hits are capped: a player doesn't land a burst after a stall. */
const PLAYER_MAX_HITS_A_FRAME = 4

function playerFireTick(camera: THREE.Camera, rate: number) {
  const now = gameTime()
  const due = Math.min(PLAYER_MAX_HITS_A_FRAME, Math.floor((now - lastPlayerHit) * rate))
  if (due <= 0) return
  lastPlayerHit = Math.max(lastPlayerHit + due / rate, now - 1 / rate)
  if (useGameStore.getState().phase !== 'playing') return
  const shootable = new Set(readSight().ids)
  camera.getWorldPosition(_w)
  const nearest = getCollisionTargets()
    .filter((t) => shootable.has(t.id))
    .map((t) => ({ t, id: t.id, d: t.getPosition().distanceToSquared(_w) }))
    .sort(nearerTarget)
  // A 2×+ chain about to lapse (#2182): the nearest open boss weak point takes the first hit, which keeps the chain (#2170).
  const { combo } = useGameStore.getState()
  if (chainAtRisk(combo.count, comboTime() - combo.lastKillTime, rate)) {
    const retracted = e2eBoss.handle?.state().retracted
    const open = nearest.findIndex(({ t }) => isBossTarget(t) && !retracted?.has(t.id.slice(t.id.lastIndexOf(':') + 1)))
    if (open > 0) nearest.unshift(...nearest.splice(open, 1))
  }
  const victims = nearest.slice(0, due)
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
    if (read) modelPlayer.windReads++
    // Each of its hits is a pull of its own, however many a long frame brings: never a Two for One (#2459).
    processHit(t, true, useGameStore.getState().frenzy !== 'off', read, --playerPull)
  }
  // A kill unregisters its target at once (`EnemyBase.kill`).
  for (const t of enemies) if (countsInTally(t.id) && !live.includes(t)) runTally.killed.add(t.id)
}

function fireBestShowstopper(camera: THREE.Camera, atLeast: number, onBoss: boolean): number {
  if (!useGameStore.getState().showstopper) return 0
  const shootable = new Set(readSight().ids)
  const seen = getCollisionTargets().filter((t) => shootable.has(t.id) && isEnemyTarget(t) && isBossTarget(t) === onBoss)
  let best = 0
  let at = { x: 0, y: 0 }
  for (const t of seen) {
    if (!onScreenNDC(t, camera, _aim)) continue
    const taken = blastTargets(_aim.x, _aim.y, camera)
    const n = seen.filter((s) => taken.includes(s)).length
    if (n > best) {
      best = n
      at = { x: _aim.x, y: _aim.y }
    }
  }
  if (best < atLeast) return 0
  const enemies = getCollisionTargets().filter(isEnemyTarget)
  if (!fireShowstopper(at.x, at.y, camera)) return 0
  for (const t of enemies) if (countsInTally(t.id) && !getCollisionTargets().includes(t)) runTally.killed.add(t.id)
  return best
}

function countOnScreen(camera: THREE.Camera) {
  let n = 0
  for (const t of getCollisionTargets()) if (isLive(t) && onScreenNDC(t, camera, _aim)) n++
  return n
}

function autoFireTick(camera: THREE.Camera, log: SCTestApi['autoFireLog']) {
  if (playerRate) {
    if (!playerOnSettle) playerFireTick(camera, playerRate)
    return
  }
  if (performance.now() - lastShotAt < AUTOFIRE_INTERVAL_MS) return
  if (useGameStore.getState().phase !== 'playing') return
  log.due++
  // Counted apart from the pick below, so a pick that finds nothing still shows.
  if (countOnScreen(camera) > 0) log.sighted++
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
  if (fireAtNDC(_aim.x, _aim.y, camera)) log.fired++
}

/** Adds `points` to the run's score from `source` (#1746): every `addScore` and penalty has one, or the review shows `other` (#2011). */
function tallyScore(source: string, points: number) {
  if (points) runTally.scoreBy[source] = (runTally.scoreBy[source] ?? 0) + points
}

export default defineHook({
  install: (api) => {
    eventBus.on('weapon:fire', () => {
      api.combat.fired += 1
      lastShotAt = performance.now()
    })
    eventBus.on('enemy:hit', () => { api.combat.hits += 1 })
    eventBus.on('score-popup:screen', (e: unknown) => {
      const { label } = e as { label?: string }
      if (label) api.combat.bonuses[label] = (api.combat.bonuses[label] ?? 0) + 1
    })
    eventBus.on('enemy:killed', (e: unknown) => {
      api.combat.kills += 1
      const { score, multiplier, bossPart, label, trick = 0 } = e as EnemyKilledEvent
      // A trick shot's points are a bonus on the kill, at the multiplier like `BONUS_SCORED_EVENT`'s (#2459).
      const base = score / multiplier - trick
      runTally.basePoints += base + trick
      tallyScore(bossPart ? 'boss' : trick ? 'kills' : label ?? 'kills', base)
      tallyScore('combo', base * (multiplier - 1))
      tallyScore('tricks', trick * multiplier)
      if (trick) runTally.tricks.push({ call: label!, at: Math.round(gameTime() * 100) / 100 })
    })
    // A boss hit's share of its part's points (#2252); a part's break is its kill's, above.
    eventBus.on('boss:hit', (e: unknown) => {
      const { score, multiplier } = e as BossHitEvent
      runTally.basePoints += score / multiplier
      tallyScore('boss', score / multiplier)
      tallyScore('combo', score - score / multiplier)
    })
    eventBus.on(STATUE_SHATTERED_EVENT, (e: unknown) => tallyScore('shatter', (e as StatueShatteredEvent).score))
    // A bonus's `score` is what it added, already at the multiplier (#2011: tallied at it twice, levels 5 and 8 showed `other -2222`).
    eventBus.on(BONUS_SCORED_EVENT, (e: unknown) => tallyScore('bonus', (e as BonusScoredEvent).score))
    eventBus.on(BYSTANDER_HIT_EVENT, (e: unknown) => tallyScore('bystanders', -(e as BystanderHitEvent).penalty))
    eventBus.on(BELAY_SAVED_EVENT, (e: unknown) => tallyScore('saves', (e as BelayEvent).points * useGameStore.getState().combo.multiplier))
    return {
      combat: { fired: 0, hits: 0, kills: 0, bonuses: {} },
      holdFeedback: false,
      bulletStep: null,
      bulletsHitOnly: null,
      autoFireLog: { due: 0, sighted: 0, fired: 0 },
      get belayHunting() {
        return belayHunting.on
      },
      set belayHunting(on: boolean) {
        belayHunting.on = on
      },
      bullets: readBullets,
      fireShot: (x: number, y: number) => (probe.camera ? fireAtNDC(x, y, probe.camera) : false),
      autoFire: (enabled: boolean, hitsPerSecond?: number, onSettle = false) => {
        modelPlayer.autoFire = enabled
        if (enabled) api.autoFireLog = { due: 0, sighted: 0, fired: 0 }
        playerRate = enabled && hitsPerSecond ? hitsPerSecond : null
        playerOnSettle = onSettle
        lastPlayerHit = gameTime()
      },
      playerFire: () => {
        if (playerRate && probe.camera) playerFireTick(probe.camera, playerRate)
      },
      get showstopper() {
        return useGameStore.getState().showstopper
      },
      set showstopper(showstopper: boolean) {
        useGameStore.setState({ showstopper })
      },
      get showstopperFired() {
        return useSettingsStore.getState().showstopperFired
      },
      set showstopperFired(showstopperFired: boolean) {
        useSettingsStore.setState({ showstopperFired })
      },
      get firstRide() {
        return useGameStore.getState().firstRide
      },
      set firstRide(firstRide: boolean) {
        useGameStore.setState({ firstRide })
      },
      fireShowstopper: (atLeast: number, onBoss = false) => (probe.camera ? fireBestShowstopper(probe.camera, atLeast, onBoss) : 0),
      killNearest: (n: number) => {
        const victims = liveTargetsByDistance(probe.camera).slice(0, Math.max(0, n))
        const first = victims[0]
        if (first?.visible && probe.camera && onScreenNDC(first.t, probe.camera, _aim)) {
          fireAtNDC(_aim.x, _aim.y, probe.camera)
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
          const d = probe.camera ? t.getPosition().distanceToSquared(probe.camera.position) : 0
          const rank = probe.camera && onScreenNDC(t, probe.camera, _aim) ? d : d + 1e12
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
        let onScreenBystanders = 0
        for (const t of getCollisionTargets()) {
          if (t.kind === 'bystander' && isMounted(t) && probe.camera && onScreenNDC(t, probe.camera, _aim)) onScreenBystanders++
          if (!isLive(t)) continue
          liveEnemies++
        }
        return {
          score: Math.round(s.score),
          kills: s.kills,
          targetsHit: targetsHit(s),
          totalEnemies: s.totalEnemies,
          combo: s.combo.count,
          comboLapses: COMBO_LAPSES.count,
          timeRemaining: s.timeRemaining,
          phase: s.phase,
          liveEnemies,
          onScreenEnemies: probe.camera ? countOnScreen(probe.camera) : 0,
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
        if (!probe.camera) return []
        const out: { x: number; y: number }[] = []
        const ndc = new THREE.Vector3()
        for (const { t, visible } of liveTargetsByDistance(probe.camera)) {
          if (!visible || out.length >= n) break
          onScreenNDC(t, probe.camera, ndc)
          out.push({
            x: ((mirrorX() * ndc.x + 1) / 2) * window.innerWidth,
            y: ((1 - ndc.y) / 2) * window.innerHeight,
          })
        }
        return out
      },
      primeCombo: (count: number) =>
        useGameStore.setState({ combo: { count, multiplier: comboMultiplier(count), lastKillTime: comboTime() } }),
      callMilestone: (milestone: number) => {
        eventBus.emit(COMBO_MILESTONE_EVENT, milestone)
        return milestoneCall(milestone)
      },
      callTrick: (screenX: number, screenY: number) =>
        eventBus.emit('score-popup:screen', { screenX, screenY, score: TRICK_POINTS, trick: TRICK_POINTS, call: TRICKS.lastChance }),
      triggerHeld: () => getPointerState().down,
      aimPoint: () => {
        const p = getPointerState()
        return { x: p.x, y: p.y }
      },
    }
  },
  frame: (api, state) => {
    if (modelPlayer.autoFire) autoFireTick(state.camera, api.autoFireLog)
  },
})
