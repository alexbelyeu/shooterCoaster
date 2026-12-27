import type { AtmosphereConfig, DuskLook } from '../atmosphere'

/**
 * A lasting light change (#1363, level 2's haboob): how far the run's light has gone from its biome's
 * `AtmosphereConfig` to its `dusk`, 0 none, 1 all the way. The effect that brings it writes it every frame
 * (`desert/Haboob.tsx`, `city/GridDown.tsx`'s blackout, #1406, `jungle/Features.tsx`'s Guardian, #2621; on game time, so a restart starts at 0 again) and puts it back to 0 when it unmounts;
 * the sky dome, the lights and the fog's colour read it (`Atmosphere.tsx`, `DarkSections.tsx`, `SkyDome.tsx`).
 */
export const DUSK = { value: 0 }

/** The run's light now: the biome's blended towards its dusk (colours as hex, the sun's direction unnormalised). */
export interface LiveLight {
  zenith: number
  horizon: number
  ground: number
  sunColor: number
  sunGlow: number
  cloudColor: number
  sunDirection: [number, number, number]
  sunLightColor: number
  sunLightIntensity: number
  hemiSkyColor: number
  hemiGroundColor: number
  hemiIntensity: number
  envIntensity: number
}

export function createLiveLight(): LiveLight {
  return {
    zenith: 0, horizon: 0, ground: 0, sunColor: 0, sunGlow: 0, cloudColor: 0, sunDirection: [0, 1, 0],
    sunLightColor: 0, sunLightIntensity: 0, hemiSkyColor: 0, hemiGroundColor: 0, hemiIntensity: 0, envIntensity: 0,
  }
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k

/** Two sRGB hex colours mixed channel by channel, `k` 0 → `a`, 1 → `b`. */
export function lerpHex(a: number, b: number, k: number): number {
  if (k <= 0) return a
  if (k >= 1) return b
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, k))
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, k))
  const bl = Math.round(lerp(a & 255, b & 255, k))
  return (r << 16) | (g << 8) | bl
}

/** `atmosphere`'s light `k` of the way to its dusk (none: its own), written into `out`: called every frame. */
export function blendLight(atmosphere: AtmosphereConfig, k: number, out: LiveLight): LiveLight {
  const { sky } = atmosphere
  const to: DuskLook = atmosphere.dusk ?? atmosphere
  const d = atmosphere.dusk ? k : 0
  out.zenith = lerpHex(sky.zenith, to.sky.zenith, d)
  out.horizon = lerpHex(sky.horizon, to.sky.horizon, d)
  out.ground = lerpHex(sky.ground, to.sky.ground ?? sky.ground, d)
  out.sunColor = lerpHex(sky.sunColor, to.sky.sunColor, d)
  out.sunGlow = lerp(sky.sunGlow, to.sky.sunGlow, d)
  out.cloudColor = lerpHex(sky.cloudColor, to.sky.cloudColor, d)
  for (let i = 0; i < 3; i++) out.sunDirection[i] = lerp(atmosphere.sunDirection[i], to.sunDirection[i], d)
  out.sunLightColor = lerpHex(atmosphere.sunLightColor, to.sunLightColor, d)
  out.sunLightIntensity = lerp(atmosphere.sunLightIntensity, to.sunLightIntensity, d)
  out.hemiSkyColor = lerpHex(atmosphere.hemiSkyColor, to.hemiSkyColor, d)
  out.hemiGroundColor = lerpHex(atmosphere.hemiGroundColor, to.hemiGroundColor, d)
  out.hemiIntensity = lerp(atmosphere.hemiIntensity, to.hemiIntensity, d)
  out.envIntensity = lerp(atmosphere.envIntensity, to.envIntensity ?? atmosphere.envIntensity, d)
  return out
}
