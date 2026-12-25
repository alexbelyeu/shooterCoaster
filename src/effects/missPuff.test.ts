import { describe, expect, it } from 'vitest'
import { miss as arctic } from '@/levels/environments/biomes/arctic/miss'
import { miss as city } from '@/levels/environments/biomes/city/miss'
import { miss as desert } from '@/levels/environments/biomes/desert/miss'
import { miss as gym } from '@/levels/environments/biomes/gym/miss'
import { miss as jungle } from '@/levels/environments/biomes/jungle/miss'
import { miss as mine } from '@/levels/environments/biomes/mine/miss'
import { miss as ocean } from '@/levels/environments/biomes/ocean/miss'
import { miss as sky } from '@/levels/environments/biomes/sky/miss'
import { miss as themePark } from '@/levels/environments/biomes/themePark/miss'
import { miss as volcanic } from '@/levels/environments/biomes/volcanic/miss'
import { DEATH_STYLES, styleCounts, type DeathStyle } from './deathStyles'
import { missScale } from './missPuff'

const WORLDS = { arctic, city, desert, gym, jungle, mine, ocean, sky, themePark, volcanic }
const pieces = (style: DeathStyle) => Object.values(styleCounts(style)).reduce((a, b) => a + b, 0)

describe("a miss's puff (#2647)", () => {
  it.each(Object.entries(WORLDS))('%s: smaller, shorter and duller than any kill, without a flash', (_, { puff, over }) => {
    const kills = Object.values(DEATH_STYLES)
    for (const style of over ? [puff, over.puff] : [puff]) {
      expect(pieces(style)).toBeLessThan(Math.min(...kills.map(pieces)))
      expect(style.lifetime).toBeLessThan(Math.min(...kills.map((k) => k.lifetime)))
      expect(Math.max(...style.layers.map((l) => l.glow))).toBeLessThanOrEqual(1.2)
      expect(style.flash).toBeUndefined()
    }
  })

  it('stays small beside the rider and grows with distance, to a cap', () => {
    expect(missScale(10)).toBe(missScale(50))
    expect(missScale(250)).toBeGreaterThan(missScale(100))
    expect(missScale(400)).toBe(missScale(1200))
  })
})
