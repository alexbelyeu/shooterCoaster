import { describe, expect, it, vi } from 'vitest'
import { BIOME_TYPES, type BiomeType } from '@/types/level'
import { SCORE_KEYS } from '../sfxDesign'
import { DRUM_INSTRUMENTS, MELODIC_INSTRUMENTS, type SynthCore } from '../scrim/synth'
import { AMBIENCE_KIT, type AmbienceKit } from './ambience'
import { FANFARE, type CueSet } from './cues'
import type { BakeSpec } from './recipes'

interface Struck { name: string; t: number; midi: number | null }
const struck = vi.hoisted(() => [] as Struck[])

// Record what each cue plays instead of building Web Audio nodes (plain Node has none).
vi.mock('../scrim/synth', async (original) => {
  const real = await original<typeof import('../scrim/synth')>()
  return {
    ...real,
    playInstrument: (_S: unknown, _out: unknown, name: string, t: number, _d: number, midi: number) => void struck.push({ name, t, midi }),
    hitDrum: (_S: unknown, _out: unknown, name: string, t: number) => void struck.push({ name, t, midi: null }),
    toolbox: { ...real.toolbox, noise: () => undefined, partial: () => undefined },
  }
})

/** Each world's score key and bar, as its bake sees them (`SCORE_KEYS`, the score's tempo and meter). */
const WORLD: Record<BiomeType, { level: string; beatS: number; beats: number }> = {
  themePark: { level: 'level1', beatS: 60 / 156, beats: 4 },
  desert: { level: 'level2', beatS: 0.6, beats: 4 },
  ocean: { level: 'level3', beatS: 60 / 76, beats: 4 },
  arctic: { level: 'level4', beatS: 60 / 180, beats: 3 },
  volcanic: { level: 'level5', beatS: 60 / 128, beats: 4 },
  gym: { level: 'level6', beatS: 60 / 118, beats: 4 },
  city: { level: 'level7', beatS: 60 / 88, beats: 4 },
  jungle: { level: 'level8', beatS: 60 / 112 * 1.5, beats: 4 },
  sky: { level: 'level9', beatS: 60 / 126 * 1.5, beats: 2 },
  mine: { level: 'level10', beatS: 0.5, beats: 7 },
}

const spec = (biome: BiomeType): BakeSpec => ({
  key: SCORE_KEYS[WORLD[biome].level], beatS: WORLD[biome].beatS, beats: WORLD[biome].beats, biome,
  boss: true, fireworks: false, barker: false, ambience: null, shelfBreak: false, overflow: false, duneSlip: false,
})

/** Each world's own set, drawn in its chunk (`biomes/<biome>/cues.ts`); level 1's is the shared `FANFARE`. */
const drawn = import.meta.glob<{ cues: (kit: AmbienceKit) => CueSet }>('../../levels/environments/biomes/*/cues.ts', { eager: true })
const SETS = new Map<string, CueSet>([['themePark', FANFARE]])
for (const [file, mod] of Object.entries(drawn)) SETS.set(file.split('/').slice(-2)[0], mod.cues(AMBIENCE_KIT))

type CueId = keyof CueSet
const CUES: CueId[] = ['tell', 'frenzy', 'lift', 'arrival', 'hit', 'defeat', 'pickup', 'star']
/** Where each cue's last note may start: the recipes' bake lengths (`recipes.ts`) less a tail to ring in. */
const LAST_START_S: Record<CueId, (b: BakeSpec) => number> = {
  tell: (b) => b.beatS * 2 + 0.6,
  frenzy: (b) => b.beatS * 2 + 0.9,
  lift: (b) => b.beatS * b.beats,
  arrival: () => 3,
  hit: () => 0.05,
  defeat: () => 2.6,
  pickup: () => 0.9,
  star: () => 1,
}

function strike(biome: BiomeType, cue: CueId): Struck[] {
  struck.length = 0
  const set = SETS.get(biome)!
  const S = {} as SynthCore
  const out = {} as AudioNode
  if (cue === 'star') for (const [i, deg] of [2, 4, 7].entries()) set.star(S, out, 0, spec(biome), deg, i)
  else set[cue](S, out, 0, spec(biome))
  return struck.slice()
}

describe('world cue sets (#1447)', () => {
  it('every world has its own cue set, and every set a world', () => {
    expect([...SETS.keys()].sort()).toEqual([...BIOME_TYPES].sort())
  })

  it('plays only the score engine instruments and drums, every note in a playable range', () => {
    for (const biome of BIOME_TYPES) {
      for (const cue of CUES) {
        const notes = strike(biome, cue)
        expect(notes.length, `${biome} ${cue}`).toBeGreaterThan(0)
        for (const n of notes) {
          expect(n.midi === null ? DRUM_INSTRUMENTS : MELODIC_INSTRUMENTS, `${biome} ${cue}`).toContain(n.name)
          if (n.midi !== null) {
            expect(n.midi, `${biome} ${cue} ${n.name}`).toBeGreaterThanOrEqual(28)
            expect(n.midi, `${biome} ${cue} ${n.name}`).toBeLessThanOrEqual(108)
          }
        }
      }
    }
  })

  it('fits every note inside its bake, and the lift inside one bar of its loop', () => {
    for (const biome of BIOME_TYPES) {
      const b = spec(biome)
      for (const cue of CUES) {
        const last = Math.max(...strike(biome, cue).map((n) => n.t))
        expect(last, `${biome} ${cue}`).toBeGreaterThanOrEqual(0)
        expect(last, `${biome} ${cue}`).toBeLessThan(LAST_START_S[cue](b) + 1e-9)
      }
    }
  })

  it('no two worlds voice a cue with the same instruments', () => {
    for (const cue of CUES) {
      const voicings = BIOME_TYPES.map((biome) => [...new Set(strike(biome, cue).map((n) => n.name))].sort().join('+'))
      expect(new Set(voicings).size, cue).toBe(BIOME_TYPES.length)
    }
  })
})
