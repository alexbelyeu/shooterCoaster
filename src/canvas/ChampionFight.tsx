import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget, type TargetSpec } from '@/combat/CollisionManager'
import { glanceOff } from '@/entities/bosses/BossBase'
import { championPath, createFight, type Champion } from '@/levels/environments/shared/champion'
import { CHAMPION_ENTER, CHAMPION_EXIT, pathAt } from '@/levels/environments/shared/champion.hot'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { RUN_SECONDS } from '@/levels/pacing'
import { CHAMPION } from '@/levels/scoring'
import { levelTime, useGameStore } from '@/store/useGameStore'
import { rideProfile } from '@/track/ridePhysics'
import { payProp } from '@/combat/sightBlast'
import type { LevelMechanic, MechanicProps } from '@/levels/levelMechanics'
import { getTrackDimensions } from '@/track/trackDimensions'

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /** The world's champion (#2648, `biomes/<world>/champion.ts`, levels 1, 5 and 10): `CHAMPION.score` is in `maxScore`. Not in Boss Rush. */
    champion: true
  }
}

/** A world's `mechanics/champion.ts`: its champion, mounted where the level says `mechanics: { champion: true }`. */
export const championMechanic = (champion: Champion): LevelMechanic<'champion'> => ({
  Component: (props: MechanicProps<true>) => <Fight key={useGameStore((s) => s.runId)} champion={champion} {...props} />,
  notInBossRush: true,
})

/**
 * What a champion and a sight (`NightSights`) are drawn with: their vertex colours, unlit. Here, and `glanceOff` in `BossBase`,
 * as those imports keep both modules in the level core's chunk: with the two helpers in files of their own, shared JS is 1.3 KB gz
 * more, and naming the modules in `manualChunks` pulls 27 KB or more into startup.
 */
export function useUnlit(): THREE.Material {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), [])
  useDispose(material)
  return material
}

/** A run's champion (#2648): `prop` targets (a `shield` while it is shut) that keep the chain, and `CHAMPION`'s points as it falls. */
function Fight({ champion, track, speeds, trackParams, heightFn }: MechanicProps<true> & { champion: Champion }) {
  const camera = useThree((s) => s.camera)
  const anchor = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const material = useUnlit()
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
        getPosition: () => at,
        radiusSq: radius ** 2,
        onHit: () => {
          const takes = fight.takes(i)
          if (takes) {
            fight.hit(i)
            if (fight.state.beaten) payProp(spec, champion, CHAMPION.score, champion.burst.sound, camera)
            else sfx().hit(1, placeSound(at))
          } else if (takes === false) glanceOff(last, levelTime(), at)
          return !!takes
        },
      }
      return { at, spec, takes: undefined as boolean | undefined, live: null as CollisionTarget | null }
    })
    return { fight, targets }
  }, [champion, camera])
  useEffect(() => () => targets.forEach((t) => unregisterCollisionTarget(t.spec.id)), [targets])

  useFrame(() => {
    const a = anchor.current
    const b = body.current
    const { state } = fight
    if (!a || !b || useGameStore.getState().phase !== 'playing') return
    const age = levelTime() - champion.from
    if (age < -CHAMPION_ENTER || state.end > CHAMPION_EXIT) {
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
        {parts.map((geometry, i) => <mesh key={i} geometry={geometry} material={material} frustumCulled={false} />)}
      </group>
    </group>
  )
}
