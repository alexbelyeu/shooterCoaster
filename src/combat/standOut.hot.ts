import * as THREE from 'three'
import { getCollisionTargets } from './CollisionManager'
import { EnemyFleet } from '@/entities/enemies/enemyFleet'

/** What the shootable targets are drawn by this frame (Stand-out targets, #2770). */
const drawn = new Set<THREE.Object3D>()
const _m = new THREE.Matrix4()

/**
 * Once a frame, after the game has moved: a target is one for exactly as long as a shot can hit it. `spots` gets a unit
 * sphere's matrix for each target that is only a spot on a bigger mesh.
 */
export function markTargets(spots: THREE.InstancedMesh): void {
  drawn.clear()
  spots.count = 0
  const targets = getCollisionTargets()
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    // Bystanders and decoys have no `drawnBy`; a champion's target turns `shield` while it is shut.
    if (t.kind === 'shield' || t.drawnBy === undefined) continue
    const by = t.drawnBy?.()
    if (by) drawn.add(by)
    else if (t.drawnBy === null && spots.count < spots.instanceMatrix.count) {
      const r = Math.sqrt(t.radiusSq)
      spots.setMatrixAt(spots.count++, _m.makeScale(r, r, r).setPosition(t.getPosition()))
    }
  }
  spots.instanceMatrix.needsUpdate = true
}

/** Lets go of last frame's targets, for when the setting is turned off. */
export function clearTargets(): void {
  drawn.clear()
}

/**
 * Whether `object` is, or is part of, a target marked this frame. The edge is per draw, not per instance: a fleet is while
 * any enemy it draws is (so one still flying in shares the edge of its shootable fleet-mates), and a pooled prop's whole
 * `InstancedMesh` is while any of its instances is.
 */
export function isTarget(object: THREE.Object3D): boolean {
  if (object instanceof EnemyFleet) {
    for (let i = 0; i < object.seats.length; i++) if (isTarget(object.seats[i].mesh)) return true
    return false
  }
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (drawn.has(o)) return true
  return false
}
