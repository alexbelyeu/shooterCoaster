import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { WHALE_SPLASH_DEATH_STYLE } from '@/effects/worldDeathStyles/ocean'
import { distanceAtT } from '@/track/arcLength.hot'
import type { MechanicProps } from '@/levels/levelMechanics'
import { rideProgress } from '@/track/rideProgress.hot'
import { createWhale } from './seaMaterials'
import { seaSplash } from './seaSplash'
import {
  SPLASH_FALL, WHALE_LENGTH, breachPhase, breachSite, whalePose, type WhaleBreachSpec, type WhalePose,
} from './whaleBreach'
import { useDispose } from '../../shared/useDispose'

/** Mild: the whale is ~3.7 km off (none with reduced motion, `effectiveShakeScale`). */
const CRASH_TRAUMA = [0.3, 600] as const
/** A phase step this big is a jump (the smoke's `rideTo`), not the ride: no splash. */
const MAX_PHASE_STEP = 0.2

/** Scenery, not a target: one mesh, hidden but for the breach, and nothing raycasts it (shots only test enemies). */
export default function Whale({ config: spec, track, speeds }: MechanicProps<WhaleBreachSpec>) {
  const site = useMemo(() => breachSite(track, speeds, spec), [track, speeds, spec])
  const whale = useMemo(() => createWhale(WHALE_LENGTH), [])
  const meshRef = useRef<THREE.Mesh>(null)
  const state = useMemo(() => ({ phase: -1, pose: {} as WhalePose, at: new THREE.Vector3() }), [])

  useDispose(whale)

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const u = breachPhase(site, distanceAtT(track, rideProgress()))
    const last = state.phase
    state.phase = u
    mesh.visible = u >= 0 && u <= 1
    if (!mesh.visible) return
    const { pose, at } = state
    whalePose(site, u, pose)
    mesh.position.copy(pose)
    mesh.rotation.set(-pose.pitch, Math.atan2(site.dirX, site.dirZ), pose.roll)

    if (u - last > MAX_PHASE_STEP) return
    if (last < SPLASH_FALL && u >= SPLASH_FALL) {
      at.set(pose.x, 0, pose.z)
      seaSplash(at, WHALE_SPLASH_DEATH_STYLE, CRASH_TRAUMA)
    }
  })

  return <mesh ref={meshRef} {...whale} rotation-order="YXZ" visible={false} />
}
