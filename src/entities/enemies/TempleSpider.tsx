import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { TEMPLE_SPIDER_DROP, TEMPLE_SPIDER_FEET, TEMPLE_SPIDER_GEO, TEMPLE_SPIDER_MAT, TEMPLE_SPIDER_THREAD_GEO } from './jungleEnemyAssets'
import { CRAWL, crawlClock, crawlRoute, newCrawlPose } from './templeSpiderMotion'
import { crawlPose } from './templeSpiderMotion.hot'
import { freeWallSlot, wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { hashString } from '@/utils/rng'
import { eventBus } from '@/core/EventBus'
import type { EnemyHitEvent } from '@/combat/CollisionManager'
import { isE2E, e2eBridge } from '@/testing/e2eState'
import { BRIDGE, board, leave, type Rider } from '@/levels/environments/biomes/jungle/ropeBridge.hot'
import {
  CUT_LOOSE, RIDERS, ROPE_BRIDGE, crossedTo, deckPoint, deckSlope, letGo, restPose, swingBridge,
} from '@/levels/environments/biomes/jungle/ropeBridge'
import type { BridgeSlot } from '@/entities/spawning/bridgeSpec'
import { CLUTCH_STAGE, type Carry } from './toucanCarry'
import { CARRY, swarmPassed, swarmPoint } from './toucanCarry.hot'
import { SCORE_VALUES } from '@/levels/scoring'
import { ENEMY_RADII } from '@/entities/spawning/enemyRadii'
import { TrackTableContext } from '@/track/TrackTableContext'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'

/** Its feet on the face: the model's reach behind its origin, scaled to its standoff (~100 across its legs). */
const TEMPLE_SPIDER_SCALE = CRAWL.standoff / TEMPLE_SPIDER_FEET

/**
 * Level 8's temple spider (#1195): drops onto the temple's stepped faces on a thread with its swarm, then scuttles about
 * the stone in quick dashes (`templeSpiderMotion.ts`). One shot beside it scatters it into its next dash at once, like the
 * lanternfly's startle (#928), so a swarm is chased across the wall, not cleared in one burst. Shot, it drops a short
 * way down the wall, head down on its thread (#1219), and the kill pop plays there.
 */
function WallSpider(props: EnemyProps) {
  const { id, spawnPosition } = props
  // Mount-time only, like EnemyBase's start.
  const [slot] = useState(() => props.wall ?? freeWallSlot(spawnPosition, CRAWL.standoff))
  const route = useMemo(() => crawlRoute(slot, slot.wall, slot.seed || hashString(id)), [slot, id])
  const normal = useMemo(() => {
    const out = new THREE.Vector3()
    wallNormal(slot.wall, out)
    return out
  }, [slot])
  // Drawn small it closes up to the stone, which stands proud of every wall's plane but a ruin's.
  const clearance = slot.wall.id.startsWith('ruin') ? CRAWL.standoff : CRAWL.standoff - CRAWL.proud
  // Lies on the wall: its +y up the wall, its back (+z) out along the normal.
  const onWall = useMemo(() => {
    const { right, up } = slot.wall
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(right.x, right.y, right.z),
      new THREE.Vector3(up.x, up.y, up.z),
      normal,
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
      const down = TEMPLE_SPIDER_DROP.down * TEMPLE_SPIDER_SCALE * enemy.scale.x
      const out = TEMPLE_SPIDER_DROP.out * TEMPLE_SPIDER_SCALE * enemy.scale.x
      enemy.position.addScaledVector(normal, out)
      enemy.position.x -= up.x * down
      enemy.position.y -= up.y * down
      enemy.position.z -= up.z * down
    }
    if (heading.current) heading.current.rotation.z = Math.PI
    if (thread.current) thread.current.visible = true
  }, [slot, normal])

  return (
    <EnemyBase {...props} feet={clearance} up={normal} updatePosition={updatePosition} onHit={onHit} after={slot.after}>
      <group ref={onWallRef} quaternion={onWall} scale={TEMPLE_SPIDER_SCALE}>
        <group ref={heading}>
          <mesh geometry={TEMPLE_SPIDER_GEO} material={TEMPLE_SPIDER_MAT} />
        </group>
        <mesh ref={thread} geometry={TEMPLE_SPIDER_THREAD_GEO} material={TEMPLE_SPIDER_MAT} visible={false} />
      </group>
    </EnemyBase>
  )
}

/** A rider's feet on the deck: the wall spider's standoff at its smaller size. */
const RIDER_LIFT = CRAWL.standoff * ROPE_BRIDGE.riderScale
const CUT_LOOSE_BONUS = { points: 0, label: CUT_LOOSE }

