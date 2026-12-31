import { useCallback, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useFaceRider } from './useFaceRider'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { SEA_DIVE, swimDepthY } from './seaDive.hot'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { SHARK_BODY_GEO, SHARK_MAT, SHARK_TAIL_GEO, SHARK_TAIL_ROOT } from './oceanEnemyAssets'
import { useSeaDive } from './useSeaDive'
import { SHOAL_FLEE, huntTarget, scareShoal } from './shoalFlee.hot'
import { SURF_RELEASE, rogueWaveNow, surfPoint } from '@/levels/environments/biomes/ocean/rogueWave.hot'
import { SHARK_DEATH_STYLE } from '@/effects/worldDeathStyles/ocean'

/** Tail beats (radians of swim phase per game second) and the sweep's amplitude; the body yaws against it. */
const SWIM_RATE = 4.5
const TAIL_SWEEP = 0.42
const BODY_COUNTER = 0.08
/** Roll into the turn at full sideways speed, as seen by the rider. */
const TURN_ROLL = 0.45
/** A surfer's drift along the crest either side of its mark (units) and its rate (radians a second). */
const SURF_SWAY = 28
const SURF_SWAY_RATE = 0.8
/** Its fin's height over the sea while the rider is above it. */
const SURFACE_Y = 2

/**
 * A toy shark (brief: docs/art/ENEMIES.md) in two draw calls, body and tail, nose to the rider, circling beside the
 * track: its tail sweeps, the body swaying against it, and it rolls into its turn. Shot, it flinches nose-up; left too
 * long, it dives (`useSeaDive`). One surfing the Rogue Wave (`surf`, #1375) rides in its face at the car instead, and is
 * gone with it once the crest passes under the car. A swimming shark sets off a flying-fish shoal it comes near; one that comes
 * with a shoal (its `shoal`) swims straight at it instead of circling (`shoalFlee.hot.ts`, #1614, #1921).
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
  // Its swimming height before a dive: the surface, or the rider's depth in the glass tunnel (`swimDepthY`).
  const swimY = useRef<number | null>(null)
  // The direction it swims, (sin, cos) of its heading in world x / z.
  const heading = useRef({ x: 0, z: 1 })
  const modelRef = useRef<THREE.Group>(null)
  const rigRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Mesh>(null)
  const camera = useThree((s) => s.camera)
  const dive = useSeaDive('shark', props.onEscape !== undefined)

  const { shoal, shoals } = props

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
        if (tailRef.current) tailRef.current.rotation.y = TAIL_SWEEP * Math.sin(time * SWIM_RATE + swim)
        return
      }
      const mark = shoal ? huntTarget(mesh.position.x, mesh.position.z, shoal) : null
      if (mark) {
        const dx = mark.x - mesh.position.x
        const dz = mark.z - mesh.position.z
        const d = Math.hypot(dx, dz) || 1
        h.x = dx / d
        h.z = dz / d
      }
      if (shoal) {
        // No dive while it has a mark, so a hunter always reaches its shoal.
        mesh.position.x += h.x * SHOAL_FLEE.huntSpeed * delta
        mesh.position.z += h.z * SHOAL_FLEE.huntSpeed * delta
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
      swimY.current = swimDepthY(swimY.current ?? SURFACE_Y, camera.position.y, SURFACE_Y, WATER_Y, delta)
      mesh.position.y = swimY.current - sunk * SEA_DIVE.depth
      if (shoals) for (const s of shoals) scareShoal(mesh.position.x, mesh.position.z, h.x, h.z, time, s)

      const beat = Math.sin(time * SWIM_RATE + swim)
      if (tailRef.current) tailRef.current.rotation.y = TAIL_SWEEP * beat
      if (rigRef.current) {
        rigRef.current.rotation.y = -BODY_COUNTER * beat
        rigRef.current.rotation.x = 0.04 * Math.sin(time * SWIM_RATE * 0.5 + swim)
      }
    },
    [orbit, dive, surf, shoal, shoals, camera],
  )

  const onHit = useCallback(() => {
    if (rigRef.current) rigRef.current.rotation.set(-0.45, 0, 0.3)
    if (tailRef.current) tailRef.current.rotation.y = 0.8
  }, [])

  useFaceRider(modelRef)
  useFrame(() => {
    const model = modelRef.current
    if (!model) return
    const yaw = model.rotation.y
    // Its heading across the rider's view (the model's +x): it banks that way.
    const across = heading.current.x * Math.cos(yaw) - heading.current.z * Math.sin(yaw)
    model.rotation.z = -TURN_ROLL * across
  })

  return (
    <EnemyBase {...props} deathStyle={SHARK_DEATH_STYLE} updatePosition={updatePosition} onHit={onHit}>
      <group ref={modelRef} scale={10}>
        <group ref={rigRef}>
          <mesh geometry={SHARK_BODY_GEO} material={SHARK_MAT} />
          <mesh ref={tailRef} position={SHARK_TAIL_ROOT} geometry={SHARK_TAIL_GEO} material={SHARK_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
