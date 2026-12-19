import { useCallback, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { GLIDE, LEAN, SHUDDER, TELL, tellAt, turnToward, wingBeat } from './mantaGlide.hot'
import {
  MANTA, MANTA_BODY_GEO, MANTA_FLEET, MANTA_GLOW_FLEET, MANTA_GLOW_GEO, MANTA_GLOW_MAT, MANTA_MAT, MANTA_TIP_FLEET,
  MANTA_TIP_GEO, MANTA_WING_FLEET, MANTA_WING_GEO,
} from './skyEnemyAssets'
import { MANTA_SINK } from './slipAway.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

const SCALE = 8
const UP = new THREE.Vector3(0, 1, 0)
const _toCar = new THREE.Vector3()
const _lean = new THREE.Quaternion()
const _unturn = new THREE.Quaternion()

/** One wing: its hinge on the body, the tip's hinge on it, and its four meshes' fleet seats. */
function useWing() {
  return {
    flap: useRef<THREE.Group>(null),
    tip: useRef<THREE.Group>(null),
    inner: useFleetSeat(MANTA_WING_FLEET),
    outer: useFleetSeat(MANTA_TIP_FLEET),
    glow: useFleetSeat(MANTA_GLOW_FLEET),
  }
}
type Wing = ReturnType<typeof useWing>

function Wing({ wing, side }: { wing: Wing; side: 1 | -1 }) {
  // The left wing is the right one turned half round (`MANTA`: symmetric fore and aft).
  return (
    <group position={[MANTA.root * side, 0, 0]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
      <group ref={wing.flap}>
        <mesh ref={wing.inner} geometry={MANTA_WING_GEO} material={MANTA_MAT} />
        <group ref={wing.tip} position={[MANTA.mid, 0, 0]}>
          <mesh ref={wing.outer} geometry={MANTA_TIP_GEO} material={MANTA_MAT} />
          <mesh ref={wing.glow} geometry={MANTA_GLOW_GEO} material={MANTA_GLOW_MAT} />
        </group>
      </group>
    </group>
  )
}

function pose(wing: Wing, inner: number, tip: number) {
  if (wing.flap.current) wing.flap.current.rotation.z = inner
  if (wing.tip.current) wing.tip.current.rotation.z = tip
}

/**
 * A sky manta (brief: docs/art/ENEMIES.md, #1344): what lives under Sky Harbour's cloud sea. A wave rises out of the hole
 * once the clouds part (a `line` formation's entry comes up out of the floor), then each loops slowly under the track,
 * banking into the turn, its wings rippling; on its tell it turns to the car and rears up, its gold belly to the rider.
 * Left too long once seen it sinks back down through the hole, unscored (`MANTA_SINK`). Shot, its wings snap down.
 */
export default function SkyManta(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng(),
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const leanRef = useRef<THREE.Group>(null)
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(MANTA_SINK)
  const startAngle = useRef<number | null>(null)
  const beat = useRef({ inner: 0, tip: 0 })
  const right = useWing()
  const left = useWing()
  const bodyRef = useFleetSeat(MANTA_FLEET)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      const fled = flee(mesh.position, time)
      if (fled < 0) return 'escaped'
      // A loop through where it rose to, starting there.
      const a = time * GLIDE.rate * hand + phase * 2 * Math.PI
      startAngle.current ??= a
      const a0 = startAngle.current
      const tell = tellAt(time, phase)
      mesh.position.x = spawnPos.x + GLIDE.radius * (Math.cos(a) - Math.cos(a0))
      mesh.position.z = spawnPos.z + GLIDE.radius * (Math.sin(a) - Math.sin(a0))
      mesh.position.y = spawnPos.y + Math.sin(2 * a) * GLIDE.bob + tell * TELL.climb - fled
      const model = modelRef.current
      if (model) {
        // Along the loop (+z forward), turning to the car as it rears; banked into the turn, levelling as it rears.
        const heading = Math.atan2(-Math.sin(a) * hand, Math.cos(a) * hand)
        const toCar = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z)
        model.rotation.y = turnToward(heading, toCar, tell)
        model.rotation.x = -TELL.pitch * tell
        model.rotation.z = GLIDE.bank * hand * (1 - tell)
        // Seen from a little above, a flat manta is a sliver: it leans its back toward the car, less as it rears.
        const lean = leanRef.current
        if (lean) {
          _toCar.subVectors(camera.position, mesh.position).normalize().applyQuaternion(_unturn.copy(model.quaternion).invert())
          lean.quaternion.identity().slerp(_lean.setFromUnitVectors(UP, _toCar), LEAN * (1 - tell))
        }
      }
      const w = wingBeat(time, phase * 2 * Math.PI, beat.current)
      pose(right, w.inner, w.tip)
      pose(left, w.inner, w.tip)
    },
    [phase, hand, flee, camera, right, left],
  )

  const onHit = useCallback(() => {
    pose(right, SHUDDER.inner, SHUDDER.tip)
    pose(left, SHUDDER.inner, SHUDDER.tip)
  }, [right, left])

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit}>
      <group ref={modelRef} scale={SCALE} rotation-order="YXZ">
        <group ref={leanRef}>
          <mesh ref={bodyRef} geometry={MANTA_BODY_GEO} material={MANTA_MAT} />
          <Wing wing={right} side={1} />
          <Wing wing={left} side={-1} />
        </group>
      </group>
    </EnemyBase>
  )
}
