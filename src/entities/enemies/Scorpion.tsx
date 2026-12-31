import { useCallback, useContext, useLayoutEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { useSlipAway } from './useSlipAway'
import { SAND_BURROW } from './slipAway.hot'
import type { KillBonus } from './killPop'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { SCUTTLE_RADIUS } from '../spawning/enemyPlacement'
import { SAND_WAKE } from '../spawning/sandWake'
import { surfaced, unearths, wakeDistance, wakePoint, wakeScale, wakeSetsOff } from '../spawning/sandWake.hot'
import { poseWake } from './scorpionWake.hot'
import { CARRION_GROUND, answerKill } from './carrion.hot'
import { gameTime } from '@/core/gameClock'
import { UNEARTHED } from '@/levels/scoring'
import { SLIP_BURIAL } from '@/entities/spawning/slipSpec'
import { SCORPION_DEATH_STYLE } from '@/effects/worldDeathStyles/desert'
import {
  SCORPION_GEO, SCORPION_SCUTTLE, SCORPION_TAIL_GEO, SCORPION_TAIL_PIVOT,
  SCORPION_SHELL_MAT, SCORPION_TAIL_MAT,
  WAKE_DUST_COLOR, WAKE_FURROW_COLOR, WAKE_FURROW_MOUNDS, WAKE_GEO, WAKE_HOLE_COLOR, WAKE_INSTANCES, WAKE_MAT,
} from './desertEnemyAssets'

/** Its origin's height over the ground its feet are on. */
const STAND_HEIGHT = 5

/**
 * Ground-crawling scorpion: dark chitin with amber jointed legs, in two draw
 * calls (merged shell, swaying tail with its glowing stinger). Its eight legs step in two alternating sets in the shell's
 * vertex shader (`SCORPION_SCUTTLE`); shot, its tail flicks forward over its back. Scuttles round a small loop through
 * where it was placed (#494: a straight crawl took it hundreds of units out of the view its
 * placement chose within seconds), following terrain height. On a dark section's floor (#937, level 2's passage) it
 * holds its spot between the rails and the wall instead, shuffling to and fro down the passage and facing the car.
 * One left too long once the rider has seen it burrows back into the sand, unscored (`SAND_BURROW`, #1059); never off the
 * passage's stone floor, which it holds while the car is in the dark.
 * With a `wake` (#1361) it first travels under the sand to its spot: only its furrow and the dust at its head show, the
 * head is the target, and a shot there blows it out of the ground for `UNEARTHED`'s bonus; missed, it rises at its spot.
 * Shot on the open sand (not the passage's floor), it draws the nearest crows down round its body (`carrion.hot.ts`, #1366).
 */
/** On a floor: how far it shuffles either way down the passage, and how far it turns either side of facing the car (radians). */
const FLOOR_SHUFFLE = 8
const FLOOR_SWAY = 0.3
/** How far below its spot it starts to rise from, and how high a shot under the sand throws it. */
const SURFACE_DEPTH = 22
const UNEARTHED_LIFT = 16

/** The tail's strike on a hit (radians forward about its root). */
const TAIL_FLICK = 0.6

const UNEARTHED_BONUS: KillBonus = { points: UNEARTHED.score, label: UNEARTHED.label }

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
  const camera = useThree((s) => s.camera)
  // The Tomb's floor is stone: one there holds its spot through the passage.
  const burrow = useSlipAway(floor ? undefined : SAND_BURROW)
  /** Game time it first moved, the time its wake set off (`wakeSetsOff`), and whether it is still under the sand. */
  const wakeSeen = useRef<number | null>(null)
  const wakeStart = useRef<number | null>(null)
  const underSand = useRef(!!wake)
  /** Where it is, for the crows its kill draws down. */
  const at = useRef<THREE.Object3D | null>(null)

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
      at.current = mesh
      SCORPION_SCUTTLE.value = time
      let heading: number
      let loopTime = time
      if (wake) {
        wakeSeen.current ??= time
        if (wakeStart.current === null && wakeSetsOff(wake, camera.position.x, camera.position.z, time - wakeSeen.current)) {
          wakeStart.current = time
        }
        const t = wakeStart.current === null ? 0 : time - wakeStart.current
        const d = wakeDistance(wake, t)
        const rise = surfaced(wake, t)
        underSand.current = unearths(wake, t)
        const furrow = furrowRef.current
        const scale = wakeScale(camera.position.distanceTo(mesh.position))
        if (furrow) {
          // The furrow is the sand's, laid out in world units: full size under a scorpion drawn small and let down (Small Game).
          const undo = 1 / mesh.scale.x
          furrow.scale.setScalar(undo)
          furrow.position.y = STAND_HEIGHT * (undo - 1)
        }
        if (underSand.current || rise < 1) {
          wakePoint(wake, d, SAND_WAKE.headLift, mesh.position)
          // Rising onto the ground its loop walks (`heightFn`), which the drawn ground only meets at its vertices.
          mesh.position.y += rise * (heightFn(mesh.position.x, mesh.position.z) + SAND_WAKE.headLift - mesh.position.y)
          if (furrow) poseWake(furrow, wake, mesh.position, d, 1, 1 - rise, time, scale)
          if (bodyRef.current) {
            bodyRef.current.visible = !underSand.current
            bodyRef.current.position.y = -SURFACE_DEPTH * (1 - rise)
            bodyRef.current.rotation.y = -moveAngle
          }
          return
        }
        // Up: the loop starts at its spot as it surfaces, the furrow behind it settling into the dunes.
        const up = wake.seconds + SAND_WAKE.surfaceSeconds
        loopTime = t - up
        const settle = 1 - loopTime / SAND_WAKE.settleSeconds
        if (furrow && furrow.visible) {
          furrow.visible = settle > 0
          // Where the scorpion stands this frame, before its own move below: a frame's lag on a settling furrow.
          if (settle > 0) poseWake(furrow, wake, mesh.position, wake.length, settle, 0, time, scale)
        }
      }
      if (floor) {
        const along = Math.sin(time * 1.7 + moveAngle) * FLOOR_SHUFFLE
        mesh.position.x = spawnPos.x + Math.cos(floor.heading) * along
        mesh.position.z = spawnPos.z + Math.sin(floor.heading) * along
        mesh.position.y = floor.y + STAND_HEIGHT
        heading = floor.heading + Math.sin(time * 1.1 + moveAngle) * FLOOR_SWAY
      } else {
        // Turning at `turnRate`: the loop of SCUTTLE_RADIUS it traces passes through the spawn at heading = moveAngle.
        heading = moveAngle + turnRate * loopTime
        const r = SCUTTLE_RADIUS * Math.sign(turnRate)
        mesh.position.x = spawnPos.x + r * (Math.sin(heading) - Math.sin(moveAngle))
        mesh.position.z = spawnPos.z - r * (Math.cos(heading) - Math.cos(moveAngle))
        mesh.position.y = heightFn(mesh.position.x, mesh.position.z) + STAND_HEIGHT
      }
      const sunk = burrow(mesh.position, time)
      if (sunk < 0) return 'escaped'
      mesh.position.y -= sunk
      if (bodyRef.current) bodyRef.current.rotation.y = -heading
      if (tailRef.current) {
        tailRef.current.rotation.z = Math.sin(time * 2.5) * 0.2
        tailRef.current.rotation.x = Math.sin(time * 1.7) * 0.08
      }
    },
    [moveAngle, turnRate, heightFn, floor, burrow, wake, camera],
  )

  // Shot under the sand: thrown up out of it for the kill pop, and the bonus. Buried by the dune slip (#1364): gone under it, and its bonus.
  const killBonus = useCallback(() => (underSand.current ? UNEARTHED_BONUS : SLIP_BURIAL.bonus), [])
  const onHit = useCallback(() => {
    const p = at.current?.position
    const ground = CARRION_GROUND.current
    if (p && ground && !floor) answerKill(p.x, p.z, gameTime(), ground)
    // Its furrow goes with the burst: never flashed white (an instanced white is a program the warm-up never drew).
    if (furrowRef.current) furrowRef.current.visible = false
    if (tailRef.current) tailRef.current.rotation.x = TAIL_FLICK
    const body = bodyRef.current
    if (SLIP_BURIAL.bonus && body) body.visible = false
    if (!underSand.current || !body) return
    body.visible = true
    body.position.y = UNEARTHED_LIFT
    body.rotation.x = -0.6
  }, [floor])

  return (
    <EnemyBase {...props} deathStyle={SCORPION_DEATH_STYLE} feet={STAND_HEIGHT} updatePosition={updatePosition} killBonus={killBonus} onHit={onHit}>
      <group ref={bodyRef} scale={[8, 8, 8]} rotation={[0, -moveAngle, 0]} visible={!wake}>
        <mesh geometry={SCORPION_GEO} material={SCORPION_SHELL_MAT} />
        <mesh ref={tailRef} position={SCORPION_TAIL_PIVOT} geometry={SCORPION_TAIL_GEO} material={SCORPION_TAIL_MAT} />
      </group>
      {wake && <instancedMesh ref={furrowRef} args={[WAKE_GEO, WAKE_MAT, WAKE_INSTANCES]} frustumCulled={false} />}
    </EnemyBase>
  )
}
