import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitBonus } from '@/combat/bonusScore'
import { emitPing } from '@/combat/echo'
import { ECHO_PINGS } from '@/combat/echo.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { BOSS_CALL } from '@/entities/bosses/bossModel'
import { RUN_SECONDS } from '@/levels/pacing'
import { GEODE_SINGS, GEODE_TARGET_ID } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { e2eGeode, isE2E } from '@/testing/e2eState'
import { rideProgress } from '@/track/rideProgress.hot'
import { clamp01 } from '@/utils/ease'
import { MINE_LEVEL_TRACK } from './mineLevel'
import { GEODE_GLOW as glow } from './mineMaterials'
import { CANARY } from './rareSight'
import { mineLayout } from './mineLayout'
import type { MechanicProps } from '@/levels/levelMechanics'
import { vec } from '../../shared/paintedParts'
import { GEODE_ECHO, GEODE_SONG, geodeHitPoint, geodeHum, geodeSong, geodeWindow, type GeodeSong } from './singingGeode'

/**
 * Level 10's Singing Geode (#1413, `singingGeode.ts`): its crystal is a `prop` target down the geode straight, humming
 * (the crystals' `GeodeGlow.uHum` and `sfx().geodeHum`) as the car comes at it. Shot, it sings: the cavern-wide echo
 * (`GEODE_ECHO`, drawn and read with the shots' pings), the crystals' wave and glow, "The Geode Sings!" (`GEODE_SINGS`),
 * the note, and `BOSS_CALL`. Draws nothing of its own.
 */
export default function SingingGeode({ track }: MechanicProps<true>) {
  const crystal = useMemo(() => {
    const layout = mineLayout(track)
    return layout.crystals[layout.singing]
  }, [track])
  const camera = useThree((s) => s.camera)
  // A Retry keeps the scene and restarts the clock: the crystal hums again, unsung.
  const runId = useGameStore((s) => s.runId)
  const straight = useMemo(() => geodeWindow(MINE_LEVEL_TRACK.rideV2?.beats ?? []), [])
  const centre = useMemo(() => vec(geodeHitPoint(crystal)), [crystal])
  const state = useRef({ registered: false, sangAt: -1, hummed: false })
  const song = useRef<GeodeSong>({ front: -1, glow: 0 }).current

  const target = useMemo(
    () => ({
      id: GEODE_TARGET_ID,
      kind: 'prop' as const,
      drawnBy: null,
      getPosition: () => centre,
      radiusSq: GEODE_SONG.hitRadius ** 2,
      onHit: () => {
        const s = state.current
        if (s.sangAt >= 0) return false
        s.sangAt = gameTime()
        s.registered = false
        glow.uSing.value.set(centre.x, centre.y, centre.z, 0)
        unregisterCollisionTarget(GEODE_TARGET_ID)
        emitPing(ECHO_PINGS, centre.x, centre.y, centre.z, s.sangAt, GEODE_ECHO)
        sfx().geodeSing(placeSound(centre))
        emitBonus(centre, { points: GEODE_SINGS.score, label: 'The Geode Sings!' }, { big: true })
        eventBus.emit(BOSS_CALL.event)
        if (isE2E) e2eGeode.sangAt = RUN_SECONDS - useGameStore.getState().timeRemaining
        return true
      },
    }),
    [centre],
  )

  useEffect(() => {
    CANARY.sangAt = -1
    Object.assign(state.current, { registered: false, sangAt: -1, hummed: false })
    glow.uSing.value.set(centre.x, centre.y, centre.z, -1)
    glow.uSingGlow.value = 0
    glow.uHum.value = 0
    if (isE2E) Object.assign(e2eGeode, { mounted: true, sangAt: null, at: centre })
    return () => {
      unregisterCollisionTarget(GEODE_TARGET_ID)
      if (isE2E) e2eGeode.mounted = false
    }
  }, [centre, runId])

  useFrame(() => {
    const s = state.current
    if (s.sangAt >= 0) {
      geodeSong(gameTime() - s.sangAt, song)
      glow.uSing.value.w = song.front
      glow.uSingGlow.value = song.glow
      glow.uHum.value = 0
      return
    }
    geodeSong(CANARY.sangAt < 0 ? -1 : gameTime() - CANARY.sangAt, song)
    glow.uSing.value.w = song.glow > 0 ? song.front : -1
    const t = rideProgress()
    // The rare canary (#2561): its light fades out over the last second or so before the geode's straight.
    glow.uSingGlow.value = 3 * song.glow * clamp01((straight.from - t) * 60)
    const open = t >= straight.from && t < straight.to
    if (open && !s.registered) {
      registerCollisionTarget(target)
      s.registered = true
      if (!s.hummed) {
        s.hummed = true
        sfx().geodeHum(placeSound(centre))
      }
    } else if (!open && s.registered) {
      unregisterCollisionTarget(GEODE_TARGET_ID)
      s.registered = false
    }
    glow.uHum.value = t < straight.to ? geodeHum(camera.position.distanceTo(centre), gameTime()) : 0
  })

  return null
}
