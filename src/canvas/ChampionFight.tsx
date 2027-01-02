import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget, type TargetSpec } from '@/combat/CollisionManager'
import { glanceOff } from '@/combat/glance'
import { payProp } from '@/combat/sightBlast'
import { spot } from '@/combat/spot'
import { championPath, createFight, type Champion } from '@/levels/environments/shared/champion'
import { useChampionMaterial } from '@/levels/environments/shared/championMaterial'
import { CHAMPION_ENTER, CHAMPION_EXIT, pathAt } from '@/levels/environments/shared/champion.hot'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { useUnlit } from '@/levels/environments/shared/useUnlit'
import { RUN_SECONDS } from '@/levels/pacing'
import { CHAMPION } from '@/levels/scoring'
import { levelTime, useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { e2eChampion, isE2E } from '@/testing/e2eState'
import type { TrackParams } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'

interface ChampionFightProps {
  champion: Champion
  track: ArcTable
  speeds: RideSpeeds
  trackParams: TrackParams
  heightFn: HeightFunction
}

/** A run's champion (#2648): `prop` targets (a `shield` while it is shut) that keep the chain, and `CHAMPION`'s points as it falls. */
export default function ChampionFight({ champion, track, speeds, trackParams, heightFn }: ChampionFightProps) {
  const camera = useThree((s) => s.camera)
  const anchor = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const material = useChampionMaterial()
  const glow = useUnlit(true)
  const parts = useMemo(() => champion.build(), [champion])
  useDispose(parts)
  const path = useMemo(
    () => championPath(champion, track, rideProfile(track, speeds, RUN_SECONDS), getTrackDimensions(trackParams).trackScale, heightFn),
    [champion, track, speeds, trackParams, heightFn],
  )
  const { fight, targets } = useMemo(() => {
    const fight = createFight(champion)
    const last = { glancedAt: -1 }
    const targets = champion.targets.map(({ radius }, i) => {
      const at = new THREE.Vector3()
      const spec: TargetSpec = {
        id: `champion-${i}`,
        kind: 'prop',
        drawnBy: () => body.current,
        getPosition: () => at,
        radiusSq: radius ** 2,
        onHit: () => {
          const takes = fight.takes(i)
          if (takes) {
            fight.hit(i)
            if (fight.state.beaten) {
              spot('champion')
              payProp(spec, champion, CHAMPION.score, champion.burst.sound, camera)
            } else sfx().hit(1, placeSound(at))
          } else if (takes === false) glanceOff(last, levelTime(), at)
          return !!takes
        },
      }
      return { at, spec, takes: undefined as boolean | undefined, live: null as CollisionTarget | null }
    })
    return { fight, targets }
  }, [champion, camera])
  useEffect(() => {
    if (isE2E) e2eChampion.state = fight.state
    return () => {
      targets.forEach((t) => unregisterCollisionTarget(t.spec.id))
      if (isE2E) e2eChampion.state = null
    }
  }, [fight, targets])

  useFrame(() => {
    const a = anchor.current
    const b = body.current
    const { state } = fight
    if (!a || !b || useGameStore.getState().phase !== 'playing') return
    const age = levelTime() - champion.from
    if (age < -CHAMPION_ENTER || state.end > (champion.exit ?? CHAMPION_EXIT)) {
      a.visible = false
      return
    }
    fight.tick(age)
    a.visible = true
    pathAt(path, age, a.position)
    a.rotation.y = Math.atan2(camera.position.x - a.position.x, camera.position.z - a.position.z)
    champion.pose(b, state)
    a.updateWorldMatrix(false, true)
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i]
      const { x, y, radius } = champion.targets[i]
      t.at.set(x, y, 0).applyMatrix4(b.matrixWorld)
      const takes = fight.takes(i)
      if (takes !== t.takes) {
        t.takes = takes
        if (takes === undefined) unregisterCollisionTarget(t.spec.id)
        else {
          t.live = registerCollisionTarget(t.spec)
          if (!takes) t.live.kind = 'shield'
        }
      }
      if (t.live) t.live.radiusSq = (radius * b.scale.y) ** 2
    }
  })

  return (
    <group ref={anchor} visible={false}>
      <group ref={body}>
        {parts.map((geometry, i) => <mesh key={i} geometry={geometry} material={i === champion.glow ? glow : material} frustumCulled={false} />)}
      </group>
    </group>
  )
}