/** One of the pack crossing level 8's rope bridge (#1417): cut, it holds on until `letGo` for its spot, falls, and is a kill `RIDERS.fallS` later. */
function BridgeSpider({ bridge, ...props }: EnemyProps & { bridge: BridgeSlot }) {
  const pose = useRef(restPose()).current
  /** Out of the deck under it. */
  const up = useRef(new THREE.Vector3(0, 1, 0)).current
  const on = useRef({ clock: 0, u: bridge.u, fallAt: -1, from: new THREE.Vector3(), tilt: 0, spin: 0 }).current
  const fallen = useRef(false)
  // On the deck from its first frame (`RIDERS.boardS` after the wave), off it shot, fallen, away or unmounted: `BRIDGE.aboard`.
  const rider = useRef<Rider>({ deck: 'waiting' }).current
  useEffect(() => () => leave(rider), [rider])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, now: number, moved: number) => {
      if (on.fallAt >= 0) {
        const t = now - on.fallAt
        mesh.position.copy(on.from)
        mesh.position.y -= 0.5 * RIDERS.gravity * t * t
        mesh.position.z += 40 * t
        on.spin += moved * 7
        mesh.rotation.set(on.tilt + on.spin, on.spin * 0.6, 0)
        if (t < RIDERS.fallS) return 'doomed' as const
        fallen.current = true
        if (isE2E) e2eBridge.fell += 1
        return 'fell' as const
      }
      on.clock += moved
      board(rider)
      if (BRIDGE.cutAt < 0) {
        on.u = crossedTo(bridge.u, on.clock, BRIDGE.closedAt < 0 ? 0 : now - BRIDGE.closedAt)
        if (on.u <= 0) {
          leave(rider)
          if (isE2E) e2eBridge.escaped += 1
          return 'escaped' as const
        }
      }
      swingBridge(BRIDGE.cutAt < 0 ? -1 : now - BRIDGE.cutAt, pose)
      deckPoint(pose, on.u, bridge.v, RIDER_LIFT, mesh.position)
      // Its back (+z) out of the deck, its head (+y) toward the near rim.
      const slope = deckSlope(pose, on.u)
      mesh.rotation.set(-Math.PI / 2 - slope, 0, 0)
      up.set(0, Math.cos(slope), -Math.sin(slope))
      if (pose.angle >= letGo(on.u)) {
        leave(rider)
        on.fallAt = now
        on.from.copy(mesh.position)
        on.tilt = mesh.rotation.x
      }
      if (BRIDGE.cutAt >= 0) return 'doomed' as const
    },
    [bridge, on, pose, rider, up],
  )
  const killBonus = useCallback(() => (fallen.current ? CUT_LOOSE_BONUS : null), [])
  const onHit = useCallback(() => leave(rider), [rider])

  return (
    <EnemyBase {...props} feet={RIDER_LIFT} up={up} updatePosition={updatePosition} onHit={onHit} killBonus={killBonus} after={RIDERS.boardS}>
      <group scale={TEMPLE_SPIDER_SCALE * ROPE_BRIDGE.riderScale}>
        <mesh geometry={TEMPLE_SPIDER_GEO} material={TEMPLE_SPIDER_MAT} />
      </group>
    </EnemyBase>
  )
}

/** A hatchling's size against a wall spider's: its feet `CARRY.rest` under its origin, lying back up on the rails. */
const HATCHLING_SCALE = CARRY.rest / TEMPLE_SPIDER_FEET

interface HatchedSpiderProps {
  id: string
  index: number
  carry: Carry
  onKill: EnemyProps['onKill']
  onEscape: EnemyProps['onEscape']
}

/**
 * One of a toucan's spider clutch's swarm (#1612, `toucanCarry.hot.ts`): mounted with the toucan, hidden until the
 * clutch lands and hatches (never, if it was shot first), then out across the rails in quick dashes, facing the car,
 * until the car has gone by. An ordinary temple spider kill.
 */
export function HatchedSpider({ id, index, carry, onKill, onEscape }: HatchedSpiderProps) {
  const table = useContext(TrackTableContext)
  const [at] = useState(() => new THREE.Vector3())
  const [clock] = useState(() => ({ at: -1 }))
  const release = useCallback((): 'wait' | 'go' | 'gone' => {
    if (carry.stage === CLUTCH_STAGE.held || carry.stage === CLUTCH_STAGE.falling) return 'wait'
    if (carry.stage !== CLUTCH_STAGE.hatched) return 'gone'
    at.set(carry.px, carry.py + CARRY.rest, carry.pz)
    return 'go'
  }, [carry, at])
  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _at: THREE.Vector3, time: number) => {
      if (clock.at < 0) clock.at = time
      if (table && swarmPassed(carry, distanceAtT(table, rideProgress()))) return 'escaped'
      mesh.rotation.y = swarmPoint(carry, index, time - clock.at, mesh.position)
    },
    [table, carry, index, clock],
  )
  return (
    <EnemyBase
      id={id}
      type="templeSpider"
      spawnPosition={at}
      scoreValue={SCORE_VALUES.templeSpider}
      radius={ENEMY_RADII.templeSpider}
      onKill={onKill}
      onEscape={onEscape}
      release={release}
      feet={CARRY.rest}
      updatePosition={updatePosition}
    >
      <group scale={HATCHLING_SCALE} rotation-x={-Math.PI / 2}>
        <mesh geometry={TEMPLE_SPIDER_GEO} material={TEMPLE_SPIDER_MAT} />
      </group>
    </EnemyBase>
  )
}

/** Level 8's temple spider: on the temple's walls (#1195), or one of the pack crossing the rope bridge (#1417). */
export default function TempleSpider(props: EnemyProps) {
  return props.bridge ? <BridgeSpider {...props} bridge={props.bridge} /> : <WallSpider {...props} />
}
