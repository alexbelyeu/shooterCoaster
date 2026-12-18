import { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { useGameStore } from '@/store/useGameStore'
import type { AtmosphereConfig } from '@/levels/environments/atmosphere'
import { newBoostTrack, resetBoost, stepBoost } from './particlePresets'
import type { FogModifiers } from './sceneFog'
import { createStreakGeometry, createStreakMaterial, stepStreaks } from './viewStreaks'
import { maxWeatherStreaks, WEATHER_LOOKS, weatherFog, type LevelWeather } from './weatherPulse'

/**
 * A level's weather pulse (#798) from its wave's `weather:start`, on game time, its envelope a particle boost's
 * (`stepBoost`). One draw whose streaks move in the vertex shader; always in the scene (0 instances draws nothing) so
 * `ShaderWarmup` compiles it. Its fog is a modifier (`fog.weather`) that `BiomeEnvironment` combines with the others'.
 */
export default function Weather({ weather, atmosphere, fog }: { weather: LevelWeather; atmosphere: AtmosphereConfig; fog: FogModifiers }) {
  const { kind, pulse: timing } = weather
  const look = WEATHER_LOOKS[kind]
  const max = maxWeatherStreaks(look, useQualityProfile().particleScale, isCoarsePointer)
  const geometry = useMemo(() => createStreakGeometry(max, 'weather'), [max])
  const material = useMemo(() => createStreakMaterial(look), [look])
  const [pulse] = useState(() => ({ track: newBoostTrack(), envelope: 0 }))
  const runId = useGameStore((s) => s.runId)

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  useEffect(() => {
    const onWeather = (which: unknown) => {
      if (which === kind) pulse.track.pending = true
    }
    eventBus.on('weather:start', onWeather)
    return () => {
      eventBus.off('weather:start', onWeather)
    }
  }, [kind, pulse])

  // A restart's pulse waits for its own wave
  useEffect(() => {
    resetBoost(pulse.track)
    pulse.envelope = 0
    const testApi = window.__SC_TEST__
    if (testApi) {
      const base = { near: atmosphere.fogNear, far: atmosphere.fogFar }
      testApi.weather = { kind, envelope: 0, streaks: 0, fogNear: base.near, fogFar: base.far, baseFogNear: base.near, baseFogFar: base.far }
    }
    return () => {
      const testApi = window.__SC_TEST__
      if (testApi) testApi.weather = null
    }
  }, [runId, pulse, atmosphere, kind])

  useFrame(({ camera }) => {
    const t = gameTime()
    const envelope = stepBoost(pulse.track, timing, t, pulse.envelope)
    pulse.envelope = envelope
    geometry.instanceCount = Math.round(max * envelope)
    weatherFog(look, envelope, fog.weather)
    stepStreaks(material, camera, t)
    const report = window.__SC_TEST__?.weather
    if (report) {
      report.envelope = envelope
      report.streaks = geometry.instanceCount
    }
  })

  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />
}
