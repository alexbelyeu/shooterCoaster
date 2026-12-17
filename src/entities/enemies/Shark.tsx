import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { SEA_DIVE } from './seaDive.hot'
import { SHARK_BODY_GEO, SHARK_MAT, SHARK_TAIL_GEO, SHARK_TAIL_ROOT } from './oceanEnemyAssets'
import { useSeaDive } from './useSeaDive'
import { SHARKS, SHOAL_FLEE, createSharkPost, huntTarget, join, leave, postShark, sharkDown } from './shoalFlee.hot'
import { SURF_RELEASE, rogueWaveNow, surfPoint } from '@/levels/environments/biomes/ocean/rogueWave.hot'

/** Tail beats (radians of swim phase per game second) and the sweep's amplitude; the body yaws against it. */
const SWIM_RATE = 4.5
const TAIL_SWEEP = 0.42
const BODY_COUNTER = 0.08
/** Roll into the turn at full sideways speed, as seen by the rider. */
const TURN_ROLL = 0.45
/** A surfer's drift along the crest either side of its mark (units) and its rate (radians a second). */
const SURF_SWAY = 28
const SURF_SWAY_RATE = 0.8

/**
 * A toy shark (brief: docs/art/ENEMIES.md) in two draw calls, body and tail, nose to the rider, circling beside the
 * track: its tail sweeps, the body swaying against it, and it rolls into its turn. Shot, it flinches nose-up; left too
 * long, it dives (`useSeaDive`). One surfing the Rogue Wave (`surf`, #1375) rides in its face at the car instead, and is
 * gone with it once the crest passes under the car. Every shark sets off a flying-fish shoal it swims near (`shoalFlee.hot.ts`,
 * #1614); one that `hunts` leaves its circle to swim straight at the nearest shoal, and on past it once the shoal has burst.
 */
export default function Shark(props: EnemyProps) {
  // Its circle through the spawn point, placed clear of the rails, the stacks and the shore (`spawning/swimOrbit.ts`, #922);
  // a random one where nothing placed it (the turntable).
  const drawn = useEnemyRandom(props.id, (rng) => ({
    radius: 25 + rng() * 35,
    rate: (0.4 + rng() * 0.4) * (rng() < 0.5 ? -1 : 1),
    phase: rng() * Math.PI * 2,
    swim: rng() * Math.PI * 2,
  }))
  const placed = props.orbit
  const orbit = useMemo(() => (placed ? { ...drawn, ...placed } : drawn), [drawn, placed])
  const startTime = useRef<number | null>(null)
  // The direction it swims, (sin, cos) of its heading in world x / z.
  const heading = useRef({ x: 0, z: 1 })
  const modelRef = useRef<THREE.Group>(null)
  const rigRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Mesh>(null)
  const camera = useThree((s) => s.camera)
  const dive = useSeaDive('shark', props.onEscape !== undefined)

  const [post] = useState(createSharkPost)
  useEffect(() => {
    join(SHARKS, post)
    return () => leave(SHARKS, post)
  }, [post])
  // A hunter's run: straight at the shoal, then on the same way once it has burst (or the hunt runs out).
  const hunting = useRef(props.hunts === true)

  const surf = props.surf
  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number, delta: number) => {
      startTime.current ??= time
      const { radius, rate, phase, swim } = orbit
      const wave = rogueWaveNow.site
      const h = heading.current
      if (surf !== undefined && wave) {
        if (rogueWaveNow.shape.tau > SURF_RELEASE) return 'escaped' as const
        const sway = Math.sin(time * SURF_SWAY_RATE + swim)
        surfPoint(wave, rogueWaveNow.shape, surf + SURF_SWAY * sway, mesh.position)
        h.x = wave.dirX - wave.dirZ * 0.3 * sway
        h.z = wave.dirZ + wave.dirX * 0.3 * sway
        postShark(post, mesh.position.x, mesh.position.z, h.x, h.z)
        if (tailRef.current) tailRef.current.rotation.y = TAIL_SWEEP * Math.sin(time * SWIM_RATE + swim)
        return
      }
      const mark = hunting.current && time - startTime.current < SHOAL_FLEE.huntSeconds ? huntTarget(mesh.position.x, mesh.position.z) : null
      if (mark) {
        const dx = mark.x - mesh.position.x
        const dz = mark.z - mesh.position.z
        const d = Math.hypot(dx, dz) || 1
        h.x = dx / d
        h.z = dz / d
      } else hunting.current = false
      if (props.hunts) {
        // Straight on, at the hunt's pace; it dives once the hunt is over.
        const step = Math.min(SHOAL_FLEE.huntSpeed * delta, mark ? Math.hypot(mark.x - mesh.position.x, mark.z - mesh.position.z) : Infinity)
        mesh.position.x += h.x * step
        mesh.position.z += h.z * step
      } else {
        const a = phase + rate * (time - startTime.current)
        mesh.position.x = spawnPos.x + radius * (Math.cos(a) - Math.cos(phase))
        mesh.position.z = spawnPos.z + radius * (Math.sin(a) - Math.sin(phase))
        const dir = Math.sign(rate)
        h.x = -Math.sin(a) * dir
        h.z = Math.cos(a) * dir
      }
      const sunk = mark ? 0 : dive(mesh, time)
      if (sunk >= 1) return 'escaped' as const
      mesh.position.y = 2 - sunk * SEA_DIVE.depth
      postShark(post, mesh.position.x, mesh.position.z, h.x, h.z)

      const beat = Math.sin(time * SWIM_RATE + swim)
      if (tailRef.current) tailRef.current.rotation.y = TAIL_SWEEP * beat
      if (rigRef.current) {
        rigRef.current.rotation.y = -BODY_COUNTER * beat
        rigRef.current.rotation.x = 0.04 * Math.sin(time * SWIM_RATE * 0.5 + swim)
      }
    },
    [orbit, dive, surf, post, props.hunts],
  )

  const onHit = useCallback(() => {
    sharkDown(post)
    if (rigRef.current) rigRef.current.rotation.set(-0.45, 0, 0.3)
    if (tailRef.current) tailRef.current.rotation.y = 0.8
  }, [post])

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    const yaw = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
    model.rotation.y = yaw
    // Its heading across the rider's view (the model's +x): it banks that way.
    const across = heading.current.x * Math.cos(yaw) - heading.current.z * Math.sin(yaw)
    model.rotation.z = -TURN_ROLL * across
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit}>
      <group ref={modelRef} scale={10}>
        <group ref={rigRef}>
          <mesh geometry={SHARK_BODY_GEO} material={SHARK_MAT} />
          <mesh ref={tailRef} position={SHARK_TAIL_ROOT} geometry={SHARK_TAIL_GEO} material={SHARK_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
