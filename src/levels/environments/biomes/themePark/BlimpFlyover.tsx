import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  BLIMP_CABLE_MAT,
  BLIMP_GONDOLA_GEO,
  BLIMP_GONDOLA_MAT,
  BLIMP_GRAPPLE_GEO,
  BLIMP_HULL_GEO,
  BLIMP_HULL_MAT,
  BLIMP_PROP_AT,
  BLIMP_PROP_GEO,
} from '@/entities/bosses/blimpAssets'
import { BLIMP_LAYOUT } from '@/entities/bosses/bossSpecs'
import { stretchGrapple } from '@/entities/bosses/blimpTow.hot'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { Flyover } from './blimpFlyover'
import { flyoverPose, type FlyoverPose } from './blimpFlyover.hot'
import { feedbackSeconds } from '@/testing/e2eState'

/** Radians a second, as `GoldenBlimp.tsx`'s. */
const PROP_SPIN = 14
/** The grapple is ~2 units thick: scaled so the line reads from ~1,500 units off, its heavy end the anchor's. */
const LINE_WIDTH = 2.5
const GONDOLA_AT: [number, number, number] = [BLIMP_LAYOUT.hullX, BLIMP_LAYOUT.gondolaY, 0]

const _hook = new THREE.Vector3()
const _end = new THREE.Vector3()

/** The Golden Blimp's distant pass (#1463): the boss's shared module-level assets (never disposed), no events or collision targets. */
export default function BlimpFlyover({ track, flyover }: { track: ArcTable; flyover: Flyover }) {
  const root = useRef<THREE.Group>(null)
  const prop = useRef<THREE.Mesh>(null)
  const line = useRef<THREE.Mesh>(null)
  const pose = useMemo(() => ({}) as FlyoverPose, [])

  useFrame((_, delta) => {
    const g = root.current
    const l = line.current
    if (!g || !l || !prop.current) return
    flyoverPose(flyover, distanceAtT(track, rideProgress()), pose)
    g.visible = l.visible = pose.visible
    if (!pose.visible) return
    g.position.set(pose.x, pose.y, pose.z)
    g.rotation.y = pose.yaw
    prop.current.rotation.x += PROP_SPIN * feedbackSeconds(delta)
    _hook.set(pose.hookX, pose.hookY, pose.hookZ)
    _end.set(pose.endX, pose.endY, pose.endZ)
    stretchGrapple(l, _end, _hook, 1)
    l.scale.x = l.scale.z = LINE_WIDTH
  })

  return (
    <>
      <group ref={root} visible={false}>
        <mesh geometry={BLIMP_HULL_GEO} material={BLIMP_HULL_MAT} />
        <mesh ref={prop} geometry={BLIMP_PROP_GEO} material={BLIMP_HULL_MAT} position={BLIMP_PROP_AT} />
        <mesh geometry={BLIMP_GONDOLA_GEO} material={BLIMP_GONDOLA_MAT} position={GONDOLA_AT} />
      </group>
      <mesh ref={line} geometry={BLIMP_GRAPPLE_GEO} material={BLIMP_CABLE_MAT} visible={false} />
    </>
  )
}
