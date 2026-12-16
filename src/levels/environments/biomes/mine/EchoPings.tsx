import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { sfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import { getCollisionTargets, isEnemyTarget } from '@/combat/CollisionManager'
import { lastShot } from '@/combat/hitFeedback'
import { ECHO, emitPing, flareLevel, resetEchoPings } from '@/combat/echo'
import { ECHO_LISTENER, ECHO_PINGS } from '@/combat/echo.hot'
import { DARKNESS } from '@/track/darkSection.hot'
import { ECHO_FLARE } from './echoFlare'

/** How dark the ride must be for a shot to ping (`DARKNESS`, 0..1): inside a dark section, past its ramp's middle. */
const PING_DARKNESS = 0.5
/** A flare's colour at its peak: a lantern's amber, warm against the crystals' cold light. */
const WARM = new THREE.Color(1.15, 0.62, 0.26)
/** A flare's width: this many world units, but never wider than this share of its distance (a near hit stays a spot, not a screen-wide flash). */
const FLARE_SIZE = 70
const FLARE_ANGLE = 0.22

const _ray = new THREE.Raycaster()
const _ndc = new THREE.Vector2()
const _to = new THREE.Vector3()
const _at = new THREE.Vector3()
const _matrix = new THREE.Matrix4()
const _scale = new THREE.Vector3()
const _toCamera = new THREE.Vector3()
const _fade = new THREE.Color()

/**
 * Echo (#1410, `combat/echo.ts`): in the mine's dark each shot (at most one every `minGapSeconds`) pings from where it
 * lands, the first enemy on its line or the rock `reach` down it, with the ping's sound; a warm flare (`ECHO_FLARE`,
 * #1756) faces the rider there, set just in front of what it lit, and fades out in `flareSeconds`. The bats read the same pings to light up (`Bat.tsx`), and the Mine Wyrm
 * hunts them (`ECHO_LISTENER`, which pings every shot while it fights, #1337); the Singing Geode's one cavern-wide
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
      const level = ping.serial === 0 ? 0 : flareLevel(age)
      if (level === 0) continue
      _toCamera.set(camera.position.x - ping.x, camera.position.y - ping.y, camera.position.z - ping.z)
      const distance = _toCamera.length()
      const size = Math.min(FLARE_SIZE, distance * FLARE_ANGLE)
      // Half its width toward the rider, so the rock it lands on doesn't cut the glow in half.
      _at.set(ping.x, ping.y, ping.z).addScaledVector(_toCamera, Math.min(0.5, (size * 0.5) / Math.max(distance, 1)))
      _matrix.compose(_at, camera.quaternion, _scale.set(size, size, size))
      ECHO_FLARE.setMatrixAt(n, _matrix)
      ECHO_FLARE.setColorAt(n++, _fade.copy(WARM).multiplyScalar(level))
    }
    ECHO_FLARE.count = n
    // No live flare, no draw (and no object in the scene's count).
    ECHO_FLARE.visible = n > 0
    ECHO_FLARE.instanceMatrix.needsUpdate = true
    ECHO_FLARE.instanceColor!.needsUpdate = true
  })

  return <primitive object={ECHO_FLARE} />
}
