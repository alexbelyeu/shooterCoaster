import { describe, expect, it } from 'vitest'
import { compile, type CompiledSong } from '@/audio/scrim/score'
import { SCORES, scoreIdFor } from './index'
import { NIGHT_RULES } from './night'
import { scoreSlot } from './scoreSlot'
import { addWorldScores } from './table'

Object.values(import.meta.glob<Readonly<Record<string, string>>>('../../levels/environments/biomes/*/scores.ts', { eager: true, import: 'scores' })).forEach(addWorldScores)

const PARTS = ['intro', 'loop', 'boss', 'sting'] as const

/** Every note of a voice in song order, as pitch classes: what a change of instrument, octave, tempo or swing leaves alone. */
const tune = (song: CompiledSong, voice: string) =>
  PARTS.map((part) =>
    song[part].events.filter((e) => song.voices[e.v].name === voice).map((e) => (e.m ?? []).map((m) => m % 12).join('+')))

describe('night takes (#2471)', () => {
  it('a Night Ride plays its night take, and a world without one its day score', () => {
    expect(scoreIdFor(scoreSlot('level1', 'day'))).toBe('level1')
    expect(scoreIdFor(scoreSlot('level1', 'night'))).toBe('level1.night')
    expect(scoreIdFor(scoreSlot('level4', 'night'))).toBe('level4')
  })

  for (const [level, rule] of Object.entries(NIGHT_RULES)) {
    const day = compile(SCORES[level])
    const night = compile(SCORES[scoreSlot(level, 'night')])

    it(`${level}: every voice and bar the rule names is in the day's score`, () => {
      const voices = day.voices.map((v) => v.name)
      for (const name of [...Object.keys(rule.voices), ...Object.keys(rule.bars)]) expect(voices).toContain(name)
      for (const [voice, bars] of Object.entries(rule.bars)) {
        const written = SCORES[level].split('\n').filter((l) => new RegExp(`^${voice}\\s*\\|`).test(l)).flatMap((l) => l.split('|').map((b) => b.replace(/\s+/g, '')))
        for (const bar of Object.keys(bars)) expect(written, `${voice}: ${bar}`).toContain(bar)
      }
    })

    it(`${level}: slower than the day, the same song: its bars, layers and every line but the rewritten ones`, () => {
      expect(night.tempo).toBeLessThan(day.tempo)
      expect(night.voices.map((v) => [v.name, v.layer])).toEqual(day.voices.map((v) => [v.name, v.layer]))
      for (const part of PARTS) expect(night[part].sections.map((s) => [s.name, s.bars])).toEqual(day[part].sections.map((s) => [s.name, s.bars]))
      for (const { name, drum } of day.voices) if (!drum && !rule.bars[name]) expect(tune(night, name), name).toEqual(tune(day, name))
    })
  }
})
