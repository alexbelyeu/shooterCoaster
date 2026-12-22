import { useCallback, useEffect, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { blindAge, bossFell, noteSeen, spotterDown, squadFlee, squadSweep, watch } from '@/entities/spawning/surveillance'
import { aimBeam, beamOnCar, blindDrift } from '@/entities/spawning/surveillance.hot'
import { BLIND, SPOTTED_LABEL } from '@/levels/scoring'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import type { KillBonus } from './killPop'
import { DRONE_BOB, DRONE_SWING, HOVER_DRONE_IDS } from './hoverDroneMotion'
import {
  DRONE_BLIND_FLEET, DRONE_BLIND_MAT, DRONE_FLEET, DRONE_GEO, DRONE_MAT, SPOTTER_BEAM_FLEET, SPOTTER_BEAM_GEO, SPOTTER_BEAM_MAT,
} from './cityEnemyAssets'
import { inRiderSight } from './riderSight'
import { DRONE_FLEE } from './slipAway.hot'
import { useGameStore } from '@/store/useGameStore'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

/** Radians of figure-eight per game second. */
const FIGURE_EIGHT_RATE = 0.9
/** How far under the drone's centre a spotter's lamp hangs (its scale of 9). */
const LAMP_DROP = 12
const NO_RAYCAST = () => {}
const BLIND_BONUS: KillBonus = { points: BLIND.score, label: BLIND.label }

const _lamp = { x: 0, y: 0, z: 0 }
const _dir = { x: 0, y: 0, z: 0 }
const _drift = { x: 0, y: 0, z: 0 }

/**
 * A hover drone (brief: docs/art/ENEMIES.md, #323): a dark quad-drone with cyan rotor rings and eye, turned to watch
 * the rider. It hovers where it was placed, bobbing, and drifts a figure-eight round it, nose dipped into the drift. One
 * left too long once the rider has seen it climbs out of the canyon, unscored (`DRONE_FLEE`, #1059). One of a `squad`
 * (#1404, Spotted!, `entities/spawning/surveillance.ts`) climbs out when its spotter's beam has found the car instead; the `spotter`
 * carries the searchlight, and shot while it hunts it leaves the squad blind: eyes dimmed, drifting, never fleeing.
 */
export default function HoverDrone(props: EnemyProps) {
  const { squad, spotter } = props
  const { phase, bobRate, tiltSign, driftHeading } = useEnemyRandom(props.id, (rng) => ({
    phase: rng() * Math.PI * 2,
    bobRate: 1.6 + rng() * 0.8,
    tiltSign: rng() < 0.5 ? -1 : 1,
    driftHeading: rng() * Math.PI * 2,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(squad ? undefined : DRONE_FLEE)
  useEffect(() => {
    HOVER_DRONE_IDS.add(props.id)
    return () => void HOVER_DRONE_IDS.delete(props.id)
  }, [props.id])
  const [blind, setBlind] = useState(false)
  // Where its figure-eight stopped and when, on its own first blind frame: a drone still entering when its spotter
  // fell drifts from its landing, not from the squad's blind age.
  const stoppedAt = useRef<number | null>(null)
  const blindSince = useRef(0)
  const beamRef = useFleetSeat(spotter ? SPOTTER_BEAM_FLEET : null)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      let fled: number
      if (squad) {
        if (useGameStore.getState().boss?.defeated) bossFell(squad, time)
        if (squad.seenAt < 0 && inRiderSight(mesh.position, camera, DRONE_FLEE.near, DRONE_FLEE.seenCos)) noteSeen(squad, time)
        fled = squadFlee(squad, time)
      } else {
        fled = flee(mesh.position, time)
      }
      const beam = beamRef.current
      if (fled < 0) {
        if (beam) beam.visible = false
        return 'escaped'
      }
      const blindFor = squad ? blindAge(squad, time) : -1
      if (blindFor >= 0 && stoppedAt.current === null) {
        stoppedAt.current = time * FIGURE_EIGHT_RATE + phase
        blindSince.current = time
        setBlind(true)
      }
      const f = stoppedAt.current ?? time * FIGURE_EIGHT_RATE + phase
      blindDrift(blindFor < 0 ? -1 : time - blindSince.current, driftHeading, _drift)
      mesh.position.x = spawnPos.x + Math.sin(f) * DRONE_SWING.x + _drift.x
      mesh.position.z = spawnPos.z + Math.sin(2 * f) * DRONE_SWING.z + _drift.z
      mesh.position.y = spawnPos.y + Math.sin(time * bobRate + phase) * DRONE_BOB + fled + _drift.y
      const model = modelRef.current
      if (model) {
        // Banks into the swing's velocity
        model.rotation.z = Math.cos(f) * 0.22 * tiltSign
        model.rotation.x = 0.12 + Math.cos(2 * f) * 0.1
      }
      if (!squad || !beam) return
      // The spotter's beam: sweeping across the car, calling it once it finds it, then locked on as the squad goes.
      _lamp.x = mesh.position.x
      _lamp.y = mesh.position.y - LAMP_DROP
      _lamp.z = mesh.position.z
      const car = camera.position
      if (watch(squad, time, beamOnCar(_lamp, aimBeam(_lamp, car, squadSweep(squad, time), _dir), car))) {
        eventBus.emit('wave:announce', SPOTTED_LABEL, 'line')
        aimBeam(_lamp, car, 0, _dir)
      }
      beam.position.set(_lamp.x, _lamp.y, _lamp.z)
      beam.lookAt(_lamp.x + _dir.x, _lamp.y + _dir.y, _lamp.z + _dir.z)
      beam.visible = true
    },
    [phase, bobRate, tiltSign, driftHeading, flee, squad, camera, beamRef],
  )

  // The spotter shot: its light goes out, and a squad still hunting goes blind.
  const onHit = useCallback(() => {
    if (beamRef.current) beamRef.current.visible = false
    if (squad) spotterDown(squad, gameTime())
  }, [squad, beamRef])
  const killBonus = useCallback(() => (squad?.state === 'blind' ? BLIND_BONUS : null), [squad])

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })
  const meshRef = useFleetSeat(blind ? DRONE_BLIND_FLEET : DRONE_FLEET)

  return (
    <>
      <EnemyBase
        {...props}
        updatePosition={updatePosition}
        onHit={spotter ? onHit : undefined}
        killBonus={squad && !spotter ? killBonus : undefined}
      >
        <group ref={modelRef} scale={[9, 9, 9]}>
          <mesh ref={meshRef} geometry={DRONE_GEO} material={blind ? DRONE_BLIND_MAT : DRONE_MAT} />
        </group>
      </EnemyBase>
      {spotter && (
        <mesh ref={beamRef} geometry={SPOTTER_BEAM_GEO} material={SPOTTER_BEAM_MAT} visible={false} raycast={NO_RAYCAST} />
      )}
    </>
  )
}
