import { describe, expect, it } from 'vitest'
import { ATMOSPHERES } from '../atmosphere'
import { SUNRISE } from '../nightPreset'
import { blendLight, createLiveLight, lerpHex } from './dusk'

describe('the run dusk (#1363)', () => {
  it('mixes hex colours channel by channel, exactly at the ends', () => {
    expect(lerpHex(0x102030, 0x304050, 0)).toBe(0x102030)
    expect(lerpHex(0x102030, 0x304050, 1)).toBe(0x304050)
    expect(lerpHex(0x000000, 0xff00fe, 0.5)).toBe(0x80007f)
  })

  it("is the biome's own light at 0 and its dusk at 1", () => {
    const desert = ATMOSPHERES.desert
    const dusk = desert.dusk!
    const at0 = blendLight(desert, 0, createLiveLight())
    expect([at0.horizon, at0.hemiIntensity, at0.sunDirection]).toEqual([desert.sky.horizon, desert.hemiIntensity, desert.sunDirection])
    const at1 = blendLight(desert, 1, createLiveLight())
    expect([at1.horizon, at1.zenith, at1.sunLightColor, at1.sunDirection]).toEqual([dusk.sky.horizon, dusk.sky.zenith, dusk.sunLightColor, dusk.sunDirection])
  })

  it("turns the baked sky down only where the dusk says so (#2832)", () => {
    const { city } = ATMOSPHERES
    expect(blendLight(city, 1, createLiveLight()).envIntensity).toBe(city.envIntensity)
    expect(blendLight(SUNRISE, 0, createLiveLight()).envIntensity).toBe(SUNRISE.envIntensity)
    expect(blendLight(SUNRISE, 1, createLiveLight()).envIntensity).toBeLessThan(SUNRISE.envIntensity * 0.4)
  })

  it('leaves a biome without a dusk alone at any blend', () => {
    const park = ATMOSPHERES.themePark
    expect(park.dusk).toBeUndefined()
    expect(blendLight(park, 1, createLiveLight()).horizon).toBe(park.sky.horizon)
  })
})
