import { describe, expect, it } from 'vitest'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { WAVE_CARD_SECONDS, waveCardSize } from './waveCard'

const labelled = (id: string, size: 'card' | 'line') => {
  const waves = getLevelConfig(id)!.enemies
  return waves.filter((w, i) => w.waveLabel && waveCardSize(waves, i) === size).map((w) => w.waveLabel)
}

describe('waveCardSize', () => {
  it("gives a level's new enemies and set pieces the card, repeats the line", () => {
    expect(labelled('level10', 'card')).toEqual(['Bats!', 'Skeleton Miners!', "Shift's On!"])
    expect(labelled('level10', 'line')).toContain('Up the Trestle!')
    expect(labelled('level2', 'card')).toEqual(expect.arrayContaining(['Haboob!', 'Dune Slip!']))
    expect(labelled('level2', 'line')).toContain('More Crows!')
  })

  it("counts an enemy as new at its first labelled wave, not an unlabelled one before it", () => {
    expect(labelled('level6', 'card')).toContain('Lanternflies!')
  })

  it.each(getAllLevels().map((l) => l.id))('%s: its waves alone fill at most 35%% of the first 38 s with cards', (id) => {
    expect((labelled(id, 'card').length * WAVE_CARD_SECONDS.card) / 38).toBeLessThanOrEqual(0.35)
  })
})
