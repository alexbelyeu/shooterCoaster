import { useCallback, useContext, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import {
  FIRE_IMP_ARMS_GEO, FIRE_IMP_BODY_GEO, FIRE_IMP_EYE_MAT, FIRE_IMP_EYES_GEO, FIRE_IMP_MAT,
  FIRE_IMP_RUMP, FIRE_IMP_SHOULDER, FIRE_IMP_TAIL_GEO, tagHotFlash,
} from './infernoEnemyAssets'
import { FIRE_IMP_LIFT, FIRE_IMP_SCALE, HOP_HEIGHT, HOP_RATE, fireImpHop, hopScaleXZ, hopScaleY, type HopPose } from './fireImpHop.hot'
import { leashedHeading } from './wanderLeash.hot'
import { LAVA_SINK } from './slipAway.hot'
import { useSlipAway } from './useSlipAway'
import { feedStep, hungryGolem, swallow } from './golemFeed.hot'

/** The arms' swing about the shoulders (radians, - = forward and up): at the top of a hop, and thrown up when hit. */
const ARMS_HOP = -1.2
const ARMS_FLINCH = -2.7

/**
 * A stocky, grinning gremlin (brief: docs/art/ENEMIES.md) turned to the rider, darting about in hops: it stretches
 * as it leaves the ground and squashes as it lands, its arms pumping and its tail whipping. Shot, it throws its arms up.
 * One left too long once seen sinks back into the lava crust (`LAVA_SINK`, #1059). With a hungry lava golem near, it
 * hops straight to it instead, facing its way, and dives into its cracks (#1611, `golemFeed.hot.ts`): gone unshot.
 */
export default function FireImp(props: EnemyProps) {
  const { moveSpeed, dirChangeInterval, heading, hopOffset, rng } = useEnemyRandom(props.id, (rng) => ({
    moveSpeed: 3 + rng() * 2, dirChangeInterval: 2 + rng() * 1, heading: rng() * Math.PI * 2, hopOffset: rng(), rng,
  }))
  const dirRef = useRef(heading)
  const lastDirChange = useRef(0)
  const modelRef = useRef<THREE.Group>(null)
  /** Its hit flash is the warm one (#2007), not the flat white. */
  const tagModel = useCallback((model: THREE.Group | null) => {
    modelRef.current = model
    model?.traverse(tagHotFlash)
  }, [])
  const hopRef = useRef<THREE.Group>(null)
  const armsRef = useRef<THREE.Mesh>(null)
  const tailRef = useRef<THREE.Mesh>(null)
  const pose = useRef<HopPose>({ air: 0, land: 0, stretch: 0 })
  const camera = useThree((s) => s.camera)
  const heightFn = useContext(TerrainContext)
  const sink = useSlipAway(LAVA_SINK)
  /** Hopping to a golem: the way it faces then (`atan2(dx, dz)`), else null and it faces the rider. */
  const feedFacing = useRef<number | null>(null)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      const golem = hungryGolem(mesh.position.x, mesh.position.z, time)
      if (golem) {
        feedFacing.current = Math.atan2(golem.x - mesh.position.x, golem.z - mesh.position.z)
        if (feedStep(mesh.position, golem, delta) && swallow(golem, time)) return 'escaped'
      } else {
        feedFacing.current = null
        // Sudden direction changes
        if (time - lastDirChange.current > dirChangeInterval) {
          dirRef.current += (rng() - 0.5) * Math.PI
          lastDirChange.current = time
        }
        dirRef.current = leashedHeading(mesh.position, spawnPos, dirRef.current)

        mesh.position.x += Math.cos(dirRef.current) * moveSpeed * dt
        mesh.position.z += Math.sin(dirRef.current) * moveSpeed * dt
      }
      // The group (the hit sphere's centre) sits mid-body; the model's feet are FIRE_IMP_LIFT below it.
      mesh.position.y = heightFn(mesh.position.x, mesh.position.z) + 2 + FIRE_IMP_LIFT
      const under = sink(mesh.position, time)
      if (under < 0) return 'escaped'
      mesh.position.y -= under

      const p = (time * HOP_RATE + hopOffset) % 1
      const { air, land } = fireImpHop(p, pose.current)
      const hop = hopRef.current
      if (hop) {
        hop.position.y = HOP_HEIGHT * air
        const xz = hopScaleXZ(pose.current)
        hop.scale.set(xz, hopScaleY(pose.current), xz)
        hop.rotation.x = 0.15 * air
      }
      if (armsRef.current) armsRef.current.rotation.x = ARMS_HOP * air + 0.3 * land
      if (tailRef.current) {
        tailRef.current.rotation.y = 0.55 * Math.sin(Math.PI * 2 * p * 2)
        tailRef.current.rotation.x = -0.3 * air + 0.25 * land
      }
    },
    [moveSpeed, dirChangeInterval, hopOffset, heightFn, rng, sink],
  )

  const onHit = useCallback(() => {
    if (armsRef.current) armsRef.current.rotation.x = ARMS_FLINCH
    if (tailRef.current) tailRef.current.rotation.set(0.5, 0, 0)
  }, [])

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = feedFacing.current
      ?? Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit}>
      <group ref={tagModel} position-y={-FIRE_IMP_LIFT} scale={FIRE_IMP_SCALE}>
        <group ref={hopRef}>
          <mesh geometry={FIRE_IMP_BODY_GEO} material={FIRE_IMP_MAT} />
          <mesh geometry={FIRE_IMP_EYES_GEO} material={FIRE_IMP_EYE_MAT} />
          <mesh ref={armsRef} position={FIRE_IMP_SHOULDER} geometry={FIRE_IMP_ARMS_GEO} material={FIRE_IMP_MAT} />
          <mesh ref={tailRef} position={FIRE_IMP_RUMP} geometry={FIRE_IMP_TAIL_GEO} material={FIRE_IMP_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
