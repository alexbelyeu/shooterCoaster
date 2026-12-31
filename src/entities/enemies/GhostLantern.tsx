import { useCallback, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { GHOST_LANTERN_DEATH_STYLE } from '@/effects/worldDeathStyles/mine'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { GHOST_FLAME_FLEET, GHOST_FLAME_GEO, GHOST_FLAME_MAT, GHOST_FLAME_ROOT, GHOST_FLEET, GHOST_GEO, GHOST_MAT } from './mineEnemyAssets'
import { FLARE, GHOST_DRIFT, flameScale, lungeAt, lungeReach, restPhase, settleAt } from './ghostLanternMotion.hot'
import { useFleetSeat } from './useFleetSeat'

const SCALE = 10
const _toRider = new THREE.Vector3()

/** The flame's scale `s` as its group's: it grows taller faster than it grows wide. */
function setFlame(flame: THREE.Object3D, s: number) {
  const wide = Math.sqrt(s)
  flame.scale.set(wide, s, wide)
}

/**
 * A ghost lantern (brief: docs/art/ENEMIES.md, #1338): a miner's lantern whose cold green flame is a ghost, its sad face
 * in the glass. It sways round its spot like a lantern on a hook, its face to the rider, the flame flickering; every
 * `LUNGE.period` s the flame flares (the tell) and it lunges at the car, then drifts back (`ghostLanternMotion.hot.ts`).
 * Hit, the flame gutters and the lantern jolts; it dies snuffed out in a green wisp (`worldDeathStyles/mine.ts`).
 */
export default function GhostLantern(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: restPhase(rng()),
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const flameRef = useRef<THREE.Group>(null)
  const hit = useRef(false)
  // The game second it finished flying in to its spot: its sway and lunge clock start there, at rest (#1449).
  const enteredAt = useRef<number | null>(null)
  const camera = useThree((s) => s.camera)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      enteredAt.current ??= time
      const since = time - enteredAt.current
      const settle = settleAt(since)
      const t = since + phase
      const sway = Math.sin(t * GHOST_DRIFT.rateX) * settle
      mesh.position.set(
        spawnPos.x + sway * GHOST_DRIFT.x * hand,
        spawnPos.y + Math.sin(t * GHOST_DRIFT.rateY) * GHOST_DRIFT.y * settle,
        spawnPos.z + Math.sin(t * GHOST_DRIFT.rateZ) * GHOST_DRIFT.z * settle,
      )
      const lunge = lungeAt(since, phase)
      if (lunge > 0) {
        const toRider = _toRider.copy(camera.position).sub(mesh.position)
        const reach = lungeReach(toRider.length())
        if (reach > 0) mesh.position.addScaledVector(toRider.normalize(), reach * lunge)
      }
      const model = modelRef.current
      if (model) model.rotation.z = -Math.cos(t * GHOST_DRIFT.rateX) * GHOST_DRIFT.roll * hand * settle
    },
    [phase, hand, camera],
  )

  useFrame(() => {
    const model = modelRef.current
    const flame = flameRef.current
    if (!model?.parent || !flame || hit.current) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
    const now = gameTime()
    setFlame(flame, flameScale(now, enteredAt.current === null ? 0 : now - enteredAt.current, phase))
  })

  // The glass cracks under the shot: the flame gutters down into it and the lantern jolts back on its hook.
  const onHit = useCallback(() => {
    hit.current = true
    if (flameRef.current) setFlame(flameRef.current, FLARE.gutter)
    if (modelRef.current) modelRef.current.rotation.x = -0.35
  }, [])

  const bodyRef = useFleetSeat(GHOST_FLEET)
  const flameMeshRef = useFleetSeat(GHOST_FLAME_FLEET)

  return (
    <EnemyBase {...props} deathStyle={GHOST_LANTERN_DEATH_STYLE} updatePosition={updatePosition} onHit={onHit}>
      <group ref={modelRef} scale={[SCALE, SCALE, SCALE]}>
        <mesh ref={bodyRef} geometry={GHOST_GEO} material={GHOST_MAT} />
        <group ref={flameRef} position={GHOST_FLAME_ROOT}>
          <mesh ref={flameMeshRef} geometry={GHOST_FLAME_GEO} material={GHOST_FLAME_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
