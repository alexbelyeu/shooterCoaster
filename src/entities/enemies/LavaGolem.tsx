import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import FleetMesh from './FleetMesh'
import { useEnemyRandom } from './enemyRandom'
import { setFlashMaterial } from './hitFlash'
import { leashedTurnRate, orbitStep } from './wanderLeash.hot'
import { LAVA_SINK } from './slipAway.hot'
import { useSlipAway } from './useSlipAway'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { GOLEM_FEED_DEATH_STYLE } from '@/effects/worldDeathStyles/volcanic'
import { recordE2EGolemFeed } from '@/testing/e2eState'
import {
  absorbFeedHit, createFeedingGolem, golemDied, golemGlow, golemScale, golemWorth, joinGolems, leaveGolems, postGolem,
} from './golemFeed.hot'
import {
  LAVA_GOLEM_BODY_FLEET, LAVA_GOLEM_FED_GLOW, LAVA_GOLEM_FED_MATS, LAVA_GOLEM_FLARE_MAT, LAVA_GOLEM_GLOW, LAVA_GOLEM_HIP,
  LAVA_GOLEM_LEFT_ARM_FLEET, LAVA_GOLEM_LEG_FLEET, LAVA_GOLEM_MAT, LAVA_GOLEM_RIGHT_ARM_FLEET, LAVA_GOLEM_SHOULDER,
} from './infernoEnemyAssets'

/** Stride (radians of walk phase per game second: a step every half cycle), and the legs' and arms' swing (radians). */
const STRIDE_RATE = 2.2
const LEG_SWING = 0.4
const ARM_SWING = 0.45
/** It wades up out of the lava or the crust it spawns in (#1386): from `depth` under its footing to it over `seconds`, easing out. */
const EMERGE = { depth: 14, seconds: 1 } as const

const [HIP_X, HIP_Y, HIP_Z] = LAVA_GOLEM_HIP
const [SHOULDER_X, SHOULDER_Y, SHOULDER_Z] = LAVA_GOLEM_SHOULDER

/** On a hit its seams flare white-hot instead of the white flash. */
const tagFlare = (o: THREE.Object3D) => {
  if ((o as THREE.Mesh).isMesh) setFlashMaterial(o as THREE.Mesh, LAVA_GOLEM_FLARE_MAT)
}

/**
 * A hulking cracked-rock brute on legs (brief: docs/art/ENEMIES.md), turned to the rider: a slow, heavy two-step
 * walk, dropping onto each foot and leaning over it, arms swinging against the legs, its lava seams pulsing.
 * All the unfed golems draw in four calls (`FleetMesh`); a fed or flared one's five parts draw themselves. It wades up out
 * of the lava crust when it appears (`EMERGE`), and one left too long once seen sinks back into it (`LAVA_SINK`, #1059).
 * Fire imps feed it (#1611, `golemFeed.hot.ts`): each one swallowed makes it glow hotter, grow and take one more hit, and its kill pays for every imp in it; each hit it takes on that stored heat cools it a step.
 */
