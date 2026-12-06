import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { useSlipAway } from './useSlipAway'
import { SNOW_SINK } from './slipAway.hot'
import { isDown } from './enemyDown'
import { leashedTurnRate, orbitStep } from './wanderLeash.hot'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { gameTime } from '@/core/gameClock'
import { inRiderSight } from './riderSight'
import { AMMO_STAGE, BRUTE_THROW, createThrower, dropThrow, mayThrow, postThrower, startThrow, windUp } from './bruteThrow.hot'
import {
  SNOWMAN_BODY_GEO, SNOWMAN_MAT,
  SNOWMAN_COAL_GEO, SNOWMAN_COAL_MAT,
  SNOWMAN_NOSE_GEO, SNOWMAN_NOSE_MAT,
  SNOWMAN_LEFT_ARM_GEO, SNOWMAN_RIGHT_ARM_GEO, SNOWMAN_ARM_MAT,
  SNOWMAN_HAT_GEO, SNOWMAN_HAT_MAT,
  SNOWMAN_SCARF_GEO, SNOWMAN_SCARF_MAT,
} from './arcticEnemyAssets'

/** Seconds of the lean forward after the release. */
const FOLLOW_THROUGH = 0.35

/**
 * Massive snowman brute — 180% scale, top hat, scarf, slow movement.
 * Lumbering orbit with heavy Y bobbing. Seen by the rider, it picks up a nearby snowman and throws it at the car (#1609,
 * `bruteThrow.hot.ts`): it stands still, leans back and raises its arms as it lifts it overhead, and lunges as it lets go.
 * Shot before the release, it drops the snowman.
 */
export default function SnowmanBrute(props: EnemyProps) {
  const { theta, moveSpeed } = useEnemyRandom(props.id, (rng) => {
    const turn = 0.3 + rng() * 0.7
    const speed = 0.8 + rng() * 0.6
    return { theta: leashedTurnRate(speed, turn), moveSpeed: speed }
  })
  const modelRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const leftArmRef = useRef<THREE.Group>(null)
  const rightArmRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const heightFn = useContext(TerrainContext)
  const sink = useSlipAway(SNOW_SINK)
  const [thrower] = useState(createThrower)
  useEffect(() => () => dropThrow(thrower, gameTime()), [thrower])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      // Throwing, it stands its ground.
      const throwing = thrower.ammo !== null
      if (!throwing) orbitStep(mesh.position, time, dt, moveSpeed, theta)
      const sunk = sink(mesh.position, time, throwing)
      if (sunk < 0) {
        dropThrow(thrower, time)
        return 'escaped'
      }
      mesh.position.y = heightFn(mesh.position.x, mesh.position.z) + 36 - sunk
      postThrower(thrower, mesh.position.x, mesh.position.y, mesh.position.z)
      if (sunk === 0 && mayThrow(thrower, mesh.position.distanceTo(camera.position), inRiderSight(mesh.position, camera, BRUTE_THROW.far, BRUTE_THROW.seenCos))) {
        startThrow(thrower, time)
      }

      // The wind-up leans it back with its arms up; the release throws it forward.
      const lift = windUp(thrower, time)
      const a = thrower.ammo
      const after = a && a.stage === AMMO_STAGE.flight ? time - a.since : -1
      const lunge = after >= 0 && after < FOLLOW_THROUGH ? 1 - after / FOLLOW_THROUGH : 0
      const raise = lift >= 0 ? lift : lunge
      if (bodyRef.current) {
        bodyRef.current.rotation.z = Math.sin(time * 3) * 0.06 * (1 - raise)
        bodyRef.current.rotation.x = lift >= 0 ? -0.3 * lift : 0.25 * lunge
      }
      const swing = Math.sin(time * 3) * 0.15 * (1 - raise)
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = swing
        leftArmRef.current.rotation.z = -0.5 + 0.9 * raise
        leftArmRef.current.position.y = 26 + 16 * raise
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -swing
        rightArmRef.current.rotation.z = 0.5 - 0.9 * raise
        rightArmRef.current.position.y = 26 + 16 * raise
      }
    },
    [theta, moveSpeed, heightFn, sink, thrower, camera],
  )
  // Shot mid wind-up, it drops the snowman, which lives on.
  const onHit = useCallback(() => dropThrow(thrower, gameTime()), [thrower])

  useFrame(() => {
    const parent = modelRef.current?.parent
    // Shot down, it stays as it fell: a Flash Freeze statue doesn't swivel with the ride (#1381).
    if (!modelRef.current || !parent || isDown(parent)) return
    const dx = camera.position.x - parent.position.x
    const dz = camera.position.z - parent.position.z
    modelRef.current.rotation.y = Math.atan2(dx, dz)
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit}>
      <group ref={modelRef} scale={[1.8, 1.8, 1.8]}>
        <group ref={bodyRef}>
          <mesh geometry={SNOWMAN_BODY_GEO} material={SNOWMAN_MAT} />
          <mesh geometry={SNOWMAN_HAT_GEO} material={SNOWMAN_HAT_MAT} />
          <mesh geometry={SNOWMAN_SCARF_GEO} material={SNOWMAN_SCARF_MAT} />
          <mesh geometry={SNOWMAN_COAL_GEO} material={SNOWMAN_COAL_MAT} />
          <mesh geometry={SNOWMAN_NOSE_GEO} material={SNOWMAN_NOSE_MAT} />
        </group>

        {/* Thick stick arms with branches */}
        <group ref={leftArmRef} position={[-18, 26, 0]} rotation={[0, 0, -0.5]}>
          <mesh geometry={SNOWMAN_LEFT_ARM_GEO} material={SNOWMAN_ARM_MAT} />
        </group>
        <group ref={rightArmRef} position={[18, 26, 0]} rotation={[0, 0, 0.5]}>
          <mesh geometry={SNOWMAN_RIGHT_ARM_GEO} material={SNOWMAN_ARM_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
