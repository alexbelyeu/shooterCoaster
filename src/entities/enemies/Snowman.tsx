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
import { eventBus } from '@/core/EventBus'
import { breakCombo } from '@/combat/comboRuntime.hot'
import { SNOWBALLED } from '@/levels/scoring'
import { FROST_SMEAR_EVENT } from '@/ui/hud/SnowSplat'
import type { KillBonus } from './killPop'
import {
  AMMO_STAGE, ammoPose, createAmmo, endThrow, inFlight, joinAmmo, leaveAmmo, postAmmo, takeSplat, type CameraFrame,
} from './bruteThrow.hot'
import {
  SNOWMAN_BODY_GEO, SNOWMAN_MAT,
  SNOWMAN_COAL_GEO, SNOWMAN_COAL_MAT,
  SNOWMAN_NOSE_GEO, SNOWMAN_NOSE_MAT,
  SNOWMAN_LEFT_ARM_GEO, SNOWMAN_RIGHT_ARM_GEO, SNOWMAN_ARM_MAT,
} from './arcticEnemyAssets'

const SNOWBALLED_BONUS: KillBonus = { points: SNOWBALLED.score, label: SNOWBALLED.label }
/** Turns a second as it tumbles through the air. */
const TUMBLE = 7
const _pose = new THREE.Vector3()

/**
 * A snowman wanders by the track and sinks back into the snow soon after the rider sees it. A brute can pick it up and
 * throw it at the car (#1609, `bruteThrow.hot.ts`): it hops to the brute, is held overhead and tumbles at the camera. Shot
 * in flight it is `SNOWBALLED`; unshot it splats on that edge of the view (`FROST_SMEAR_EVENT`) and breaks the combo.
 */
export default function Snowman(props: EnemyProps) {
  const { theta, moveSpeed } = useEnemyRandom(props.id, (rng) => {
    const turn = 0.5 + rng() * 1.5
    const speed = 1.5 + rng() * 1.5
    return { theta: leashedTurnRate(speed, turn), moveSpeed: speed }
  })
  const modelRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const leftArmRef = useRef<THREE.Group>(null)
  const rightArmRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const heightFn = useContext(TerrainContext)
  const sink = useSlipAway(SNOW_SINK)
  const [ammo] = useState(createAmmo)
  const [cam] = useState((): CameraFrame & { position: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3 } => ({ position: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() }))
  useEffect(() => {
    joinAmmo(ammo)
    return () => leaveAmmo(ammo)
  }, [ammo])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      if (ammo.stage !== AMMO_STAGE.free) {
        camera.getWorldPosition(cam.position)
        cam.right.setFromMatrixColumn(camera.matrixWorld, 0)
        cam.up.setFromMatrixColumn(camera.matrixWorld, 1)
        const stage = ammoPose(ammo, time, cam, heightFn(mesh.position.x, mesh.position.z) + 26, _pose)
        // Before the spent return: a long frame that carries it past the camera and out still splats.
        if (takeSplat(ammo)) {
          breakCombo()
          eventBus.emit(FROST_SMEAR_EVENT, ammo.side)
        }
        if (stage === AMMO_STAGE.spent) return 'escaped'
        mesh.position.copy(_pose)
        sink(mesh.position, time, true)
        if (modelRef.current) modelRef.current.rotation.x = stage === AMMO_STAGE.flight ? modelRef.current.rotation.x + TUMBLE * delta : 0
        return
      }
      orbitStep(mesh.position, time, dt, moveSpeed, theta)
      const sunk = sink(mesh.position, time)
      if (sunk < 0) return 'escaped'
      mesh.position.y = heightFn(mesh.position.x, mesh.position.z) + 26 - sunk
      postAmmo(ammo, mesh.position.x, mesh.position.y, mesh.position.z, sunk > 0, time)

      if (bodyRef.current) bodyRef.current.rotation.z = Math.sin(time * 3) * 0.06
      if (leftArmRef.current) leftArmRef.current.rotation.x = Math.sin(time * 3) * 0.15
      if (rightArmRef.current) rightArmRef.current.rotation.x = -Math.sin(time * 3) * 0.15
    },
    [theta, moveSpeed, heightFn, sink, ammo, cam, camera],
  )
  const killBonus = useCallback(() => (inFlight(ammo) ? SNOWBALLED_BONUS : null), [ammo])
  // Picked up, it never stands as a statue in the air; shot, its brute's throw is over.
  const noStatue = useCallback(() => ammo.stage !== AMMO_STAGE.free, [ammo])
  const onHit = useCallback(() => endThrow(ammo), [ammo])

  useFrame(() => {
    const parent = modelRef.current?.parent
    // Shot down, it stays as it fell: a Flash Freeze statue doesn't swivel with the ride (#1381).
    if (!modelRef.current || !parent || isDown(parent)) return
    const dx = camera.position.x - parent.position.x
    const dz = camera.position.z - parent.position.z
    modelRef.current.rotation.y = Math.atan2(dx, dz)
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition} killBonus={killBonus} noStatue={noStatue} onHit={onHit}>
      <group ref={modelRef} scale={[1.3, 1.3, 1.3]}>
        <group ref={bodyRef}>
          <mesh geometry={SNOWMAN_BODY_GEO} material={SNOWMAN_MAT} />
          <mesh geometry={SNOWMAN_COAL_GEO} material={SNOWMAN_COAL_MAT} />
          <mesh geometry={SNOWMAN_NOSE_GEO} material={SNOWMAN_NOSE_MAT} />
        </group>

        {/* Stick arms with twig branches */}
        <group ref={leftArmRef} position={[-18, 26, 0]} rotation={[0, 0, -0.6]}>
          <mesh geometry={SNOWMAN_LEFT_ARM_GEO} material={SNOWMAN_ARM_MAT} />
        </group>
        <group ref={rightArmRef} position={[18, 26, 0]} rotation={[0, 0, 0.6]}>
          <mesh geometry={SNOWMAN_RIGHT_ARM_GEO} material={SNOWMAN_ARM_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
