import { useContext, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { emitBonus } from '@/combat/bonusScore'
import { registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget, type TargetSpec } from '@/combat/CollisionManager'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { CHAMPION_ENTER, CHAMPION_EXIT, championPath, createFight, pathAt, type Champion } from '@/levels/environments/shared/champion'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { RUN_SECONDS } from '@/levels/pacing'
import { CHAMPION } from '@/levels/scoring'
import { levelTime, useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { blast } from '@/combat/sightBlast'
import type { LevelMechanic, MechanicProps } from '@/levels/levelMechanics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { BOSS_GLANCE_DEATH_STYLE } from '@/effects/deathStyles'

interface ChampionFightProps {
  champion: Champion
  track: ArcTable
  speeds: RideSpeeds
  trackScale: number
}

declare module '@/types/level' {
  interface LevelMechanicConfigs {
    /** The world's champion (#2648, `biomes/<world>/champion.ts`, levels 1, 5 and 10): `CHAMPION.score` is in `maxScore`. Not in Boss Rush. */
    champion: true
  }
}

/** A run's champion (#2648): `prop` targets (a `shield` while it is shut) that keep the chain, and `CHAMPION`'s points as it falls. */
export default function ChampionFight(props: ChampionFightProps) {
  return <Fight key={useGameStore((s) => s.runId)} {...props} />
}

/** A world's `mechanics/champion.ts`: its champion, mounted where the level says `mechanics: { champion: true }`. */
export const championMechanic = (champion: Champion): LevelMechanic<'champion'> => ({
  Component: ({ track, speeds, trackParams }: MechanicProps<true>) => (
    <ChampionFight champion={champion} track={track} speeds={speeds} trackScale={getTrackDimensions(trackParams).trackScale} />
  ),
  notInBossRush: true,
})

/** Seconds between a shut champion's sparks, so held fire can't fill the pool. */
const GLANCE_EVERY = 0.25

function Fight({ champion, track, speeds, trackScale }: ChampionFightProps) {
  const ground = useContext(TerrainContext)
  const camera = useThree((s) => s.camera)
  const anchor = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const material = useMemo(() => ({ unlit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }) }), [])
  const parts = useMemo(() => champion.build(), [champion])
  useDispose(material)
  useEffect(() => () => parts.forEach((g) => g.dispose()), [parts])
  const path = useMemo(
    () => championPath(champion, track, rideProfile(track, speeds, RUN_SECONDS), trackScale, ground),
    [champion, track, speeds, trackScale, ground],
  )
  const fight = useMemo(() => createFight(champion), [champion])
  const glancedAt = useRef(-1)
  const targets = useMemo(
    () =>
      champion.targets.map(({ radius }, i) => {
        const at = new THREE.Vector3()
        const base = { id: `champion-${i}`, getPosition: () => at, radiusSq: radius ** 2 }
        const prop: TargetSpec = {
          ...base,
          kind: 'prop',
          onHit: () => {
            if (!fight.takes(i)) return false
            fight.hit(i)
            if (!fight.state.beaten) sfx().hit(1, placeSound(at))
            else {
              sfx().kill(1, champion.sound, placeSound(at))
              emitBonus(at, { points: CHAMPION.score, label: champion.label }, { big: true })
              getExplosionPool()?.explode(at, champion.burst)
              if (champion.blast) blast(prop, champion.blast, camera, 1)
            }
            return true
          },
        }
        const shield: TargetSpec = {
          ...base,
          kind: 'shield',
          onHit: () => {
            if (levelTime() - glancedAt.current < GLANCE_EVERY) return
            glancedAt.current = levelTime()
            getExplosionPool()?.explode(at, BOSS_GLANCE_DEATH_STYLE)
          },
        }
        return { at, prop, shield, takes: undefined as boolean | undefined, live: null as CollisionTarget | null }
      }),
    [champion, fight, camera],
  )
  useEffect(() => () => targets.forEach((t) => unregisterCollisionTarget(t.prop.id)), [targets])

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
        if (takes === undefined) unregisterCollisionTarget(t.prop.id)
        else t.live = registerCollisionTarget(takes ? t.prop : t.shield)
      }
      if (t.live) t.live.radiusSq = (radius * b.scale.y) ** 2
    }
  })

  return (
    <group ref={anchor} visible={false}>
      <group ref={body}>
        {parts.map((geometry, i) => <mesh key={i} geometry={geometry} material={material.unlit} frustumCulled={false} />)}
      </group>
    </group>
  )
}
