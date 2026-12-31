import { useCallback, useContext, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { TrackTableContext } from '@/track/TrackTableContext'
import { sideRailLine, type SideRail } from '@/levels/environments/biomes/mine/mineLayout'
import { riseGhostLantern } from '@/entities/spawning/joinEnemy'
import { SKELETON_MINER_DEATH_STYLE } from '@/effects/worldDeathStyles/mine'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import {
  MINER_ARM_FLEET, MINER_ARM_GEO, MINER_BODY_FLEET, MINER_BODY_GEO, MINER_CART_FLEET, MINER_CART_GEO, MINER_HEAD_FLEET,
  MINER_HEAD_GEO, MINER_MAT, MINER_NECK, MINER_SHOULDER,
} from './mineEnemyAssets'
import { PICK, RACE, newRaceState, pickSwing, raceStep, railShare } from './minerRace.hot'
import { useFleetSeat } from './useFleetSeat'

/** World units its origin (what is aimed at and hit) stands over the rail: the ribcage. */
const CENTRE = 21
/** The skull's spin on a hit (rad/s) and the cart's rattle (radians of roll, at `RATTLE.rate` rad/s). */
const SKULL_SPIN = 22
const RATTLE = { roll: 0.035, hit: 0.16, rate: 31 } as const

/** Each ride's side rail, worked out once for all its miners. */
const RAILS = new WeakMap<ArcTable, SideRail>()
function railOf(table: ArcTable): SideRail {
  let rail = RAILS.get(table)
  if (!rail) {
    rail = sideRailLine(table)
    RAILS.set(table, rail)
  }
  return rail
}

/** Its place in its wave (the spawner numbers a wave's members in turn): which of `RACE.slots` places it races in. */
function slotOf(id: string): number {
  const n = Number(id.slice(id.lastIndexOf('-') + 1))
  return Number.isFinite(n) ? n % RACE.slots : 0
}

/**
 * A skeleton miner (brief: docs/art/ENEMIES.md, #1339): a toy skeleton in a miner's helmet, its headlamp lit, riding an
 * ore cart along level 10's side rail beside the drift. It waits at the rail's start, races the car a little ahead of
 * it, raises its pick (the tell) and swings it at the car, then drops back and is gone (`minerRace.hot.ts`). Hit, the
 * cart rattles and the skull spins; it dies in a scatter of bones (`worldDeathStyles/mine.ts`) and its headlamp's flame lifts out
 * as a ghost lantern that comes after the car (`riseGhostLantern`; `scoring.ts` `FREES` counts it). Off a ride (the
 * turntable) it stands where it was put, swinging its pick every `PICK.cycle` s.
 */
export default function SkeletonMiner(props: EnemyProps) {
  const table = useContext(TrackTableContext)
  const rail = useMemo(() => (table ? railOf(table) : null), [table])
  const slot = slotOf(props.id)
  const race = useRef(newRaceState()).current
  const camera = useThree((s) => s.camera)
  const facing = useRef<THREE.Group>(null)
  const cart = useRef<THREE.Group>(null)
  const skull = useRef<THREE.Group>(null)
  const arm = useRef<THREE.Group>(null)
  const hitAt = useRef<number | null>(null)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number, delta: number) => {
      let u = ((time / PICK.cycle) % 1) * PICK.lower
      if (table && rail) {
        const from = rail.from
        const to = from + rail.step * (rail.line.length - 1)
        const sCar = distanceAtT(table, rideProgress())
        if (!raceStep(race, sCar, from, to, slot, delta)) return 'escaped'
        u = railShare(sCar, from, to)
        const k = Math.min(rail.line.length - 2, Math.floor((race.s - from) / rail.step))
        const a = rail.line[k]
        const b = rail.line[k + 1]
        const f = (race.s - from) / rail.step - k
        mesh.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + CENTRE, a[2] + (b[2] - a[2]) * f)
        if (cart.current) cart.current.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2])
      } else {
        mesh.position.copy(spawnPos)
        if (cart.current) cart.current.rotation.y = Math.PI / 2
      }
      if (cart.current) cart.current.rotation.z = Math.sin(time * RATTLE.rate) * RATTLE.roll
      if (facing.current) facing.current.position.y = Math.abs(Math.sin(time * 9)) * 0.6 - CENTRE
      if (arm.current) arm.current.rotation.x = pickSwing(u, Math.sin(time * 40))
    },
    [table, rail, race, slot],
  )

  // Turned to the car, so the rider sees its grin and its lamp; hit, the cart rattles and the skull spins off its neck.
  useFrame(() => {
    const model = facing.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
    if (hitAt.current === null) return
    const since = gameTime() - hitAt.current
    if (skull.current) skull.current.rotation.y = since * SKULL_SPIN
    if (cart.current) cart.current.rotation.z = Math.sin(since * RATTLE.rate * 1.6) * RATTLE.hit
  })

  // Its ghost leaves the body: the headlamp's flame lifts out as a ghost lantern and comes after the car.
  const onHit = useCallback(() => {
    hitAt.current = gameTime()
    const head = skull.current
    if (!head) return
    const lamp = head.localToWorld(new THREE.Vector3(0, 7.4, 4.5))
    riseGhostLantern({ x: lamp.x, y: lamp.y, z: lamp.z })
  }, [])

  const cartRef = useFleetSeat(MINER_CART_FLEET)
  const bodyRef = useFleetSeat(MINER_BODY_FLEET)
  const headRef = useFleetSeat(MINER_HEAD_FLEET)
  const armRef = useFleetSeat(MINER_ARM_FLEET)

  return (
    <EnemyBase {...props} deathStyle={SKELETON_MINER_DEATH_STYLE} feet={CENTRE} updatePosition={updatePosition} onHit={onHit}>
      <group ref={facing} position-y={-CENTRE}>
        <mesh ref={bodyRef} geometry={MINER_BODY_GEO} material={MINER_MAT} />
        <group ref={skull} position={MINER_NECK}>
          <mesh ref={headRef} geometry={MINER_HEAD_GEO} material={MINER_MAT} />
        </group>
        <group ref={arm} position={MINER_SHOULDER}>
          <mesh ref={armRef} geometry={MINER_ARM_GEO} material={MINER_MAT} />
        </group>
      </group>
      <group ref={cart} position-y={-CENTRE}>
        <mesh ref={cartRef} geometry={MINER_CART_GEO} material={MINER_MAT} />
      </group>
    </EnemyBase>
  )
}
