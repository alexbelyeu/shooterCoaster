import { useCallback, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { layer, type DeathStyle } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { joinEnemy } from '@/entities/spawning/joinEnemy'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { CREW, REPAIR_CREW, REPAIR_STAGE, busy, createRepairer, finishRepair, joinCrew, leaveCrew, postRepairer, repairPose, scrapRepair } from './botRepair.hot'
import { REPAIR_FLEET, REPAIR_GEO, REPAIR_MAT, REPAIR_TIP_AT } from './cityEnemyAssets'
import { DRONE_BOB } from './hoverDroneMotion'
import { REPAIR_BODY, REPAIR_GLOW, REPAIR_TIP } from './enemyPalette'
import { DRONE_FLEE } from './slipAway.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

// The e2e hook's way to the crew without importing `botRepair.hot.ts` itself (`testing/hooks/repairs.ts`: it would leave this chunk).
;(globalThis as Record<string, unknown>).__scRepair = { CREW, REPAIR_CREW, REPAIR_STAGE, busy, repairPose }

const SCALE = 7
/** How far its welder hangs under the drone, at its scale. */
const TIP_DROP = -REPAIR_TIP_AT[1] * SCALE
/** Seconds between welder sparks while it mends. */
const SPARK_EVERY = 0.3

/** The welder at work: a spit of white and orange sparks off the wreck. */
const MEND_SPARKS: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 10, colors: [REPAIR_TIP, REPAIR_GLOW, '#ffffff'], glow: 4, speed: [30, 90], up: 25, drag: 2.5, gravity: 120, size: 1.4 }),
  ],
  lifetime: 0.6, scale: 1, lift: 0, flash: 2.5, flashColor: REPAIR_GLOW, sound: 'zap',
}
/** A repair dropped (its drone shot mid-job): the half-built bot shorts out in a burst. */
const SCRAP_SPARKS: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 28, colors: [REPAIR_GLOW, REPAIR_TIP, '#ff2fb0'], glow: 4, speed: [50, 150], up: 40, drag: 2.2, gravity: 90, size: 2 }),
  ],
  lifetime: 1, scale: 1, lift: 0, flash: 6, flashColor: REPAIR_GLOW, sound: 'zap',
}

/** Its short-out, kept out of the shared `DEATH_STYLES` (which lends it the hover drone's): orange sparks, a white-hot spit off its welder, dark chunks falling. */
const REPAIR_DEATH: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 30, colors: [REPAIR_GLOW, '#ffc27a', '#ffffff'], glow: 4, speed: [50, 150], up: 20, drag: 2.4, gravity: 50, size: 2.1, hold: 0.1 }),
    layer({ shape: 'chunk', count: 7, colors: [REPAIR_BODY, '#3c4354', '#1a1d26'], speed: [30, 85], up: 40, drag: 0.6, gravity: 160, size: 4.5, spin: 9, hold: 0.7 }),
    layer({ shape: 'spark', count: 6, colors: [REPAIR_TIP], glow: 4, speed: [40, 100], drag: 3, size: 1.4 }),
  ],
  lifetime: 1.5, scale: 1, lift: 0, flash: 6, flashColor: REPAIR_GLOW, sound: 'snap', name: 'repairDrone',
}

const _pose = { x: 0, y: 0, z: 0 }
const _at = new THREE.Vector3()

/**
 * A repair drone (brief: docs/art/ENEMIES.md, #1613): a small orange drone with a welder on a tool arm, shadowing a
 * group of billboard bots from over their street. A bot shot down near it is flown to and rebuilt (`botRepair.hot.ts`):
 * sparks off the wreck for two seconds, then the bot stands again and the drone flies home. Shot mid-job, the repair
 * is dropped in a burst of sparks. Left alone it climbs out like a hover drone (`DRONE_FLEE`), never while on a job.
 */
export default function RepairDrone(props: EnemyProps) {
  const { phase, bobRate } = useEnemyRandom(props.id, (rng) => ({ phase: rng() * Math.PI * 2, bobRate: 1.8 + rng() * 0.8 }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(DRONE_FLEE)
  const repairer = useRef(createRepairer()).current
  const lastSpark = useRef(-1)

  useEffect(() => {
    joinCrew(repairer)
    return () => leaveCrew(repairer)
  }, [repairer])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      const fled = flee(mesh.position, time, busy(repairer, time))
      if (fled < 0) {
        repairer.down = true
        return 'escaped'
      }
      repairer.homeX = spawnPos.x
      repairer.homeY = spawnPos.y + REPAIR_CREW.hover
      repairer.homeZ = spawnPos.z
      const stage = repairPose(repairer, time, _pose)
      const bob = Math.sin(time * bobRate + phase)
      const mending = stage === REPAIR_STAGE.mend
      mesh.position.set(_pose.x, _pose.y + bob * (mending ? 1 : DRONE_BOB) + fled, _pose.z)
      postRepairer(repairer, mesh.position.x, mesh.position.y, mesh.position.z)
      const model = modelRef.current
      if (model) {
        // Nose down over a wreck, the arm reaching in and shaking with the weld; level and rocking as it shadows.
        model.rotation.x = mending ? 0.35 + Math.sin(time * 40) * 0.04 : 0.1 + bob * 0.05
        model.rotation.z = mending ? 0 : Math.cos(time * bobRate + phase) * 0.15
      }
      if (mending && time - lastSpark.current >= SPARK_EVERY) {
        lastSpark.current = time
        _at.set(repairer.wreckX, mesh.position.y - TIP_DROP, repairer.wreckZ)
        getExplosionPool()?.explode(_at, MEND_SPARKS)
      }
      if (finishRepair(repairer, time)) {
        const at = { x: repairer.wreckX, y: repairer.wreckY, z: repairer.wreckZ }
        joinEnemy({ type: 'billboardBot', from: at, to: at, seconds: 0.05, rebuilt: true })
      }
    },
    [flee, repairer, bobRate, phase],
  )

  const onHit = useCallback(() => {
    if (!scrapRepair(repairer, gameTime())) return
    _at.set(repairer.wreckX, repairer.wreckY + REPAIR_CREW.over / 2, repairer.wreckZ)
    getExplosionPool()?.explode(_at, SCRAP_SPARKS)
  }, [repairer])

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })
  const meshRef = useFleetSeat(REPAIR_FLEET)

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit} deathStyle={REPAIR_DEATH}>
      <group ref={modelRef} scale={[SCALE, SCALE, SCALE]}>
        <mesh ref={meshRef} geometry={REPAIR_GEO} material={REPAIR_MAT} />
      </group>
    </EnemyBase>
  )
}
