import { useCallback, useContext, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { useSlipAway } from './useSlipAway'
import { SAND_BURROW } from './slipAway.hot'
import type { KillBonus } from './killPop'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { SCUTTLE_RADIUS } from '../spawning/enemyPlacement'
import { SAND_WAKE, surfaced, unearths, wakeDistance, wakePoint, type SandWake } from '../spawning/sandWake'
import { UNEARTHED } from '@/levels/scoring'
import {
  SCORPION_GEO, SCORPION_TAIL_GEO, SCORPION_TAIL_PIVOT,
  SCORPION_SHELL_MAT, SCORPION_TAIL_MAT,
  WAKE_DUST_COLOR, WAKE_FURROW_COLOR, WAKE_FURROW_MOUNDS, WAKE_GEO, WAKE_HOLE_COLOR, WAKE_INSTANCES, WAKE_MAT, WAKE_PLUME_PUFFS,
} from './desertEnemyAssets'

/**
 * Ground-crawling scorpion: dark chitin with amber jointed legs, in two draw
 * calls (merged shell, swaying tail with its glowing stinger). Scuttles round a small loop through
 * where it was placed (#494: a straight crawl took it hundreds of units out of the view its
 * placement chose within seconds), following terrain height. On a dark section's floor (#937, level 2's passage) it
 * holds its spot between the rails and the wall instead, shuffling to and fro down the passage and facing the car.
 * One left too long once the rider has seen it burrows back into the sand, unscored (`SAND_BURROW`, #1059); never off the
 * passage's stone floor, which it holds while the car is in the dark.
 * With a `wake` (#1361) it first travels under the sand to its spot: only its furrow and the dust at its head show, the
 * head is the target, and a shot there blows it out of the ground for `UNEARTHED`'s bonus; missed, it rises at its spot.
 */
/** On a floor: how far it shuffles either way down the passage, and how far it turns either side of facing the car (radians). */
const FLOOR_SHUFFLE = 8
const FLOOR_SWAY = 0.3
/** How far below its spot it starts to rise from, and how high a shot under the sand throws it. */
const SURFACE_DEPTH = 22
const UNEARTHED_LIFT = 16

const UNEARTHED_BONUS: KillBonus = { points: UNEARTHED.score, label: UNEARTHED.label }
const MOUND_SPACING = SAND_WAKE.length / WAKE_FURROW_MOUNDS

const _point = { x: 0, y: 0, z: 0 }
const _pos = new THREE.Vector3()
const _scale = new THREE.Vector3()
const _turn = new THREE.Quaternion()
const _up = new THREE.Vector3(0, 1, 0)
const _matrix = new THREE.Matrix4()

function setLump(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  _pos.set(x, y, z)
  _scale.set(sx, sy, sz)
  mesh.setMatrixAt(i, _matrix.compose(_pos, _turn, _scale))
}

/**
 * The wake's lumps in the enemy's group (its origin at `head`): the furrow's mounds up to the head, fresher and higher
 * near it, then flattening by `settle` (1 standing, 0 gone); the hole and the dust at the head, `dust` of their size.
 */
function poseWake(mesh: THREE.InstancedMesh, wake: SandWake, head: THREE.Vector3, d: number, settle: number, dust: number, time: number) {
  _turn.setFromAxisAngle(_up, -Math.atan2(wake.uz, wake.ux))
  for (let i = 0; i < WAKE_FURROW_MOUNDS; i++) {
    const along = (i + 0.5) * MOUND_SPACING
    const fresh = Math.max(0, 1 - (d - along) / SAND_WAKE.length)
    const shown = along <= d && settle > 0
    wakePoint(wake, along, 0, _point)
    const h = shown ? (5 + 7 * fresh) * settle : 0
    setLump(mesh, i, _point.x - head.x, _point.y - head.y + h * 0.3, _point.z - head.z, shown ? 14 : 0, h, shown ? 11 : 0)
  }
  const hole = WAKE_FURROW_MOUNDS
  setLump(mesh, hole, 0, 1.5 - SAND_WAKE.headLift, 0, 22 * dust, 4 * dust, 22 * dust)
  for (let p = 0; p < WAKE_PLUME_PUFFS; p++) {
    const phase = time * 3 + p * 2.1
    const r = (22 + 8 * Math.sin(phase)) * dust
    setLump(mesh, hole + 1 + p, Math.cos(phase) * 12 * dust, (14 + 14 * p + 5 * Math.sin(phase * 1.3)) * dust, Math.sin(phase) * 12 * dust, r, r * 0.8, r)
  }
  mesh.instanceMatrix.needsUpdate = true
}

export default function Scorpion(props: EnemyProps) {
  const { floor, wake } = props
  const random = useEnemyRandom(props.id, (rng) => ({
    moveAngle: rng() * Math.PI * 2,
    // 0.6–1.4 rad/s, either way round: a lap in 4.5–10 s at 12–28 units/s.
    turnRate: (0.6 + rng() * 0.8) * (rng() < 0.5 ? -1 : 1),
  }))
  const { turnRate } = random
  // A wake's scorpion comes out facing the way it travelled and sets off round its loop from there.
  const moveAngle = wake ? Math.atan2(wake.uz, wake.ux) : random.moveAngle
  const bodyRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Mesh>(null)
  const furrowRef = useRef<THREE.InstancedMesh>(null)
  const heightFn = useContext(TerrainContext)
  // The Tomb's floor is stone: one there holds its spot through the passage.
  const burrow = useSlipAway(floor ? undefined : SAND_BURROW)
  /** Game time its wake set off (the first frame it moves), and whether it is still under the sand. */
  const wakeStart = useRef<number | null>(null)
  const underSand = useRef(!!wake)

  useLayoutEffect(() => {
    const furrow = furrowRef.current
    if (!furrow) return
    const c = new THREE.Color()
    for (let i = 0; i < WAKE_INSTANCES; i++) {
      furrow.setColorAt(i, c.setHex(i < WAKE_FURROW_MOUNDS ? WAKE_FURROW_COLOR : i === WAKE_FURROW_MOUNDS ? WAKE_HOLE_COLOR : WAKE_DUST_COLOR))
    }
  }, [])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      let heading: number
      let loopTime = time
      if (wake) {
        wakeStart.current ??= time
        const t = time - wakeStart.current
        const d = wakeDistance(wake, t)
        const rise = surfaced(wake, t)
        underSand.current = unearths(wake, t)
        const furrow = furrowRef.current
        if (underSand.current || rise < 1) {
          wakePoint(wake, d, SAND_WAKE.headLift, mesh.position)
          // Rising onto the ground its loop walks (`heightFn`), which the drawn ground only meets at its vertices.
          mesh.position.y += rise * (heightFn(mesh.position.x, mesh.position.z) + SAND_WAKE.headLift - mesh.position.y)
          if (furrow) poseWake(furrow, wake, mesh.position, d, 1, 1 - rise, time)
          if (bodyRef.current) {
            bodyRef.current.visible = !underSand.current
            bodyRef.current.position.y = -SURFACE_DEPTH * (1 - rise)
            bodyRef.current.rotation.y = -moveAngle
          }
          return
        }
        // Up: the loop starts at its spot as it surfaces, the furrow behind it settling into the dunes.
        const up = wake.seconds + SAND_WAKE.surfaceSeconds
        loopTime = time - wakeStart.current - up
        const settle = 1 - loopTime / SAND_WAKE.settleSeconds
        if (furrow && furrow.visible) {
          furrow.visible = settle > 0
          // Where the scorpion stands this frame, before its own move below: a frame's lag on a settling furrow.
          if (settle > 0) poseWake(furrow, wake, mesh.position, wake.length, settle, 0, time)
        }
      }
      if (floor) {
        const along = Math.sin(time * 1.7 + moveAngle) * FLOOR_SHUFFLE
        mesh.position.x = spawnPos.x + Math.cos(floor.heading) * along
        mesh.position.z = spawnPos.z + Math.sin(floor.heading) * along
        mesh.position.y = floor.y + 5
        heading = floor.heading + Math.sin(time * 1.1 + moveAngle) * FLOOR_SWAY
      } else {
        // Turning at `turnRate`: the loop of SCUTTLE_RADIUS it traces passes through the spawn at heading = moveAngle.
        heading = moveAngle + turnRate * loopTime
        const r = SCUTTLE_RADIUS * Math.sign(turnRate)
        mesh.position.x = spawnPos.x + r * (Math.sin(heading) - Math.sin(moveAngle))
        mesh.position.z = spawnPos.z - r * (Math.cos(heading) - Math.cos(moveAngle))
        mesh.position.y = heightFn(mesh.position.x, mesh.position.z) + 5
      }
      const sunk = burrow(mesh.position, time)
      if (sunk < 0) return 'escaped'
      mesh.position.y -= sunk
      if (bodyRef.current) bodyRef.current.rotation.y = -heading
      if (tailRef.current) tailRef.current.rotation.z = Math.sin(time * 2.5) * 0.2
    },
    [moveAngle, turnRate, heightFn, floor, burrow, wake],
  )

  // Shot under the sand: thrown up out of it for the kill pop, and the bonus.
  const killBonus = useCallback(() => (underSand.current ? UNEARTHED_BONUS : null), [])
  const onHit = useCallback(() => {
    // Its furrow goes with the burst: never flashed white (an instanced white is a program the warm-up never drew).
    if (furrowRef.current) furrowRef.current.visible = false
    const body = bodyRef.current
    if (!underSand.current || !body) return
    body.visible = true
    body.position.y = UNEARTHED_LIFT
    body.rotation.x = -0.6
  }, [])

  return (
    <EnemyBase {...props} updatePosition={updatePosition} killBonus={wake ? killBonus : undefined} onHit={wake ? onHit : undefined}>
      <group ref={bodyRef} scale={[8, 8, 8]} rotation={[0, -moveAngle, 0]} visible={!wake}>
        <mesh geometry={SCORPION_GEO} material={SCORPION_SHELL_MAT} />
        <mesh ref={tailRef} position={SCORPION_TAIL_PIVOT} geometry={SCORPION_TAIL_GEO} material={SCORPION_TAIL_MAT} />
      </group>
      {wake && <instancedMesh ref={furrowRef} args={[WAKE_GEO, WAKE_MAT, WAKE_INSTANCES]} frustumCulled={false} />}
    </EnemyBase>
  )
}
