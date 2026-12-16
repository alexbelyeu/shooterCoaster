import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { sfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import { getCollisionTargets, isEnemyTarget } from '@/combat/CollisionManager'
import { lastShot } from '@/combat/hitFeedback'
import { ECHO, emitPing, resetEchoPings, ringRadius } from '@/combat/echo'
import { ECHO_LISTENER, ECHO_PINGS } from '@/combat/echo.hot'
import { DARKNESS } from '@/track/darkSection.hot'
import { ECHO_RING } from './echoRing'

/** How dark the ride must be for a shot to ping (`DARKNESS`, 0..1): inside a dark section, past its ramp's middle. */
const PING_DARKNESS = 0.5
const CYAN = new THREE.Color(0.35, 1, 1.1)

const _ray = new THREE.Raycaster()
const _ndc = new THREE.Vector2()
const _to = new THREE.Vector3()
const _at = new THREE.Vector3()
const _matrix = new THREE.Matrix4()
const _scale = new THREE.Vector3()
const _fade = new THREE.Color()

/**
 * Echo (#1410, `combat/echo.ts`): in the mine's dark each shot (at most one every `minGapSeconds`) pings from where it
 * lands, the first enemy on its line or the rock `reach` down it, with the ping's sound; its ring (`ECHO_RING`) faces
 * the rider, sweeps out from there and fades. The bats read the same pings to light up (`Bat.tsx`), the Mine Wyrm
 * hunts them (`ECHO_LISTENER`, which pings every shot while it fights, #1337), and the Singing Geode's one cavern-wide
 * ping (`SingingGeode.tsx`, #1413) is drawn here with them.
 */
export default function EchoPings() {
  const camera = useThree((s) => s.camera)
  // A Retry keeps the scene and restarts the clock: last run's pings go with it.
  const runId = useGameStore((s) => s.runId)

  useEffect(() => {
    resetEchoPings(ECHO_PINGS)
    const onFire = () => {
      if (DARKNESS.value < PING_DARKNESS && !ECHO_LISTENER.live) return
      _ray.setFromCamera(_ndc.set(lastShot.x, lastShot.y), camera)
      const { origin, direction } = _ray.ray
      let best: number = ECHO_LISTENER.live ? ECHO_LISTENER.reach : ECHO.reach
      for (const target of getCollisionTargets()) {
        if (!isEnemyTarget(target)) continue
        const along = _to.subVectors(target.getPosition(), origin).dot(direction)
        if (along > 0 && along < best && _to.lengthSq() - along * along <= target.radiusSq) best = along
      }
      _at.copy(direction).multiplyScalar(best).add(origin)
      if (emitPing(ECHO_PINGS, _at.x, _at.y, _at.z, gameTime())) sfx().echoPing()
    }
    eventBus.on('weapon:fire', onFire)
    return () => {
      eventBus.off('weapon:fire', onFire)
      resetEchoPings(ECHO_PINGS)
    }
  }, [camera, runId])

  useFrame(() => {
    const now = gameTime()
    let n = 0
    for (const ping of ECHO_PINGS.list) {
      const age = now - ping.at
      const { ringSeconds } = ping.reach
      if (ping.serial === 0 || age < 0 || age > ringSeconds) continue
      const r = Math.max(1, ringRadius(age, ping.reach))
      _matrix.compose(_at.set(ping.x, ping.y, ping.z), camera.quaternion, _scale.set(r, r, r))
      ECHO_RING.setMatrixAt(n, _matrix)
      ECHO_RING.setColorAt(n++, _fade.copy(CYAN).multiplyScalar((1 - age / ringSeconds) ** 1.5))
    }
    ECHO_RING.count = n
    // No live ring, no draw (and no object in the scene's count).
    ECHO_RING.visible = n > 0
    ECHO_RING.instanceMatrix.needsUpdate = true
    ECHO_RING.instanceColor!.needsUpdate = true
  })

  return <primitive object={ECHO_RING} />
}
