import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { emitBonus } from '@/combat/bonusScore'
import { getCollisionTargets, processHit, registerCollisionTarget, unregisterCollisionTarget, type TargetSpec } from '@/combat/CollisionManager'
import { addShotLink } from '@/combat/projectiles/shotLinks.hot'
import { blastHits } from '@/combat/showstopper'
import { screenSpot, type ScreenSpot } from '@/combat/splash.hot'
import { WEAPONS } from '@/combat/weapons/weaponTypes'
import { eventBus } from '@/core/EventBus'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { FIREWORK_LAUNCH_EVENT, FIREWORK_SHOW_EVENT, type FireworkLaunch } from '@/effects/fireworkEvents'
import { goldenTargetPosition } from '@/entities/enemies/goldenTarget'
import { visitShare, type NightSight, type NightVisit } from '@/levels/environments/shared/nightSight'
import { trackFrameAt } from '@/levels/environments/shared/trackClearance'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { RUN_SECONDS } from '@/levels/pacing'
import { NIGHT_SIGHT } from '@/levels/scoring'
import { levelTime, useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'

const _spot: ScreenSpot = { x: 0, y: 0, r: 0, depth: 0 }
const _centre: ScreenSpot = { x: 0, y: 0, r: 0, depth: 0 }

/** The enemies nearest a hit sight on screen take an ordinary hit each, a streak of light from it to each of them. */
function blast(self: TargetSpec, { reach, targets }: NonNullable<NightSight['blast']>, camera: THREE.Camera) {
  if (!screenSpot(self, camera, _centre)) return
  getCollisionTargets()
    .filter((t) => !t.weakPoint && !t.hitThisFrame && blastHits(t) > 0 && screenSpot(t, camera, _spot))
    .map((target) => {
      screenSpot(target, camera, _spot)
      return { target, gap: Math.hypot(_spot.x - _centre.x, _spot.y - _centre.y) - _spot.r }
    })
    .filter(({ gap }) => gap <= reach)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, targets)
    .forEach(({ target }) => {
      addShotLink(self.getPosition(), target.getPosition(), WEAPONS.blaster)
      processHit(target, false)
    })
}

const launchOf = (sight: NightSight): FireworkLaunch => ({ flightS: sight.seconds, timeScale: useGameStore.getState().timeScale })

interface NightSightsProps {
  sight: NightSight
  track: ArcTable
  speeds: RideSpeeds
}

/** What comes out only after dark (#2510): the world's sight at each of its visits, a `prop` target that pays `NIGHT_SIGHT` once a visit. */
export default function NightSights({ sight, track, speeds }: NightSightsProps) {
  const runId = useGameStore((s) => s.runId)
  const profile = useMemo(() => rideProfile(track, speeds, RUN_SECONDS), [track, speeds])
  const assets = useMemo(
    () => ({ geometry: sight.build(), material: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }) }),
    [sight],
  )
  useDispose(assets)
  return sight.visits.map((visit) => <Visit key={`${runId}-${visit.from}`} sight={sight} visit={visit} track={track} profile={profile} {...assets} />)
}

interface VisitProps extends Pick<NightSightsProps, 'sight' | 'track'> {
  visit: NightVisit
  profile: Float64Array
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

function Visit({ sight, visit, track, profile, geometry, material }: VisitProps) {
  const camera = useThree((s) => s.camera)
  const mesh = useRef<THREE.Mesh>(null)
  const stage = useRef<'waiting' | 'out' | 'gone'>('waiting')
  const place = useMemo(() => {
    const { tx, tz } = trackFrameAt(track, riddenAt(profile, visit.at) % track.length)
    return { position: goldenTargetPosition(track, profile, visit, new THREE.Vector3()), yaw: Math.atan2(-tx, -tz) }
  }, [track, profile, visit])
  const target = useMemo(() => {
    const at = new THREE.Vector3()
    const spec: TargetSpec = {
      id: `night-sight-${visit.from}`,
      kind: 'prop',
      getPosition: () => at,
      radiusSq: sight.radius ** 2,
      onHit: () => {
        if (stage.current !== 'out') return false
        stage.current = 'gone'
        unregisterCollisionTarget(spec.id)
        emitBonus(at, { points: NIGHT_SIGHT.score, label: sight.label }, { sound: sight.sound, big: true })
        if (sight.burst === 'firework') eventBus.emit(FIREWORK_SHOW_EVENT, at)
        else getExplosionPool()?.explode(at, sight.burst)
        if (sight.blast && visitShare(levelTime(), visit.from, sight.seconds) >= sight.blast.from) blast(spec, sight.blast, camera)
        return true
      },
    }
    return { spec, at }
  }, [sight, visit, camera])
  useEffect(() => () => unregisterCollisionTarget(target.spec.id), [target])

  useFrame(() => {
    const m = mesh.current
    if (!m || stage.current === 'gone') return
    const k = visitShare(levelTime(), visit.from, sight.seconds)
    if (k < 0) return
    const playing = useGameStore.getState().phase === 'playing'
    if (k < 1) {
      sight.pose(m, k)
      m.getWorldPosition(target.at)
      if (stage.current === 'waiting' && playing) {
        stage.current = 'out'
        registerCollisionTarget(target.spec)
        if (sight.burst === 'firework') eventBus.emit(FIREWORK_LAUNCH_EVENT, launchOf(sight))
        sight.call?.(target.at)
      }
    } else if (playing) {
      if (stage.current === 'out' && sight.burst === 'firework') eventBus.emit(FIREWORK_SHOW_EVENT, target.at)
      stage.current = 'gone'
      unregisterCollisionTarget(target.spec.id)
    }
    m.visible = stage.current === 'out'
  })

  return (
    <group position={place.position} rotation-y={place.yaw}>
      <mesh ref={mesh} name="night-sight" visible={false} geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}
