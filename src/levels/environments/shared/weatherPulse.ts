import type { EnemyWave, WeatherKind } from '@/types/level'
import type { FogModifier } from './sceneFog'
import type { BoostEnvelope } from './types'

/**
 * A weather at its height: fog near / far as multiples of the biome's (its colour stays the sky's horizon, or the
 * terrain's edge would show against the dome); streaks with `dir` on screen, `speed` / `length` in world units. `pulse` is
 * how it sweeps in, holds and clears from its wave's `weather:start`, on game time (`stepBoost`, as a particle boost), unless
 * the wave sets its own (`EnemyWave.weatherPulse`).
 */
export interface WeatherLook {
  pulse: BoostEnvelope
  fogNear: number
  fogFar: number
  streaks: number
  color: number
  opacity: number
  dir: readonly [number, number]
  speed: number
  length: number
  width: number
  gust: number
}

/** The sandstorm and the blizzard sweep in and out round their wave (#798); level 4's blizzard wave times its own (#1384). */
export const WEATHER_LOOKS: Record<WeatherKind, WeatherLook> = {
  sandstorm: { pulse: { riseS: 1.5, holdS: 4, fadeS: 2 }, fogNear: 0.3, fogFar: 0.3, streaks: 1400, color: 0xc8955a, opacity: 0.55, dir: [1, -0.08], speed: 150, length: 9, width: 0.12, gust: 0.4 },
  blizzard: { pulse: { riseS: 1.5, holdS: 3.5, fadeS: 2 }, fogNear: 0.4, fogFar: 0.32, streaks: 1100, color: 0xf6f9ff, opacity: 0.65, dir: [-0.85, -0.5], speed: 75, length: 3.2, width: 0.22, gust: 0.5 },
}

/** Game seconds from a pulse's wave to clear sky. */
export function weatherSeconds({ riseS, holdS, fadeS }: BoostEnvelope): number {
  return riseS + holdS + fadeS
}

/** A level's weather: the kind its waves carry, the first wave that brings it and that wave's pulse. */
export interface LevelWeather {
  kind: WeatherKind
  wave: EnemyWave
  pulse: BoostEnvelope
}

/** A level's weather (`LevelWeather`); null without one. */
export function levelWeather(waves: readonly EnemyWave[]): LevelWeather | null {
  const wave = waves.find((w) => w.weather)
  return wave ? { kind: wave.weather!, wave, pulse: wave.weatherPulse ?? WEATHER_LOOKS[wave.weather!].pulse } : null
}

/** One pulse with an envelope and fog of its own, sent with its `weather:start`; `veil` is how far (0-1) it turns the sky and the fog `veilColor`. */
export type WeatherGust = BoostEnvelope & Pick<WeatherLook, 'fogNear' | 'fogFar'> & { veil: number; veilColor: number }

/** The weather's fog modifier at `envelope` (0 clear, 1 at its height), written into `out`: called every frame. */
export function weatherFog(look: WeatherLook, envelope: number, out: FogModifier): FogModifier {
  out.near = 1 + (look.fogNear - 1) * envelope
  out.far = 1 + (look.fogFar - 1) * envelope
  return out
}

/** `count` streaks scaled by the quality profile (`particleScale`) and halved on a phone (the gym's sprinklers use it too). */
export function scaleStreaks(count: number, qualityScale: number, coarsePointer: boolean): number {
  return Math.round(count * qualityScale * (coarsePointer ? 0.5 : 1))
}

/** Streaks at full strength on this device; the envelope scales them. */
export function maxWeatherStreaks(look: WeatherLook, qualityScale: number, coarsePointer: boolean): number {
  return scaleStreaks(look.streaks, qualityScale, coarsePointer)
}
