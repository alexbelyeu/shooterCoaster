/**
 * Shared tuning + helpers for the combat hit-feedback pack (issue #14):
 * muzzle flash + tracer, hitmarker, enemy hit flash / kill pop.
 *
 * Events (all on `eventBus`):
 *   'weapon:fire'   — no payload; a bullet actually left the barrel.
 *   'enemy:hit'     — EnemyHitEvent (reused object, read synchronously).
 *   'enemy:killed'  — EnemyKilledEvent, emitted after the kill pop (LevelAudio plays the kill sound from it).
 *
 * Durations are in *game* milliseconds: consumers advance them with
 * `delta * timeScale` so slow-mo stretches them.
 */
import type * as THREE from 'three'
import type { KillSound } from '@/audio/sfxDesign'
import type { WeaponId } from './weapons/weaponTypes'

export interface EnemyKilledEvent {
  position: THREE.Vector3
  combo: number
  multiplier: number
  score: number
  /** An enemy's kill timbre (its death style's). */
  sound?: KillSound
  /** A boss weak point's id instead: the engine picks that part's sound. */
  bossPart?: string
  /** The big score popup (`ScorePopups`): set on the kill that defeats a boss (with its `bossPart`), a champion's fall and the encore's last prize, never from the score alone. */
  big?: true
  /** Its popup's label: why it scored more than its type (a sand wake "Unearthed!", #1361; "Read the Wind!", #1398). */
  label?: string
  /** Of its points before the multiplier, a trick shot's (#2459, `trickShots.ts`): its label is the trick's call. */
  trick?: number
}

/** Points that are no kill (`emitBonus`): a labelled popup and an optional kill timbre, no combo, hitmarker or kick; `score` is what it added, as a kill's. */
export const BONUS_SCORED_EVENT = 'score:bonus'
export interface BonusScoredEvent {
  position: { x: number; y: number; z: number }
  score: number
  multiplier: number
  label: string
  big?: true
  /** None for a set piece, which plays its own. */
  sound?: KillSound
}

/** Muzzle flash lifetime. */
export const MUZZLE_FLASH_MS = 60
/** Enemy white flash + 1.2x pop between the hit and the explosion. */
export const ENEMY_HIT_FLASH_MS = 80
export const KILL_POP_SCALE = 1.2

/**
 * NDC aim point, weapon and wind of the last shot; set by `fireAtNDC` just before 'weapon:fire'. `serial` counts the run's
 * shots, so a per-frame reader (a storm puff shying from a near miss) can tell a new one.
 */
export const lastShot: { x: number; y: number; weapon: WeaponId; serial: number; wind: number; player: Player } = { x: 0, y: 0, weapon: 'blaster', serial: 0, wind: 0, player: 0 }

/** Who pulled a trigger: 1 is the second player's gamepad, in two guns at once (#2693). */
export type Player = 0 | 1

/**
 * Whose hit or kill is being answered right now, null for one nobody made: set round a hit (`processHit`) and a kill's end (`finishKillPop`),
 * so what listens to their events can read it. `kills`: each player's this run.
 */
export const shooter: { now: Player | null; kills: [number, number] } = { now: null, kills: [0, 0] }

/** Runs `answer` as `by`'s doing: what a hit sets off later (a dropped bomb's blast, a kill pop's end) is still that player's. */
export function creditTo(by: Player | null, answer: () => void): void {
  const outer = shooter.now
  shooter.now = by
  answer()
  shooter.now = outer
}

/** `wind`: the gust's signed strength at the shot (#1398, `crosswind.ts`), which bends its tracer. */
export function recordShot(ndcX: number, ndcY: number, weapon: WeaponId = 'blaster', wind = 0, player: Player = 0): void {
  lastShot.x = ndcX
  lastShot.y = ndcY
  lastShot.weapon = weapon
  lastShot.wind = wind
  lastShot.player = player
  lastShot.serial++
}

/** Each player's camera-space muzzle tip, set every frame by their `WeaponViewModel`; BulletPool draws fresh bullets from it. */
export const muzzleTips = [{ x: 0, y: 0, z: 0, ready: false }, { x: 0, y: 0, z: 0, ready: false }]

/** Test-only (e2e `holdFeedback`): freeze transient feedback at its peak for slow headless screenshots. */
export function isFeedbackHeld(): boolean {
  return typeof window !== 'undefined' && window.__SC_TEST__?.holdFeedback === true
}
