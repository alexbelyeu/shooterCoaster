import { useCallback, useRef } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { inRiderSight } from './riderSight'
import { BALLOON_FLIGHT, balloonEscaped, balloonLift, balloonSway } from './balloonMotion.hot'

/**
 * A balloon's `updatePosition` on the wind (`balloonMotion.hot.ts`), shared by the balloon and the balloon animal (#1608):
 * it sways and rises, and slips away unscored `linger` s after the rider first has it in sight (`onEscape` first, if
 * given). One hung in a tunnel's tube (`motion.kind === 'hang'`, #1369) only bobs; a `hold` formation member bobs in its slot.
 */
export function useBalloonFlight(props: EnemyProps, onEscape?: () => void) {
  // The first draw was the colour once; still drawn, so the phases (and the run's motion) stay what they were.
  const { bobPhase, swayPhase } = useEnemyRandom(props.id, (rng) => {
    rng()
    return { bobPhase: rng() * Math.PI * 2, swayPhase: rng() * Math.PI * 2 }
  })
  const holdSlot = props.motion?.kind === 'hold'
  const hang = props.motion?.kind === 'hang'
  const camera = useThree((s) => s.camera)
  const clock = useRef({ settledAt: -1, nearAt: -1 })

  return useCallback(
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
      if (balloonEscaped(near)) {
        onEscape?.()
        return 'escaped'
      }
      mesh.position.x = spawnPos.x + balloonSway(age, swayPhase)
      const lift = balloonLift(near)
      if (holdSlot) {
        mesh.position.y = spawnPos.y + Math.sin(time * 1.6 + bobPhase) * 6 + lift
        return
      }
      mesh.position.y = spawnPos.y + BALLOON_FLIGHT.rise * age + lift
      mesh.position.z = spawnPos.z + BALLOON_FLIGHT.drift * age
    },
    [holdSlot, hang, props.scale, bobPhase, swayPhase, camera, onEscape],
  )
}
