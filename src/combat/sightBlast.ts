import type * as THREE from 'three'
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

/** The enemies nearest `self` on screen take an ordinary hit each, a streak of light from it to each of them. */
export function blast(self: TargetSpec, { from = 0, reach, targets }: SightBlast, camera: THREE.Camera, k: number) {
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
