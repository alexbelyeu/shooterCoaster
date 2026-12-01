import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { TEMPLE_SPIDER_DROP, TEMPLE_SPIDER_FEET, TEMPLE_SPIDER_GEO, TEMPLE_SPIDER_MAT, TEMPLE_SPIDER_THREAD_GEO } from './jungleEnemyAssets'
import { CRAWL, crawlClock, crawlRoute, newCrawlPose } from './templeSpiderMotion'
import { crawlPose } from './templeSpiderMotion.hot'
import { freeWallSlot, wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { hashString } from '@/utils/rng'
import { eventBus } from '@/core/EventBus'
import type { EnemyHitEvent } from '@/combat/CollisionManager'

/** Its feet on the face: the model's reach behind its origin, scaled to its standoff (~100 across its legs). */
const TEMPLE_SPIDER_SCALE = CRAWL.standoff / TEMPLE_SPIDER_FEET

/**
 * Level 8's temple spider (#1195): drops onto the temple's stepped faces on a thread with its swarm, then scuttles about
 * the stone in quick dashes (`templeSpiderMotion.ts`). One shot beside it scatters it into its next dash at once, like the
 * lanternfly's startle (#928), so a swarm is chased across the wall, not cleared in one burst. Shot, it drops a short
 * way down the wall, head down on its thread (#1219), and the kill pop plays there.
 */
export default function TempleSpider(props: EnemyProps) {
  const { id, spawnPosition } = props
  // Mount-time only, like EnemyBase's start.
  const [slot] = useState(() => props.wall ?? freeWallSlot(spawnPosition, CRAWL.standoff))
  const route = useMemo(() => crawlRoute(slot, slot.wall, slot.seed || hashString(id)), [slot, id])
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
  const pose = useRef(newCrawlPose()).current
  const clock = useRef(0)
  const startled = useRef(false)
  const heading = useRef<THREE.Group>(null)
  const onWallRef = useRef<THREE.Group>(null)
  const thread = useRef<THREE.Mesh>(null)

  useEffect(() => {
    const at = new THREE.Vector3()
    const onHit = (event: unknown) => {
      const e = event as EnemyHitEvent
      // Its clock stays at 0 while it waits on `after`: not on the wall yet, nothing to scatter.
      if (e.id === id || clock.current === 0 || pose.phase !== 'pause') return
      wallPoint(slot.wall, pose.u, pose.v, pose.off, at, normal)
      if (at.distanceToSquared(e.position) < CRAWL.startleRadius * CRAWL.startleRadius) startled.current = true
    }
    eventBus.on('enemy:hit', onHit)
    return () => eventBus.off('enemy:hit', onHit)
  }, [id, pose, slot, normal])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, _time: number, moved: number) => {
      clock.current = crawlClock(clock.current, moved, startled.current && pose.phase === 'pause')
      crawlPose(route, clock.current, pose)
      if (pose.phase !== 'pause') startled.current = false
      wallPoint(slot.wall, pose.u, pose.v, pose.off, mesh.position, normal)
      if (heading.current) heading.current.rotation.z = pose.heading
    },
    [route, pose, slot, normal],
  )

  // EnemyBase freezes it for the pop, so this is the pose the pop plays over: the whole enemy (its burst with it) moved
  // down the wall and off it, hanging head down on its thread.
  const onHit = useCallback(() => {
    const enemy = onWallRef.current?.parent
    if (enemy) {
      const { up } = slot.wall
      const down = TEMPLE_SPIDER_DROP.down * TEMPLE_SPIDER_SCALE
      const out = TEMPLE_SPIDER_DROP.out * TEMPLE_SPIDER_SCALE
      enemy.position.x += normal.x * out - up.x * down
      enemy.position.y += normal.y * out - up.y * down
      enemy.position.z += normal.z * out - up.z * down
    }
    if (heading.current) heading.current.rotation.z = Math.PI
    if (thread.current) thread.current.visible = true
  }, [slot, normal])

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit} after={slot.after}>
      <group ref={onWallRef} quaternion={onWall} scale={TEMPLE_SPIDER_SCALE}>
        <group ref={heading}>
          <mesh geometry={TEMPLE_SPIDER_GEO} material={TEMPLE_SPIDER_MAT} />
        </group>
        <mesh ref={thread} geometry={TEMPLE_SPIDER_THREAD_GEO} material={TEMPLE_SPIDER_MAT} visible={false} />
      </group>
    </EnemyBase>
  )
}
