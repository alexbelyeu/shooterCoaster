import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { emitBonus } from '@/combat/bonusScore'
import { getCollisionTargets, processHit, registerCollisionTarget, unregisterCollisionTarget, type TargetSpec } from '@/combat/CollisionManager'
import { addShotLink } from '@/combat/projectiles/shotLinks.hot'
import { blastHits } from '@/combat/showstopper'
import { screenSpot, type ScreenSpot } from '@/combat/splash.hot'
import { WEAPONS } from '@/combat/weapons/weaponTypes'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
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
function blast(self: TargetSpec, { from = 0, reach, targets }: NonNullable<NightSight['blast']>, camera: THREE.Camera, k: number) {
  if (!screenSpot(self, camera, _centre)) return
  getCollisionTargets()
    .filter((t) => !t.weakPoint && !t.hitThisFrame && blastHits(t) > 0)
    .map((target) => ({
      target,
      gap: screenSpot(target, camera, _spot) ? Math.hypot(_spot.x - _centre.x, _spot.y - _centre.y) - _spot.r : Infinity,
    }))
    .filter(({ gap }) => gap <= reach)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, k < from ? 1 : targets)
    .forEach(({ target }) => {
      addShotLink(self.getPosition(), target.getPosition(), WEAPONS.blaster)
      processHit(target, false)
    })
}

interface NightSightsProps {
  sight: NightSight
  track: ArcTable
  speeds: RideSpeeds
}

/** What comes out only after dark (#2510): the world's sight at each of its visits, a `prop` target that pays `NIGHT_SIGHT` once a visit. */
export default function NightSights(props: NightSightsProps) {
  const { sight, track, speeds } = props
  const runId = useGameStore((s) => s.runId)
  const profile = useMemo(() => rideProfile(track, speeds, RUN_SECONDS), [track, speeds])
  const assets = useMemo(
    () => ({ geometry: sight.build(), material: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }) }),
    [sight],
  )
  useDispose(assets)
  return sight.visits.map((visit) => <Visit key={`${runId}-${visit.from}`} {...props} {...assets} visit={visit} profile={profile} />)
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
    const share = () => visitShare(levelTime(), visit.from, sight.seconds)
    const at = new THREE.Vector3()
    const spec: TargetSpec = {
      id: `night-sight-${visit.from}`,
      kind: 'prop',
      getPosition: () => at,
      radiusSq: sight.radius ** 2,
      onHit: () => {
        if (stage.current !== 'out') return false
        end()
        emitBonus(at, { points: NIGHT_SIGHT.score, label: sight.label }, { sound: sight.sound, big: true })
        if (sight.burst) getExplosionPool()?.explode(at, sight.burst)
        if (sight.blast) blast(spec, sight.blast, camera, share())
        return true
      },
    }
    /** The visit is over, shot or not. */
    const end = () => {
      if (stage.current === 'out') sight.end?.(at)
      stage.current = 'gone'
      if (mesh.current) mesh.current.visible = false
      unregisterCollisionTarget(spec.id)
    }
    return { spec, at, share, end }
  }, [sight, visit, camera])
  useEffect(() => () => unregisterCollisionTarget(target.spec.id), [target])

  useFrame(() => {
    const m = mesh.current
    if (!m || stage.current === 'gone') return
    const k = target.share()
    if (k < 0) return
    const playing = useGameStore.getState().phase === 'playing'
    if (k < 1) {
      sight.pose(m, k)
      m.getWorldPosition(target.at)
      if (stage.current === 'waiting' && playing) {
        stage.current = 'out'
        registerCollisionTarget(target.spec)
        sight.call(target.at)
      }
      m.visible = stage.current === 'out'
    } else if (playing) target.end()
  })

  return (
    <group position={place.position} rotation-y={place.yaw}>
      <mesh ref={mesh} name="night-sight" visible={false} geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}
