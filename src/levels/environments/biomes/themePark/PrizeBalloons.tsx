import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { levelSeconds } from '@/core/gameClock'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { GOLDEN_BALLOON_DEATH_STYLE } from '@/effects/deathStyles'
import { BLIMP_BALLOON_MAT } from '@/entities/bosses/blimpAssets'
import { BLIMP_LAYOUT } from '@/entities/bosses/bossSpecs'
import { CREW_LOBS, prizeHold } from '@/entities/bosses/blimpTow.hot'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { BALLOON_GEO } from '@/entities/enemies/SharedEnemyAssets'
import type { MechanicProps } from '@/levels/levelMechanics'
import { soonestEnd, towSetDownAt } from '@/levels/bossWin'
import { BLIMP_PRIZE } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { rideProgress } from '@/track/rideProgress.hot'
import { PRIZE_HIT_RADIUS, prizeAt, prizeLeaves, prizePlace, prizeShare } from './prizeBalloons.hot'

const _m = new THREE.Matrix4()

/**
 * The Golden Blimp's prize balloons (#2256): its crew lob volleys of them at the car on the tow (#2359), and from its kill the
 * rest pour out of its hold, wherever it is (sagging on the cable, falling, crashed), up past the car to the end of the run. Bonus targets (`kind: 'bonus'`), one instanced draw.
 */
export default function PrizeBalloons({ track, speeds, trackParams, groundFn }: MechanicProps<true>) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const runId = useGameStore((s) => s.runId)
  // A fresh set each run (`runId`), not once `prizeHold` is empty again: the wreck unmounts before the run ends (#2275).
  const run = useMemo(() => {
    const balloons = Array.from({ length: BLIMP_PRIZE.count }, (_, i) => {
      const balloon = {
        id: `${BLIMP_PRIZE.idPrefix}${i}`,
        kind: 'bonus' as const,
        at: new THREE.Vector3(),
        from: new THREE.Vector3(),
        place: new THREE.Vector3(),
        /** The level second it left the hold; -1 once shot. */
        leftAt: -1,
        getPosition: () => balloon.at,
        radiusSq: PRIZE_HIT_RADIUS ** 2,
        // Unregistered at once, so never hit twice. No `leftAt` check here: Rollup takes the -1 above for constant and drops the handler.
        onHit: () => {
          balloon.leftAt = -1
          unregisterCollisionTarget(balloon.id)
          scoreKill(BLIMP_PRIZE.score)
          emitKill(balloon.at, BLIMP_PRIZE.score, GOLDEN_BALLOON_DEATH_STYLE)
        },
      }
      return balloon
    })
    return { balloons, setDownAt: towSetDownAt(track, speeds, trackParams.mechanics), beatenAt: 0, lobbed: 0, left: 0 }
  }, [track, speeds, trackParams, runId])

  useEffect(() => () => run.balloons.forEach((b) => unregisterCollisionTarget(b.id)), [run])

  useFrame(() => {
    if (!mesh.current) return
    const t = levelSeconds()
    const { root, since, beaten } = prizeHold
    if (root && useGameStore.getState().phase === 'playing') {
      if (!beaten) {
        run.beatenAt = t
        run.lobbed = run.left
      }
      const endsAt = soonestEnd(run.beatenAt, run.setDownAt)
      for (; run.left < BLIMP_PRIZE.count && (beaten ? t - run.beatenAt >= prizeLeaves(run.left, run.beatenAt, endsAt, run.lobbed) : since >= CREW_LOBS[run.left]); run.left++) {
        const b = run.balloons[run.left]
        b.leftAt = t
        root.localToWorld(b.from.set(BLIMP_LAYOUT.hullX + prizeShare(run.left) * BLIMP_LAYOUT.hullRx, -BLIMP_LAYOUT.hullR, 0))
        prizePlace(run.left, track, rideProgress(), b.place)
        registerCollisionTarget(b)
      }
    }
    for (let i = 0; i < run.left; i++) {
      const b = run.balloons[i]
      if (b.leftAt < 0) _m.makeScale(0, 0, 0)
      else {
        prizeAt(t - b.leftAt, b.from, b.place, b.at)
        b.at.y = Math.max(b.at.y, groundFn(b.at.x, b.at.z) + PRIZE_HIT_RADIUS)
        _m.makeTranslation(b.at)
      }
      mesh.current.setMatrixAt(i, _m)
    }
    mesh.current.count = run.left
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={mesh} args={[BALLOON_GEO, BLIMP_BALLOON_MAT, BLIMP_PRIZE.count]} frustumCulled={false} />
}
