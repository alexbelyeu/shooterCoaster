import type * as THREE from 'three'
import type { KillSound } from '@/audio/sfxDesign'
import type { DeathStyle } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { emitBonus } from './bonusScore'
import { getCollisionTargets, processHit, type TargetSpec } from './CollisionManager'
import { addShotLink } from './projectiles/shotLinks.hot'
import { nearest, screenSpot, type ScreenSpot } from './splash.hot'
import { WEAPONS } from './weapons/weaponTypes'

/** What a hit sight, or a fallen champion (#2648), also takes: up to `targets` enemies within `reach` half screen heights; before `from` (0..1) of a visit, only the nearest. */
export interface SightBlast {
  from?: number
  reach: number
  targets: number
}

const _centre: ScreenSpot = { x: 0, y: 0, r: 0, depth: 0 }

/** A shot-down sight or champion's points, sign, lights and blast, `k` (0..1) of the way through its visit. */
export function payProp(
  self: TargetSpec, { label, burst, blast: takes }: { label: string; burst?: DeathStyle; blast?: SightBlast },
  points: number, sound: KillSound | undefined, camera: THREE.Camera, k = 1,
) {
  const at = self.getPosition()
  emitBonus(at, { points, label }, { sound, big: true })
  if (burst) getExplosionPool()?.explode(at, burst)
  if (takes) blast(self, takes, camera, k)
}

/** The enemies nearest `self` on screen take an ordinary hit each, a streak of light from it to each of them. */
function blast(self: TargetSpec, { from = 0, reach, targets }: SightBlast, camera: THREE.Camera, k: number) {
  if (!screenSpot(self, camera, _centre)) return
  _centre.depth = NaN // however near or far they are: a gun's rule, not a sight's
  const left = [...getCollisionTargets()]
  for (let n = k < from ? 1 : targets; n > 0; n--) {
    const next = nearest(left, _centre, { kind: 'burst', reach }, camera)
    if (!next) return
    left.splice(left.indexOf(next), 1)
    addShotLink(self.getPosition(), next.getPosition(), WEAPONS.blaster)
    processHit(next, false)
  }
}
