import { Color } from 'three'
import { describe, expect, it } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import { SKY_VEIL_COLOR } from '@/levels/environments/SkyDome'
import { NIGHT_ATMOSPHERES } from '@/levels/environments/nightPreset'
import { boostStrength } from './particlePresets'
import { combineFog, createFogModifiers } from './sceneFog'
import { levelWeather, maxWeatherStreaks, scaleStreaks, WEATHER_LOOKS, weatherFog, weatherSeconds } from './weatherPulse'

describe('weatherFog', () => {
  const look = WEATHER_LOOKS.sandstorm

  it('lets the fog go exactly once the pulse has cleared', () => {
    const out = { near: 0, far: 0 }
    const seconds = weatherSeconds(look.pulse)
    for (const elapsed of [0.5, 2, seconds - 0.5]) weatherFog(look, boostStrength(look.pulse, elapsed), out)
    weatherFog(look, boostStrength(look.pulse, seconds + 0.1), out)
    expect(out).toEqual({ near: 1, far: 1 })
  })

  it("closes the biome's fog in at the hold, never past the near plane", () => {
    const base = ATMOSPHERES.desert
    const mods = createFogModifiers()
    weatherFog(look, 1, mods.weather)
    const out = combineFog(base, mods, { near: 0, far: 0 })
    expect(out.near).toBeCloseTo(base.fogNear * look.fogNear)
    expect(out.far).toBeCloseTo(base.fogFar * look.fogFar)
    expect(out.far).toBeGreaterThan(out.near)
  })
})

describe('weather looks', () => {
  it.each(Object.entries(WEATHER_LOOKS))('%s stays readable: a modest fog and a bounded streak count', (_, look) => {
    expect(look.fogFar).toBeGreaterThanOrEqual(0.25)
    expect(look.fogNear).toBeGreaterThanOrEqual(0.25)
    expect(look.streaks).toBeLessThanOrEqual(2000)
    expect(look.opacity).toBeLessThanOrEqual(0.85)
  })

  it('draws fewer streaks on a lower quality and a phone', () => {
    const look = WEATHER_LOOKS.blizzard
    expect(maxWeatherStreaks(look, 1, false)).toBe(look.streaks)
    expect(maxWeatherStreaks(look, 0.5, false)).toBeLessThan(look.streaks)
    expect(maxWeatherStreaks(look, 1, true)).toBe(look.streaks / 2)
    // The gym's sprinklers scale their own count the same way
    expect(scaleStreaks(2400, 0.5, true)).toBe(600)
  })
})

describe("the Yeti's whiteout", () => {
  const lightness = (hex: number) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, 'srgb').l

  it.each([['day', ATMOSPHERES.arctic], ['night', NIGHT_ATMOSPHERES.arctic!]])('is paler than the %s horizon and zenith', (_, { sky }) => {
    for (const covered of [sky.horizon, sky.zenith]) expect(lightness(SKY_VEIL_COLOR.getHex())).toBeGreaterThan(lightness(covered))
  })
})

describe('level weather', () => {
  const levels = getAllLevels()
  const withWeather = levels.filter((l) => levelWeather(l.enemies)).map((l) => [l.id, l] as const)

  it('is the Desert sandstorm and the Antarctica blizzard, nowhere else', () => {
    expect(withWeather.map(([id, l]) => [id, levelWeather(l.enemies)!.kind])).toEqual([['level2', 'sandstorm'], ['level4', 'blizzard']])
  })

  // The blizzard builds for 7 s and holds to the shelf's break (#1384)
  it.each(withWeather)('%s: one kind, 4-11 s, cleared before the boss', (_, level) => {
    const { wave, pulse } = levelWeather(level.enemies)!
    expect(new Set(level.enemies.flatMap((w) => (w.weather ? [w.weather] : []))).size).toBe(1)
    const seconds = weatherSeconds(pulse)
    expect(seconds).toBeGreaterThanOrEqual(4)
    expect(seconds).toBeLessThanOrEqual(11)
    expect(wave.spawnDelay! + seconds).toBeLessThan(level.boss?.at ?? 60)
  })
})
