import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { setFlashMaterial } from './hitFlash'
import { HUNT_PAINT, LANTERNFLY_GEO, createLanternflyFlashMaterial, createLanternflyMaterial } from './gymEnemyAssets'
import { HOP } from './hopGlideMotion'
import { hopClock, hopRoute, newHopPose } from './hopRoute'
import { hopPose, rainCrawl } from './hopGlideMotion.hot'
import { freeWallSlot, wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { hashString } from '@/utils/rng'
import { eventBus } from '@/core/EventBus'
import type { EnemyHitEvent } from '@/combat/CollisionManager'
import { useBelayHunt } from './useBelayHunt'
import { huntGlow } from './huntTint.hot'
import { useGameStore } from '@/store/useGameStore'
import { FIRE_ALARM, GROUNDED_AFTER } from '@/levels/environments/biomes/gym/fireAlarm.hot'

// Reads on the gym's walls from the ride, on a phone (#665, #2141, #2775).
// HOP, SWARM_SPACING, its hit radius and `ENEMY_SILHOUETTE` keep the x7 figures, so spots and hops are unchanged.
const LANTERNFLY_SCALE = 12
/** One farther than `from` is drawn larger, up to `max`×, so the Alaska's first ones don't pass for holds from across the hall (#2775). */
const FAR = { from: 850, max: 1.9 }
/** Its paint as authored: nothing over its vertex colours. */
const OWN_PAINT = new THREE.Color('#ffffff')

/**
 * A spotted lanternfly (#516) in one draw call (#632): lands on its wall, sits, crawls, and hops and glides about it
 * (`hopGlideMotion.ts`), flashing its red hindwings, which open in its material's vertex shader. One shot beside it
 * startles it into its next hop at once (#928), so a group is tracked across the wall, not cleared in one burst. Once
 * level 6's sprinklers run (#1475, `FIRE_ALARM`) it hops no more and crawls a slow loop, wings shut (`rainCrawl`). One that
 * lands near a climber crawls at them (`useBelayHunt`, #1391), magenta (`huntTint.hot.ts`, #3210).
 */
export default function Lanternfly(props: EnemyProps) {
  const { id, spawnPosition } = props
  const camera = useThree((st) => st.camera)
  // Mount-time only, like EnemyBase's start.
  const [slot] = useState(() => props.wall ?? freeWallSlot(spawnPosition, HOP.standoff))
  const seed = slot.seed || hashString(id)
  const route = useMemo(() => hopRoute(slot, slot.wall, seed), [slot, seed])
  const normal = useMemo(() => wallNormal(slot.wall), [slot])
  // Lies on the wall: its +y up the wall, its back (+z) out along the normal.
  const onWall = useMemo(() => {
    const { right, up } = slot.wall
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(right.x, right.y, right.z),
      new THREE.Vector3(up.x, up.y, up.z),
      new THREE.Vector3(normal.x, normal.y, normal.z),
    )
    return new THREE.Quaternion().setFromRotationMatrix(basis)
  }, [slot, normal])
  const pose = useRef(newHopPose()).current
  const belay = useBelayHunt(id, slot.wall)
  const clock = useRef(0)
  /** Where and when the sprinklers grounded it (#1475): `at` is NaN until they do. */
  const grounded = useRef({ at: Number.NaN, u: 0, v: 0, heading: 0 }).current
  const startled = useRef(false)
  const heading = useRef<THREE.Group>(null)
  const wings = useMemo(() => ({ value: 0 }), [])
  const material = useMemo(() => createLanternflyMaterial(wings), [wings])
  const flashMaterial = useMemo(() => createLanternflyFlashMaterial(wings), [wings])
  useEffect(() => () => {
    material.dispose()
    flashMaterial.dispose()
  }, [material, flashMaterial])
  const tagFlash = useCallback((mesh: THREE.Mesh | null) => {
    if (mesh) setFlashMaterial(mesh, flashMaterial)
  }, [flashMaterial])

  useEffect(() => {
    const at = new THREE.Vector3()
    const onHit = (event: unknown) => {
      const e = event as EnemyHitEvent
      // Its clock stays at 0 while it waits on `after`: not on the wall yet, nothing to startle.
      if (e.id === id || clock.current === 0 || pose.phase !== 'sit') return
      wallPoint(slot.wall, pose.u, pose.v, pose.off, at, normal)
      if (at.distanceToSquared(e.position) < HOP.startleRadius * HOP.startleRadius) startled.current = true
    }
    eventBus.on('enemy:hit', onHit)
    return () => eventBus.off('enemy:hit', onHit)
  }, [id, pose, slot, normal])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, moved: number) => {
      const flying = Number.isNaN(grounded.at)
      // A grounded one can't take off, startled or not.
      clock.current = hopClock(clock.current, moved, flying && startled.current && pose.phase === 'sit')
      if (flying) {
        hopPose(route, clock.current, pose)
        // In the rain it can't glide: once on the wall with its wings shut (not mid-flick), it crawls from where it sits.
        if (pose.phase === 'sit' && pose.wings === 0 && time + useGameStore.getState().runStartAt >= FIRE_ALARM.at + GROUNDED_AFTER) {
          grounded.at = clock.current
          grounded.u = pose.u
          grounded.v = pose.v
          grounded.heading = pose.heading
        }
      }
      if (!Number.isNaN(grounded.at)) rainCrawl(grounded.u, grounded.v, grounded.heading, seed & 1 ? 1 : -1, slot.wall, clock.current - grounded.at, pose)
      if (pose.phase !== 'sit') startled.current = false
      wallPoint(slot.wall, pose.u, pose.v, pose.off, mesh.position, normal)
      // Landed beside a climber, it crawls at them (#1391) instead of hopping about.
      // Its material is its own, so it turns magenta (#3210) without a swap.
      const hunting = belay.step(mesh.position, time, pose.phase === 'sit') === 'hunting'
      material.color.copy(hunting ? HUNT_PAINT : OWN_PAINT)
      material.emissiveIntensity = hunting ? huntGlow(time) : 0
      if (heading.current) {
        heading.current.rotation.z = pose.heading
        const far = THREE.MathUtils.clamp(mesh.position.distanceTo(camera.position) / FAR.from, 1, FAR.max)
        heading.current.scale.setScalar(LANTERNFLY_SCALE * far)
      }
      wings.value = pose.wings
    },
    [route, pose, slot, normal, wings, material, belay, grounded, seed, camera],
  )

  return (
    <EnemyBase {...props} updatePosition={updatePosition} after={slot.after} onHit={belay.shot}>
      <group quaternion={onWall}>
        <group ref={heading} scale={LANTERNFLY_SCALE}>
          <mesh ref={tagFlash} geometry={LANTERNFLY_GEO} material={material} />
        </group>
      </group>
    </EnemyBase>
  )
}