export default function LavaGolem(props: EnemyProps) {
  const { theta, moveSpeed, stepOffset } = useEnemyRandom(props.id, (rng) => {
    const turn = 0.3 + rng() * 0.8
    const speed = 0.8 + rng() * 1.0
    return { theta: leashedTurnRate(speed, turn), moveSpeed: speed, stepOffset: rng() * Math.PI * 2 }
  })
  const modelRef = useRef<THREE.Group>(null)
  // EnemyBase's positioned group (`updatePosition`'s mesh): a fed golem's model sits in a scale wrapper at the origin, so
  // the model's own parent is no place to read where the golem is.
  const placeRef = useRef<THREE.Object3D | null>(null)
  const rigRef = useRef<THREE.Group>(null)
  const leftLegRef = useRef<THREE.Mesh>(null)
  const rightLegRef = useRef<THREE.Mesh>(null)
  const leftArmRef = useRef<THREE.Mesh>(null)
  const rightArmRef = useRef<THREE.Mesh>(null)
  const camera = useThree((s) => s.camera)
  const heightFn = useContext(TerrainContext)
  const sink = useSlipAway(LAVA_SINK)
  const bornAt = useRef(-1)
  const { id, scoreValue } = props
  const golem = useMemo(createFeedingGolem, [])
  // Imps swallowed (its size) and the feeds' hits it has left (its glow): a re-render each, at most six a golem.
  const [feeds, setFeeds] = useState(0)
  const [heat, setHeat] = useState(0)
  useEffect(() => {
    golem.onFeed = (n) => {
      setFeeds(n)
      setHeat(n - golem.spent)
      recordE2EGolemFeed(id, n)
      if (placeRef.current) getExplosionPool()?.explode(placeRef.current.position, GOLEM_FEED_DEATH_STYLE)
    }
    joinGolems(golem)
    return () => {
      leaveGolems(golem)
      golem.onFeed = null
    }
  }, [golem, id])

  const absorbHit = useCallback(() => {
    if (!absorbFeedHit(golem)) return false
    setHeat(golem.feeds - golem.spent)
    if (placeRef.current) getExplosionPool()?.explode(placeRef.current.position, GOLEM_FEED_DEATH_STYLE)
    return true
  }, [golem])
  const pointsAtHit = useCallback(() => {
    const points = golemWorth(scoreValue, golem.feeds)
    golemDied(golem)
    return points
  }, [golem, scoreValue])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      placeRef.current = mesh
      const dt = delta * 60
      orbitStep(mesh.position, time, dt, moveSpeed, theta)
      mesh.position.y = heightFn(mesh.position.x, mesh.position.z) + 2
      const under = sink(mesh.position, time)
      if (under < 0) return 'escaped'
      if (bornAt.current < 0) bornAt.current = time
      const rising = 1 - Math.min((time - bornAt.current) / EMERGE.seconds, 1)
      mesh.position.y -= under + EMERGE.depth * rising * rising
      // Only a golem walking on the crust draws imps: one sinking back into it is leaving.
      if (under === 0) postGolem(golem, mesh.position.x, mesh.position.z, time)

      const glow = 1.8 + 0.7 * Math.sin(time * 2.6)
      LAVA_GOLEM_GLOW.value = glow
      for (let i = 0; i < LAVA_GOLEM_FED_GLOW.length; i++) LAVA_GOLEM_FED_GLOW[i].value = golemGlow(glow, i + 1)

      const step = Math.sin(time * STRIDE_RATE + stepOffset)
      const rig = rigRef.current
      if (rig) {
        // Lowest mid-stride, with its weight over the leading foot.
        rig.position.y = -0.6 * Math.abs(step)
        rig.rotation.set(0.08, 0.08 * step, 0.07 * step)
      }
      if (leftLegRef.current) leftLegRef.current.rotation.x = LEG_SWING * step
      if (rightLegRef.current) rightLegRef.current.rotation.x = -LEG_SWING * step
      if (leftArmRef.current) leftArmRef.current.rotation.x = -ARM_SWING * step
      if (rightArmRef.current) rightArmRef.current.rotation.x = ARM_SWING * step
    },
    [theta, moveSpeed, stepOffset, heightFn, sink, golem],
  )

  // Again after a feed: a new size wraps the model in EnemyBase's scale group, which mounts it afresh.
  useEffect(() => modelRef.current?.traverse(tagFlare), [feeds])

  useFrame(() => {
    const model = modelRef.current
    const at = placeRef.current
    if (!model || !at) return
    model.rotation.y = Math.atan2(camera.position.x - at.position.x, camera.position.z - at.position.z)
  })

  const mat = heat > 0 ? LAVA_GOLEM_FED_MATS[heat - 1] : LAVA_GOLEM_MAT
  return (
    <EnemyBase {...props} updatePosition={updatePosition} absorbHit={absorbHit} pointsAtHit={pointsAtHit} scale={(props.scale ?? 1) * golemScale(feeds)}>
      <group ref={modelRef} scale={[9, 9, 9]}>
        <group ref={rigRef}>
          <FleetMesh fleet={LAVA_GOLEM_BODY_FLEET} material={mat} />
          <FleetMesh ref={leftLegRef} position={[-HIP_X, HIP_Y, HIP_Z]} fleet={LAVA_GOLEM_LEG_FLEET} material={mat} />
          <FleetMesh ref={rightLegRef} position={[HIP_X, HIP_Y, HIP_Z]} fleet={LAVA_GOLEM_LEG_FLEET} material={mat} />
          <FleetMesh ref={leftArmRef} position={[-SHOULDER_X, SHOULDER_Y, SHOULDER_Z]} fleet={LAVA_GOLEM_LEFT_ARM_FLEET} material={mat} />
          <FleetMesh ref={rightArmRef} position={[SHOULDER_X, SHOULDER_Y, SHOULDER_Z]} fleet={LAVA_GOLEM_RIGHT_ARM_FLEET} material={mat} />
        </group>
      </group>
    </EnemyBase>
  )
}
