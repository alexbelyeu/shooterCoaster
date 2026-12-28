import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { eventBus } from '@/core/EventBus'
import { sfx } from '@/audio/sfx'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { useGameStore } from '@/store/useGameStore'
import type { MechanicProps } from '@/levels/levelMechanics'
import { DUSK } from '../../shared/dusk'
import { partingTimes } from '../../shared/partingTimes'
import { CLOUD_HOLE } from './cloudSea'
import { holeRadius, sunBreak, tearsNow } from './cloudParting'
import { hauled } from './hauledIslands.hot'
import GroundBelow from './GroundBelow'

/** The camera's jolt as the cloud sea tears open (#1400), and how long it shakes. */
const TEAR_TRAUMA = 0.6
const TEAR_TRAUMA_MS = 1800

/**
 * The clouds part (#1400, `cloudParting.ts`, level 9's mechanic `mechanics/cloudParting.ts`): from the jump's landing the
 * hole torn in Sky's cloud sea follows the ride (`CLOUD_HOLE`), the world below shows through it (`GroundBelow`, one draw,
 * only then), and the tear roars and shakes the camera. The Kite Fortress hauls it shut
 * again late in its fight (#2565), under the sun that breaks out behind it (`DUSK`, #2622). Struck down, he
 * falls through it as it springs open, and the dawn comes back (#2947).
 */
export default function PartingClouds({ trackParams, track, atmosphere }: Pick<MechanicProps<true>, 'trackParams' | 'track' | 'atmosphere'>) {
  const parting = useMemo(() => partingTimes(trackParams, track), [trackParams, track])
  const night = (atmosphere.lampGlow ?? 0) > 0
  const groundRef = useRef<THREE.Mesh>(null)
  const lastRadius = useRef(0)
  useEffect(() => {
    if (!parting) return
    const testApi = window.__SC_TEST__
    if (testApi) testApi.cloudHole = { radius: 0, tear: parting.tear, full: parting.full }
    return () => {
      CLOUD_HOLE.value = 0
      DUSK.value = 0
      const api = window.__SC_TEST__
      if (api) api.cloudHole = null
    }
  }, [parting])
  useFrame(() => {
    if (!parting) return
    const at = rideProgress()
    const held = 1 - hauled(3, gameTime())
    DUSK.value = sunBreak(at) * held
    const radius = holeRadius(parting, at) * (1 - hauled(2, gameTime()) * held)
    CLOUD_HOLE.value = radius
    if (groundRef.current) groundRef.current.visible = radius > 0
    if (tearsNow(lastRadius.current, radius, useGameStore.getState().phase === 'playing')) {
      eventBus.emit(CAMERA_TRAUMA_EVENT, TEAR_TRAUMA, TEAR_TRAUMA_MS)
      sfx().cloudTear()
    }
    lastRadius.current = radius
    const report = window.__SC_TEST__?.cloudHole
    if (report) report.radius = radius
  })
  return parting ? <GroundBelow ref={groundRef} night={night} /> : null
}
