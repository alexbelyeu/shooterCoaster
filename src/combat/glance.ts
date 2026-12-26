import type * as THREE from 'three'
import { BOSS_GLANCE_DEATH_STYLE } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'

/** The least seconds between two glances' sparks, so held fire can't fill the pool. */
const GLANCE_EVERY = 0.15

/** Sparks off armour at `at`, a boss's or a champion's, unless it sparked less than `GLANCE_EVERY` s of `now` ago. Whether it sparked. */
export function glanceOff(last: { glancedAt: number }, now: number, at: THREE.Vector3): boolean {
  if (now - last.glancedAt < GLANCE_EVERY) return false
  last.glancedAt = now
  getExplosionPool()?.explode(at, BOSS_GLANCE_DEATH_STYLE)
  return true
}
