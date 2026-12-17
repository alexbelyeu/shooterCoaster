import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { KRAKEN_SPLASH_DEATH_STYLE } from '@/effects/deathStyles'
import type { ArcTable } from '@/track/arcLength'
import { levelSeconds } from '@/core/gameClock'
import { rideProgress } from '@/track/rideProgress.hot'
import { e2eSluice, isE2E } from '@/testing/e2eState'
import { curtainCrossings } from './curtain'
import { dryFront, mountedSluice, sheetDown, wetAt } from './sluice'

/** The water hitting the car: a kick lighter than the ocean's splashdown (none with reduced motion, `effectiveShakeScale`). */
const CURTAIN_TRAUMA = 0.45
const CURTAIN_TRAUMA_MS = 400
/** Spray either side of the car and one dead ahead, this far off the centreline, and this far over the rails. */
const SPRAY_SIDE = 14
const SPRAY_UP = 10

/**
 * The pass behind the waterfall (#1224): spray, a kick and a splash each time the car goes through the curtain
 * (`curtainCrossings`), as the ride's progress passes the crossing; none where level 8's shut sluice (#1416) has run the
 * sheet dry at the car's height.
 */
export default function CurtainSplash({ track }: { track: ArcTable }) {
  const crossings = useMemo(() => curtainCrossings(track).map((c) => c.index), [track])
  const at = useMemo(() => new THREE.Vector3(), [])
  const last = useRef(0)

  useFrame(() => {
    const t = rideProgress()
    const was = last.current
    last.current = t
    if (t <= was) return // a new run starts back at the station
    for (const i of crossings) {
      if (track.t[i] <= was || track.t[i] > t) continue
      const sluice = mountedSluice.state
      if (sluice && wetAt(dryFront(sluice, levelSeconds()), sheetDown(track.y[i])) < 0.5) continue
      if (isE2E) e2eSluice.splashes += 1
      const j = Math.min(i + 4, track.count - 1)
      const fx = track.x[j] - track.x[i]
      const fz = track.z[j] - track.z[i]
      const h = Math.hypot(fx, fz) || 1
      const pool = getExplosionPool()
      for (let k = 0; k < 3; k++) {
        const side = k - 1
        const ahead = k === 1 ? 1 : 0
        at.set(
          track.x[i] + ((-fz * side + fx * ahead) / h) * SPRAY_SIDE,
          track.y[i] + SPRAY_UP,
          track.z[i] + ((fx * side + fz * ahead) / h) * SPRAY_SIDE,
        )
        pool?.explode(at, KRAKEN_SPLASH_DEATH_STYLE)
      }
      eventBus.emit(CAMERA_TRAUMA_EVENT, CURTAIN_TRAUMA, CURTAIN_TRAUMA_MS)
      sfx().kill(1, 'splash', placeSound(at))
    }
  })
  return null
}
