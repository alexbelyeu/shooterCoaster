import { useCallback, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import type { KillBonus } from './killPop'
import { BAT_MODEL_SCALE, ROOST, asleep } from './batRoost'
import { judgeShot, roostPose, type RoostPose } from './batRoost.hot'
import { lastShot } from '@/combat/hitFeedback'
import { gameTime } from '@/core/gameClock'
import { QUIET } from '@/levels/scoring'
import { useEnemyRandom } from './enemyRandom'
import { BAT_FLEET, BAT_GEO, BAT_MAT, BAT_TIME } from './mineEnemyAssets'
import { useFleetSeat } from './useFleetSeat'
import { createEchoMark, echoBonus } from '@/combat/echo'
import { ECHO_PINGS, flinchPhase, revealLevel, sweepEcho, unseen } from '@/combat/echo.hot'
import { e2eRoosts, isE2E } from '@/testing/e2eState'
import { BAT_DEATH_STYLE } from '@/effects/worldDeathStyles/mine'

/** The bat's flutter round its spot: a loose loop with a jinking bob, in world units. */
const FLUTTER = { x: 34, y: 14, z: 22, jink: 6 } as const
/** Radians of loop per game second. */
const FLUTTER_RATE = 1.3
/** A pinged bat's flinch (#1410): how far it lurches aside and drops, and how far it tumbles (radians), at its height. */
const FLINCH = { aside: 34, drop: 26, roll: 1.4 } as const
/** The fleet's `instanceEcho` for a bat from no wave in the dark (`EnemyProps.echo`): never hidden there, never outlined. */
const NOT_ECHO = -1
/** A roosting bat's shot is aimed at it inside its hit radius with this margin (a touch shot's wider hit). */
const AIMED_MARGIN = 1.25

const QUIET_BONUS: KillBonus = { points: QUIET.score, label: QUIET.label }
const _shot = new THREE.Vector3()
const _pose: RoostPose = { x: 0, y: 0, z: 0, fold: 1, flip: 1 }

/**
 * A bat (brief: docs/art/ENEMIES.md, #1184): a plum cave bat with glowing ember wings and eyes, fluttering a loose,
 * jinking loop round where it was placed, its face to the rider, its wings beating on the game clock (`BAT_TIME`).
 * One of a `roost` (#1610, `batRoost.ts`) hangs folded and upside down under a timber set's cap until a shot near the
 * roost wakes it: it drops, unfolds and swarms at the car. Shot while still asleep, it pays `QUIET`. A bat of an `echo`
 * wave (#1410, `combat/echo.ts`) is outlined in cyan by a ring (its fleet's `instanceEcho`) and its sonar is jammed: it
 * lurches out of its loop, and a kill while it is outlined pays "Echo!". The Singing Geode's wide ping (#1413) does the same
 * to every bat it reaches, of an echo wave or not.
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
  const { roost, roostIndex, radius } = props
  const bat = roost && roostIndex !== undefined ? roost.bats[roostIndex] : undefined
  useEffect(() => {
    const seat = meshRef.current
    if (!isE2E || !bat || !seat) return
    e2eRoosts.seats.set(bat, seat)
    return () => {
      e2eRoosts.seats.delete(bat)
    }
  }, [bat, meshRef])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      BAT_TIME.value = time
      const model = modelRef.current
      if (roost && bat) {
        if (lastShot.serial !== roost.serial) {
          _shot.set(lastShot.x, lastShot.y, 0.5).unproject(camera).sub(camera.position).normalize()
          const { x, y, z } = camera.position
          judgeShot(roost, lastShot.serial, time, radius * ROOST.scale * ROOST.hit * AIMED_MARGIN, x, y, z, _shot.x, _shot.y, _shot.z)
        }
        roostPose(_pose, bat, time, spawnPos.x, spawnPos.y, spawnPos.z, camera.matrixWorld.elements)
        mesh.position.set(_pose.x, _pose.y, _pose.z)
        bat.x = _pose.x
        bat.y = _pose.y
        bat.z = _pose.z
        if (model) {
          model.rotation.z = Math.PI * _pose.flip
          // Folded it is drawn mirrored (the shader tucks its wings, `mineEnemyAssets.ts`); opening, its wings spread from half width.
          model.scale.x = _pose.fold >= 0.5 ? -BAT_MODEL_SCALE : BAT_MODEL_SCALE * (1 - _pose.fold)
        }
        return
      }
      const f = time * FLUTTER_RATE + phase
      // A bat of no echo wave is reached only by a wide ping (the Singing Geode's, #1413).
      sweepEcho(ECHO_PINGS, mark, mesh.position.x, mesh.position.y, mesh.position.z, time, !echo)
      const lurch = Math.sin(Math.PI * flinchPhase(mark, time))
      mesh.position.x = spawnPos.x + Math.sin(f) * FLUTTER.x * hand + lurch * FLINCH.aside * hand
      mesh.position.z = spawnPos.z + Math.cos(f) * FLUTTER.z
      mesh.position.y = spawnPos.y + Math.sin(2 * f) * FLUTTER.y + Math.sin(7.3 * f) * FLUTTER.jink - lurch * FLINCH.drop
      if (model) model.rotation.z = -Math.cos(f) * 0.4 * hand + lurch * FLINCH.roll * hand
      const shown = revealLevel(mark, time)
      mesh.userData.trick = unseen(echo, shown) ? 1 : 0
      if (meshRef.current) meshRef.current.userData.echo = echo || shown > 0 ? shown : NOT_ECHO
    },
    [phase, hand, roost, bat, camera, radius, mark, meshRef, echo],
  )
  const killBonus = useCallback(() => {
    const time = gameTime()
    if (bat) {
      const quiet = asleep(bat, time)
      bat.diedAt = time
      return quiet ? QUIET_BONUS : null
    }
    const bonus = echoBonus(mark, time)
    return bonus && { points: bonus.score, label: bonus.label }
  }, [bat, mark])

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })

  return (
    <EnemyBase {...props} deathStyle={BAT_DEATH_STYLE} radiusScale={roost ? ROOST.hit : 1} updatePosition={updatePosition} killBonus={killBonus}>
      <group ref={modelRef} scale={BAT_MODEL_SCALE}>
        <mesh ref={meshRef} geometry={BAT_GEO} material={BAT_MAT} />
      </group>
    </EnemyBase>
  )
}
