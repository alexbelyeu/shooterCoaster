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
  /** The big score popup (`ScorePopups`): set on the kill that defeats a boss, never from the score alone. */
  big?: true
  /** Its popup's label: why it scored more than its type (a sand wake "Unearthed!", #1361; "Read the Wind!", #1398). */
  label?: string
}

/**
 * A score that is no kill (`emitBonus` in the jungle's `creeperBonus.ts`: a creeper cut at its knot, #1415), with an
 * `EnemyKilledEvent` payload: its popup (`LevelScene`'s projector) and its style's sound (`LevelAudio`), but no combo,
 * kill count, hitmarker, haptics or camera kick. Not `BONUS_SCORED_EVENT`, a set piece's big popup with no sound.
 */
export const NO_KILL_SCORE_EVENT = 'score:noKill'

/**
 * A set piece's bonus scored (level 5's "Uncorked!", #1379): a big popup at `position` with its label, no kill. `score` is
 * its base points, as `addScore` takes them, and `multiplier` the combo's then.
 */
export const BONUS_SCORED_EVENT = 'score:bonus'
export interface BonusScoredEvent {
  position: { x: number; y: number; z: number }
  score: number
  multiplier: number
  label: string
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
export const lastShot: { x: number; y: number; weapon: WeaponId; serial: number; wind: number } = { x: 0, y: 0, weapon: 'blaster', serial: 0, wind: 0 }

/** `wind`: the gust's signed strength at the shot (#1398, `crosswind.ts`), which bends its tracer. */
export function recordShot(ndcX: number, ndcY: number, weapon: WeaponId = 'blaster', wind = 0): void {
  lastShot.x = ndcX
  lastShot.y = ndcY
  lastShot.weapon = weapon
  lastShot.wind = wind
  lastShot.serial++
}

/** Camera-space muzzle tip, set every frame by `WeaponViewModel`; BulletPool draws fresh bullets from it. */
export const muzzleTip = { x: 0, y: 0, z: 0, ready: false }

/** Test-only (e2e `holdFeedback`): freeze transient feedback at its peak for slow headless screenshots. */
export function isFeedbackHeld(): boolean {
  return typeof window !== 'undefined' && window.__SC_TEST__?.holdFeedback === true
}
