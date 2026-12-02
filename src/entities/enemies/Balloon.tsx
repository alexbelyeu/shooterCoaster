import { useCallback, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { useGameStore } from '@/store/useGameStore'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import { balloonColour, balloonPoints, levelCalls } from '@/levels/barkerCall'
import { inRiderSight } from './riderSight'
import { BALLOON_FLIGHT, balloonEscaped, balloonLift, balloonSway } from './balloonMotion.hot'
import {
  BALLOON_GEO, BALLOON_STRING_GEO,
  BALLOON_BODY_MATS, BALLOON_STRING_MAT,
} from './SharedEnemyAssets'

/**
 * Realistic balloon: teardrop body (scaled sphere), hanging string, one of the five callable colours, slight specular shine.
 * Sways on the wind and floats up; one left too long slips away (`balloonMotion.hot.ts`), unscored. One hung in a
 * tunnel's tube (`motion.kind === 'hang'`, #1369) only bobs. Its colour comes from its id (`barkerCall.ts`
 * `balloonColour`), so on a level the barker calls (#1367) the draw and the double points agree, and so do its
 * reflections.
 */
export default function Balloon(props: EnemyProps) {
  // The first draw was the colour once; still drawn, so the phases (and the run's motion) stay what they were.
  const { bobPhase, swayPhase } = useEnemyRandom(props.id, (rng) => {
    rng()
    return { bobPhase: rng() * Math.PI * 2, swayPhase: rng() * Math.PI * 2 }
  })
  const colorIndex = balloonColour(props.id)
  const runSeed = useGameStore((s) => s.runSeed)
  const currentLevel = useGameStore((s) => s.currentLevel)
  const calls = useMemo(() => levelCalls(getLevelConfig(currentLevel ?? ''), runSeed, RUN_SECONDS), [currentLevel, runSeed])
  const pointsAtHit = useMemo(
    () => (calls ? () => balloonPoints(calls, colorIndex, RUN_SECONDS - useGameStore.getState().timeRemaining) : undefined),
    [calls, colorIndex],
  )
  const holdSlot = props.motion?.kind === 'hold'
  const hang = props.motion?.kind === 'hang'
  const camera = useThree((s) => s.camera)
  const clock = useRef({ settledAt: -1, nearAt: -1 })

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      // In a tunnel's tube (#1369): a slow bob, no wind to carry it off.
      if (hang) {
        mesh.position.y = spawnPos.y + Math.sin(time * 1.6 + bobPhase) * 6 * (props.scale ?? 1)
        return
      }
      const c = clock.current
      if (c.settledAt < 0) c.settledAt = time
      if (c.nearAt < 0 && inRiderSight(mesh.position, camera, BALLOON_FLIGHT.near, BALLOON_FLIGHT.seenCos)) c.nearAt = time
      const age = time - c.settledAt
      const near = c.nearAt < 0 ? 0 : time - c.nearAt
      if (balloonEscaped(near)) return 'escaped'
      mesh.position.x = spawnPos.x + balloonSway(age, swayPhase)
      const lift = balloonLift(near)
      if (holdSlot) {
        mesh.position.y = spawnPos.y + Math.sin(time * 1.6 + bobPhase) * 6 + lift
        return
      }
      mesh.position.y = spawnPos.y + BALLOON_FLIGHT.rise * age + lift
      mesh.position.z = spawnPos.z + BALLOON_FLIGHT.drift * age
    },
    [holdSlot, hang, props.scale, bobPhase, swayPhase, camera],
  )

  return (
    <EnemyBase {...props} updatePosition={updatePosition} pointsAtHit={pointsAtHit}>
      <group>
        {/* Teardrop body + knot */}
        <mesh geometry={BALLOON_GEO} material={BALLOON_BODY_MATS[colorIndex]} />

        {/* String hanging below */}
        <mesh position={[0, -65, 0]} geometry={BALLOON_STRING_GEO} material={BALLOON_STRING_MAT} />
      </group>
    </EnemyBase>
  )
}
