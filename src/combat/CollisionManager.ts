import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { lastShot, shooter, type Player } from './hitFeedback'
import type { WeaponType } from './weapons/weaponTypes'

interface TargetBase {
  id: string
  getPosition: () => THREE.Vector3
  radiusSq: number
  /** A boss's open weak point: a Showstopper's blast takes several hits off it, not its life (`showstopper.ts`, #2353). */
  weakPoint?: true
}

/**
 * What draws a target (its group, its mesh, or the instanced mesh of its kind), which gets the edge while the target is
 * registered (Stand-out targets, #2770, `standOut.hot.ts`; per draw, so instances sharing a fleet or an `InstancedMesh` share it); null for one that is only a spot on a bigger mesh (the High
 * Striker's pad), which gets a ring round its hit sphere. Every kind a player should shoot must say; the rest can't.
 */
interface Shootable {
  drawnBy: (() => THREE.Object3D | null) | null
}

interface HitTarget extends TargetBase {
  /** Its hit handler; `hit` is one object reused for every hit, so read it here and don't keep it. */
  onHit: (hit: HitInfo) => void
  /**
   * A weapon pickup (#185) or a junction's switch (#702) is shot like an enemy but is none: no `enemy:hit`. A bystander
   * (#518) is no target at all: no `enemy:hit`, and its bullet counts as a miss for accuracy. A bonus (the hidden golden
   * target, #1304; level 1's bell shells, #1368; level 8's sluice glyph and shrine masks, #1416; level 9's cargo crates, #1526) is hit like an enemy (`enemy:hit`, a burst) but is none to count, draw on the radar or play to. A prop
   * (`PropTarget`: level 2's sun mirror, #1362; level 5's lava bombs, #1377; level 9's mooring shackles, #1399) is a set piece's own target: no `enemy:hit`, yet
   * the e2e player counts it as shootable.
   * A statue (a kill frozen in ice on a Flash Freeze level, #1381) takes the shot from anything behind it and shatters: no
   * `enemy:hit`, no kill, never an aim assist pull.
   * A decoy (a balloon's reflection in the Hall of Mirrors, #1369) is a miss like a bystander, with no penalty: its mirror shatters.
   * A shield (the Golden Blimp's shut hatch, #1889) is armour over a weak point shut for now (a boss's, a champion's): a miss like a bystander,
   * taken only when nothing else is on the bullet's path, and the shot glances off it.
   */
  kind?: 'pickup' | 'switch' | 'bystander' | 'bonus' | 'statue' | 'decoy' | 'shield'
}

type PlainTarget =
  | (HitTarget & Shootable & { kind?: 'pickup' | 'switch' | 'bonus' | 'statue' })
  | (HitTarget & { kind: 'bystander' | 'decoy' | 'shield'; drawnBy?: never })

interface PropTarget extends TargetBase, Shootable {
  kind: 'prop'
  /** As `PlainTarget`'s, returning whether the hit worked the set piece: false on a spent or shut one, so firing at it can't hold the chain (#2255). */
  onHit: (hit: HitInfo) => boolean
}

export type TargetSpec = PlainTarget | PropTarget

interface HitMarks {
  hitThisFrame: boolean
  /** The hitting bullet's first target that counts (`countsForAccuracy`): only that hit counts for accuracy. */
  firstHitThisFrame: boolean
  /** Whether the bullet that hit it this frame was fired in FRENZY (its shot was counted as one). */
  hitInFrenzy: boolean
  /** Whether the bullet that hit it this frame was carried onto it by a gust (#1398, `crosswind.ts` `readsTheWind`). */
  windReadThisFrame: boolean
  /** The trigger pull whose bullet hit it this frame (`HitInfo.pull`). */
  pull: number | null
  /** Who fired it (#2693). */
  hitBy: Player
  /** The gun whose hit on it this frame spreads to others (`splash.hot.ts` reads and clears it). */
  splash: WeaponType | null
}

export type CollisionTarget = TargetSpec & HitMarks

/** What a target's hit handler learns about the shot that hit it. */
export interface HitInfo {
  /** The gust carried the shot onto it ("Read the Wind!", #1398, `crosswind.ts` `readsTheWind`). */
  windRead: boolean
  /** The trigger pull that landed it; null for one nobody aimed (a Showstopper's, a burst's extras, a set piece's), which is no trick shot (#2459). */
  pull: number | null
}

/**
 * Payload of the `enemy:hit` event. A single object is reused for every hit so
 * the collision path never allocates — listeners must read it synchronously and
 * must not keep a reference to it (copy `position` if you need it later).
 */
export interface EnemyHitEvent {
  id: string
  position: THREE.Vector3
}

