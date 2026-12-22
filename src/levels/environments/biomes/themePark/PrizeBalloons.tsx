import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { levelSeconds } from '@/core/gameClock'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { GOLDEN_BALLOON_DEATH_STYLE } from '@/effects/deathStyles'
import { BLIMP_BALLOON_MAT } from '@/entities/bosses/blimpAssets'
import { BLIMP_LAYOUT } from '@/entities/bosses/bossSpecs'
import { beatenBlimp } from '@/entities/bosses/blimpTow.hot'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import { BALLOON_GEO } from '@/entities/enemies/SharedEnemyAssets'
import type { MechanicProps } from '@/levels/levelMechanics'
import { RUN_SECONDS } from '@/levels/pacing'
import { BLIMP_PRIZE } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { distanceAtT } from '@/track/arcLength.hot'
import { towOf } from '@/track/mechanics'
import { rideProfile } from '@/track/ridePhysics'
import { secondsAtRidden } from '@/track/ridePhysics.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { PRIZE_HIT_RADIUS, prizeAt, prizeLeaves, prizePlace, prizeShare, prizesEndAt } from './prizeBalloons.hot'

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const _m = new THREE.Matrix4()

/**
 * The Golden Blimp's prize balloons (#2256): from its kill they pour out of its hold, wherever it is (sagging on the cable,
 * falling, crashed), and stream up past the car to the end of the run. Bonus targets (`kind: 'bonus'`), one instanced draw.
 */
export default function PrizeBalloons({ track, speeds, trackParams, groundFn }: MechanicProps<true>) {
  const mesh = useRef<THREE.InstancedMesh>(null)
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
    return { balloons, runId: -1, beatenAt: 0, endsAt: 0, left: 0 }
  }, [])
  /** The level second the tow sets the car down, 0 without one. */
  const setDownAt = useMemo(() => {
    const tow = towOf(trackParams.mechanics)
    return tow ? secondsAtRidden(rideProfile(track, speeds, RUN_SECONDS), distanceAtT(track, tow.to)) : 0
  }, [track, speeds, trackParams])

  useEffect(() => () => run.balloons.forEach((b) => unregisterCollisionTarget(b.id)), [run])

  useFrame(() => {
    if (!mesh.current) return
    const t = levelSeconds()
    const { phase, runId } = useGameStore.getState()
    if (runId !== run.runId) {
      run.runId = runId
      for (; run.left > 0; run.left--) unregisterCollisionTarget(run.balloons[run.left - 1].id)
    }
    // Null again once the wreck unmounts, before the run ends: the balloons already out fly on (#2275).
    const { root } = beatenBlimp
    if (root && phase === 'playing') {
      if (!run.left) {
        run.beatenAt = t
        run.endsAt = prizesEndAt(t, setDownAt)
      }
      for (; run.left < BLIMP_PRIZE.count && t - run.beatenAt >= prizeLeaves(run.left, run.beatenAt, run.endsAt); run.left++) {
        const b = run.balloons[run.left]
        b.leftAt = t
        root.localToWorld(b.from.set(BLIMP_LAYOUT.hullX + prizeShare(run.left) * BLIMP_LAYOUT.hullRx, -BLIMP_LAYOUT.hullR, 0))
        prizePlace(run.left, track, rideProgress(), b.place)
        registerCollisionTarget(b)
      }
    }
    mesh.current.visible = run.left > 0
    for (let i = 0; i < run.left; i++) {
      const b = run.balloons[i]
      if (b.leftAt >= 0) {
        prizeAt(t - b.leftAt, b.from, b.place, b.at)
        b.at.y = Math.max(b.at.y, groundFn(b.at.x, b.at.z) + PRIZE_HIT_RADIUS)
      }
      mesh.current.setMatrixAt(i, b.leftAt < 0 ? HIDDEN : _m.makeTranslation(b.at))
    }
    mesh.current.count = run.left
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={mesh} args={[BALLOON_GEO, BLIMP_BALLOON_MAT, BLIMP_PRIZE.count]} frustumCulled={false} visible={false} />
}
