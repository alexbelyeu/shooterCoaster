import { useCallback, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { BAT_FLEET, BAT_GEO, BAT_MAT, BAT_TIME } from './mineEnemyAssets'
import { useFleetSeat } from './useFleetSeat'
import { gameTime } from '@/core/gameClock'
import { createEchoMark, echoBonus } from '@/combat/echo'
import { ECHO_PINGS, flinchPhase, revealLevel, sweepEcho } from '@/combat/echo.hot'

/** The bat's flutter round its spot: a loose loop with a jinking bob, in world units. */
const FLUTTER = { x: 34, y: 14, z: 22, jink: 6 } as const
/** Radians of loop per game second. */
const FLUTTER_RATE = 1.3
/** A pinged bat's flinch (#1410): how far it lurches aside and drops, and how far it tumbles (radians), at its height. */
const FLINCH = { aside: 34, drop: 26, roll: 1.4 } as const
/** The fleet's `instanceEcho` for a bat from no wave in the dark (`EnemyProps.echo`): never hidden there, never outlined. */
const NOT_ECHO = -1

/**
 * A bat (brief: docs/art/ENEMIES.md, #1184): a plum cave bat with glowing red eyes and wing bones, fluttering a loose,
 * jinking loop round where it was placed, its face to the rider, its wings beating on the game clock (`BAT_TIME`).
 * An echo's ring (#1410, `combat/echo.ts`) outlines it in cyan (its fleet's `instanceEcho`) and jams its sonar: it lurches
 * out of its loop, and a kill while it is outlined pays "Echo!".
 */
export default function Bat(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng() * Math.PI * 2,
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const echo = !!props.echo
  const mark = useRef(createEchoMark()).current
  const meshRef = useFleetSeat(BAT_FLEET)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      BAT_TIME.value = time
      const f = time * FLUTTER_RATE + phase
      if (echo) sweepEcho(ECHO_PINGS, mark, mesh.position.x, mesh.position.y, mesh.position.z, time)
      const lurch = Math.sin(Math.PI * flinchPhase(mark, time))
      mesh.position.x = spawnPos.x + Math.sin(f) * FLUTTER.x * hand + lurch * FLINCH.aside * hand
      mesh.position.z = spawnPos.z + Math.cos(f) * FLUTTER.z
      mesh.position.y = spawnPos.y + Math.sin(2 * f) * FLUTTER.y + Math.sin(7.3 * f) * FLUTTER.jink - lurch * FLINCH.drop
      const model = modelRef.current
      if (model) model.rotation.z = -Math.cos(f) * 0.4 * hand + lurch * FLINCH.roll * hand
      if (meshRef.current) meshRef.current.userData.echo = echo ? revealLevel(mark, time) : NOT_ECHO
    },
    [phase, hand, mark, meshRef, echo],
  )
  const killBonus = useCallback(() => {
    const bonus = echo ? echoBonus(mark, gameTime()) : null
    return bonus && { points: bonus.score, label: bonus.label }
  }, [mark, echo])

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition} killBonus={killBonus}>
      <group ref={modelRef} scale={[8, 8, 8]}>
        <mesh ref={meshRef} geometry={BAT_GEO} material={BAT_MAT} />
      </group>
    </EnemyBase>
  )
}