/**
 * Every registered target, walked by index every frame (the bullets' hit test, aim assist): a `for…of` over
 * a Map allocates an iterator per walk, and the hit test walked it once per live bullet (#596). Registering
 * and unregistering are cold paths, so they search it.
 */
const targetList: CollisionTarget[] = []
const hitEvent: EnemyHitEvent = { id: '', position: new THREE.Vector3() }
const hitInfo: HitInfo = { windRead: false, pull: null }

/** Registered `kind: 'statue'` targets (#1381): the bullets' ice pass runs only while one stands. */
let statues = 0

function removeTarget(id: string): void {
  const i = targetList.findIndex((t) => t.id === id)
  if (i < 0) return
  if (targetList[i].kind === 'statue') statues--
  targetList.splice(i, 1)
}

/** Returns the registered target (a copy of `target`), for a caller that changes its radius as it goes. */
export function registerCollisionTarget(target: TargetSpec): CollisionTarget {
  removeTarget(target.id)
  const registered = { ...target, hitThisFrame: false, firstHitThisFrame: false, hitInFrenzy: false, windReadThisFrame: false, pull: null, hitBy: 0 as const, splash: null }
  targetList.push(registered)
  if (target.kind === 'statue') statues++
  return registered
}

export function unregisterCollisionTarget(id: string): void {
  removeTarget(id)
}

export function getCollisionTargets(): readonly CollisionTarget[] {
  return targetList
}

/** How many ice statues are registered now. */
export function statueCount(): number {
  return statues
}

/** Whether a target is an enemy (one the radar draws, the e2e hook counts): any `kind` is something else. */
export function isEnemyTarget(target: Pick<CollisionTarget, 'kind'>): boolean {
  return target.kind === undefined
}

/** A bystander, decoy or shield hit is no hit for accuracy (#518), so a bullet piercing one still scores the target behind it (#629). */
export function countsForAccuracy(target: CollisionTarget): boolean {
  return target.kind !== 'bystander' && target.kind !== 'decoy' && target.kind !== 'shield'
}

/**
 * Every hit's one path, a bullet's or the e2e hook's: its accuracy, `enemy:hit`, the target's handler and the chain it keeps alive.
 * `inFrenzy`: the shot was fired in FRENZY (a hit with no bullet is fired now). `windRead` and `pull` are passed on as `HitInfo`'s.
 * `by` is who fired it; a hit made by another's handler is its player's.
 */
export function processHit(
  target: CollisionTarget,
  countHit = true,
  inFrenzy = useGameStore.getState().frenzy !== 'off',
  windRead = false,
  pull: number | null = countHit ? lastShot.serial : null,
  by: Player = shooter.now ?? 0,
): void {
  const outer = shooter.now
  shooter.now = by
  hitInfo.windRead = windRead
  hitInfo.pull = pull
  resolveHit(target, countHit, inFrenzy)
  shooter.now = outer
}

function resolveHit(target: CollisionTarget, countHit: boolean, inFrenzy: boolean): void {
  if (!countsForAccuracy(target)) {
    target.onHit(hitInfo)
    return
  }
  if (countHit) useGameStore.getState().registerHit(inFrenzy)
  if (target.kind === 'prop') {
    if (target.onHit(hitInfo)) useGameStore.getState().keepChain()
    return
  }
  if (target.kind === 'pickup' || target.kind === 'switch' || target.kind === 'statue') {
    target.onHit(hitInfo)
    // The ice the rider's own kill left (#3071): it breaks in one hit, so it can't hold a chain for free.
    if (target.kind === 'statue') useGameStore.getState().keepChain()
    return
  }
  hitEvent.id = target.id
  hitEvent.position.copy(target.getPosition())
  eventBus.emit('enemy:hit', hitEvent)
  target.onHit(hitInfo)
  // No answer asked, unlike a prop: these are registered only while a hit on them counts (#3050).
  if (isEnemyTarget(target)) useGameStore.getState().keepChain()
}

/**
 * Process every target flagged `hitThisFrame` this frame. A hit handler can unregister targets (a kill, a
 * pickup, a boss part retracting) or register new ones mid-walk, so the walk runs backwards: a removal at or
 * before the current index never shifts an unvisited target past it, and targets pushed on the end are new
 * and unflagged.
 */
export function processFlaggedHits(): void {
  for (let t = targetList.length - 1; t >= 0; t--) {
    const target = targetList[t]
    if (target === undefined || !target.hitThisFrame) continue
    target.hitThisFrame = false
    processHit(target, target.firstHitThisFrame, target.hitInFrenzy, target.windReadThisFrame, target.pull, target.hitBy)
  }
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    targetList.length = 0
    statues = 0
  })
}
