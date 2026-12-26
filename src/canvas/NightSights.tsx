import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget, type TargetSpec } from '@/combat/CollisionManager'
import { payProp } from '@/combat/sightBlast'
import { spot } from '@/combat/spot'
import { goldenTargetPosition } from '@/entities/enemies/goldenTarget'
import { visitShare, type NightSight, type NightVisit } from '@/levels/environments/shared/nightSight'
import { trackFrameAt } from '@/levels/environments/shared/trackClearance'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { RUN_SECONDS } from '@/levels/pacing'
import { NIGHT_SIGHT } from '@/levels/scoring'
import { useUnlit } from '@/levels/environments/shared/useUnlit'
import { levelTime, useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'

interface NightSightsProps {
  sight: NightSight
  track: ArcTable
  speeds: RideSpeeds
  /** False: this run doesn't have it, but its program is warmed for the next one, which may. */
  out: boolean
}

/** What comes out only after dark (#2510) or only on some rides (#2561): the world's sight at each of its visits, a `prop` target that pays `NIGHT_SIGHT` once a visit. */
export default function NightSights(props: NightSightsProps) {
  const { sight, track, speeds } = props
  const runId = useGameStore((s) => s.runId)
  const profile = useMemo(() => rideProfile(track, speeds, RUN_SECONDS), [track, speeds])
  const material = useUnlit()
  const geometry = useMemo(() => sight.build(), [sight])
  useDispose(geometry)
  return sight.visits.map((visit) => <Visit key={`${runId}-${visit.from}`} {...props} geometry={geometry} material={material} visit={visit} profile={profile} />)
}

interface VisitProps extends Pick<NightSightsProps, 'sight' | 'track' | 'out'> {
  visit: NightVisit
  profile: Float64Array
  geometry: THREE.BufferGeometry
  material: THREE.Material
}

function Visit({ sight, out, visit, track, profile, geometry, material }: VisitProps) {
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
      drawnBy: () => mesh.current,
      getPosition: () => at,
      radiusSq: sight.radius ** 2,
      onHit: () => {
        if (stage.current !== 'out') return false
        end()
        sight.hit?.(at)
        spot(useGameStore.getState().runVariant === 'night' ? 'nightSight' : 'rareSight')
        payProp(spec, sight, NIGHT_SIGHT.score, sight.sound, camera, share())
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
    if (!out || !m || stage.current === 'gone') return
    const k = target.share()
    if (k < 0) return
    const playing = useGameStore.getState().phase === 'playing'
    if (k < 1) {
      sight.pose(m, k)
      m.getWorldPosition(target.at)
      if (stage.current === 'waiting' && playing) {
        stage.current = 'out'
        registerCollisionTarget(target.spec)
        if (typeof sight.call === 'string') sfx().kill(1, sight.call, placeSound(target.at))
        else sight.call(target.at)
      }
      m.visible = stage.current === 'out'
    } else if (playing) target.end()
  })

  return (
    <group position={place.position} rotation-y={place.yaw}>
      <mesh ref={mesh} visible={false} geometry={geometry} material={material} />
    </group>
  )
}
