import { eventBus } from '@/core/EventBus'
import type { EnemyType } from '@/types/level'
import type { Vec3 } from '@/utils/vec3'

/** The event `EnemySpawner` mounts a joining enemy on. */
export const ENEMY_JOIN = 'enemy:join'

/** An enemy that joins the run mid-wave: it flies from `from` to `to` over `seconds`, then moves as its kind does. */
export interface EnemyJoin {
  type: EnemyType
  from: Vec3
  to: Vec3
  seconds: number
  /** A billboard bot a repair drone rebuilt (#1613): never rebuilt again. */
  rebuilt?: boolean
}

/** Mounts an enemy that comes out of another (the ghost that leaves a skeleton miner, #1339): counted and scored like a wave's. */
export function joinEnemy(join: EnemyJoin): void {
  eventBus.emit(ENEMY_JOIN, { kind: 'mount', ...join } satisfies EnemyJoinEvent)
}

/** Targets that come out of a shot enemy, already mounted with it (a balloon animal's loose balloons, #1608). */
export interface EnemySplit {
  type: EnemyType
  ids: readonly string[]
}

/** What `ENEMY_JOIN` carries: an enemy to mount (`joinEnemy`, for ones mounted when they appear) or targets already mounted with their parent (`splitEnemy`, released by `EnemyBase`'s `release`). */
export type EnemyJoinEvent = ({ kind: 'mount' } & EnemyJoin) | ({ kind: 'split' } & EnemySplit)

/** Counts `split`'s targets into the run as they show: counted and scored like a wave's, never before. Each id counts once a run (`unjoinedIds`). */
export function splitEnemy(split: EnemySplit): void {
  eventBus.emit(ENEMY_JOIN, { kind: 'split', ...split } satisfies EnemyJoinEvent)
}

/**
 * The ids of a split not yet in the run's count. A split sent twice (a mount effect React StrictMode runs twice in dev,
 * #1955: a toucan's clutch counted 2 and resolved 1, so level 8 never cleared) counts its targets once.
 */
export function unjoinedIds(joined: ReadonlyMap<string, unknown>, ids: readonly string[]): string[] {
  return ids.filter((id) => !joined.has(id))
}

/** How high a freed ghost lantern lifts out of where it was freed, and how long it takes. */
export const GHOST_RISE = { height: 60, seconds: 0.9 } as const

/** A ghost lantern rising out of `at` (a dead miner's headlamp, #1339; a blown-out lamp, #1411) to come after the car. */
export function riseGhostLantern(at: Vec3): void {
  joinEnemy({ type: 'ghostLantern', from: at, to: { x: at.x, y: at.y + GHOST_RISE.height, z: at.z }, seconds: GHOST_RISE.seconds })
}
