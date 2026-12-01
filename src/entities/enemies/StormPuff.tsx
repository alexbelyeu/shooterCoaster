import { useCallback, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { lastShot } from '@/combat/hitFeedback'
import { gameTime } from '@/core/gameClock'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { PUFF_BOLT_FLEET, PUFF_BOLT_GEO, PUFF_BOLT_MAT, PUFF_FLEET, PUFF_GEO, PUFF_MAT } from './skyEnemyAssets'
import { PUFF_FLEE } from './slipAway.hot'
import { DODGE, DRIFT, FLASH, boltScale, dodgeEase, flashAt, nearMiss } from './stormPuffMotion.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

const SCALE = 8
const _shot = new THREE.Vector3()
const _to = new THREE.Vector3()
const _off = new THREE.Vector3()

/**
 * A storm puff (brief: docs/art/ENEMIES.md, #1173): a small, scowling thundercloud drifting between Sky Harbour's
 * islands, its face to the rider. Its lightning bolt hangs small under it and cracks out yellow every few seconds, the
 * cloud swelling with it (`FLASH`). A shot that only just misses it sends it shying sideways off the shot's line
 * (`DODGE`); one left too long once the rider has seen it billows up out of the frame, unscored (`PUFF_FLEE`).
 */
export default function StormPuff(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng() * Math.PI * 2,
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const boltRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(PUFF_FLEE)
  // Its dodge: from one offset to the next, starting at game second `at`; `serial` is the last shot it judged.
  const dodge = useRef({ from: new THREE.Vector3(), to: new THREE.Vector3(), at: -Infinity, serial: lastShot.serial })

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      const fled = flee(mesh.position, time)
      if (fled < 0) return 'escaped'
      const d = dodge.current
      _off.lerpVectors(d.from, d.to, dodgeEase(time - d.at))
      if (d.serial !== lastShot.serial) {
        d.serial = lastShot.serial
        _shot.set(lastShot.x, lastShot.y, 0.5).unproject(camera).sub(camera.position).normalize()
        const toPuff = _to.copy(mesh.position).sub(camera.position)
        const along = toPuff.dot(_shot)
        toPuff.addScaledVector(_shot, -along)
        const miss = toPuff.length()
        if (along > 0 && nearMiss(miss) && time - d.at >= DODGE.cooldown) {
          // Away from the shot's line, mostly sideways
          toPuff.y *= 0.5
          d.from.copy(_off)
          d.to.copy(_off).addScaledVector(toPuff.normalize(), DODGE.distance)
          d.at = time
        }
      }
      const t = time + phase
      mesh.position.set(
        spawnPos.x + Math.sin(t * DRIFT.rateX) * DRIFT.x * hand + _off.x,
        spawnPos.y + Math.sin(t * DRIFT.rateY) * DRIFT.y + _off.y + fled,
        spawnPos.z + Math.sin(t * DRIFT.rateZ) * DRIFT.z + _off.z,
      )
    },
    [phase, hand, flee, camera],
  )

  useFrame(() => {
    const model = modelRef.current
    const bolt = boltRef.current
    if (!model?.parent || !bolt) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
    const flash = flashAt(gameTime(), phase)
    model.scale.setScalar(SCALE * (1 + FLASH.swell * flash))
    bolt.scale.setScalar(boltScale(flash))
  })
  const cloudRef = useFleetSeat(PUFF_FLEET)
  const boltMeshRef = useFleetSeat(PUFF_BOLT_FLEET)

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group ref={modelRef} scale={[SCALE, SCALE, SCALE]}>
        <mesh ref={cloudRef} geometry={PUFF_GEO} material={PUFF_MAT} />
        <group ref={boltRef} position={[0.3, -1.4, 0.8]}>
          <mesh ref={boltMeshRef} geometry={PUFF_BOLT_GEO} material={PUFF_BOLT_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
