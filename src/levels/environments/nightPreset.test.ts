import { describe, expect, it } from 'vitest'
import { ATMOSPHERES, type AtmosphereConfig } from './atmosphere'
import { afterDark, DAY_SHIFT, NIGHT_ATMOSPHERES, SUNRISE, atmosphereFor, turnedRide } from './nightPreset'
import type { BiomeType } from '@/types/level'

/** Relative luminance of an sRGB hex, near enough for "darker than". */
function luma(hex: number): number {
  return (0.2126 * ((hex >> 16) & 0xff) + 0.7152 * ((hex >> 8) & 0xff) + 0.0722 * (hex & 0xff)) / 255
}

const nights = Object.entries(NIGHT_ATMOSPHERES) as [BiomeType, AtmosphereConfig][]

describe('night presets', () => {
  it.each(['themePark', 'desert', 'ocean', 'arctic', 'volcanic', 'gym', 'jungle', 'sky'] as const)('%s has one', (biome) => {
    expect(turnedRide(biome)).toMatchObject({ name: 'Night Ride', to: 'night' })
  })

  it('is after dark on a Night Ride alone: not by day, nor where turning the ride over brings the lights up (#2948)', () => {
    for (const [biome] of nights) {
      expect(afterDark(biome, 'night'), biome).toBe(true)
      expect(afterDark(biome, 'day'), biome).toBe(false)
    }
    for (const biome of ['city', 'mine'] as const) expect(afterDark(biome, 'night'), biome).toBe(false)
    expect(afterDark(undefined, 'night')).toBe(false)
  })

  it('turns the night city to sunrise, never called a night (#2769)', () => {
    const { city } = ATMOSPHERES
    expect(turnedRide('city')).toEqual({ name: 'Sunrise Ride', to: 'day', atmosphere: SUNRISE })
    expect(luma(SUNRISE.sky.horizon)).toBeGreaterThan(luma(city.sky.horizon) * 3)
    expect(SUNRISE.lampGlow).toBeLessThan(city.lampGlow!)
    expect([SUNRISE.sunlit, city.sunlit]).toEqual([true, undefined])
    // Grid Down takes the sun too
    expect(SUNRISE.dusk!.sunLightIntensity).toBeLessThan(SUNRISE.sunLightIntensity * 0.3)
    expect(luma(SUNRISE.dusk!.sky.horizon)).toBeLessThan(luma(SUNRISE.sky.horizon) * 0.5)
  })

  it('turns the power on in the mine, its card no longer calling it pitch dark (#2769)', () => {
    const { mine } = ATMOSPHERES
    expect(turnedRide('mine')).toMatchObject({ name: 'Day Shift', to: 'day', atmosphere: DAY_SHIFT })
    expect(turnedRide('mine')!.line).not.toMatch(/dark/i)
    expect(DAY_SHIFT.lampGlow).toBeGreaterThan(mine.lampGlow ?? 0)
    expect(DAY_SHIFT.hemiIntensity).toBeGreaterThan(mine.hemiIntensity)
  })

  it('puts stars over the Jungle and Sky Harbour, and none in any day sky (#1296)', () => {
    expect(NIGHT_ATMOSPHERES.jungle?.sky.stars).toBeGreaterThan(0)
    expect(NIGHT_ATMOSPHERES.sky?.sky.stars).toBeGreaterThan(0)
    for (const day of Object.values(ATMOSPHERES)) expect(day.sky.stars ?? 0).toBe(0)
  })

  it("gives the jungle's black birds a sheen under a sky they stand out against, with no moon glow to hold the picture still (#2942)", () => {
    const { sky, enemySheen, dusk } = NIGHT_ATMOSPHERES.jungle!
    expect(enemySheen).toBeGreaterThan(0)
    expect(luma(sky.zenith)).toBeGreaterThan(luma(NIGHT_ATMOSPHERES.sky!.sky.zenith))
    expect(sky.sunGlow).toBeLessThanOrEqual(0.05)
    // The Guardian's fight stays in the deep dark, his pale stone the picture
    expect(luma(dusk!.sky.horizon)).toBeLessThan(luma(sky.horizon) * 0.5)
  })

  it("fills Sky Harbour's night with cloud under a moon with no glow, so the sky turns with the ride (#2947)", () => {
    const { sky } = NIGHT_ATMOSPHERES.sky!
    expect(sky.cloudiness).toBeGreaterThanOrEqual(0.4)
    expect(luma(sky.cloudColor)).toBeGreaterThan(luma(sky.horizon))
    expect(sky.sunGlow).toBeLessThanOrEqual(0.05)
  })

  it.each(nights)('%s at night is darker than by day, its lamps lit and its lights still there', (biome, night) => {
    const day = ATMOSPHERES[biome]
    expect(luma(night.sky.zenith)).toBeLessThan(luma(day.sky.zenith) * 0.5)
    expect(luma(night.sky.horizon)).toBeLessThan(luma(day.sky.horizon) * 0.5)
    expect(night.sunLightIntensity).toBeLessThan(day.sunLightIntensity)
    expect(night.hemiIntensity).toBeLessThanOrEqual(day.hemiIntensity)
    // Enemies have to read against the dark: the moon and the fill never go out.
    expect(night.sunLightIntensity + night.hemiIntensity).toBeGreaterThan(1.2)
    expect(night.fogFar).toBeLessThanOrEqual(day.fogFar)
    expect(night.lampGlow).toBeGreaterThan(0)
    expect(day.lampGlow ?? 0).toBe(0)
    expect(night.enemyRimLift).toBeGreaterThan(1)
    expect(day.enemyRimLift ?? 1).toBe(1)
    expect(day.enemySheen ?? 0).toBe(0)
    expect(night.heatShimmer).toBe(day.heatShimmer)
  })
})

describe('atmosphereFor', () => {
  it('is the biome atmosphere by day', () => {
    expect(atmosphereFor('themePark', 'day')).toBe(ATMOSPHERES.themePark)
  })

  it('is the night preset on a Night Ride', () => {
    expect(atmosphereFor('themePark', 'night')).toBe(NIGHT_ATMOSPHERES.themePark)
  })
})
